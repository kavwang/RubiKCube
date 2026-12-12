import { AppHeader } from "../../shared/components/AppHeader.js";
import { Panel } from "../../shared/components/Panel.js";
import { SegmentedControl } from "../../shared/components/SegmentedControl.js";
import { ColorPalette } from "../../shared/components/ColorPalette.js";
import { SolverToggle } from "../../shared/components/SolverToggle.js";
import { PlaybackControls } from "../../shared/components/PlaybackControls.js";
import { StepsList } from "../../shared/components/StepsList.js";
import { StatusBar } from "../../shared/components/StatusBar.js";
import { FloatingSolverCard } from "../../shared/components/FloatingSolverCard.js";
import { byId, createElement } from "../../shared/utils/dom-helpers.js";
import i18n from "../../i18n/i18n.js";

export class ThreeByThreePageView {
  constructor(doc, controllerCallbacks) {
    this.doc = doc;
    this.callbacks = controllerCallbacks;

    this.setupUI();
  }

  setupUI() {
    const headerContainer = byId("header-container", this.doc);
    const panelContainer = byId("panel-container", this.doc);

    // 1. App Header
    new AppHeader(headerContainer, {
      titleKey: "home.card3x3.title",
      showBackBtn: true
    });

    this.panel = new Panel(panelContainer, {
      titleKey: "home.card3x3.title",
      onToggleCollapse: (collapsed) => {
        this.callbacks.onPanelCollapse?.(collapsed);
      }
    });

    // 3. Segmented Control for mode selection
    this.modeControl = new SegmentedControl(this.panel.contentEl, {
      segments: [
        { id: "edit", textKey: "common.editMode" },
        { id: "solve", textKey: "common.solveMode" }
      ],
      activeId: "edit",
      onChange: (mode) => {
        this.callbacks.onModeChange?.(mode);
      }
    });

    // 4. Edit Panel Group
    this.editPanelEl = createElement("div", {
      className: "flex flex-col gap-5 w-full transition-all duration-300"
    });

    const editHint = createElement("p", {
      className: "text-xs text-text-secondary leading-relaxed",
      "data-i18n": "status.editReady"
    }, [i18n.t("status.editReady")]);
    this.editPanelEl.appendChild(editHint);

    this.cameraScanBtn = createElement("button", {
      type: "button",
      className: "btn-apple flex items-center justify-center gap-2 h-11 text-sm font-semibold rounded-xl border border-accent-blue/40 bg-accent-blue/15 text-accent-blue hover:bg-accent-blue/20 w-full",
      onclick: () => this.callbacks.onCameraScan?.()
    }, [
      this.createCameraIcon(),
      createElement("span", { "data-i18n": "camera.scanBtn" }, [i18n.t("camera.scanBtn")])
    ]);
    this.editPanelEl.appendChild(this.cameraScanBtn);

    // Scramble formula section
    const scrambleGroup = createElement("div", {
      className: "flex flex-col gap-2 w-full"
    });

    const scrambleLabel = createElement("label", {
      className: "text-xs font-semibold text-text-secondary tracking-wide uppercase",
      "data-i18n": "common.formulaLabel"
    }, [i18n.t("common.formulaLabel")]);

    this.scrambleInput = createElement("textarea", {
      id: "scrambleInput",
      className: "input-apple w-full h-16 resize-none font-mono text-sm",
      "data-i18n-placeholder": "common.formulaPlaceholder",
      placeholder: i18n.t("common.formulaPlaceholder"),
      oninput: () => this.callbacks.onScrambleInput?.()
    });

    this.applyBtn = createElement("button", {
      className: "btn-apple flex items-center justify-center gap-2 h-10 text-xs font-medium rounded-lg border border-border-primary w-full",
      onclick: () => this.callbacks.onApplyScramble?.(this.scrambleInput.value)
    }, [
      createElement("span", { "data-i18n": "common.applyFormula" }, [i18n.t("common.applyFormula")])
    ]);

    scrambleGroup.appendChild(scrambleLabel);
    scrambleGroup.appendChild(this.scrambleInput);
    scrambleGroup.appendChild(this.applyBtn);
    this.editPanelEl.appendChild(scrambleGroup);

    // Palette Section
    this.palette = new ColorPalette(this.editPanelEl, {
      activeColor: "U",
      onColorSelect: (colorKey) => {
        this.callbacks.onColorSelect?.(colorKey);
      }
    });

    // Edit actions row
    const editActions = createElement("div", {
      className: "flex flex-col gap-2.5 w-full mt-2"
    });

    this.randomBtn = createElement("button", {
      className: "btn-apple flex items-center justify-center gap-2 h-11 text-sm font-semibold rounded-xl border border-border-primary w-full",
      onclick: () => this.callbacks.onRandomScramble?.()
    }, [
      this.createRandomIcon(),
      createElement("span", { "data-i18n": "common.randomScramble" }, [i18n.t("common.randomScramble")])
    ]);
    editActions.appendChild(this.randomBtn);

    const secondaryEditRow = createElement("div", {
      className: "grid grid-cols-2 gap-3 w-full"
    });

    this.fillSolvedBtn = createElement("button", {
      className: "btn-apple flex items-center justify-center gap-1.5 h-10 text-xs font-medium rounded-lg border border-border-primary",
      onclick: () => this.callbacks.onFillSolved?.()
    }, [
      createElement("span", { "data-i18n": "common.fillSolved" }, [i18n.t("common.fillSolved")])
    ]);

    this.clearBtn = createElement("button", {
      className: "btn-apple btn-apple-danger flex items-center justify-center gap-1.5 h-10 text-xs font-medium rounded-lg",
      onclick: () => this.callbacks.onClearColors?.()
    }, [
      createElement("span", { "data-i18n": "common.clearColors" }, [i18n.t("common.clearColors")])
    ]);

    secondaryEditRow.appendChild(this.fillSolvedBtn);
    secondaryEditRow.appendChild(this.clearBtn);
    editActions.appendChild(secondaryEditRow);
    this.editPanelEl.appendChild(editActions);

    this.panel.appendChild(this.editPanelEl);

    // 5. Solve Panel Group
    this.solvePanelEl = createElement("div", {
      className: "flex flex-col gap-5 w-full transition-all duration-300 hidden"
    });

    this.solverToggle = new SolverToggle(this.solvePanelEl, {
      method1Key: "solver.lbl",
      method2Key: "solver.fastest3x3",
      activeMethod: "lbl",
      onChange: (method) => {
        this.callbacks.onSolverMethodChange?.(method);
      }
    });

    this.solveBtn = createElement("button", {
      className: "btn-apple btn-apple-primary flex items-center justify-center gap-2 h-12 text-sm font-semibold rounded-xl w-full shadow-lg shadow-accent-blue/15",
      onclick: () => this.callbacks.onSolve?.()
    }, [
      createElement("span", { "data-i18n": "common.solve" }, [i18n.t("common.solve")])
    ]);
    this.solvePanelEl.appendChild(this.solveBtn);

    this.statusBar = new StatusBar(this.panel.footerEl, {
      initialKey: "status.pleaseScramble"
    });

    this.playbackControls = new PlaybackControls(this.panel.footerEl, {
      onReset: () => this.callbacks.onResetPlay?.(),
      onPrev: () => this.callbacks.onPlayPrev?.(),
      onNext: () => this.callbacks.onPlayNext?.(),
      onAutoToggle: () => this.callbacks.onAutoPlayToggle?.()
    });

    this.stepsList = new StepsList(this.solvePanelEl, {
      onStepClick: (stepIdx) => this.callbacks.onJumpToStep?.(stepIdx)
    });

    // Show footer by default so status messages are visible
    this.panel.showFooter(true);
    this.playbackControls.show(false); // Hide playback buttons initially in edit mode

    // Create floating solver card overlay on viewer container parent
    const container = byId("viewer", this.doc);
    this.floatingCard = new FloatingSolverCard(container.parentElement, {
      onReset: () => this.callbacks.onResetPlay?.(),
      onPrev: () => this.callbacks.onPlayPrev?.(),
      onNext: () => this.callbacks.onPlayNext?.(),
      onAutoToggle: () => this.callbacks.onAutoPlayToggle?.()
    });

    this.panel.appendChild(this.solvePanelEl);
  }

