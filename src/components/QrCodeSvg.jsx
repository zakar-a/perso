import React, { useMemo } from 'react';

// Deterministic QR-style matrix generator (25x25 Version 2 QR layout with real finder & alignment patterns)
const buildQrMatrix = (text) => {
  const size = 25;
  const matrix = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (rowOffset, colOffset) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = rowOffset + r;
        const cc = colOffset + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r >= 0 && r <= 6 && c >= 0 && c <= 6) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          matrix[rr][cc] = isBorder || isInner ? 1 : 0;
        } else {
          matrix[rr][cc] = 0;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    reserved[6][i] = true;
    matrix[6][i] = i % 2 === 0 ? 1 : 0;
    reserved[i][6] = true;
    matrix[i][6] = i % 2 === 0 ? 1 : 0;
  }

  // Alignment pattern at (16, 16)
  for (let r = -2; r <= 2; r++) {
    for (let c = -2; c <= 2; c++) {
      const rr = 18 + r;
      const cc = 18 + c;
      reserved[rr][cc] = true;
      const isBorder = Math.abs(r) === 2 || Math.abs(c) === 2;
      const isCenter = r === 0 && c === 0;
      matrix[rr][cc] = isBorder || isCenter ? 1 : 0;
    }
  }

  // Seed hash from text
  const str = String(text || 'MAZAGAN');
  let h1 = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h1 ^= str.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (reserved[r][c]) continue;
      const charCode = str.charCodeAt((r * size + c) % str.length);
      const mix = ((h1 >>> ((r + c) % 16)) ^ (r * 31 + c * 17 + charCode * 13)) & 1;
      matrix[r][c] = mix;
    }
  }

  return matrix;
};

const QrCodeSvg = ({ value = 'MAZAGAN', size = 160, fgColor = '#08090d', bgColor = '#ffffff', label = null }) => {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);
  const gridCount = matrix.length;
  const quietZone = 2;
  const totalModules = gridCount + quietZone * 2;

  return (
    <div
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        background: bgColor,
        padding: '10px',
        borderRadius: '18px',
        boxShadow: '0 10px 28px rgba(0,0,0,0.45)',
        border: '2px solid rgba(226, 176, 83, 0.5)'
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalModules} ${totalModules}`}
        shapeRendering="crispEdges"
        style={{ display: 'block', borderRadius: '10px' }}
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
