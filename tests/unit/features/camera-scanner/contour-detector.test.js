import assert from "node:assert/strict";
import test from "node:test";

import {
  detectCubeContour,
  sampleQuadGridFromImageData
} from "../../../../src/features/camera-scanner/domain/CubeContourDetector.js";
import { CANONICAL_FACE_RGB, classifyFaceSamples } from "../../../../src/features/camera-scanner/domain/CubeColorClassifier.js";

function renderSyntheticCubeImage({
  width = 240,
  height = 240,
  gridSize = 3,
  cx = 120,
  cy = 120,
  cubeSpan = 120,
  angleRad = 0,
  colors = null,
  bg = [24, 28, 36],
  stickerless = false,
  seamDarken = 0.72,
  brightness = 1,
  warmTint = [1, 1, 1],
  withHands = false,
  blurPasses = 0
}) {
  const data = new Uint8ClampedArray(width * height * 4);
  const palette = colors || [
    CANONICAL_FACE_RGB.U, CANONICAL_FACE_RGB.R, CANONICAL_FACE_RGB.F,
    CANONICAL_FACE_RGB.D, CANONICAL_FACE_RGB.L, CANONICAL_FACE_RGB.B,
    CANONICAL_FACE_RGB.U, CANONICAL_FACE_RGB.R, CANONICAL_FACE_RGB.F
  ];

  const cos = Math.cos(-angleRad);
  const sin = Math.sin(-angleRad);
  const half = cubeSpan / 2;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const lx = dx * cos - dy * sin + half;
      const ly = dx * sin + dy * cos + half;

      let rgb = bg;
      if (withHands) {
        // Textured room background + skin-toned fingers holding bottom/right edges
        const wallWave = Math.round(Math.sin(x * 0.08) * 14 + Math.cos(y * 0.07) * 12);
        rgb = [
          Math.max(0, Math.min(255, bg[0] + wallWave)),
          Math.max(0, Math.min(255, bg[1] + wallWave)),
          Math.max(0, Math.min(255, bg[2] + wallWave))
        ];
      }

      if (lx >= 0 && lx < cubeSpan && ly >= 0 && ly < cubeSpan) {
        const cellSize = cubeSpan / gridSize;
        const col = Math.min(gridSize - 1, Math.floor(lx / cellSize));
        const row = Math.min(gridSize - 1, Math.floor(ly / cellSize));
        const inCellX = (lx % cellSize) / cellSize;
        const inCellY = (ly % cellSize) / cellSize;

        const baseColor = palette[(row * gridSize + col) % palette.length];
        if (stickerless) {
          // Thin physical groove between molded plastic pieces (no black sticker frame)
          const isGroove = inCellX < 0.035 || inCellX > 0.965 || inCellY < 0.035 || inCellY > 0.965;
          rgb = isGroove
            ? [
                Math.round(baseColor[0] * seamDarken),
                Math.round(baseColor[1] * seamDarken),
                Math.round(baseColor[2] * seamDarken)
              ]
            : baseColor;
        } else {
          // Black plastic frame around cube and between stickers
          const isBorder = inCellX < 0.08 || inCellX > 0.92 || inCellY < 0.08 || inCellY > 0.92;
          rgb = isBorder ? [15, 15, 15] : baseColor;
        }
      }

      // Draw fingers gripping the left & bottom-right cube rims (breaks simple connected components)
      if (withHands) {
        const leftThumb =
          x >= cx - half - 26 && x <= cx - half + 8 && y >= cy - 12 && y <= cy + 44;
        const bottomFingers =
          x >= cx - 20 && x <= cx + half + 18 && y >= cy + half - 7 && y <= height - 1;
        if (leftThumb || bottomFingers) {
          rgb = [194, 148, 118];
        }
      }

      const idx = (y * width + x) * 4;
      data[idx] = Math.min(255, Math.max(0, Math.round(rgb[0] * brightness * warmTint[0])));
      data[idx + 1] = Math.min(255, Math.max(0, Math.round(rgb[1] * brightness * warmTint[1])));
      data[idx + 2] = Math.min(255, Math.max(0, Math.round(rgb[2] * brightness * warmTint[2])));
      data[idx + 3] = 255;
    }
  }

  let current = data;
  for (let pass = 0; pass < blurPasses; pass += 1) {
    const next = new Uint8ClampedArray(current.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let r = 0;
        let g = 0;
        let b = 0;
        let count = 0;
        for (let oy = -1; oy <= 1; oy += 1) {
          const ny = y + oy;
          if (ny < 0 || ny >= height) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const nx = x + ox;
            if (nx < 0 || nx >= width) continue;
            const i = (ny * width + nx) * 4;
            r += current[i];
            g += current[i + 1];
            b += current[i + 2];
            count += 1;
          }
        }
        const out = (y * width + x) * 4;
        next[out] = Math.round(r / count);
        next[out + 1] = Math.round(g / count);
        next[out + 2] = Math.round(b / count);
        next[out + 3] = 255;
      }
    }
    current = next;
  }

  return { width, height, data: current };
}

