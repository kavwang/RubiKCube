import * as THREE from "three";
import { AppHeader } from "./src/shared/components/AppHeader.js";
import {
  configureStudioRenderer,
  createBeveledStickerGeometry,
  createCoreBodyMaterial,
  createRoundedCubieGeometry,
  createStickerMaterials
} from "./src/shared/infrastructure/cube-visuals.js";
import i18n from "./src/i18n/i18n.js";
import { prefersReducedMotion } from "./src/shared/utils/motion-helpers.js";
import { registerServiceWorker } from "./src/shared/utils/pwa-register.js";

registerServiceWorker();

// Initialize i18n
i18n.init();
i18n.updateDOM();

// Create Header
const headerContainer = document.getElementById("header-container");
if (headerContainer) {
  new AppHeader(headerContainer, {
    titleKey: "home.title",
    showBackBtn: false
  });
}

function makePreview(el, n, turnOffsetMs = 0) {
  if (!el) return;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(44, el.clientWidth / el.clientHeight, 0.1, 100);
  const baseCamDist = n === 3 ? 8.2 : 6.0;
  camera.position.set(baseCamDist * 0.8, baseCamDist * 0.68, baseCamDist);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(el.clientWidth, el.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  el.appendChild(renderer.domElement);

  configureStudioRenderer(renderer, scene, camera);

  const root = new THREE.Group();
  scene.add(root);

  const boxSize = 0.96;
  const gap = 0.04;
  const spacing = boxSize + gap;
  const half = (n - 1) / 2;

  const bodyMat = createCoreBodyMaterial();
  const boxGeo = createRoundedCubieGeometry(boxSize, 0.08, 2);
  const stickerGeo = createBeveledStickerGeometry(0.74, 0.09, 0.022);
  const stickerMats = createStickerMaterials();
  const cubies = [];

  for (let x = 0; x < n; x += 1) {
    for (let y = 0; y < n; y += 1) {
      for (let z = 0; z < n; z += 1) {
        const g = new THREE.Group();
        g.position.set((x - half) * spacing, (y - half) * spacing, (z - half) * spacing);
        g.add(new THREE.Mesh(boxGeo, bodyMat));

        if (z === n - 1) addSticker(g, "F");
        if (z === 0) addSticker(g, "B");
        if (y === n - 1) addSticker(g, "U");
        if (y === 0) addSticker(g, "D");
        if (x === n - 1) addSticker(g, "R");
        if (x === 0) addSticker(g, "L");

        cubies.push(g);
        root.add(g);
      }
    }
  }

  function addSticker(group, face) {
    const offset = 0.478;
    const s = new THREE.Mesh(stickerGeo, stickerMats[face]);
    if (face === "F") s.position.set(0, 0, offset);
    else if (face === "B") { s.position.set(0, 0, -offset); s.rotation.y = Math.PI; }
    else if (face === "U") { s.position.set(0, offset, 0); s.rotation.x = -Math.PI / 2; }
    else if (face === "D") { s.position.set(0, -offset, 0); s.rotation.x = Math.PI / 2; }
    else if (face === "R") { s.position.set(offset, 0, 0); s.rotation.y = Math.PI / 2; }
    else if (face === "L") { s.position.set(-offset, 0, 0); s.rotation.y = -Math.PI / 2; }
    group.add(s);
  }

  // Hover energy boost from parent card
  let hoverTarget = 0;
  let hoverLevel = 0;
  const parentCard = el.closest("article");
  if (parentCard) {
    parentCard.addEventListener("pointerenter", () => { hoverTarget = 1; });
    parentCard.addEventListener("pointerleave", () => { hoverTarget = 0; });
  }

  // Periodic live 90° showcase layer turns
  const showcaseAxes = [
    { axis: "y", coord: half * spacing, sign: -1 },
    { axis: "x", coord: half * spacing, sign: -1 },
    { axis: "z", coord: half * spacing, sign: -1 },
    { axis: "y", coord: -half * spacing, sign: 1 },
    { axis: "x", coord: -half * spacing, sign: 1 },
    { axis: "z", coord: -half * spacing, sign: 1 }
  ];
  let showcaseIdx = 0;
  let turnAnim = null;
  let nextTurnAt = performance.now() + 1400 + turnOffsetMs;

  function startShowcaseTurn(now) {
    const spec = showcaseAxes[showcaseIdx % showcaseAxes.length];
    showcaseIdx += 1;
    const layer = cubies.filter((c) => Math.abs(c.position[spec.axis] - spec.coord) < 0.15);
    const pivot = new THREE.Group();
    root.add(pivot);
    layer.forEach((m) => pivot.attach(m));
    turnAnim = {
      pivot,
      layer,
      axis: spec.axis,
      targetAngle: spec.sign * (Math.PI / 2),
      start: now,
      duration: 460
    };
  }

  function finishShowcaseTurn() {
    if (!turnAnim) return;
    const { pivot, layer, axis, targetAngle } = turnAnim;
    pivot.rotation[axis] = targetAngle;
    layer.forEach((m) => {
      root.attach(m);
      m.position.x = Math.round((m.position.x / spacing + half)) * spacing - half * spacing;
      m.position.y = Math.round((m.position.y / spacing + half)) * spacing - half * spacing;
      m.position.z = Math.round((m.position.z / spacing + half)) * spacing - half * spacing;
      m.quaternion.normalize();
    });
    root.remove(pivot);
    turnAnim = null;
  }

  let t = 0;
  let rafId = null;
  let isVisible = true;
  let lastFrameTime = 0;

  function render(now = 0) {
    rafId = null;
    if (document.hidden || !isVisible || prefersReducedMotion()) return;
    if (now && now - lastFrameTime < 16) {
      rafId = requestAnimationFrame(render);
      return;
    }
    lastFrameTime = now;

    hoverLevel += (hoverTarget - hoverLevel) * 0.1;
    const speedMul = 1 + hoverLevel * 1.15;
    t += 0.02 * speedMul;
    root.rotation.y += 0.015 * speedMul;
    root.rotation.x = 0.28 + Math.sin(t * 0.9) * (0.11 + hoverLevel * 0.06);
    root.position.y = Math.sin(t * 1.4) * (0.09 + hoverLevel * 0.04);
    const s = 1 + hoverLevel * 0.05;
    root.scale.set(s, s, s);

    if (!turnAnim && now >= nextTurnAt) {
      startShowcaseTurn(now);
    }
    if (turnAnim) {
      const p = Math.min(1, (now - turnAnim.start) / turnAnim.duration);
      const c1 = 1.55;
      const c3 = c1 + 1;
      const u = p - 1;
      const eased = 1 + c3 * Math.pow(u, 3) + c1 * Math.pow(u, 2);
      turnAnim.pivot.rotation[turnAnim.axis] = turnAnim.targetAngle * eased;
      if (p >= 1) {
        finishShowcaseTurn();
        nextTurnAt = now + (hoverTarget ? 1100 : 2100);
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(render);
  }

  function startRender() {
    if (prefersReducedMotion()) {
      stopRender();
      finishShowcaseTurn();
      root.rotation.x = 0.27;
      root.rotation.y = 0.45;
      root.position.y = 0;
      root.scale.set(1, 1, 1);
      renderer.render(scene, camera);
      return;
    }
    if (rafId === null && !document.hidden && isVisible) {
      rafId = requestAnimationFrame(render);
    }
  }

  function stopRender() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopRender();
    else startRender();
  });

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq.addEventListener?.("change", () => {
      if (mq.matches) {
        stopRender();
        finishShowcaseTurn();
        renderer.render(scene, camera);
      } else {
        startRender();
      }
    });
  }

  if (typeof IntersectionObserver !== "undefined") {
    const io = new IntersectionObserver((entries) => {
      isVisible = entries[0]?.isIntersecting ?? true;
      if (isVisible) startRender();
      else stopRender();
    });
    io.observe(el);
  }

  const resizeObserver = new ResizeObserver(() => {
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.lookAt(0, 0, 0);
    renderer.setSize(w, h);
    renderer.render(scene, camera);
  });
  resizeObserver.observe(el);

  startRender();
}

document.querySelectorAll("article[data-href]").forEach((card) => {
  card.addEventListener("click", (e) => {
    if (e.target.closest("a")) return;
    window.location.href = card.dataset.href;
  });
});

makePreview(document.getElementById("preview2"), 2, 0);
makePreview(document.getElementById("preview3"), 3, 950);
