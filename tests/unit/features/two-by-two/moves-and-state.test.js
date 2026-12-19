import assert from "node:assert/strict";
import test from "node:test";

import {
  applyMoveTokens2x2,
  moveTokenToId,
  parseMoves2x2
} from "../../../../src/features/two-by-two/domain/two-by-two-moves.js";
import {
  decodeCubeFromStickers,
  makeSolvedStickerState
} from "../../../../src/features/two-by-two/domain/two-by-two-cube-state.js";
import { solveLbl2x2 } from "../../../../src/features/two-by-two/domain/two-by-two-lbl-solver.js";
import { solveFastest2x2 } from "../../../../src/features/two-by-two/domain/two-by-two-fastest-solver.js";
import { moveToText } from "../../../../src/core/domain/move-notation.js";

test("parseMoves2x2 and applyMoveTokens2x2 parse valid notation and cancel inverses", () => {
  const parsed = parseMoves2x2("R U2 F'");
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.moves, ["R", "U2", "F'"]);
  assert.equal(moveToText(moveTokenToId("B2")), "B2");

  const bad = parseMoves2x2("R X2");
  assert.equal(bad.ok, false);
  assert.equal(bad.errorCode, "INVALID_SCRAMBLE_TOKEN");
  assert.deepEqual(bad.errorParams, { token: "X2" });

  const applied = applyMoveTokens2x2(["R", "U2", "U2", "R'"]);
  assert.deepEqual(applied.cp, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(applied.co, [0, 0, 0, 0, 0, 0, 0, 0]);
});

test("decodeCubeFromStickers emits structured errorCode and errorParams", () => {
  const empty = makeSolvedStickerState();
  empty.set("URF_U", null);
  assert.equal(decodeCubeFromStickers(empty).errorCode, "STICKERS_EMPTY");

  const badCount = makeSolvedStickerState();
  badCount.set("URF_U", "R");
  const res = decodeCubeFromStickers(badCount);
  assert.equal(res.ok, false);
  assert.equal(res.errorCode, "INVALID_COLOR_COUNT_2X2");
  assert.equal(res.errorParams.face, "U");
});

test("2x2 solvers emit canonical phase.id metadata", () => {
  const { cp, co } = applyMoveTokens2x2(["R", "U2", "F'"]);
  const lbl = solveLbl2x2(cp, co);
  assert.equal(lbl.ok, true);
  assert.deepEqual(lbl.phases.map((p) => p.id), ["lbl_2x2_p1", "lbl_2x2_p2", "lbl_2x2_p3"]);

  const optimal = solveFastest2x2(cp, co);
  assert.equal(optimal.ok, true);
  assert.equal(optimal.phases[0].id, "optimal_2x2");
});