test("detectCubeContour finds off-center 3x3 cube face and classifies all 9 stickers", () => {
  const img = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 138,
    cy: 105,
    cubeSpan: 114
  });

  const det = detectCubeContour(img, 3);
  assert.equal(det.found, true);
  assert.equal(det.corners.length, 4);

  const samples = sampleQuadGridFromImageData(img, det.corners, 3);
  const faces = classifyFaceSamples(samples);
  assert.deepEqual(faces, ["U", "R", "F", "D", "L", "B", "U", "R", "F"]);
});

test("detectCubeContour finds rotated (15 deg) 3x3 cube face", () => {
  const img = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 120,
    cy: 120,
    cubeSpan: 120,
    angleRad: (15 * Math.PI) / 180
  });

  const det = detectCubeContour(img, 3);
  assert.equal(det.found, true);
  const samples = sampleQuadGridFromImageData(img, det.corners, 3);
  const faces = classifyFaceSamples(samples);
  assert.deepEqual(faces, ["U", "R", "F", "D", "L", "B", "U", "R", "F"]);
});

test("detectCubeContour finds 2x2 cube face and classifies 4 stickers", () => {
  const img = renderSyntheticCubeImage({
    gridSize: 2,
    cx: 112,
    cy: 128,
    cubeSpan: 110,
    colors: [
      CANONICAL_FACE_RGB.R,
      CANONICAL_FACE_RGB.U,
      CANONICAL_FACE_RGB.F,
      CANONICAL_FACE_RGB.D
    ]
  });

  const det = detectCubeContour(img, 2);
  assert.equal(det.found, true);
  const samples = sampleQuadGridFromImageData(img, det.corners, 2);
  const faces = classifyFaceSamples(samples);
  assert.deepEqual(faces, ["R", "U", "F", "D"]);
});

test("detectCubeContour rejects blank/empty frame without false positive", () => {
  const width = 180;
  const height = 180;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = 45;
    data[i + 1] = 48;
    data[i + 2] = 52;
    data[i + 3] = 255;
  }

  const det = detectCubeContour({ width, height, data }, 3);
  assert.equal(det.found, false);
  assert.equal(det.corners, null);
});

test("detectCubeContour rejects non-cube striped or noisy dark backgrounds", () => {
  const width = 180;
  const height = 180;

  // 1. Horizontal stripes (no vertical grid seams)
  const stripes = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const bright = Math.floor(y / 18) % 2 === 0 ? 210 : 30;
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      stripes[idx] = bright;
      stripes[idx + 1] = bright;
      stripes[idx + 2] = bright;
      stripes[idx + 3] = 255;
    }
  }
  assert.equal(detectCubeContour({ width, height, data: stripes }, 3).found, false);

  // 2. High-frequency noisy texture inside a bright square
  const noisy = new Uint8ClampedArray(width * height * 4);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inBox = x >= 40 && x < 140 && y >= 40 && y < 140;
      const v = inBox ? Math.floor(rand() * 255) : 20;
      const idx = (y * width + x) * 4;
      noisy[idx] = v;
      noisy[idx + 1] = Math.floor(rand() * 255 * (inBox ? 1 : 0.1));
      noisy[idx + 2] = Math.floor(rand() * 255 * (inBox ? 1 : 0.1));
      noisy[idx + 3] = 255;
    }
  }
  assert.equal(detectCubeContour({ width, height, data: noisy }, 3).found, false);
});

