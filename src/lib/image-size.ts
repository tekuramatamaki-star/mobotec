/**
 * Dependency-free image dimension reader (width/height) for the media
 * library. Supports the formats the upload route accepts: PNG, JPEG, GIF,
 * WebP, BMP and AVIF (heuristic `ispe` box scan). Returns `null` when the
 * header cannot be parsed — dimensions are best-effort metadata, never a
 * reason to reject an upload.
 */

export interface ImageDimensions {
  width: number;
  height: number;
}

function readUInt32BE(buf: Buffer, offset: number): number {
  if (offset + 4 > buf.length) return 0;
  return buf.readUInt32BE(offset);
}

function readUInt16BE(buf: Buffer, offset: number): number {
  if (offset + 2 > buf.length) return 0;
  return buf.readUInt16BE(offset);
}

function readUInt32LE(buf: Buffer, offset: number): number {
  if (offset + 4 > buf.length) return 0;
  return buf.readUInt32LE(offset);
}

function startsWith(buf: Buffer, bytes: number[], offset = 0): boolean {
  if (offset + bytes.length > buf.length) return false;
  return bytes.every((b, i) => buf[offset + i] === b);
}

function asciiAt(buf: Buffer, offset: number, text: string): boolean {
  if (offset + text.length > buf.length) return false;
  for (let i = 0; i < text.length; i += 1) {
    if (buf[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function dimensionsFromJpeg(buf: Buffer): ImageDimensions | null {
  // Walk segments after SOI (FFD8) looking for a SOFn marker
  // (SOF0..SOF15 except C4/C8/CC = DHT/JPG/DAC).
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break; // EOI / start of scan
    const length = readUInt16BE(buf, offset + 2);
    const isSof =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) {
      const height = readUInt16BE(buf, offset + 5);
      const width = readUInt16BE(buf, offset + 7);
      if (width > 0 && height > 0) return { width, height };
      return null;
    }
    if (length < 2) break;
    offset += 2 + length;
  }
  return null;
}

function dimensionsFromWebp(buf: Buffer): ImageDimensions | null {
  // RIFF....WEBP then a chunk: "VP8 " | "VP8L" | "VP8X"
  if (!asciiAt(buf, 0, "RIFF") || !asciiAt(buf, 8, "WEBP")) return null;
  const chunk = buf.toString("ascii", 12, 16);

  if (chunk === "VP8 ") {
    // Lossy: 3-byte frame tag, 3-byte sync code, then 14-bit width/height.
    const width = readUInt16BE(buf, 26) & 0x3fff;
    const height = readUInt16BE(buf, 28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunk === "VP8L") {
    // Lossless: signature 0x2f then 14-bit width-1 / height-1.
    if (buf.length < 25 || buf[20] !== 0x2f) return null;
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    const width = ((b1 & 0x3f) << 8) | b0;
    const height = (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) + 1;
    const w = width + 1;
    return w > 0 && height > 0 ? { width: w, height } : null;
  }
  if (chunk === "VP8X") {
    // Extended: canvas width-1 / height-1 as 24-bit little-endian.
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return width > 0 && height > 0 ? { width, height } : null;
  }
  return null;
}

function dimensionsFromAvif(buf: Buffer): ImageDimensions | null {
  // Heuristic: find the `ispe` (image spatial extents) box —
  // size(4) 'ispe'(4) version/flags(4) width(4) height(4).
  const limit = Math.min(buf.length - 16, 64 * 1024);
  for (let i = 0; i <= limit; i += 1) {
    if (
      buf[i] === 0x69 && // i
      buf[i + 1] === 0x73 && // s
      buf[i + 2] === 0x70 && // p
      buf[i + 3] === 0x65 && // e
      i + 16 <= buf.length
    ) {
      const width = readUInt32BE(buf, i + 8);
      const height = readUInt32BE(buf, i + 12);
      if (width > 0 && height > 0) return { width, height };
    }
  }
  return null;
}

/**
 * Reads image dimensions from the file header.
 *
 * @param buffer Raw image bytes (only the first ~64 KB are inspected).
 * @returns `{ width, height }` or `null` when unsupported/unparseable.
 */
export function readImageDimensions(buffer: Buffer): ImageDimensions | null {
  try {
    // PNG: signature then IHDR width/height at fixed offsets.
    if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
      const width = readUInt32BE(buffer, 16);
      const height = readUInt32BE(buffer, 20);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    // GIF
    if (asciiAt(buffer, 0, "GIF8")) {
      const width = buffer.readUInt16LE(6);
      const height = buffer.readUInt16LE(8);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    // JPEG
    if (startsWith(buffer, [0xff, 0xd8])) return dimensionsFromJpeg(buffer);
    // WebP
    if (asciiAt(buffer, 0, "RIFF")) return dimensionsFromWebp(buffer);
    // BMP: DIB header width/height at 18/22 (signed 32-bit, height may be negative)
    if (asciiAt(buffer, 0, "BM")) {
      const width = Math.abs(buffer.readInt32LE(18));
      const height = Math.abs(buffer.readInt32LE(22));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    // AVIF / HEIF (ftyp box)
    if (asciiAt(buffer, 4, "ftyp")) return dimensionsFromAvif(buffer);
    return null;
  } catch {
    return null;
  }
}
