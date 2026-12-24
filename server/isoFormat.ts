const ISO_SECTOR = 2048;

function writeBothEndianU16(buf: Buffer, offset: number, val: number) {
  buf.writeUInt16LE(val, offset);
  buf.writeUInt16BE(val, offset + 2);
}

function writeBothEndianU32(buf: Buffer, offset: number, val: number) {
  buf.writeUInt32LE(val, offset);
  buf.writeUInt32BE(val, offset + 4);
}

function writeAsciiPadded(buf: Buffer, offset: number, length: number, text: string) {
  buf.fill(0x20, offset, offset + length);
  const sliced = text.toUpperCase().replace(/[^A-Z0-9_.\- ]/g, '_').slice(0, length);
  buf.write(sliced, offset, 'ascii');
}

function makeIsoDateBytes(date: Date): Buffer {
  const b = Buffer.alloc(7);
  b[0] = date.getUTCFullYear() - 1900;
  b[1] = date.getUTCMonth() + 1;
  b[2] = date.getUTCDate();
  b[3] = date.getUTCHours();
  b[4] = date.getUTCMinutes();
  b[5] = date.getUTCSeconds();
  b[6] = 0;
  return b;
}

function makeIsoDateAscii(date: Date): string {
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}00`;
}

function makeDirRecord(opts: {
  lba: number;
  size: number;
  isDir: boolean;
  identifier: Buffer;
  date: Date;
}): Buffer {
  const idLen = opts.identifier.length;
  const pad = idLen % 2 === 0 ? 1 : 0;
  const totalLen = 33 + idLen + pad;
  const rec = Buffer.alloc(totalLen, 0);

  rec[0] = totalLen;
  rec[1] = 0;
  writeBothEndianU32(rec, 2, opts.lba);
  writeBothEndianU32(rec, 10, opts.size);
  makeIsoDateBytes(opts.date).copy(rec, 18);
  rec[25] = opts.isDir ? 0x02 : 0x00;
  rec[26] = 0;
  rec[27] = 0;
  writeBothEndianU16(rec, 28, 1);
  rec[32] = idLen;
  opts.identifier.copy(rec, 33);
  return rec;
}

// Verified 16-bit x86 real-mode El Torito / MBR boot code (50 bytes, CS:IP normalized to 0x0000:0x7C05)
const BIOS_BOOT_CODE_HEX =
  'ea057c0000fa31c08ed88ec08ed0bc007cfbb80300cd10be327cac84c07409b40ebb0700cd10ebf230e4cd16cd19faf4ebfd';

// Verified 64-bit MS-ABI x86_64 UEFI PE32+ application code (64 bytes, mapped at RVA 0x1000)
// Allocates EFI_INPUT_KEY on writable stack [rsp+0x28] (W^X safe, zero writes to .text)
export const EFI_X64_CODE_HEX =
  '4883ec3848895c24204889d3488b4b40ff5130488b4b40488d1522000000ff5108488b4b30488d542428ff51084885c075ef31c0488b5c24204883c438c39090';

// Verified 64-bit AAPCS64 ARM64/AArch64 UEFI PE32+ application code (88 bytes, mapped at RVA 0x1000)
// Allocates EFI_INPUT_KEY on writable stack [sp, #24] (W^X safe, zero writes to .text)
export const EFI_AA64_CODE_HEX =
  'fd7bbea9f30b00f9f30301aa682240f9e00308aa091940f920013fd6682240f9e00308aaa1010010090540f920013fd6681a40f9e00308aae1630091090540f920013fd660ffffb5e0031faaf30b40f9fd7bc2a8c0035fd6';

// Verified 32-bit cdecl IA32 x86 UEFI PE32 application code (64 bytes, mapped at RVA 0x1000)
const EFI_IA32_CODE_HEX =
  '53568b5c24108b432c50ff501883c404e8000000005e81c62b0000008b432c5650ff500483c40883ec0489e68b43245650ff500483c40c85c075ec31c05e5bc3';

// Verified 64-bit RV64I RISC-V UEFI PE32+ application code (88 bytes, mapped at RVA 0x1000)
export const EFI_RV64_CODE_HEX =
  '130101fe233c110023388100138405000335040483320503e780020003350404970500009385850383328500e7800200033504039305010083328500e7800200e31805fe1305000003340101833081011301010267800000';

function alignUp(val: number, align: number): number {
  return Math.ceil(val / align) * align;
}

function computePeChecksum(buf: Buffer, checksumOffset: number): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i += 2) {
    if (i === checksumOffset || i === checksumOffset + 2) continue;
    const word = i + 1 < buf.length ? buf.readUInt16LE(i) : buf[i];
    sum += word;
    sum = (sum & 0xffff) + (sum >>> 16);
  }
  sum = (sum & 0xffff) + (sum >>> 16);
  return (sum + buf.length) >>> 0;
}

export function buildBiosBootSector(message: string): Buffer {
  const sector = Buffer.alloc(512, 0);
  const code = Buffer.from(BIOS_BOOT_CODE_HEX, 'hex');
  code.copy(sector, 0);

  // Stop strictly before MBR Disk Signature at offset 440..443 (reserved 444..445)
  const maxMsgBytes = 440 - code.length - 1;
  const msgClean = message.replace(/\r?\n/g, '\r\n').slice(0, maxMsgBytes);
  sector.write(msgClean, code.length, 'ascii');
  sector[code.length + msgClean.length] = 0;

  // Valid non-zero deterministic MBR disk signature ("EVA1") and zeroed reserved word
  sector.writeUInt32LE(0x31415645, 440);
  sector.writeUInt16LE(0x0000, 444);

  sector[510] = 0x55;
  sector[511] = 0xaa;
  return sector;
}

export function buildUefiPe32Plus(machineType: number, codeHex: string, message: string): Buffer {
  const code = Buffer.from(codeHex, 'hex');
  const utf16Msg = Buffer.from(`${message.replace(/\r?\n/g, '\r\n')}\0`, 'utf16le');
  const rawSectionData = Buffer.concat([code, utf16Msg]);

  const fileAlign = 0x200;
  const secAlign = 0x1000;
  const headersSize = 0x200;
  const rawDataSize = alignUp(rawSectionData.length, fileAlign);
  const virtSize = rawSectionData.length;
  const sizeOfImage = alignUp(secAlign + virtSize, secAlign);

  const pe = Buffer.alloc(headersSize + rawDataSize, 0);

  // DOS header ("MZ" + e_lfanew = 0x40)
  pe.write('MZ', 0, 'ascii');
  pe.writeUInt32LE(0x40, 0x3c);

  // PE signature
  pe.write('PE\0\0', 0x40, 'ascii');

  // COFF File Header (20 bytes @ 0x44)
  const coff = 0x44;
  pe.writeUInt16LE(machineType, coff + 0); // 0x8664 x86_64 | 0xAA64 ARM64 | 0x5064 RISCV64
  pe.writeUInt16LE(1, coff + 2);
  pe.writeUInt32LE(Math.floor(Date.now() / 1000), coff + 4);
  pe.writeUInt16LE(0xf0, coff + 16); // SizeOfOptionalHeader: 240 (PE32+)
  pe.writeUInt16LE(0x0206, coff + 18); // EXECUTABLE | LINE_NUMS_STRIPPED | DEBUG_STRIPPED

  // Optional Header PE32+ (240 bytes @ 0x58)
  const opt = 0x58;
  pe.writeUInt16LE(0x020b, opt + 0); // Magic: PE32+
  pe[opt + 2] = 1;
  pe.writeUInt32LE(rawDataSize, opt + 4);
  pe.writeUInt32LE(secAlign, opt + 16); // AddressOfEntryPoint
  pe.writeUInt32LE(secAlign, opt + 20); // BaseOfCode
  pe.writeBigUInt64LE(0x0000000000400000n, opt + 24);
  pe.writeUInt32LE(secAlign, opt + 32);
  pe.writeUInt32LE(fileAlign, opt + 36);
  pe.writeUInt32LE(sizeOfImage, opt + 56);
  pe.writeUInt32LE(headersSize, opt + 60);
  pe.writeUInt16LE(10, opt + 68); // Subsystem: EFI_APPLICATION (10)
  pe.writeBigUInt64LE(0x10000n, opt + 72);
  pe.writeBigUInt64LE(0x4000n, opt + 80);
  pe.writeBigUInt64LE(0x10000n, opt + 88);
  pe.writeBigUInt64LE(0x4000n, opt + 96);
  pe.writeUInt32LE(16, opt + 108);

  // Section Header ".text" (40 bytes @ 0x148)
  const sec = opt + 240;
  pe.write('.text', sec + 0, 'ascii');
  pe.writeUInt32LE(virtSize, sec + 8);
  pe.writeUInt32LE(secAlign, sec + 12);
  pe.writeUInt32LE(rawDataSize, sec + 16);
  pe.writeUInt32LE(headersSize, sec + 20);
  pe.writeUInt32LE(0x60000020, sec + 36); // READ | EXECUTE | CODE (W^X safe)

  rawSectionData.copy(pe, headersSize);
  pe.writeUInt32LE(computePeChecksum(pe, opt + 64), opt + 64);
  return pe;
}

export function buildUefiPe32BootIa32(message: string): Buffer {
  const code = Buffer.from(EFI_IA32_CODE_HEX, 'hex');
  const utf16Msg = Buffer.from(`${message.replace(/\r?\n/g, '\r\n')}\0`, 'utf16le');
  const rawSectionData = Buffer.concat([code, utf16Msg]);

  const fileAlign = 0x200;
  const secAlign = 0x1000;
  const headersSize = 0x200;
  const rawDataSize = alignUp(rawSectionData.length, fileAlign);
  const virtSize = rawSectionData.length;
  const sizeOfImage = alignUp(secAlign + virtSize, secAlign);

  const pe = Buffer.alloc(headersSize + rawDataSize, 0);

  pe.write('MZ', 0, 'ascii');
  pe.writeUInt32LE(0x40, 0x3c);
  pe.write('PE\0\0', 0x40, 'ascii');

  // COFF File Header (20 bytes @ 0x44)
  const coff = 0x44;
  pe.writeUInt16LE(0x014c, coff + 0); // Machine: I386 (IA32)
  pe.writeUInt16LE(1, coff + 2);
  pe.writeUInt32LE(Math.floor(Date.now() / 1000), coff + 4);
  pe.writeUInt16LE(0xe0, coff + 16); // SizeOfOptionalHeader: 224 (PE32)
  pe.writeUInt16LE(0x0306, coff + 18); // EXECUTABLE | 32BIT_MACHINE | LINE_NUMS_STRIPPED | DEBUG_STRIPPED

  // Optional Header PE32 (224 bytes @ 0x58)
  const opt = 0x58;
  pe.writeUInt16LE(0x010b, opt + 0); // Magic: PE32
  pe[opt + 2] = 1;
  pe.writeUInt32LE(rawDataSize, opt + 4);
  pe.writeUInt32LE(secAlign, opt + 16); // AddressOfEntryPoint
  pe.writeUInt32LE(secAlign, opt + 20); // BaseOfCode
  pe.writeUInt32LE(secAlign, opt + 24); // BaseOfData
  pe.writeUInt32LE(0x00400000, opt + 28); // ImageBase (32-bit)
  pe.writeUInt32LE(secAlign, opt + 32);
  pe.writeUInt32LE(fileAlign, opt + 36);
  pe.writeUInt32LE(sizeOfImage, opt + 56);
  pe.writeUInt32LE(headersSize, opt + 60);
  pe.writeUInt16LE(10, opt + 68); // Subsystem: EFI_APPLICATION (10)
  pe.writeUInt32LE(0x10000, opt + 72);
  pe.writeUInt32LE(0x4000, opt + 76);
  pe.writeUInt32LE(0x10000, opt + 80);
  pe.writeUInt32LE(0x4000, opt + 84);
  pe.writeUInt32LE(16, opt + 92); // NumberOfRvaAndSizes

  // Section Header ".text" (40 bytes @ 0x138)
  const sec = opt + 224;
  pe.write('.text', sec + 0, 'ascii');
  pe.writeUInt32LE(virtSize, sec + 8);
  pe.writeUInt32LE(secAlign, sec + 12);
  pe.writeUInt32LE(rawDataSize, sec + 16);
  pe.writeUInt32LE(headersSize, sec + 20);
  pe.writeUInt32LE(0x60000020, sec + 36); // READ | EXECUTE | CODE (W^X safe)

  rawSectionData.copy(pe, headersSize);
  pe.writeUInt32LE(computePeChecksum(pe, opt + 64), opt + 64);
  return pe;
}

function lfnChecksum(shortName11: string): number {
  let sum = 0;
  for (let i = 0; i < 11; i++) {
    sum = (((sum & 1) ? 0x80 : 0) + (sum >> 1) + shortName11.charCodeAt(i)) & 0xff;
  }
  return sum;
}

function makeLfnEntries(longName: string, shortName11: string): Buffer[] {
  const checksum = lfnChecksum(shortName11);
  const chars: number[] = [];
  for (let i = 0; i < longName.length; i++) chars.push(longName.charCodeAt(i));
  chars.push(0x0000);
  while (chars.length % 13 !== 0) chars.push(0xffff);

  const count = chars.length / 13;
  const entries: Buffer[] = [];
  for (let seq = count; seq >= 1; seq--) {
    const chunk = chars.slice((seq - 1) * 13, seq * 13);
    const e = Buffer.alloc(32, 0);
    e[0] = seq === count ? seq | 0x40 : seq;
    for (let i = 0; i < 5; i++) e.writeUInt16LE(chunk[i], 1 + i * 2);
    e[11] = 0x0f;
    e[12] = 0x00;
    e[13] = checksum;
    for (let i = 0; i < 6; i++) e.writeUInt16LE(chunk[5 + i], 14 + i * 2);
    e.writeUInt16LE(0, 26);
    for (let i = 0; i < 2; i++) e.writeUInt16LE(chunk[11 + i], 28 + i * 2);
    entries.push(e);
  }
  return entries;
}

// Build a spec-compliant 1.44 MB FAT12 EFI System Partition image (2880 x 512B sectors)
// Universal layout for x86_64 UEFI, ARM64 UEFI (Pi/ARM servers/tablets), IA32 UEFI, RISC-V 64 UEFI,
// Raspberry Pi firmware (CONFIG.TXT/CMDLINE.TXT), and U-Boot (/EXTLINUX/EXTLINUX.CNF).
export function buildFat12EspImage(opts: {
  bootX64: Buffer;
  bootAA64: Buffer;
  bootIA32: Buffer;
  bootRiscv64: Buffer;
  manifestBuf: Buffer;
  installBuf: Buffer;
  autoInstBuf: Buffer;
  configTxtBuf: Buffer;
  cmdlineTxtBuf: Buffer;
  extlinuxBuf: Buffer;
  evaGrowBuf?: Buffer;
  seedEnvBuf?: Buffer;
  seedTgzBuf?: Buffer;
}): Buffer {
  const sectorSize = 512;
  const totalSectors = 2880; // Standard 1.44 MB FAT12 superfloppy ESP (accepted universally by Rufus & UEFI)
  const reservedSectors = 1;
  const numFats = 2;
  const sectorsPerFat = 9;
  const rootEntries = 224;
  const rootDirSectors = (rootEntries * 32) / sectorSize; // 14
  const firstFatSector = reservedSectors; // 1
  const rootDirSector = firstFatSector + numFats * sectorsPerFat; // 19
  const dataStartSector = rootDirSector + rootDirSectors; // 33

  const img = Buffer.alloc(totalSectors * sectorSize, 0);

  // FAT12 Boot Sector (BPB)
  img[0] = 0xeb;
  img[1] = 0x3c;
  img[2] = 0x90;
  img.write('EVAOS   ', 3, 'ascii');
  img.writeUInt16LE(sectorSize, 11);
  img[13] = 1;
  img.writeUInt16LE(reservedSectors, 14);
  img[16] = numFats;
  img.writeUInt16LE(rootEntries, 17);
  img.writeUInt16LE(totalSectors, 19);
  img[21] = 0xf0;
  img.writeUInt16LE(sectorsPerFat, 22);
  img.writeUInt16LE(18, 24);
  img.writeUInt16LE(2, 26);
  img.writeUInt32LE(0, 28);
  img.writeUInt32LE(0, 32);
  img[36] = 0x00;
  img[38] = 0x29;
  img.writeUInt32LE(0x4556414f, 39);
  img.write('EVA OS EFI ', 43, 'ascii');
  img.write('FAT12   ', 54, 'ascii');
  img[510] = 0x55;
  img[511] = 0xaa;

  const fatTable = Buffer.alloc(sectorsPerFat * sectorSize, 0);
  const setFat12 = (cluster: number, value: number) => {
    const off = Math.floor((cluster * 3) / 2);
    if (cluster % 2 === 0) {
      fatTable[off] = value & 0xff;
      fatTable[off + 1] = (fatTable[off + 1] & 0xf0) | ((value >> 8) & 0x0f);
    } else {
      fatTable[off] = (fatTable[off] & 0x0f) | ((value << 4) & 0xf0);
      fatTable[off + 1] = (value >> 4) & 0xff;
    }
  };
  setFat12(0, 0xff0);
  setFat12(1, 0xfff);

  let nextCluster = 2;
  const allocCluster = (data?: Buffer): { startCluster: number; size: number } => {
    if (!data || data.length === 0) {
      const c = nextCluster++;
      setFat12(c, 0xfff);
      return { startCluster: c, size: 0 };
    }
    const count = Math.ceil(data.length / sectorSize);
    const start = nextCluster;
    for (let i = 0; i < count; i++) {
      const cur = nextCluster++;
      setFat12(cur, i === count - 1 ? 0xfff : cur + 1);
      const secOff = (dataStartSector + (cur - 2)) * sectorSize;
      data.subarray(i * sectorSize, (i + 1) * sectorSize).copy(img, secOff);
    }
    return { startCluster: start, size: data.length };
  };

  const makeFatEntry = (name83: string, attr: number, cluster: number, size: number): Buffer => {
    const e = Buffer.alloc(32, 0);
    if (name83 === '.' || name83 === '..') {
      e.write(name83.padEnd(11, ' '), 0, 'ascii');
    } else {
      const [baseRaw, extRaw = ''] = name83.split('.');
      const base = baseRaw.padEnd(8, ' ').slice(0, 8);
      const ext = extRaw.padEnd(3, ' ').slice(0, 3);
      e.write(base + ext, 0, 'ascii');
    }
    e[11] = attr;
    e.writeUInt16LE(cluster, 26);
    e.writeUInt32LE(size, 28);
    return e;
  };

  const writeDirEntries = (cluster: number, entries: Buffer[]) => {
    const secOff = (dataStartSector + (cluster - 2)) * sectorSize;
    entries.forEach((ent, idx) => ent.copy(img, secOff + idx * 32));
  };

  // Allocate directories
  const efiDir = allocCluster();
  const bootDir = allocCluster();
  const evaDir = allocCluster();
  const extlinuxDir = allocCluster();

  // Allocate files
  const fBootX64 = allocCluster(opts.bootX64);
  const fBootAA64 = allocCluster(opts.bootAA64);
  const fBootIA32 = allocCluster(opts.bootIA32);
  const fBootRv64 = allocCluster(opts.bootRiscv64);
  const fManifest = allocCluster(opts.manifestBuf);
  const fInstall = allocCluster(opts.installBuf);
  const fAutoInst = allocCluster(opts.autoInstBuf);
  const fConfig = allocCluster(opts.configTxtBuf);
  const fCmdline = allocCluster(opts.cmdlineTxtBuf);
  const fExtlinux = allocCluster(opts.extlinuxBuf);

  // Root directory: label, /EFI, /EXTLINUX, /CONFIG.TXT, /CMDLINE.TXT
  const rootOff = rootDirSector * sectorSize;
  const volEntry = Buffer.alloc(32, 0);
  volEntry.write('EVA OS EFI ', 0, 'ascii');
  volEntry[11] = 0x08;
  const rootEntriesList = [
    volEntry,
    makeFatEntry('EFI', 0x10, efiDir.startCluster, 0),
    makeFatEntry('EXTLINUX', 0x10, extlinuxDir.startCluster, 0),
    makeFatEntry('CONFIG.TXT', 0x20, fConfig.startCluster, fConfig.size),
    makeFatEntry('CMDLINE.TXT', 0x20, fCmdline.startCluster, fCmdline.size),
  ];
  rootEntriesList.forEach((ent, i) => ent.copy(img, rootOff + i * 32));

  // /EFI directory
  writeDirEntries(efiDir.startCluster, [
    makeFatEntry('.', 0x10, efiDir.startCluster, 0),
    makeFatEntry('..', 0x10, 0, 0),
    makeFatEntry('BOOT', 0x10, bootDir.startCluster, 0),
    makeFatEntry('EVA', 0x10, evaDir.startCluster, 0),
  ]);

  // /EFI/BOOT directory (x86_64 + ARM64 + IA32 + RISC-V 64 with VFAT LFN)
  const rv64Short = 'BOOTRI~1EFI';
  writeDirEntries(bootDir.startCluster, [
    makeFatEntry('.', 0x10, bootDir.startCluster, 0),
    makeFatEntry('..', 0x10, efiDir.startCluster, 0),
    makeFatEntry('BOOTX64.EFI', 0x20, fBootX64.startCluster, fBootX64.size),
    makeFatEntry('BOOTAA64.EFI', 0x20, fBootAA64.startCluster, fBootAA64.size),
    makeFatEntry('BOOTIA32.EFI', 0x20, fBootIA32.startCluster, fBootIA32.size),
    ...makeLfnEntries('BOOTRISCV64.EFI', rv64Short),
    makeFatEntry('BOOTRI~1.EFI', 0x20, fBootRv64.startCluster, fBootRv64.size),
  ]);

  // /EFI/EVA directory
  const evaEntries: Buffer[] = [
    makeFatEntry('.', 0x10, evaDir.startCluster, 0),
    makeFatEntry('..', 0x10, efiDir.startCluster, 0),
    makeFatEntry('MANIFEST.JSN', 0x20, fManifest.startCluster, fManifest.size),
    makeFatEntry('INSTALL.SH', 0x20, fInstall.startCluster, fInstall.size),
    makeFatEntry('AUTOINST.CFG', 0x20, fAutoInst.startCluster, fAutoInst.size),
  ];
  if (opts.evaGrowBuf) {
    const fGrow = allocCluster(opts.evaGrowBuf);
    evaEntries.push(makeFatEntry('EVAGROW.SH', 0x20, fGrow.startCluster, fGrow.size));
  }
  if (opts.seedEnvBuf) {
    const fSeedEnv = allocCluster(opts.seedEnvBuf);
    evaEntries.push(makeFatEntry('SEED.ENV', 0x20, fSeedEnv.startCluster, fSeedEnv.size));
  }
  if (opts.seedTgzBuf) {
    const fSeedTgz = allocCluster(opts.seedTgzBuf);
    evaEntries.push(makeFatEntry('SEED.TGZ', 0x20, fSeedTgz.startCluster, fSeedTgz.size));
  }
  writeDirEntries(evaDir.startCluster, evaEntries);

  // /EXTLINUX directory (U-Boot / ARM SBC / RISC-V generic distro boot)
  writeDirEntries(extlinuxDir.startCluster, [
    makeFatEntry('.', 0x10, extlinuxDir.startCluster, 0),
    makeFatEntry('..', 0x10, 0, 0),
    makeFatEntry('EXTLINUX.CNF', 0x20, fExtlinux.startCluster, fExtlinux.size),
  ]);

  fatTable.copy(img, firstFatSector * sectorSize);
  fatTable.copy(img, (firstFatSector + sectorsPerFat) * sectorSize);
  return img;
}

function writeMbrPartition(
  mbr: Buffer,
  slot: number,
  active: boolean,
  type: number,
  startLba: number,
  sectorCount: number
) {
  const off = 446 + slot * 16;
  mbr[off] = active ? 0x80 : 0x00;
  mbr[off + 1] = 0xfe;
  mbr[off + 2] = 0xff;
  mbr[off + 3] = 0xff;
  mbr[off + 4] = type;
  mbr[off + 5] = 0xfe;
  mbr[off + 6] = 0xff;
  mbr[off + 7] = 0xff;
  mbr.writeUInt32LE(startLba >>> 0, off + 8);
  mbr.writeUInt32LE(sectorCount >>> 0, off + 12);
}

export function buildHybridBootableIso(
  volumeLabel: string,
  files: Array<{ name: string; content: Buffer }>,
  biosBootSector: Buffer,
  efiEspImage: Buffer
): Buffer {
  const now = new Date();

  const allFiles: Array<{ name: string; content: Buffer }> = [
    ...files,
    { name: 'BOOTSECT.BIN', content: Buffer.concat([biosBootSector, Buffer.alloc(ISO_SECTOR - biosBootSector.length, 0)]) },
    { name: 'EFIBOOT.IMG', content: efiEspImage },
  ].sort((a, b) => a.name.localeCompare(b.name));

  let nextLba = 23;
  const placed = allFiles.map((f) => {
    const sectors = Math.max(1, Math.ceil(f.content.length / ISO_SECTOR));
    const entry = { name: f.name, content: f.content, lba: nextLba, sectors };
    nextLba += sectors;
    return entry;
  });

  const bootSectEntry = placed.find((p) => p.name === 'BOOTSECT.BIN')!;
  const efiImgEntry = placed.find((p) => p.name === 'EFIBOOT.IMG')!;
  const totalSectors = nextLba;
  const iso = Buffer.alloc(totalSectors * ISO_SECTOR, 0);

  // Sector 16: Primary Volume Descriptor
  const pvd = iso.subarray(16 * ISO_SECTOR, 17 * ISO_SECTOR);
  pvd[0] = 1;
  pvd.write('CD001', 1, 'ascii');
  pvd[6] = 1;
  writeAsciiPadded(pvd, 8, 32, 'EVA OS');
  writeAsciiPadded(pvd, 40, 32, volumeLabel);
  writeBothEndianU32(pvd, 80, totalSectors);
  writeBothEndianU16(pvd, 120, 1);
  writeBothEndianU16(pvd, 124, 1);
  writeBothEndianU16(pvd, 128, ISO_SECTOR);
  writeBothEndianU32(pvd, 132, 10);
  pvd.writeUInt32LE(19, 140);
  pvd.writeUInt32BE(20, 148);

  const rootRecord = makeDirRecord({
    lba: 21,
    size: ISO_SECTOR,
    isDir: true,
    identifier: Buffer.from([0x00]),
    date: now,
  });
  rootRecord.copy(pvd, 156);

  writeAsciiPadded(pvd, 318, 128, 'EVA OS UNIVERSAL HYBRID ISO BUILDER');
  writeAsciiPadded(pvd, 446, 128, 'EVA OS');
  const asciiDate = makeIsoDateAscii(now);
  pvd.write(asciiDate, 813, 'ascii');
  pvd.write(asciiDate, 830, 'ascii');
  pvd.write('0000000000000000', 847, 'ascii');
  pvd.write('0000000000000000', 864, 'ascii');
  pvd[881] = 1;

  // Sector 17: El Torito Boot Record Volume Descriptor
  const brvd = iso.subarray(17 * ISO_SECTOR, 18 * ISO_SECTOR);
  brvd[0] = 0;
  brvd.write('CD001', 1, 'ascii');
  brvd[6] = 1;
  brvd.write('EL TORITO SPECIFICATION', 7, 'ascii');
  brvd.writeUInt32LE(22, 71);

  // Sector 18: Volume Descriptor Set Terminator
  const term = iso.subarray(18 * ISO_SECTOR, 19 * ISO_SECTOR);
  term[0] = 255;
  term.write('CD001', 1, 'ascii');
  term[6] = 1;

  // Sector 19: L-Path Table
  const lPath = iso.subarray(19 * ISO_SECTOR, 20 * ISO_SECTOR);
  lPath[0] = 1;
  lPath.writeUInt32LE(21, 2);
  lPath.writeUInt16LE(1, 6);

  // Sector 20: M-Path Table
  const mPath = iso.subarray(20 * ISO_SECTOR, 21 * ISO_SECTOR);
  mPath[0] = 1;
  mPath.writeUInt32BE(21, 2);
  mPath.writeUInt16BE(1, 6);

  // Sector 21: Root Directory Records
  const rootDir = iso.subarray(21 * ISO_SECTOR, 22 * ISO_SECTOR);
  let cursor = 0;
  const selfRec = makeDirRecord({ lba: 21, size: ISO_SECTOR, isDir: true, identifier: Buffer.from([0x00]), date: now });
  selfRec.copy(rootDir, cursor);
  cursor += selfRec.length;

  const parentRec = makeDirRecord({ lba: 21, size: ISO_SECTOR, isDir: true, identifier: Buffer.from([0x01]), date: now });
  parentRec.copy(rootDir, cursor);
  cursor += parentRec.length;

  for (const f of placed) {
    const idBuf = Buffer.from(`${f.name};1`, 'ascii');
    const rec = makeDirRecord({
      lba: f.lba,
      size: f.content.length,
      isDir: false,
      identifier: idBuf,
      date: now,
    });
    if (cursor + rec.length <= ISO_SECTOR) {
      rec.copy(rootDir, cursor);
      cursor += rec.length;
    }
    f.content.copy(iso, f.lba * ISO_SECTOR);
  }

  // Sector 22: El Torito Boot Catalog (x86 BIOS + Universal Multi-Arch EFI ESP)
  const catalog = iso.subarray(22 * ISO_SECTOR, 23 * ISO_SECTOR);
  catalog[0] = 0x01;
  catalog[1] = 0x00;
  catalog.write('EVA OS', 4, 'ascii');
  catalog[30] = 0x55;
  catalog[31] = 0xaa;
  let sum = 0;
  for (let i = 0; i < 32; i += 2) {
    if (i === 28) continue;
    sum = (sum + catalog.readUInt16LE(i)) & 0xffff;
  }
  catalog.writeUInt16LE((0x10000 - sum) & 0xffff, 28);

  // BIOS No-Emulation Entry
  catalog[32] = 0x88;
  catalog[33] = 0x00;
  catalog.writeUInt16LE(0x0000, 34);
  catalog[36] = 0x00;
  catalog.writeUInt16LE(4, 38);
  catalog.writeUInt32LE(bootSectEntry.lba, 40);

  // EFI Section Header + Entry (covers x86_64, ARM64, IA32, RISC-V 64 inside EFIBOOT.IMG)
  catalog[64] = 0x91;
  catalog[65] = 0xef;
  catalog.writeUInt16LE(1, 66);
  catalog.write('EVA OS EFI', 68, 'ascii');

  catalog[96] = 0x88;
  catalog[97] = 0x00;
  catalog.writeUInt16LE(0x0000, 98);
  catalog[100] = 0x00;
  const espSectors512 = Math.ceil(efiImgEntry.content.length / 512);
  catalog.writeUInt16LE(espSectors512, 102);
  catalog.writeUInt32LE(efiImgEntry.lba, 104);

  // Sector 0: Hybrid MBR (BIOS boot code + ISO9660/IFS + EFI System Partition)
  const mbr = iso.subarray(0, 512);
  biosBootSector.copy(mbr, 0, 0, 446);
  const totalSectors512 = totalSectors * 4;
  writeMbrPartition(mbr, 0, true, 0x17, 0, totalSectors512);
  writeMbrPartition(mbr, 1, false, 0xef, efiImgEntry.lba * 4, espSectors512);
  mbr[510] = 0x55;
  mbr[511] = 0xaa;

  return iso;
}
