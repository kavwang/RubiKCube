import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

export function createRoundedCubieGeometry(size = 0.96, radius = 0.08, segments = 3) {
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
    bevelSegments: 2,
    curveSegments: 6
  });
  geo.computeVertexNormals();
  return geo;
}

export function createCoreBodyMaterial(skin = 'classic') {
  const hex = CORE_PLASTIC_HEX[skin] ?? CORE_PLASTIC_HEX.classic;
  const isCarbon = skin === 'carbon';
  return new THREE.MeshPhysicalMaterial({
    color: hex,
    roughness: isCarbon ? 0.34 : 0.44,
    metalness: isCarbon ? 0.24 : 0.08,
    clearcoat: isCarbon ? 0.55 : 0.25,
    clearcoatRoughness: isCarbon ? 0.22 : 0.35,
    bumpMap: isCarbon ? getCarbonBumpTexture() : null,
    bumpScale: isCarbon ? 0.014 : 0
  });
}

export function createStickerMaterials(skin = 'classic') {
  const isCarbon = skin === 'carbon';
  const isStickerless = skin === 'stickerless';
  const bumpTex = isCarbon ? getCarbonBumpTexture() : null;

  const mats = {
    null: new THREE.MeshPhysicalMaterial({
      color: 0x2b2d34,
      roughness: 0.78,
      metalness: 0.05,
      clearcoat: 0.05
    })
  };

  for (const [face, hex] of Object.entries(CUBE_STICKER_HEX)) {
    mats[face] = new THREE.MeshPhysicalMaterial({
      color: hex,
      roughness: isCarbon ? 0.28 : isStickerless ? 0.16 : 0.2,
      metalness: isCarbon ? 0.16 : 0.02,
      clearcoat: isStickerless ? 0.95 : 0.85,
      clearcoatRoughness: isStickerless ? 0.1 : 0.14,
      bumpMap: bumpTex,
      bumpScale: isCarbon ? 0.012 : 0
    });
  }
  return mats;
}

export function configureStudioRenderer(renderer, scene, camera = null) {
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.42;
    roomEnv.dispose();
    pmrem.dispose();
  } catch {
    // Fallback cleanly if environment generation is unsupported
  }

  // Neutral multi-point studio lighting (preserves true sticker hues from every angle)
  const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.9);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.3);
  keyLight.position.set(5, 8, 6);
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight(0xf8fafc, 0.7);
  fillLight.position.set(-6, 4, -5);
  scene.add(fillLight);

  const bottomLight = new THREE.DirectionalLight(0xffffff, 0.45);
  bottomLight.position.set(1, -6, 4);
  scene.add(bottomLight);

  if (camera) {
    const camLight = new THREE.DirectionalLight(0xffffff, 0.35);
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

/** Creates reusable 3D curved move-direction arrow + layer halo guide. */
export function createMoveGuideOverlay(radius = 2.05) {
  const root = new THREE.Group();
  root.visible = false;

  const arcLen = Math.PI * 0.65;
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

  // Curved directional arc
  const arcMesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.036, 10, 32, arcLen),
    guideMat
  );
  arcMesh.rotation.z = -arcLen / 2;
  root.add(arcMesh);

  // Cone arrowhead
  const coneMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.115, 0.28, 16),
    guideMat
  );
  root.add(coneMesh);

  root.userData = { arcLen, radius, coneMesh };
  return root;
}

export function positionMoveGuide(guideGroup, { axis, layerCoord, angle }) {
  const { arcLen, radius, coneMesh } = guideGroup.userData;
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
