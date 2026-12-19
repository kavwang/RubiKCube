import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  CORE_PLASTIC_HEX,
  CUBE_STICKER_HEX,
  configureStudioRenderer,
  createContactShadowPlane,
  createFaceOrientationLabels,
  createMoveGuideOverlay,
  getSoftGlowTexture,
  positionMoveGuide,
  updateMoveGuideFrame
} from "./cube-visuals.js";
import { prefersReducedMotion } from "./motion-helpers.js";
import soundFX from "./sound-fx.js";

const TAP_MAX_DISTANCE_MOUSE_PX = 8;
const TAP_MAX_DISTANCE_TOUCH_PX = 14;
const SWIPE_TRIGGER_DISTANCE_PX = 20;

const MOVE_BY_AXIS_LAYER = {
  "y,1": { face: "U", cwSign: -1 },
  "y,-1": { face: "D", cwSign: 1 },
  "x,1": { face: "R", cwSign: -1 },
  "x,-1": { face: "L", cwSign: 1 },
  "z,1": { face: "F", cwSign: -1 },
  "z,-1": { face: "B", cwSign: 1 }
};

export function snapCardinalNormal(vec) {
  const ax = Math.abs(vec.x);
  const ay = Math.abs(vec.y);
  const az = Math.abs(vec.z);
  if (ax >= ay && ax >= az) return new THREE.Vector3(Math.sign(vec.x) || 1, 0, 0);
  if (ay >= ax && ay >= az) return new THREE.Vector3(0, Math.sign(vec.y) || 1, 0);
  return new THREE.Vector3(0, 0, Math.sign(vec.z) || 1);
}

export function clampAnimationProgress(now, start, durationMs) {
  if (durationMs <= 0) return 1;
  return Math.max(0, Math.min(1, (now - start) / durationMs));
}

/**
 * Eases pivot rotation progress [0, 1].
 * Half-turns (180°) use a clear two-beat 90° + tactile detent + 90° curve
 * so double moves are unmistakable instead of flashing past as a single turn.
 */
export function easePivotProgress(p, isHalfTurn = false) {
  const clamped = Math.max(0, Math.min(1, p));
  if (clamped === 0) return 0;
  if (clamped === 1) return 1;
  if (!isHalfTurn) {
    const t = clamped - 1;
    return 1 + 2.55 * Math.pow(t, 3) + 1.55 * Math.pow(t, 2);
  }
  if (clamped < 0.44) {
    const u = clamped / 0.44;
    return 0.5 * (1 - Math.pow(1 - u, 3));
  }
  if (clamped < 0.54) {
    const u = (clamped - 0.44) / 0.10;
    return 0.5 + 0.014 * Math.sin(u * Math.PI);
  }
  const u = (clamped - 0.54) / 0.46;
  const t = u - 1;
  return 0.5 + 0.5 * (1 + 2.15 * Math.pow(t, 3) + 1.15 * Math.pow(t, 2));
}

export function snapQuaternionToRightAngles(quaternion) {
  const xAxis = snapCardinalNormal(new THREE.Vector3(1, 0, 0).applyQuaternion(quaternion));
  let yAxis = snapCardinalNormal(new THREE.Vector3(0, 1, 0).applyQuaternion(quaternion));
  if (Math.abs(xAxis.dot(yAxis)) > 0.5) {
    // Fallback orthogonal axis if input quaternion was severely skewed
    yAxis = Math.abs(xAxis.y) < 0.5 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  }
  const zAxis = snapCardinalNormal(new THREE.Vector3().crossVectors(xAxis, yAxis));
  const basis = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
  quaternion.setFromRotationMatrix(basis).normalize();
  return quaternion;
}

export function normalToWorldFace(vec) {
  const n = snapCardinalNormal(vec);
  if (n.y > 0.5) return "U";
  if (n.y < -0.5) return "D";
  if (n.x > 0.5) return "R";
  if (n.x < -0.5) return "L";
  if (n.z > 0.5) return "F";
  return "B";
}

export class BaseCubeView {
  constructor({
    viewerEl,
    onStickerClick,
    onSwipeMove,
    fpsCounterEl,
    cameraPos = [3.8, 3.2, 4.3],
    minDistance = 2.8,
    maxDistance = 9,
    shadowY = -2.0,
    shadowSize = 4.6,
    guideRadius = 2.05,
    labelDistance = 2.45,
    layerSpacing = 1.0
  }) {
    this.viewerEl = viewerEl;
    this.onStickerClick = onStickerClick;
    this.onSwipeMove = onSwipeMove;
    this.fpsCounterEl = fpsCounterEl;
    this._defaultCameraPos = new THREE.Vector3(...cameraPos);
    this._layerSpacing = layerSpacing;
    this._guideRadius = guideRadius;
    this._skin = "classic";
    this._interactionMode = "paint"; // 'paint' | 'turn'
    this._isBackView = false;

    this._fpsFrameTimes = [];
    this._fpsLastUpdate = 0;

    this.scene = new THREE.Scene();

    const width = viewerEl.clientWidth || 1;
    const height = viewerEl.clientHeight || 1;
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    this.camera.position.copy(this._defaultCameraPos);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.cursor = "grab";
    this.viewerEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.14;
    this.controls.rotateSpeed = 0.85;
    this.controls.enablePan = false;
    this.controls.minDistance = minDistance;
    this.controls.maxDistance = maxDistance;
    this._dampingRafId = null;
    this._cameraAnimRafId = null;
    this._isInteracting = false;
    this.controls.addEventListener("start", () => {
      this._isInteracting = true;
      this._cancelCameraAnim();
      this._startDampingLoop();
    });
    this.controls.addEventListener("end", () => {
      this._isInteracting = false;
      this._startDampingLoop();
    });
    this.controls.addEventListener("change", () => this.render());

    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    this.stickerMeshes = [];
    this._editHoverEnabled = true;
    this._hoveredSticker = null;
    this._popAnimMap = new Map();
    this._celebrationCleanup = null;
    this._waveCleanup = null;
    this._cascadeCleanup = null;
    this._guideRafId = null;
    this._guideStartTime = 0;

    this._highlightedCorners = null;
    this._highlightAnimId = null;
    this._highlightStartTime = 0;
    this._pointerDownPos = null;
    this._swipeState = null;

    this.setupLights(shadowY, shadowSize);
    this.moveGuide = createMoveGuideOverlay(guideRadius);
    this.scene.add(this.moveGuide);
    this.faceLabelsGroup = createFaceOrientationLabels(labelDistance);
    this.scene.add(this.faceLabelsGroup);
    this.bindBaseEvents();
  }

