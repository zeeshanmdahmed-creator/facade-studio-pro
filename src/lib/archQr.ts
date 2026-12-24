/**
 * Own QR encoder (Stage 11) — no library, no CDN, free.
 * Byte mode, error-correction level M, versions 1-10 (up to 213 bytes),
 * mask chosen by the four ISO penalty rules. Written from the QR
 * specification structure: GF(256) Reed-Solomon, block interleaving,
 * function patterns, format/version BCH information.
 * Used for the WhatsApp share QR in the client pack (vector rects in
 * PDF, SVG rects on screen — never a raster image).
 */

export interface QrCode {
  version: number;
  size: number;
  /** modules[y][x], true = dark */
  modules: boolean[][];
}

// EC level M tables, versions 1..10 (index 0 unused).
const ECC_PER_BLOCK_M = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCKS_M = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
export const QR_MAX_BYTES_M = 213; // version 10-M byte capacity

/* ---------------- GF(256) Reed-Solomon ---------------- */
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}
const gfMul = (a: number, b: number) =>
  a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];

function reedSolomonDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < result.length) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function reedSolomonRemainder(data: Uint8Array, divisor: Uint8Array): Uint8Array {
  const result = new Uint8Array(divisor.length);
  for (const b of data) {
    const factor = b ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < result.length; i++) {
      result[i] ^= gfMul(divisor[i], factor);
    }
  }
  return result;
}

/* ---------------- Capacity ---------------- */
function numRawDataModules(version: number): number {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const numAlign = Math.floor(version / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

function numDataCodewords(version: number): number {
  return (
    Math.floor(numRawDataModules(version) / 8) -
    ECC_PER_BLOCK_M[version] * NUM_BLOCKS_M[version]
  );
}

function byteCapacity(version: number): number {
  const countBits = version <= 9 ? 8 : 16;
  return Math.floor((numDataCodewords(version) * 8 - 4 - countBits) / 8);
}

class BitBuffer {
  bits: number[] = [];
  append(value: number, length: number) {
    for (let i = length - 1; i >= 0; i--) this.bits.push((value >>> i) & 1);
  }
}

function buildDataCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const capacityBits = numDataCodewords(version) * 8;
  const bb = new BitBuffer();
  bb.append(0x4, 4); // byte mode
  bb.append(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) bb.append(b, 8);
  // Terminator + byte align + pad bytes EC 11.
  bb.append(0, Math.min(4, capacityBits - bb.bits.length));
  bb.append(0, (8 - (bb.bits.length % 8)) % 8);
  for (let pad = 0xec; bb.bits.length < capacityBits; pad ^= 0xec ^ 0x11) {
    bb.append(pad, 8);
  }
  const out = new Uint8Array(bb.bits.length / 8);
  bb.bits.forEach((bit, i) => {
    out[i >>> 3] |= bit << (7 - (i & 7));
  });
  return out;
}

function interleaveWithEcc(data: Uint8Array, version: number): Uint8Array {
  const numBlocks = NUM_BLOCKS_M[version];
  const eccLen = ECC_PER_BLOCK_M[version];
  const totalCodewords = Math.floor(numRawDataModules(version) / 8);
  const shortBlockLen = Math.floor(totalCodewords / numBlocks);
  const longBlocks = totalCodewords % numBlocks;
  const divisor = reedSolomonDivisor(eccLen);
  const blocks: Uint8Array[] = [];
  let k = 0;
  for (let i = 0; i < numBlocks; i++) {
    const datLen = shortBlockLen - eccLen + (i >= numBlocks - longBlocks ? 1 : 0);
    const block = new Uint8Array(shortBlockLen + 1);
    block.set(data.subarray(k, k + datLen));
    k += datLen;
    const ecc = reedSolomonRemainder(data.subarray(k - datLen, k), divisor);
    block.set(ecc, block.length - eccLen);
    // Short blocks carry one dummy slot that interleaving skips.
    if (i < numBlocks - longBlocks) block[datLen] = -1 as unknown as number;
    blocks.push(block);
  }
  const result: number[] = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((block, j) => {
      if (i !== shortBlockLen - eccLen || j >= numBlocks - longBlocks) {
        result.push(block[i]);
      }
    });
  }
  return Uint8Array.from(result);
}

/* ---------------- Matrix drawing ---------------- */
function alignmentPositions(version: number): number[] {
  if (version === 1) return [];
  const num = Math.floor(version / 7) + 2;
  const step =
    version === 32
      ? 26
      : Math.ceil((version * 4 + 4) / (num * 2 - 2)) * 2;
  const result = [6];
  for (let pos = version * 4 + 10; result.length < num; pos -= step) {
    result.splice(1, 0, pos);
  }
  return result;
}

const getBit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

