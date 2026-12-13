import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const TAP_MAX_DISTANCE_MOUSE_PX = 8;
const TAP_MAX_DISTANCE_TOUCH_PX = 14;

export class BaseCubeView {
  constructor({
    viewerEl,
    onStickerClick,
    fpsCounterEl,
    cameraPos = [3.8, 3.2, 4.3],
    minDistance = 2.8,
    maxDistance = 9
  }) {
    this.viewerEl = viewerEl;
    this.onStickerClick = onStickerClick;
    this.fpsCounterEl = fpsCounterEl;
    this._defaultCameraPos = new THREE.Vector3(...cameraPos);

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
    this.viewerEl.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.14;
    this.controls.rotateSpeed = 0.85;
    this.controls.enablePan = false;
    this.controls.minDistance = minDistance;
    this.controls.maxDistance = maxDistance;
    this._dampingRafId = null;
    this._isInteracting = false;
    this.controls.addEventListener("start", () => {
      this._isInteracting = true;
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

    this._highlightedCorners = null;
    this._highlightAnimId = null;
    this._highlightStartTime = 0;
    this._pointerDownPos = null;

    this.setupLights();
    this.bindBaseEvents();
  }

  setupLights() {
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.4));

    const lightB = new THREE.DirectionalLight(0xffffff, 1.0);
    lightB.position.set(5, 8, 5);
    this.scene.add(lightB);

    const tealLight = new THREE.DirectionalLight(0x0ea5e9, 1.5);
    tealLight.position.set(-6, 3, -6);
    this.scene.add(tealLight);

    const goldLight = new THREE.DirectionalLight(0xf59e0b, 1.0);
    goldLight.position.set(6, -2, 6);
    this.scene.add(goldLight);

    this.movingLight = new THREE.PointLight(0xffffff, 25, 50);
    this.movingLight.position.set(4, 4, 4);
    this.scene.add(this.movingLight);
  }

  bindBaseEvents() {
    const dom = this.renderer.domElement;
    let activePointers = 0;

    dom.addEventListener("pointerdown", (event) => {
      activePointers += 1;
      if (!event.isPrimary || activePointers > 1) {
        this._pointerDownPos = null;
        return;
      }
      this._pointerDownPos = { x: event.clientX, y: event.clientY, pointerType: event.pointerType };
    });

    dom.addEventListener("pointerup", (event) => {
      activePointers = Math.max(0, activePointers - 1);
      if (!this._pointerDownPos || !event.isPrimary) return;
      const dx = event.clientX - this._pointerDownPos.x;
      const dy = event.clientY - this._pointerDownPos.y;
      const maxTapDist = this._pointerDownPos.pointerType === "touch"
        ? TAP_MAX_DISTANCE_TOUCH_PX
        : TAP_MAX_DISTANCE_MOUSE_PX;
      this._pointerDownPos = null;

      // Ignore orbit drag gestures so rotating the cube doesn't paint stickers
      if (Math.hypot(dx, dy) > maxTapDist) return;

      const rect = dom.getBoundingClientRect();
      this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.mouse, this.camera);
      const hits = this.raycaster.intersectObjects(this.stickerMeshes, false);
      if (!hits.length) return;
      const sticker = hits[0].object;
      this.onStickerClick?.(sticker.userData.key);
    });

    dom.addEventListener("pointercancel", () => {
      activePointers = 0;
      this._pointerDownPos = null;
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

  resetCameraView() {
    if (this._dampingRafId !== null) {
      cancelAnimationFrame(this._dampingRafId);
      this._dampingRafId = null;
    }
    this.camera.position.copy(this._defaultCameraPos);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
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
    for (const { bodyMat } of this.getHighlightableCorners()) {
      if (!bodyMat) continue;
      bodyMat.color.set(0x111111);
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