  setFaceLabelsVisible(visible) {
    if (!this.faceLabelsGroup) return;
    this.faceLabelsGroup.visible = Boolean(visible);
    this.render();
  }

  setupLights(shadowY, shadowSize) {
    configureStudioRenderer(this.renderer, this.scene, this.camera);
    this.shadowPlane = createContactShadowPlane(shadowY, shadowSize);
    this.scene.add(this.shadowPlane);
  }

  setInteractionMode(mode) {
    this._interactionMode = mode === "turn" ? "turn" : "paint";
    if (this._interactionMode === "turn") {
      this._clearHoveredSticker();
    } else if (this._swipeState) {
      this._swipeState = null;
      this.controls.enabled = true;
    }
  }

  setEditHoverEnabled(enabled) {
    this._editHoverEnabled = enabled;
    if (!enabled) {
      this._clearHoveredSticker();
      if (this._swipeState) {
        this._swipeState = null;
        this.controls.enabled = true;
      }
    }
  }

  stopTransientEffects() {
    this.flushScrambleCascade();
    this._stopCelebration();
    this._stopWaveRipple();
  }

  /** Subclasses implement to map a sticker mesh to its current slot key */
  getSlotKeyForSticker(sticker) {
    return sticker?.userData?.key ?? null;
  }

  _pickStickerAtClientPos(clientX, clientY) {
    const dom = this.renderer.domElement;
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hits = this.raycaster.intersectObjects(this.stickerMeshes, false);
    return hits.length ? hits[0].object : null;
  }

  _resolveSwipeMove(sticker, dx, dy) {
    const cubie = sticker?.parent;
    if (!cubie) return null;

    const localN = new THREE.Vector3(0, 0, 1);
    const wq = new THREE.Quaternion();
    sticker.getWorldQuaternion(wq);
    const worldN = snapCardinalNormal(localN.applyQuaternion(wq));

    let t1;
    let t2;
    if (Math.abs(worldN.x) > 0.5) {
      t1 = new THREE.Vector3(0, 1, 0);
      t2 = new THREE.Vector3(0, 0, 1);
    } else if (Math.abs(worldN.y) > 0.5) {
      t1 = new THREE.Vector3(1, 0, 0);
      t2 = new THREE.Vector3(0, 0, 1);
    } else {
      t1 = new THREE.Vector3(1, 0, 0);
      t2 = new THREE.Vector3(0, 1, 0);
    }

    const p0 = new THREE.Vector3(0, 0, 0).project(this.camera);
    const p1 = t1.clone().project(this.camera);
    const p2 = t2.clone().project(this.camera);

    const s1 = new THREE.Vector2(p1.x - p0.x, -(p1.y - p0.y));
    const s2 = new THREE.Vector2(p2.x - p0.x, -(p2.y - p0.y));
    if (s1.lengthSq() < 1e-6 || s2.lengthSq() < 1e-6) return null;
    s1.normalize();
    s2.normalize();

    const drag = new THREE.Vector2(dx, dy).normalize();
    const dot1 = drag.dot(s1);
    const dot2 = drag.dot(s2);

    const swipeDir = Math.abs(dot1) >= Math.abs(dot2)
      ? t1.clone().multiplyScalar(Math.sign(dot1) || 1)
      : t2.clone().multiplyScalar(Math.sign(dot2) || 1);

    const rotVec = snapCardinalNormal(new THREE.Vector3().crossVectors(worldN, swipeDir));
    let axis = "z";
    let angleSign = rotVec.z;
    if (Math.abs(rotVec.x) > 0.5) {
      axis = "x";
      angleSign = rotVec.x;
    } else if (Math.abs(rotVec.y) > 0.5) {
      axis = "y";
      angleSign = rotVec.y;
    }

    const coord = Math.round(cubie.position[axis] / this._layerSpacing);
    if (coord === 0) return null;

    const spec = MOVE_BY_AXIS_LAYER[`${axis},${coord}`];
    if (!spec) return null;

    return angleSign === spec.cwSign ? spec.face : `${spec.face}'`;
  }

