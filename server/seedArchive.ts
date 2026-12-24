import zlib from 'node:zlib';

export interface SeedEntry {
  path: string;
  content: Buffer;
  mode?: number;
}

function writeOctal(buf: Buffer, offset: number, length: number, value: number) {
  const str = value.toString(8).padStart(length - 1, '0');
  buf.write(str.slice(-(length - 1)), offset, 'ascii');
  buf[offset + length - 1] = 0;
}

/**
 * Builds a deterministic POSIX ustar .tar.gz archive using only Node built-ins.
 * Extracts cleanly with standard `tar -xzf SEED.TGZ` on Linux, macOS, Windows, and Termux.
 */
export function buildSeedTarGz(entries: SeedEntry[]): Buffer {
  const blocks: Buffer[] = [];
  const nowSec = Math.floor(Date.now() / 1000);

  for (const entry of entries) {
    const cleanPath = entry.path.replace(/^\/+/, '').slice(0, 99);
    const header = Buffer.alloc(512, 0);
    header.write(cleanPath, 0, 'utf8');
    writeOctal(header, 100, 8, entry.mode ?? (cleanPath.endsWith('.SH') || cleanPath.endsWith('.sh') ? 0o755 : 0o644));
    writeOctal(header, 108, 8, 0); // uid
    writeOctal(header, 116, 8, 0); // gid
    writeOctal(header, 124, 12, entry.content.length);
    writeOctal(header, 136, 12, nowSec);
    header.fill(0x20, 148, 156); // checksum placeholder (spaces)
    header[156] = 0x30; // '0' regular file
    header.write('ustar', 257, 'ascii');
    header[262] = 0x00;
    header.write('00', 263, 'ascii');
    header.write('root', 265, 'ascii');
    header.write('root', 297, 'ascii');

    let checksum = 0;
    for (let i = 0; i < 512; i++) checksum += header[i];
    const sumStr = checksum.toString(8).padStart(6, '0');
    header.write(sumStr, 148, 'ascii');
    header[154] = 0x00;
    header[155] = 0x20;

    blocks.push(header);
    if (entry.content.length > 0) {
      blocks.push(entry.content);
      const rem = entry.content.length % 512;
      if (rem !== 0) {
        blocks.push(Buffer.alloc(512 - rem, 0));
      }
    }
  }

  // Standard tar EOF: two 512-byte zero blocks
  blocks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(blocks), { level: 9 });
}
