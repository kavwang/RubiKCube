import assert from "node:assert/strict";
import test from "node:test";

import { createCubeEngine } from "../../../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { validate3x3StickerState } from "../../../../src/features/three-by-three/domain/three-by-three-validator.js";
import { solveLblPlan } from "../../../../src/features/three-by-three/domain/three-by-three-lbl-solver.js";
import { solveFastestPlan } from "../../../../src/features/three-by-three/domain/three-by-three-fastest-solver.js";

function faceletsToStickerMap(engine, facelets) {
  const map = new Map();
  let idx = 0;
  for (const face of engine.FACE_ORDER) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        let x = 0;
        let y = 0;
        let z = 0;
        if (face === "U") { x = col - 1; y = 1; z = row - 1; }
        else if (face === "R") { x = 1; y = 1 - row; z = 1 - col; }
        else if (face === "F") { x = col - 1; y = 1 - row; z = 1; }
        else if (face === "D") { x = col - 1; y = -1; z = 1 - row; }
        else if (face === "L") { x = -1; y = 1 - row; z = col - 1; }
        else { x = 1 - col; y = 1 - row; z = -1; }
        map.set(`${x},${y},${z}_${face}`, facelets[idx]);
        idx += 1;
      }
    }
  }
  return map;
}

test("validate3x3StickerState accepts solved state and rejects empty or wrong color counts", () => {
  const engine = createCubeEngine();
  const solvedMap = faceletsToStickerMap(engine, engine.SOLVED_FACELETS);
  assert.deepEqual(validate3x3StickerState(solvedMap, engine), { ok: true, code: "OK" });

  const empty = new Map(solvedMap);
  empty.set("1,1,1_U", null);
  const emptyRes = validate3x3StickerState(empty, engine);
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.code, "INVALID_STATE");
  assert.equal(emptyRes.errorCode, "STICKERS_EMPTY");

  const badCount = new Map(solvedMap);
  badCount.set("1,1,1_U", "R");
  const badCountRes = validate3x3StickerState(badCount, engine);
  assert.equal(badCountRes.ok, false);
  assert.equal(badCountRes.code, "INVALID_STATE");
  assert.equal(badCountRes.errorCode, "INVALID_COLOR_COUNT_3X3");
});

test("validate3x3StickerState detects invalid pieces, single corner twist, edge flip, and parity mismatch", () => {
  const engine = createCubeEngine();

  // Invalid piece: swap U8 (U) and U5 (U)? Instead swap U8 (U) and D0 (D) to make U-D corner
  const invalidPiece = engine.SOLVED_FACELETS.slice();
  [invalidPiece[8], invalidPiece[27]] = [invalidPiece[27], invalidPiece[8]];
  const invalidPieceRes = validate3x3StickerState(faceletsToStickerMap(engine, invalidPiece), engine);
  assert.equal(invalidPieceRes.ok, false);
  assert.equal(invalidPieceRes.code, "INVALID_PIECE");
  assert.equal(invalidPieceRes.errorCode, "INVALID_CORNER_PIECE");

  // Single corner twist on URF: cycle (U8, R0, F2) = (8, 9, 20)
  const twisted = engine.SOLVED_FACELETS.slice();
  [twisted[8], twisted[9], twisted[20]] = [twisted[20], twisted[8], twisted[9]];
  const twistRes = validate3x3StickerState(faceletsToStickerMap(engine, twisted), engine);
  assert.equal(twistRes.ok, false);
  assert.equal(twistRes.code, "UNSOLVABLE");
  assert.equal(twistRes.errorCode, "WRONG_CORNER_ORIENTATION");
  assert.ok(twistRes.twistedCorners.includes("URF"));

  // Single edge flip on UF: swap (U7, F1) = (7, 19)
  const flipped = engine.SOLVED_FACELETS.slice();
  [flipped[7], flipped[19]] = [flipped[19], flipped[7]];
  const flipRes = validate3x3StickerState(faceletsToStickerMap(engine, flipped), engine);
  assert.equal(flipRes.ok, false);
  assert.equal(flipRes.code, "UNSOLVABLE");
  assert.equal(flipRes.errorCode, "WRONG_EDGE_FLIP");

  // Parity mismatch: swap two edges UF(7,19) and UB(1,46) while leaving corners solved
  const parity = engine.SOLVED_FACELETS.slice();
  [parity[7], parity[1]] = [parity[1], parity[7]];
  [parity[19], parity[46]] = [parity[46], parity[19]];
  const parityRes = validate3x3StickerState(faceletsToStickerMap(engine, parity), engine);
  assert.equal(parityRes.ok, false);
  assert.equal(parityRes.code, "UNSOLVABLE");
  assert.equal(parityRes.errorCode, "PARITY_MISMATCH");
});

test("3x3 parseMoves errorCode and solvers emit canonical phase.id metadata", () => {
  const engine = createCubeEngine();

  const badMove = engine.parseMoves("Z");
  assert.equal(badMove.ok, false);
  assert.equal(badMove.errorCode, "INVALID_SCRAMBLE_TOKEN");
  assert.deepEqual(badMove.errorParams, { token: "Z" });

  const state3 = engine.applyMovesToSolvedFacelets(["R", "U2", "F'"]);
  const lbl3 = solveLblPlan(state3, engine);
  assert.equal(lbl3.ok, true);
  assert.ok(lbl3.phases.every((p) => /^lbl_3x3_p[1-7]$/.test(p.id)));

  const fast3 = solveFastestPlan(state3, engine);
  assert.equal(fast3.ok, true);
  assert.equal(fast3.phases[0].id, "optimal_3x3");
});
