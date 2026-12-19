import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";

import {
  clampAnimationProgress,
  easePivotProgress,
  normalToWorldFace,
  snapQuaternionToRightAngles
} from "../../../src/core/infrastructure/base-cube-view.js";

test("clampAnimationProgress never returns negative progress or exceeds 1", () => {
  // RAF timestamp can be earlier than performance.now() on the first frame
  assert.equal(clampAnimationProgress(990, 1000, 270), 0);
  assert.equal(clampAnimationProgress(1000, 1000, 270), 0);
  assert.equal(clampAnimationProgress(1135, 1000, 270), 0.5);
  assert.equal(clampAnimationProgress(1270, 1000, 270), 1);
  assert.equal(clampAnimationProgress(2000, 1000, 270), 1);
  assert.equal(clampAnimationProgress(1000, 1000, 0), 1);
  assert.equal(clampAnimationProgress(1000, 1000, -50), 1);
});

test("snapQuaternionToRightAngles snaps perturbed 90/180-degree quaternions cleanly", () => {
  const exact90Y = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0));
  const drifted = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.03, Math.PI / 2 - 0.04, 0.02));
  snapQuaternionToRightAngles(drifted);

  assert.ok(Math.abs(drifted.dot(exact90Y)) > 0.999999, "Expected drifted 90° Y quaternion to snap exactly");

  const exact180X = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0));
  const drifted180 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI - 0.05, 0.03, -0.02));
  snapQuaternionToRightAngles(drifted180);

  assert.ok(Math.abs(drifted180.dot(exact180X)) > 0.999999, "Expected drifted 180° X quaternion to snap exactly");
});

test("root-local sticker normal mapping is invariant to root celebration/recoil rotation", () => {
  const root = new THREE.Group();
  const cubie = new THREE.Group();
  const sticker = new THREE.Object3D();
  // Sticker initially on +Z (F face)
  cubie.rotation.set(0, Math.PI / 2, 0); // rotated to +X (R face) inside root
  root.add(cubie);
  cubie.add(sticker);

  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 3]) {
    root.rotation.set(0.15, ry, -0.1);
    root.updateMatrixWorld(true);
    const localQuat = cubie.quaternion.clone().multiply(sticker.quaternion);
    const face = normalToWorldFace(new THREE.Vector3(0, 0, 1).applyQuaternion(localQuat));
    assert.equal(face, "R", `Expected root-local face R when root.rotation.y=${ry}`);
  }
});

test("easePivotProgress uses single beat for 90° and two-beat 90°+detent+90° curve for 180°", () => {
  assert.equal(easePivotProgress(0, false), 0);
  assert.equal(easePivotProgress(1, false), 1);

  assert.equal(easePivotProgress(0, true), 0);
  assert.equal(easePivotProgress(0.44, true), 0.5);
  const detentMid = easePivotProgress(0.49, true);
  assert.ok(detentMid >= 0.5 && detentMid <= 0.52, `Expected subtle detent near 0.5, got ${detentMid}`);
  assert.equal(easePivotProgress(1, true), 1);
  assert.equal(easePivotProgress(-0.5, true), 0);
  assert.equal(easePivotProgress(1.5, true), 1);
});
