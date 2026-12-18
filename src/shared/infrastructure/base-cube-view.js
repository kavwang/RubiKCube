import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  CORE_PLASTIC_HEX,
  CUBE_STICKER_HEX,
  configureStudioRenderer,
  createContactShadowPlane,
  createFaceOrientationLabels,
  createMoveGuideOverlay,
  positionMoveGuide
} from "./cube-visuals.js";
import { prefersReducedMotion } from "../utils/motion-helpers.js";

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
    this._celebrationRafId = null;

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
    }
  }

  setEditHoverEnabled(enabled) {
    this._editHoverEnabled = enabled;
    if (!enabled) {
      this._clearHoveredSticker();
    }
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
          this._swipeState = null;
          this.controls.enabled = true;
        }
        return;
      }

      if (this._interactionMode === "turn") {
        const hitSticker = this._pickStickerAtClientPos(event.clientX, event.clientY);
        if (hitSticker) {
          this.controls.enabled = false;
          this._swipeState = {
            sticker: hitSticker,
            startX: event.clientX,
            startY: event.clientY,
            triggered: false
          };
          return;
        }
      }

      this._pointerDownPos = { x: event.clientX, y: event.clientY, pointerType: event.pointerType };
    });

    dom.addEventListener("pointermove", (event) => {
      if (this._swipeState && !this._swipeState.triggered && event.isPrimary) {
        const dx = event.clientX - this._swipeState.startX;
        const dy = event.clientY - this._swipeState.startY;
        if (Math.hypot(dx, dy) >= SWIPE_TRIGGER_DISTANCE_PX) {
          this._swipeState.triggered = true;
          const moveToken = this._resolveSwipeMove(this._swipeState.sticker, dx, dy);
          this._swipeState = null;
          this.controls.enabled = true;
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
        this._swipeState = null;
        this.controls.enabled = true;
      }
      if (!this._pointerDownPos || !event.isPrimary) return;
      const dx = event.clientX - this._pointerDownPos.x;
      const dy = event.clientY - this._pointerDownPos.y;
      const maxTapDist = this._pointerDownPos.pointerType === "touch"
        ? TAP_MAX_DISTANCE_TOUCH_PX
        : TAP_MAX_DISTANCE_MOUSE_PX;
      this._pointerDownPos = null;

      if (this._interactionMode !== "paint" || Math.hypot(dx, dy) > maxTapDist) return;

      const sticker = this._pickStickerAtClientPos(event.clientX, event.clientY);
      if (!sticker) return;
      const key = this.getSlotKeyForSticker(sticker);
      if (key) this.onStickerClick?.(key);
    });

    dom.addEventListener("pointercancel", () => {
      activePointers = 0;
      this._pointerDownPos = null;
      this._swipeState = null;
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

    const startTime = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - startTime) / durationMs);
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
  }

  hideMoveGuide() {
    if (!this.moveGuide) return;
    this.moveGuide.visible = false;
    this.render();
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

  popSticker(sticker) {
    if (!sticker || prefersReducedMotion()) return;
    const prevId = this._popAnimMap.get(sticker);
    if (prevId) cancelAnimationFrame(prevId);
    const start = performance.now();
    const duration = 170;

    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const bump = Math.sin(p * Math.PI);
      const xy = 1 + 0.08 * bump;
      const z = 1 + 0.7 * bump;
      sticker.scale.set(xy, xy, z);
      this.render();

      if (p < 1) {
        this._popAnimMap.set(sticker, requestAnimationFrame(tick));
      } else {
        this._popAnimMap.delete(sticker);
        if (this._hoveredSticker === sticker && this._editHoverEnabled && this._interactionMode === "paint") {
          sticker.scale.set(1.05, 1.05, 1.35);
        } else {
          sticker.scale.set(1, 1, 1);
        }
        this.render();
      }
    };
    this._popAnimMap.set(sticker, requestAnimationFrame(tick));
  }

  playSolvedCelebration(targetGroup) {
    if (!targetGroup || prefersReducedMotion()) return;
    if (this._celebrationRafId !== null) {
      cancelAnimationFrame(this._celebrationRafId);
      this._celebrationRafId = null;
      targetGroup.scale.set(1, 1, 1);
    }

    // Create transient celebration halo + 3D confetti particles
    const haloGeo = new THREE.RingGeometry(1.4, 1.68, 48);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x34c759,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      depthWrite: false
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    this.scene.add(halo);

    const count = 78;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = [];
    const palette = Object.values(CUBE_STICKER_HEX).map((h) => new THREE.Color(h));

    for (let i = 0; i < count; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 2.4 + Math.random() * 2.6;
      velocities.push({
        x: Math.sin(phi) * Math.cos(theta) * speed,
        y: Math.abs(Math.cos(phi)) * speed + 1.1,
        z: Math.sin(phi) * Math.sin(theta) * speed
      });
      positions[i * 3] = 0;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = 0;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const ptGeo = new THREE.BufferGeometry();
    ptGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    ptGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const ptMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      depthWrite: false
    });
    const points = new THREE.Points(ptGeo, ptMat);
    this.scene.add(points);

    const start = performance.now();
    const duration = 1050;
    let last = start;

    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = Math.min(1, (now - start) / duration);

      // Cube bounce (first 520ms)
      const cubeP = Math.min(1, p / 0.5);
      const s = 1 + 0.055 * Math.sin(cubeP * Math.PI);
      targetGroup.scale.set(s, s, s);

      // Expanding halo
      const haloScale = 1 + p * 2.1;
      halo.scale.set(haloScale, haloScale, 1);
      haloMat.opacity = Math.max(0, 0.75 * (1 - p));

      // Confetti burst
      const posAttr = ptGeo.getAttribute("position");
      for (let i = 0; i < count; i += 1) {
        const v = velocities[i];
        v.y -= 4.8 * dt;
        posAttr.array[i * 3] += v.x * dt;
        posAttr.array[i * 3 + 1] += v.y * dt;
        posAttr.array[i * 3 + 2] += v.z * dt;
      }
      posAttr.needsUpdate = true;
      ptMat.opacity = p < 0.65 ? 1 : Math.max(0, (1 - p) / 0.35);

      this.render();

      if (p < 1) {
        this._celebrationRafId = requestAnimationFrame(tick);
      } else {
        this._celebrationRafId = null;
        targetGroup.scale.set(1, 1, 1);
        this.scene.remove(halo);
        this.scene.remove(points);
        haloGeo.dispose();
        haloMat.dispose();
        ptGeo.dispose();
        ptMat.dispose();
        this.render();
      }
    };
    this._celebrationRafId = requestAnimationFrame(tick);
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
    const pivot = new THREE.Group();
    parentGroup.add(pivot);
    layerMeshes.forEach((m) => pivot.attach(m));
    pivot.rotation[axis] = targetAngle;
    layerMeshes.forEach((m) => parentGroup.attach(m));
    parentGroup.remove(pivot);
    snapFn(layerMeshes);
    this.render();
  }

  async animatePivot(parentGroup, layerMeshes, axis, targetAngle, durationMs, snapFn) {
    if (prefersReducedMotion() || durationMs <= 0) {
      this.applyPivotImmediate(parentGroup, layerMeshes, axis, targetAngle, snapFn);
      return;
    }
    const pivot = new THREE.Group();
    parentGroup.add(pivot);
    layerMeshes.forEach((m) => pivot.attach(m));

    await new Promise((resolve) => {
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / durationMs);
        const eased = 1 - Math.pow(1 - p, 3);
        pivot.rotation[axis] = targetAngle * eased;
        this.render();

        if (p < 1) {
          requestAnimationFrame(tick);
          return;
        }

        layerMeshes.forEach((m) => parentGroup.attach(m));
        parentGroup.remove(pivot);
        snapFn(layerMeshes);
        this.render();
        resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  render() {
    this.renderer.render(this.scene, this.camera);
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
