import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';
import { describeMove, isDoubleTurn } from '../../domain/move-notation.js';
import { getShortPhaseLabel } from './PhaseProgressBar.js';

export class FloatingSolverCard {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onReset, onPrev, onNext, onAutoToggle, onSpeedToggle, speed
    this.visible = false;
    this.currentStep = 0;
    this.moves = [];
    this.phases = [];
    this.playing = false;
    this.disabled = false;
    this.speed = options.speed || 1;
    this._hideTimer = null;
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateLabels());
  }

  setSteps(moves, currentStep = 0, phases = []) {
    this.moves = moves;
    this.phases = phases || [];
    this.currentStep = currentStep;
    this.updateUI();
  }

  setCurrentStep(step) {
    this.currentStep = step;
    this.updateUI();
  }

  setPlaying(playing) {
    this.playing = playing;
    this.updatePlayState();
  }

  setSpeed(speed) {
    this.speed = speed;
    if (this.speedBtn) {
      this.speedBtn.textContent = `${speed}×`;
      this.speedBtn.title = i18n.t('common.playbackSpeed');
      this.speedBtn.setAttribute('aria-label', `${i18n.t('common.playbackSpeed')}: ${speed}×`);
    }
  }

  setDisabled(disabled) {
    this.disabled = Boolean(disabled);
    this.syncDisabledState();
  }

  show(visible) {
    this.visible = visible;
    if (this._hideTimer) {
      clearTimeout(this._hideTimer);
      this._hideTimer = null;
    }
    if (visible && this.moves.length > 0) {
      this.el.classList.add('md:flex');
      // Trigger reflow for slide animation
      void this.el.offsetWidth;
      this.el.classList.remove('opacity-0', 'translate-y-2');
    } else {
      this.el.classList.add('opacity-0', 'translate-y-2');
      // Wait for transition to hide
      this._hideTimer = setTimeout(() => {
        this._hideTimer = null;
        if (!this.visible || this.moves.length === 0) {
          this.el.classList.remove('md:flex');
        }
      }, 300);
    }
  }

  render() {
    const srSpan = (key, defaultText) => createElement('span', {
      style: {
        position: 'absolute',
        width: '1px',
        height: '1px',
        padding: '0',
        margin: '-1px',
        overflow: 'hidden',
        clip: 'rect(0, 0, 0, 0)',
        whiteSpace: 'nowrap',
        borderWidth: '0'
      },
      'data-i18n': key
    }, [i18n.t(key) || defaultText]);

    // Bottom-centered desktop HUD card (mobile uses dedicated bottom thumb dock)
    this.el = createElement('div', {
      className: 'hidden absolute bottom-4 left-1/2 -translate-x-1/2 w-[calc(100%-32px)] max-w-[620px] p-2.5 px-3.5 card-apple card-hud text-text-primary items-center justify-between gap-2.5 z-30 opacity-0 translate-y-2 transition-all duration-300 select-none overflow-hidden'
    });

    // Left side: Step info & current move
    const infoContainer = createElement('div', {
      className: 'flex items-center gap-1.5 overflow-hidden min-w-0'
    });

    this.phaseChipEl = createElement('span', {
      className: 'hidden text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/12 px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap'
    }, ['']);

    this.stepTitleEl = createElement('span', {
      className: 'text-[9.5px] font-bold text-accent-blue bg-accent-blue/10 dark:bg-accent-blue/20 px-1.5 py-0.5 rounded shrink-0 tabular-nums'
    }, ['0/0']);

    this.moveCodeEl = createElement('span', {
      className: 'text-sm font-extrabold font-mono text-accent-blue bg-accent-blue/12 border border-accent-blue/25 px-1.5 py-0.5 rounded-md tracking-wide shrink-0 min-w-[28px] text-center'
    }, ['-']);

    this.doubleBadgeEl = createElement('span', {
      className: 'hidden px-1.5 py-0.5 rounded text-[10px] font-extrabold font-mono bg-amber-500/18 text-amber-600 dark:text-amber-300 border border-amber-500/35 shrink-0'
    }, ['×2']);

    this.moveDescEl = createElement('span', {
      className: 'text-[11px] text-text-secondary truncate font-medium max-w-[110px] sm:max-w-none'
    }, ['Ready']);

    infoContainer.appendChild(this.phaseChipEl);
    infoContainer.appendChild(this.stepTitleEl);
    infoContainer.appendChild(this.moveCodeEl);
    infoContainer.appendChild(this.doubleBadgeEl);
    infoContainer.appendChild(this.moveDescEl);
    this.el.appendChild(infoContainer);

    // Right side: Compact media controls
    const controlsContainer = createElement('div', {
      className: 'flex items-center gap-1.5 shrink-0'
    });

    this.resetBtn = createElement('button', {
      className: 'btn-apple border border-border-primary shrink-0 touch-target-expand',
      title: i18n.t('common.resetPlay'),
      style: {
        width: '34px',
        height: '34px',
        padding: '0'
      },
      onclick: (e) => {
        e.stopPropagation();
        this.options.onReset && this.options.onReset();
      }
    }, [
      this.createResetIcon(),
      srSpan('common.resetPlay', 'Reset')
    ]);

    this.prevBtn = createElement('button', {
      className: 'btn-apple border border-border-primary shrink-0 touch-target-expand',
      title: i18n.t('common.prevStep'),
      style: {
        width: '34px',
        height: '34px',
        padding: '0'
      },
      onclick: (e) => {
        e.stopPropagation();
        this.options.onPrev && this.options.onPrev();
      }
    }, [
      this.createPrevIcon(),
      srSpan('common.prevStep', 'Prev')
    ]);

    this.nextBtn = createElement('button', {
      className: 'btn-apple btn-apple-primary shrink-0 touch-target-expand shadow-lg shadow-sky-500/35 ring-1 ring-sky-300/35',
      title: i18n.t('common.nextStep'),
      style: {
        height: '42px',
        minWidth: '94px',
        padding: '0 14px',
        fontSize: '13px',
        fontWeight: '800',
        borderRadius: '12px',
        gap: '6px'
      },
      onclick: (e) => {
        e.stopPropagation();
        this.options.onNext && this.options.onNext();
      }
    }, [
      createElement('span', { 'data-i18n': 'common.nextStep', className: 'whitespace-nowrap' }, [i18n.t('common.nextStep')]),
      this.createPlayIcon()
    ]);

    this.autoBtn = createElement('button', {
      className: 'btn-apple border border-border-primary shrink-0 touch-target-expand',
      title: i18n.t('common.autoPlay'),
      'aria-pressed': 'false',
      style: {
        height: '34px',
        padding: '0 9px',
        fontSize: '11px',
        fontWeight: '600'
      },
      onclick: (e) => {
        e.stopPropagation();
        this.options.onAutoToggle && this.options.onAutoToggle();
      }
    }, [
      createElement('span', {}, [i18n.t('common.autoPlay')])
    ]);

    this.speedBtn = createElement('button', {
      type: 'button',
      'data-speed-btn': 'true',
      className: 'btn-apple border border-border-primary shrink-0 touch-target-expand font-mono tabular-nums',
      title: i18n.t('common.playbackSpeed'),
      'aria-label': `${i18n.t('common.playbackSpeed')}: ${this.speed}×`,
      style: {
        height: '34px',
        padding: '0 8px',
        fontSize: '11px',
        fontWeight: '700'
      },
      onclick: (e) => {
        e.stopPropagation();
        this.options.onSpeedToggle?.();
      }
    }, [`${this.speed}×`]);

    controlsContainer.appendChild(this.resetBtn);
    controlsContainer.appendChild(this.prevBtn);
    controlsContainer.appendChild(this.autoBtn);
    controlsContainer.appendChild(this.nextBtn);
    controlsContainer.appendChild(this.speedBtn);
    this.el.appendChild(controlsContainer);

    // Micro progress bar (2.5px) along the bottom edge
    this.progressBar = createElement('div', {
      className: 'absolute bottom-0 left-0 right-0 h-[2.5px] bg-black/5 dark:bg-white/10 overflow-hidden'
    });
    this.progressFill = createElement('div', {
      className: 'h-full bg-accent-blue transition-all duration-300 ease-out',
      style: { width: '0%' }
    });
    this.progressBar.appendChild(this.progressFill);
    this.el.appendChild(this.progressBar);

    this.container.appendChild(this.el);
  }

  updateUI() {
    if (!this.el) return;

    if (this.moves.length === 0) {
      this.stepTitleEl.textContent = '0/0';
      this.moveCodeEl.textContent = '-';
      this.doubleBadgeEl?.classList.add('hidden');
      this.moveDescEl.textContent = i18n.t('status.solveReady');
      if (this.progressFill) {
        this.progressFill.style.width = '0%';
      }
      this.show(false);
      return;
    }

    // Dynamic progress bar update
    const progressPercent = this.moves.length > 0
      ? Math.min(100, Math.max(0, (this.currentStep / this.moves.length) * 100))
      : 0;
    if (this.progressFill) {
      this.progressFill.style.width = `${progressPercent}%`;
    }

    // Update Counter
    this.stepTitleEl.textContent = `${this.currentStep}/${this.moves.length}`;

    // Update current phase chip
    if (this.phaseChipEl) {
      const activePhase = this.findActivePhase();
      if (activePhase) {
        this.phaseChipEl.textContent = getShortPhaseLabel(activePhase);
        this.phaseChipEl.classList.remove('hidden');
      } else {
        this.phaseChipEl.classList.add('hidden');
      }
    }

    // Update Move Instruction text (always synced to the NEXT move matching 3D arrow)
    if (this.currentStep < this.moves.length) {
      const nextMove = this.moves[this.currentStep];
      const desc = describeMove(nextMove, i18n);
      const spaceIdx = desc.indexOf(' ');
      const token = spaceIdx !== -1 ? desc.slice(0, spaceIdx) : desc;
      const detail = spaceIdx !== -1 ? desc.slice(spaceIdx + 1).replace(/^\(|\)$/g, '') : '';
      const halfTurn = isDoubleTurn(token);

      this.moveCodeEl.textContent = token;
      this.moveCodeEl.className = halfTurn
        ? 'text-sm font-extrabold font-mono text-amber-600 dark:text-amber-300 bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 rounded-md tracking-wide shrink-0 min-w-[28px] text-center shadow-[0_0_10px_rgba(245,158,11,0.22)]'
        : 'text-sm font-extrabold font-mono text-sky-600 dark:text-sky-300 bg-sky-500/12 border border-sky-500/25 px-1.5 py-0.5 rounded-md tracking-wide shrink-0 min-w-[28px] text-center';
      this.doubleBadgeEl?.classList.toggle('hidden', !halfTurn);
      this.moveDescEl.textContent = i18n.t('common.nextMoveHint', { desc: detail });
    } else {
      this.moveCodeEl.textContent = '✓';
      this.moveCodeEl.className = 'text-sm font-extrabold text-emerald-500 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded-md shrink-0 min-w-[28px] text-center';
      this.doubleBadgeEl?.classList.add('hidden');
      this.moveDescEl.textContent = i18n.t('lblStage.allSolved');
    }

    // Toggle disabled state of buttons
    this.syncDisabledState();

    this.show(this.visible);
  }

  findActivePhase() {
    if (!this.phases.length || !this.moves.length) return null;
    const probeIdx = this.currentStep >= this.moves.length
      ? this.moves.length - 1
      : this.currentStep;
    for (let i = this.phases.length - 1; i >= 0; i -= 1) {
      const p = this.phases[i];
      const end = typeof p.endIdx === 'number'
        ? p.endIdx
        : (i < this.phases.length - 1 ? this.phases[i + 1].startIdx : this.moves.length);
      if (end > p.startIdx && probeIdx >= p.startIdx) {
        return p;
      }
    }
    return this.phases[0] || null;
  }

  syncDisabledState() {
    if (!this.resetBtn) return;
    this.resetBtn.disabled = this.disabled || (this.currentStep === 0) || this.playing;
    this.prevBtn.disabled = this.disabled || (this.currentStep === 0) || this.playing;
    this.nextBtn.disabled = this.disabled || (this.currentStep >= this.moves.length) || this.playing;
    if (this.autoBtn) {
      this.autoBtn.disabled = (this.disabled && !this.playing) || (this.currentStep >= this.moves.length && !this.playing);
    }
  }

  updatePlayState() {
    if (!this.autoBtn) return;
    const label = this.autoBtn.querySelector('span');
    this.autoBtn.setAttribute('aria-pressed', this.playing ? 'true' : 'false');
    if (this.playing) {
      if (label) label.textContent = i18n.t('common.stopPlay');
      this.autoBtn.title = i18n.t('common.stopPlay');
      this.autoBtn.classList.add('text-red-500', 'border-red-500/20', 'bg-red-500/5', 'dark:bg-red-500/10');
      this.autoBtn.classList.remove('bg-black/5', 'dark:bg-white/10');
    } else {
      if (label) label.textContent = i18n.t('common.autoPlay');
      this.autoBtn.title = i18n.t('common.autoPlay');
      this.autoBtn.classList.remove('text-red-500', 'border-red-500/20', 'bg-red-500/5', 'dark:bg-red-500/10');
      this.autoBtn.classList.add('bg-black/5', 'dark:bg-white/10');
    }

    this.syncDisabledState();
  }

  updateLabels() {
    if (!this.el) return;
    const label = this.autoBtn.querySelector('span');
    if (label) label.textContent = this.playing ? i18n.t('common.stopPlay') : i18n.t('common.autoPlay');
    this.autoBtn.title = this.playing ? i18n.t('common.stopPlay') : i18n.t('common.autoPlay');
    this.resetBtn.title = i18n.t('common.resetPlay');
    this.prevBtn.title = i18n.t('common.prevStep');
    this.nextBtn.title = i18n.t('common.nextStep');
    const nextLabel = this.nextBtn.querySelector('span');
    if (nextLabel) nextLabel.textContent = i18n.t('common.nextStep');
    this.setSpeed(this.speed);
    this.updateUI();
  }

  createPlayIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.style.width = '14px';
    svg.style.height = '14px';
    svg.style.display = 'block';
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M5.055 7.06C3.805 6.347 2.25 7.25 2.25 8.69v8.122c0 1.44 1.555 2.343 2.805 1.628L12 14.471v2.34c0 1.44 1.555 2.343 2.805 1.628l7.108-4.061c1.26-.72 1.26-2.536 0-3.256L14.805 7.06C13.555 6.347 12 7.25 12 8.69v2.34L5.055 7.06z');
    svg.appendChild(path);
    return svg;
  }

  createResetIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.5');
    svg.style.width = '12px';
    svg.style.height = '12px';
    svg.style.display = 'block';
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99');
    svg.appendChild(path);
    return svg;
  }

  createPrevIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.style.width = '12px';
    svg.style.height = '12px';
    svg.style.display = 'block';
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M9.195 18.44c1.25.713 2.805-.19 2.805-1.43V8.69c0-1.24-1.555-2.143-2.805-1.43L2.087 11.32c-1.26.72-1.26 2.536 0 3.256l7.108 3.861zm9-8.12v8.12c0 1.24-1.555 2.143-2.805 1.43L8.282 14.471c-1.26-.72-1.26-2.536 0-3.256L15.39 7.06c1.25-.713 2.805.19 2.805 1.43z');
    svg.appendChild(path);
    return svg;
  }
}
