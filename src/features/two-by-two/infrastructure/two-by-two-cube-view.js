import * as THREE from "three";
import { LAYER_COORD, MOVE_FACE } from "../domain/two-by-two-constants.js";
import { makeSolvedStickerState } from "../domain/two-by-two-cube-state.js";
import { moveTokenToId } from "../domain/two-by-two-moves.js";
import { BaseCubeView, normalToWorldFace, snapQuaternionToRightAngles } from "../../../core/infrastructure/base-cube-view.js";
import {
  CUBE_STICKER_HEX,
  SKIN_CONFIG,
  createBeveledStickerGeometry,
  createCoreBodyMaterial,
  createRoundedCubieGeometry,
  createStickerMaterials
} from "../../../core/infrastructure/cube-visuals.js";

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

const COORD_TO_CORNER = Object.fromEntries(
  Object.entries(CUBE_COORDS).map(([name, [x, y, z]]) => [`${x},${y},${z}`, name])
);

export class CubeView extends BaseCubeView {
  constructor({ viewerEl, corners, posFaces, onStickerClick, onSwipeMove, fpsCounterEl, skin = "classic" }) {
    super({
      viewerEl,
      onStickerClick,
      onSwipeMove,
      fpsCounterEl,
      cameraPos: [3.8, 3.2, 4.3],
      minDistance: 2.8,
      maxDistance: 9,
      shadowY: -1.45,
      shadowSize: 3.6,
      guideRadius: 1.78,
      labelDistance: 1.78,
      layerSpacing: LAYER_COORD
    });
    this.corners = corners;
    this.posFaces = posFaces;
    this._skin = SKIN_CONFIG[skin] ? skin : "classic";

    this.cubeRoot = new THREE.Group();
    this.scene.add(this.cubeRoot);
    this.cubies = [];
    this.stickerMeshByKey = new Map();

    const cfg = SKIN_CONFIG[this._skin];
    this.cubieBox = createRoundedCubieGeometry(cfg.cubieSize2, cfg.cubieRadius, 2);
    this.stickerGeo = createBeveledStickerGeometry(cfg.stickerSize2, cfg.stickerRadius, cfg.stickerDepth);
    this.stickerMaterials = createStickerMaterials(this._skin);

    this.render();
  }

  getHighlightableCorners() {
    return this.cubies.map((c) => {
      const rx = Math.round(c.mesh.position.x / LAYER_COORD);
      const ry = Math.round(c.mesh.position.y / LAYER_COORD);
      const rz = Math.round(c.mesh.position.z / LAYER_COORD);
      return {
        cornerName: COORD_TO_CORNER[`${rx},${ry},${rz}`] || c.corner,
        bodyMat: c.bodyMat
      };
    });
  }

