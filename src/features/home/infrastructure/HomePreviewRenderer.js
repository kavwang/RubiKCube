import * as THREE from "three";
import { snapQuaternionToRightAngles } from "../../../core/infrastructure/base-cube-view.js";
import {
  configureStudioRenderer,
  createBeveledStickerGeometry,
  createCoreBodyMaterial,
  createRoundedCubieGeometry,
  createStickerMaterials
} from "../../../core/infrastructure/cube-visuals.js";
import { prefersReducedMotion } from "../../../core/infrastructure/motion-helpers.js";

function createRadialGlowTexture(colorHex) {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const color = new THREE.Color(colorHex);
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.72)`);
  grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, 0.28)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createParticleTexture() {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.4, "rgba(255, 255, 255, 0.55)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Mounts an interactive auto-rotating 3D cube preview with holographic orbital rings,
 * levitating pedestal glow, floating micro-embers, and periodic live 90° layer turns.
 */
export function mountCubePreview(el, n, turnOffsetMs = 0, options = {}) {
  if (!el) return;

  const accentColor = options.accentColor ?? (n === 2 ? 0x38bdf8 : 0x34d399);
  const initialW = el.clientWidth || 160;
  const initialH = el.clientHeight || 160;

  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(44, initialW / initialH, 0.1, 100);
  const baseCamDist = n === 3 ? 8.3 : 6.1;

  function updateCameraFraming(w, h) {
    const aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const aspectScale = aspect < 1.15 ? 1.15 / Math.max(aspect, 0.52) : 1;
    const dist = baseCamDist * Math.min(aspectScale, 1.65);
    camera.position.set(dist * 0.78, dist * 0.62, dist);
    camera.lookAt(0, -0.05, 0);
  }

  updateCameraFraming(initialW, initialH);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(initialW, initialH);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.domElement.style.position = "relative";
  renderer.domElement.style.zIndex = "1";
  renderer.domElement.style.display = "block";
  renderer.domElement.style.width = "100%";
  renderer.domElement.style.height = "100%";
  el.appendChild(renderer.domElement);

  configureStudioRenderer(renderer, scene, camera);

  // Cube root group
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

  // Holographic Orbital Energy Rings
  const ringRadius = n === 3 ? 2.85 : 2.0;
  const primaryRingMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  const primaryRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius, 0.022, 12, 64),
    primaryRingMat
  );
  primaryRing.rotation.x = Math.PI / 2 + 0.16;
  primaryRing.rotation.y = 0.24;
  scene.add(primaryRing);

  const secondaryRingMat = new THREE.MeshBasicMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.18,
    depthWrite: false
  });
  const secondaryRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius * 1.14, 0.012, 10, 64),
    secondaryRingMat
  );
  secondaryRing.rotation.x = Math.PI / 2 + 0.56;
  secondaryRing.rotation.y = -0.35;
  secondaryRing.rotation.z = -0.2;
  scene.add(secondaryRing);

  // Levitating Pedestal Floor Glow
  const glowTex = createRadialGlowTexture(accentColor);
  const floorGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.55,
    depthWrite: false
  });
  const floorSize = n === 3 ? 5.6 : 4.0;
  const floorGlow = new THREE.Mesh(new THREE.PlaneGeometry(floorSize, floorSize), floorGlowMat);
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -(n * 0.5 + 0.68);
  scene.add(floorGlow);

  // Floating Micro-Ember Particles (18 tiny drifting sparks)
  const particleCount = 18;
  const particleMinY = -(n * 0.5 + 0.7);
  const particleMaxY = n * 0.5 + 1.1;
  const particleSpanY = particleMaxY - particleMinY;
  const particlePositions = new Float32Array(particleCount * 3);
  const particleMeta = [];

  for (let i = 0; i < particleCount; i += 1) {
    const angle = (i / particleCount) * Math.PI * 2 + (i % 3) * 0.47;
    const radius = ringRadius * (0.72 + ((i * 37) % 100) / 100 * 0.52);
    const y = particleMinY + ((i * 53) % 100) / 100 * particleSpanY;
    const speed = 0.004 + ((i * 19) % 100) / 100 * 0.006;
    particlePositions[i * 3] = Math.cos(angle) * radius;
    particlePositions[i * 3 + 1] = y;
    particlePositions[i * 3 + 2] = Math.sin(angle) * radius;
    particleMeta.push({ angle, radius, speed, phase: i * 0.9 });
  }

  const particleGeo = new THREE.BufferGeometry();
  particleGeo.setAttribute("position", new THREE.BufferAttribute(particlePositions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: accentColor,
    map: createParticleTexture(),
    size: n === 3 ? 0.24 : 0.19,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const particles = new THREE.Points(particleGeo, particleMat);
  scene.add(particles);

  // Hover energy boost & pointer parallax from parent card
  let hoverTarget = 0;
  let hoverLevel = 0;
  let pointerTargetX = 0;
  let pointerTargetY = 0;
  let pointerX = 0;
  let pointerY = 0;

  const parentCard = el.closest("article");
  if (parentCard) {
    parentCard.addEventListener("pointerenter", () => { hoverTarget = 1; });
    parentCard.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const rect = parentCard.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      pointerTargetX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerTargetY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    });
    parentCard.addEventListener("pointerleave", () => {
      hoverTarget = 0;
      pointerTargetX = 0;
      pointerTargetY = 0;
    });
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
      m.position.x = Math.round(m.position.x / spacing + half) * spacing - half * spacing;
      m.position.y = Math.round(m.position.y / spacing + half) * spacing - half * spacing;
      m.position.z = Math.round(m.position.z / spacing + half) * spacing - half * spacing;
      snapQuaternionToRightAngles(m.quaternion);
    });
    root.remove(pivot);
    turnAnim = null;
  }

  let t = 0;
  let baseRotY = 0.45;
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
    pointerX += (pointerTargetX - pointerX) * 0.08;
    pointerY += (pointerTargetY - pointerY) * 0.08;

    const speedMul = 1 + hoverLevel * 1.15;
    t += 0.02 * speedMul;
    baseRotY += 0.015 * speedMul;

    const bobPhase = Math.sin(t * 1.4);
    root.rotation.y = baseRotY + pointerX * 0.22;
    root.rotation.x = 0.28 + Math.sin(t * 0.9) * (0.11 + hoverLevel * 0.06) + pointerY * 0.16;
    root.position.y = bobPhase * (0.09 + hoverLevel * 0.04);
    const s = 1 + hoverLevel * 0.05;
    root.scale.set(s, s, s);

    // Orbital ring rotation & hover intensity
    primaryRing.rotation.z += 0.006 * speedMul;
    secondaryRing.rotation.z -= 0.009 * speedMul;
    primaryRingMat.opacity = 0.34 + hoverLevel * 0.26;
    secondaryRingMat.opacity = 0.18 + hoverLevel * 0.2;

    // Pedestal glow breathes inversely with cube levitation
    const glowScale = 1 - bobPhase * 0.08 + hoverLevel * 0.08;
    floorGlow.scale.set(glowScale, glowScale, 1);
    floorGlowMat.opacity = 0.5 + hoverLevel * 0.24 - bobPhase * 0.06;

    // Update floating micro-embers
    const posAttr = particleGeo.getAttribute("position");
    const arr = posAttr.array;
    for (let i = 0; i < particleCount; i += 1) {
      const meta = particleMeta[i];
      let ny = arr[i * 3 + 1] + meta.speed * speedMul;
      if (ny > particleMaxY) ny = particleMinY;
      const sway = meta.angle + t * 0.18 + Math.sin(t * 0.8 + meta.phase) * 0.08;
      arr[i * 3] = Math.cos(sway) * meta.radius;
      arr[i * 3 + 1] = ny;
      arr[i * 3 + 2] = Math.sin(sway) * meta.radius;
    }
    posAttr.needsUpdate = true;

    if (!turnAnim && now >= nextTurnAt) {
      startShowcaseTurn(now);
    }
    if (turnAnim) {
      const p = Math.min(1, Math.max(0, (now - turnAnim.start) / turnAnim.duration));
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
      floorGlow.scale.set(1, 1, 1);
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
    updateCameraFraming(w, h);
    renderer.setSize(w, h);
    renderer.render(scene, camera);
  });
  resizeObserver.observe(el);

  startRender();
}
