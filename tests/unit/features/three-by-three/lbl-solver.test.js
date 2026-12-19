import assert from "node:assert/strict";
import test from "node:test";

import { createCubeEngine } from "../../../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { solveLblPlan } from "../../../../src/features/three-by-three/domain/three-by-three-lbl-solver.js";
import {
  LAST_LAYER_CORNER_ORIENT_A,
  LAST_LAYER_CORNER_ORIENT_B,
  LAST_LAYER_CORNER_T_PERM,
  LAST_LAYER_CORNER_Y_PERM,
  LAST_LAYER_EDGE_ORIENT,
  LAST_LAYER_EDGE_ORIENT_INV,
  LAST_LAYER_EDGE_PLL,
  LAST_LAYER_EDGE_PLL_INV
} from "../../../../src/features/three-by-three/domain/three-by-three-constants.js";
import { registerJsonModuleHook } from "../../../helpers/json-module-hook.js";

registerJsonModuleHook();
const { detectTriggersInMoves } = await import("../../../../src/core/presentation/components/StepsList.js");

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test("3x3 LBL produces no adjacent same-face moves inside any phase and preserves phase boundaries", () => {
  const engine = createCubeEngine();
  const rand = makeRng(20261219);
  const tokens = engine.MOVE_TOKENS;

  for (let round = 0; round < 30; round += 1) {
    let state = [...engine.SOLVED_FACELETS];
    for (let k = 0; k < 25; k += 1) {
      state = engine.applyMoveToken(state, tokens[Math.floor(rand() * tokens.length)]);
    }

    const plan = solveLblPlan(state, engine);
    assert.equal(plan.ok, true, `Round ${round + 1} failed: ${plan.message}`);
    assert.equal(engine.isCubeSolved(engine.applyMoveTokens(state, plan.moves)), true);

    let expectedStart = 0;
    for (const phase of plan.phases) {
      assert.equal(phase.startIdx, expectedStart, `Phase ${phase.id} startIdx mismatch at round ${round + 1}`);
      assert.ok(phase.endIdx > phase.startIdx, `Phase ${phase.id} should be non-empty at round ${round + 1}`);
      expectedStart = phase.endIdx;

      const slice = plan.moves.slice(phase.startIdx, phase.endIdx);
      for (let i = 0; i < slice.length - 1; i += 1) {
        assert.notEqual(
          slice[i][0],
          slice[i + 1][0],
          `Adjacent same-face moves (${slice[i]} ${slice[i + 1]}) in ${phase.id} at round ${round + 1}`
        );
      }
    }
    assert.equal(expectedStart, plan.moves.length);
  }
});

test("detectTriggersInMoves recognizes all 3x3 D-layer LBL formulas without shadowing", () => {
  const cases = [
    [LAST_LAYER_EDGE_ORIENT, "algorithms.yellowCross"],
    [LAST_LAYER_EDGE_ORIENT_INV, "algorithms.yellowCross"],
    [LAST_LAYER_CORNER_ORIENT_A, "algorithms.sune"],
    [LAST_LAYER_CORNER_ORIENT_B, "algorithms.antisune"],
    [LAST_LAYER_CORNER_T_PERM, "algorithms.adjacent"],
    [LAST_LAYER_CORNER_Y_PERM, "algorithms.diagonal"],
    [LAST_LAYER_EDGE_PLL, "algorithms.edgePll"],
    [LAST_LAYER_EDGE_PLL_INV, "algorithms.edgePll"]
  ];

  for (const [seq, expectedKey] of cases) {
    const badges = detectTriggersInMoves(["D", ...seq, "D'"]);
    assert.equal(badges.get(1)?.labelKey, expectedKey, `Expected ${expectedKey} for ${seq.join(" ")}`);
    assert.equal(badges.size, 1, `Formula ${seq.join(" ")} should match as a single badge, not shadowed sub-triggers`);
  }
});
