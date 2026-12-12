// Pure-JS color classification & face-to-sticker mapping for 2x2 and 3x3 cubes.

export const SCAN_FACE_ORDER = ["F", "R", "B", "L", "U", "D"];

// Canonical sRGB reference colors (tuned for typical glossy/matte stickerless & stickered cubes)
export const CANONICAL_FACE_RGB = {
  U: [242, 244, 245], // White
  D: [235, 208, 35],  // Yellow
  F: [25, 175, 85],   // Green
  B: [28, 92, 212],   // Blue
  R: [204, 38, 44],   // Red
  L: [238, 114, 24]   // Orange
};

// Orientation cues for physical cube scanning:
// "top" indicates which face should point UP while scanning the given face.
export const FACE_SCAN_GUIDES = {
  F: { face: "F", top: "U", next: "R" },
  R: { face: "R", top: "U", next: "B" },
  B: { face: "B", top: "U", next: "L" },
  L: { face: "L", top: "U", next: "U" },
  U: { face: "U", top: "B", next: "D" },
  D: { face: "D", top: "F", next: null }
};

// Top-left -> Top-right -> Bottom-left -> Bottom-right sticker keys per face for 2x2
const FACE_KEYS_2X2 = {
  U: ["ULB_U", "UBR_U", "UFL_U", "URF_U"],
  R: ["URF_R", "UBR_R", "DFR_R", "DRB_R"],
  F: ["UFL_F", "URF_F", "DLF_F", "DFR_F"],
  D: ["DLF_D", "DFR_D", "DBL_D", "DRB_D"],
  L: ["ULB_L", "UFL_L", "DBL_L", "DLF_L"],
  B: ["UBR_B", "ULB_B", "DRB_B", "DBL_B"]
};