  setMode(mode, hasSolution) {
    if (mode === "edit") {
      this.editPanelEl.classList.remove("hidden");
      this.solvePanelEl.classList.add("hidden");
      this.playbackControls.show(false);
      this.floatingCard.show(false);
    } else {
      this.solvePanelEl.classList.remove("hidden");
      this.editPanelEl.classList.add("hidden");
      this.playbackControls.show(true);
      this.floatingCard.show(hasSolution);
    }
  }

  setPanelCollapsed(collapsed) {
    this.panel.setCollapsed(collapsed);
  }

  setScrambleInputValue(value) {
    this.scrambleInput.value = value;
  }

  getScrambleInputValue() {
    return this.scrambleInput.value;
  }

  updateControlsState(animationBusy, hasSolution, playing, currentStep) {
    const elementsToDisable = [
      this.cameraScanBtn, this.randomBtn, this.applyBtn, this.fillSolvedBtn, this.clearBtn, this.solveBtn
    ];
    elementsToDisable.forEach(el => {
      if (el) el.disabled = animationBusy;
    });

    this.playbackControls.setDisabled(!hasSolution || animationBusy);
    this.playbackControls.setPlaying(playing);
    this.playbackControls.updateUI();

    if (this.floatingCard) {
      this.floatingCard.setCurrentStep(currentStep);
      this.floatingCard.setPlaying(playing);
    }
  }

  updateSolutionSteps(solutionMoves, solutionPhases, currentStep) {
    this.stepsList.setSteps(solutionMoves, solutionPhases, currentStep);
    this.floatingCard.setSteps(solutionMoves, currentStep);
    this.floatingCard.show(solutionMoves.length > 0);
  }

  updateCurrentStep(currentStep) {
    this.stepsList.setCurrentStep(currentStep);
    this.floatingCard.setCurrentStep(currentStep);
  }

  hideSolutionView() {
    this.stepsList.setSteps([], []);
    this.floatingCard.setSteps([], 0);
    this.floatingCard.show(false);
  }

  createRandomIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("class", "w-4 h-4");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 4c.83 0 1.5.67 1.5 1.5S12.83 10 12 10s-1.5-.67-1.5-1.5S11.17 7 12 7zm0 10c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm-5-5c-.83 0-1.5-.67-1.5-1.5S6.17 9 7 9s1.5.67 1.5 1.5S7.83 12 7 12zm10 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z");
    svg.appendChild(path);
    return svg;
  }

  createCameraIcon() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("class", "w-4 h-4");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("d", "M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316zM16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z");
    svg.appendChild(path);
    return svg;
  }
}
