import assert from "node:assert/strict";
import test from "node:test";

import {
  detectCubeContour,
  sampleQuadGridFromImageData
} from "../../src/shared/camera/CubeContourDetector.js";
import { CANONICAL_FACE_RGB, classifyFaceSamples } from "../../src/shared/camera/CubeColorClassifier.js";

function renderSyntheticCubeImage({
  width = 240,
  height = 240,
  gridSize = 3,
  cx = 120,
  cy = 120,
  cubeSpan = 120,
  angleRad = 0,
  colors = null,
  bg = [24, 28, 36]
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
      if (lx >= 0 && lx < cubeSpan && ly >= 0 && ly < cubeSpan) {
        const cellSize = cubeSpan / gridSize;
        const col = Math.min(gridSize - 1, Math.floor(lx / cellSize));
        const row = Math.min(gridSize - 1, Math.floor(ly / cellSize));
        const inCellX = (lx % cellSize) / cellSize;
        const inCellY = (ly % cellSize) / cellSize;

        // Black plastic frame around cube and between stickers
        const isBorder = inCellX < 0.08 || inCellX > 0.92 || inCellY < 0.08 || inCellY > 0.92;
        rgb = isBorder ? [15, 15, 15] : palette[(row * gridSize + col) % palette.length];
      }

      const idx = (y * width + x) * 4;
      data[idx] = rgb[0];
      data[idx + 1] = rgb[1];
      data[idx + 2] = rgb[2];
      data[idx + 3] = 255;
    }
  }

  return { width, height, data };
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