class QrMatrix {
  size: number;
  modules: boolean[][];
  isFunction: boolean[][];
  constructor(public version: number) {
    this.size = version * 4 + 17;
    this.modules = Array.from({ length: this.size }, () =>
      new Array<boolean>(this.size).fill(false)
    );
    this.isFunction = Array.from({ length: this.size }, () =>
      new Array<boolean>(this.size).fill(false)
    );
  }
  set(x: number, y: number, dark: boolean) {
    if (0 <= x && x < this.size && 0 <= y && y < this.size) {
      this.modules[y][x] = dark;
      this.isFunction[y][x] = true;
    }
  }
  drawFunctionPatterns() {
    const { size, version } = this;
    // Timing.
    for (let i = 0; i < size; i++) {
      this.set(6, i, i % 2 === 0);
      this.set(i, 6, i % 2 === 0);
    }
    // Finder patterns with separators.
    const finder = (cx: number, cy: number) => {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          this.set(cx + dx, cy + dy, dist !== 2 && dist !== 4);
        }
      }
    };
    finder(3, 3);
    finder(size - 4, 3);
    finder(3, size - 4);
    // Alignment patterns.
    const align = alignmentPositions(version);
    for (let i = 0; i < align.length; i++) {
      for (let j = 0; j < align.length; j++) {
        if (
          !(
            (i === 0 && j === 0) ||
            (i === 0 && j === align.length - 1) ||
            (i === align.length - 1 && j === 0)
          )
        ) {
          for (let dy = -2; dy <= 2; dy++) {
            for (let dx = -2; dx <= 2; dx++) {
              this.set(
                align[j] + dx,
                align[i] + dy,
                Math.max(Math.abs(dx), Math.abs(dy)) !== 1
              );
            }
          }
        }
      }
    }
    // Reserve format bits (drawn later with the chosen mask); dark module.
    this.drawFormatBits(0);
    if (version >= 7) this.drawVersion();
  }
  drawFormatBits(mask: number) {
    const { size } = this;
    const data = mask; // EC level M format bits = 0b00, so data = 0<<3 | mask
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) this.set(8, i, getBit(bits, i));
    this.set(8, 7, getBit(bits, 6));
    this.set(8, 8, getBit(bits, 7));
    this.set(7, 8, getBit(bits, 8));
    for (let i = 9; i < 15; i++) this.set(14 - i, 8, getBit(bits, i));
    for (let i = 0; i < 8; i++) this.set(size - 1 - i, 8, getBit(bits, i));
    for (let i = 8; i < 15; i++) this.set(8, size - 15 + i, getBit(bits, i));
    this.set(8, size - 8, true); // dark module
  }
  drawVersion() {
    const { size, version } = this;
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = getBit(bits, i);
      this.set(size - 11 + (i % 3), Math.floor(i / 3), bit);
      this.set(Math.floor(i / 3), size - 11 + (i % 3), bit);
    }
  }
  drawCodewords(data: Uint8Array) {
    const { size } = this;
    let i = 0; // bit index
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          if (!this.isFunction[y][x] && i < data.length * 8) {
            this.modules[y][x] = getBit(data[i >>> 3], 7 - (i & 7));
            i++;
          }
        }
      }
    }
  }
  applyMask(mask: number) {
    const { size } = this;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (this.isFunction[y][x]) continue;
        let invert = false;
        switch (mask) {
          case 0: invert = (x + y) % 2 === 0; break;
          case 1: invert = y % 2 === 0; break;
          case 2: invert = x % 3 === 0; break;
          case 3: invert = (x + y) % 3 === 0; break;
          case 4: invert = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
          case 5: invert = ((x * y) % 2) + ((x * y) % 3) === 0; break;
          case 6: invert = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
          case 7: invert = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        }
        if (invert) this.modules[y][x] = !this.modules[y][x];
      }
    }
  }
  penaltyScore(): number {
    const { size, modules } = this;
    let result = 0;
    // Rule 1: runs of >=5 same-colour modules in rows/columns.
    const runPenalty = (line: boolean[]) => {
      let score = 0;
      let runColor = line[0];
      let runLen = 1;
      for (let i = 1; i <= line.length; i++) {
        if (i < line.length && line[i] === runColor) runLen++;
        else {
          if (runLen >= 5) score += 3 + (runLen - 5);
          if (i < line.length) { runColor = line[i]; runLen = 1; }
        }
      }
      return score;
    };
    for (let y = 0; y < size; y++) {
      result += runPenalty(modules[y]);
      result += runPenalty(modules.map((row) => row[y]));
    }
    // Rule 2: 2x2 blocks.
    for (let y = 0; y < size - 1; y++) {
      for (let x = 0; x < size - 1; x++) {
        const c = modules[y][x];
        if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) {
          result += 3;
        }
      }
    }
    // Rule 3: finder-like patterns.
    const pattern = [true, false, true, true, true, false, true, false, false, false, false];
    const patternRev = [...pattern].reverse();
    const matches = (line: boolean[], at: number, pat: boolean[]) =>
      pat.every((v, k) => line[at + k] === v);
    for (let y = 0; y < size; y++) {
      const row = modules[y];
      const col = modules.map((r) => r[y]);
      for (let x = 0; x + 11 <= size; x++) {
        if (matches(row, x, pattern) || matches(row, x, patternRev)) result += 40;
        if (matches(col, x, pattern) || matches(col, x, patternRev)) result += 40;
      }
    }
    // Rule 4: dark-module balance.
    let dark = 0;
    for (const row of modules) for (const m of row) if (m) dark++;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    result += Math.max(0, k) * 10;
    return result;
  }
}

/** Encode text as a QR code, or null when it exceeds version 10-M. */
export function encodeQr(text: string): QrCode | null {
  const bytes = new TextEncoder().encode(text);
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    if (bytes.length <= byteCapacity(v)) { version = v; break; }
  }
  if (version === 0) return null;
  const data = interleaveWithEcc(buildDataCodewords(bytes, version), version);
  let best: QrMatrix | null = null;
  let bestPenalty = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const qr = new QrMatrix(version);
    qr.drawFunctionPatterns();
    qr.drawCodewords(data);
    qr.applyMask(mask);
    qr.drawFormatBits(mask);
    const penalty = qr.penaltyScore();
    if (penalty < bestPenalty) { bestPenalty = penalty; best = qr; }
  }
  return best
    ? { version, size: best.size, modules: best.modules }
    : null;
}

/** SVG path for the dark modules (quiet zone included by caller). */
export function qrSvgPath(qr: QrCode): string {
  let d = '';
  qr.modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`;
    });
  });
  return d;
}
