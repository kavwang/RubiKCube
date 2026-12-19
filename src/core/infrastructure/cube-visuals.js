import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const CUBE_STICKER_HEX = {
  U: '#f8fafc', // Crisp pure white
  D: '#ffd600', // Rich speedcube yellow
  F: '#00c853', // Vibrant emerald green
  B: '#1e6bff', // Deep cobalt blue
  R: '#e51c23', // Pure crimson red
  L: '#ff6d00'  // Bright vivid orange
};

export const CORE_PLASTIC_HEX = {
  classic: 0x16161a,
  stickerless: 0x252730,
  carbon: 0x121318
};

export const SKIN_CONFIG = {
  classic: {
    cubieSize3: 0.96,
    cubieSize2: 0.97,
    cubieRadius: 0.08,
    stickerSize3: 0.74,
    stickerSize2: 0.75,
    stickerRadius: 0.09,
    stickerDepth: 0.022,
    offset3: 0.478,
    offset2: 0.483
  },
  stickerless: {
    cubieSize3: 0.93,
    cubieSize2: 0.94,
    cubieRadius: 0.075,
    stickerSize3: 0.89,
    stickerSize2: 0.90,
    stickerRadius: 0.055,
    stickerDepth: 0.028,
    offset3: 0.466,
    offset2: 0.471
  },
  carbon: {
    cubieSize3: 0.96,
    cubieSize2: 0.97,
    cubieRadius: 0.08,
    stickerSize3: 0.75,
    stickerSize2: 0.76,
    stickerRadius: 0.085,
    stickerDepth: 0.024,
    offset3: 0.478,
    offset2: 0.483
  }
};

let cachedCarbonBumpTex = null;
function getCarbonBumpTexture() {
  if (cachedCarbonBumpTex) return cachedCarbonBumpTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#a8a8a8';
    ctx.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) {
      for (let x = 0; x < 64; x += 8) {
        const alt = ((x + y) / 8) % 2 === 0;
        ctx.fillStyle = alt ? '#e4e4e4' : '#5e5e5e';
        ctx.fillRect(x, y, 7, 4);
        ctx.fillStyle = alt ? '#666666' : '#dcdcdc';
        ctx.fillRect(x, y + 4, 4, 4);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  cachedCarbonBumpTex = tex;
  return tex;
}

export function createRoundedCubieGeometry(size = 0.96, radius = 0.08, segments = 2) {
  return new RoundedBoxGeometry(size, size, size, segments, radius);
}

export function createBeveledStickerGeometry(size = 0.74, cornerRadius = 0.09, depth = 0.022) {
  const half = size / 2;
  const r = Math.min(cornerRadius, half * 0.45);
  const shape = new THREE.Shape();

  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 3
  });
  geo.computeVertexNormals();
  return geo;
}

export function createCoreBodyMaterial(skin = 'classic') {
  const hex = CORE_PLASTIC_HEX[skin] ?? CORE_PLASTIC_HEX.classic;
  const isCarbon = skin === 'carbon';
  return new THREE.MeshStandardMaterial({
    color: hex,
    roughness: isCarbon ? 0.32 : 0.42,
    metalness: isCarbon ? 0.24 : 0.1,
    bumpMap: isCarbon ? getCarbonBumpTexture() : null,
    bumpScale: isCarbon ? 0.014 : 0
  });
}

export function createStickerMaterials(skin = 'classic') {
  const isCarbon = skin === 'carbon';
  const isStickerless = skin === 'stickerless';
  const bumpTex = isCarbon ? getCarbonBumpTexture() : null;

  const mats = {
    null: new THREE.MeshStandardMaterial({
      color: 0x2b2d34,
      roughness: 0.8,
      metalness: 0.05
    })
  };

  for (const [face, hex] of Object.entries(CUBE_STICKER_HEX)) {
    mats[face] = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: isCarbon ? 0.28 : isStickerless ? 0.18 : 0.22,
      metalness: isCarbon ? 0.16 : 0.05,
      bumpMap: bumpTex,
      bumpScale: isCarbon ? 0.012 : 0
    });
  }
  return mats;
}