  bindBaseEvents() {
    const dom = this.renderer.domElement;
    let activePointers = 0;

    dom.addEventListener("pointerdown", (event) => {
      activePointers += 1;
      if (!event.isPrimary || activePointers > 1) {
        this._pointerDownPos = null;
        if (this._swipeState) {
          try {
            if (this._swipeState.pointerId !== undefined) {
              dom.releasePointerCapture?.(this._swipeState.pointerId);
            }
          } catch {
            // Ignore synthetic or inactive pointer capture errors
          }
          this._swipeState = null;
          this.controls.enabled = true;
        }
        return;
      }

      if (this._editHoverEnabled && this._interactionMode === "turn") {
        const hitSticker = this._pickStickerAtClientPos(event.clientX, event.clientY);
        if (hitSticker) {
          this.controls.enabled = false;
          try {
            dom.setPointerCapture?.(event.pointerId);
          } catch {
            // Ignore synthetic pointer capture errors
          }
          this._swipeState = {
            sticker: hitSticker,
            startX: event.clientX,
            startY: event.clientY,
            pointerId: event.pointerId,
            triggered: false
          };
          return;
        }
      }

      this._pointerDownPos = { x: event.clientX, y: event.clientY, pointerType: event.pointerType };
    }, { capture: true });

    dom.addEventListener("pointermove", (event) => {
      if (this._swipeState && !this._swipeState.triggered && event.isPrimary) {
        const dx = event.clientX - this._swipeState.startX;
        const dy = event.clientY - this._swipeState.startY;
        if (Math.hypot(dx, dy) >= SWIPE_TRIGGER_DISTANCE_PX) {
          this._swipeState.triggered = true;
          const moveToken = this._resolveSwipeMove(this._swipeState.sticker, dx, dy);
          if (moveToken) {
            this.onSwipeMove?.(moveToken);
          }
        }
        return;
      }

      if (!this._editHoverEnabled || this._interactionMode !== "paint" || event.pointerType === "touch" || this._isInteracting) {
        return;
      }
      const nextHover = this._pickStickerAtClientPos(event.clientX, event.clientY);
      if (nextHover !== this._hoveredSticker) {
        this._clearHoveredSticker();
        if (nextHover) {
          this._hoveredSticker = nextHover;
          nextHover.scale.set(1.05, 1.05, 1.35);
          dom.style.cursor = "pointer";
          this.render();
        }
      }
    });

    dom.addEventListener("pointerup", (event) => {
      activePointers = Math.max(0, activePointers - 1);
      if (this._swipeState) {
        try {
          if (this._swipeState.pointerId !== undefined) {
            dom.releasePointerCapture?.(this._swipeState.pointerId);
          }
        } catch {
          // Ignore synthetic or inactive pointer capture errors
        }
        this._swipeState = null;
        this.controls.enabled = true;
        return;
      }
      if (!this._pointerDownPos || !event.isPrimary) return;
      const dx = event.clientX - this._pointerDownPos.x;
      const dy = event.clientY - this._pointerDownPos.y;
      const maxTapDist = this._pointerDownPos.pointerType === "touch"
        ? TAP_MAX_DISTANCE_TOUCH_PX
        : TAP_MAX_DISTANCE_MOUSE_PX;
      this._pointerDownPos = null;

      if (this._interactionMode !== "paint" || Math.hypot(dx, dy) > maxTapDist) return;

      if (this._editHoverEnabled && (this._cascadeCleanup || this._celebrationCleanup || this._waveCleanup)) {
        this.stopTransientEffects();
      }

      const sticker = this._pickStickerAtClientPos(event.clientX, event.clientY);
      if (!sticker) return;
      const key = this.getSlotKeyForSticker(sticker);
      if (key) this.onStickerClick?.(key);
    });

    dom.addEventListener("pointercancel", () => {
      activePointers = 0;
      this._pointerDownPos = null;
      if (this._swipeState) {
        try {
          if (this._swipeState.pointerId !== undefined) {
            dom.releasePointerCapture?.(this._swipeState.pointerId);
          }
        } catch {
          // Ignore synthetic or inactive pointer capture errors
        }
        this._swipeState = null;
      }
      this.controls.enabled = true;
      this._clearHoveredSticker();
    });

    dom.addEventListener("pointerleave", () => {
      this._clearHoveredSticker();
    });

    const resizeObserver = new ResizeObserver(() => {
      if (this.viewerEl.clientWidth && this.viewerEl.clientHeight) {
        this.camera.aspect = this.viewerEl.clientWidth / this.viewerEl.clientHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(this.viewerEl.clientWidth, this.viewerEl.clientHeight);
        this.render();
      }
    });
    resizeObserver.observe(this.viewerEl);
  }

  _startDampingLoop() {
    if (this._dampingRafId !== null) return;
    let idleFrames = 0;
    const prevPos = this.camera.position.clone();

    const step = () => {
      this._dampingRafId = null;
      this.controls.update();
      const moved = prevPos.distanceToSquared(this.camera.position) > 1e-8;
      prevPos.copy(this.camera.position);

      if (moved || this._isInteracting) {
        idleFrames = 0;
      } else {
        idleFrames += 1;
      }

      if (this._isInteracting || idleFrames < 12) {
        this._dampingRafId = requestAnimationFrame(step);
      }
    };
    this._dampingRafId = requestAnimationFrame(step);
  }

  _cancelCameraAnim() {
    if (this._cameraAnimRafId !== null) {
      cancelAnimationFrame(this._cameraAnimRafId);
      this._cameraAnimRafId = null;
    }
  }

