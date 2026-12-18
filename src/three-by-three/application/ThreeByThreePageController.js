import { createCubeEngine } from "../domain/three-by-three-cube-engine.js";
import { LBL_3X3_STAGES, detectLblStage3x3 } from "../domain/three-by-three-lbl-stage.js";
import { ThreeByThreeCubeView } from "../infrastructure/three-by-three-cube-view.js";
import { ThreeByThreePageView } from "./ThreeByThreePageView.js";

import i18n from "../../i18n/i18n.js";
import { byId, bindPlaybackShortcuts } from "../../shared/utils/dom-helpers.js";
import { translateDomainError3x3 } from "../../shared/utils/error-helpers.js";
import { CameraScannerModal } from "../../shared/components/CameraScannerModal.js";
import { getSavedSkin } from "../../shared/components/SkinSelector.js";
import soundFX from "../../shared/utils/sound-fx.js";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class ThreeByThreePageController {
  constructor(doc = document) {
    this.doc = doc;
    this.engine = createCubeEngine();

    this.currentMode = "edit";
    this.selectedFace = "U";
    this.animationBusy = false;
    this.playing = false;
    this.scrambleMoves = [];
    this.solutionMoves = [];
    this.solutionPhases = [];
    this.currentStep = 0;
    this.stickerState = new Map();
    this.initialStickerState = null;
    this.solverMethod = "lbl";
    this.cubeSource = "manual";
    this.formulaDirty = false;

    // Solver Worker
    this.solverWorker = new Worker(new URL("./three-by-three-solver.worker.js", import.meta.url), { type: "module" });
    this.solverWorker.onmessage = this.handleSolverResponse.bind(this);
    this.solverWorker.onerror = this.handleSolverError.bind(this);

    i18n.init();

    // Setup UI components via View
    this.pageView = new ThreeByThreePageView(this.doc, {
      onModeChange: (mode) => {
        if (this.animationBusy) return;
        this.setMode(mode);
        if (mode === "solve" && this.solutionMoves.length === 0) {
          if (this.formulaDirty && this.pageView.getScrambleInputValue().trim()) {
            const applied = this.applyScrambleFromInput(this.pageView.getScrambleInputValue());
            if (!applied) return;
          }
          const decoded = this.engine.decodeCubeFromStickers(this.view.getCurrentStickerState());
          if (decoded.ok && decoded.state.some((c, i) => c !== this.engine.SOLVED_FACELETS[i])) {
            this.solveCurrentScramble();
          }
        }
      },
      onScrambleInput: () => { this.formulaDirty = true; },
      onApplyScramble: (value) => this.applyScrambleFromInput(value),
      onCameraScan: () => this.openCameraScanner(),
      onToolModeChange: (tool) => this.view?.setInteractionMode(tool),
      onColorSelect: (colorKey) => { this.selectedFace = colorKey; },
      onNetCellClick: (slotKey) => this.onStickerClick(slotKey),
      onSkinChange: (skin) => this.view?.setSkin(skin),
      onRandomScramble: () => this.handleRandomScramble(),
      onFillSolved: () => this.handleFillSolved(),
      onClearColors: () => this.handleClearColors(),
      onSolverMethodChange: (method) => { if (!this.animationBusy) this.setSolverMethod(method); },
      onSolve: () => this.solveCurrentScramble(),
      onResetPlay: () => this.handleResetPlay(),
      onPlayPrev: () => this.playPrevStep(),
      onPlayNext: () => this.playOneStep(),
      onAutoPlayToggle: () => this.toggleAutoPlay(),
      onJumpToStep: (stepIdx) => this.jumpToStep(stepIdx),
      onFlipView: () => this.view?.toggleBackView(),
      onResetView: () => this.view?.resetCameraView()
    });

    bindPlaybackShortcuts(this.doc, {
      onPrev: () => this.playPrevStep(),
      onNext: () => this.playOneStep(),
      onAutoToggle: () => this.toggleAutoPlay(),
      isSolveMode: () => this.currentMode === "solve" && this.solutionMoves.length > 0
    });

    // Setup 3D Cube View
    this.view = new ThreeByThreeCubeView({
      viewerEl: byId("viewer", this.doc),
      onStickerClick: (key) => this.onStickerClick(key),
      onSwipeMove: (moveToken) => this.handleSwipeTurn(moveToken),
      fpsCounterEl: byId("fpsCounter", this.doc),
      skin: getSavedSkin()
    });

    this.initStickerState();
    this.pageView.statusBar.setStatus("status.pleaseScramble");

    i18n.updateDOM(this.doc);
  }

  initStickerState() {
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.updateLblStageHud();
  }

  updateLblStageHud() {
    const stageInfo = detectLblStage3x3(this.stickerState, this.engine);

    if (this.currentMode === "solve" && this.solutionMoves.length > 0 && this.solverMethod === "lbl") {
      if (this.currentStep >= this.solutionMoves.length) {
        this.pageView.updateLblStage({
          mode: "playback",
          stageInfo,
          playbackInfo: { isSolved: true, isFastest: false, activeStage: null, stageStep: 0, stageTotalSteps: 0 }
        });
        return;
      }

      let activePhase = null;
      for (let i = this.solutionPhases.length - 1; i >= 0; i -= 1) {
        const p = this.solutionPhases[i];
        const endIdx = typeof p.endIdx === "number"
          ? p.endIdx
          : (i < this.solutionPhases.length - 1 ? this.solutionPhases[i + 1].startIdx : this.solutionMoves.length);
        if (endIdx > p.startIdx && this.currentStep >= p.startIdx) {
          activePhase = { ...p, endIdx };
          break;
        }
      }

      if (activePhase) {
        const matchedMeta = LBL_3X3_STAGES.find((s) => s.phaseName === activePhase.name);
        if (matchedMeta) {
          const liveStageEntry = stageInfo.valid ? stageInfo.stages[matchedMeta.index] : null;
          this.pageView.updateLblStage({
            mode: "playback",
            stageInfo,
            playbackInfo: {
              isSolved: false,
              isFastest: false,
              activeStage: liveStageEntry || { ...matchedMeta, subDone: 0 },
              stageStep: Math.max(0, this.currentStep - activePhase.startIdx),
              stageTotalSteps: Math.max(1, activePhase.endIdx - activePhase.startIdx)
            }
          });
          return;
        }
      }
    }

    this.pageView.updateLblStage({
      mode: "live",
      stageInfo,
      playbackInfo: null
    });
  }

  onStickerClick(key) {
    if (this.animationBusy || this.currentMode !== "edit") return;
    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.stickerState.set(key, this.selectedFace);
    this.view.setStickerFace(key, this.selectedFace);
    this.view.clearHighlights();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    soundFX.playPaint();
    this.clearSolutionView();
    this.updateLblStageHud();
  }

  async handleSwipeTurn(moveToken) {
    if (this.animationBusy || this.currentMode !== "edit") return;
    this.animationBusy = true;
    this.updateControlsState();

    soundFX.playTurn();
    await this.view.animateMove(moveToken, 170);

    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.stickerState = this.view.getCurrentStickerState();
    this.view.clearHighlights();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    this.clearSolutionView();
    this.updateLblStageHud();

    this.animationBusy = false;
    this.updateControlsState();
  }

  setMode(mode) {
    this.currentMode = mode;
    this.stopAuto();
    this.view?.setEditHoverEnabled(mode === "edit");
    const hasSolution = this.solutionMoves && this.solutionMoves.length > 0;
    this.pageView.setMode(mode, hasSolution);
    this.updateMoveGuide();
    this.updateLblStageHud();
    if (mode === "solve" && !hasSolution) {
      this.pageView.statusBar.setStatus("status.solveReady");
    }
  }

  updateMoveGuide() {
    if (!this.view) return;
    if (
      this.currentMode === "solve" &&
      !this.animationBusy &&
      this.solutionMoves.length > 0 &&
      this.currentStep < this.solutionMoves.length
    ) {
      this.view.showGuideForMove(this.solutionMoves[this.currentStep]);
    } else {
      this.view.hideMoveGuide();
    }
  }

  handleSolverError(error) {
    this.animationBusy = false;
    this.pageView.setAmbientState("idle");
    this.updateControlsState();
    this.clearSolutionView();
    const msg = error?.message || "Worker error";
    this.pageView.statusBar.setStatus("status.solverErrorGeneric", { msg }, "error");
  }

  setSolverMethod(method) {
    if (this.solverMethod === method) return;
    this.solverMethod = method;
    this.pageView.setSolverMethod(method);

    if (this.currentMode === "solve" || this.solutionMoves.length > 0) {
      this.stopAuto();
      if (this.initialStickerState) {
        this.view.resetToSolved();
        this.view.setStickerState(this.initialStickerState);
        this.stickerState = new Map(this.initialStickerState);
        this.pageView.updateCubeNet(this.stickerState);
        this.cubeSource = "manual";
      }
      this.solveCurrentScramble();
      return;
    }

    const methodText = i18n.t(method === "lbl" ? "solver.lbl" : "solver.fastest3x3");
    this.pageView.statusBar.setRawText(i18n.t("status.solveReady") + ` (${methodText})`);
  }

  handleRandomScramble() {
    if (this.animationBusy) return;
    this.pageView.setScrambleInputValue(this.engine.makeRandomScramble(20));
    this.applyScrambleFromInput(this.pageView.getScrambleInputValue());
  }

  handleFillSolved() {
    if (this.animationBusy) return;
    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.resetToSolvedState();
    this.clearSolutionView();
    this.pageView.setAmbientState("idle");
    soundFX.playPaint();
    this.pageView.statusBar.setStatus("status.manualSolveInfo", {}, "success");
  }

  handleClearColors() {
    if (this.animationBusy) return;
    this.cubeSource = "manual";
    this.formulaDirty = false;
    for (const key of this.stickerState.keys()) {
      this.stickerState.set(key, null);
    }
    this.view.setStickerState(this.stickerState);
    this.view.clearHighlights();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    this.clearSolutionView();
    this.updateLblStageHud();
    this.pageView.statusBar.setStatus("status.clearedInfo", {}, "warning");
  }

  openCameraScanner() {
    if (this.animationBusy) return;
    const modal = new CameraScannerModal({
      doc: this.doc,
      size: 3,
      onApply: (scannedState) => {
        this.cubeSource = "manual";
        this.formulaDirty = false;
        this.resetToSolvedState();
        for (const [key, color] of scannedState.entries()) {
          this.stickerState.set(key, color);
        }
        this.view.setStickerState(this.stickerState);
        this.view.clearHighlights();
        this.pageView.updateCubeNet(this.stickerState);
        this.pageView.setAmbientState("idle");
        soundFX.playSolveReady();
        this.clearSolutionView();
        this.updateLblStageHud();
        this.pageView.statusBar.setStatus("camera.appliedSuccess", {}, "success");
      }
    });
    modal.open();
  }

  resetToSolvedState() {
    this.view.resetToSolved();
    this.initStickerState();
  }

  applyScrambleFromInput(value) {
    if (this.animationBusy) return;
    const parsed = this.engine.parseMoves(value);
    if (!parsed.ok) {
      this.pageView.statusBar.setRawText(translateDomainError3x3(parsed.message), "error");
      return false;
    }

    this.scrambleMoves = parsed.moves;
    this.cubeSource = "formula";
    this.formulaDirty = false;
    this.view.resetToSolved();
    for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    soundFX.playTurn();
    this.clearSolutionView();
    this.updateLblStageHud();
    this.pageView.statusBar.setRawText(
      i18n.t("status.scrambleApplied", { n: this.scrambleMoves.length }),
      "success"
    );
    return true;
  }

  solveCurrentScramble() {
    if (this.animationBusy) return;

    if (this.formulaDirty && this.pageView.getScrambleInputValue().trim()) {
      const ok = this.applyScrambleFromInput(this.pageView.getScrambleInputValue());
      if (!ok) return;
    }

    this.view.clearHighlights();
    let scrambleState;
    if (this.cubeSource === "manual") {
      this.stickerState = this.view.getCurrentStickerState();
      const decoded = this.engine.decodeCubeFromStickers(this.stickerState);
      if (!decoded.ok) {
        this.pageView.statusBar.setRawText(translateDomainError3x3(decoded.message), "error");
        return;
      }
      scrambleState = decoded.state;
      this.initialStickerState = new Map(this.stickerState);
      this.scrambleMoves = [];
    } else {
      const parsed = this.engine.parseMoves(this.pageView.getScrambleInputValue());
      if (!parsed.ok) {
        this.pageView.statusBar.setRawText(translateDomainError3x3(parsed.message), "error");
        return;
      }
      this.scrambleMoves = parsed.moves;
      this.view.resetToSolved();
      for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
      this.stickerState = this.view.getCurrentStickerState();
      this.pageView.updateCubeNet(this.stickerState);
      scrambleState = this.engine.applyMovesToSolvedFacelets(this.scrambleMoves);
      this.initialStickerState = new Map(this.stickerState);
    }

    this.pageView.statusBar.setStatus("status.solving");
    this.pageView.setAmbientState("solving");
    this.animationBusy = true;
    this.updateControlsState();

    this.solverWorker.postMessage({
      scrambleState,
      method: this.solverMethod
    });
  }

  handleSolverResponse(e) {
    this.animationBusy = false;
    this.updateControlsState();

    const plan = e.data;
    if (!plan.ok) {
      this.pageView.setAmbientState("idle");
      this.pageView.statusBar.setRawText(translateDomainError3x3(plan.message, plan), "error");
      if (plan.twistedCorners && plan.twistedCorners.length > 0) {
        this.view.highlightCorners(plan.twistedCorners);
      }
      this.clearSolutionView();
      return;
    }

    this.solutionMoves = [];
    this.solutionPhases = [];

    let oldIdx = 0;
    let newIdx = 0;
    let currentPhase = 0;
    const planPhases = plan.phases || [];

    for (const move of plan.moves) {
      if (currentPhase < planPhases.length && planPhases[currentPhase].startIdx === oldIdx) {
        this.solutionPhases.push({ name: planPhases[currentPhase].name, startIdx: newIdx });
        currentPhase++;
      }

      if (move.endsWith("2")) {
        const halfMove = move[0];
        this.solutionMoves.push(halfMove, halfMove);
        newIdx += 2;
      } else {
        this.solutionMoves.push(move);
        newIdx += 1;
      }
      oldIdx++;
    }

    if (currentPhase < planPhases.length && planPhases[currentPhase].startIdx === oldIdx) {
      this.solutionPhases.push({ name: planPhases[currentPhase].name, startIdx: newIdx });
    }

    for (let i = 0; i < this.solutionPhases.length; i += 1) {
      this.solutionPhases[i].endIdx = i < this.solutionPhases.length - 1
        ? this.solutionPhases[i + 1].startIdx
        : newIdx;
    }

    this.currentStep = 0;
    this.pageView.updateSolutionSteps(this.solutionMoves, this.solutionPhases, this.currentStep);
    if (this.currentMode !== "solve") {
      this.setMode("solve");
    }

    if (window.innerWidth < 768) {
      this.pageView.setPanelCollapsed(true);
    }
    this.updateControlsState();
    this.updateMoveGuide();
    this.updateLblStageHud();

    if (!this.solutionMoves.length) {
      this.pageView.setAmbientState("solved");
      soundFX.playSolvedFanfare();
      this.pageView.statusBar.setStatus("status.solvedAlready", {}, "success");
    } else {
      this.pageView.setAmbientState("idle");
      soundFX.playSolveReady();
      const solverKey = this.solverMethod === "lbl" ? "status.solveDoneLBL" : "status.solveDoneKociemba";
      this.pageView.statusBar.setStatus(solverKey, { n: this.solutionMoves.length }, "success");
    }
  }

  clearSolutionView() {
    this.stopAuto();
    this.solutionMoves = [];
    this.solutionPhases = [];
    this.currentStep = 0;
    this.initialStickerState = null;

    this.view?.hideMoveGuide();
    this.pageView.hideSolutionView();
    this.updateControlsState();
    this.updateLblStageHud();
  }

  updateControlsState() {
    const hasSolution = this.solutionMoves.length > 0;
    this.pageView.updateControlsState(this.animationBusy, hasSolution, this.playing, this.currentStep);
  }

  async handleResetPlay() {
    if (this.animationBusy) return;
    this.stopAuto();
    this.animationBusy = true;
    this.updateControlsState();

    this.view.resetToSolved();
    if (this.initialStickerState) {
      this.view.setStickerState(this.initialStickerState);
      this.stickerState = new Map(this.initialStickerState);
    } else {
      for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
      this.stickerState = this.view.getCurrentStickerState();
    }

    this.currentStep = 0;
    this.pageView.updateCurrentStep(this.currentStep);
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    this.updateLblStageHud();

    this.animationBusy = false;
    this.updateControlsState();
    this.updateMoveGuide();
    this.pageView.statusBar.setStatus("status.backToStart", {}, "success");
  }

  async playPrevStep() {
    if (this.animationBusy || this.currentStep <= 0) return;
    this.stopAuto();
    this.animationBusy = true;
    this.view.hideMoveGuide();
    this.updateControlsState();

    this.currentStep -= 1;
    const move = this.solutionMoves[this.currentStep];
    const inverseMove = move.endsWith("'") ? move[0] : move + "'";

    soundFX.playTurn();
    await this.view.animateMove(inverseMove, 270);
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.updateCurrentStep(this.currentStep);
    this.pageView.setAmbientState("idle");
    this.updateLblStageHud();

    if (this.currentStep === 0) {
      this.pageView.statusBar.setStatus("status.backToStart", {}, "success");
    } else {
      this.pageView.statusBar.setStatus("status.backStep", { current: this.currentStep, total: this.solutionMoves.length });
    }

    this.animationBusy = false;
    this.updateControlsState();
    this.updateMoveGuide();
  }

  async jumpToStep(targetStep) {
    if (this.animationBusy || targetStep === this.currentStep) return;
    this.stopAuto();
    this.animationBusy = true;
    this.view.hideMoveGuide();
    this.updateControlsState();

    this.view.resetToSolved();
    if (this.initialStickerState) {
      this.view.setStickerState(this.initialStickerState);
      this.stickerState = new Map(this.initialStickerState);
    } else {
      for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
    }

    for (let i = 0; i < targetStep; i++) {
      this.view.applyMoveImmediate(this.solutionMoves[i]);
    }

    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.currentStep = targetStep;
    this.pageView.updateCurrentStep(this.currentStep);
    this.updateLblStageHud();

    if (this.currentStep === 0) {
      this.pageView.setAmbientState("idle");
      this.pageView.statusBar.setStatus("status.backToStart", {}, "success");
    } else if (this.currentStep >= this.solutionMoves.length) {
      this.pageView.setAmbientState("solved");
      this.view.celebrateSolved();
      soundFX.playSolvedFanfare();
      this.pageView.statusBar.setStatus("status.solvedComplete", {}, "success");
    } else {
      this.pageView.setAmbientState("idle");
      this.pageView.statusBar.setStatus("status.forwardStep", { current: this.currentStep, total: this.solutionMoves.length });
    }

    this.animationBusy = false;
    this.updateControlsState();
    this.updateMoveGuide();
  }

  async playOneStep() {
    if (this.animationBusy || this.currentStep >= this.solutionMoves.length) return;

    this.animationBusy = true;
    this.view.hideMoveGuide();
    this.updateControlsState();

    soundFX.playTurn();
    await this.view.animateMove(this.solutionMoves[this.currentStep], 270);
    this.currentStep += 1;
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.updateCurrentStep(this.currentStep);
    this.updateLblStageHud();

    if (this.currentStep >= this.solutionMoves.length) {
      this.pageView.statusBar.setStatus("status.solvedComplete", {}, "success");
      this.pageView.setAmbientState("solved");
      this.view?.celebrateSolved();
      soundFX.playSolvedFanfare();
      this.stopAuto();
    } else {
      this.pageView.statusBar.setStatus("status.stepDescription", { current: this.currentStep, total: this.solutionMoves.length });
    }

    this.animationBusy = false;
    this.updateControlsState();
    this.updateMoveGuide();
  }

  async toggleAutoPlay() {
    if (this.playing) {
      this.stopAuto();
      return;
    }
    if (this.animationBusy) return;
    this.playing = true;
    this.updateControlsState();

    while (this.playing && this.currentStep < this.solutionMoves.length) {
      await this.playOneStep();
      if (!this.playing) break;
      await wait(180);
    }

    this.playing = false;
    this.updateControlsState();
  }

  stopAuto() {
    this.playing = false;
    this.updateControlsState();
  }
}
export default ThreeByThreePageController;
