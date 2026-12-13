import { CORNERS, FACE_ORDER, FACE_STYLE, POS_FACES } from "../config/two-by-two-constants.js";
import { cubieToStickerState, decodeCubeFromStickers, makeSolvedStickerState } from "../domain/two-by-two-cube-state.js";
import { applyMoveCOMulti, applyMoveCPMulti } from "../domain/two-by-two-moves.js";
import { generateRandomSolvableState } from "../domain/two-by-two-solver-service.js";
import { CubeView } from "../infrastructure/two-by-two-cube-view.js";
import { TwoByTwoPageView } from "./TwoByTwoPageView.js";

import i18n from "../../i18n/i18n.js";
import { byId, bindPlaybackShortcuts } from "../../shared/utils/dom-helpers.js";
import { translateDomainError2x2 } from "../../shared/utils/error-helpers.js";
import { CameraScannerModal } from "../../shared/components/CameraScannerModal.js";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class TwoByTwoPageController {
  constructor(doc = document) {
    this.doc = doc;
    this.solverReady = false;

    // Solver Web Worker
    this.solverWorker = new Worker(new URL("./two-by-two-solver.worker.js", import.meta.url), { type: "module" });
    this.solverWorker.onmessage = this.handleWorkerMessage.bind(this);
    this.solverWorker.onerror = this.handleWorkerError.bind(this);

    this.solutionMoves = [];
    this.solutionPhases = [];
    this.currentStep = 0;
    this.initialStickerState = null;
    this.playbackCP = null;
    this.playbackCO = null;
    this.selectedFace = "U";
    this.currentMode = "edit";
    this.animationBusy = false;
    this.playing = false;
    this.solverMethod = "lbl";

    this.stickerState = makeSolvedStickerState();

    // i18n Initial setup
    i18n.init();

    // Setup UI components via View
    this.pageView = new TwoByTwoPageView(this.doc, {
      onModeChange: (mode) => { if (!this.animationBusy) this.setMode(mode); },
      onCameraScan: () => this.openCameraScanner(),
      onColorSelect: (colorKey) => { this.selectedFace = colorKey; },
      onRandomScramble: () => this.handleRandomScramble(),
      onFillSolved: () => this.handleFillSolved(),
      onClearColors: () => this.handleClearColors(),
      onSolverMethodChange: (method) => { if (!this.animationBusy) this.setSolverMethod(method); },
      onSolve: () => this.solveCurrentState(),
      onResetPlay: () => this.handleResetPlay(),
      onPlayPrev: () => this.playPrevStep(),
      onPlayNext: () => this.playOneStep(),
      onAutoPlayToggle: () => this.toggleAutoPlay(),
      onJumpToStep: (stepIdx) => this.jumpToStep(stepIdx),
      onResetView: () => this.view?.resetCameraView()
    });

    bindPlaybackShortcuts(this.doc, {
      onPrev: () => this.playPrevStep(),
      onNext: () => this.playOneStep(),
      onAutoToggle: () => this.toggleAutoPlay(),
      isSolveMode: () => this.currentMode === "solve" && this.solutionMoves.length > 0
    });

    // Setup 3D Cube View
    this.view = new CubeView({
      viewerEl: byId("viewer", this.doc),
      corners: CORNERS,
      posFaces: POS_FACES,
      onStickerClick: (key) => this.onStickerClick(key),
      fpsCounterEl: byId("fpsCounter", this.doc)
    });

    this.view.buildCubeFromState(this.stickerState);
    this.bootstrapSolver();

    i18n.updateDOM(this.doc);
  }

  bootstrapSolver() {
    this.pageView.statusBar.setStatus("status.initializing");
    const debug = new URLSearchParams(window.location.search).has("debug");
    this.solverWorker.postMessage({ type: "init", payload: { debug } });
  }

  handleWorkerMessage(e) {
    const { type, result } = e.data;
    if (type === "init_done") {
      this.solverReady = true;
      this.pageView.statusBar.setStatus("status.initializingDone");
    } else if (type === "solve_done") {
      this.animationBusy = false;
      this.handleSolveResult(result);
    }
  }

  onStickerClick(key) {
    if (this.animationBusy || this.currentMode !== "edit") return;
    this.stickerState.set(key, this.selectedFace);
    this.view.setSingleSticker(key, this.selectedFace);
    this.view.clearHighlights();
    this.clearSolutionView();
  }

  setMode(mode) {
    this.currentMode = mode;
    this.stopAuto();

    const hasSolution = this.solutionMoves && this.solutionMoves.length > 0;
    this.pageView.setMode(mode, hasSolution);

    if (mode === "solve") {
      this.view.resetRootRotation();
      if (!hasSolution) {
        this.pageView.statusBar.setStatus("status.solveReady");
      }
    }
  }

  handleWorkerError(error) {
    this.animationBusy = false;
    this.updateControlsState();
    this.clearSolutionView();
    const msg = error?.message || "Worker error";
    this.pageView.statusBar.setStatus("status.solverErrorGeneric", { msg }, "error");
  }

  setSolverMethod(method) {
    this.solverMethod = method;
    this.clearSolutionView();
    const methodText = i18n.t(method === "lbl" ? "solver.lbl" : "solver.fastest2x2");
    this.pageView.statusBar.setRawText(i18n.t("status.initializingDone") + ` (${methodText})`);
  }

  handleRandomScramble() {
    if (this.animationBusy) return;
    if (!this.solverReady) {
      this.pageView.statusBar.setStatus("status.solverError", {}, "error");
      return;
    }
    const example = generateRandomSolvableState();
    this.stickerState = new Map(example.state);
    this.view.buildCubeFromState(this.stickerState);
    this.clearSolutionView();
    this.pageView.statusBar.setRawText(
      i18n.t("status.scrambleApplied", { n: example.scramble.length }) + `: ${example.scramble.join(" ")}`,
      "success"
    );
  }

  handleFillSolved() {
    if (this.animationBusy) return;
    this.stickerState = makeSolvedStickerState();
    this.view.buildCubeFromState(this.stickerState);
    this.clearSolutionView();
    this.pageView.statusBar.setStatus("status.manualSolveInfo", {}, "success");
  }

  handleClearColors() {
    if (this.animationBusy) return;
    const blank = new Map();
    for (const key of this.stickerState.keys()) blank.set(key, null);
    this.stickerState = blank;
    this.view.setStickerState(blank);
    this.clearSolutionView();
    this.pageView.statusBar.setStatus("status.clearedInfo", {}, "warning");
  }

  openCameraScanner() {
    if (this.animationBusy) return;
    const modal = new CameraScannerModal({
      doc: this.doc,
      size: 2,
      onApply: (scannedState) => {
        for (const [key, color] of scannedState.entries()) {
          this.stickerState.set(key, color);
        }
        this.view.buildCubeFromState(this.stickerState);
        this.view.clearHighlights();
        this.clearSolutionView();
        this.pageView.statusBar.setStatus("camera.appliedSuccess", {}, "success");
      }
    });
    modal.open();
  }

  solveCurrentState() {
    if (this.animationBusy) return;
    if (!this.solverReady) {
      this.pageView.statusBar.setStatus("status.solverError", {}, "error");
      return;
    }

    const decoded = decodeCubeFromStickers(this.stickerState);
    if (!decoded.ok) {
      const translatedMsg = translateDomainError2x2(decoded.message);
      this.pageView.statusBar.setRawText(translatedMsg, "error");
      if (decoded.twistedCorners && decoded.twistedCorners.length > 0) {
        this.view.highlightCorners(decoded.twistedCorners);
      }
      return;
    }

    this.view.clearHighlights();
    this._pendingDecoded = decoded;
    this.pageView.statusBar.setStatus("status.solving");
    this.animationBusy = true;
    this.updateControlsState();

    this.solverWorker.postMessage({
      type: "solve",
      payload: { cp: decoded.cp, co: decoded.co, method: this.solverMethod }
    });
  }

  handleSolveResult(result) {
    this.updateControlsState();

    if (!result.ok) {
      const translatedMsg = translateDomainError2x2(result.message);
      this.pageView.statusBar.setRawText(translatedMsg, "error");
      return;
    }

    this.solutionMoves = [];
    this.solutionPhases = [];
    let oldIdx = 0;
    let newIdx = 0;
    let currentPhase = 0;
    const resultPhases = result.phases || [];

    for (const moveId of result.moves) {
      if (currentPhase < resultPhases.length && resultPhases[currentPhase].startIdx === oldIdx) {
        this.solutionPhases.push({ name: resultPhases[currentPhase].name, startIdx: newIdx });
        currentPhase++;
      }
      // Expand double moves into two single moves for animation playback
      if (moveId % 3 === 1) {
        const half = moveId - 1;
        this.solutionMoves.push(half, half);
        newIdx += 2;
      } else {
        this.solutionMoves.push(moveId);
        newIdx += 1;
      }
      oldIdx++;
    }

    if (currentPhase < resultPhases.length && resultPhases[currentPhase].startIdx === oldIdx) {
      this.solutionPhases.push({ name: resultPhases[currentPhase].name, startIdx: newIdx });
    }

    for (let i = 0; i < this.solutionPhases.length; i++) {
      this.solutionPhases[i].endIdx = (i < this.solutionPhases.length - 1) ? this.solutionPhases[i + 1].startIdx : newIdx;
    }

    this.currentStep = 0;
    this.initialStickerState = new Map(this.stickerState);
    this.playbackCP = this._pendingDecoded.cp.slice();
    this.playbackCO = this._pendingDecoded.co.slice();

    this.pageView.updateSolutionSteps(this.solutionMoves, this.solutionPhases, this.currentStep);
    if (this.currentMode !== "solve") {
      this.setMode("solve");
    }
    if (window.innerWidth < 768) {
      this.pageView.setPanelCollapsed(true);
    }
    this.updateControlsState();

    if (this.solutionMoves.length === 0) {
      this.pageView.statusBar.setStatus("status.solvedAlready", {}, "success");
    } else {
      const solverKey = this.solverMethod === "lbl" ? "status.solveDoneLBL" : "status.solveDoneOptimal";
      this.pageView.statusBar.setStatus(solverKey, { n: this.solutionMoves.length }, "success");
    }
  }

  clearSolutionView() {
    this.stopAuto();
    this.view?.clearHighlights();
    this.solutionMoves = [];
    this.solutionPhases = [];
    this.currentStep = 0;
    this.initialStickerState = null;
    this.playbackCP = null;
    this.playbackCO = null;
    
    this.pageView.hideSolutionView();
    this.updateControlsState();
  }

  updateControlsState() {
    const hasSolution = this.solutionMoves.length > 0;
    this.pageView.updateControlsState(this.animationBusy, hasSolution, this.playing, this.currentStep);
  }

  async handleResetPlay() {
    if (!this.initialStickerState || this.animationBusy) return;
    this.stopAuto();
    this.animationBusy = true;
    this.updateControlsState();

    this.stickerState = new Map(this.initialStickerState);
    this.view.buildCubeFromState(this.stickerState);

    const decoded = decodeCubeFromStickers(this.stickerState);
    if (decoded.ok) {
      this.playbackCP = decoded.cp.slice();
      this.playbackCO = decoded.co.slice();
    } else {
      this.playbackCP = null;
      this.playbackCO = null;
    }

    this.currentStep = 0;
    this.pageView.updateCurrentStep(this.currentStep);
    
    this.animationBusy = false;
    this.updateControlsState();
    this.pageView.statusBar.setStatus("status.backToStart", {}, "success");
  }

  async playPrevStep() {
    if (this.animationBusy || this.currentStep <= 0) return;
    this.stopAuto();
    this.animationBusy = true;
    this.updateControlsState();

    this.currentStep -= 1;
    const moveId = this.solutionMoves[this.currentStep];
    // Invert the move
    const inverseMoveId = moveId % 3 === 0 ? moveId + 2 : (moveId % 3 === 2 ? moveId - 2 : moveId);
    
    await this.view.animateMove(inverseMoveId, 270);
    
    // Sync internal state and rebuild view to snap stickers correctly
    this.syncPlaybackState(this.currentStep);
    this.view.buildCubeFromState(this.stickerState);

    this.pageView.updateCurrentStep(this.currentStep);

    if (this.currentStep === 0) {
      this.pageView.statusBar.setStatus("status.backToStart", {}, "success");
    } else {
      this.pageView.statusBar.setStatus("status.backStep", { current: this.currentStep, total: this.solutionMoves.length });
    }

    this.animationBusy = false;
    this.updateControlsState();
  }

  async jumpToStep(targetStep) {
    if (this.animationBusy || targetStep === this.currentStep) return;
    this.stopAuto();
    this.animationBusy = true;
    this.updateControlsState();

    this.view.buildCubeFromState(this.initialStickerState);
    for (let i = 0; i < targetStep; i++) {
      this.view.applyMoveImmediate(this.solutionMoves[i]);
    }

    this.currentStep = targetStep;
    this.pageView.updateCurrentStep(this.currentStep);

    // Sync internal state
    this.syncPlaybackState(targetStep);

    if (this.currentStep === 0) {
      this.pageView.statusBar.setStatus("status.backToStart", {}, "success");
    } else if (this.currentStep >= this.solutionMoves.length) {
      this.pageView.statusBar.setStatus("status.solvedComplete", {}, "success");
    } else {
      this.pageView.statusBar.setStatus("status.forwardStep", { current: this.currentStep, total: this.solutionMoves.length });
    }

    this.animationBusy = false;
    this.updateControlsState();
  }

  syncPlaybackState(step) {
    if (!this._pendingDecoded) return;
    let cp = this._pendingDecoded.cp.slice();
    let co = this._pendingDecoded.co.slice();
    for (let i = 0; i < step; i++) {
      const move = this.solutionMoves[i];
      const face = Math.floor(move / 3);
      const turns = (move % 3) + 1;
      cp = applyMoveCPMulti(cp, face, turns);
      co = applyMoveCOMulti(co, face, turns);
    }
    this.playbackCP = cp;
    this.playbackCO = co;
    this.stickerState = cubieToStickerState(cp, co);
  }

  async playOneStep() {
    if (this.animationBusy || this.currentStep >= this.solutionMoves.length) return;
    if (!this.playbackCP || !this.playbackCO) {
      this.pageView.statusBar.setStatus("status.notScrambled", {}, "error");
      return;
    }

    this.animationBusy = true;
    this.updateControlsState();

    const move = this.solutionMoves[this.currentStep];
    await this.view.animateMove(move, 290);

    const face = Math.floor(move / 3);
    const turns = (move % 3) + 1;
    this.playbackCP = applyMoveCPMulti(this.playbackCP, face, turns);
    this.playbackCO = applyMoveCOMulti(this.playbackCO, face, turns);

    this.stickerState = cubieToStickerState(this.playbackCP, this.playbackCO);
    this.view.buildCubeFromState(this.stickerState);

    this.currentStep += 1;
    this.pageView.updateCurrentStep(this.currentStep);

    if (this.currentStep >= this.solutionMoves.length) {
      this.pageView.statusBar.setStatus("status.solvedComplete", {}, "success");
      this.stopAuto();
    } else {
      this.pageView.statusBar.setStatus("status.stepDescription", { current: this.currentStep, total: this.solutionMoves.length });
    }

    this.animationBusy = false;
    this.updateControlsState();
  }

  async toggleAutoPlay() {
    if (this.animationBusy) return;
    if (!this.playing) {
      this.playing = true;
      this.updateControlsState();
      
      while (this.playing && this.currentStep < this.solutionMoves.length) {
        await this.playOneStep();
        if (!this.playing) break;
        await wait(220);
      }
      
      this.playing = false;
      this.updateControlsState();
      return;
    }

    this.stopAuto();
  }

  stopAuto() {
    this.playing = false;
    this.updateControlsState();
  }
}
export default TwoByTwoPageController;