test("detectCubeContour finds handheld 3x3 cube gripped by fingers against textured wall", () => {
  const img = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 122,
    cy: 112,
    cubeSpan: 126,
    bg: [135, 130, 122],
    withHands: true
  });

  const det = detectCubeContour(img, 3);
  assert.equal(det.found, true);
  const samples = sampleQuadGridFromImageData(img, det.corners, 3);
  const faces = classifyFaceSamples(samples);
  assert.deepEqual(faces, ["U", "R", "F", "D", "L", "B", "U", "R", "F"]);
});

test("detectCubeContour finds stickerless 3x3 cube with thin plastic seams", () => {
  const img = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 118,
    cy: 124,
    cubeSpan: 124,
    bg: [110, 115, 120],
    stickerless: true,
    seamDarken: 0.68
  });

  const det = detectCubeContour(img, 3);
  assert.equal(det.found, true);
  const samples = sampleQuadGridFromImageData(img, det.corners, 3);
  const faces = classifyFaceSamples(samples);
  assert.deepEqual(faces, ["U", "R", "F", "D", "L", "B", "U", "R", "F"]);
});

test("detectCubeContour finds slightly blurry cube in dim warm indoor lighting", () => {
  const img = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 120,
    cy: 120,
    cubeSpan: 122,
    bg: [72, 66, 58],
    brightness: 0.65,
    warmTint: [1.05, 0.98, 0.92],
    blurPasses: 2
  });

  const det = detectCubeContour(img, 3);
  assert.equal(det.found, true);
  const samples = sampleQuadGridFromImageData(img, det.corners, 3);
  const faces = classifyFaceSamples(samples);
  assert.deepEqual(faces, ["U", "R", "F", "D", "L", "B", "U", "R", "F"]);
});

test("detectCubeContour tracks cube smoothly across shifted frames with prevCornersNorm", () => {
  const frame1 = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 116,
    cy: 118,
    cubeSpan: 118,
    withHands: true,
    bg: [120, 118, 115]
  });
  const det1 = detectCubeContour(frame1, 3);
  assert.equal(det1.found, true);

  const frame2 = renderSyntheticCubeImage({
    gridSize: 3,
    cx: 124,
    cy: 122,
    cubeSpan: 120,
    withHands: true,
    bg: [120, 118, 115],
    blurPasses: 1
  });
  const det2 = detectCubeContour(frame2, 3, det1.corners);
  assert.equal(det2.found, true);
  const samples2 = sampleQuadGridFromImageData(frame2, det2.corners, 3);
  assert.deepEqual(classifyFaceSamples(samples2), ["U", "R", "F", "D", "L", "B", "U", "R", "F"]);
});

test("detectCubeContour rejects low-saturation monochrome dark grid/keyboard bezel", () => {
  const width = 200;
  const height = 200;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let v = 25;
      if (x >= 40 && x < 160 && y >= 40 && y < 160) {
        const lx = x - 40;
        const ly = y - 40;
        const cellX = (lx % 40) / 40;
        const cellY = (ly % 40) / 40;
        const isGap = cellX < 0.08 || cellX > 0.92 || cellY < 0.08 || cellY > 0.92;
        v = isGap ? 10 : 58; // Dark gray keycaps (neither bright white nor colorful)
      }
      const idx = (y * width + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  const det = detectCubeContour({ width, height, data }, 3);
  assert.equal(det.found, false);
});
