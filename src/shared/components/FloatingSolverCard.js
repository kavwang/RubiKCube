import { createElement } from '../utils/dom-helpers.js';
import i18n from '../../i18n/i18n.js';
import { describeMove } from '../utils/move-description.js';

export class FloatingSolverCard {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onReset, onPrev, onNext, onAutoToggle
    this.visible = false;
    this.currentStep = 0;
    this.moves = [];
    this.playing = false;
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateLabels());
  }

  setSteps(moves, currentStep = 0) {
    this.moves = moves;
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

  show(visible) {
    this.visible = visible;
    if (visible && this.moves.length > 0) {
      this.el.classList.remove('hidden', 'opacity-0', 'translate-y-2');
    } else {
      this.el.classList.add('hidden', 'opacity-0', 'translate-y-2');
    }
  }

  render() {
    // Floating glassmorphic card on the 3D viewport
    this.el = createElement('div', {
      className: 'absolute top-4 left-4 p-3.5 rounded-2xl border border-white/10 dark:border-white/10 bg-white/70 dark:bg-black/55 backdrop-blur-md text-text-primary flex flex-col gap-2.5 shadow-xl transition-all duration-300 z-30 w-[240px] hidden opacity-0 translate-y-2 select-none'
    });

    // Header: Step count & Auto Play
    const header = createElement('div', {
      className: 'flex items-center justify-between border-b border-border-primary dark:border-white/10 pb-1.5'
    });

    this.stepTitleEl = createElement('span', {
      className: 'text-[11px] font-bold text-accent-blue uppercase tracking-wider'
    }, ['STEP 0 / 0']);

    this.autoBtn = createElement('button', {
      className: 'btn-apple text-[10px] font-semibold px-2 py-0.5 rounded-lg border border-border-primary bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 active:scale-95 transition-all text-text-primary flex items-center gap-1',
      onclick: (e) => {
        e.stopPropagation();
        this.options.onAutoToggle && this.options.onAutoToggle();
      }
    }, [
      createElement('span', {}, [i18n.t('common.autoPlay')])
    ]);

    header.appendChild(this.stepTitleEl);
    header.appendChild(this.autoBtn);
    this.el.elHeader = header;
    this.el.appendChild(header);

    // Body: Big Move Instruction
    this.moveContainer = createElement('div', {
      className: 'py-0.5 flex flex-col gap-0.5'
    });

    this.moveCodeEl = createElement('div', {
      className: 'text-2xl font-extrabold text-accent-blue tracking-wide'
    }, ['-']);

    this.moveDescEl = createElement('div', {
      className: 'text-[11px] text-text-secondary font-medium truncate'
    }, ['Ready']);

    this.moveContainer.appendChild(this.moveCodeEl);
    this.moveContainer.appendChild(this.moveDescEl);
    this.el.appendChild(this.moveContainer);

    // Footer: Icon-only buttons row
    const footer = createElement('div', {
      className: 'grid grid-cols-3 gap-2 border-t border-border-primary dark:border-white/10 pt-2'
    });

    this.resetBtn = createElement('button', {
      className: 'btn-apple w-full h-8 rounded-lg border border-border-primary bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 active:scale-95 transition-all p-0 flex items-center justify-center text-text-primary',
      title: i18n.t('common.resetPlay'),
      onclick: (e) => {
        e.stopPropagation();
        this.options.onReset && this.options.onReset();
      }
    }, [
      this.createResetIcon()
    ]);

    this.prevBtn = createElement('button', {
      className: 'btn-apple w-full h-8 rounded-lg border border-border-primary bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 active:scale-95 transition-all p-0 flex items-center justify-center text-text-primary',
      title: i18n.t('common.prevStep'),
      onclick: (e) => {
        e.stopPropagation();
        this.options.onPrev && this.options.onPrev();
      }
    }, [
      this.createPrevIcon()
    ]);

    this.nextBtn = createElement('button', {
      className: 'btn-apple w-full h-8 rounded-lg bg-accent-blue text-white hover:bg-accent-blue/90 active:scale-95 transition-all p-0 flex items-center justify-center shadow-md shadow-accent-blue/15',
      title: i18n.t('common.nextStep'),
      onclick: (e) => {
        e.stopPropagation();
        this.options.onNext && this.options.onNext();
      }
    }, [
      this.createPlayIcon()
    ]);

    footer.appendChild(this.resetBtn);
    footer.appendChild(this.prevBtn);
    footer.appendChild(this.nextBtn);
    this.el.appendChild(footer);

    this.container.appendChild(this.el);
  }

  updateUI() {
    if (!this.el) return;

    if (this.moves.length === 0) {
      this.stepTitleEl.textContent = i18n.t('common.stepsTitle') + ' 0 / 0';
      this.moveCodeEl.textContent = '-';
      this.moveDescEl.textContent = i18n.t('status.solveReady');
      this.show(false);
      return;
    }

    // Update Counter
    this.stepTitleEl.textContent = `${i18n.t('common.stepsTitle') || '步驟'} ${this.currentStep} / ${this.moves.length}`;

    // Update Move Instruction text
    if (this.currentStep === 0) {
      this.moveCodeEl.textContent = i18n.t('common.start') || 'START';
      this.moveCodeEl.className = 'text-lg font-bold text-text-secondary tracking-wide';
      this.moveDescEl.textContent = i18n.t('status.solveReady') || '準備解題';
    } else {
      const move = this.moves[this.currentStep - 1];
      const desc = describeMove(move, i18n);
      const spaceIdx = desc.indexOf(' ');
      
      this.moveCodeEl.textContent = spaceIdx !== -1 ? desc.substring(0, spaceIdx) : desc;
      this.moveCodeEl.className = 'text-2xl font-extrabold text-accent-blue tracking-wide';
      this.moveDescEl.textContent = spaceIdx !== -1 ? desc.substring(spaceIdx + 1) : '';
    }

    // Toggle disabled state of buttons
    this.resetBtn.disabled = (this.currentStep === 0) || this.playing;
    this.prevBtn.disabled = (this.currentStep === 0) || this.playing;
    this.nextBtn.disabled = (this.currentStep === this.moves.length) || this.playing;

    this.show(this.visible);
  }

  updatePlayState() {
    if (!this.autoBtn) return;
    const label = this.autoBtn.querySelector('span');
    if (this.playing) {
      if (label) label.textContent = i18n.t('common.stopPlay');
      this.autoBtn.classList.add('text-red-500', 'border-red-500/20', 'bg-red-500/5', 'dark:bg-red-500/10');
      this.autoBtn.classList.remove('bg-black/5', 'dark:bg-white/10');
    } else {
      if (label) label.textContent = i18n.t('common.autoPlay');
      this.autoBtn.classList.remove('text-red-500', 'border-red-500/20', 'bg-red-500/5', 'dark:bg-red-500/10');
      this.autoBtn.classList.add('bg-black/5', 'dark:bg-white/10');
    }

    this.resetBtn.disabled = this.playing;
    this.prevBtn.disabled = this.playing;
    this.nextBtn.disabled = this.playing;
  }

  updateLabels() {
    if (!this.el) return;
    this.autoBtn.querySelector('span').textContent = this.playing ? i18n.t('common.stopPlay') : i18n.t('common.autoPlay');
    this.resetBtn.title = i18n.t('common.resetPlay');
    this.prevBtn.title = i18n.t('common.prevStep');
    this.nextBtn.title = i18n.t('common.nextStep');
    this.updateUI();
  }

  createPlayIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4');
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
    svg.setAttribute('class', 'w-3.5 h-3.5');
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
    svg.setAttribute('class', 'w-3.5 h-3.5');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M9.195 18.44c1.25.713 2.805-.19 2.805-1.43V8.69c0-1.24-1.555-2.143-2.805-1.43L2.087 11.32c-1.26.72-1.26 2.536 0 3.256l7.108 3.861zm9-8.12v8.12c0 1.24-1.555 2.143-2.805 1.43L8.282 14.471c-1.26-.72-1.26-2.536 0-3.256L15.39 7.06c1.25-.713 2.805.19 2.805 1.43z');
    svg.appendChild(path);
    return svg;
  }
}
