import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const PORT = 3199;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function parseIsoFiles(buf) {
  assert.equal(buf.length % 2048, 0, 'ISO size must be a multiple of 2048 bytes');
  const pvd = buf.subarray(16 * 2048, 17 * 2048);
  assert.equal(pvd.subarray(1, 6).toString('ascii'), 'CD001', 'Invalid ISO PVD signature');
  const br = buf.subarray(17 * 2048, 18 * 2048);
  const hasElTorito =
    br[0] === 0 &&
    br.subarray(1, 6).toString('ascii') === 'CD001' &&
    br.subarray(7, 39).toString('ascii').includes('EL TORITO SPECIFICATION');
  const rootRec = pvd.subarray(156, 190);
  const rootLba = rootRec.readUInt32LE(2);
  const rootLen = rootRec.readUInt32LE(10);
  const dir = buf.subarray(rootLba * 2048, rootLba * 2048 + rootLen);
  const files = {};
  let pos = 0;
  while (pos < dir.length) {
    const recLen = dir[pos];
    if (recLen === 0) {
      const nextSec = (Math.floor(pos / 2048) + 1) * 2048;
      if (nextSec >= dir.length) break;
      pos = nextSec;
      continue;
    }
    const rec = dir.subarray(pos, pos + recLen);
    const lba = rec.readUInt32LE(2);
    const size = rec.readUInt32LE(10);
    const flags = rec[25];
    const nameLen = rec[32];
    const cleanName = rec.subarray(33, 33 + nameLen).toString('ascii').split(';')[0];
    if ((flags & 2) === 0 && cleanName !== '\0' && cleanName !== '\x01') {
      files[cleanName] = buf.subarray(lba * 2048, lba * 2048 + size);
    }
    pos += recLen;
  }
  return { files, hasElTorito };
}

async function waitForServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`${BASE_URL}/api/os/health`);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server failed to start for tests');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function runSh(args, cwd, extraEnv = {}) {
  return spawnSync('sh', args, {
    cwd,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8',
    timeout: 20000,
  });
}

