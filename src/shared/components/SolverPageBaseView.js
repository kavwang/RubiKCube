import { AppHeader } from './AppHeader.js';
import { Panel } from './Panel.js';
import { SegmentedControl } from './SegmentedControl.js';
import { ColorPalette } from './ColorPalette.js';
import { SolverToggle } from './SolverToggle.js';
import { PlaybackControls } from './PlaybackControls.js';
import { StepsList } from './StepsList.js';
import { StatusBar } from './StatusBar.js';
import { FloatingSolverCard } from './FloatingSolverCard.js';
import { ScrambleInputBar } from './ScrambleInputBar.js';
import { CubeNetPreview } from './CubeNetPreview.js';
import { PhaseProgressBar, getShortPhaseLabel } from './PhaseProgressBar.js';
import { LblStageHud } from './LblStageHud.js';
import { SkinSelector, getSavedSkin } from './SkinSelector.js';
import { byId, createElement } from '../utils/dom-helpers.js';
import { describeMove } from '../utils/move-description.js';
import i18n from '../../i18n/i18n.js';

export class SolverPageBaseView {
  constructor(doc, config, controllerCallbacks) {
    this.doc = doc;
    this.config = config; // { size, titleKey, method2Key, initialStatusKey, hasScrambleInput }
    this.callbacks = controllerCallbacks;
    this._currentMode = 'edit';
    this._moves = [];
    this._phases = [];
    this._currentStep = 0;

    this.setupUI();
    i18n.onLanguageChange(() => this.updateMobileSolveHud());
  }