function linearizeChannel(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/**
 * Convert sRGB (0-255) to CIELAB (D65).
 * @returns {[number, number, number]} [L, a, b]
 */
export function rgbToLab(r, g, b) {
  const lr = linearizeChannel(r);
  const lg = linearizeChannel(g);
  const lb = linearizeChannel(b);

  // sRGB -> XYZ (D65)
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = (0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb) / 1.00000;
  const z = (0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Perceptual color distance in LAB with reduced lightness weight to tolerate shadows & glare.
 */
export function labDistanceSq(lab1, lab2, lightnessWeight = 0.35) {
  const dL = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return lightnessWeight * dL * dL + da * da + db * db;
}

const CANONICAL_FACE_LAB = Object.fromEntries(
  Object.entries(CANONICAL_FACE_RGB).map(([face, [r, g, b]]) => [face, rgbToLab(r, g, b)])
);

/**
 * Classify a single [r, g, b] sample against reference LAB map.
 */
export function classifyRgb(rgb, refLabMap = CANONICAL_FACE_LAB) {
  const lab = rgbToLab(rgb[0], rgb[1], rgb[2]);
  let bestFace = "U";
  let bestDist = Infinity;

  for (const [face, refLab] of Object.entries(refLabMap)) {
    const dist = labDistanceSq(lab, refLab);
    if (dist < bestDist) {
      bestDist = dist;
      bestFace = face;
    }
  }
  return bestFace;
}

/**
 * Sample N x N grid cells from RGBA ImageData using the central 36% of each cell.
 * Uses trimmed average (ignoring darkest 20% and brightest 20% pixels) for glare/border rejection.
 */
export function sampleGridFromImageData(imageData, gridSize) {
  const { width, height, data } = imageData;
  const cellW = width / gridSize;
  const cellH = height / gridSize;
  const samples = [];

  for (let row = 0; row < gridSize; row += 1) {
    for (let col = 0; col < gridSize; col += 1) {
      const x0 = Math.max(0, Math.floor((col + 0.32) * cellW));
      const x1 = Math.min(width, Math.ceil((col + 0.68) * cellW));
      const y0 = Math.max(0, Math.floor((row + 0.32) * cellH));
      const y1 = Math.min(height, Math.ceil((row + 0.68) * cellH));

      const pixels = [];
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const idx = (y * width + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          pixels.push({ r, g, b, lum });
        }
      }

      if (pixels.length === 0) {
        samples.push([0, 0, 0]);
        continue;
      }

      pixels.sort((a, b) => a.lum - b.lum);
      const trimStart = Math.floor(pixels.length * 0.2);
      const trimEnd = Math.max(trimStart + 1, Math.ceil(pixels.length * 0.8));

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      for (let i = trimStart; i < trimEnd; i += 1) {
        sumR += pixels[i].r;
        sumG += pixels[i].g;
        sumB += pixels[i].b;
        count += 1;
      }

      samples.push([
        Math.round(sumR / count),
        Math.round(sumG / count),
        Math.round(sumB / count)
      ]);
    }
  }

  return samples;
}

/**
 * Build calibrated LAB references from 3x3 center stickers (index 4 of each face).
 * Falls back to canonical LAB for any face not yet scanned.
 */
export function buildCenterCalibratedRefs(faceRgbMap) {
  const refs = { ...CANONICAL_FACE_LAB };
  for (const face of SCAN_FACE_ORDER) {
    const samples = faceRgbMap[face];
    if (samples && samples.length === 9) {
      const [r, g, b] = samples[4];
      refs[face] = rgbToLab(r, g, b);
    }
  }
  return refs;
}

/**
 * Classify a single face's RGB samples into face letters.
 */
export function classifyFaceSamples(rgbSamples, refLabMap = CANONICAL_FACE_LAB) {
  return rgbSamples.map((rgb) => classifyRgb(rgb, refLabMap));
}

/**
 * Re-classify all scanned 3x3 faces using center-calibrated LAB references.
 * For 3x3, center cells (index 4) are pinned to their face letter.
 */
export function classifyAll3x3Faces(faceRgbMap) {
  const refs = buildCenterCalibratedRefs(faceRgbMap);
  const result = {};
  for (const face of Object.keys(faceRgbMap)) {
    const samples = faceRgbMap[face];
    if (!samples) continue;
    const classified = classifyFaceSamples(samples, refs);
    if (classified.length === 9) {
      classified[4] = face;
    }
    result[face] = classified;
  }
  return result;
}

/**
 * Re-classify all scanned 2x2 faces using adaptive white-balance estimation + canonical LAB.
 * Since 2x2 lacks center pieces, estimates illumination gain from the brightest neutral-chroma tile.
 */
export function classifyAll2x2Faces(faceRgbMap) {
  const allSamples = Object.values(faceRgbMap).flat().filter(Boolean);
  let gainR = 1;
  let gainG = 1;
  let gainB = 1;

  if (allSamples.length > 0) {
    // Pick the brightest low-saturation candidate as estimated white reference
    let bestWhite = null;
    let bestScore = -Infinity;
    for (const [r, g, b] of allSamples) {
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const spread = maxC - minC;
      const lum = (r + g + b) / 3;
      const score = lum - spread * 1.4;
      if (score > bestScore) {
        bestScore = score;
        bestWhite = [r, g, b];
      }
    }
    if (bestWhite && Math.min(...bestWhite) > 80) {
      const target = 242;
      gainR = Math.min(1.5, Math.max(0.7, target / bestWhite[0]));
      gainG = Math.min(1.5, Math.max(0.7, target / bestWhite[1]));
      gainB = Math.min(1.5, Math.max(0.7, target / bestWhite[2]));
    }
  }

  const result = {};
  for (const [face, samples] of Object.entries(faceRgbMap)) {
    if (!samples) continue;
    result[face] = samples.map(([r, g, b]) =>
      classifyRgb([
        Math.min(255, Math.round(r * gainR)),
        Math.min(255, Math.round(g * gainG)),
        Math.min(255, Math.round(b * gainB))
      ])
    );
  }
  return result;
}

/**
 * Convert scanned face color arrays ({ U, R, F, D, L, B }) to the exact stickerState Map
 * expected by 2x2 or 3x3 controllers.
 */
export function buildStickerStateFromFaces(size, faceColorsMap) {
  const state = new Map();

  if (size === 2) {
    for (const [face, keys] of Object.entries(FACE_KEYS_2X2)) {
      const colors = faceColorsMap[face];
      if (!colors) continue;
      keys.forEach((key, idx) => {
        if (colors[idx]) state.set(key, colors[idx]);
      });
    }
    return state;
  }

  for (const [face, colors] of Object.entries(faceColorsMap)) {
    if (!colors || colors.length !== 9) continue;
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        let x = 0;
        let y = 0;
        let z = 0;
        if (face === "U") {
          x = col - 1;
          y = 1;
          z = row - 1;
        } else if (face === "R") {
          x = 1;
          y = 1 - row;
          z = 1 - col;
        } else if (face === "F") {
          x = col - 1;
          y = 1 - row;
          z = 1;
        } else if (face === "D") {
          x = col - 1;
          y = -1;
          z = 1 - row;
        } else if (face === "L") {
          x = -1;
          y = 1 - row;
          z = col - 1;
        } else {
          x = 1 - col;
          y = 1 - row;
          z = -1;
        }
        const color = colors[row * 3 + col];
        if (color) state.set(`${x},${y},${z}_${face}`, color);
      }
    }
  }

  return state;
}

/**
 * Count sticker frequencies across all captured faces.
 */
export function countScannedColors(faceColorsMap) {
  const counts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
  for (const colors of Object.values(faceColorsMap)) {
    if (!colors) continue;
    for (const c of colors) {
      if (counts[c] !== undefined) counts[c] += 1;
    }
  }
  return counts;
}
