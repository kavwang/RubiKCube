import assert from "node:assert/strict";
import test from "node:test";

import { createCubeEngine } from "../../../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { detectLblStage3x3 } from "../../../../src/features/three-by-three/domain/three-by-three-lbl-stage.js";
import { solveLblPlan } from "../../../../src/features/three-by-three/domain/three-by-three-lbl-solver.js";
import {
  LAST_LAYER_CORNER_ORIENT_A,
  LAST_LAYER_CORNER_T_PERM,
  LAST_LAYER_EDGE_ORIENT,
  LAST_LAYER_EDGE_PLL
} from "../../../../src/features/three-by-three/domain/three-by-three-constants.js";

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

  // Stage 7 (PLL-E)
  const st7 = engine.applyMovesToSolvedFacelets(LAST_LAYER_EDGE_PLL);
  const det7 = detectLblStage3x3(st7, engine);
  assert.equal(det7.valid, true);
  assert.equal(det7.currentStage.id, "lbl_3x3_p7");
  assert.equal(det7.completedCount, 6);

  // Stage 6 (PLL-C)
  const st6 = engine.applyMovesToSolvedFacelets(LAST_LAYER_CORNER_T_PERM);
  const det6 = detectLblStage3x3(st6, engine);
  assert.equal(det6.valid, true);
  assert.equal(det6.currentStage.id, "lbl_3x3_p6");
  assert.equal(det6.completedCount, 5);

  // Stage 5 (OLL corners)
  const st5 = engine.applyMovesToSolvedFacelets(LAST_LAYER_CORNER_ORIENT_A);
  const det5 = detectLblStage3x3(st5, engine);
  assert.equal(det5.valid, true);
  assert.equal(det5.currentStage.id, "lbl_3x3_p5");
  assert.equal(det5.completedCount, 4);

  // Stage 4 (Yellow cross)
  const st4 = engine.applyMovesToSolvedFacelets(LAST_LAYER_EDGE_ORIENT);
  const det4 = detectLblStage3x3(st4, engine);
  assert.equal(det4.valid, true);
  assert.equal(det4.currentStage.id, "lbl_3x3_p4");
  assert.equal(det4.completedCount, 3);

  // Stage 3 (Middle edges)
  const st3 = engine.applyMovesToSolvedFacelets(["D'", "R'", "D", "R", "D", "F", "D'", "F'"]);
  const det3 = detectLblStage3x3(st3, engine);
  assert.equal(det3.valid, true);
  assert.equal(det3.currentStage.id, "lbl_3x3_p3");
  assert.equal(det3.completedCount, 2);

  // Stage 2 (White corners)
  const st2 = engine.applyMovesToSolvedFacelets(["R'", "D'", "R"]);
  const det2 = detectLblStage3x3(st2, engine);
  assert.equal(det2.valid, true);
  assert.equal(det2.currentStage.id, "lbl_3x3_p2");
  assert.equal(det2.completedCount, 1);
  assert.equal(det2.currentStage.subDone, 3);

  // Stage 1 (White cross)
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

  const bad = engine.SOLVED_FACELETS.slice();
  const tmp = bad[0];
  bad[0] = bad[9];
  bad[9] = tmp;
  const detBad = detectLblStage3x3(bad, engine);
  assert.equal(detBad.valid, false);
  assert.equal(detBad.status, "invalid");
});
