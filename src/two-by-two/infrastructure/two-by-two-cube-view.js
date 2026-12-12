import * as THREE from "three";
import { FACE_STYLE, LAYER_COORD, MOVE_FACE } from "../config/two-by-two-constants.js";
import { BaseCubeView } from "../../shared/infrastructure/base-cube-view.js";

const CUBE_COORDS = {
  URF: [1, 1, 1],
  UFL: [-1, 1, 1],
  ULB: [-1, 1, -1],
  UBR: [1, 1, -1],
  DFR: [1, -1, 1],
  DLF: [-1, -1, 1],
  DBL: [-1, -1, -1],
  DRB: [1, -1, -1]
};

export class CubeView extends BaseCubeView {
  constructor({ viewerEl, corners, posFaces, onStickerClick, fpsCounterEl }) {
    super({
      viewerEl,
      onStickerClick,
      fpsCounterEl,
      cameraPos: [3.8, 3.2, 4.3],
      minDistance: 2.8,
      maxDistance: 9
    });
    this.corners = corners;
    this.posFaces = posFaces;

    this.cubeRoot = new THREE.Group();
    this.scene.add(this.cubeRoot);
    this.cubies = [];
    this.stickerMeshByKey = new Map();

    this.cubieBox = new THREE.BoxGeometry(0.98, 0.98, 0.98);
    this.stickerGeo = new THREE.PlaneGeometry(0.8, 0.8);
    this.stickerMaterials = this.createStickerMaterials();

    this.render();
  }

  createStickerMaterials() {
    return {
      null: new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.7, metalness: 0.0 }),
      U: new THREE.MeshStandardMaterial({ color: FACE_STYLE.U.color, roughness: 0.65, metalness: 0.0 }),
      R: new THREE.MeshStandardMaterial({ color: FACE_STYLE.R.color, roughness: 0.65, metalness: 0.0 }),
      F: new THREE.MeshStandardMaterial({ color: FACE_STYLE.F.color, roughness: 0.65, metalness: 0.0 }),
      D: new THREE.MeshStandardMaterial({ color: FACE_STYLE.D.color, roughness: 0.65, metalness: 0.0 }),
      L: new THREE.MeshStandardMaterial({ color: FACE_STYLE.L.color, roughness: 0.65, metalness: 0.0 }),
      B: new THREE.MeshStandardMaterial({ color: FACE_STYLE.B.color, roughness: 0.65, metalness: 0.0 })
    };
  }

  getHighlightableCorners() {
    return this.cubies.map((c) => ({ cornerName: c.corner, bodyMat: c.bodyMat }));
  }

  buildCubeFromState(stickerState) {
    if (this.cubies.length === 8) {
      this.clearHighlights();
      this.setStickerState(stickerState);
      this.resetCubieTransforms();
      return;
    }

    this.clearHighlights();
    this.cubies.forEach((c) => this.cubeRoot.remove(c.mesh));
    this.cubies = [];
    this.stickerMeshes = [];
    this.stickerMeshByKey.clear();

    for (const corner of this.corners) {
      const [rx, ry, rz] = CUBE_COORDS[corner];
      const x = rx * LAYER_COORD;
      const y = ry * LAYER_COORD;
      const z = rz * LAYER_COORD;

      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.userData.defaultPosition = new THREE.Vector3(x, y, z);

      // Each cubie gets its own body material so it can be highlighted independently
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.8, metalness: 0.0 });
      const bodyMesh = new THREE.Mesh(this.cubieBox, bodyMat);
      group.add(bodyMesh);

      const faces = [];
      if (ry === 1) faces.push("U");
      if (ry === -1) faces.push("D");
      if (rx === 1) faces.push("R");
      if (rx === -1) faces.push("L");
      if (rz === 1) faces.push("F");
      if (rz === -1) faces.push("B");

      for (const face of faces) {
        const key = `${corner}_${face}`;
        const faceLetter = stickerState.get(key) ?? null;
        const sticker = new THREE.Mesh(this.stickerGeo, this.stickerMaterials[faceLetter]);
        this.orientSticker(sticker, face, 0.495);
        sticker.userData.key = key;
        group.add(sticker);
        this.stickerMeshes.push(sticker);
        this.stickerMeshByKey.set(key, sticker);
      }

      this.cubies.push({ mesh: group, bodyMesh, bodyMat, corner });
      this.cubeRoot.add(group);
    }
    this.render();
  }

  setStickerState(state) {
    for (const [key, sticker] of this.stickerMeshByKey.entries()) {
      const faceLetter = state.get(key) ?? null;
      sticker.material = this.stickerMaterials[faceLetter];
    }
    this.render();
  }

  setSingleSticker(key, faceLetter) {
    const sticker = this.stickerMeshByKey.get(key);
    if (sticker) {
      sticker.material = this.stickerMaterials[faceLetter ?? null];
      this.render();
    }
  }

  resetCubieTransforms() {
    for (const c of this.cubies) {
      c.mesh.position.copy(c.mesh.userData.defaultPosition);
      c.mesh.rotation.set(0, 0, 0);
      c.mesh.quaternion.set(0, 0, 0, 1);
    }
    this.render();
  }

  resetRootRotation() {
    this.cubeRoot.rotation.set(0, 0, 0);
    this.render();
  }

  _getMoveSpec(moveId) {
    const face = MOVE_FACE[Math.floor(moveId / 3)];
    const turns = moveId % 3 === 0 ? 1 : moveId % 3 === 1 ? 2 : -1;
    const spec = {
      U: { axis: "y", layer: LAYER_COORD, angle: -Math.PI / 2 },
      D: { axis: "y", layer: -LAYER_COORD, angle: Math.PI / 2 },
      R: { axis: "x", layer: LAYER_COORD, angle: -Math.PI / 2 },
      L: { axis: "x", layer: -LAYER_COORD, angle: Math.PI / 2 },
      F: { axis: "z", layer: LAYER_COORD, angle: -Math.PI / 2 },
      B: { axis: "z", layer: -LAYER_COORD, angle: Math.PI / 2 }
    }[face];

    const layer = this.cubies
      .map((c) => c.mesh)
      .filter((m) => Math.abs(m.position[spec.axis] - spec.layer) < 0.1);

    return { axis: spec.axis, targetAngle: spec.angle * turns, layer };
  }

  _snapLayer = (layer) => {
    for (const m of layer) {
      m.position.x = this.snapLayerCoord(m.position.x);
      m.position.y = this.snapLayerCoord(m.position.y);
      m.position.z = this.snapLayerCoord(m.position.z);
      m.quaternion.normalize();
    }
  };

  applyMoveImmediate(moveId) {
    const { axis, targetAngle, layer } = this._getMoveSpec(moveId);
    this.applyPivotImmediate(this.cubeRoot, layer, axis, targetAngle, this._snapLayer);
  }

  async animateMove(moveId, durationMs) {
    const { axis, targetAngle, layer } = this._getMoveSpec(moveId);
    await this.animatePivot(this.cubeRoot, layer, axis, targetAngle, durationMs, this._snapLayer);
  }

  snapLayerCoord(v) {
    return Math.round(v / LAYER_COORD) * LAYER_COORD;
  }
}
