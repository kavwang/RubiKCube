import assert from "node:assert/strict";
import test from "node:test";

import {
  CANONICAL_FACE_RGB,
  buildStickerStateFromFaces,
  check3x3CenterMatch,
  classifyAll2x2Faces,
  classifyAll3x3Faces,
  classifyRgb,
  countScannedColors,
  getCornerCellsByFace,
  isSameFaceAsPrevious,
  sampleGridFromImageData,
  validateScannedCube
} from "../../../../src/features/camera-scanner/domain/CubeColorClassifier.js";
import { decodeCubeFromStickers, makeSolvedStickerState } from "../../../../src/features/two-by-two/domain/two-by-two-cube-state.js";
import { createCubeEngine } from "../../../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { validate3x3StickerState } from "../../../../src/features/three-by-three/domain/three-by-three-validator.js";

test("classifyRgb distinguishes canonical cube colors including white/yellow and red/orange", () => {
  assert.equal(classifyRgb([240, 240, 240]), "U"); // White
  assert.equal(classifyRgb([235, 205, 30]), "D");  // Yellow
  assert.equal(classifyRgb([20, 170, 80]), "F");   // Green
  assert.equal(classifyRgb([25, 90, 210]), "B");   // Blue
  assert.equal(classifyRgb([200, 35, 42]), "R");   // Red
  assert.equal(classifyRgb([240, 120, 25]), "L");  // Orange
});

test("sampleGridFromImageData extracts trimmed RGB per grid cell ignoring borders", () => {
  const width = 90;
  const height = 90;
  const data = new Uint8ClampedArray(width * height * 4);
  const expected = [
    CANONICAL_FACE_RGB.U,
    CANONICAL_FACE_RGB.R,
    CANONICAL_FACE_RGB.F,
    CANONICAL_FACE_RGB.D,
    CANONICAL_FACE_RGB.L,
    CANONICAL_FACE_RGB.B,
    CANONICAL_FACE_RGB.U,
    CANONICAL_FACE_RGB.R,
    CANONICAL_FACE_RGB.F
  ];

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const row = Math.floor(y / 30);
      const col = Math.floor(x / 30);
      const cellIdx = row * 3 + col;
      // Add dark border pixels at cell edges to verify central crop ignores them
      const lx = x % 30;
      const ly = y % 30;
      const isBorder = lx < 3 || lx >= 27 || ly < 3 || ly >= 27;
      const [r, g, b] = isBorder ? [10, 10, 10] : expected[cellIdx];
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }

  const samples = sampleGridFromImageData({ width, height, data }, 3);
  assert.equal(samples.length, 9);
  samples.forEach((rgb, idx) => {
    assert.deepEqual(rgb, expected[idx]);
  });
});

test("buildStickerStateFromFaces produces exact solved 2x2 state and decodes cleanly", () => {
  const solvedFaces = {
    U: ["U", "U", "U", "U"],
    R: ["R", "R", "R", "R"],
    F: ["F", "F", "F", "F"],
    D: ["D", "D", "D", "D"],
    L: ["L", "L", "L", "L"],
    B: ["B", "B", "B", "B"]
  };

  const scanned = buildStickerStateFromFaces(2, solvedFaces);
  const expected = makeSolvedStickerState();
  assert.equal(scanned.size, expected.size);
  for (const [k, v] of expected.entries()) {
    assert.equal(scanned.get(k), v, `Mismatch at ${k}`);
  }

  const decoded = decodeCubeFromStickers(scanned);
  assert.equal(decoded.ok, true);
});

test("buildStickerStateFromFaces produces exact solved 3x3 state", () => {
  const engine = createCubeEngine();
  const solvedFaces = {
    U: Array(9).fill("U"),
    R: Array(9).fill("R"),
    F: Array(9).fill("F"),
    D: Array(9).fill("D"),
    L: Array(9).fill("L"),
    B: Array(9).fill("B")
  };

  const scanned = buildStickerStateFromFaces(3, solvedFaces);
  const decoded = engine.decodeCubeFromStickers(scanned);
  assert.equal(decoded.ok, true);
  assert.equal(engine.isCubeSolved(decoded.state), true);
});

test("classifyAll3x3Faces adapts to warm-shifted lighting via center calibration", () => {
  // Simulate warm lighting shift (+25 R, -20 B) across all faces
  const shift = ([r, g, b]) => [
    Math.min(255, r + 25),
    g,
    Math.max(0, b - 20)
  ];

  const faceRgbMap = {
    U: Array(9).fill(shift(CANONICAL_FACE_RGB.U)),
    R: Array(9).fill(shift(CANONICAL_FACE_RGB.R)),
    F: Array(9).fill(shift(CANONICAL_FACE_RGB.F)),
    D: Array(9).fill(shift(CANONICAL_FACE_RGB.D)),
    L: Array(9).fill(shift(CANONICAL_FACE_RGB.L)),
    B: Array(9).fill(shift(CANONICAL_FACE_RGB.B))
  };

  const classified = classifyAll3x3Faces(faceRgbMap);
  const counts = countScannedColors(classified);
  for (const f of ["U", "R", "F", "D", "L", "B"]) {
    assert.equal(counts[f], 9);
  }
});

