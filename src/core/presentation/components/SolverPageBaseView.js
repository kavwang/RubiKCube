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
import { byId, createElement } from '../dom-helpers.js';
import { describeMove, isDoubleTurn } from '../../domain/move-notation.js';
import i18n from '../../i18n/i18n.js';

export class SolverPageBaseView {
  constructor(doc, config, controllerCallbacks) {
    this.doc = doc;
    this.config = config; // { size, titleKey, method2Key, initialStatusKey, hasScrambleInput }
    this.callbacks = controllerCallbacks;
    this._currentMode = 'edit';
    this._hasSolution = false;
    this._moves = [];
    this._phases = [];
    this._currentStep = 0;
    this._playbackSpeed = config.initialSpeed || 1;
    this._faceLabelsVisible = Boolean(config.initialFaceLabels);

    this.setupUI();
    i18n.onLanguageChange(() => {
      this.updateMobileSolveHud();
      this.updateDoubleTurnBanner();
      this.updateFaceLabelsButton();
    });
  }

  setupUI() {
    const headerContainer = byId('header-container', this.doc);
    const panelContainer = byId('panel-container', this.doc);

    new AppHeader(headerContainer, {
      titleKey: this.config.titleKey,
      showBackBtn: true,
      activeSize: this.config.size
    });

    this.panel = new Panel(panelContainer, {
      titleKey: this.config.titleKey,
      onToggleCollapse: (collapsed) => {
        this.syncFooterVisibility();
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

    // Section 1: Quick Input header + compact Share link button (0px extra vertical height)
    const inputHeaderRow = createElement('div', {
      className: 'flex items-center justify-between gap-2 px-0.5'
    }, [
      createElement('div', {
        className: 'text-[11px] font-semibold text-text-secondary tracking-wider uppercase leading-none',
        'data-i18n': 'common.sectionInput'
      }, [i18n.t('common.sectionInput')]),
      (this.shareBtn = createElement('button', {
        id: 'shareStateBtn',
        type: 'button',
        className: 'inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-semibold text-accent-blue bg-accent-blue/10 hover:bg-accent-blue/15 border border-accent-blue/25 cursor-pointer transition-colors shrink-0',
        title: i18n.t('common.shareLink'),
        'data-i18n-title': 'common.shareLink',
        onclick: () => this.callbacks.onShareState?.()
      }, [
        this.createShareIcon(),
        createElement('span', { 'data-i18n': 'common.shareLink' }, [i18n.t('common.shareLink')])
      ]))
    ]);
    this.editPanelEl.appendChild(inputHeaderRow);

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

    // Section 2: Manual Edit header + compact Undo / Redo buttons
    this.editPanelEl.appendChild(
      createElement('div', { className: 'h-px bg-border-primary/80 my-0.5' })
    );

    const manualHeaderRow = createElement('div', {
      className: 'flex items-center justify-between gap-2 px-0.5'
    });
    manualHeaderRow.appendChild(
      createElement('div', {
        className: 'text-[11px] font-semibold text-text-secondary tracking-wider uppercase leading-none',
        'data-i18n': 'common.sectionManual'
      }, [i18n.t('common.sectionManual')])
    );

    const undoRedoGroup = createElement('div', {
      className: 'flex items-center gap-1 shrink-0'
    });
    this.undoBtn = createElement('button', {
      id: 'undoEditBtn',
      type: 'button',
      disabled: true,
      className: 'inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium border border-border-primary bg-black/5 dark:bg-white/10 text-text-primary disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors',
      title: i18n.t('common.undo'),
      'data-i18n-title': 'common.undo',
      onclick: () => this.callbacks.onUndo?.()
    }, [
      createElement('span', { 'aria-hidden': 'true' }, ['↶']),
      createElement('span', { 'data-i18n': 'common.undo' }, [i18n.t('common.undo')])
    ]);
    this.redoBtn = createElement('button', {
      id: 'redoEditBtn',
      type: 'button',
      disabled: true,
      className: 'inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium border border-border-primary bg-black/5 dark:bg-white/10 text-text-primary disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer transition-colors',
      title: i18n.t('common.redo'),
      'data-i18n-title': 'common.redo',
      onclick: () => this.callbacks.onRedo?.()
    }, [
      createElement('span', { 'aria-hidden': 'true' }, ['↷']),
      createElement('span', { 'data-i18n': 'common.redo' }, [i18n.t('common.redo')])
    ]);
    undoRedoGroup.appendChild(this.undoBtn);
    undoRedoGroup.appendChild(this.redoBtn);
    manualHeaderRow.appendChild(undoRedoGroup);
    this.editPanelEl.appendChild(manualHeaderRow);

    // Interaction Tool Mode (Paint vs Swipe-Turn Layer)
    this.toolControl = new SegmentedControl(this.editPanelEl, {
      segments: [
        { id: 'paint', textKey: 'common.toolPaint' },
        { id: 'turn', textKey: 'common.toolTurn' }
      ],
      activeId: 'paint',
      onChange: (tool) => {
        const isTurn = tool === 'turn';
        this.palette?.setDimmed(isTurn);
        this.turnModeHintEl?.classList.toggle('hidden', !isTurn);
        this.callbacks.onToolModeChange?.(tool);
      }
    });

    this.turnModeHintEl = createElement('p', {
      className: 'hidden text-[11px] text-accent-blue bg-accent-blue/10 border border-accent-blue/20 rounded-lg px-2.5 py-1.5 m-0 leading-snug',
      'data-i18n': 'common.turnModeHint'
    }, [i18n.t('common.turnModeHint')]);
    this.editPanelEl.appendChild(this.turnModeHintEl);

    // Color Palette with live sticker counts
    this.palette = new ColorPalette(this.editPanelEl, {
      size: this.config.size || 3,
      activeColor: 'U',
      onColorSelect: (colorKey) => {
        this.toolControl.setActive('paint');
        this.palette?.setDimmed(false);
        this.turnModeHintEl?.classList.add('hidden');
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
        this.editSolverToggle?.setMethod(method);
        this.callbacks.onSolverMethodChange?.(method);
      }
    });

    this.phaseBar = new PhaseProgressBar(this.solvePanelEl, {
      size: this.config.size || 3,
      onPhaseClick: (stepIdx) => this.callbacks.onJumpToStep?.(stepIdx)
    });

    this.stepsList = new StepsList(this.solvePanelEl, {
      speed: this._playbackSpeed,
      onStepClick: (stepIdx) => this.callbacks.onJumpToStep?.(stepIdx),
      onSpeedToggle: () => this.callbacks.onSpeedToggle?.()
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
    this.mobileDoubleBadge = createElement('span', {
      className: 'hidden px-1 py-0.5 rounded text-[9.5px] font-extrabold font-mono bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shrink-0'
    }, ['×2']);
    this.mobileMoveDesc = createElement('span', {
      className: 'text-xs text-text-secondary truncate font-medium'
    }, [i18n.t('status.solveReady')]);
    hudLeft.appendChild(this.mobilePhaseBadge);
    hudLeft.appendChild(this.mobileStepBadge);
    hudLeft.appendChild(this.mobileMoveCode);
    hudLeft.appendChild(this.mobileDoubleBadge);
    hudLeft.appendChild(this.mobileMoveDesc);

    this.mobileSpeedBtn = createElement('button', {
      type: 'button',
      'data-speed-btn': 'true',
      className: 'px-2 py-0.5 text-[11px] font-mono font-bold rounded-md border border-border-primary bg-black/5 dark:bg-white/10 text-text-primary cursor-pointer shrink-0 tabular-nums',
      title: i18n.t('common.playbackSpeed'),
      'aria-label': `${i18n.t('common.playbackSpeed')}: ${this._playbackSpeed}×`,
      onclick: () => this.callbacks.onSpeedToggle?.()
    }, [`${this._playbackSpeed}×`]);

    hudRow.appendChild(hudLeft);
    hudRow.appendChild(this.mobileSpeedBtn);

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

    // --- Sticky Footer (StatusBar + Pre-solve SolverToggle + Primary Solve / Playback Controls) ---
    this.statusBar = new StatusBar(this.panel.footerEl, {
      initialKey: this.config.initialStatusKey
    });

    this.preSolveToggleWrap = createElement('div', {
      className: 'w-full'
    });
    this.editSolverToggle = new SolverToggle(this.preSolveToggleWrap, {
      method1Key: 'solver.lbl',
      method2Key: this.config.method2Key,
      activeMethod: 'lbl',
      onChange: (method) => {
        this.solverToggle?.setMethod(method);
        this.callbacks.onSolverMethodChange?.(method);
      }
    });
    this.panel.footerEl.appendChild(this.preSolveToggleWrap);

    this.solveBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple btn-apple-primary touch-target-expand flex items-center justify-center gap-2 h-11 text-sm font-bold rounded-xl w-full',
      onclick: () => this.callbacks.onSolve?.()
    }, [
      this.createSolveSparkIcon(),
      createElement('span', { 'data-i18n': 'common.solve' }, [i18n.t('common.solve')])
    ]);
    this.panel.footerEl.appendChild(this.solveBtn);

    this.backToEditBtn = createElement('button', {
      type: 'button',
      className: 'hidden btn-apple touch-target-expand items-center justify-center gap-1.5 h-10 text-xs font-semibold rounded-xl border border-border-primary w-full',
      onclick: () => this.callbacks.onModeChange?.('edit')
    }, [
      createElement('span', { 'data-i18n': 'common.backToEdit' }, [i18n.t('common.backToEdit')])
    ]);
    this.panel.footerEl.appendChild(this.backToEditBtn);

    this.playbackControls = new PlaybackControls(this.panel.footerEl, {
      onReset: () => this.callbacks.onResetPlay?.(),
      onPrev: () => this.callbacks.onPlayPrev?.(),
      onNext: () => this.callbacks.onPlayNext?.(),
      onAutoToggle: () => this.callbacks.onAutoPlayToggle?.()
    });

    this.panel.showFooter(true);
    this.playbackControls.show(false);
    this.syncFooterVisibility();

    // --- 3D Viewport Toolbar (Flip Back + Reset View + Face Labels + Skin Popover + Debug FPS) & Desktop HUD ---
    const viewerEl = byId('viewer', this.doc);
    const viewerSection = viewerEl.parentElement;
    const viewportToolbarEl = byId('viewportToolbar', this.doc);
    const fpsCounterEl = byId('fpsCounter', this.doc);
    this.ambientGlowEl = byId('ambientGlow', this.doc);

    const searchParams = new URLSearchParams(window.location.search);
    if (fpsCounterEl && (searchParams.has('debug') || searchParams.has('fps'))) {
      fpsCounterEl.classList.remove('hidden');
    }

    if (viewportToolbarEl) {
      this.faceLabelsBtn = createElement('button', {
        id: 'faceLabelsBtn',
        type: 'button',
        className: 'btn-apple touch-target-expand w-9 h-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 justify-center text-[11px] font-semibold rounded-xl border border-border-primary sm:border-transparent bg-surface-panel/75 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none flex items-center gap-1 shadow-sm sm:shadow-none sm:hover:bg-black/5 dark:sm:hover:bg-white/10',
        'aria-pressed': String(this._faceLabelsVisible),
        'data-i18n-title': 'common.faceLabels',
        title: i18n.t('common.faceLabels'),
        onclick: () => this.callbacks.onFaceLabelsToggle?.()
      }, [
        this.createLabelsIcon(),
        createElement('span', { className: 'sr-only sm:not-sr-only', 'data-i18n': 'common.faceLabels' }, [
          i18n.t('common.faceLabels')
        ])
      ]);
      if (fpsCounterEl && fpsCounterEl.parentNode === viewportToolbarEl) {
        viewportToolbarEl.insertBefore(this.faceLabelsBtn, fpsCounterEl);
      } else {
        viewportToolbarEl.appendChild(this.faceLabelsBtn);
      }
      this.updateFaceLabelsButton();

      this.skinSelector = new SkinSelector(viewportToolbarEl, {
        activeSkin: getSavedSkin(),
        insertBeforeEl: fpsCounterEl,
        onChange: (skin) => this.callbacks.onSkinChange?.(skin)
      });
    }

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
      speed: this._playbackSpeed,
      onReset: () => this.callbacks.onResetPlay?.(),
      onPrev: () => this.callbacks.onPlayPrev?.(),
      onNext: () => this.callbacks.onPlayNext?.(),
      onAutoToggle: () => this.callbacks.onAutoPlayToggle?.(),
      onSpeedToggle: () => this.callbacks.onSpeedToggle?.()
    });

    this.doubleTurnBannerToken = createElement('span', {
      className: 'font-mono font-extrabold text-sm'
    }, ['']);
    this.doubleTurnBannerText = createElement('span', {
      className: 'text-xs font-bold tracking-wide'
    }, [i18n.t('common.doubleTurnBanner')]);
    this.doubleTurnBanner = createElement('div', {
      id: 'doubleTurnBanner',
      role: 'status',
      'aria-live': 'polite',
      className: 'double-turn-banner-glow hidden absolute left-1/2 -translate-x-1/2 top-20 md:top-auto md:bottom-[84px] z-30 pointer-events-none select-none items-center gap-2 px-3.5 py-1.5 rounded-full border border-amber-200/70 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-500 text-white backdrop-blur-md whitespace-nowrap'
    }, [
      createElement('span', { 'aria-hidden': 'true', className: 'text-sm leading-none' }, ['↻↻']),
      this.doubleTurnBannerToken,
      this.doubleTurnBannerText,
      createElement('span', {
        className: 'bg-white/20 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold font-mono leading-none'
      }, ['×2'])
    ]);
    viewerSection.appendChild(this.doubleTurnBanner);
  }

  setFaceLabelsVisible(visible) {
    this._faceLabelsVisible = Boolean(visible);
    this.updateFaceLabelsButton();
  }

  updateFaceLabelsButton() {
    if (!this.faceLabelsBtn) return;
    this.faceLabelsBtn.setAttribute('aria-pressed', this._faceLabelsVisible ? 'true' : 'false');
    this.faceLabelsBtn.classList.toggle('bg-accent-blue/20', this._faceLabelsVisible);
    this.faceLabelsBtn.classList.toggle('sm:bg-accent-blue/20', this._faceLabelsVisible);
    this.faceLabelsBtn.classList.toggle('text-accent-blue', this._faceLabelsVisible);
    this.faceLabelsBtn.classList.toggle('border-accent-blue/40', this._faceLabelsVisible);
    this.faceLabelsBtn.classList.toggle('sm:border-accent-blue/40', this._faceLabelsVisible);
  }

  setPlaybackSpeed(speed) {
    this._playbackSpeed = speed;
    this.stepsList?.setSpeed(speed);
    this.floatingCard?.setSpeed(speed);
    if (this.mobileSpeedBtn) {
      this.mobileSpeedBtn.textContent = `${speed}×`;
      this.mobileSpeedBtn.title = i18n.t('common.playbackSpeed');
      this.mobileSpeedBtn.setAttribute('aria-label', `${i18n.t('common.playbackSpeed')}: ${speed}×`);
    }
  }

  setUndoRedoState(canUndo, canRedo) {
    if (this.undoBtn) this.undoBtn.disabled = !canUndo;
    if (this.redoBtn) this.redoBtn.disabled = !canRedo;
  }

  setSolverMethod(method) {
    this.solverToggle?.setMethod(method);
    this.editSolverToggle?.setMethod(method);
  }

  syncFooterVisibility() {
    const showSolveCta = this._currentMode === 'edit' || !this._hasSolution;
    const hidePreSolveToggle = !showSolveCta || (this.panel.collapsed && this._currentMode === 'edit');

    this.solveBtn?.classList.toggle('hidden', !showSolveCta);
    this.preSolveToggleWrap?.classList.toggle('hidden', hidePreSolveToggle);

    const showBackToEdit = this._currentMode === 'solve' && this._hasSolution;
    if (this.backToEditBtn) {
      this.backToEditBtn.classList.add('hidden');
      this.backToEditBtn.classList.toggle('md:flex', showBackToEdit);
    }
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
    this.flipViewBtn.classList.toggle('text-accent-blue', Boolean(isBack));
    this.flipViewBtn.classList.toggle('bg-accent-blue/15', Boolean(isBack));
    this.flipViewBtn.classList.toggle('sm:bg-accent-blue/18', Boolean(isBack));
  }

  setAmbientState(state) {
    if (this.ambientGlowEl) {
      this.ambientGlowEl.setAttribute('data-state', state);
    }
  }

  updateCubeNet(stickerState) {
    this.cubeNet?.setState(stickerState);
    this.palette?.updateCounts(stickerState);
  }

  updateLblStage(payload) {
    this.lblStageHud?.update(payload);
  }

  setMode(mode, hasSolution) {
    this._currentMode = mode;
    this._hasSolution = Boolean(hasSolution);
    this.modeControl.setActive(mode);

    if (mode === 'edit') {
      this.editPanelEl.classList.remove('hidden');
      this.solvePanelEl.classList.add('hidden');
      this.collapsedEditDock.classList.remove('hidden');
      this.collapsedSolveDock.classList.add('hidden');
      this.playbackControls.show(false);
      this.floatingCard.show(false);
    } else {
      this.solvePanelEl.classList.remove('hidden');
      this.editPanelEl.classList.add('hidden');
      this.collapsedEditDock.classList.add('hidden');
      this.collapsedSolveDock.classList.toggle('hidden', !hasSolution);
      this.playbackControls.show(hasSolution);
      this.floatingCard.show(hasSolution);
    }
    this.syncFooterVisibility();
    this.updateDoubleTurnBanner();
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
    this._hasSolution = Boolean(hasSolution);
    const elementsToDisable = [
      this.cameraScanBtn, this.randomBtn, this.fillSolvedBtn, this.clearBtn, this.solveBtn, this.backToEditBtn, this.shareBtn
    ];
    elementsToDisable.forEach((el) => {
      if (el) el.disabled = animationBusy;
    });
    this.scrambleBar?.setDisabled(animationBusy);
    this.solverToggle?.setDisabled(animationBusy);
    this.editSolverToggle?.setDisabled(animationBusy);
    this.modeControl?.setDisabled(animationBusy);

    if (this._currentMode === 'solve') {
      this.playbackControls.show(hasSolution);
      this.collapsedSolveDock.classList.toggle('hidden', !hasSolution);
    }
    this.syncFooterVisibility();

    this.playbackControls.setStepInfo(currentStep, this._moves.length);
    this.playbackControls.setDisabled(!hasSolution || animationBusy);
    this.playbackControls.setPlaying(playing);
    this.playbackControls.updateUI();

    if (this.floatingCard) {
      this.floatingCard.setDisabled(!hasSolution || animationBusy);
      this.floatingCard.setCurrentStep(currentStep);
      this.floatingCard.setPlaying(playing);
    }
  }

  updateSolutionSteps(solutionMoves, solutionPhases, currentStep) {
    this._moves = solutionMoves;
    this._phases = solutionPhases || [];
    this._currentStep = currentStep;
    this._hasSolution = solutionMoves.length > 0;
    this.phaseBar.setPhases(solutionPhases, solutionMoves.length, currentStep);
    this.stepsList.setSteps(solutionMoves, solutionPhases, currentStep);
    this.floatingCard.setSteps(solutionMoves, currentStep, solutionPhases);
    this.floatingCard.show(this._currentMode === 'solve' && solutionMoves.length > 0);
    this.playbackControls.setStepInfo(currentStep, solutionMoves.length);
    this.updateMobileSolveHud();
  }

  updateCurrentStep(currentStep) {
    this._currentStep = currentStep;
    this.phaseBar.setCurrentStep(currentStep);
    this.stepsList.setCurrentStep(currentStep);
    this.floatingCard.setCurrentStep(currentStep);
    this.playbackControls.setStepInfo(currentStep, this._moves.length);
    this.updateMobileSolveHud();
  }

  hideSolutionView() {
    this._moves = [];
    this._phases = [];
    this._currentStep = 0;
    this._hasSolution = false;
    this.phaseBar.setPhases([], 0, 0);
    this.stepsList.setSteps([], []);
    this.floatingCard.setSteps([], 0, []);
    this.floatingCard.show(false);
    this.playbackControls.setStepInfo(0, 0);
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
    if (this.mobileSpeedBtn) {
      this.mobileSpeedBtn.textContent = `${this._playbackSpeed}×`;
      this.mobileSpeedBtn.title = i18n.t('common.playbackSpeed');
      this.mobileSpeedBtn.setAttribute('aria-label', `${i18n.t('common.playbackSpeed')}: ${this._playbackSpeed}×`);
    }

    const total = this._moves.length;
    if (total === 0) {
      this.mobilePhaseBadge?.classList.add('hidden');
      this.mobileStepBadge.textContent = '0/0';
      this.mobileMoveCode.textContent = '-';
      this.mobileMoveCode.className = 'text-sm font-extrabold font-mono text-accent-blue shrink-0';
      this.mobileDoubleBadge?.classList.add('hidden');
      this.mobileMoveDesc.textContent = i18n.t('status.solveReady');
      this.mobileProgressFill.style.width = '0%';
      return;
    }

    if (this.mobilePhaseBadge) {
      const activePhase = this.findActivePhaseForStep(this._currentStep);
      if (activePhase) {
        this.mobilePhaseBadge.textContent = getShortPhaseLabel(activePhase);
        this.mobilePhaseBadge.classList.remove('hidden');
      } else {
        this.mobilePhaseBadge.classList.add('hidden');
      }
    }

    this.mobileStepBadge.textContent = `${this._currentStep}/${total}`;
    const pct = Math.min(100, Math.max(0, (this._currentStep / total) * 100));
    this.mobileProgressFill.style.width = `${pct}%`;

    if (this._currentStep < total) {
      const nextMove = this._moves[this._currentStep];
      const desc = describeMove(nextMove, i18n);
      const spaceIdx = desc.indexOf(' ');
      const token = spaceIdx !== -1 ? desc.slice(0, spaceIdx) : desc;
      const detail = spaceIdx !== -1 ? desc.slice(spaceIdx + 1).replace(/^\(|\)$/g, '') : '';
      const halfTurn = isDoubleTurn(token);
      this.mobileMoveCode.textContent = token;
      this.mobileMoveCode.className = halfTurn
        ? 'text-sm font-extrabold font-mono text-amber-600 dark:text-amber-400 shrink-0'
        : 'text-sm font-extrabold font-mono text-accent-blue shrink-0';
      this.mobileDoubleBadge?.classList.toggle('hidden', !halfTurn);
      this.mobileMoveDesc.textContent = i18n.t('common.nextMoveHint', { desc: detail });
    } else {
      this.mobileMoveCode.textContent = '✓';
      this.mobileMoveCode.className = 'text-sm font-extrabold text-emerald-500 shrink-0';
      this.mobileDoubleBadge?.classList.add('hidden');
      this.mobileMoveDesc.textContent = i18n.t('lblStage.allSolved');
    }
    this.updateDoubleTurnBanner();
  }

  updateDoubleTurnBanner() {
    if (!this.doubleTurnBanner) return;
    let show = false;
    let token = '';
    if (this._currentMode === 'solve' && this._currentStep < this._moves.length) {
      const desc = describeMove(this._moves[this._currentStep], i18n);
      const spaceIdx = desc.indexOf(' ');
      token = spaceIdx !== -1 ? desc.slice(0, spaceIdx) : desc;
      show = isDoubleTurn(token);
    }
    if (show) {
      this.doubleTurnBannerToken.textContent = token;
      this.doubleTurnBannerText.textContent = i18n.t('common.doubleTurnBanner');
      this.doubleTurnBanner.classList.remove('hidden');
      this.doubleTurnBanner.classList.add('flex');
    } else {
      this.doubleTurnBanner.classList.add('hidden');
      this.doubleTurnBanner.classList.remove('flex');
    }
  }

  createSolveSparkIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4 shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M5.25 5.653c0-.856.917-1.398 1.667-.986l11.54 6.348a1.125 1.125 0 010 1.971l-11.54 6.347a1.125 1.125 0 01-1.667-.985V5.653z');
    svg.appendChild(path);
    return svg;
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

  createShareIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('class', 'w-3 h-3 shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244');
    svg.appendChild(path);
    return svg;
  }

  createLabelsIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('class', 'w-3.5 h-3.5 shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3zM6 6h.008v.008H6V6z');
    svg.appendChild(path);
    return svg;
  }
}