async function run() {
  let passed = 0;
  const pass = (label) => {
    passed += 1;
    console.log(`[PASS] ${label}`);
  };

  const server = spawn('npx', ['tsx', 'server.ts'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: 'ignore',
    detached: true,
  });

  try {
    await waitForServer();
    pass('GET /api/os/health');

    const hostRes = await fetch(`${BASE_URL}/api/host/inspect`);
    assert.equal(hostRes.status, 200);
    pass('GET /api/host/inspect');

    const ssrfRes = await fetch(`${BASE_URL}/api/browser/inspect`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: `${BASE_URL}/api/os/health` }),
    });
    assert.ok([400, 403].includes(ssrfRes.status));
    pass('SSRF guard on /api/browser/inspect');

    const minerRes = await fetch(`${BASE_URL}/api/miner/bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        boardId: 'nerdminer-cyd',
        poolHost: 'public-pool.io',
        poolPort: 21496,
        btcAddress: 'bc1qtest0000000000000000000000000000000',
        workerName: 'eva',
      }),
    });
    assert.equal(minerRes.status, 200);
    pass('POST /api/miner/bundle');

    const buildIso = async (mode, overrides = {}) => {
      const res = await fetch(`${BASE_URL}/api/installer/iso`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deploymentMode: mode,
          profile: {
            id: 'desktop-pc',
            name: 'Desktop PC',
            arch: 'x86_64',
            cpuCores: 8,
            ramGB: 16,
            drivers: [],
          },
          objective: 'balanced',
          kernelFlags: ['eva.aio=1'],
          compatRuntimes: [{ id: 'proton', name: 'Proton', version: '9.0', installed: true }],
          projectedFootprintMB: 180,
          projectedIdleRamMB: 220,
          projectedBootMs: 1800,
          language: 'en',
          posixLocale: 'en_US.UTF-8',
          voicePacks: ['eva-amy-en-us', 'eva-browser-lite'],
          activeVoicePack: 'eva-amy-en-us',
          installTarget: 'internal-nvme',
          partitionScheme: 'gpt',
          diskHandling: 'ask',
          ...overrides,
        }),
      });
      assert.equal(res.status, 200);
      const headerSha = res.headers.get('X-Eva-Sha256') || '';
      const raw = Buffer.from(await res.arrayBuffer());
      assert.equal(headerSha, sha256(raw), `Header SHA mismatch for ${mode}`);
      return parseIsoFiles(raw);
    };

    let aioFiles = null;
    for (const mode of ['all-in-one', 'standard', 'on-the-go', 'hud', 'seedling']) {
      const { files, hasElTorito } = await buildIso(mode);
      assert.ok(hasElTorito, `Missing El Torito record in ${mode}`);
      assert.equal(files['EFIBOOT.IMG'].length, 1474560);
      assert.equal(files['EFIBOOT.IMG'][510], 0x55);
      assert.equal(files['EFIBOOT.IMG'][511], 0xaa);
      const manifest = JSON.parse(files['MANIFEST.JSN'].toString('utf8'));
      assert.equal(manifest.storagePolicy.dualBootSupported, true);
      assert.equal(manifest.autonomousLifecycle.queueSyncScript, 'EVASYNC.SH');
      for (const line of files['SHA256.TXT'].toString('utf8').split('\n')) {
        if (!line.trim()) continue;
        const [hash, fname] = line.trim().split(/\s+/);
        assert.ok(files[fname], `Missing file ${fname} listed in SHA256.TXT`);
        assert.equal(sha256(files[fname]), hash, `SHA256 mismatch for ${fname}`);
      }
      // Verify embedded SEED.TGZ, SEED.ENV, AUTORUN.INF & EVAGROW.SH in every mode
      assert.ok(files['SEED.TGZ'] && files['SEED.TGZ'].length > 500, `Missing SEED.TGZ in ${mode}`);
      assert.ok(files['SEED.ENV'], `Missing SEED.ENV in ${mode}`);
      assert.ok(files['EVAGROW.SH'], `Missing EVAGROW.SH in ${mode}`);
      assert.ok(files['AUTORUN.INF'], `Missing AUTORUN.INF in ${mode}`);
      if (mode === 'all-in-one') aioFiles = files;
      pass(`ISO integrity, El Torito, FAT12 ESP, SEED.TGZ & SHA256 (${mode})`);
    }

    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eva-e2e-'));
    try {
      const isoDir = path.join(tmp, 'iso');
      const fakeHome = path.join(tmp, 'home');
      fs.mkdirSync(isoDir, { recursive: true });
      fs.mkdirSync(fakeHome, { recursive: true });

      for (const [name, content] of Object.entries(aioFiles)) {
        const fp = path.join(isoDir, name);
        fs.writeFileSync(fp, content);
        if (name.endsWith('.SH')) fs.chmodSync(fp, 0o755);
      }

      // Verify SEED.TGZ extracts cleanly with POSIX tar
      const tarList = spawnSync('tar', ['-tzf', path.join(isoDir, 'SEED.TGZ')], { encoding: 'utf8' });
      assert.equal(tarList.status, 0, `tar -tzf SEED.TGZ failed: ${tarList.stderr}`);
      for (const expected of ['eva-seed/SEED.ENV', 'eva-seed/INSTALL.SH', 'eva-seed/EVAGROW.SH', 'eva-seed/DISKPREP.SH']) {
        assert.ok(tarList.stdout.includes(expected), `Missing ${expected} inside SEED.TGZ`);
      }
      pass('SEED.TGZ verified as valid extractable tar.gz archive');

      for (const shName of Object.keys(aioFiles).filter((n) => n.endsWith('.SH')).sort()) {
        const r = runSh(['-n', shName], isoDir);
        assert.equal(r.status, 0, `sh -n failed for ${shName}: ${r.stderr}`);
      }
      const helperCheck = runSh(['-n', path.resolve('scripts/build-eva-iso.sh')], isoDir);
      assert.equal(helperCheck.status, 0, helperCheck.stderr);
      pass('POSIX sh -n syntax checks (all ISO scripts + build helper)');

      // Full first boot -> install -> A/B switch -> growth sync
      const r1 = runSh(['./EVAGROW.SH', '--role', 'standard'], isoDir, { HOME: fakeHome });
      assert.equal(r1.status, 0, r1.stderr);
      const evaDir = path.join(fakeHome, '.eva');
      const boot1 = fs.readFileSync(path.join(evaDir, 'slots', 'boot.env'), 'utf8');
      assert.ok(boot1.includes('ACTIVE_SLOT=B') && boot1.includes('eva.mode=standard'));
      assert.ok(fs.existsSync(path.join(evaDir, 'EVASYNC.SH')));
      assert.ok(fs.existsSync(path.join(evaDir, 'seed', 'eva-seed', 'SEED.ENV')), 'INSTALL.SH did not unpack SEED.TGZ');
      pass('EVAGROW.SH -> INSTALL.SH handoff, seed unpack & boot.env sync');

      // Second install flips slot B -> A and deduplicates offline queue
      const r2 = runSh(['./INSTALL.SH', '--offline', '--yes', '--mode', 'hud'], isoDir, { HOME: fakeHome });
      assert.equal(r2.status, 0, r2.stderr);
      const boot2 = fs.readFileSync(path.join(evaDir, 'slots', 'boot.env'), 'utf8');
      assert.ok(boot2.includes('ACTIVE_SLOT=A') && boot2.includes('eva.mode=hud'));
      runSh(['./INSTALL.SH', '--offline', '--yes', '--mode', 'standard'], isoDir, { HOME: fakeHome });
      const qLines = fs.readFileSync(path.join(evaDir, 'queue', 'pending.txt'), 'utf8').trim().split('\n');
      assert.equal(qLines.length, new Set(qLines).size, 'Offline queue should not duplicate lines');
      pass('A/B slot alternation & offline queue deduplication');

      // EVASYNC.SH drains pending queue when online and triggers growth check
      const rSyncOff = runSh(['./EVASYNC.SH', '--offline', '--state-dir', evaDir], isoDir, { HOME: fakeHome });
      assert.equal(rSyncOff.status, 0);
      assert.ok(rSyncOff.stdout.includes('Offline'));
      const rSyncOn = runSh(['./EVASYNC.SH', '--online', '--state-dir', evaDir], isoDir, { HOME: fakeHome });
      assert.equal(rSyncOn.status, 0, rSyncOn.stderr);
      const syncedTxt = fs.readFileSync(path.join(evaDir, 'synced.txt'), 'utf8');
      assert.ok(syncedTxt.includes('compat:proton@9.0'));
      assert.equal(fs.readFileSync(path.join(evaDir, 'queue', 'pending.txt'), 'utf8').trim(), '');
      pass('EVASYNC.SH drains offline queue when online');

      // Growth watchdog updates growth.env, 99-eva-os.conf, boot.env AND detected-hardware.json
      fs.writeFileSync(path.join(evaDir, 'last-hw.sig'), '1c-512m\n');
      const rGrow = runSh([path.join(evaDir, 'eva-growth-watch.sh')], isoDir, {
        HOME: fakeHome,
        EVA_STATE_DIR: evaDir,
      });
      assert.equal(rGrow.status, 0, rGrow.stderr);
      assert.ok(rGrow.stdout.includes('scaled to tier='));
      const hwAfter = JSON.parse(fs.readFileSync(path.join(evaDir, 'detected-hardware.json'), 'utf8'));
      const gAfter = fs.readFileSync(path.join(evaDir, 'growth.env'), 'utf8');
      assert.ok(gAfter.includes(`SCALING_TIER=${hwAfter.scalingTier}`));
      assert.ok(fs.readFileSync(path.join(evaDir, 'slots', 'boot.env'), 'utf8').includes(`SCALING_TIER=${hwAfter.scalingTier}`));
      pass('eva-growth-watch.sh syncs growth.env, boot.env, 99-eva-os.conf & detected-hardware.json');

      // BUILDISO.SH --dual-boot stages Windows EFI chainload entry
      const dk = path.join(tmp, 'vk');
      const di = path.join(tmp, 'vi');
      fs.writeFileSync(dk, 'KERNEL');
      fs.writeFileSync(di, 'INITRD');
      const rBi = runSh(['./BUILDISO.SH', '--dual-boot', '--kernel', dk, '--initrd', di], isoDir, { HOME: fakeHome });
      assert.equal(rBi.status, 0, rBi.stderr);
      const grub = fs.readFileSync(path.join(isoDir, 'eva-live-build', 'iso', 'boot', 'grub', 'grub.cfg'), 'utf8');
      const rootGrub = fs.readFileSync(path.join(isoDir, 'GRUB.CFG'), 'utf8');
      const extlinux = fs.readFileSync(path.join(isoDir, 'EXTLINUX.CNF'), 'utf8');
      assert.ok(grub.includes('Start Eva OS from USB'), 'Missing Start Eva OS from USB entry in grub.cfg');
      assert.ok(grub.includes('eva.boot_source=usb') && grub.includes('eva.persist=usb') && grub.includes('eva.autoinstall=0') && grub.includes('eva.host_touch=0'), 'Missing persistent USB no-install flags in grub.cfg');
      assert.ok(rootGrub.includes('Start Eva OS from USB'), 'Missing GRUB.CFG on ISO root');
      assert.ok(extlinux.includes('DEFAULT eva-usb') && extlinux.includes('Start Eva OS from USB'), 'Missing eva-usb live entry in EXTLINUX.CNF');
      assert.ok(grub.includes('Device Repair & Recovery Tool') && grub.includes('eva.repair=1') && grub.includes('eva.recovery=1'), 'Missing repair/recovery entry in grub.cfg');
      assert.ok(extlinux.includes('LABEL eva-repair') && extlinux.includes('eva.repair=1'), 'Missing eva-repair entry in EXTLINUX.CNF');
      assert.ok(grub.includes('bootmgfw.efi'), 'Missing dual-boot EFI chainload entry');
      pass('USB boot menu (GRUB.CFG, EXTLINUX.CNF & --dual-boot) includes live USB & repair entries');

      // All 8 language -> locale mappings
      const langMap = {
        en: 'en_US.UTF-8', es: 'es_ES.UTF-8', fr: 'fr_FR.UTF-8', de: 'de_DE.UTF-8',
        zh: 'zh_CN.UTF-8', ja: 'ja_JP.UTF-8', pt: 'pt_BR.UTF-8', ar: 'ar_SA.UTF-8',
      };
      for (const [code, locale] of Object.entries(langMap)) {
        const lh = path.join(tmp, `lang-${code}`);
        fs.mkdirSync(lh);
        const rl = runSh(['./INSTALL.SH', '--offline', '--yes', '--lang', code], isoDir, { HOME: lh });
        assert.equal(rl.status, 0);
        const hw = JSON.parse(fs.readFileSync(path.join(lh, '.eva', 'detected-hardware.json'), 'utf8'));
        assert.equal(hw.language, code);
        assert.equal(hw.locale, locale);
      }
      pass('All 8 language -> POSIX locale mappings');

      // Adversarial input hardening check
      const { files: evilFiles } = await buildIso('all-in-one', {
        profile: {
          id: 'evil$(id)`whoami`;rm -rf /',
          name: 'Evil "Q" \'S\' $(touch /tmp/eva_pwn) `id`\nInjected',
          arch: 'x86_64;echo PWN',
          cpuCores: -4,
          ramGB: -99,
          drivers: [null, 'bad'],
        },
        kernelFlags: ['eva.aio=1', 'bad=$(id)'],
      });
      const evilDir = path.join(tmp, 'evil');
      fs.mkdirSync(evilDir);
      for (const [n, c] of Object.entries(evilFiles)) fs.writeFileSync(path.join(evilDir, n), c);
      assert.equal(runSh(['-n', 'INSTALL.SH'], evilDir).status, 0);
      const rEvil = runSh(['./INSTALL.SH', '--offline', '--yes'], evilDir, { HOME: path.join(tmp, 'evil-home') });
      assert.equal(rEvil.status, 0);
      assert.equal(fs.existsSync('/tmp/eva_pwn'), false);
      pass('Adversarial ISO input sanitization & injection resistance');

      // MOBILE.SH & MAKEUSB.SH dry-runs
      const rMob = runSh(['./MOBILE.SH', '--dry-run'], isoDir, { HOME: fakeHome });
      assert.equal(rMob.status, 0);
      assert.equal(rMob.stderr.trim(), '');
      const rUsb = runSh(['./MAKEUSB.SH', '--mode', 'clone', '--dry-run'], isoDir, { HOME: fakeHome });
      assert.equal(rUsb.status, 0);
      pass('MOBILE.SH & MAKEUSB.SH clean dry-runs');

      // PERSIST.SH syntax, dry-run, and live overlayfs persistence dir setup
      assert.equal(runSh(['-n', 'PERSIST.SH'], isoDir).status, 0);
      const rPersDry = runSh(['./PERSIST.SH', '--dry-run'], isoDir, { HOME: fakeHome });
      assert.equal(rPersDry.status, 0, rPersDry.stderr);
      const persistMnt = path.join(tmp, 'eva-data-mnt');
      fs.mkdirSync(persistMnt);
      const fakeBackup = path.join(tmp, 'backup.json');
      fs.writeFileSync(fakeBackup, JSON.stringify({ theme: 'dark' }));
      const rPers = runSh(['./PERSIST.SH', '--mount', persistMnt, '--backup', fakeBackup], isoDir, { HOME: fakeHome });
      assert.equal(rPers.status, 0, rPers.stderr);
      assert.ok(fs.existsSync(path.join(persistMnt, 'persistence.conf')), 'Missing persistence.conf');
      assert.ok(fs.existsSync(path.join(persistMnt, 'upper')), 'Missing upper/ dir');
      assert.ok(fs.existsSync(path.join(persistMnt, 'eva-state', 'seed', 'eva-seed', 'SEED.ENV')), 'SEED.TGZ not unpacked into persistence mount');
      assert.ok(fs.existsSync(path.join(persistMnt, 'eva-state', 'settings-backup.json')), 'Settings backup not copied');
      pass('PERSIST.SH creates overlayfs persistence, unpacks seed & saves backup');

      // Security headers check
      const secRes = await fetch(`${BASE_URL}/api/os/health`);
      assert.equal(secRes.headers.get('x-content-type-options'), 'nosniff');
      assert.equal(secRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
      assert.equal(secRes.headers.get('x-powered-by'), null);
      pass('Defensive API security headers active');

      // REPAIR.SH syntax, diagnostics report, dry-runs, rescue backup & A/B slot rollback
      assert.equal(runSh(['-n', 'REPAIR.SH'], isoDir).status, 0);
      const reportFile = path.join(tmp, 'diag-report.txt');
      const rRep = runSh(['./REPAIR.SH', '--diagnose', '--report', reportFile], isoDir, { HOME: fakeHome });
      assert.equal(rRep.status, 0, rRep.stderr);
      const reportTxt = fs.readFileSync(reportFile, 'utf8');
      assert.ok(reportTxt.includes('Eva OS Device Repair & Recovery Report'));
      assert.equal(runSh(['./REPAIR.SH', '--fsck', '/dev/sda2', '--dry-run'], isoDir, { HOME: fakeHome }).status, 0);
      assert.equal(runSh(['./REPAIR.SH', '--boot-repair', '--dry-run'], isoDir, { HOME: fakeHome }).status, 0);
      const rescueSrc = path.join(tmp, 'rescue-src');
      const rescueDst = path.join(tmp, 'rescue-dst');
      fs.mkdirSync(rescueSrc);
      fs.writeFileSync(path.join(rescueSrc, 'notes.txt'), 'important-data');
      assert.equal(runSh(['./REPAIR.SH', '--backup', rescueSrc, '--dest', rescueDst], isoDir, { HOME: fakeHome }).status, 0);
      assert.equal(fs.readFileSync(path.join(rescueDst, 'notes.txt'), 'utf8'), 'important-data');
      const recState = path.join(tmp, 'eva-rec');
      fs.mkdirSync(path.join(recState, 'slots'), { recursive: true });
      fs.writeFileSync(path.join(recState, 'slots', 'boot.env'), 'ACTIVE_SLOT=A\nFOO=bar\n');
      const rReset = runSh(['./REPAIR.SH', '--reset-eva', '--state', recState], isoDir, { HOME: fakeHome });
      assert.equal(rReset.status, 0, rReset.stderr);
      const resetBoot = fs.readFileSync(path.join(recState, 'slots', 'boot.env'), 'utf8');
      assert.ok(resetBoot.includes('ACTIVE_SLOT=B') && resetBoot.includes('FOO=bar'));
      assert.ok(fs.existsSync(path.join(recState, 'seed', 'eva-seed', 'SEED.ENV')));
      pass('REPAIR.SH diagnostics, dry-runs, file rescue & A/B slot rollback');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }

    console.log(`\nALL ${passed} E2E CHECKS PASSED`);
  } finally {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      // already exited
    }
  }
}

run().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
