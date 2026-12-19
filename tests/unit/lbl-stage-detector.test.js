import assert from "node:assert/strict";
import test from "node:test";

import { createCubeEngine } from "../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { detectLblStage3x3 } from "../../src/features/three-by-three/domain/three-by-three-lbl-stage.js";
import { solveLblPlan } from "../../src/features/three-by-three/domain/three-by-three-lbl-solver.js";
import {
  LAST_LAYER_CORNER_ORIENT_A,
  LAST_LAYER_CORNER_T_PERM,
  LAST_LAYER_EDGE_ORIENT,
  LAST_LAYER_EDGE_PLL
} from "../../src/features/three-by-three/domain/three-by-three-constants.js";

import { makeSolvedStickerState } from "../../src/features/two-by-two/domain/two-by-two-cube-state.js";
import { applyMoveCOMulti, applyMoveCPMulti } from "../../src/features/two-by-two/domain/two-by-two-moves.js";
import { detectLblStage2x2 } from "../../src/features/two-by-two/domain/two-by-two-lbl-stage.js";
import { solveLbl2x2 } from "../../src/features/two-by-two/domain/two-by-two-lbl-solver.js";

function apply2x2Tokens(cpStart, coStart, tokens) {
  const faceMap = { U: 0, R: 1, F: 2, D: 3, L: 4, B: 5 };
  let cp = cpStart.slice();
  let co = coStart.slice();
  for (const token of tokens) {
    const face = faceMap[token[0]];
    const turns = token.endsWith("2") ? 2 : token.endsWith("'") ? 3 : 1;
    cp = applyMoveCPMulti(cp, face, turns);
    co = applyMoveCOMulti(co, face, turns);
  }
  return { cp, co };
}

test("detectLblStage3x3 detects solved cube as all 7 stages complete", () => {
  const engine = createCubeEngine();
  const res = detectLblStage3x3(engine.SOLVED_FACELETS, engine);
  assert.equal(res.valid, true);
  assert.equal(res.isSolved, true);
  assert.equal(res.completedCount, 7);
  assert.equal(res.currentStage, null);
  assert.equal(res.stages.every((s) => s.done), true);
});

test("detectLblStage3x3 accurately identifies every intermediate 3x3 LBL stage", () => {
  const engine = createCubeEngine();

  // Stage 7 (PLL-E): apply last-layer edge PLL from solved
  const st7 = engine.applyMovesToSolvedFacelets(LAST_LAYER_EDGE_PLL);
  const det7 = detectLblStage3x3(st7, engine);
  assert.equal(det7.valid, true);
  assert.equal(det7.currentStage.id, "lbl_3x3_p7");
  assert.equal(det7.completedCount, 6);

  // Stage 6 (PLL-C): apply T-perm from solved
  const st6 = engine.applyMovesToSolvedFacelets(LAST_LAYER_CORNER_T_PERM);
  const det6 = detectLblStage3x3(st6, engine);
  assert.equal(det6.valid, true);
  assert.equal(det6.currentStage.id, "lbl_3x3_p6");
  assert.equal(det6.completedCount, 5);

  // Stage 5 (OLL corners): apply Sune-like corner orientation from solved
  const st5 = engine.applyMovesToSolvedFacelets(LAST_LAYER_CORNER_ORIENT_A);
  const det5 = detectLblStage3x3(st5, engine);
  assert.equal(det5.valid, true);
  assert.equal(det5.currentStage.id, "lbl_3x3_p5");
  assert.equal(det5.completedCount, 4);

  // Stage 4 (Yellow cross): apply EO macro from solved
  const st4 = engine.applyMovesToSolvedFacelets(LAST_LAYER_EDGE_ORIENT);
  const det4 = detectLblStage3x3(st4, engine);
  assert.equal(det4.valid, true);
  assert.equal(det4.currentStage.id, "lbl_3x3_p4");
  assert.equal(det4.completedCount, 3);

  // Stage 3 (Middle edges): apply a middle-layer insertion macro from solved (preserves Layer 1)
  const st3 = engine.applyMovesToSolvedFacelets(["D'", "R'", "D", "R", "D", "F", "D'", "F'"]);
  const det3 = detectLblStage3x3(st3, engine);
  assert.equal(det3.valid, true);
  assert.equal(det3.currentStage.id, "lbl_3x3_p3");
  assert.equal(det3.completedCount, 2);

  // Stage 2 (White corners): apply 3-move corner extraction preserving white cross
  const st2 = engine.applyMovesToSolvedFacelets(["R'", "D'", "R"]);
  const det2 = detectLblStage3x3(st2, engine);
  assert.equal(det2.valid, true);
  assert.equal(det2.currentStage.id, "lbl_3x3_p2");
  assert.equal(det2.completedCount, 1);
  assert.equal(det2.currentStage.subDone, 3);

  // Stage 1 (White cross): break cross with R move
  const st1 = engine.applyMovesToSolvedFacelets(["R"]);
  const det1 = detectLblStage3x3(st1, engine);
  assert.equal(det1.valid, true);
  assert.equal(det1.currentStage.id, "lbl_3x3_p1");
  assert.equal(det1.completedCount, 0);
  assert.equal(det1.currentStage.subDone, 3);
});

