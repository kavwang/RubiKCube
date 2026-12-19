import assert from "node:assert/strict";
import test from "node:test";

import { makeSolvedStickerState } from "../../../../src/features/two-by-two/domain/two-by-two-cube-state.js";
import { applyMoveTokens2x2 } from "../../../../src/features/two-by-two/domain/two-by-two-moves.js";
import { detectLblStage2x2 } from "../../../../src/features/two-by-two/domain/two-by-two-lbl-stage.js";
import { solveLbl2x2 } from "../../../../src/features/two-by-two/domain/two-by-two-lbl-solver.js";

test("detectLblStage2x2 accurately identifies all 3 2x2 LBL stages and solved state", () => {
  const solvedMap = makeSolvedStickerState();
  const detSolved = detectLblStage2x2(solvedMap);
  assert.equal(detSolved.valid, true);
  assert.equal(detSolved.isSolved, true);
  assert.equal(detSolved.completedCount, 3);

  // Stage 3 (PLL): D turn preserves U layer & D orientation, permutes D corners
  const s3 = applyMoveTokens2x2(["D"]);
  const det3 = detectLblStage2x2(s3);
  assert.equal(det3.valid, true);
  assert.equal(det3.currentStage.id, "lbl_2x2_p3");
  assert.equal(det3.completedCount, 2);

  // Stage 2 (OLL): D-layer Sune preserves U layer, twists D corners
  const s2 = applyMoveTokens2x2(["R'", "D'", "R", "D'", "R'", "D2", "R"]);
  const det2 = detectLblStage2x2(s2);
  assert.equal(det2.valid, true);
  assert.equal(det2.currentStage.id, "lbl_2x2_p2");
  assert.equal(det2.completedCount, 1);

  // Stage 1 (First Layer): R U breaks U layer
  const s1 = applyMoveTokens2x2(["R", "U"]);
  const det1 = detectLblStage2x2(s1);
  assert.equal(det1.valid, true);
  assert.equal(det1.currentStage.id, "lbl_2x2_p1");
  assert.equal(det1.completedCount, 0);

  // Verify solveLbl2x2 completes cleanly from Stage 1
  const plan = solveLbl2x2(s1.cp, s1.co);
  assert.equal(plan.ok, true);

  // Incomplete map returns invalid
  const incomplete = makeSolvedStickerState();
  incomplete.set("UFR_U", null);
  assert.equal(detectLblStage2x2(incomplete).valid, false);
});
