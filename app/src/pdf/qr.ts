// A small QR code encoder (ISO/IEC 18004) for the private link on the gift certificate.
// Scope on purpose: byte mode, error correction level M, versions 1–10 (up to 213 bytes).
// Written here instead of using a library because a library's mask selection cost several
// milliseconds of CPU per PDF (Workers Free allows 10 ms per request); this takes ≈0.1 ms.
// Structure follows Project Nayuki's reference implementation of the standard. Every version
// is checked against an independent decoder (jsQR) in tests/qr.test.ts.

/** Error correction M (15 %): survives a crease or a coffee ring on the printout. */
const ECL_FORMAT_BITS = 0; // M
/** Level M, versions 1–10: error correction codewords per block, and number of blocks. */
const ECC_PER_BLOCK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const MAX_VERSION = 10;

/** Number of data + ECC modules in a symbol of this version (everything but function patterns). */
function numRawDataModules(ver: number): number {
  let result = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const numAlign = Math.floor(ver / 7) + 2;
    result -= (25 * numAlign - 10) * numAlign - 55;
    if (ver >= 7) result -= 36;
  }
  return result;
}

const numDataCodewords = (ver: number) =>
  Math.floor(numRawDataModules(ver) / 8) -
  (ECC_PER_BLOCK[ver - 1] ?? 0) * (NUM_BLOCKS[ver - 1] ?? 0);

// ------------------------------------------------------------ Reed–Solomon over GF(2^8)
function gfMultiply(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivisor(degree: number): number[] {
  const result = new Array<number>(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < result.length; j++) {
      result[j] = gfMultiply(result[j] ?? 0, root);
      if (j + 1 < result.length) result[j] = (result[j] ?? 0) ^ (result[j + 1] ?? 0);
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function rsRemainder(data: readonly number[], divisor: readonly number[]): number[] {
  const result = new Array<number>(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() ?? 0);
    result.push(0);
    divisor.forEach((coef, i) => {
      result[i] = (result[i] ?? 0) ^ gfMultiply(coef, factor);
    });
  }
  return result;
}

// ------------------------------------------------------------ data codewords
function dataCodewords(bytes: readonly number[], ver: number): number[] {
  const bits: number[] = [];
  const append = (value: number, length: number) => {
    for (let i = length - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  };
  append(0b0100, 4); // byte mode
  append(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) append(b, 8);
  const capacityBits = numDataCodewords(ver) * 8;
  append(0, Math.min(4, capacityBits - bits.length)); // terminator
  append(0, (8 - (bits.length % 8)) % 8);
  const out: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    out.push(bits.slice(i, i + 8).reduce((acc, bit) => (acc << 1) | bit, 0));
  }
  for (let pad = 0xec; out.length < capacityBits / 8; pad ^= 0xec ^ 0x11) out.push(pad);
  return out;
}

/** Splits into blocks, appends each block's ECC, and interleaves (standard §7.6). */
function interleave(data: readonly number[], ver: number): number[] {
  const numBlocks = NUM_BLOCKS[ver - 1] ?? 1;
  const eccLen = ECC_PER_BLOCK[ver - 1] ?? 0;
  const raw = Math.floor(numRawDataModules(ver) / 8);
  const numShort = numBlocks - (raw % numBlocks);
  const shortLen = Math.floor(raw / numBlocks);
  const divisor = rsDivisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < numBlocks; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < numShort ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, divisor);
    if (i < numShort) dat.push(0); // placeholder, skipped below
    blocks.push(dat.concat(ecc));
  }
  const result: number[] = [];
  for (let i = 0; i < (blocks[0]?.length ?? 0); i++) {
    blocks.forEach((block, j) => {
      if (i !== shortLen - eccLen || j >= numShort) result.push(block[i] ?? 0);
    });
  }
  return result;
}

