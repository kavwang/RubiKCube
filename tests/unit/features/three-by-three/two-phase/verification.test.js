import assert from "node:assert/strict";
import test from "node:test";
import {
  CubieCube,
  MOVE_CUBES,
  verifyCubieCube,
  getPermutationParity
} from "../../../../../src/features/three-by-three/domain/two-phase/cubie-cube.js";
import { initSolver, solve } from "../../../../../src/features/three-by-three/domain/two-phase/solver.js";
import { solveFastestPlan } from "../../../../../src/features/three-by-three/domain/three-by-three-fastest-solver.js";
import { solveLblPlan } from "../../../../../src/features/three-by-three/domain/three-by-three-lbl-solver.js";
import { createCubeEngine } from "../../../../../src/features/three-by-three/domain/three-by-three-cube-engine.js";

// Ensure tables are initialized
initSolver();

test("getPermutationParity: correctly determines parity", () => {
  assert.equal(getPermutationParity([0, 1, 2, 3]), 0); // Identity: even
  assert.equal(getPermutationParity([1, 0, 2, 3]), 1); // 1 swap: odd
  assert.equal(getPermutationParity([1, 0, 3, 2]), 0); // 2 swaps: even
  assert.equal(getPermutationParity([3, 0, 1, 2]), 1); // 4-cycle: 3 swaps -> odd
});

test("verifyCubieCube: identity cube is valid", () => {
  const cube = new CubieCube();
  const res = verifyCubieCube(cube);
  assert.equal(res.valid, true);
  assert.equal(cube.verify().valid, true);
});

test("verifyCubieCube: legal moves preserve cube validity", () => {
  let cube = new CubieCube();
  // Apply a sequence of legal moves
  const moves = [0, 3, 6, 9, 12, 15, 1, 4, 7];
  for (const m of moves) {
    cube = cube.multiply(MOVE_CUBES[m]);
    const res = verifyCubieCube(cube);
    assert.equal(res.valid, true, `Invalid after move ${m}`);
  }
});

test("verifyCubieCube: rejects single corner twist", () => {
  const cube = new CubieCube();
  cube.co[0] = 1; // twist one corner
  const res = verifyCubieCube(cube);
  assert.equal(res.valid, false);
  assert.match(res.error, /角塊方向總和不合法/);
});

test("verifyCubieCube: accepts balanced corner twists", () => {
  const cube = new CubieCube();
  cube.co[0] = 1;
  cube.co[1] = 2; // sum = 3 % 3 === 0
  const res = verifyCubieCube(cube);
  assert.equal(res.valid, true);
});

test("verifyCubieCube: rejects single edge flip", () => {
  const cube = new CubieCube();
  cube.eo[0] = 1; // flip one edge
  const res = verifyCubieCube(cube);
  assert.equal(res.valid, false);
  assert.match(res.error, /稜塊方向總和不合法/);
});

test("verifyCubieCube: accepts paired edge flips", () => {
  const cube = new CubieCube();
  cube.eo[0] = 1;
  cube.eo[1] = 1; // sum = 2 % 2 === 0
  const res = verifyCubieCube(cube);
  assert.equal(res.valid, true);
});

test("verifyCubieCube: rejects two corners swapped (parity mismatch)", () => {
  const cube = new CubieCube();
  // Swap corner 0 and corner 1
  const tmp = cube.cp[0];
  cube.cp[0] = cube.cp[1];
  cube.cp[1] = tmp;

  const res = verifyCubieCube(cube);
  assert.equal(res.valid, false);
  assert.match(res.error, /置換奇偶性不一致/);
});

test("verifyCubieCube: rejects two edges swapped (parity mismatch)", () => {
  const cube = new CubieCube();
  // Swap edge 0 and edge 1
  const tmp = cube.ep[0];
  cube.ep[0] = cube.ep[1];
  cube.ep[1] = tmp;

  const res = verifyCubieCube(cube);
  assert.equal(res.valid, false);
  assert.match(res.error, /置換奇偶性不一致/);
});

test("verifyCubieCube: accepts two corners AND two edges swapped (matching parity)", () => {
  const cube = new CubieCube();
  // Swap corners 0 and 1
  let tmp = cube.cp[0];
  cube.cp[0] = cube.cp[1];
  cube.cp[1] = tmp;
  // Swap edges 0 and 1
  tmp = cube.ep[0];
  cube.ep[0] = cube.ep[1];
  cube.ep[1] = tmp;

  const res = verifyCubieCube(cube);
  assert.equal(res.valid, true);
});

test("verifyCubieCube: rejects duplicate corner or edge piece", () => {
  const cube1 = new CubieCube();
  cube1.cp[0] = cube1.cp[1]; // duplicate corner
  const res1 = verifyCubieCube(cube1);
  assert.equal(res1.valid, false);
  assert.match(res1.error, /角塊存在重複或遺失/);

  const cube2 = new CubieCube();
  cube2.ep[0] = cube2.ep[1]; // duplicate edge
  const res2 = verifyCubieCube(cube2);
  assert.equal(res2.valid, false);
  assert.match(res2.error, /稜塊存在重複或遺失/);
});