  animateCameraTo(targetPos, durationMs = 360) {
    this._cancelCameraAnim();
    if (this._dampingRafId !== null) {
      cancelAnimationFrame(this._dampingRafId);
      this._dampingRafId = null;
    }
    if (prefersReducedMotion() || durationMs <= 0) {
      this.camera.position.copy(targetPos);
      this.controls.target.set(0, 0, 0);
      this.camera.lookAt(0, 0, 0);
      this.controls.update();
      this.render();
      return;
    }
    const startSph = new THREE.Spherical().setFromVector3(this.camera.position);
    const endSph = new THREE.Spherical().setFromVector3(targetPos);
    // Take shortest azimuth path
    let dTheta = endSph.theta - startSph.theta;
    while (dTheta > Math.PI) dTheta -= Math.PI * 2;
    while (dTheta < -Math.PI) dTheta += Math.PI * 2;

    let startTime = null;
    const tick = (now) => {
      if (startTime === null) startTime = now;
      const p = clampAnimationProgress(now, startTime, durationMs);
      const ease = 1 - Math.pow(1 - p, 3);
      const cur = new THREE.Spherical(
        startSph.radius + (endSph.radius - startSph.radius) * ease,
        startSph.phi + (endSph.phi - startSph.phi) * ease,
        startSph.theta + dTheta * ease
      );
      this.camera.position.setFromSpherical(cur);
      this.controls.target.set(0, 0, 0);
      this.camera.lookAt(0, 0, 0);
      this.render();
      if (p < 1) {
        this._cameraAnimRafId = requestAnimationFrame(tick);
      } else {
        this._cameraAnimRafId = null;
        this.controls.update();
      }
    };
    this._cameraAnimRafId = requestAnimationFrame(tick);
  }

  resetCameraView() {
    this._isBackView = false;
    this.animateCameraTo(this._defaultCameraPos.clone());
  }

  toggleBackView() {
    this._isBackView = !this._isBackView;
    const dest = this._defaultCameraPos.clone();
    if (this._isBackView) {
      dest.x = -dest.x;
      dest.y = -dest.y * 0.78;
      dest.z = -dest.z;
    }
    this.animateCameraTo(dest);
    return this._isBackView;
  }

  showMoveGuide(spec) {
    if (!this.moveGuide || !spec) return;
    positionMoveGuide(this.moveGuide, spec);
    this.render();
    this._startGuideLoop();
  }

  hideMoveGuide() {
    this._stopGuideLoop();
    if (!this.moveGuide) return;
    this.moveGuide.visible = false;
    this.render();
  }

  _startGuideLoop() {
    this._stopGuideLoop();
    if (prefersReducedMotion() || !this.moveGuide?.visible) return;
    this._guideStartTime = performance.now();
    const tick = (now) => {
      if (!this.moveGuide?.visible || prefersReducedMotion()) {
        this._guideRafId = null;
        return;
      }
      updateMoveGuideFrame(this.moveGuide, (now - this._guideStartTime) / 1000);
      this.render();
      this._guideRafId = requestAnimationFrame(tick);
    };
    this._guideRafId = requestAnimationFrame(tick);
  }

  _stopGuideLoop() {
    if (this._guideRafId !== null) {
      cancelAnimationFrame(this._guideRafId);
      this._guideRafId = null;
    }
  }

  orientSticker(mesh, face, offset = 0.495) {
    if (face === "F") mesh.position.set(0, 0, offset);
    else if (face === "B") {
      mesh.position.set(0, 0, -offset);
      mesh.rotation.y = Math.PI;
    } else if (face === "U") {
      mesh.position.set(0, offset, 0);
      mesh.rotation.x = -Math.PI / 2;
    } else if (face === "D") {
      mesh.position.set(0, -offset, 0);
      mesh.rotation.x = Math.PI / 2;
    } else if (face === "R") {
      mesh.position.set(offset, 0, 0);
      mesh.rotation.y = Math.PI / 2;
    } else if (face === "L") {
      mesh.position.set(-offset, 0, 0);
      mesh.rotation.y = -Math.PI / 2;
    }
  }

  _clearHoveredSticker() {
    if (this._hoveredSticker) {
      if (!this._popAnimMap.has(this._hoveredSticker)) {
        this._hoveredSticker.scale.set(1, 1, 1);
      }
      this._hoveredSticker = null;
      this.renderer.domElement.style.cursor = "grab";
      this.render();
    }
  }

  popSticker(sticker, colorHex = null) {
    if (!sticker || prefersReducedMotion()) return;
    const prevEntry = this._popAnimMap.get(sticker);
    if (prevEntry) {
      cancelAnimationFrame(prevEntry.rafId);
      prevEntry.cleanup?.();
    }

    // Spawn transient 3D color shockwave ring at sticker's world position
    const ringGeo = new THREE.RingGeometry(0.18, 0.27, 28);
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex || 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    const wPos = new THREE.Vector3();
    const wQuat = new THREE.Quaternion();
    sticker.getWorldPosition(wPos);
    sticker.getWorldQuaternion(wQuat);
    const normalOffset = new THREE.Vector3(0, 0, 0.04).applyQuaternion(wQuat);
    ring.position.copy(wPos).add(normalOffset);
    ring.quaternion.copy(wQuat);
    this.scene.add(ring);

    const cleanup = () => {
      this.scene.remove(ring);
      ringGeo.dispose();
      ringMat.dispose();
    };

    let start = null;
    const duration = 320;

    const tick = (now) => {
      if (start === null) start = now;
      const p = clampAnimationProgress(now, start, duration);
      const decay = 1 - p;
      const spring = Math.sin(p * Math.PI * 2.2) * decay;
      const xy = 1 + 0.26 * spring;
      const z = 1 + 1.45 * Math.sin(p * Math.PI);
      sticker.scale.set(xy, xy, z);

      const rScale = 1 + 2.0 * (1 - Math.pow(1 - p, 2));
      ring.scale.set(rScale, rScale, 1);
      ringMat.opacity = Math.max(0, 0.85 * Math.pow(1 - p, 1.4));
      this.render();

      if (p < 1) {
        const rafId = requestAnimationFrame(tick);
        this._popAnimMap.set(sticker, { rafId, cleanup });
      } else {
        this._popAnimMap.delete(sticker);
        cleanup();
        if (this._hoveredSticker === sticker && this._editHoverEnabled && this._interactionMode === "paint") {
          sticker.scale.set(1.05, 1.05, 1.35);
        } else {
          sticker.scale.set(1, 1, 1);
        }
        this.render();
      }
    };
    const rafId = requestAnimationFrame(tick);
    this._popAnimMap.set(sticker, { rafId, cleanup });
  }

