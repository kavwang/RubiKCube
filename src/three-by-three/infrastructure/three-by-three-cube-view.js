import * as THREE from "three";
import { FACE_COLORS, LAYER, SPACING } from "../domain/three-by-three-constants.js";
import { BaseCubeView } from "../../shared/infrastructure/base-cube-view.js";

const COORD_TO_CORNER = {
  "1,1,1": "URF",
  "-1,1,1": "UFL",
  "-1,1,-1": "ULB",
  "1,1,-1": "UBR",
  "1,-1,1": "DFR",
  "-1,-1,1": "DLF",
  "-1,-1,-1": "DBL",
  "1,-1,-1": "DRB"
};

export class ThreeByThreeCubeView extends BaseCubeView {
  constructor({ viewerEl, onStickerClick, fpsCounterEl }) {
    super({
      viewerEl,
      onStickerClick,
      fpsCounterEl,
      cameraPos: [7, 6, 8],
      minDistance: 5,
      maxDistance: 15
    });

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.cubies = [];
    this.cornerCubies = [];
    this.stickerByKey = new Map();

    this.bodyGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
    this.sharedBodyMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 });
    this.stickerGeo = new THREE.PlaneGeometry(0.78, 0.78);
    this.stickerMaterials = this.createStickerMaterials();

    this.buildSolvedCube();
    this.render();
  }

  createStickerMaterials() {
    const mats = {
      null: new THREE.MeshStandardMaterial({ color: 0x2f2f2f, roughness: 0.55 })
    };
    for (const [face, hex] of Object.entries(FACE_COLORS)) {
      mats[face] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.55 });
    }
    return mats;
  }

  getHighlightableCorners() {
    return this.cornerCubies.map(({ group, bodyMat }) => {
      const rx = Math.round(group.position.x / SPACING);
      const ry = Math.round(group.position.y / SPACING);
      const rz = Math.round(group.position.z / SPACING);
      return {
        cornerName: COORD_TO_CORNER[`${rx},${ry},${rz}`],
        bodyMat
      };
    });
  }

  buildSolvedCube() {
    for (let x = -1; x <= 1; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        for (let z = -1; z <= 1; z += 1) {
          const group = new THREE.Group();
          group.position.set(x * SPACING, y * SPACING, z * SPACING);
          group.userData.defaultPos = group.position.clone();

          const isCorner = x !== 0 && y !== 0 && z !== 0;
          const bodyMat = isCorner
            ? new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.7 })
            : this.sharedBodyMat;
          group.add(new THREE.Mesh(this.bodyGeo, bodyMat));
          if (isCorner) {
            this.cornerCubies.push({ group, bodyMat });
          }

          if (z === 1) this.addSticker(group, "F", x, y, z);
          if (z === -1) this.addSticker(group, "B", x, y, z);
          if (y === 1) this.addSticker(group, "U", x, y, z);
          if (y === -1) this.addSticker(group, "D", x, y, z);
          if (x === 1) this.addSticker(group, "R", x, y, z);
          if (x === -1) this.addSticker(group, "L", x, y, z);

          this.cubies.push(group);
          this.root.add(group);
        }
      }
    }
  }

  addSticker(group, face, x, y, z) {
    const sticker = new THREE.Mesh(this.stickerGeo, this.stickerMaterials[face]);
    this.orientSticker(sticker, face, 0.49);

    const key = `${x},${y},${z}_${face}`;
    sticker.userData.key = key;
    sticker.userData.face = face;
    group.add(sticker);
    this.stickerMeshes.push(sticker);
    this.stickerByKey.set(key, sticker);
  }

  setStickerFace(key, face) {
    const sticker = this.stickerByKey.get(key);
    if (!sticker) return;
    sticker.material = this.stickerMaterials[face ?? null];
    this.render();
  }

  setStickerState(stickerState) {
    for (const [key, sticker] of this.stickerByKey.entries()) {
      const face = stickerState.get(key);
      sticker.material = this.stickerMaterials[face ?? null];
    }
    this.render();
  }

  resetToSolved() {
    this.clearHighlights();
    for (const cubie of this.cubies) {
      cubie.position.copy(cubie.userData.defaultPos);
      cubie.rotation.set(0, 0, 0);
      cubie.quaternion.set(0, 0, 0, 1);
    }
    for (const sticker of this.stickerMeshes) {
      const face = sticker.userData.face;
      sticker.material = this.stickerMaterials[face];
    }
    this.render();
  }

  moveSpec(move) {
    const face = move[0];
    let turns = 1;
    if (move.endsWith("2")) turns = 2;
    else if (move.endsWith("'")) turns = -1;

    const spec = {
      U: { axis: "y", layer: LAYER, angle: -Math.PI / 2 },
      D: { axis: "y", layer: -LAYER, angle: Math.PI / 2 },
      R: { axis: "x", layer: LAYER, angle: -Math.PI / 2 },
      L: { axis: "x", layer: -LAYER, angle: Math.PI / 2 },
      F: { axis: "z", layer: LAYER, angle: -Math.PI / 2 },
      B: { axis: "z", layer: -LAYER, angle: Math.PI / 2 }
    }[face];

    return { ...spec, angle: spec.angle * turns };
  }

  layerCubies(axis, layer) {
    const target = layer * SPACING;
    return this.cubies.filter((cubie) => Math.abs(cubie.position[axis] - target) < 0.1);
  }

  snapCubies = (layer) => {
    for (const cubie of layer) {
      cubie.position.x = this.snap(cubie.position.x);
      cubie.position.y = this.snap(cubie.position.y);
      cubie.position.z = this.snap(cubie.position.z);
      cubie.quaternion.normalize();
    }
  };

  applyMoveImmediate(move) {
    const spec = this.moveSpec(move);
    const layer = this.layerCubies(spec.axis, spec.layer);
    this.applyPivotImmediate(this.root, layer, spec.axis, spec.angle, this.snapCubies);
  }

  async animateMove(move, durationMs) {
    const spec = this.moveSpec(move);
    const layer = this.layerCubies(spec.axis, spec.layer);
    await this.animatePivot(this.root, layer, spec.axis, spec.angle, durationMs, this.snapCubies);
  }

  snap(v) {
    return Math.round(v / SPACING) * SPACING;
  }
}
