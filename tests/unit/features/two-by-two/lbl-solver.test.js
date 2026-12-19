import assert from "node:assert/strict";
import test from "node:test";

import { solveLbl2x2 } from "../../../../src/features/two-by-two/domain/two-by-two-lbl-solver.js";
import {
  applyMoveCOMulti,
  applyMoveCPMulti,
  encodeOri,
  encodePerm
} from "../../../../src/features/two-by-two/domain/two-by-two-moves.js";
import { moveToText } from "../../../../src/core/domain/move-notation.js";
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

test("2x2 LBL produces no adjacent same-face moves inside any phase and solves every scramble", () => {
  const rand = makeRng(987654321);

  for (let round = 0; round < 50; round += 1) {
    let cp = [0, 1, 2, 3, 4, 5, 6, 7];
    let co = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 15; k += 1) {
      const mv = Math.floor(rand() * 18);
      cp = applyMoveCPMulti(cp, Math.floor(mv / 3), (mv % 3) + 1);
      co = applyMoveCOMulti(co, Math.floor(mv / 3), (mv % 3) + 1);
    }

    const res = solveLbl2x2(cp, co);
    assert.equal(res.ok, true, `Round ${round + 1} failed: ${res.message}`);

    let checkCP = cp.slice();
    let checkCO = co.slice();
    for (const mv of res.moves) {
      checkCP = applyMoveCPMulti(checkCP, Math.floor(mv / 3), (mv % 3) + 1);
      checkCO = applyMoveCOMulti(checkCO, Math.floor(mv / 3), (mv % 3) + 1);
    }
    assert.equal(encodePerm(checkCP), 0, `Round ${round + 1} permutation unsolved`);
    assert.equal(encodeOri(checkCO), 0, `Round ${round + 1} orientation unsolved`);

    let expectedStart = 0;
    for (const phase of res.phases) {
      assert.equal(phase.startIdx, expectedStart, `Phase ${phase.id} startIdx mismatch at round ${round + 1}`);
      expectedStart = phase.endIdx;
      const slice = res.moves.slice(phase.startIdx, phase.endIdx).map(moveToText);
      for (let i = 0; i < slice.length - 1; i += 1) {
        assert.notEqual(
          slice[i][0],
          slice[i + 1][0],
          `Adjacent same-face moves (${slice[i]} ${slice[i + 1]}) in ${phase.id} at round ${round + 1}`
        );
      }
    }
    assert.equal(expectedStart, res.moves.length);
  }
});

test("detectTriggersInMoves recognizes 2x2 D-layer OLL/PLL algorithms without shadowing", () => {
  const cases = [
    ["R' D' R D' R' D2 R", "algorithms.sune"],
    ["R' D2 R D R' D R", "algorithms.antisune"],
    ["R2 D2 R' D2 R2", "algorithms.h"],
    ["R' D2 R2 D R2 D R2 D2 R'", "algorithms.pi"],
    ["R' D' R D R F' R' F", "algorithms.headlights"],
    ["F' R' D' R D F", "algorithms.chameleon"],
    ["F' R F R' D' R' D R", "algorithms.bowtie"],
    ["R' D' R D R F' R2 D R D R' D' R F", "algorithms.adjacent"],
    ["F' R' D R D R' D' R F R' D' R D R F' R' F", "algorithms.diagonal"]
  ];

  for (const [formula, expectedKey] of cases) {
    const tokens = formula.split(" ");
    const badges = detectTriggersInMoves(tokens);
    assert.equal(badges.get(0)?.labelKey, expectedKey, `Expected ${expectedKey} for ${formula}`);
    assert.equal(badges.size, 1, `Formula ${formula} should not be shadowed by shorter triggers`);
  }
});
