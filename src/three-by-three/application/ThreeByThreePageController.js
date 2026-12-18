import { BaseSolverPageController } from "../../shared/application/BaseSolverPageController.js";
import { byId } from "../../shared/utils/dom-helpers.js";
import { getSavedSkin } from "../../shared/components/SkinSelector.js";
import { createCubeEngine } from "../domain/three-by-three-cube-engine.js";
import { LBL_3X3_STAGES, detectLblStage3x3 } from "../domain/three-by-three-lbl-stage.js";
import { ThreeByThreeCubeView } from "../infrastructure/three-by-three-cube-view.js";
import { ThreeByThreePageView } from "./ThreeByThreePageView.js";

export class ThreeByThreePageController extends BaseSolverPageController {
  constructor(doc = document) {
    super(doc, {
      size: 3,
      fastestKey: "solver.fastest3x3",
      initialStatusKey: "status.pleaseScramble"
    });
    this.engine = createCubeEngine();
    this.init();
  }

  createWorker() {
    return new Worker(new URL("./three-by-three-solver.worker.js", import.meta.url), { type: "module" });
  }

  createPageView(callbacks) {
    return new ThreeByThreePageView(this.doc, callbacks);
  }

  createCubeView() {
    return new ThreeByThreeCubeView({
      viewerEl: byId("viewer", this.doc),
      onStickerClick: (key) => this.onStickerClick(key),
      onSwipeMove: (moveToken) => this.handleSwipeTurn(moveToken),
      fpsCounterEl: byId("fpsCounter", this.doc),
      skin: getSavedSkin()
    });
  }

  parseScrambleMoves(text) {
    return this.engine.parseMoves(text);
  }

  generateRandomScrambleText() {
    return this.engine.makeRandomScramble(20);
  }

  detectLblStage(stickerState) {
    return detectLblStage3x3(stickerState, this.engine);
  }

  getLblStageMetaList() {
    return LBL_3X3_STAGES;
  }

  isCurrentStateSolvableAndUnsolved() {
    const decoded = this.engine.decodeCubeFromStickers(this.view.getCurrentStickerState());
    return decoded.ok && decoded.state.some((c, i) => c !== this.engine.SOLVED_FACELETS[i]);
  }

  getCanonicalSlotKeys() {
    const keys = [];
    for (const face of this.engine.FACE_ORDER) {
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3; col += 1) {
          let x = 0;
          let y = 0;
          let z = 0;
          if (face === "U") { x = col - 1; y = 1; z = row - 1; }
          else if (face === "R") { x = 1; y = 1 - row; z = 1 - col; }
          else if (face === "F") { x = col - 1; y = 1 - row; z = 1; }
          else if (face === "D") { x = col - 1; y = -1; z = 1 - row; }
          else if (face === "L") { x = -1; y = 1 - row; z = col - 1; }
          else { x = 1 - col; y = 1 - row; z = -1; }
          keys.push(`${x},${y},${z}_${face}`);
        }
      }
    }
    return keys;
  }

  prepareSolvePayload() {
    if (this.cubeSource === "manual") {
      this.stickerState = this.view.getCurrentStickerState();
      const decoded = this.engine.decodeCubeFromStickers(this.stickerState);
      if (!decoded.ok) {
        return { ok: false, error: decoded };
      }
      this.initialStickerState = new Map(this.stickerState);
      this.scrambleMoves = [];
      return {
        ok: true,
        payload: {
          type: "solve",
          payload: { scrambleState: decoded.state, method: this.solverMethod }
        }
      };
    }

    const parsed = this.engine.parseMoves(this.pageView.getScrambleInputValue());
    if (!parsed.ok) {
      return { ok: false, error: parsed };
    }
    this.scrambleMoves = parsed.moves;
    this.view.resetToSolved();
    for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.initialStickerState = new Map(this.stickerState);
    const scrambleState = this.engine.applyMovesToSolvedFacelets(this.scrambleMoves);
    return {
      ok: true,
      payload: {
        type: "solve",
        payload: { scrambleState, method: this.solverMethod }
      }
    };
  }
}

export default ThreeByThreePageController;
