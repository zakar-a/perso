import React, { useMemo } from 'react';

// ============================================================================
// Pure-JS ISO/IEC 18004 Standard QR Code Encoder (Scannable by any iPhone/Android camera)
// Supports Byte Mode, ECC Level L (Single-block Versions 1 to 5: up to 106 bytes)
// ============================================================================

const VERSION_L_SPECS = [
  null,
  { version: 1, size: 21, dataCodewords: 19, ecCodewords: 7, align: [] },
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, align: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, align: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, align: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, ecCodewords: 26, align: [6, 30] }
];

// GF(256) arithmetic with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

const getGeneratorPoly = (degree) => {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
};

const computeReedSolomon = (data, ecLen) => {
  const gen = getGeneratorPoly(ecLen);
  const msg = new Uint8Array(data.length + ecLen);
  msg.set(data, 0);
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        msg[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return msg.slice(data.length);
};

export const generateRealQrMatrix = (text) => {
  const utf8Bytes = new TextEncoder().encode(String(text || 'MAZAGAN'));
  // Pick smallest version (1..5) that fits byte mode header (4 bits mode + 8 bits len = 12 bits)
  let spec = VERSION_L_SPECS[5];
  for (let v = 1; v <= 5; v++) {
    if (utf8Bytes.length + 2 <= VERSION_L_SPECS[v].dataCodewords) {
      spec = VERSION_L_SPECS[v];
      break;
    }
  }

  const payload = utf8Bytes.slice(0, spec.dataCodewords - 2);
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };

  // Mode indicator: Byte mode = 0100 (4 bits)
  pushBits(0b0100, 4);
  // Character count indicator (8 bits for versions 1..9)
  pushBits(payload.length, 8);
  // Payload bytes
  for (let i = 0; i < payload.length; i++) {
    pushBits(payload[i], 8);
  }

  // Terminator (up to 4 zeros)
  const maxDataBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxDataBits; i++) {
    bits.push(0);
  }
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  // Pad bytes 0xEC, 0x11
  let padToggle = true;
  while (bits.length < maxDataBits) {
    pushBits(padToggle ? 0xec : 0x11, 8);
    padToggle = !padToggle;
  }

  const dataBytes = new Uint8Array(spec.dataCodewords);
  for (let i = 0; i < spec.dataCodewords; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) {
      b = (b << 1) | bits[i * 8 + j];
    }
    dataBytes[i] = b;
  }

  const ecBytes = computeReedSolomon(dataBytes, spec.ecCodewords);
  const allBits = [];
  for (let i = 0; i < dataBytes.length; i++) {
    for (let j = 7; j >= 0; j--) allBits.push((dataBytes[i] >> j) & 1);
  }
  for (let i = 0; i < ecBytes.length; i++) {
    for (let j = 7; j >= 0; j--) allBits.push((ecBytes[i] >> j) & 1);
  }

  const size = spec.size;
  const matrix = Array.from({ length: size }, () => Array(size).fill(0));
  const isFunction = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunctionModule = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      matrix[r][c] = val ? 1 : 0;
      isFunction[r][c] = true;
    }
  };

  // Finder patterns + separators
  const placeFinder = (topR, leftC) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = topR + r;
        const cc = leftC + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setFunctionModule(rr, cc, border || center);
        } else {
          setFunctionModule(rr, cc, false);
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunctionModule(6, i, i % 2 === 0);
    setFunctionModule(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const alignCoords = spec.align;
  for (let i = 0; i < alignCoords.length; i++) {
    for (let j = 0; j < alignCoords.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === alignCoords.length - 1) || (i === alignCoords.length - 1 && j === 0)) {
        continue;
      }
      const cr = alignCoords[i];
      const cc = alignCoords[j];
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const border = Math.abs(r) === 2 || Math.abs(c) === 2;
          const center = r === 0 && c === 0;
          setFunctionModule(cr + r, cc + c, border || center);
        }
      }
    }
  }

  // Dark module
  setFunctionModule(4 * spec.version + 9, 8, true);

  // Reserve format info areas
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8][i]) isFunction[8][i] = true;
    if (!isFunction[i][8]) isFunction[i][8] = true;
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = true;
  }
  for (let i = 0; i < 7; i++) {
    isFunction[size - 1 - i][8] = true;
  }

  // Place data bits in upward/downward 2-column zig-zag
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunction[r][c]) {
          const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
          // Apply Mask 0: (r + c) % 2 === 0
          const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
          matrix[r][c] = masked;
        }
      }
    }
    upward = !upward;
  }

  // Format information bits for ECC Level L (01) and Mask 0 (000)
  const formatData = (0b01 << 3) | 0b000;
  let rem = formatData << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  const formatBits = ((formatData << 10) | rem) ^ 0x5412;

  const getFmtBit = (idx) => (formatBits >> idx) & 1;

  // Copy 1: around top-left finder
  for (let i = 0; i <= 5; i++) matrix[8][i] = getFmtBit(i);
  matrix[8][7] = getFmtBit(6);
  matrix[8][8] = getFmtBit(7);
  matrix[7][8] = getFmtBit(8);
  for (let i = 9; i < 15; i++) matrix[14 - i][8] = getFmtBit(i);

  // Copy 2: bottom-left & top-right
  for (let i = 0; i < 8; i++) matrix[8][size - 1 - i] = getFmtBit(i);
  for (let i = 8; i < 15; i++) matrix[size - 15 + i][8] = getFmtBit(i);

  return matrix;
};

const QrCodeSvg = ({ value = 'MAZAGAN', size = 160, fgColor = '#08090d', bgColor = '#ffffff', label = null }) => {
  const matrix = useMemo(() => generateRealQrMatrix(value), [value]);
  const gridCount = matrix.length;
  const quietZone = 3;
  const totalModules = gridCount + quietZone * 2;

  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: bgColor,
        padding: '12px',
        borderRadius: '18px',
        boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
        border: '2.5px solid rgba(226, 176, 83, 0.7)'
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalModules} ${totalModules}`}
        shapeRendering="crispEdges"
        style={{ display: 'block', borderRadius: '8px' }}
      >
        <rect width={totalModules} height={totalModules} fill={bgColor} />
        {matrix.map((row, rIdx) =>
          row.map((cell, cIdx) =>
            cell ? (
              <rect
                key={`${rIdx}-${cIdx}`}
                x={cIdx + quietZone}
                y={rIdx + quietZone}
                width={1}
                height={1}
                fill={fgColor}
              />
            ) : null
          )
        )}
      </svg>
      {label && (
        <div
          style={{
            marginTop: '6px',
            fontSize: '0.75rem',
            fontWeight: 800,
            letterSpacing: '1.5px',
            color: '#08090d',
            fontFamily: 'monospace'
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
};

export default QrCodeSvg;
