const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const IEND = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
const MAX_SIDE = 16384;

/** Reads the dimensions of a complete PNG, or returns null if the bytes are not one. */
export function readPngSize(data: Buffer): { width: number; height: number } | null {
  if (data.length < 45) return null;
  if (!data.subarray(0, 8).equals(SIGNATURE)) return null;
  if (data.readUInt32BE(8) !== 13 || data.toString('latin1', 12, 16) !== 'IHDR') return null;
  if (!data.subarray(data.length - IEND.length).equals(IEND)) return null;
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE) return null;
  return { width, height };
}
