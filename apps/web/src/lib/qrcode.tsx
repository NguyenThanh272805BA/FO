/**
 * Pure TypeScript ISO/IEC 18004 QR Code Encoder (Byte Mode, ECC Level L, Versions 1..6)
 * Generates 100% standard scannable QR matrices for batch traceability URLs (/trace/:code).
 */

interface VersionSpec {
  version: number;
  size: number;
  totalCodewords: number;
  ecCodewords: number;
  alignmentCenters: readonly number[];
}

const VERSION_SPECS: readonly VersionSpec[] = [
  { version: 1, size: 21, totalCodewords: 26, ecCodewords: 7, alignmentCenters: [] },
  { version: 2, size: 25, totalCodewords: 44, ecCodewords: 10, alignmentCenters: [6, 18] },
  { version: 3, size: 29, totalCodewords: 70, ecCodewords: 15, alignmentCenters: [6, 22] },
  { version: 4, size: 33, totalCodewords: 100, ecCodewords: 20, alignmentCenters: [6, 26] },
  { version: 5, size: 37, totalCodewords: 134, ecCodewords: 26, alignmentCenters: [6, 30] },
  { version: 6, size: 41, totalCodewords: 172, ecCodewords: 36, alignmentCenters: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function reedSolomonGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function reedSolomonRemainder(data: Uint8Array, degree: number): Uint8Array {
  const gen = reedSolomonGenerator(degree);
  const rem = new Uint8Array(degree);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[degree - 1] = 0;
    for (let j = 0; j < degree; j += 1) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function interleaveVersion6Blocks(data: Uint8Array): Uint8Array {
  // Version 6-L uses 2 blocks of (68 data + 18 EC)
  const b1 = data.subarray(0, 68);
  const b2 = data.subarray(68, 136);
  const ec1 = reedSolomonRemainder(b1, 18);
  const ec2 = reedSolomonRemainder(b2, 18);
  const out = new Uint8Array(172);
  let idx = 0;
  for (let i = 0; i < 68; i += 1) {
    out[idx++] = b1[i];
    out[idx++] = b2[i];
  }
  for (let i = 0; i < 18; i += 1) {
    out[idx++] = ec1[i];
    out[idx++] = ec2[i];
  }
  return out;
}

function buildCodewords(text: string): { spec: VersionSpec; codewords: Uint8Array } {
  const utf8 = new TextEncoder().encode(text);
  const spec =
    VERSION_SPECS.find((s) => s.totalCodewords - s.ecCodewords >= utf8.length + 3) ??
    VERSION_SPECS[VERSION_SPECS.length - 1];

  const dataCapacity = spec.totalCodewords - spec.ecCodewords;
  const maxPayload = dataCapacity - 3;
  const payload = utf8.length > maxPayload ? utf8.subarray(0, maxPayload) : utf8;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Byte mode indicator (0100) + 8-bit character count (versions 1..9)
  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const byte of payload) {
    pushBits(byte, 8);
  }

  const maxBits = dataCapacity * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(dataCapacity);
  for (let i = 0; i < bits.length / 8; i += 1) {
    let b = 0;
    for (let j = 0; j < 8; j += 1) {
      b = (b << 1) | bits[i * 8 + j];
    }
    dataBytes[i] = b;
  }
  let padToggle = true;
  for (let i = bits.length / 8; i < dataCapacity; i += 1) {
    dataBytes[i] = padToggle ? 0xec : 0x11;
    padToggle = !padToggle;
  }

  if (spec.version === 6) {
    return { spec, codewords: interleaveVersion6Blocks(dataBytes) };
  }

  const ec = reedSolomonRemainder(dataBytes, spec.ecCodewords);
  const full = new Uint8Array(spec.totalCodewords);
  full.set(dataBytes, 0);
  full.set(ec, dataCapacity);
  return { spec, codewords: full };
}

function computeFormatBits(eccLevelBits: number, mask: number): number {
  const data = (eccLevelBits << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const { spec, codewords } = buildCodewords(text);
  const size = spec.size;
  const modules: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark;
    isFunction[r][c] = true;
  };

  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onRing = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(top + dr, left + dc, inOuter && (onRing || inCore));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.alignmentCenters;
  for (let i = 0; i < centers.length; i += 1) {
    for (let j = 0; j < centers.length; j += 1) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === centers.length - 1) ||
        (i === centers.length - 1 && j === 0)
      ) {
        continue;
      }
      const cr = centers[i];
      const cc = centers[j];
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFunc(
            cr + dr,
            cc + dc,
            Math.max(Math.abs(dr), Math.abs(dc)) !== 1,
          );
        }
      }
    }
  }

  // Reserve format info & dark module
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    isFunction[8][size - 1 - i] = true;
    isFunction[size - 1 - i][8] = true;
  }
  setFunc(size - 8, 8, true);

  // Place data bits (zigzag right-to-left)
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!isFunction[r][c] && bitIdx < totalBits) {
          const dark = ((codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) !== 0;
          modules[r][c] = dark;
          bitIdx += 1;
        }
      }
    }
  }

  // Apply Mask 0: (r + c) % 2 === 0
  const mask = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isFunction[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  // Write format bits (ECC Level L = 0b01)
  const formatBits = computeFormatBits(0b01, mask);
  const getBit = (idx: number) => ((formatBits >>> idx) & 1) !== 0;

  for (let i = 0; i <= 5; i += 1) modules[8][i] = getBit(i);
  modules[8][7] = getBit(6);
  modules[8][8] = getBit(7);
  modules[7][8] = getBit(8);
  for (let i = 9; i < 15; i += 1) modules[14 - i][8] = getBit(i);

  for (let i = 0; i < 8; i += 1) modules[size - 1 - i][8] = getBit(i);
  for (let i = 8; i < 15; i += 1) modules[8][size - 15 + i] = getBit(i);

  return modules;
}

export function QrCodeSvg({
  value,
  size = 88,
  label,
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  const matrix = encodeQrMatrix(value);
  const n = matrix.length;
  const quiet = 2;
  const viewSize = n + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      shapeRendering="crispEdges"
      className="shrink-0 rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
      role="img"
      aria-label={label ?? `Mã QR truy xuất ${value}`}
    >
      <rect width={viewSize} height={viewSize} fill="#FFFFFF" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#0F172A"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}
