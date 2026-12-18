import { BaseSolverPageController } from "../../shared/application/BaseSolverPageController.js";
import { byId } from "../../shared/utils/dom-helpers.js";
import { getSavedSkin } from "../../shared/components/SkinSelector.js";
import { CORNERS, POS_FACES } from "../config/two-by-two-constants.js";
import { decodeCubeFromStickers, makeSolvedStickerState } from "../domain/two-by-two-cube-state.js";
import { LBL_2X2_STAGES, detectLblStage2x2 } from "../domain/two-by-two-lbl-stage.js";
import { applyMoveTokens2x2, parseMoves2x2 } from "../domain/two-by-two-moves.js";
import { generateRandomSolvableState } from "../domain/two-by-two-solver-service.js";
import { CubeView } from "../infrastructure/two-by-two-cube-view.js";
import { TwoByTwoPageView } from "./TwoByTwoPageView.js";

export class TwoByTwoPageController extends BaseSolverPageController {
  constructor(doc = document) {
    super(doc, {
      size: 2,
      fastestKey: "solver.fastest2x2",
      initialStatusKey: "status.initializing"
    });
    this.solverReady = false;
    this.init();
  }

  createWorker() {
    return new Worker(new URL("./two-by-two-solver.worker.js", import.meta.url), { type: "module" });
  }

  createPageView(callbacks) {
    return new TwoByTwoPageView(this.doc, callbacks);
  }

  createCubeView() {
    const view = new CubeView({
      viewerEl: byId("viewer", this.doc),
      corners: CORNERS,
      posFaces: POS_FACES,
      onStickerClick: (key) => this.onStickerClick(key),
      onSwipeMove: (moveToken) => this.handleSwipeTurn(moveToken),
      fpsCounterEl: byId("fpsCounter", this.doc),
      skin: getSavedSkin()
    });
    view.buildCubeFromState(makeSolvedStickerState());
    return view;
  }

  bootstrapWorker() {
    this.pageView.statusBar.setStatus("status.initializing");
    const debug = new URLSearchParams(window.location.search).has("debug");
    this.solverWorker.postMessage({ type: "init", payload: { debug } });
  }

  onWorkerInitDone() {
    this.solverReady = true;
    // Preserve scramble/shared status message if URL preloaded a state
    if (!this.scrambleMoves.length && this.cubeSource === "manual" && this.solutionMoves.length === 0) {
      const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      if (!params?.get("state")) {
        this.pageView.statusBar.setStatus("status.initializingDone");
      }
    }
  }

  isSolverReady() {
    return this.solverReady;
  }

  parseScrambleMoves(text) {
    return parseMoves2x2(text);
  }

  generateRandomScrambleText() {
    const example = generateRandomSolvableState();
    return example.scramble.join(" ");
  }

  detectLblStage(stickerState) {
    return detectLblStage2x2(stickerState);
  }

  getLblStageMetaList() {
    return LBL_2X2_STAGES;
  }

  isCurrentStateSolvableAndUnsolved() {
    const decoded = decodeCubeFromStickers(this.view.getCurrentStickerState());
    return decoded.ok && (decoded.cp.some((v, i) => v !== i) || decoded.co.some((v) => v !== 0));
  }

  getCanonicalSlotKeys() {
    const keys = [];
    for (const corner of CORNERS) {
      for (const face of POS_FACES[corner]) {
        keys.push(`${corner}_${face}`);
      }
    }
    return keys;
  }

  setMode(mode) {
    super.setMode(mode);
    if (mode === "solve") {
      this.view?.resetRootRotation();
    }
  }

  prepareSolvePayload() {
    if (this.cubeSource === "manual") {
      this.stickerState = this.view.getCurrentStickerState();
      const decoded = decodeCubeFromStickers(this.stickerState);
      if (!decoded.ok) {
        return { ok: false, error: decoded };
      }
      this.initialStickerState = new Map(this.stickerState);
      this.scrambleMoves = [];
      return {
        ok: true,
        payload: {
          type: "solve",
          payload: { cp: decoded.cp, co: decoded.co, method: this.solverMethod }
        }
      };
    }

    const parsed = parseMoves2x2(this.pageView.getScrambleInputValue());
    if (!parsed.ok) {
      return { ok: false, error: parsed };
    }
    this.scrambleMoves = parsed.moves;
    this.view.resetToSolved();
    for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.initialStickerState = new Map(this.stickerState);
    const { cp, co } = applyMoveTokens2x2(this.scrambleMoves);
    return {
      ok: true,
      payload: {
        type: "solve",
        payload: { cp, co, method: this.solverMethod }
      }
    };
  }
}

export default TwoByTwoPageController;
