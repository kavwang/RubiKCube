import i18n from "../i18n/i18n.js";
import { bindPlaybackShortcuts } from "../presentation/dom-helpers.js";
import { translateDomainError } from "../presentation/error-translator.js";
import { invertMoveToken, isDoubleTurn, moveToText } from "../domain/move-notation.js";
import soundFX from "../infrastructure/sound-fx.js";

const SPEED_OPTIONS = [1, 2, 0.5];
const SPEED_STORAGE_KEY = "rubik-speed";
const FACE_LABELS_STORAGE_KEY = "rubik-face-labels";
const MAX_UNDO_STACK = 50;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSavedPlaybackSpeed() {
  try {
    const raw = Number(localStorage.getItem(SPEED_STORAGE_KEY));
    if (SPEED_OPTIONS.includes(raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return 1;
}

function getSavedFaceLabelsVisible() {
  try {
    return localStorage.getItem(FACE_LABELS_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export class BaseSolverPageController {
  constructor(doc = document, config = {}) {
    this.doc = doc;
    this.size = config.size || 3;
    this.fastestKey = config.fastestKey || "solver.fastest3x3";
    this.initialStatusKey = config.initialStatusKey || "status.pleaseScramble";
    this._createWorkerFn = config.createWorker || null;
    this._createPageViewFn = config.createPageView || null;
    this._createCubeViewFn = config.createCubeView || null;
    this._createCameraScannerFn = config.createCameraScanner || null;

    this.currentMode = "edit";
    this.selectedFace = "U";
    this.animationBusy = false;
    this.playing = false;
    this._autoPlayToken = 0;
    this.scrambleMoves = [];
    this.solutionMoves = [];
    this.solutionPhases = [];
    this.currentStep = 0;
    this.stickerState = new Map();
    this.initialStickerState = null;
    this.solverMethod = "lbl";
    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.playbackSpeed = getSavedPlaybackSpeed();
    this.faceLabelsVisible = getSavedFaceLabelsVisible();
    this.undoStack = [];
    this.redoStack = [];
  }

  init() {
    i18n.init();

    this.solverWorker = this.createWorker();
    this.solverWorker.onmessage = this.handleWorkerMessage.bind(this);
    this.solverWorker.onerror = this.handleWorkerError.bind(this);

    this.pageView = this.createPageView({
      onModeChange: (mode) => this.handleModeChangeRequest(mode),
      onScrambleInput: () => { this.formulaDirty = true; },
      onApplyScramble: (value) => this.applyScrambleFromInput(value),
      onCameraScan: () => this.openCameraScanner(),
      onShareState: () => this.handleShareState(),
      onUndo: () => this.handleUndo(),
      onRedo: () => this.handleRedo(),
      onToolModeChange: (tool) => this.view?.setInteractionMode(tool),
      onColorSelect: (colorKey) => { this.selectedFace = colorKey; },
      onNetCellClick: (slotKey) => this.onStickerClick(slotKey),
      onSkinChange: (skin) => this.view?.setSkin(skin),
      onFaceLabelsToggle: () => this.toggleFaceLabels(),
      onRandomScramble: () => this.handleRandomScramble(),
      onFillSolved: () => this.handleFillSolved(),
      onClearColors: () => this.handleClearColors(),
      onSolverMethodChange: (method) => { if (!this.animationBusy) this.setSolverMethod(method); },
      onSolve: () => this.solveCurrentState(),
      onResetPlay: () => this.handleResetPlay(),
      onPlayPrev: () => this.playPrevStep(),
      onPlayNext: () => this.playOneStep(),
      onAutoPlayToggle: () => this.toggleAutoPlay(),
      onSpeedToggle: () => this.cyclePlaybackSpeed(),
      onJumpToStep: (stepIdx) => this.jumpToStep(stepIdx),
      onFlipView: () => this.view?.toggleBackView(),
      onResetView: () => this.view?.resetCameraView()
    });

    bindPlaybackShortcuts(this.doc, {
      onPrev: () => { if (this.playing) this.stopAuto(); this.playPrevStep(); },
      onNext: () => { if (this.playing) this.stopAuto(); this.playOneStep(); },
      onAutoToggle: () => this.toggleAutoPlay(),
      isSolveMode: () => this.currentMode === "solve" && this.solutionMoves.length > 0
    });

    this.bindEditShortcuts();

    this.view = this.createCubeView();
    this.view.setFaceLabelsVisible?.(this.faceLabelsVisible);
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setPlaybackSpeed(this.playbackSpeed);
    this.pageView.setUndoRedoState(false, false);
    this.pageView.statusBar.setStatus(this.initialStatusKey);

    this.restoreStateFromUrl();
    this.updateLblStageHud();
    this.bootstrapWorker();
    i18n.updateDOM(this.doc);
  }

  bindEditShortcuts() {
    this.doc.addEventListener("keydown", (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) {
        return;
      }
      if (this.currentMode !== "edit" || this.animationBusy) return;
      if (!(e.ctrlKey || e.metaKey)) return;

      const key = e.key.toLowerCase();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        this.handleUndo();
      } else if (key === "y" || (key === "z" && e.shiftKey)) {
        e.preventDefault();
        this.handleRedo();
      }
    });
  }

  // --- Hooks / Injected Factories ---
  createWorker() {
    if (this._createWorkerFn) return this._createWorkerFn();
    throw new Error("Not implemented");
  }
  createPageView(callbacks) {
    if (this._createPageViewFn) return this._createPageViewFn(callbacks);
    throw new Error("Not implemented");
  }
  createCubeView() {
    if (this._createCubeViewFn) {
      return this._createCubeViewFn({
        onStickerClick: (key) => this.onStickerClick(key),
        onSwipeMove: (moveToken) => this.handleSwipeTurn(moveToken)
      });
    }
    throw new Error("Not implemented");
  }
  createCameraScanner(options) {
    if (this._createCameraScannerFn) return this._createCameraScannerFn(options);
    return null;
  }
  bootstrapWorker() {}
  onWorkerInitDone() {}
  isSolverReady() { return true; }
  parseScrambleMoves(_text) { throw new Error("Not implemented"); }
  generateRandomScrambleText() { throw new Error("Not implemented"); }
  prepareSolvePayload() { throw new Error("Not implemented"); }
  detectLblStage(_stickerState) { return null; }
  getLblStageMetaList() { return []; }
  isCurrentStateSolvableAndUnsolved() { return false; }
  getCanonicalSlotKeys() { return []; }

  handleWorkerMessage(e) {
    const data = e.data;
    if (!data) return;
    if (data.type === "init_done") {
      this.onWorkerInitDone();
      return;
    }
    if (data.type === "solve_done") {
      this.handleSolvePlan(data.result || data.plan);
      return;
    }
    if (typeof data.ok === "boolean") {
      this.handleSolvePlan(data);
    }
  }

  handleWorkerError(error) {
    this.animationBusy = false;
    this.pageView.setAmbientState("idle");
    this.updateControlsState();
    this.clearSolutionView();
    const msg = error?.message || "Worker error";
    this.pageView.statusBar.setStatus("status.solverErrorGeneric", { msg }, "error");
  }

  handleModeChangeRequest(mode) {
    if (this.animationBusy) return;
    this.setMode(mode);
    if (mode === "solve" && this.solutionMoves.length === 0 && this.isSolverReady()) {
      if (this.formulaDirty && this.pageView.getScrambleInputValue().trim()) {
        const applied = this.applyScrambleFromInput(this.pageView.getScrambleInputValue());
        if (!applied) return;
      }
      if (this.isCurrentStateSolvableAndUnsolved()) {
        this.solveCurrentState();
      }
    }
  }

  toggleFaceLabels() {
    this.faceLabelsVisible = !this.faceLabelsVisible;
    try {
      localStorage.setItem(FACE_LABELS_STORAGE_KEY, String(this.faceLabelsVisible));
    } catch {
      // Ignore storage errors
    }
    this.view?.setFaceLabelsVisible?.(this.faceLabelsVisible);
    this.pageView.setFaceLabelsVisible(this.faceLabelsVisible);
  }

  cyclePlaybackSpeed() {
    const idx = SPEED_OPTIONS.indexOf(this.playbackSpeed);
    this.playbackSpeed = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(this.playbackSpeed));
    } catch {
      // Ignore storage errors
    }
    this.pageView.setPlaybackSpeed(this.playbackSpeed);
  }

  getMoveDurationMs(moveToken, baseMs = 270) {
    if (isDoubleTurn(moveToken)) {
      const duration = Math.round(baseMs * 1.95);
      return Math.max(150, Math.round(duration / this.playbackSpeed));
    }
    return Math.max(85, Math.round(baseMs / this.playbackSpeed));
  }

  getAutoPlayPauseMs() {
    return Math.max(60, Math.round(180 / this.playbackSpeed));
  }

  // --- Undo / Redo ---
  createSnapshot() {
    return {
      stickers: new Map(this.stickerState),
      scrambleInput: this.pageView.getScrambleInputValue(),
      cubeSource: this.cubeSource,
      scrambleMoves: this.scrambleMoves.slice()
    };
  }

  pushUndoSnapshot() {
    this.undoStack.push(this.createSnapshot());
    if (this.undoStack.length > MAX_UNDO_STACK) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.syncUndoRedoButtons();
  }

  syncUndoRedoButtons() {
    this.pageView.setUndoRedoState(this.undoStack.length > 0, this.redoStack.length > 0);
  }

  restoreSnapshot(snap) {
    this.view.resetToSolved();
    this.view.setStickerState(snap.stickers);
    this.view.clearHighlights();
    this.stickerState = new Map(snap.stickers);
    this.cubeSource = snap.cubeSource;
    this.scrambleMoves = snap.scrambleMoves.slice();
    this.formulaDirty = false;
    this.pageView.setScrambleInputValue(snap.scrambleInput);
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    this.clearSolutionView();
    this.updateLblStageHud();
  }

  handleUndo() {
    if (this.animationBusy || this.currentMode !== "edit" || this.undoStack.length === 0) return;
    this.view?.flushScrambleCascade?.();
    this.redoStack.push(this.createSnapshot());
    const prev = this.undoStack.pop();
    this.restoreSnapshot(prev);
    this.syncUndoRedoButtons();
    soundFX.playPaint();
    this.pageView.statusBar.setStatus("status.undoApplied");
  }

  handleRedo() {
    if (this.animationBusy || this.currentMode !== "edit" || this.redoStack.length === 0) return;
    this.view?.flushScrambleCascade?.();
    this.undoStack.push(this.createSnapshot());
    const next = this.redoStack.pop();
    this.restoreSnapshot(next);
    this.syncUndoRedoButtons();
    soundFX.playPaint();
    this.pageView.statusBar.setStatus("status.redoApplied");
  }

  // --- URL Share / Restore ---
  encodeStickerString() {
    const keys = this.getCanonicalSlotKeys();
    return keys.map((k) => this.stickerState.get(k) || "-").join("");
  }

  decodeStickerString(str) {
    const keys = this.getCanonicalSlotKeys();
    if (typeof str !== "string" || str.length !== keys.length || !/^[URFDLB-]+$/.test(str)) {
      return null;
    }
    const map = new Map();
    for (let i = 0; i < keys.length; i += 1) {
      const ch = str[i];
      map.set(keys[i], ch === "-" ? null : ch);
    }
    return map;
  }

  restoreStateFromUrl() {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const scrambleParam = params.get("scramble");
    if (scrambleParam && scrambleParam.trim()) {
      this.pageView.setScrambleInputValue(scrambleParam.trim());
      this.applyScrambleFromInput(scrambleParam.trim(), { skipUndo: true, silentSound: true });
      return;
    }

    const stateParam = params.get("state");
    if (stateParam) {
      const decodedMap = this.decodeStickerString(stateParam.trim());
      if (decodedMap) {
        this.cubeSource = "manual";
        this.formulaDirty = false;
        this.view.resetToSolved();
        this.view.setStickerState(decodedMap);
        this.stickerState = new Map(decodedMap);
        this.pageView.updateCubeNet(this.stickerState);
        this.pageView.statusBar.setStatus("status.sharedLoaded", {}, "success");
      }
    }
  }

  async handleShareState() {
    if (typeof window === "undefined" || this.animationBusy) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("scramble");
    url.searchParams.delete("state");

    const formulaText = this.pageView.getScrambleInputValue().trim();
    if (this.cubeSource === "formula" && formulaText) {
      url.searchParams.set("scramble", formulaText);
    } else {
      url.searchParams.set("state", this.encodeStickerString());
    }

    const shareUrl = url.toString();
    try {
      window.history.replaceState(null, "", shareUrl);
    } catch {
      // Ignore history errors
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
    this.pageView.statusBar.setStatus("status.shareCopied", {}, "success");
  }

  // --- LBL Stage HUD ---
  updateLblStageHud() {
    const stageInfo = this.detectLblStage(this.stickerState);
    const stagesMeta = this.getLblStageMetaList();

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
        const matchedMeta = stagesMeta.find((s) => (activePhase.id && s.id === activePhase.id) || s.phaseName === activePhase.name);
        if (matchedMeta) {
          const liveStageEntry = stageInfo?.valid ? stageInfo.stages[matchedMeta.index] : null;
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

  // --- Edit Interactions ---
  onStickerClick(key) {
    if (this.animationBusy || this.currentMode !== "edit") return;
    this.view?.flushScrambleCascade?.();
    if (this.stickerState.get(key) !== this.selectedFace) {
      this.pushUndoSnapshot();
    }
    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.pageView.setScrambleInputValue("");
    this.stickerState.set(key, this.selectedFace);
    this.view.setStickerFace ? this.view.setStickerFace(key, this.selectedFace) : this.view.setSingleSticker(key, this.selectedFace);
    this.view.clearHighlights();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    soundFX.playPaint();
    this.clearSolutionView();
    this.updateLblStageHud();
  }

  async handleSwipeTurn(moveToken) {
    if (this.animationBusy || this.currentMode !== "edit") return;
    this.view?.flushScrambleCascade?.();
    this.pushUndoSnapshot();
    this.animationBusy = true;
    this.updateControlsState();

    soundFX.playTurn(moveToken);
    await this.view.animateMove(moveToken, 170);

    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.pageView.setScrambleInputValue("");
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
    this.view?.stopTransientEffects?.();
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

  setSolverMethod(method) {
    if (this.solverMethod === method) return;
    this.solverMethod = method;
    this.pageView.setSolverMethod(method);

    if (this.solutionMoves.length > 0 || (this.currentMode === "solve" && this.isCurrentStateSolvableAndUnsolved())) {
      this.stopAuto();
      if (this.initialStickerState) {
        this.view.resetToSolved();
        this.view.setStickerState(this.initialStickerState);
        this.stickerState = new Map(this.initialStickerState);
        this.pageView.updateCubeNet(this.stickerState);
      }
      this.solveCurrentState();
      return;
    }

    const methodText = i18n.t(method === "lbl" ? "solver.lbl" : this.fastestKey);
    const readyKey = this.size === 2 ? "status.initializingDone" : "status.solveReady";
    this.pageView.statusBar.setRawText(i18n.t(readyKey) + ` (${methodText})`);
  }

  handleRandomScramble() {
    if (this.animationBusy) return;
    const text = this.generateRandomScrambleText();
    this.pageView.setScrambleInputValue(text);
    this.applyScrambleFromInput(text);
  }

  handleFillSolved() {
    if (this.animationBusy) return;
    this.view?.flushScrambleCascade?.();
    this.pushUndoSnapshot();
    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.pageView.setScrambleInputValue("");
    this.resetToSolvedState();
    this.view.triggerWaveRipple?.();
    this.clearSolutionView();
    this.pageView.setAmbientState("idle");
    soundFX.playPaint();
    this.pageView.statusBar.setStatus("status.manualSolveInfo", {}, "success");
  }

  handleClearColors() {
    if (this.animationBusy) return;
    this.view?.flushScrambleCascade?.();
    this.pushUndoSnapshot();
    this.cubeSource = "manual";
    this.formulaDirty = false;
    this.pageView.setScrambleInputValue("");
    for (const key of this.stickerState.keys()) {
      this.stickerState.set(key, null);
    }
    this.view.setStickerState(this.stickerState);
    this.view.clearHighlights();
    this.view.triggerWaveRipple?.();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    this.clearSolutionView();
    this.updateLblStageHud();
    this.pageView.statusBar.setStatus("status.clearedInfo", {}, "warning");
  }

  openCameraScanner() {
    if (this.animationBusy) return;
    const modal = this.createCameraScanner({
      doc: this.doc,
      size: this.size,
      onApply: (scannedState) => {
        this.view?.stopTransientEffects?.();
        this.pushUndoSnapshot();
        this.cubeSource = "manual";
        this.formulaDirty = false;
        this.pageView.setScrambleInputValue("");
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
    modal?.open();
  }

  resetToSolvedState() {
    this.view.resetToSolved();
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.updateLblStageHud();
  }

  applyScrambleFromInput(value, options = {}) {
    if (this.animationBusy) return false;
    const parsed = this.parseScrambleMoves(value);
    if (!parsed.ok) {
      this.pageView.statusBar.setRawText(translateDomainError(parsed, { size: this.size }), "error");
      return false;
    }

    if (!options.skipUndo) {
      this.pushUndoSnapshot();
    }

    this.scrambleMoves = parsed.moves;
    this.cubeSource = "formula";
    this.formulaDirty = false;
    this.view.resetToSolved();
    for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
    this.stickerState = this.view.getCurrentStickerState();
    this.pageView.updateCubeNet(this.stickerState);
    this.pageView.setAmbientState("idle");
    this.clearSolutionView();
    this.updateLblStageHud();
    if (!options.silentSound && this.scrambleMoves.length > 0 && this.view.runScrambleCascade) {
      this.view.runScrambleCascade(this.scrambleMoves, new Map(this.stickerState), (move) => soundFX.playCascadeTick(move));
    } else if (!options.silentSound) {
      soundFX.playTurn();
    }
    this.pageView.statusBar.setRawText(
      i18n.t("status.scrambleApplied", { n: this.scrambleMoves.length }),
      "success"
    );
    return true;
  }

  solveCurrentState() {
    if (this.animationBusy) return;
    this.view?.flushScrambleCascade?.();
    if (!this.isSolverReady()) {
      this.pageView.statusBar.setStatus("status.solverError", {}, "error");
      return;
    }

    if (this.formulaDirty && this.pageView.getScrambleInputValue().trim()) {
      const ok = this.applyScrambleFromInput(this.pageView.getScrambleInputValue());
      if (!ok) return;
    }

    this.view.clearHighlights();
    const prepared = this.prepareSolvePayload();
    if (!prepared.ok) {
      const translated = translateDomainError(prepared.error, { size: this.size });
      this.pageView.statusBar.setRawText(translated, "error");
      if (prepared.error?.twistedCorners?.length) {
        this.view.highlightCorners(prepared.error.twistedCorners);
      }
      return;
    }

    this.pageView.statusBar.setStatus("status.solving");
    this.pageView.setAmbientState("solving");
    this.animationBusy = true;
    this.updateControlsState();

    this.solverWorker.postMessage(prepared.payload);
  }

  handleSolvePlan(plan) {
    this.animationBusy = false;
    this.updateControlsState();

    if (!plan.ok) {
      this.pageView.setAmbientState("idle");
      this.pageView.statusBar.setRawText(translateDomainError(plan, { ...plan, size: this.size }), "error");
      if (plan.twistedCorners && plan.twistedCorners.length > 0) {
        this.view.highlightCorners(plan.twistedCorners);
      }
      this.clearSolutionView();
      return;
    }

    // Keep 180° moves (e.g., U2, R2) as single HTM steps rather than splitting into two 90° steps
    this.solutionMoves = (plan.moves || []).map((m) => (typeof m === "number" ? moveToText(m) : m));
    const planPhases = plan.phases || [];
    this.solutionPhases = planPhases.map((p, idx) => ({
      id: p.id,
      name: p.name,
      startIdx: p.startIdx,
      endIdx: typeof p.endIdx === "number"
        ? p.endIdx
        : (idx < planPhases.length - 1 ? planPhases[idx + 1].startIdx : this.solutionMoves.length)
    }));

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
      const solverKey = this.solverMethod === "lbl"
        ? "status.solveDoneLBL"
        : (this.size === 2 ? "status.solveDoneOptimal" : "status.solveDoneKociemba");
      this.pageView.statusBar.setStatus(solverKey, { n: this.solutionMoves.length }, "success");
    }
  }

  clearSolutionView() {
    this.stopAuto();
    this.view?.clearHighlights();
    this.view?.hideMoveGuide();
    this.solutionMoves = [];
    this.solutionPhases = [];
    this.currentStep = 0;
    this.initialStickerState = null;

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
    const inverseMove = invertMoveToken(move);
    const durationMs = this.getMoveDurationMs(inverseMove);

    if (isDoubleTurn(inverseMove)) {
      soundFX.playTurnBeat(inverseMove, 1);
      await this.view.animateMove(inverseMove, durationMs, {
        onMidBeat: () => soundFX.playTurnBeat(inverseMove, 2)
      });
    } else {
      soundFX.playTurn(inverseMove);
      await this.view.animateMove(inverseMove, durationMs);
    }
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
    } else {
      for (const move of this.scrambleMoves) this.view.applyMoveImmediate(move);
    }

    for (let i = 0; i < targetStep; i += 1) {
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

    const move = this.solutionMoves[this.currentStep];
    const durationMs = this.getMoveDurationMs(move);
    if (isDoubleTurn(move)) {
      soundFX.playTurnBeat(move, 1);
      await this.view.animateMove(move, durationMs, {
        onMidBeat: () => soundFX.playTurnBeat(move, 2)
      });
    } else {
      soundFX.playTurn(move);
      await this.view.animateMove(move, durationMs);
    }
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
    const token = ++this._autoPlayToken;
    this.updateControlsState();

    while (this.playing && token === this._autoPlayToken && this.currentStep < this.solutionMoves.length) {
      await this.playOneStep();
      if (!this.playing || token !== this._autoPlayToken) break;
      await wait(this.getAutoPlayPauseMs());
      if (!this.playing || token !== this._autoPlayToken) break;
    }

    if (token === this._autoPlayToken) {
      this.playing = false;
      this.updateControlsState();
    }
  }

  stopAuto() {
    this._autoPlayToken += 1;
    this.playing = false;
    this.updateControlsState();
  }
}

export default BaseSolverPageController;
