import assert from "node:assert/strict";
import test from "node:test";

import {
  compute51Gains,
  projectFaceToListener
} from "../../../src/core/infrastructure/sound-fx.js";

test("projectFaceToListener maps world faces accurately for front and flipped back cameras", () => {
  const frontBasis = { right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1] };
  assert.deepEqual(projectFaceToListener("F", frontBasis), [0, 0, -1]);
  assert.deepEqual(projectFaceToListener("B", frontBasis), [0, 0, 1]);
  assert.deepEqual(projectFaceToListener("L", frontBasis), [-1, 0, 0]);
  assert.deepEqual(projectFaceToListener("R", frontBasis), [1, 0, 0]);
  assert.deepEqual(projectFaceToListener("U", frontBasis), [0, 1, 0]);
  assert.deepEqual(projectFaceToListener("D", frontBasis), [0, -1, 0]);

  // Camera flipped 180° around Y to look from the back side
  const backBasis = { right: [-1, 0, 0], up: [0, 1, 0], forward: [0, 0, 1] };
  assert.deepEqual(projectFaceToListener("B", backBasis), [0, 0, -1]);
  assert.deepEqual(projectFaceToListener("F", backBasis), [0, 0, 1]);
  assert.deepEqual(projectFaceToListener("R", backBasis), [-1, 0, 0]);
  assert.deepEqual(projectFaceToListener("L", backBasis), [1, 0, 0]);
});

test("compute51Gains places front, rear, left, right, and down accurately with RMS=1", () => {
  // Front -> Center dominates
  const front = compute51Gains([0, 0, -1]);
  assert.ok(front[2] > front[0] && front[2] > front[1], `Expected C to peak for front: ${front}`);
  assert.equal(front[4], 0);
  assert.equal(front[5], 0);

  // Rear -> Surround Left & Right dominate, Center silent
  const rear = compute51Gains([0, 0, 1]);
  assert.equal(rear[2], 0);
  assert.ok(rear[4] > rear[0] && rear[5] > rear[1], `Expected SL/SR to peak for rear: ${rear}`);

  // Left -> FL + SL > FR + SR
  const left = compute51Gains([-1, 0, 0]);
  assert.ok(left[0] + left[4] > left[1] + left[5], `Expected left speakers > right: ${left}`);

  // Right -> FR + SR > FL + SL
  const right = compute51Gains([1, 0, 0]);
  assert.ok(right[1] + right[5] > right[0] + right[4], `Expected right speakers > left: ${right}`);

  // Down -> stronger LFE (.1 subwoofer) than Up
  const up = compute51Gains([0, 1, 0]);
  const down = compute51Gains([0, -1, 0]);
  assert.ok(down[3] > up[3], `Expected LFE higher for D (${down[3]}) than U (${up[3]})`);

  // Verify RMS normalization of full-range channels (0,1,2,4,5) across all 6 faces
  for (const dir of [[0, 0, -1], [0, 0, 1], [-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0]]) {
    const g = compute51Gains(dir);
    const rms = Math.hypot(g[0], g[1], g[2], g[4], g[5]);
    assert.ok(Math.abs(rms - 1) < 1e-6, `Expected RMS=1 for ${dir}, got ${rms}`);
  }
});