  buildCubeFromState(stickerState) {
    if (this.cubies.length === 8) {
      this.clearHighlights();
      this.resetCubieTransforms();
      this.setStickerState(stickerState);
      return;
    }

    this.clearHighlights();
    this.cubies.forEach((c) => this.cubeRoot.remove(c.mesh));
    this.cubies = [];
    this.stickerMeshes = [];
    this.stickerMeshByKey.clear();

    const offset = SKIN_CONFIG[this._skin].offset2;

    for (const corner of this.corners) {
      const [rx, ry, rz] = CUBE_COORDS[corner];
      const x = rx * LAYER_COORD;
      const y = ry * LAYER_COORD;
      const z = rz * LAYER_COORD;

      const group = new THREE.Group();
      group.position.set(x, y, z);
      group.userData.defaultPosition = new THREE.Vector3(x, y, z);

      const bodyMat = createCoreBodyMaterial(this._skin);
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
        this.orientSticker(sticker, face, offset);
        sticker.userData.key = key;
        sticker.userData.localFace = face;
        sticker.userData.colorFace = faceLetter;
        group.add(sticker);
        this.stickerMeshes.push(sticker);
        this.stickerMeshByKey.set(key, sticker);
      }

      this.cubies.push({ mesh: group, bodyMesh, bodyMat, corner });
      this.cubeRoot.add(group);
    }
    this.render();
  }

  getSlotKeyForSticker(sticker) {
    const group = sticker?.parent;
    if (!group) return null;
    const rx = Math.round(group.position.x / LAYER_COORD);
    const ry = Math.round(group.position.y / LAYER_COORD);
    const rz = Math.round(group.position.z / LAYER_COORD);
    const corner = COORD_TO_CORNER[`${rx},${ry},${rz}`];
    if (!corner) return null;
    const localQuat = group.quaternion.clone().multiply(sticker.quaternion);
    const worldFace = normalToWorldFace(new THREE.Vector3(0, 0, 1).applyQuaternion(localQuat));
    return `${corner}_${worldFace}`;
  }

  getCurrentStickerState() {
    const state = new Map();
    for (const sticker of this.stickerMeshes) {
      const slotKey = this.getSlotKeyForSticker(sticker);
      if (slotKey) {
        state.set(slotKey, sticker.userData.colorFace ?? null);
      }
    }
    return state;
  }

  setSkin(skin) {
    const next = SKIN_CONFIG[skin] ? skin : "classic";
    if (this._skin === next) return;
    this._skin = next;
    const cfg = SKIN_CONFIG[next];

    const oldCubieBox = this.cubieBox;
    const oldStickerGeo = this.stickerGeo;
    const oldBodyMats = this.cubies.map((c) => c.bodyMat);
    const oldStickerMats = Object.values(this.stickerMaterials);

    this.cubieBox = createRoundedCubieGeometry(cfg.cubieSize2, cfg.cubieRadius, 2);
    this.stickerGeo = createBeveledStickerGeometry(cfg.stickerSize2, cfg.stickerRadius, cfg.stickerDepth);
    this.stickerMaterials = createStickerMaterials(next);

    for (const c of this.cubies) {
      c.bodyMesh.geometry = this.cubieBox;
      c.bodyMat = createCoreBodyMaterial(next);
      c.bodyMesh.material = c.bodyMat;
    }

    for (const sticker of this.stickerMeshes) {
      sticker.geometry = this.stickerGeo;
      this.orientSticker(sticker, sticker.userData.localFace, cfg.offset2);
      sticker.material = this.stickerMaterials[sticker.userData.colorFace ?? null];
    }

    oldCubieBox.dispose();
    oldStickerGeo.dispose();
    oldBodyMats.forEach((m) => m.dispose());
    oldStickerMats.forEach((m) => m.dispose());

    this.render();
  }

  setStickerState(state) {
    this._stopCelebration();
    this._stopWaveRipple();
    for (const sticker of this.stickerMeshes) {
      const slotKey = this.getSlotKeyForSticker(sticker);
      const faceLetter = state.get(slotKey) ?? null;
      sticker.userData.colorFace = faceLetter;
      sticker.material = this.stickerMaterials[faceLetter];
    }
    this.render();
  }

  setSingleSticker(slotKey, faceLetter) {
    this._stopCelebration();
    this._stopWaveRipple();
    let target = null;
    for (const sticker of this.stickerMeshes) {
      if (this.getSlotKeyForSticker(sticker) === slotKey) {
        target = sticker;
        break;
      }
    }
    if (!target) target = this.stickerMeshByKey.get(slotKey);
    if (target) {
      target.userData.colorFace = faceLetter ?? null;
      target.material = this.stickerMaterials[faceLetter ?? null];
      this.popSticker(target, faceLetter ? CUBE_STICKER_HEX[faceLetter] : null);
      this.render();
    }
  }

  celebrateSolved() {
    this.playSolvedCelebration(this.cubeRoot, this.stickerMeshes);
  }

  triggerWaveRipple() {
    this.playWaveRipple(this.cubies.map((c) => c.mesh), this.cubeRoot);
  }

  runScrambleCascade(moves, finalStickerState, onTickSound) {
    this.resetToSolved();
    this.playScrambleCascade(moves, {
      getMoveSpec: (m) => {
        const s = this._getMoveSpec(m);
        return { axis: s.axis, layer: s.layerCoord / LAYER_COORD, angle: s.targetAngle };
      },
      rootGroup: this.cubeRoot,
      layerCubiesFn: (axis, layer) => {
        const target = layer * LAYER_COORD;
        return this.cubies
          .map((c) => c.mesh)
          .filter((m) => Math.abs(m.position[axis] - target) < 0.1);
      },
      snapFn: this._snapLayer,
      onTickSound,
      applyFinalStateSync: () => {
        this.resetCubieTransforms();
        this.setStickerState(finalStickerState);
      }
    });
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

  resetToSolved() {
    this._stopCelebration();
    this._stopWaveRipple();
    this.flushScrambleCascade();
    this.clearHighlights();
    this.resetRootRotation();
    if (this.cubies.length === 8) {
      this.resetCubieTransforms();
      this.setStickerState(makeSolvedStickerState());
    } else {
      this.buildCubeFromState(makeSolvedStickerState());
    }
  }

  _getMoveSpec(move) {
    const moveId = typeof move === "number" ? move : moveTokenToId(move);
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

    return { axis: spec.axis, layerCoord: spec.layer, targetAngle: spec.angle * turns, layer };
  }

  showGuideForMove(moveId) {
    if (moveId === null || moveId === undefined) {
      this.hideMoveGuide();
      return;
    }
    const spec = this._getMoveSpec(moveId);
    this.showMoveGuide({
      axis: spec.axis,
      layerCoord: spec.layerCoord,
      angle: spec.targetAngle
    });
  }

  _snapLayer = (layer) => {
    for (const m of layer) {
      m.position.x = this.snapLayerCoord(m.position.x);
      m.position.y = this.snapLayerCoord(m.position.y);
      m.position.z = this.snapLayerCoord(m.position.z);
      snapQuaternionToRightAngles(m.quaternion);
    }
  };

  applyMoveImmediate(moveId) {
    this.stopTransientEffects();
    const { axis, targetAngle, layer } = this._getMoveSpec(moveId);
    this.applyPivotImmediate(this.cubeRoot, layer, axis, targetAngle, this._snapLayer);
  }

  async animateMove(moveId, durationMs, options) {
    this.stopTransientEffects();
    const { axis, targetAngle, layer } = this._getMoveSpec(moveId);
    await this.animatePivot(this.cubeRoot, layer, axis, targetAngle, durationMs, this._snapLayer, options);
  }

  snapLayerCoord(v) {
    return Math.round(v / LAYER_COORD) * LAYER_COORD;
  }
}
