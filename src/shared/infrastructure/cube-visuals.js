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

/** Creates reusable 3D curved move-direction arrow + layer halo guide (supports 90° and 180° turns). */
export function createMoveGuideOverlay(radius = 2.05) {
  const root = new THREE.Group();
  root.visible = false;

  const arcLen90 = Math.PI * 0.65;
  const arcLen180 = Math.PI * 1.08;
  const guideMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    depthTest: true
  });

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    depthTest: true
  });

  // Subtle full-circle slice highlight ring
  const sliceRing = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.92, 0.018, 8, 56),
    ringMat
  );
  root.add(sliceRing);

  // Curved directional arc (90°)
  const arcMesh90 = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.036, 10, 32, arcLen90),
    guideMat
  );
  arcMesh90.rotation.z = -arcLen90 / 2;
  root.add(arcMesh90);

  // Extended directional arc (180° half-turn)
  const arcMesh180 = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.038, 10, 44, arcLen180),
    guideMat
  );
  arcMesh180.rotation.z = -arcLen180 / 2;
  arcMesh180.visible = false;
  root.add(arcMesh180);

  // Cone arrowhead
  const coneMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.115, 0.28, 16),
    guideMat
  );
  root.add(coneMesh);

  root.userData = { arcLen90, arcLen180, arcMesh90, arcMesh180, radius, coneMesh };
  return root;
}

export function positionMoveGuide(guideGroup, { axis, layerCoord, angle }) {
  const { arcLen90, arcLen180, arcMesh90, arcMesh180, radius, coneMesh } = guideGroup.userData;
  const isHalfTurn = Math.abs(angle) > Math.PI * 0.75;
  const arcLen = isHalfTurn ? arcLen180 : arcLen90;
  arcMesh90.visible = !isHalfTurn;
  arcMesh180.visible = isHalfTurn;

  const sign = angle >= 0 ? 1 : -1;
  const tipTheta = sign * (arcLen / 2);

  coneMesh.position.set(
    radius * Math.cos(tipTheta),
    radius * Math.sin(tipTheta),
    0
  );

  const tangent = new THREE.Vector3(
    -sign * Math.sin(tipTheta),
    sign * Math.cos(tipTheta),
    0
  ).normalize();
  coneMesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);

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
  guideGroup.visible = true;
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
