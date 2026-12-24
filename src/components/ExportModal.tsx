import { useEffect, useState } from 'react';
import { Check, Copy, Disc, Download, X, AlertCircle, Eye } from 'lucide-react';
import type {
  CompatRuntime,
  DeploymentMode,
  HardwareProfile,
  OptimizationObjective,
} from '../types.ts';
import {
  computeProfileMetrics,
  generateBootstrapScript,
  generateManifestJson,
  generateWindowsInstaller,
} from '../data/presets.ts';
import { DEPLOYMENT_MODES, getDeploymentModeMeta } from '../data/deployments.ts';
import { useI18n } from '../i18n/index.tsx';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  profile: HardwareProfile;
  objective: OptimizationObjective;
  kernelFlags: string[];
  compatRuntimes: CompatRuntime[];
  initialMode?: DeploymentMode;
  initialTab?: ExportTab;
  onPreviewHud?: () => void;
  installedVoicePacks?: string[];
  activeVoicePackId?: string;
}

export type ExportTab = 'iso' | 'recovery' | 'script' | 'powershell' | 'manifest';

const ISO_CONTENTS = [
  { name: '/BOOTSECT.BIN', desc: '16-bit x86 Legacy BIOS MBR & El Torito bootloader' },
  { name: '/EFIBOOT.IMG', desc: '1.44 MB FAT12 ESP: BOOTX64, BOOTAA64, BOOTIA32, BOOTRISCV64.EFI' },
  { name: '/INSTALL.SH', desc: 'Self-installer (detects target, calls DISKPREP.SH & MAKEUSB.SH)' },
  { name: '/DISKPREP.SH', desc: 'Disk picker, unallocated formatter & --dual-boot free-space check' },
  { name: '/MAKEUSB.SH', desc: 'Flash ISO or clone portable Eva OS onto another USB drive' },
  { name: '/EVASYNC.SH', desc: 'Drains offline queue/pending.txt when online & runs growth watchdog' },
  { name: '/PERSIST.SH', desc: 'Prepares EVA_DATA overlayfs persistence, seed & settings backup on USB' },
  { name: '/REPAIR.SH', desc: 'Device repair & recovery: diagnostics, fsck, EFI check, backup & slot rollback' },
  { name: '/INSTALL.PS1', desc: 'Windows 11 / Windows-on-ARM PowerShell self-installer' },
  { name: '/MOBILE.SH', desc: 'Android phone & tablet bootstrap (Termux / Winlator / Waydroid)' },
  { name: '/AUTOINST.CFG', desc: 'Unattended auto-install answer file (target, GPT/MBR, disk policy)' },
  { name: '/USERDATA.YML', desc: 'Cloud-init seed for automated server & VM deployment' },
  { name: '/CONFIG.TXT', desc: 'Raspberry Pi 4 / 5 firmware boot config' },
  { name: '/CMDLINE.TXT', desc: 'SBC auto-install kernel command line' },
  { name: '/EXTLINUX.CNF', desc: 'U-Boot boot menu (Start from USB, Install, RAM) for ARM & RISC-V' },
  { name: '/GRUB.CFG', desc: 'USB boot menu (default: Start Eva OS from USB without installing)' },
  { name: '/MANIFEST.JSN', desc: 'Universal v2 manifest (storage policy, generic network & input drivers)' },
  { name: '/PROTON.CFG', desc: 'Proton, Wine, DXVK, Box64 & Winlator defaults' },
  { name: '/BUILDISO.SH', desc: 'Fetches Alpine kernel, verifies SHA-256 & adds --dual-boot GRUB entry' },
  { name: '/SEED.TGZ', desc: 'Self-contained extractable Eva OS seed archive (also in /EFI/EVA)' },
  { name: '/SEED.ENV', desc: 'Embedded seed profile, language, storage & voice metadata' },
  { name: '/AUTORUN.INF', desc: 'USB drive label metadata (Eva OS Seed USB)' },
  { name: '/SHA256.TXT', desc: 'SHA-256 integrity checksums for every embedded file' },
];

const BOOT_TARGETS = [
  'x86 Legacy BIOS (MBR)',
  'x86_64 UEFI',
  'ARM64 / AArch64 UEFI',
  'IA32 32-bit UEFI',
  'RISC-V 64 UEFI',
  'Raspberry Pi 4 / 5',
  'U-Boot ARM / RISC-V',
  'Android / Tablet (Termux)',
];