export function configureStudioRenderer(renderer, scene, camera = null) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Neutral multi-point studio lighting (preserves true sticker hues from every angle without PMREM overhead)
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd4d4d8, 1.15);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xf8fafc, 0.78);
  fillLight.position.set(-6, 4, -5);
  scene.add(fillLight);

  const bottomLight = new THREE.DirectionalLight(0xffffff, 0.55);
  bottomLight.position.set(1, -6, 4);
  scene.add(bottomLight);

  if (camera) {
    const camLight = new THREE.DirectionalLight(0xffffff, 0.42);
    camLight.position.set(0.6, 0.9, 1.8);
    camera.add(camLight);
    scene.add(camera);
  }
}

export function createContactShadowPlane(y = -2.05, size = 4.8) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }

  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false
  });
  const geo = new THREE.PlaneGeometry(size, size);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  return mesh;
}

let cachedSoftGlowTex = null;
export function getSoftGlowTexture() {
  if (cachedSoftGlowTex) return cachedSoftGlowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.82)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.22)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSoftGlowTex = tex;
  return tex;
}

function createDoubleTurnBadgeSprite() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // High-contrast dark outer ring so the amber badge pops in both light and dark themes
    ctx.beginPath();
    ctx.arc(64, 64, 58, 0, Math.PI * 2);
    ctx.fillStyle = '#1e1b18';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(64, 64, 51, 0, Math.PI * 2);
    ctx.fillStyle = '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fef3c7';
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×2', 64, 67);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.98,
    depthTest: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(0.9, 0.9, 0.9);
  sprite.renderOrder = 10;
  sprite.visible = false;
  return sprite;
}

