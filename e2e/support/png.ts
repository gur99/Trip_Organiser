import { crc32, deflateSync } from "node:zlib";

/** Builds a valid solid-color RGB PNG in memory, so no binary fixtures are needed. */
export function solidPng(
  width: number,
  height: number,
  [r, g, b] = [0, 128, 128],
): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };

  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // color type: RGB

  const row = Buffer.concat([
    Buffer.from([0]),
    Buffer.from(Array(width).fill([r, g, b]).flat()),
  ]);
  const pixels = Buffer.concat(Array(height).fill(row));

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