test("verifyCubieCube: rejects out-of-range orientations", () => {
  const cube1 = new CubieCube();
  cube1.co[0] = 3;
  const res1 = verifyCubieCube(cube1);
  assert.equal(res1.valid, false);
  assert.match(res1.error, /角塊方向值無效/);

  const cube2 = new CubieCube();
  cube2.eo[0] = 2;
  const res2 = verifyCubieCube(cube2);
  assert.equal(res2.valid, false);
  assert.match(res2.error, /稜塊方向值無效/);
});

test("solve: returns '' for solved identity cube", () => {
  const cube = new CubieCube();
  assert.equal(solve(cube), "");
});

test("solve: returns move sequence string for scrambled cube", () => {
  let cube = new CubieCube();
  cube = cube.multiply(MOVE_CUBES[3]); // R
  cube = cube.multiply(MOVE_CUBES[0]); // U
  const sol = solve(cube);
  assert.equal(typeof sol, "string");
  assert.ok(sol.length > 0);
});

test("solve: returns null for unsolvable cube", () => {
  const cube = new CubieCube();
  cube.co[0] = 1; // single corner twist -> unsolvable
  assert.equal(solve(cube), null);

  const cube2 = new CubieCube();
  // swap two corners
  const tmp = cube2.cp[0];
  cube2.cp[0] = cube2.cp[1];
  cube2.cp[1] = tmp;
  assert.equal(solve(cube2), null);
});

test("solveFastestPlan: returns ok: true with empty moves for identity state", () => {
  const engine = createCubeEngine();
  const plan = solveFastestPlan(engine.SOLVED_FACELETS, engine);
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.moves, []);
});

test("solveFastestPlan: returns ok: true for valid scramble", () => {
  const engine = createCubeEngine();
  const state = engine.applyMoveTokens(engine.SOLVED_FACELETS, ["R", "U", "R'", "U'"]);
  const plan = solveFastestPlan(state, engine);
  assert.equal(plan.ok, true);
  assert.ok(plan.moves.length > 0);
});

test("solveFastestPlan: returns ok: false for single corner twist", () => {
  const engine = createCubeEngine();
  const state = [...engine.SOLVED_FACELETS];
  // Corner URF facelets are: U8 (index 8), R0 (index 9), F2 (index 20)
  // Normal solved: state[8]='U', state[9]='R', state[20]='F'
  // Twist corner CW: state[8]='F', state[9]='U', state[20]='R'
  state[8] = "F";
  state[9] = "U";
  state[20] = "R";

  const plan = solveFastestPlan(state, engine);
  assert.equal(plan.ok, false);
  assert.match(plan.message, /不合法|角塊方向總和不合法/);
});

test("solveFastestPlan: returns ok: false for single edge flip", () => {
  const engine = createCubeEngine();
  const state = [...engine.SOLVED_FACELETS];
  // Edge UR facelets are: U5 (index 5), R1 (index 10)
  // Solved: state[5]='U', state[10]='R'
  // Flip edge: state[5]='R', state[10]='U'
  state[5] = "R";
  state[10] = "U";

  const plan = solveFastestPlan(state, engine);
  assert.equal(plan.ok, false);
  assert.match(plan.message, /不合法|稜塊方向總和不合法/);
});

test("solveFastestPlan: returns ok: false for two corners swapped", () => {
  const engine = createCubeEngine();
  const state = [...engine.SOLVED_FACELETS];
  // Corner URF: U8 (8), R0 (9), F2 (20) - solved U, R, F
  // Corner UFL: U6 (6), F0 (18), L2 (38) - solved U, F, L
  // Swap URF piece with UFL piece
  // URF position gets UFL piece (U, F, L):
  state[8] = "U";
  state[9] = "F";
  state[20] = "L";
  // UFL position gets URF piece (U, R, F):
  state[6] = "U";
  state[18] = "R";
  state[38] = "F";

  const plan = solveFastestPlan(state, engine);
  assert.equal(plan.ok, false);
  assert.match(plan.message, /不合法|置換奇偶性不一致/);
});

test("solveLblPlan: rejects single corner twist early and reports twistedCorners", () => {
  const engine = createCubeEngine();
  const state = [...engine.SOLVED_FACELETS];
  state[8] = "F";
  state[9] = "U";
  state[20] = "R";

  const plan = solveLblPlan(state, engine);
  assert.equal(plan.ok, false);
  assert.match(plan.message, /角塊方向總和不合法/);
  assert.ok(Array.isArray(plan.twistedCorners) && plan.twistedCorners.includes("URF"));
});