test("classifyAll2x2Faces classifies balanced white-shifted 2x2 faces", () => {
  const faceRgbMap = {
    U: Array(4).fill([215, 215, 195]),
    R: Array(4).fill(CANONICAL_FACE_RGB.R),
    F: Array(4).fill(CANONICAL_FACE_RGB.F),
    D: Array(4).fill(CANONICAL_FACE_RGB.D),
    L: Array(4).fill(CANONICAL_FACE_RGB.L),
    B: Array(4).fill(CANONICAL_FACE_RGB.B)
  };
  const classified = classifyAll2x2Faces(faceRgbMap);
  assert.deepEqual(classified.U, ["U", "U", "U", "U"]);
});

test("isSameFaceAsPrevious blocks duplicate capture of an unchanged face", () => {
  const faceF = Array(9).fill(CANONICAL_FACE_RGB.F);
  const slightlyJitteredF = faceF.map(([r, g, b]) => [r + 4, g - 3, b + 2]);
  const faceR = Array(9).fill(CANONICAL_FACE_RGB.R);

  assert.equal(isSameFaceAsPrevious(slightlyJitteredF, faceF), true);
  assert.equal(isSameFaceAsPrevious(faceR, faceF), false);
});

test("check3x3CenterMatch detects wrong face center before auto-capture", () => {
  const greenCenterFace = Array(9).fill(CANONICAL_FACE_RGB.F);
  const mismatch = check3x3CenterMatch(greenCenterFace, "R");
  assert.equal(mismatch.matches, false);
  assert.equal(mismatch.detectedCenter, "F");

  const match = check3x3CenterMatch(greenCenterFace, "F");
  assert.equal(match.matches, true);
  assert.equal(match.detectedCenter, "F");
});

test("validateScannedCube checks completeness, color counts, and physical solvability", () => {
  // Incomplete scan (< 6 faces)
  const incomplete = validateScannedCube(2, { F: ["F", "F", "F", "F"] }, decodeCubeFromStickers);
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.code, "INCOMPLETE");

  // Valid solved 2x2
  const valid2x2 = {
    U: ["U", "U", "U", "U"],
    R: ["R", "R", "R", "R"],
    F: ["F", "F", "F", "F"],
    D: ["D", "D", "D", "D"],
    L: ["L", "L", "L", "L"],
    B: ["B", "B", "B", "B"]
  };
  assert.equal(validateScannedCube(2, valid2x2, decodeCubeFromStickers).ok, true);

  // Invalid 2x2: all green (bad counts)
  const allGreen2x2 = {
    U: ["F", "F", "F", "F"],
    R: ["F", "F", "F", "F"],
    F: ["F", "F", "F", "F"],
    D: ["F", "F", "F", "F"],
    L: ["F", "F", "F", "F"],
    B: ["F", "F", "F", "F"]
  };
  assert.equal(validateScannedCube(2, allGreen2x2, decodeCubeFromStickers).ok, false);

  // Invalid 2x2: single twisted corner (URF twisted CW: U->R, R->F, F->U)
  const twisted2x2 = structuredClone(valid2x2);
  twisted2x2.U[3] = "R";
  twisted2x2.R[0] = "F";
  twisted2x2.F[1] = "U";
  const twistRes = validateScannedCube(2, twisted2x2, decodeCubeFromStickers);
  assert.equal(twistRes.ok, false);

  // Valid solved 3x3
  const valid3x3 = {
    U: Array(9).fill("U"),
    R: Array(9).fill("R"),
    F: Array(9).fill("F"),
    D: Array(9).fill("D"),
    L: Array(9).fill("L"),
    B: Array(9).fill("B")
  };
  assert.equal(validateScannedCube(3, valid3x3, validate3x3StickerState).ok, true);

  // Invalid 3x3: single flipped edge (UF edge swapped: U7=F, F1=U)
  const flippedEdge3x3 = structuredClone(valid3x3);
  flippedEdge3x3.U[7] = "F";
  flippedEdge3x3.F[1] = "U";
  const flipRes = validateScannedCube(3, flippedEdge3x3, validate3x3StickerState);
  assert.equal(flipRes.ok, false);
});

test("getCornerCellsByFace maps twisted corner names to exact 2D face preview cells", () => {
  const map2 = getCornerCellsByFace(2, ["URF"]);
  assert.deepEqual([...map2.U], [3]);
  assert.deepEqual([...map2.R], [0]);
  assert.deepEqual([...map2.F], [1]);
  assert.equal(map2.D.size, 0);

  const map3 = getCornerCellsByFace(3, ["URF", "DBL"]);
  assert.deepEqual([...map3.U], [8]);
  assert.deepEqual([...map3.R], [0]);
  assert.deepEqual([...map3.F], [2]);
  assert.deepEqual([...map3.D], [6]);
  assert.deepEqual([...map3.B], [8]);
  assert.deepEqual([...map3.L], [6]);
});