/** Creates reusable animated 3D curved move-direction arrow + energy comet + layer halo guide (supports 90° and 180° turns). */
export function createMoveGuideOverlay(radius = 2.05) {
  const root = new THREE.Group();
  root.visible = false;

  const arcLen90 = Math.PI * 0.65;
  const arcLen180 = Math.PI * 1.28;

  const guideMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.94,
    depthTest: true
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.3,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true
  });

  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true
  });

  // Inner glowing slice band
  const sliceRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.91, 0.022, 8, 56),
    ringMat
  );
  root.add(sliceRing);

  // Outer pulse halo ring
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 1.07, 0.012, 8, 64),
    outerRingMat
  );
  root.add(outerRing);

  // Arc pivot container (for subtle animated forward nudge)
  const arcGroup = new THREE.Group();
  root.add(arcGroup);

  // Curved directional arc (90°)
  const arcMesh90 = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.044, 12, 36, arcLen90),
    guideMat
  );
  arcMesh90.rotation.z = -arcLen90 / 2;
  arcGroup.add(arcMesh90);

  // Extended directional arc (180° half-turn) — bold twin-track amber arrow
  const arcMesh180 = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.068, 12, 48, arcLen180),
    guideMat
  );
  arcMesh180.rotation.z = -arcLen180 / 2;
  arcMesh180.visible = false;
  arcGroup.add(arcMesh180);

  const arcLen180Outer = arcLen180 * 0.94;
  const arcMesh180Outer = new THREE.Mesh(
    new THREE.TorusGeometry(radius + 0.16, 0.032, 10, 48, arcLen180Outer),
    guideMat
  );
  arcMesh180Outer.rotation.z = -arcLen180Outer / 2;
  arcMesh180Outer.visible = false;
  arcGroup.add(arcMesh180Outer);

  // Primary cone arrowhead
  const coneMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.13, 0.32, 16),
    guideMat
  );
  arcGroup.add(coneMesh);

  // Secondary mid-arc chevron cone for 180° turns
  const midConeMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.22, 14),
    guideMat
  );
  midConeMesh.visible = false;
  arcGroup.add(midConeMesh);

  // Orbiting neon energy comet sprite along the arc
  const cometMat = new THREE.SpriteMaterial({
    map: getSoftGlowTexture(),
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const cometSprite = new THREE.Sprite(cometMat);
  cometSprite.scale.set(0.42, 0.42, 0.42);
  arcGroup.add(cometSprite);

  // Secondary chasing comet sprite for 180° double-track arrow
  const cometSprite2 = new THREE.Sprite(cometMat);
  cometSprite2.scale.set(0.38, 0.38, 0.38);
  cometSprite2.visible = false;
  arcGroup.add(cometSprite2);

  // Floating amber ×2 badge shown for 180° half-turns
  const doubleBadgeSprite = createDoubleTurnBadgeSprite();
  if (doubleBadgeSprite) {
    arcGroup.add(doubleBadgeSprite);
  }

  root.userData = {
    arcLen90,
    arcLen180,
    arcMesh90,
    arcMesh180,
    arcMesh180Outer,
    arcGroup,
    sliceRing,
    outerRing,
    ringMat,
    outerRingMat,
    guideMat,
    radius,
    coneMesh,
    midConeMesh,
    cometSprite,
    cometSprite2,
    cometMat,
    doubleBadgeSprite,
    isHalfTurn: false,
    sign: 1,
    activeArcLen: arcLen90
  };
  return root;
}

export function positionMoveGuide(guideGroup, { axis, layerCoord, angle }) {
  const ud = guideGroup.userData;
  const {
    arcLen90,
    arcLen180,
    arcMesh90,
    arcMesh180,
    arcMesh180Outer,
    arcGroup,
    radius,
    coneMesh,
    midConeMesh,
    guideMat,
    ringMat,
    outerRingMat,
    cometSprite2,
    cometMat,
    doubleBadgeSprite
  } = ud;
  const isHalfTurn = Math.abs(angle) > Math.PI * 0.75;
  const arcLen = isHalfTurn ? arcLen180 : arcLen90;
  ud.isHalfTurn = isHalfTurn;
  arcMesh90.visible = !isHalfTurn;
  arcMesh180.visible = isHalfTurn;
  if (arcMesh180Outer) arcMesh180Outer.visible = isHalfTurn;
  if (cometSprite2) cometSprite2.visible = isHalfTurn;
  coneMesh.scale.setScalar(isHalfTurn ? 1.35 : 1.0);
  midConeMesh.scale.setScalar(isHalfTurn ? 1.35 : 1.0);

  if (isHalfTurn) {
    guideMat.color.setHex(0xf59e0b);
    ringMat.color.setHex(0xf59e0b);
    outerRingMat.color.setHex(0xfcd34d);
    cometMat.color.setHex(0xfef3c7);
    if (doubleBadgeSprite) {
      doubleBadgeSprite.position.set(radius + 0.58, 0, 0);
      doubleBadgeSprite.visible = true;
    }
  } else {
    guideMat.color.setHex(0x38bdf8);
    ringMat.color.setHex(0x38bdf8);
    outerRingMat.color.setHex(0x7dd3fc);
    cometMat.color.setHex(0xe0f2fe);
    if (doubleBadgeSprite) {
      doubleBadgeSprite.visible = false;
    }
  }

  const sign = angle >= 0 ? 1 : -1;
  ud.sign = sign;
  ud.activeArcLen = arcLen;
  arcGroup.rotation.z = 0;

  const tipTheta = sign * (arcLen / 2);
  coneMesh.position.set(radius * Math.cos(tipTheta), radius * Math.sin(tipTheta), 0);
  const tangent = new THREE.Vector3(-sign * Math.sin(tipTheta), sign * Math.cos(tipTheta), 0).normalize();
  coneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);

  if (isHalfTurn) {
    midConeMesh.visible = true;
    const midTheta = 0;
    midConeMesh.position.set(radius * Math.cos(midTheta), radius * Math.sin(midTheta), 0);
    const midTangent = new THREE.Vector3(-sign * Math.sin(midTheta), sign * Math.cos(midTheta), 0).normalize();
    midConeMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), midTangent);
  } else {
    midConeMesh.visible = false;
  }

  guideGroup.position.set(0, 0, 0);
  guideGroup.rotation.set(0, 0, 0);

  if (axis === 'z') {
    guideGroup.position.z = layerCoord;
  } else if (axis === 'x') {
    guideGroup.rotation.y = Math.PI / 2;
    guideGroup.position.x = layerCoord;
  } else if (axis === 'y') {
    guideGroup.rotation.x = -Math.PI / 2;
    guideGroup.position.y = layerCoord;
  }
  updateMoveGuideFrame(guideGroup, 0);
  guideGroup.visible = true;
}

