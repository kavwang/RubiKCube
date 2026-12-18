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

function makePreview(el, n) {
  if (!el) return;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(44, el.clientWidth / el.clientHeight, 0.1, 100);
  const camDist = n === 3 ? 8.2 : 6.0;
  camera.position.set(camDist * 0.8, camDist * 0.68, camDist);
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

  let t = 0;
  let rafId = null;
  let isVisible = true;
  let lastFrameTime = 0;

  function render(now = 0) {
    rafId = null;
    if (document.hidden || !isVisible || prefersReducedMotion()) return;
    if (now && now - lastFrameTime < 32) {
      rafId = requestAnimationFrame(render);
      return;
    }
    lastFrameTime = now;
    t += 0.02;
    root.rotation.y += 0.014;
    root.rotation.x = 0.27 + Math.sin(t * 0.9) * 0.1;
    root.position.y = Math.sin(t * 1.4) * 0.08;
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(render);
  }

  function startRender() {
    if (prefersReducedMotion()) {
      stopRender();
      root.rotation.x = 0.27;
      root.rotation.y = 0.45;
      root.position.y = 0;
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

makePreview(document.getElementById("preview2"), 2);
makePreview(document.getElementById("preview3"), 3);