  _stopWaveRipple() {
    if (this._waveCleanup) {
      this._waveCleanup();
      this._waveCleanup = null;
    }
  }

  playWaveRipple(cubieGroups, rootGroup) {
    this._stopWaveRipple();
    if (!cubieGroups?.length || prefersReducedMotion()) return;

    const ordered = cubieGroups
      .map((group) => ({
        group,
        basePos: group.position.clone(),
        diag: group.position.x + group.position.y + group.position.z
      }))
      .sort((a, b) => a.diag - b.diag);

    const minDiag = ordered[0].diag;
    const spanDiag = Math.max(0.01, ordered[ordered.length - 1].diag - minDiag);
    let rafId = null;
    let finished = false;

    const cleanup = () => {
      if (finished) return;
      finished = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      for (const item of ordered) {
        item.group.position.copy(item.basePos);
        item.group.scale.set(1, 1, 1);
      }
      if (rootGroup) rootGroup.rotation.set(0, 0, 0);
      this.render();
    };
    this._waveCleanup = cleanup;

    let start = null;
    const duration = 440;

    const tick = (now) => {
      if (start === null) start = now;
      const p = clampAnimationProgress(now, start, duration);
      for (const item of ordered) {
        const delay = ((item.diag - minDiag) / spanDiag) * 0.45;
        const localP = Math.max(0, Math.min(1, (p - delay) / 0.55));
        const wave = Math.sin(localP * Math.PI);
        item.group.position.copy(item.basePos).multiplyScalar(1 + 0.14 * wave);
        const s = 1 + 0.13 * wave;
        item.group.scale.set(s, s, s);
      }
      if (rootGroup) {
        rootGroup.rotation.y = 0.22 * Math.sin(p * Math.PI * 1.3) * (1 - p);
        rootGroup.rotation.x = 0.12 * Math.sin(p * Math.PI) * (1 - p);
      }
      this.render();

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        this._waveCleanup = null;
        cleanup();
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  flushScrambleCascade() {
    if (this._cascadeCleanup) {
      const fn = this._cascadeCleanup;
      this._cascadeCleanup = null;
      fn();
    }
  }

  playScrambleCascade(moves, { getMoveSpec, rootGroup, layerCubiesFn, snapFn, applyFinalStateSync, onTickSound }) {
    this.flushScrambleCascade();
    this._stopCelebration();
    this._stopWaveRipple();

    if (!moves?.length || prefersReducedMotion()) {
      applyFinalStateSync();
      return;
    }

    const totalMoves = moves.length;
    const stepMs = Math.max(22, Math.min(48, Math.round(540 / totalMoves)));
    const flashRadius = this._guideRadius * 0.92;
    const flashGeo = new THREE.TorusGeometry(flashRadius, 0.032, 8, 44);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.scene.add(flashMesh);

    let rafId = null;
    let activePivot = null;
    let activeLayer = null;
    let currentIdx = 0;
    let stepStart = null;
    let cleaned = false;

    const cleanupVisuals = () => {
      if (cleaned) return;
      cleaned = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (activePivot && activeLayer) {
        activeLayer.forEach((m) => rootGroup.attach(m));
        rootGroup.remove(activePivot);
        activePivot = null;
        activeLayer = null;
      }
      rootGroup.rotation.set(0, 0, 0);
      this.scene.remove(flashMesh);
      flashGeo.dispose();
      flashMat.dispose();
      applyFinalStateSync();
    };
    this._cascadeCleanup = cleanupVisuals;

    // Reset cube to solved start visually before running rapid-fire cascade
    const beginStep = (idx, now) => {
      const spec = getMoveSpec(moves[idx]);
      const layer = layerCubiesFn(spec.axis, spec.layer);
      const pivot = new THREE.Group();
      rootGroup.add(pivot);
      layer.forEach((m) => pivot.attach(m));
      activePivot = pivot;
      activeLayer = layer;
      stepStart = now;

      // Orient flash ring to turning slice
      flashMesh.position.set(0, 0, 0);
      flashMesh.rotation.set(0, 0, 0);
      const coord = spec.layer * this._layerSpacing;
      if (spec.axis === "z") flashMesh.position.z = coord;
      else if (spec.axis === "x") {
        flashMesh.rotation.y = Math.PI / 2;
        flashMesh.position.x = coord;
      } else {
        flashMesh.rotation.x = -Math.PI / 2;
        flashMesh.position.y = coord;
      }
      onTickSound?.(moves[idx]);
      return spec;
    };

    // Start visually from solved state via callback if needed — caller guarantees solved visual start before calling or cascade runs forward from current
    let currentSpec = beginStep(0, stepStart);

    const tick = (now) => {
      if (cleaned) return;
      if (stepStart === null) stepStart = now;
      const p = clampAnimationProgress(now, stepStart, stepMs);
      const eased = 1 - Math.pow(1 - p, 2);
      activePivot.rotation[currentSpec.axis] = currentSpec.angle * eased;

      // Dynamic kinetic scramble shake + flash
      const globalProgress = (currentIdx + p) / totalMoves;
      const shake = Math.sin(globalProgress * Math.PI) * 0.14;
      rootGroup.rotation.x = Math.sin(now * 0.025) * shake;
      rootGroup.rotation.y = Math.cos(now * 0.021) * shake * 1.2;
      flashMat.opacity = 0.68 * Math.sin(p * Math.PI);
      const fScale = 0.96 + 0.08 * p;
      flashMesh.scale.set(fScale, fScale, 1);

      this.render();

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Snap completed step cleanly
      activePivot.rotation[currentSpec.axis] = currentSpec.angle;
      activeLayer.forEach((m) => rootGroup.attach(m));
      rootGroup.remove(activePivot);
      snapFn(activeLayer);
      activePivot = null;
      activeLayer = null;

      currentIdx += 1;
      if (currentIdx < totalMoves) {
        currentSpec = beginStep(currentIdx, now);
        rafId = requestAnimationFrame(tick);
      } else {
        this._cascadeCleanup = null;
        cleanupVisuals();
      }
    };

    rafId = requestAnimationFrame(tick);
  }

  _stopCelebration() {
    if (this._celebrationCleanup) {
      const fn = this._celebrationCleanup;
      this._celebrationCleanup = null;
      fn();
    }
  }

  playSolvedCelebration(targetGroup, stickerMeshes = []) {
    if (!targetGroup || prefersReducedMotion()) return;
    this._stopCelebration();

    // 1. Three gyroscopic neon shockwave rings
    const ringSpecs = [
      { color: 0x34c759, rot: [-Math.PI / 2, 0, 0], delay: 0 },
      { color: 0x38bdf8, rot: [-Math.PI / 3, 0.55, 0], delay: 0.09 },
      { color: 0xffd600, rot: [Math.PI / 3, -0.55, 0], delay: 0.18 }
    ];
    const rings = ringSpecs.map((spec) => {
      const geo = new THREE.RingGeometry(1.25, 1.56, 56);
      const mat = new THREE.MeshBasicMaterial({
        color: spec.color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(...spec.rot);
      this.scene.add(mesh);
      return { mesh, geo, mat, delay: spec.delay };
    });

    // 2. 140 Tumbling 3D Confetti Ribbons (single InstancedMesh draw call)
    const ribbonCount = 140;
    const ribbonGeo = new THREE.PlaneGeometry(0.16, 0.085);
    const ribbonMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthWrite: false
    });
    const ribbonMesh = new THREE.InstancedMesh(ribbonGeo, ribbonMat, ribbonCount);
    const palette = [...Object.values(CUBE_STICKER_HEX), "#ffd700", "#38bdf8"].map((h) => new THREE.Color(h));
    const ribbonData = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < ribbonCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 3.2 + Math.random() * 4.2;
      ribbonData.push({
        x: (Math.random() - 0.5) * 0.4,
        y: (Math.random() - 0.5) * 0.4,
        z: (Math.random() - 0.5) * 0.4,
        vx: Math.sin(phi) * Math.cos(theta) * speed,
        vy: Math.abs(Math.cos(phi)) * speed + 2.2,
        vz: Math.sin(phi) * Math.sin(theta) * speed,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        rz: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 14,
        vry: (Math.random() - 0.5) * 14,
        vrz: (Math.random() - 0.5) * 14
      });
      ribbonMesh.setColorAt(i, palette[i % palette.length]);
    }
    if (ribbonMesh.instanceColor) ribbonMesh.instanceColor.needsUpdate = true;
    this.scene.add(ribbonMesh);

    // 3. 90 Additive Supernova Starburst Sparks
    const sparkCount = 90;
    const sparkPos = new Float32Array(sparkCount * 3);
    const sparkCol = new Float32Array(sparkCount * 3);
    const sparkVel = [];
    for (let i = 0; i < sparkCount; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 4.2 + Math.random() * 4.8;
      sparkVel.push({
        x: Math.sin(phi) * Math.cos(theta) * speed,
        y: Math.sin(phi) * Math.sin(theta) * speed + 0.8,
        z: Math.cos(phi) * speed
      });
      const c = i % 3 === 0 ? new THREE.Color(0xffffff) : palette[i % palette.length];
      sparkCol[i * 3] = c.r;
      sparkCol[i * 3 + 1] = c.g;
      sparkCol[i * 3 + 2] = c.b;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(sparkPos, 3));
    sparkGeo.setAttribute("color", new THREE.BufferAttribute(sparkCol, 3));
    const sparkMat = new THREE.PointsMaterial({
      size: 0.36,
      map: getSoftGlowTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const sparks = new THREE.Points(sparkGeo, sparkMat);
    this.scene.add(sparks);

    // Collect unique sticker materials for transient gleam
    const uniqueStickerMats = new Set();
    for (const s of stickerMeshes) {
      if (s?.material && s.material.emissive) {
        uniqueStickerMats.add(s.material);
      }
    }

    let rafId = null;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      targetGroup.scale.set(1, 1, 1);
      targetGroup.position.set(0, 0, 0);
      targetGroup.rotation.set(0, 0, 0);
      for (const mat of uniqueStickerMats) {
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
      for (const r of rings) {
        this.scene.remove(r.mesh);
        r.geo.dispose();
        r.mat.dispose();
      }
      this.scene.remove(ribbonMesh);
      ribbonGeo.dispose();
      ribbonMat.dispose();
      this.scene.remove(sparks);
      sparkGeo.dispose();
      sparkMat.dispose();
      this.render();
    };
    this._celebrationCleanup = cleanup;

    let start = null;
    const duration = 1850;
    let last = null;

    const tick = (now) => {
      if (cleaned) return;
      if (start === null) {
        start = now;
        last = now;
      }
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      const p = clampAnimationProgress(now, start, duration);

      // Hero levitation + 360° victory spin + elastic scale punch
      const spinEase = 1 - Math.pow(1 - p, 4);
      targetGroup.rotation.y = Math.PI * 2 * spinEase;
      targetGroup.rotation.x = 0.22 * Math.sin(p * Math.PI * 2) * (1 - p);
      targetGroup.rotation.z = -0.16 * Math.sin(p * Math.PI) * (1 - p);

      const levitateP = Math.min(1, p / 0.72);
      targetGroup.position.y = 0.42 * Math.sin(levitateP * Math.PI);

      const popP = Math.min(1, p / 0.65);
      const s = 1 + 0.22 * Math.sin(popP * Math.PI) * (1 - p * 0.4);
      targetGroup.scale.set(s, s, s);

      // Sticker trophy gleam flash during first 45%
      const gleam = p < 0.45 ? Math.sin((p / 0.45) * Math.PI) * 0.45 : 0;
      for (const mat of uniqueStickerMats) {
        mat.emissive.setHex(0xffffff);
        mat.emissiveIntensity = gleam;
      }

      // 3 staggered gyroscopic shockwaves
      for (const r of rings) {
        const rp = Math.max(0, Math.min(1, (p - r.delay) / (1 - r.delay)));
        const rScale = 1 + rp * 2.8;
        r.mesh.scale.set(rScale, rScale, 1);
        r.mat.opacity = rp <= 0 ? 0 : Math.max(0, 0.85 * Math.pow(1 - rp, 1.5));
      }

      // Update 140 tumbling 3D confetti ribbons
      for (let i = 0; i < ribbonCount; i += 1) {
        const d = ribbonData[i];
        d.vy -= 5.4 * dt;
        d.vx *= 1 - 1.1 * dt;
        d.vz *= 1 - 1.1 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.rx += d.vrx * dt;
        d.ry += d.vry * dt;
        d.rz += d.vrz * dt;
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(d.rx, d.ry, d.rz);
        const fadeScale = p > 0.7 ? Math.max(0.01, (1 - p) / 0.3) : 1;
        dummy.scale.set(fadeScale, fadeScale, fadeScale);
        dummy.updateMatrix();
        ribbonMesh.setMatrixAt(i, dummy.matrix);
      }
      ribbonMesh.instanceMatrix.needsUpdate = true;
      ribbonMat.opacity = p < 0.65 ? 0.95 : Math.max(0, (1 - p) / 0.35);

      // Update 90 starburst sparks
      const posAttr = sparkGeo.getAttribute("position");
      for (let i = 0; i < sparkCount; i += 1) {
        const v = sparkVel[i];
        const drag = Math.max(0, 1 - 1.2 * dt);
        v.x *= drag;
        v.z *= drag;
        v.y -= 2.4 * dt;
        posAttr.array[i * 3] += v.x * dt;
        posAttr.array[i * 3 + 1] += v.y * dt;
        posAttr.array[i * 3 + 2] += v.z * dt;
      }
      posAttr.needsUpdate = true;
      sparkMat.opacity = p < 0.5 ? 1 : Math.max(0, (1 - p) / 0.5);

      this.render();

      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        this._celebrationCleanup = null;
        cleanup();
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  /** Subclasses override to return [{ cornerName, bodyMat }] */
  getHighlightableCorners() {
    return [];
  }

  highlightCorners(cornerNames) {
    this._stopHighlightAnimation();
    this._highlightedCorners = new Set(cornerNames);
    this._highlightStartTime = performance.now();
    this._startHighlightAnimation();
  }

  clearHighlights() {
    this._stopHighlightAnimation();
    this._highlightedCorners = null;
    const baseHex = CORE_PLASTIC_HEX[this._skin] ?? CORE_PLASTIC_HEX.classic;
    for (const { bodyMat } of this.getHighlightableCorners()) {
      if (!bodyMat) continue;
      bodyMat.color.set(baseHex);
      bodyMat.emissive.set(0x000000);
      bodyMat.emissiveIntensity = 0;
    }
    this.render();
  }

  _startHighlightAnimation() {
    const animate = () => {
      if (!this._highlightedCorners) return;
      const elapsed = (performance.now() - this._highlightStartTime) / 1000;
      const pulse = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(elapsed * Math.PI * 3));
      for (const { cornerName, bodyMat } of this.getHighlightableCorners()) {
        if (!bodyMat) continue;
        if (this._highlightedCorners.has(cornerName)) {
          bodyMat.color.set(0xff6600);
          bodyMat.emissive.set(0xff3300);
          bodyMat.emissiveIntensity = pulse;
        }
      }
      this.render();
      this._highlightAnimId = requestAnimationFrame(animate);
    };
    this._highlightAnimId = requestAnimationFrame(animate);
  }

  _stopHighlightAnimation() {
    if (this._highlightAnimId !== null) {
      cancelAnimationFrame(this._highlightAnimId);
      this._highlightAnimId = null;
    }
  }

  applyPivotImmediate(parentGroup, layerMeshes, axis, targetAngle, snapFn) {
    this._stopCelebration();
    this._stopWaveRipple();
    this.flushScrambleCascade();
    const pivot = new THREE.Group();
    parentGroup.add(pivot);
    layerMeshes.forEach((m) => pivot.attach(m));
    pivot.rotation[axis] = targetAngle;
    layerMeshes.forEach((m) => parentGroup.attach(m));
    parentGroup.remove(pivot);
    snapFn(layerMeshes);
    this.render();
  }

  async animatePivot(parentGroup, layerMeshes, axis, targetAngle, durationMs, snapFn, options = {}) {
    this._stopCelebration();
    this._stopWaveRipple();
    this.flushScrambleCascade();

    const isHalfTurn = Math.abs(targetAngle) > Math.PI * 0.75;

    if (prefersReducedMotion() || durationMs <= 0) {
      this.applyPivotImmediate(parentGroup, layerMeshes, axis, targetAngle, snapFn);
      if (isHalfTurn && typeof options.onMidBeat === "function") {
        setTimeout(() => options.onMidBeat(), 150);
      }
      return;
    }

    const basePositions = layerMeshes.map((m) => m.position.clone());
    const pivot = new THREE.Group();
    parentGroup.add(pivot);
    layerMeshes.forEach((m) => pivot.attach(m));

    // Transient neon slice flash ring (warm amber for 180° double turns, cyan for 90°)
    const sliceCoord = basePositions.length ? basePositions[0][axis] : 0;
    const flashGeo = new THREE.TorusGeometry(this._guideRadius * 0.9, 0.028, 8, 48);
    const flashMat = new THREE.MeshBasicMaterial({
      color: isHalfTurn ? 0xf59e0b : 0x38bdf8,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const flashRing = new THREE.Mesh(flashGeo, flashMat);
    if (axis === "z") flashRing.position.z = sliceCoord;
    else if (axis === "x") {
      flashRing.rotation.y = Math.PI / 2;
      flashRing.position.x = sliceCoord;
    } else {
      flashRing.rotation.x = -Math.PI / 2;
      flashRing.position.y = sliceCoord;
    }
    this.scene.add(flashRing);

    const perpAxes = axis === "x" ? ["y", "z"] : axis === "y" ? ["x", "z"] : ["x", "y"];
    const torqueSign = -Math.sign(targetAngle || 1);

    await new Promise((resolve) => {
      let start = null;
      let midBeatFired = false;
      const tick = (now) => {
        if (start === null) start = now;
        const p = clampAnimationProgress(now, start, durationMs);
        if (isHalfTurn && !midBeatFired && p >= 0.54) {
          midBeatFired = true;
          options.onMidBeat?.();
        }
        // Energetic magnetic overshoot curve (two-beat detent for 180° double turns)
        const eased = easePivotProgress(p, isHalfTurn);
        pivot.rotation[axis] = targetAngle * eased;

        // Radial breathing lift (cubies separate slightly mid-turn and snap shut magnetically)
        const envelope = Math.sin(p * Math.PI);
        const radialScale = 1 + 0.085 * envelope;
        for (let i = 0; i < layerMeshes.length; i += 1) {
          const m = layerMeshes[i];
          const bp = basePositions[i];
          m.position[perpAxes[0]] = bp[perpAxes[0]] * radialScale;
          m.position[perpAxes[1]] = bp[perpAxes[1]] * radialScale;
          m.position[axis] = bp[axis] + 0.045 * envelope * Math.sign(bp[axis]);
        }

        // Whole-cube kinetic torque recoil
        parentGroup.rotation[axis] = torqueSign * 0.055 * Math.sin(p * Math.PI * 1.35) * (1 - p);
        parentGroup.rotation[perpAxes[0]] = 0.022 * envelope;

        // Neon slice ring flash (double-pulse for 180° turns)
        const flashEnvelope = isHalfTurn ? Math.abs(Math.sin(p * Math.PI * 2)) : envelope;
        flashMat.opacity = (isHalfTurn ? 0.82 : 0.72) * flashEnvelope;
        const fScale = 0.96 + 0.09 * flashEnvelope;
        flashRing.scale.set(fScale, fScale, 1);

        this.render();

        if (p < 1) {
          requestAnimationFrame(tick);
          return;
        }

        // Restore exact local positions & rotations before detaching (zero drift)
        for (let i = 0; i < layerMeshes.length; i += 1) {
          layerMeshes[i].position.copy(basePositions[i]);
        }
        pivot.rotation[axis] = targetAngle;
        parentGroup.rotation.set(0, 0, 0);
        parentGroup.updateMatrixWorld(true);
        layerMeshes.forEach((m) => parentGroup.attach(m));
        parentGroup.remove(pivot);
        snapFn(layerMeshes);

        this.scene.remove(flashRing);
        flashGeo.dispose();
        flashMat.dispose();
        this.render();
        resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  render() {
    this.renderer.render(this.scene, this.camera);
    soundFX.setListenerFromCamera(this.camera);
    this._updateFps();
  }

  _updateFps() {
    if (!this.fpsCounterEl) return;
    const now = performance.now();
    this._fpsFrameTimes.push(now);
    if (this._fpsFrameTimes.length > 30) this._fpsFrameTimes.shift();
    if (now - this._fpsLastUpdate < 250) return;
    this._fpsLastUpdate = now;
    if (this._fpsFrameTimes.length < 2) return;
    const span = now - this._fpsFrameTimes[0];
    const fps = Math.round(((this._fpsFrameTimes.length - 1) / span) * 1000);
    this.fpsCounterEl.textContent = `${fps} FPS`;
  }
}
