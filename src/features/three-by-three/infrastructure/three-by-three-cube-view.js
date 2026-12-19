import * as THREE from "three";
import { LAYER, SPACING } from "../domain/three-by-three-constants.js";
import { BaseCubeView, normalToWorldFace, snapQuaternionToRightAngles } from "../../../core/infrastructure/base-cube-view.js";
import {
  CUBE_STICKER_HEX,
  SKIN_CONFIG,
  createBeveledStickerGeometry,
  createCoreBodyMaterial,
  createRoundedCubieGeometry,
  createStickerMaterials
} from "../../../core/infrastructure/cube-visuals.js";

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
  constructor({ viewerEl, onStickerClick, onSwipeMove, fpsCounterEl, skin = "classic" }) {
    super({
      viewerEl,
      onStickerClick,
      onSwipeMove,
      fpsCounterEl,
      cameraPos: [7, 6, 8],
      minDistance: 5,
      maxDistance: 15,
      shadowY: -2.05,
      shadowSize: 4.8,
      guideRadius: 2.45,
      labelDistance: 2.45,
      layerSpacing: SPACING
    });

    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.cubies = [];
    this.cornerCubies = [];
    this.bodyMeshes = [];
    this.stickerByKey = new Map();
    this._skin = SKIN_CONFIG[skin] ? skin : "classic";

    const cfg = SKIN_CONFIG[this._skin];
    this.bodyGeo = createRoundedCubieGeometry(cfg.cubieSize3, cfg.cubieRadius, 2);
    this.sharedBodyMat = createCoreBodyMaterial(this._skin);
    this.stickerGeo = createBeveledStickerGeometry(cfg.stickerSize3, cfg.stickerRadius, cfg.stickerDepth);
    this.stickerMaterials = createStickerMaterials(this._skin);

    this.buildSolvedCube();
    this.render();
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
    const offset = SKIN_CONFIG[this._skin].offset3;
    for (let x = -1; x <= 1; x += 1) {
      for (let y = -1; y <= 1; y += 1) {
        for (let z = -1; z <= 1; z += 1) {
          const group = new THREE.Group();
          group.position.set(x * SPACING, y * SPACING, z * SPACING);
          group.userData.defaultPos = group.position.clone();

          const isCorner = x !== 0 && y !== 0 && z !== 0;
          const bodyMat = isCorner
            ? createCoreBodyMaterial(this._skin)
            : this.sharedBodyMat;
          const bodyMesh = new THREE.Mesh(this.bodyGeo, bodyMat);
          group.add(bodyMesh);
          this.bodyMeshes.push(bodyMesh);
          if (isCorner) {
            this.cornerCubies.push({ group, bodyMat });
          }

          if (z === 1) this.addSticker(group, "F", x, y, z, offset);
          if (z === -1) this.addSticker(group, "B", x, y, z, offset);
          if (y === 1) this.addSticker(group, "U", x, y, z, offset);
          if (y === -1) this.addSticker(group, "D", x, y, z, offset);
          if (x === 1) this.addSticker(group, "R", x, y, z, offset);
          if (x === -1) this.addSticker(group, "L", x, y, z, offset);

          this.cubies.push(group);
          this.root.add(group);
        }
      }
    }
  }

  addSticker(group, face, x, y, z, offset) {
    const sticker = new THREE.Mesh(this.stickerGeo, this.stickerMaterials[face]);
    this.orientSticker(sticker, face, offset);

    const key = `${x},${y},${z}_${face}`;
    sticker.userData.key = key;
    sticker.userData.face = face;
    sticker.userData.localFace = face;
    sticker.userData.colorFace = face;
    group.add(sticker);
    this.stickerMeshes.push(sticker);
    this.stickerByKey.set(key, sticker);
  }

  getSlotKeyForSticker(sticker) {
    const group = sticker?.parent;
    if (!group) return null;
    const rx = Math.round(group.position.x / SPACING);
    const ry = Math.round(group.position.y / SPACING);
    const rz = Math.round(group.position.z / SPACING);
    const localQuat = group.quaternion.clone().multiply(sticker.quaternion);
    const worldFace = normalToWorldFace(new THREE.Vector3(0, 0, 1).applyQuaternion(localQuat));
    return `${rx},${ry},${rz}_${worldFace}`;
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

    const oldBodyGeo = this.bodyGeo;
    const oldStickerGeo = this.stickerGeo;
    const oldSharedBodyMat = this.sharedBodyMat;
    const oldCornerMats = this.cornerCubies.map((c) => c.bodyMat);
    const oldStickerMats = Object.values(this.stickerMaterials);

    this.bodyGeo = createRoundedCubieGeometry(cfg.cubieSize3, cfg.cubieRadius, 2);
    this.stickerGeo = createBeveledStickerGeometry(cfg.stickerSize3, cfg.stickerRadius, cfg.stickerDepth);
    this.sharedBodyMat = createCoreBodyMaterial(next);
    this.stickerMaterials = createStickerMaterials(next);

    for (const mesh of this.bodyMeshes) {
      mesh.geometry = this.bodyGeo;
      if (mesh.material === oldSharedBodyMat) {
        mesh.material = this.sharedBodyMat;
      }
    }
    for (const corner of this.cornerCubies) {
      corner.bodyMat = createCoreBodyMaterial(next);
      const bodyMesh = corner.group.children[0];
      if (bodyMesh) bodyMesh.material = corner.bodyMat;
    }

    for (const sticker of this.stickerMeshes) {
      sticker.geometry = this.stickerGeo;
      this.orientSticker(sticker, sticker.userData.localFace, cfg.offset3);
      sticker.material = this.stickerMaterials[sticker.userData.colorFace ?? null];
    }

    oldBodyGeo.dispose();
    oldStickerGeo.dispose();
    oldSharedBodyMat.dispose();
    oldCornerMats.forEach((m) => m.dispose());
    oldStickerMats.forEach((m) => m.dispose());

    this.render();
  }

  setStickerFace(slotKey, face) {
    this._stopCelebration();
    this._stopWaveRipple();
    let target = null;
    for (const sticker of this.stickerMeshes) {
      if (this.getSlotKeyForSticker(sticker) === slotKey) {
        target = sticker;
        break;
      }
    }
    if (!target) target = this.stickerByKey.get(slotKey);
    if (!target) return;
    target.userData.colorFace = face ?? null;
    target.material = this.stickerMaterials[face ?? null];
    this.popSticker(target, face ? CUBE_STICKER_HEX[face] : null);
    this.render();
  }

  setStickerState(stickerState) {
    this._stopCelebration();
    this._stopWaveRipple();
    for (const sticker of this.stickerMeshes) {
      const slotKey = this.getSlotKeyForSticker(sticker);
      const face = stickerState.get(slotKey);
      sticker.userData.colorFace = face ?? null;
      sticker.material = this.stickerMaterials[face ?? null];
    }
    this.render();
  }

  resetToSolved() {
    this._stopCelebration();
    this._stopWaveRipple();
    this.flushScrambleCascade();
    this.clearHighlights();
    this.root.position.set(0, 0, 0);
    this.root.rotation.set(0, 0, 0);
    this.root.scale.set(1, 1, 1);
    for (const cubie of this.cubies) {
      cubie.position.copy(cubie.userData.defaultPos);
      cubie.rotation.set(0, 0, 0);
      cubie.quaternion.set(0, 0, 0, 1);
    }
    for (const sticker of this.stickerMeshes) {
      const face = sticker.userData.face;
      sticker.userData.colorFace = face;
      sticker.material = this.stickerMaterials[face];
    }
    this.render();
  }

  celebrateSolved() {
    this.playSolvedCelebration(this.root, this.stickerMeshes);
  }

  triggerWaveRipple() {
    this.playWaveRipple(this.cubies, this.root);
  }

  runScrambleCascade(moves, finalStickerState, onTickSound) {
    this.resetToSolved();
    this.playScrambleCascade(moves, {
      getMoveSpec: (m) => this.moveSpec(m),
      rootGroup: this.root,
      layerCubiesFn: (axis, layer) => this.layerCubies(axis, layer),
      snapFn: this.snapCubies,
      onTickSound,
      applyFinalStateSync: () => {
        for (const cubie of this.cubies) {
          cubie.position.copy(cubie.userData.defaultPos);
          cubie.rotation.set(0, 0, 0);
          cubie.quaternion.set(0, 0, 0, 1);
        }
        this.setStickerState(finalStickerState);
      }
    });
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

  showGuideForMove(move) {
    if (!move) {
      this.hideMoveGuide();
      return;
    }
    const spec = this.moveSpec(move);
    this.showMoveGuide({
      axis: spec.axis,
      layerCoord: spec.layer * SPACING,
      angle: spec.angle
    });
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
      snapQuaternionToRightAngles(cubie.quaternion);
    }
  };

  applyMoveImmediate(move) {
    this.stopTransientEffects();
    const spec = this.moveSpec(move);
    const layer = this.layerCubies(spec.axis, spec.layer);
    this.applyPivotImmediate(this.root, layer, spec.axis, spec.angle, this.snapCubies);
  }

  async animateMove(move, durationMs, options) {
    this.stopTransientEffects();
    const spec = this.moveSpec(move);
    const layer = this.layerCubies(spec.axis, spec.layer);
    await this.animatePivot(this.root, layer, spec.axis, spec.angle, durationMs, this.snapCubies, options);
  }

  snap(v) {
    return Math.round(v / SPACING) * SPACING;
  }
}