// ------------------------------------------------------------ the symbol
/** The eight mask patterns (standard table 10), x = column, y = row. */
const MASKS: ((x: number, y: number) => boolean)[] = [
  (x, y) => (x + y) % 2 === 0,
  (_x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

class QrSymbol {
  readonly size: number;
  readonly modules: boolean[][];
  readonly isFunction: boolean[][];

  constructor(readonly ver: number) {
    this.size = ver * 4 + 17;
    const grid = () => Array.from({ length: this.size }, () => new Array(this.size).fill(false));
    this.modules = grid();
    this.isFunction = grid();
  }

  /** x = column, y = row. */
  setFunction(x: number, y: number, dark: boolean) {
    const row = this.modules[y];
    const fn = this.isFunction[y];
    if (!row || !fn) return;
    row[x] = dark;
    fn[x] = true;
  }

  drawFunctionPatterns() {
    const { size } = this;
    for (let i = 0; i < size; i++) {
      this.setFunction(6, i, i % 2 === 0);
      this.setFunction(i, 6, i % 2 === 0);
    }
    for (const [x, y] of [
      [3, 3],
      [size - 4, 3],
      [3, size - 4],
    ] as const) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const dist = Math.max(Math.abs(dx), Math.abs(dy));
          const xx = x + dx;
          const yy = y + dy;
          if (xx >= 0 && xx < size && yy >= 0 && yy < size) {
            this.setFunction(xx, yy, dist !== 2 && dist !== 4);
          }
        }
      }
    }
    const align = this.alignmentPositions();
    const last = align.length - 1;
    align.forEach((ay, i) => {
      align.forEach((ax, j) => {
        // Skip the three that would overlap the finder patterns.
        if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            this.setFunction(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
          }
        }
      });
    });
    this.drawFormatBits(0); // reserve the area; overwritten once the mask is chosen
    this.drawVersion();
  }

  alignmentPositions(): number[] {
    if (this.ver === 1) return [];
    const numAlign = Math.floor(this.ver / 7) + 2;
    const step = Math.ceil((this.ver * 4 + 4) / (numAlign * 2 - 2)) * 2;
    const result = [6];
    for (let pos = this.size - 7; result.length < numAlign; pos -= step) result.splice(1, 0, pos);
    return result;
  }

  drawFormatBits(mask: number) {
    const data = (ECL_FORMAT_BITS << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i: number) => ((bits >>> i) & 1) !== 0;
    const { size } = this;
    for (let i = 0; i <= 5; i++) this.setFunction(8, i, bit(i));
    this.setFunction(8, 7, bit(6));
    this.setFunction(8, 8, bit(7));
    this.setFunction(7, 8, bit(8));
    for (let i = 9; i < 15; i++) this.setFunction(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) this.setFunction(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) this.setFunction(8, size - 15 + i, bit(i));
    this.setFunction(8, size - 8, true); // always dark
  }

  drawVersion() {
    if (this.ver < 7) return;
    let rem = this.ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const bits = (this.ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >>> i) & 1) !== 0;
      const a = this.size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      this.setFunction(a, b, dark);
      this.setFunction(b, a, dark);
    }
  }

  /** Zigzag placement of the codeword bits, two columns at a time, skipping the timing column. */
  drawCodewords(data: readonly number[]) {
    const { size } = this;
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          const upward = ((right + 1) & 2) === 0;
          const y = upward ? size - 1 - vert : vert;
          const row = this.modules[y];
          if (row && !this.isFunction[y]?.[x] && i < data.length * 8) {
            row[x] = (((data[i >>> 3] ?? 0) >>> (7 - (i & 7))) & 1) !== 0;
            i++;
          }
        }
      }
    }
  }

  /** XORs the mask onto non-function modules (applying twice undoes it). */
  applyMask(mask: number) {
    const invert = MASKS[mask];
    if (!invert) return;
    this.modules.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (!this.isFunction[y]?.[x] && invert(x, y)) row[x] = !dark;
      });
    });
  }

  /** Penalty score of the current pattern (standard §7.8.3); lower is easier to scan. */
  penalty(): number {
    const { size } = this;
    // Flat copy (1 = dark) so the scans below are plain array reads.
    const grid = new Uint8Array(size * size);
    this.modules.forEach((row, y) => {
      row.forEach((dark, x) => {
        if (dark) grid[y * size + x] = 1;
      });
    });
    let score = 0;
    let dark = 0;
    // Rule 3 patterns as 11-bit numbers: 1011101 with four light modules after or before.
    const FINDER_A = 0b10111010000;
    const FINDER_B = 0b00001011101;
    for (let a = 0; a < size; a++) {
      // Rows (step 1) and columns (step size).
      for (const [start, step] of [
        [a * size, 1],
        [a, size],
      ] as const) {
        let run = 0;
        let prev = -1;
        let window = 0;
        for (let b = 0; b < size; b++) {
          const v = grid[start + b * step] ?? 0;
          // Rule 1: runs of 5+ same-colour modules.
          if (v === prev) {
            run++;
          } else {
            if (run >= 5) score += 3 + (run - 5);
            run = 1;
            prev = v;
          }
          // Rule 3: finder-like 1:1:3:1:1 pattern.
          window = ((window << 1) | v) & 0x7ff;
          if (b >= 10 && (window === FINDER_A || window === FINDER_B)) score += 40;
        }
        if (run >= 5) score += 3 + (run - 5);
      }
      for (let b = 0; b < size; b++) {
        const c = grid[a * size + b] ?? 0;
        dark += c;
        // Rule 2: 2×2 blocks of one colour.
        if (
          a + 1 < size &&
          b + 1 < size &&
          c === grid[a * size + b + 1] &&
          c === grid[(a + 1) * size + b] &&
          c === grid[(a + 1) * size + b + 1]
        ) {
          score += 3;
        }
      }
    }
    // Rule 4: balance of dark and light.
    const total = size * size;
    score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return score;
  }
}

/** The QR modules for an ASCII text, row by row (true = dark). Smallest version that fits. */
export function qrMatrix(text: string): boolean[][] {
  if (!/^[\x20-\x7e]*$/.test(text)) throw new Error("qrMatrix: ASCII only");
  const bytes = [...text].map((ch) => ch.charCodeAt(0));
  let ver = 1;
  const headerBits = (v: number) => 4 + (v <= 9 ? 8 : 16);
  while (ver <= MAX_VERSION && headerBits(ver) + bytes.length * 8 > numDataCodewords(ver) * 8)
    ver++;
  if (ver > MAX_VERSION) throw new Error("qrMatrix: text too long");

  const sym = new QrSymbol(ver);
  sym.drawFunctionPatterns();
  sym.drawCodewords(interleave(dataCodewords(bytes, ver), ver));
  let best = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    sym.applyMask(mask);
    sym.drawFormatBits(mask);
    const score = sym.penalty();
    if (score < bestScore) {
      best = mask;
      bestScore = score;
    }
    sym.applyMask(mask);
  }
  sym.applyMask(best);
  sym.drawFormatBits(best);
  return sym.modules;
}