  setupUI() {
    const headerContainer = byId('header-container', this.doc);
    const panelContainer = byId('panel-container', this.doc);

    new AppHeader(headerContainer, {
      titleKey: this.config.titleKey,
      showBackBtn: true
    });

    this.panel = new Panel(panelContainer, {
      titleKey: this.config.titleKey,
      onToggleCollapse: (collapsed) => {
        this.callbacks.onPanelCollapse?.(collapsed);
      }
    });

    // Mode tabs live inside Panel header so switching modes is 1 tap even when collapsed
    this.modeControl = new SegmentedControl(this.panel.headerSlotEl, {
      segments: [
        { id: 'edit', textKey: 'common.editMode' },
        { id: 'solve', textKey: 'common.solveMode' }
      ],
      activeId: 'edit',
      onChange: (mode) => {
        this.callbacks.onModeChange?.(mode);
      }
    });

    // --- Edit Panel ---
    this.editPanelEl = createElement('div', {
      className: 'flex flex-col gap-2.5 w-full'
    });

    // 2x2 Quick Action Grid: Scan + Random on row 1
    const primaryActionsRow = createElement('div', {
      className: 'grid grid-cols-2 gap-2 w-full'
    });

    this.cameraScanBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand flex items-center justify-center gap-1.5 h-10 sm:h-11 text-xs sm:text-sm font-semibold rounded-xl border border-accent-blue/40 bg-accent-blue/15 text-accent-blue hover:bg-accent-blue/20',
      onclick: () => this.callbacks.onCameraScan?.()
    }, [
      this.createCameraIcon(),
      createElement('span', { 'data-i18n': 'camera.scanBtn', className: 'truncate' }, [i18n.t('camera.scanBtn')])
    ]);

    this.randomBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand flex items-center justify-center gap-1.5 h-10 sm:h-11 text-xs sm:text-sm font-semibold rounded-xl border border-border-primary',
      onclick: () => this.callbacks.onRandomScramble?.()
    }, [
      this.createRandomIcon(),
      createElement('span', { 'data-i18n': 'common.randomScramble', className: 'truncate' }, [i18n.t('common.randomScramble')])
    ]);

    primaryActionsRow.appendChild(this.cameraScanBtn);
    primaryActionsRow.appendChild(this.randomBtn);
    this.editPanelEl.appendChild(primaryActionsRow);

    if (this.config.hasScrambleInput) {
      this.scrambleBar = new ScrambleInputBar(this.editPanelEl, {
        onInput: () => this.callbacks.onScrambleInput?.(),
        onApply: (value) => this.callbacks.onApplyScramble?.(value)
      });
    }

    // Interaction Tool Mode (Paint vs Swipe-Turn Layer)
    this.toolControl = new SegmentedControl(this.editPanelEl, {
      segments: [
        { id: 'paint', textKey: 'common.toolPaint' },
        { id: 'turn', textKey: 'common.toolTurn' }
      ],
      activeId: 'paint',
      onChange: (tool) => {
        this.callbacks.onToolModeChange?.(tool);
      }
    });

    // Color Palette
    this.palette = new ColorPalette(this.editPanelEl, {
      activeColor: 'U',
      onColorSelect: (colorKey) => {
        this.toolControl.setActive('paint');
        this.callbacks.onToolModeChange?.('paint');
        this.callbacks.onColorSelect?.(colorKey);
      }
    });

    // Secondary actions row (Reset Solved / Clear)
    const secondaryEditRow = createElement('div', {
      className: 'grid grid-cols-2 gap-2 w-full'
    });

    this.fillSolvedBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand flex items-center justify-center gap-1.5 h-9 text-xs font-medium rounded-xl border border-border-primary',
      onclick: () => this.callbacks.onFillSolved?.()
    }, [
      createElement('span', { 'data-i18n': 'common.fillSolved', className: 'truncate' }, [i18n.t('common.fillSolved')])
    ]);

    this.clearBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple btn-apple-danger touch-target-expand flex items-center justify-center gap-1.5 h-9 text-xs font-medium rounded-xl',
      onclick: () => this.callbacks.onClearColors?.()
    }, [
      createElement('span', { 'data-i18n': 'common.clearColors', className: 'truncate' }, [i18n.t('common.clearColors')])
    ]);

    secondaryEditRow.appendChild(this.fillSolvedBtn);
    secondaryEditRow.appendChild(this.clearBtn);
    this.editPanelEl.appendChild(secondaryEditRow);

    // 2D Interactive Cube Net Preview
    this.cubeNet = new CubeNetPreview(this.editPanelEl, {
      size: this.config.size || 3,
      onCellClick: (slotKey) => this.callbacks.onNetCellClick?.(slotKey)
    });

    // Cube Appearance Skin Selector (Classic / Stickerless / Carbon)
    this.skinSelector = new SkinSelector(this.editPanelEl, {
      activeSkin: getSavedSkin(),
      onChange: (skin) => this.callbacks.onSkinChange?.(skin)
    });

    this.panel.appendChild(this.editPanelEl);

    // --- Solve Panel ---
    this.solvePanelEl = createElement('div', {
      className: 'flex flex-col gap-2.5 w-full flex-1 min-h-0 hidden'
    });

    this.solverToggle = new SolverToggle(this.solvePanelEl, {
      method1Key: 'solver.lbl',
      method2Key: this.config.method2Key,
      activeMethod: 'lbl',
      onChange: (method) => {
        this.callbacks.onSolverMethodChange?.(method);
      }
    });

    this.phaseBar = new PhaseProgressBar(this.solvePanelEl, {
      size: this.config.size || 3,
      onPhaseClick: (stepIdx) => this.callbacks.onJumpToStep?.(stepIdx)
    });

    this.stepsList = new StepsList(this.solvePanelEl, {
      onStepClick: (stepIdx) => this.callbacks.onJumpToStep?.(stepIdx)
    });

    this.panel.appendChild(this.solvePanelEl);

    // --- Mobile Collapsed Quick Dock ---
    this.collapsedEditDock = createElement('div', {
      className: 'flex flex-col gap-1.5 w-full'
    });
    this.collapsedEditDock.appendChild(
      createElement('p', {
        className: 'text-[11px] text-text-secondary text-center m-0',
        'data-i18n': 'common.quickPaintHint'
      }, [i18n.t('common.quickPaintHint')])
    );
    this.palette.renderCompactBar(this.collapsedEditDock);
    this.panel.collapsedDockEl.appendChild(this.collapsedEditDock);

    this.collapsedSolveDock = createElement('div', {
      className: 'hidden relative flex flex-col gap-1.5 w-full pb-1'
    });
    const hudRow = createElement('div', {
      className: 'flex items-center justify-between gap-2'
    });
    const hudLeft = createElement('div', { className: 'flex items-center gap-1.5 min-w-0' });
    this.mobilePhaseBadge = createElement('span', {
      className: 'hidden text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 px-1.5 py-0.5 rounded-md shrink-0 whitespace-nowrap'
    }, ['']);
    this.mobileStepBadge = createElement('span', {
      className: 'text-[11px] font-bold text-accent-blue bg-accent-blue/10 px-2 py-0.5 rounded-md tabular-nums shrink-0'
    }, ['0/0']);
    this.mobileMoveCode = createElement('span', {
      className: 'text-sm font-extrabold font-mono text-accent-blue shrink-0'
    }, ['-']);
    this.mobileMoveDesc = createElement('span', {
      className: 'text-xs text-text-secondary truncate font-medium'
    }, [i18n.t('status.solveReady')]);
    hudLeft.appendChild(this.mobilePhaseBadge);
    hudLeft.appendChild(this.mobileStepBadge);
    hudLeft.appendChild(this.mobileMoveCode);
    hudLeft.appendChild(this.mobileMoveDesc);
    hudRow.appendChild(hudLeft);

    const mobileProgressTrack = createElement('div', {
      className: 'w-full h-[3px] rounded-full bg-black/10 dark:bg-white/10 overflow-hidden'
    });
    this.mobileProgressFill = createElement('div', {
      className: 'h-full bg-accent-blue transition-all duration-300 ease-out',
      style: { width: '0%' }
    });
    mobileProgressTrack.appendChild(this.mobileProgressFill);

    this.collapsedSolveDock.appendChild(hudRow);
    this.collapsedSolveDock.appendChild(mobileProgressTrack);
    this.panel.collapsedDockEl.appendChild(this.collapsedSolveDock);

    // --- Sticky Footer (StatusBar + Primary Solve Button or Playback Controls) ---
    this.statusBar = new StatusBar(this.panel.footerEl, {
      initialKey: this.config.initialStatusKey
    });

    this.solveBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple btn-apple-primary touch-target-expand flex items-center justify-center gap-2 h-11 text-sm font-semibold rounded-xl w-full shadow-lg shadow-accent-blue/15',
      onclick: () => this.callbacks.onSolve?.()
    }, [
      createElement('span', { 'data-i18n': 'common.solve' }, [i18n.t('common.solve')])
    ]);
    this.panel.footerEl.appendChild(this.solveBtn);

    this.playbackControls = new PlaybackControls(this.panel.footerEl, {
      onReset: () => this.callbacks.onResetPlay?.(),
      onPrev: () => this.callbacks.onPlayPrev?.(),
      onNext: () => this.callbacks.onPlayNext?.(),
      onAutoToggle: () => this.callbacks.onAutoPlayToggle?.()
    });

    this.panel.showFooter(true);
    this.playbackControls.show(false);

    // --- 3D Viewport Toolbar (Flip Back + Reset View) & Desktop HUD ---
    const viewerEl = byId('viewer', this.doc);
    const viewerSection = viewerEl.parentElement;
    this.ambientGlowEl = byId('ambientGlow', this.doc);

    this.flipViewBtn = byId('flipViewBtn', this.doc);
    if (this.flipViewBtn) {
      this.flipViewBtn.addEventListener('click', () => {
        const isBack = this.callbacks.onFlipView?.();
        this.updateFlipButtonLabel(Boolean(isBack));
      });
    }

    const resetViewBtn = byId('resetViewBtn', this.doc);
    if (resetViewBtn) {
      resetViewBtn.addEventListener('click', () => {
        this.callbacks.onResetView?.();
        this.updateFlipButtonLabel(false);
      });
    }

    this.lblStageHud = new LblStageHud(viewerSection, {
      size: this.config.size || 3
    });

    this.floatingCard = new FloatingSolverCard(viewerSection, {
      onReset: () => this.callbacks.onResetPlay?.(),
      onPrev: () => this.callbacks.onPlayPrev?.(),
      onNext: () => this.callbacks.onPlayNext?.(),
      onAutoToggle: () => this.callbacks.onAutoPlayToggle?.()
    });
  }

  updateFlipButtonLabel(isBack) {
    if (!this.flipViewBtn) return;
    const key = isBack ? 'common.flipFront' : 'common.flipBack';
    const labelSpan = this.flipViewBtn.querySelector('span[data-i18n]');
    if (labelSpan) {
      labelSpan.setAttribute('data-i18n', key);
      labelSpan.textContent = i18n.t(key);
    }
    this.flipViewBtn.setAttribute('data-i18n-title', key);
    this.flipViewBtn.title = i18n.t(key);
  }

  setAmbientState(state) {
    if (this.ambientGlowEl) {
      this.ambientGlowEl.setAttribute('data-state', state);
    }
  }

  updateCubeNet(stickerState) {
    this.cubeNet?.setState(stickerState);
  }

  updateLblStage(payload) {
    this.lblStageHud?.update(payload);
  }

  setMode(mode, hasSolution) {
    this._currentMode = mode;
    this.modeControl.setActive(mode);

    if (mode === 'edit') {
      this.editPanelEl.classList.remove('hidden');
      this.solvePanelEl.classList.add('hidden');
      this.collapsedEditDock.classList.remove('hidden');
      this.collapsedSolveDock.classList.add('hidden');
      this.solveBtn.classList.remove('hidden');
      this.playbackControls.show(false);
      this.floatingCard.show(false);
    } else {
      this.solvePanelEl.classList.remove('hidden');
      this.editPanelEl.classList.add('hidden');
      this.collapsedEditDock.classList.add('hidden');
      this.collapsedSolveDock.classList.toggle('hidden', !hasSolution);
      this.solveBtn.classList.toggle('hidden', hasSolution);
      this.playbackControls.show(hasSolution);
      this.floatingCard.show(hasSolution);
    }
  }

  setPanelCollapsed(collapsed) {
    this.panel.setCollapsed(collapsed);
  }

  setScrambleInputValue(value) {
    this.scrambleBar?.setValue(value);
  }

  getScrambleInputValue() {
    return this.scrambleBar?.getValue() ?? '';
  }

  updateControlsState(animationBusy, hasSolution, playing, currentStep) {
    const elementsToDisable = [
      this.cameraScanBtn, this.randomBtn, this.fillSolvedBtn, this.clearBtn, this.solveBtn
    ];
    elementsToDisable.forEach((el) => {
      if (el) el.disabled = animationBusy;
    });
    this.scrambleBar?.setDisabled(animationBusy);

    if (this._currentMode === 'solve') {
      this.solveBtn.classList.toggle('hidden', hasSolution);
      this.playbackControls.show(hasSolution);
      this.collapsedSolveDock.classList.toggle('hidden', !hasSolution);
    }

    this.playbackControls.setDisabled(!hasSolution || animationBusy);
    this.playbackControls.setPlaying(playing);
    this.playbackControls.updateUI();

    if (this.floatingCard) {
      this.floatingCard.setCurrentStep(currentStep);
      this.floatingCard.setPlaying(playing);
    }
  }

  updateSolutionSteps(solutionMoves, solutionPhases, currentStep) {
    this._moves = solutionMoves;
    this._phases = solutionPhases || [];
    this._currentStep = currentStep;
    this.phaseBar.setPhases(solutionPhases, solutionMoves.length, currentStep);
    this.stepsList.setSteps(solutionMoves, solutionPhases, currentStep);
    this.floatingCard.setSteps(solutionMoves, currentStep, solutionPhases);
    this.floatingCard.show(this._currentMode === 'solve' && solutionMoves.length > 0);
    this.updateMobileSolveHud();
  }

  updateCurrentStep(currentStep) {
    this._currentStep = currentStep;
    this.phaseBar.setCurrentStep(currentStep);
    this.stepsList.setCurrentStep(currentStep);
    this.floatingCard.setCurrentStep(currentStep);
    this.updateMobileSolveHud();
  }

  hideSolutionView() {
    this._moves = [];
    this._phases = [];
    this._currentStep = 0;
    this.phaseBar.setPhases([], 0, 0);
    this.stepsList.setSteps([], []);
    this.floatingCard.setSteps([], 0, []);
    this.floatingCard.show(false);
    this.updateMobileSolveHud();
  }

  findActivePhaseForStep(step) {
    if (!this._phases.length || !this._moves.length) return null;
    const probeIdx = step >= this._moves.length ? this._moves.length - 1 : step;
    for (let i = this._phases.length - 1; i >= 0; i -= 1) {
      const p = this._phases[i];
      const end = typeof p.endIdx === 'number'
        ? p.endIdx
        : (i < this._phases.length - 1 ? this._phases[i + 1].startIdx : this._moves.length);
      if (end > p.startIdx && probeIdx >= p.startIdx) {
        return p;
      }
    }
    return this._phases[0] || null;
  }

  updateMobileSolveHud() {
    if (!this.mobileStepBadge) return;
    const total = this._moves.length;
    if (total === 0) {
      this.mobilePhaseBadge?.classList.add('hidden');
      this.mobileStepBadge.textContent = '0/0';
      this.mobileMoveCode.textContent = '-';
      this.mobileMoveDesc.textContent = i18n.t('status.solveReady');
      this.mobileProgressFill.style.width = '0%';
      return;
    }

    if (this.mobilePhaseBadge) {
      const activePhase = this.findActivePhaseForStep(this._currentStep);
      if (activePhase) {
        this.mobilePhaseBadge.textContent = getShortPhaseLabel(activePhase.name);
        this.mobilePhaseBadge.classList.remove('hidden');
      } else {
        this.mobilePhaseBadge.classList.add('hidden');
      }
    }

    this.mobileStepBadge.textContent = `${this._currentStep}/${total}`;
    const pct = Math.min(100, Math.max(0, (this._currentStep / total) * 100));
    this.mobileProgressFill.style.width = `${pct}%`;

    if (this._currentStep === 0) {
      this.mobileMoveCode.textContent = i18n.t('common.start');
      this.mobileMoveDesc.textContent = i18n.t('common.readyToStep');
    } else {
      const move = this._moves[this._currentStep - 1];
      const desc = describeMove(move, i18n);
      const spaceIdx = desc.indexOf(' ');
      this.mobileMoveCode.textContent = spaceIdx !== -1 ? desc.slice(0, spaceIdx) : desc;
      this.mobileMoveDesc.textContent = spaceIdx !== -1 ? desc.slice(spaceIdx + 1).replace(/^\(|\)$/g, '') : '';
    }
  }

  createRandomIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4 shrink-0');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 4c.83 0 1.5.67 1.5 1.5S12.83 10 12 10s-1.5-.67-1.5-1.5S11.17 7 12 7zm0 10c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zm-5-5c-.83 0-1.5-.67-1.5-1.5S6.17 9 7 9s1.5.67 1.5 1.5S7.83 12 7 12zm10 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5z');
    svg.appendChild(path);
    return svg;
  }

  createCameraIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('class', 'w-4 h-4 shrink-0');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316zM16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z');
    svg.appendChild(path);
    return svg;
  }
}