test("detectLblStage3x3 progresses monotonically through solveLblPlan phases", () => {
  const engine = createCubeEngine();
  const scramble = ["R", "U", "F'", "L2", "D", "B'", "R'", "U2", "F"];
  const startState = engine.applyMovesToSolvedFacelets(scramble);
  const plan = solveLblPlan(startState, engine);
  assert.equal(plan.ok, true);

  let state = startState;
  for (const phase of plan.phases) {
    // Advance to the end of this phase
    state = engine.applyMoveTokens(state, plan.moves.slice(phase.startIdx, phase.endIdx));
    const det = detectLblStage3x3(state, engine);
    assert.equal(det.valid, true);
    const matchingStage = det.stages.find((s) => s.phaseName === phase.name);
    assert.ok(matchingStage, `Expected stage metadata for ${phase.name}`);
    assert.equal(matchingStage.done, true, `Stage ${phase.name} should be done after its moves`);
  }
  assert.equal(detectLblStage3x3(state, engine).isSolved, true);
});

test("detectLblStage3x3 rejects incomplete and physically invalid cubes", () => {
  const engine = createCubeEngine();
  const emptyMap = new Map([["0,0,0|0,1,0", null]]);
  assert.equal(detectLblStage3x3(emptyMap, engine).valid, false);
  assert.equal(detectLblStage3x3(emptyMap, engine).status, "incomplete");

  // Swap 2 stickers to create invalid state
  const bad = engine.SOLVED_FACELETS.slice();
  const tmp = bad[0];
  bad[0] = bad[9];
  bad[9] = tmp;
  const detBad = detectLblStage3x3(bad, engine);
  assert.equal(detBad.valid, false);
  assert.equal(detBad.status, "invalid");
});

test("detectLblStage2x2 accurately identifies all 3 2x2 LBL stages and solved state", () => {
  const solvedMap = makeSolvedStickerState();
  const detSolved = detectLblStage2x2(solvedMap);
  assert.equal(detSolved.valid, true);
  assert.equal(detSolved.isSolved, true);
  assert.equal(detSolved.completedCount, 3);

  const idCP = [0, 1, 2, 3, 4, 5, 6, 7];
  const idCO = [0, 0, 0, 0, 0, 0, 0, 0];

  // Stage 3 (PLL): D turn preserves U layer & D orientation, permutes D corners
  const s3 = apply2x2Tokens(idCP, idCO, ["D"]);
  const det3 = detectLblStage2x2(s3);
  assert.equal(det3.valid, true);
  assert.equal(det3.currentStage.id, "lbl_2x2_p3");
  assert.equal(det3.completedCount, 2);

  // Stage 2 (OLL): D-layer Sune preserves U layer, twists D corners
  const s2 = apply2x2Tokens(idCP, idCO, ["R'", "D'", "R", "D'", "R'", "D2", "R"]);
  const det2 = detectLblStage2x2(s2);
  assert.equal(det2.valid, true);
  assert.equal(det2.currentStage.id, "lbl_2x2_p2");
  assert.equal(det2.completedCount, 1);

  // Stage 1 (First Layer): R breaks U layer
  const s1 = apply2x2Tokens(idCP, idCO, ["R", "U"]);
  const det1 = detectLblStage2x2(s1);
  assert.equal(det1.valid, true);
  assert.equal(det1.currentStage.id, "lbl_2x2_p1");
  assert.equal(det1.completedCount, 0);

  // Verify solveLbl2x2 completes every stage cleanly
  const plan = solveLbl2x2(s1.cp, s1.co);
  assert.equal(plan.ok, true);

  // Incomplete map returns invalid/incomplete
  const incomplete = makeSolvedStickerState();
  incomplete.set("UFR_U", null);
  assert.equal(detectLblStage2x2(incomplete).valid, false);
});