export function updateMoveGuideFrame(guideGroup, elapsedSec = 0) {
  const ud = guideGroup?.userData;
  if (!ud || !ud.arcGroup) return;
  const {
    arcGroup,
    sliceRing,
    outerRing,
    ringMat,
    outerRingMat,
    radius,
    cometSprite,
    cometSprite2,
    cometMat,
    doubleBadgeSprite,
    isHalfTurn,
    sign,
    activeArcLen
  } = ud;

  // Gentle forward nudge showing direction
  const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.5);
  arcGroup.rotation.z = Math.sin(elapsedSec * 5.0) * (isHalfTurn ? 0.085 : 0.065) * sign;

  // Breathing halo rings (extra luminous for 180° turns)
  const ringScale = 1 + (isHalfTurn ? 0.05 : 0.035) * Math.sin(elapsedSec * 3.8);
  sliceRing.scale.set(ringScale, ringScale, 1);
  outerRing.scale.set(1 + (isHalfTurn ? 0.08 : 0.055) * pulse, 1 + (isHalfTurn ? 0.08 : 0.055) * pulse, 1);
  ringMat.opacity = isHalfTurn ? 0.42 + 0.28 * pulse : 0.22 + 0.18 * pulse;
  outerRingMat.opacity = isHalfTurn ? 0.25 + 0.25 * (1 - pulse) : 0.12 + 0.2 * (1 - pulse);

  // Orbiting energy comet sweeping from tail to tip
  const t = (elapsedSec * 1.35) % 1;
  const cometTheta = sign * (-activeArcLen / 2 + t * activeArcLen);
  cometSprite.position.set(radius * Math.cos(cometTheta), radius * Math.sin(cometTheta), 0);
  const fade = Math.sin(t * Math.PI);
  cometMat.opacity = 0.25 + 0.75 * fade;
  const cSize = (isHalfTurn ? 0.44 : 0.34) + 0.18 * fade;
  cometSprite.scale.set(cSize, cSize, cSize);

  if (cometSprite2?.visible) {
    const t2 = (t + 0.5) % 1;
    const outerLen = activeArcLen * 0.94;
    const theta2 = sign * (-outerLen / 2 + t2 * outerLen);
    const outerR = radius + 0.16;
    cometSprite2.position.set(outerR * Math.cos(theta2), outerR * Math.sin(theta2), 0);
    const fade2 = Math.sin(t2 * Math.PI);
    const cSize2 = 0.36 + 0.16 * fade2;
    cometSprite2.scale.set(cSize2, cSize2, cSize2);
  }

  if (doubleBadgeSprite?.visible) {
    const bScale = 0.86 + 0.1 * pulse;
    doubleBadgeSprite.scale.set(bScale, bScale, bScale);
  }
}

const FACE_LABEL_DEFS = [
  { face: 'U', pos: [0, 1, 0], bg: '#f8fafc', fg: '#0f172a', border: '#94a3b8' },
  { face: 'D', pos: [0, -1, 0], bg: '#ffd600', fg: '#0f172a', border: '#ca8a04' },
  { face: 'F', pos: [0, 0, 1], bg: '#00c853', fg: '#ffffff', border: '#15803d' },
  { face: 'B', pos: [0, 0, -1], bg: '#1e6bff', fg: '#ffffff', border: '#1d4ed8' },
  { face: 'R', pos: [1, 0, 0], bg: '#e51c23', fg: '#ffffff', border: '#b91c1c' },
  { face: 'L', pos: [-1, 0, 0], bg: '#ff6d00', fg: '#ffffff', border: '#c2410c' }
];

export function createFaceOrientationLabels(distance = 2.45) {
  const group = new THREE.Group();
  group.visible = false;

  for (const def of FACE_LABEL_DEFS) {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.arc(48, 48, 38, 0, Math.PI * 2);
      ctx.fillStyle = def.bg;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = def.border;
      ctx.stroke();

      ctx.fillStyle = def.fg;
      ctx.font = 'bold 44px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.face, 48, 50);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0.92,
      depthTest: true
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(def.pos[0] * distance, def.pos[1] * distance, def.pos[2] * distance);
    sprite.scale.set(0.46, 0.46, 0.46);
    group.add(sprite);
  }

  return group;
}
