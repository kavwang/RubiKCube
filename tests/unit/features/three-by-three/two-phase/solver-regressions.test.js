import assert from "node:assert/strict";
import test from "node:test";

import { createCubeEngine } from "../../../../../src/features/three-by-three/domain/three-by-three-cube-engine.js";
import { solveFastestPlan } from "../../../../../src/features/three-by-three/domain/three-by-three-fastest-solver.js";

function hasAdjacentSameFace(moves) {
  for (let i = 0; i < moves.length - 1; i += 1) {
    if (moves[i][0] === moves[i + 1][0]) return true;
  }
  return false;
}

test("Kociemba solves known hard Distance-20 scrambles and Superflip", () => {
  const engine = createCubeEngine();
  const cases = [
    ["Superflip", "U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2"],
    ["Hard20-1", "F U' F2 D' B U R' F' L D' R' U' L U B' D2 R' F U2 D2"],
    ["Hard20-2", "D' R2 F' D2 B2 U2 L' F R D' F2 L' B U' L2 U' R' F2 U2 L2"],
    ["Hard20-3", "R' U2 B2 L' F2 U' B D F U D' L D2 F' R B' D F' U' B2"]
  ];

  for (const [name, scramble] of cases) {
    const state = engine.applyMoveTokens([...engine.SOLVED_FACELETS], scramble.split(" "));
    const res = solveFastestPlan(state, engine);
    assert.equal(res.ok, true, `${name} failed: ${res.message}`);
    assert.equal(
      engine.isCubeSolved(engine.applyMoveTokens(state, res.moves)),
      true,
      `${name} solution did not solve cube`
    );
    assert.equal(
      hasAdjacentSameFace(res.moves),
      false,
      `${name} solution has adjacent same-face moves: ${res.moves.join(" ")}`
    );
  }
});

test("Kociemba does not detour across the Phase 1 to Phase 2 opposite-face boundary", () => {
  const engine = createCubeEngine();
  // L R2 U has inverse U' R2 L' (3 moves); Two-Phase may stop at 4 moves (U' L R2 L2)
  // because it exits Phase 1 at depth 2 and stops once total length <= TARGET_LENGTH (20).
  const cases = [
    ["L' R2", 2],
    ["B' F2", 2],
    ["D' U2", 2],
    ["L R2 U", 4]
  ];

  for (const [scramble, maxLen] of cases) {
    const state = engine.applyMoveTokens([...engine.SOLVED_FACELETS], scramble.split(" "));
    const res = solveFastestPlan(state, engine);
    assert.equal(res.ok, true, `${scramble} failed: ${res.message}`);
    assert.ok(
      res.moves.length <= maxLen,
      `${scramble} took ${res.moves.length} moves (${res.moves.join(" ")}), expected <= ${maxLen}`
    );
    assert.equal(
      engine.isCubeSolved(engine.applyMoveTokens(state, res.moves)),
      true,
      `${scramble} solution did not solve cube`
    );
  }
});

test("Kociemba solves a G1-only state cleanly without redundant moves", () => {
  const engine = createCubeEngine();
  const scramble = "U2 D2 R2 L2 F2 B2 U R2 F2 R2 U' R2 F2 R2 D R2 B2 R2";
  const state = engine.applyMoveTokens([...engine.SOLVED_FACELETS], scramble.split(" "));
  const res = solveFastestPlan(state, engine);
  assert.equal(res.ok, true, `G1 scramble failed: ${res.message}`);
  assert.equal(engine.isCubeSolved(engine.applyMoveTokens(state, res.moves)), true);
  assert.equal(hasAdjacentSameFace(res.moves), false);
});