export function ExportModal({
  open,
  onClose,
  profile,
  objective,
  kernelFlags,
  compatRuntimes,
  initialMode = 'all-in-one',
  initialTab = 'iso',
  onPreviewHud,
  installedVoicePacks = [],
  activeVoicePackId = 'eva-amy-en-us',
}: ExportModalProps) {
  const { lang, languageMeta } = useI18n();
  const [tab, setTab] = useState<ExportTab>(initialTab);
  const [deployMode, setDeployMode] = useState<DeploymentMode>(initialMode);
  const [copied, setCopied] = useState(false);
  const [buildingIso, setBuildingIso] = useState(false);
  const [isoError, setIsoError] = useState<string | null>(null);
  const [installTarget, setInstallTarget] = useState<
    'ask' | 'internal-nvme' | 'sata-ssd' | 'usb-removable' | 'sdcard'
  >('ask');
  const [partitionScheme, setPartitionScheme] = useState<'gpt' | 'mbr'>('gpt');
  const [diskHandling, setDiskHandling] = useState<'ask' | 'format-unallocated' | 'free-space'>(
    'ask',
  );
  const [isoResult, setIsoResult] = useState<{
    fileName: string;
    sizeBytes: number;
    sha256: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setDeployMode(initialMode);
      setTab(initialTab);
      setIsoResult(null);
      setIsoError(null);
    }
  }, [open, initialMode, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const modeMeta = getDeploymentModeMeta(deployMode);
  const metrics = computeProfileMetrics(profile, objective);
  const mergedKernelFlags = Array.from(new Set([...kernelFlags, ...modeMeta.kernelFlags]));
  const targetIsoName = `eva-${modeMeta.filePrefix}-${profile.id}.iso`;

  const recoveryCheatsheet = [
    `# Eva OS USB Repair, Persistence & Boot Builder Cheatsheet (${profile.name})`,
    '',
    '# 1) Upgrade sandbox ISO into a full live-booting Linux kernel USB ISO (run on Linux):',
    'sh BUILDISO.SH --fetch-kernel --verify-sha256',
    '#    Add Windows dual-boot EFI chainload entry:',
    'sh BUILDISO.SH --fetch-kernel --verify-sha256 --dual-boot',
    '#    Windows (WSL2 or Docker Desktop):',
    'powershell -ExecutionPolicy Bypass -File scripts\\build-eva-iso.ps1 -DualBoot',
    '',
    '# 2) Prepare persistent live USB storage (EVA_DATA overlayfs + seed + settings backup):',
    'sh PERSIST.SH --dry-run',
    'sh PERSIST.SH --usb /dev/sdX2 --label EVA_DATA',
    'sh PERSIST.SH --mount /mnt/eva-data --backup eva-settings-backup.json',
    '',
    '# 3) Device Repair & Recovery Tool (leave host OS untouched unless confirmed):',
    'sh REPAIR.SH --diagnose',
    'sh REPAIR.SH --diagnose --report eva-diag-report.txt',
    'sh REPAIR.SH --fsck /dev/sda2 --dry-run',
    'sh REPAIR.SH --boot-repair --dry-run',
    'sh REPAIR.SH --backup /mnt/broken-drive/Users --dest /mnt/usb-backup',
    'sh REPAIR.SH --reset-eva --state ~/.eva',
    '',
    '# 4) Disk prep (unallocated/RAW drives) & clone to a second USB drive:',
    'sh DISKPREP.SH --dry-run',
    'sh MAKEUSB.SH --mode clone --dry-run',
    '',
  ].join('\n');

  const textContent =
    tab === 'recovery'
      ? recoveryCheatsheet
      : tab === 'script'
        ? generateBootstrapScript(profile, objective, mergedKernelFlags, compatRuntimes)
        : tab === 'powershell'
          ? generateWindowsInstaller(profile, objective, mergedKernelFlags, compatRuntimes, deployMode)
          : generateManifestJson(profile, objective, mergedKernelFlags, compatRuntimes);

  const textFileName =
    tab === 'recovery'
      ? `eva-usb-recovery-${profile.id}.txt`
      : tab === 'script'
        ? `eva-${modeMeta.filePrefix}-${profile.id}.sh`
        : tab === 'powershell'
          ? `eva-${modeMeta.filePrefix}-${profile.id}.ps1`
          : `eva-${modeMeta.filePrefix}-manifest-${profile.id}.json`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be restricted in sandboxed frames
    }
  };

  const handleDownloadText = () => {
    const blob = new Blob([textContent], {
      type: tab === 'manifest' ? 'application/json' : 'text/plain',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = textFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleBuildIso = async () => {
    setIsoError(null);
    setBuildingIso(true);
    try {
      const resp = await fetch('/api/installer/iso', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deploymentMode: deployMode,
          profile: {
            id: profile.id,
            name: profile.name,
            tierLabel: profile.tierLabel,
            arch: profile.arch,
            cpuModel: profile.cpuModel,
            cpuCores: profile.cpuCores,
            ramGB: profile.ramGB,
            accelerator: profile.accelerator,
            storage: profile.storage,
            network: profile.network,
            powerWatts: profile.powerWatts,
            seedSizeMB: modeMeta.seedMB,
            drivers: profile.drivers,
            defaultTuning: profile.defaultTuning,
          },
          objective,
          kernelFlags: mergedKernelFlags,
          compatRuntimes: compatRuntimes.map((r) => ({
            id: r.id,
            name: r.name,
            version: r.version,
            installed: r.installed,
            envHint: r.envHint,
          })),
          projectedFootprintMB: metrics.footprintMB,
          projectedIdleRamMB: metrics.idleRamMB,
          projectedBootMs: metrics.bootMs,
          language: lang,
          posixLocale: languageMeta.posixLocale,
          voicePacks: installedVoicePacks,
          activeVoicePack: activeVoicePackId,
          installTarget,
          partitionScheme,
          diskHandling,
        }),
      });

      if (!resp.ok) {
        const errBody = await resp.json().catch(() => ({}));
        setIsoError(errBody?.error || 'Failed to build universal ISO image.');
        return;
      }

      const fileName = resp.headers.get('X-Eva-Filename') || targetIsoName;
      const sha256 = resp.headers.get('X-Eva-Sha256') || '';
      const blob = await resp.blob();

      setIsoResult({
        fileName,
        sizeBytes: blob.size,
        sha256,
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setIsoError(err instanceof Error ? err.message : 'Unable to reach ISO builder endpoint.');
    } finally {
      setBuildingIso(false);
    }
  };

  const displayIsoContents =
    deployMode === 'all-in-one'
      ? [
          { name: '/AIO.CFG', desc: 'All-in-One auto-detect & first-boot expansion policy (18 MB seed)' },
          { name: '/EVAGROW.SH', desc: 'First-boot expander: detects role, expands needed modules & upgrades' },
          { name: '/OTG.CFG', desc: 'Embedded On-the-Go portable USB/microSD role config' },
          { name: '/HUD.CFG', desc: 'Embedded OLED-black HUD display role config' },
          { name: '/SEEDLING.CFG', desc: 'Embedded 12 MB Seedling sprout role config' },
          ...ISO_CONTENTS,
        ]
      : deployMode === 'standard'
        ? ISO_CONTENTS
        : [
            { name: `/${modeMeta.configFile}`, desc: `${modeMeta.label} configuration & kernel flags` },
            ...ISO_CONTENTS,
          ];

  return (
    <div
      className="fixed inset-0 z-[950] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl rounded-xl bg-white dark:bg-[#121923] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 id="export-modal-title" className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Deploy Eva OS
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {profile.name} · {modeMeta.label} · Multi-Arch BIOS + UEFI + SBC + Mobile
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Deployment Profile Selector */}
        <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D131C] space-y-2">
          {DEPLOYMENT_MODES.filter((m) => m.id === 'all-in-one').map((aio) => {
            const active = deployMode === aio.id;
            return (
              <button
                key={aio.id}
                type="button"
                onClick={() => {
                  setDeployMode(aio.id);
                  setIsoResult(null);
                }}
                className={`w-full px-3.5 py-2.5 rounded-lg border text-left transition-colors flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                  active
                    ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/20 border-[#0067C0] dark:border-[#60A5FA]'
                    : 'bg-white/75 dark:bg-slate-800/50 border-slate-200/90 dark:border-slate-700/70 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {aio.label}
                    </span>
                    <span className="text-[10px] font-medium text-[#0067C0] dark:text-[#60A5FA]">
                      Recommended
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                    {aio.tagline}
                  </div>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                  {aio.seedMB} MB · /{aio.configFile}
                </span>
              </button>
            );
          })}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {DEPLOYMENT_MODES.filter((m) => m.id !== 'all-in-one').map((m) => {
              const active = deployMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setDeployMode(m.id);
                    setIsoResult(null);
                  }}
                  className={`p-2 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#0067C0]/10 dark:bg-[#3B82F6]/20 border-[#0067C0] dark:border-[#60A5FA]'
                      : 'bg-white/75 dark:bg-slate-800/50 border-slate-200/90 dark:border-slate-700/70 hover:bg-white dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {m.shortLabel}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {m.seedMB} MB
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                    {m.configFile}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E141D]">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto">
            {(
              [
                { id: 'iso', label: 'Bootable .iso' },
                { id: 'recovery', label: 'Recovery / USB' },
                { id: 'script', label: 'install.sh' },
                { id: 'powershell', label: 'install.ps1' },
                { id: 'manifest', label: 'manifest.json' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  tab === item.id
                    ? 'bg-white dark:bg-[#121923] text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {deployMode === 'hud' && onPreviewHud && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreviewHud();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-cyan-500/40 text-[#0067C0] dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/40 transition-colors whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" />
                Preview HUD
              </button>
            )}
            {tab !== 'iso' && (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadText}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              </>
            )}
          </div>
        </div>

        {/* Body */}
        {tab === 'iso' ? (
          <div className="p-6 overflow-auto space-y-5 flex-1">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 dark:bg-[#0E141D] border border-slate-200 dark:border-slate-800">
              <div className="flex items-start gap-3">
                <Disc className="w-6 h-6 text-[#0067C0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono">
                    {targetIsoName}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {modeMeta.description}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleBuildIso}
                disabled={buildingIso}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#0067C0] hover:bg-[#005BA1] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                {buildingIso ? 'Building ISO...' : `Build ${modeMeta.shortLabel} .iso`}
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Persistence & Root
                </div>
                <div className="font-medium text-slate-900 dark:text-slate-100">{modeMeta.persistence}</div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 pt-1 break-all">
                  {modeMeta.kernelFlags.join(' ')}
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  UI Shell & Seed Target
                </div>
                <div className="font-medium text-slate-900 dark:text-slate-100">{modeMeta.uiShell}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  Stage-1 seed: <span className="font-mono tabular-nums">{modeMeta.seedMB} MB</span> · Config: <span className="font-mono">/{modeMeta.configFile}</span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E141D] space-y-3">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Install Target &amp; Storage Setup
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Written into <span className="font-mono">/AUTOINST.CFG</span> and <span className="font-mono">/MANIFEST.JSN</span> for <span className="font-mono">DISKPREP.SH</span> and <span className="font-mono">INSTALL.SH</span>.
                </p>
              </div>
              <div className="grid sm:grid-cols-3 gap-3 text-xs">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Default install target
                  </span>
                  <select
                    value={installTarget}
                    onChange={(e) => {
                      setInstallTarget(
                        e.target.value as
                          | 'ask'
                          | 'internal-nvme'
                          | 'sata-ssd'
                          | 'usb-removable'
                          | 'sdcard',
                      );
                      setIsoResult(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121923] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/40"
                  >
                    <option value="ask">Ask interactively on boot</option>
                    <option value="internal-nvme">Internal NVMe SSD</option>
                    <option value="sata-ssd">SATA SSD / HDD</option>
                    <option value="usb-removable">Removable USB drive</option>
                    <option value="sdcard">SD / microSD card</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Partition scheme
                  </span>
                  <select
                    value={partitionScheme}
                    onChange={(e) => {
                      setPartitionScheme(e.target.value as 'gpt' | 'mbr');
                      setIsoResult(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121923] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/40"
                  >
                    <option value="gpt">GPT (UEFI)</option>
                    <option value="mbr">MBR (Legacy BIOS)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    Disk handling
                  </span>
                  <select
                    value={diskHandling}
                    onChange={(e) => {
                      setDiskHandling(
                        e.target.value as 'ask' | 'format-unallocated' | 'free-space',
                      );
                      setIsoResult(null);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#121923] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0067C0]/40"
                  >
                    <option value="ask">Ask / Detect disk state</option>
                    <option value="format-unallocated">Auto-format unallocated</option>
                    <option value="free-space">Dual-boot / Free space (preserve OS)</option>
                  </select>
                </label>
              </div>
            </div>

            {isoError && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 text-xs text-rose-800 dark:text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{isoError}</span>
              </div>
            )}

            {isoResult && (
              <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                  <span>Downloaded {isoResult.fileName}</span>
                  <span className="font-mono tabular-nums">{(isoResult.sizeBytes / 1024 / 1024).toFixed(2)} MB</span>
                </div>
                {isoResult.sha256 && (
                  <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 break-all">
                    SHA-256: {isoResult.sha256}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Included boot & install targets
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                {BOOT_TARGETS.map((target) => (
                  <div
                    key={target}
                    className="px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60"
                  >
                    {target}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Embedded Universal ISO contents
              </h4>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                {displayIsoContents.map((file) => (
                  <div key={file.name} className="px-4 py-2 flex items-baseline justify-between gap-4 text-xs">
                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100 shrink-0">
                      {file.name}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 text-right">
                      {file.desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 space-y-1.5 text-[11px] text-amber-950 dark:text-amber-100 leading-relaxed">
              <div className="font-semibold text-amber-900 dark:text-amber-200">
                Before flashing: kernel, unallocated drives &amp; secondary USB
              </div>
              <p>
                <strong>Seed included on USB:</strong> Every ISO now embeds <span className="font-mono">/SEED.TGZ</span> (extractable POSIX tar.gz archive), <span className="font-mono">/SEED.ENV</span>, and <span className="font-mono">/EVAGROW.SH</span> on both the ISO root and inside <span className="font-mono">/EFI/EVA</span> on the FAT12 ESP, and <span className="font-mono">INSTALL.SH</span> unpacks it automatically into <span className="font-mono">~/.eva/seed/</span> (or <span className="font-mono">/var/lib/eva/seed/</span>).
              </p>
              <p>
                <strong>USB boot menu &amp; device recovery:</strong> Both <span className="font-mono">/GRUB.CFG</span> (x86/UEFI) and <span className="font-mono">/EXTLINUX.CNF</span> (ARM/RISC-V) default to <strong>Start Eva OS from USB (Persistent Live &mdash; No Install)</strong>, and include <strong>Device Repair &amp; Recovery Tool</strong> (<span className="font-mono">sh REPAIR.SH</span> for diagnostics, SMART/disk checks, <span className="font-mono">fsck</span>, EFI boot checks, file rescue, and A/B slot rollback).
              </p>
              <p>
                <strong>Bare-metal Linux kernel:</strong> This cloud sandbox lacks <span className="font-mono">xorriso</span> and <span className="font-mono">grub-mkrescue</span>, so BIOS/UEFI boots the Eva pre-boot diagnostic screen directly from USB. Run <span className="font-mono">sh BUILDISO.SH --fetch-kernel</span> on Linux to fetch official Alpine <span className="font-mono">vmlinuz-lts</span> + <span className="font-mono">initramfs-lts</span> (with SHA-256 check) and pack a full live-booting Linux ISO.
              </p>
              <p>
                <strong>Pick a drive or format unallocated/RAW storage:</strong> Run <span className="font-mono">sh DISKPREP.SH --dry-run</span> first to inspect disks, then <span className="font-mono">sh DISKPREP.SH</span> to partition and format unallocated or unformatted drives (GPT/MBR + A/B root layout) while blocking overwrites of your active OS disk.
              </p>
              <p>
                <strong>Deploy to another USB drive:</strong> Run <span className="font-mono">sh MAKEUSB.SH --mode iso</span> to flash the ISO image, or <span className="font-mono">sh MAKEUSB.SH --mode clone</span> to partition and clone a portable Eva OS USB stick.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-6 overflow-auto bg-slate-950 text-slate-200 flex-1">
            <pre className="font-mono text-xs leading-relaxed whitespace-pre-wrap break-words">
              {textContent}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
