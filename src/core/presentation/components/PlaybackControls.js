import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';

export class PlaybackControls {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onReset, onPrev, onNext, onAutoToggle
    this.playing = false;
    this.disabled = false;
    this.currentStep = 0;
    this.totalSteps = 0;
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateLabels());
  }

  setPlaying(playing) {
    this.playing = playing;
    this.updateUI();
  }

  setDisabled(disabled) {
    this.disabled = disabled;
    this.updateUI();
  }

  setStepInfo(currentStep, totalSteps) {
    this.currentStep = currentStep;
    this.totalSteps = totalSteps;
    this.updateUI();
  }

  show(visible) {
    if (visible) {
      this.wrapper.classList.remove('hidden');
    } else {
      this.wrapper.classList.add('hidden');
    }
  }

  render() {
    // Weighted 12-column horizontal grid (mobile only; desktop uses FloatingSolverCard)
    // Gives "Next Step" significantly larger width & height than "Auto Play"
    this.wrapper = createElement('div', {
      className: 'playback-controls grid md:hidden grid-cols-12 gap-1.5 w-full items-center select-none'
    });

    // 1. Reset Button [ ↺ ]
    this.resetBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand col-span-2 flex items-center justify-center h-11 px-1 text-[11px] font-medium rounded-xl border border-border-primary',
      title: i18n.t('common.resetPlay'),
      onclick: () => this.options.onReset && this.options.onReset()
    }, [
      this.createResetIcon(),
      createElement('span', { 'data-i18n': 'common.resetPlay', className: 'sr-only' }, [i18n.t('common.resetPlay')])
    ]);

    // 2. Prev Button [ ◀ ]
    this.prevBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand col-span-2 flex items-center justify-center h-11 px-1 text-[11px] font-medium rounded-xl border border-border-primary',
      title: i18n.t('common.prevStep'),
      onclick: () => this.options.onPrev && this.options.onPrev()
    }, [
      this.createPrevIcon(),
      createElement('span', { 'data-i18n': 'common.prevStep', className: 'sr-only' }, [i18n.t('common.prevStep')])
    ]);

    // 3. Auto Button [ ▶ 自動 ] (compact secondary)
    this.autoIcon = this.createAutoIcon();
    this.stopIcon = this.createStopIcon();
    this.stopIcon.classList.add('hidden');
    this.autoTextSpan = createElement('span', { 'data-i18n': 'common.autoPlay', className: 'truncate' }, [i18n.t('common.autoPlay')]);

    this.autoBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand col-span-3 flex items-center justify-center gap-1 h-11 px-1.5 text-[11px] font-medium rounded-xl border border-border-primary',
      title: i18n.t('common.autoPlay'),
      'aria-pressed': 'false',
      onclick: () => this.options.onAutoToggle && this.options.onAutoToggle()
    }, [
      this.autoIcon,
      this.stopIcon,
      this.autoTextSpan
    ]);

    // 4. Next Button [ 下一步 ▶ ] (dominant hero CTA — wider & taller than Auto Play)
    this.nextBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple btn-apple-primary touch-target-expand col-span-5 flex items-center justify-center gap-1.5 h-11 min-h-[48px] px-3 text-sm font-extrabold tracking-wide rounded-xl shadow-lg shadow-sky-500/35 ring-1 ring-sky-300/40',
      title: i18n.t('common.nextStep'),
      onclick: () => this.options.onNext && this.options.onNext()
    }, [
      createElement('span', { 'data-i18n': 'common.nextStep', className: 'truncate' }, [i18n.t('common.nextStep')]),
      this.createPlayIcon()
    ]);

    this.wrapper.appendChild(this.resetBtn);
    this.wrapper.appendChild(this.prevBtn);
    this.wrapper.appendChild(this.autoBtn);
    this.wrapper.appendChild(this.nextBtn);

    this.container.appendChild(this.wrapper);
    this.updateUI();
  }

  updateUI() {
    if (!this.nextBtn) return;

    const atStart = this.currentStep <= 0;
    const atEnd = this.totalSteps > 0 && this.currentStep >= this.totalSteps;
    this.nextBtn.disabled = this.disabled || atEnd || this.playing;
    this.prevBtn.disabled = this.disabled || atStart || this.playing;
    this.resetBtn.disabled = this.disabled || atStart || this.playing;
    this.autoBtn.disabled = (this.disabled && !this.playing) || (atEnd && !this.playing);
    this.autoBtn.setAttribute('aria-pressed', this.playing ? 'true' : 'false');

    if (this.playing) {
      this.autoTextSpan.textContent = i18n.t('common.stopPlay');
      this.autoTextSpan.setAttribute('data-i18n', 'common.stopPlay');
      this.autoBtn.title = i18n.t('common.stopPlay');
      this.autoBtn.classList.add('btn-apple-danger', 'border-red-500/20');
      this.autoIcon.classList.add('hidden');
      this.stopIcon.classList.remove('hidden');
    } else {
      this.autoTextSpan.textContent = i18n.t('common.autoPlay');
      this.autoTextSpan.setAttribute('data-i18n', 'common.autoPlay');
      this.autoBtn.title = i18n.t('common.autoPlay');
      this.autoBtn.classList.remove('btn-apple-danger', 'border-red-500/20');
      this.autoIcon.classList.remove('hidden');
      this.stopIcon.classList.add('hidden');
    }
  }

  updateLabels() {
    if (!this.nextBtn) return;
    const nextSpan = this.nextBtn.querySelector('span');
    if (nextSpan) nextSpan.textContent = i18n.t('common.nextStep');
    this.nextBtn.title = i18n.t('common.nextStep');

    const prevSpan = this.prevBtn.querySelector('span');
    if (prevSpan) prevSpan.textContent = i18n.t('common.prevStep');
    this.prevBtn.title = i18n.t('common.prevStep');

    const resetSpan = this.resetBtn.querySelector('span');
    if (resetSpan) resetSpan.textContent = i18n.t('common.resetPlay');
    this.resetBtn.title = i18n.t('common.resetPlay');

    const textSpan = this.autoBtn.querySelector('span');
    if (textSpan) {
      textSpan.textContent = this.playing ? i18n.t('common.stopPlay') : i18n.t('common.autoPlay');
    }
    this.autoBtn.title = this.playing ? i18n.t('common.stopPlay') : i18n.t('common.autoPlay');
  }

  createPlayIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-[18px] h-[18px] shrink-0');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M5.055 7.06C3.805 6.347 2.25 7.25 2.25 8.69v8.122c0 1.44 1.555 2.343 2.805 1.628L12 14.471v2.34c0 1.44 1.555 2.343 2.805 1.628l7.108-4.061c1.26-.72 1.26-2.536 0-3.256L14.805 7.06C13.555 6.347 12 7.25 12 8.69v2.34L5.055 7.06z');
    svg.appendChild(path);
    return svg;
  }

  createAutoIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-3.5 h-3.5 shrink-0');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M8 5.14v14c0 .866-.464 1.16-1.127.766l-5.11-3.036c-.664-.395-.664-1.066 0-1.46l5.11-3.036c.663-.395 1.127-.1 1.127.766zM22.5 12c0 5.247-4.253 9.5-9.5 9.5a.75.75 0 010-1.5 8 8 0 100-16 .75.75 0 010-1.5c5.247 0 9.5 4.253 9.5 9.5z');
    svg.appendChild(path);
    return svg;
  }

  createStopIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-3.5 h-3.5 text-red-500 shrink-0');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M5.25 5.25h13.5v13.5H5.25z');
    svg.appendChild(path);
    return svg;
  }

  createResetIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.5');
    svg.setAttribute('class', 'w-4 h-4 shrink-0');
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
    svg.setAttribute('class', 'w-4 h-4 shrink-0');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M9.195 18.44c1.25.713 2.805-.19 2.805-1.43V8.69c0-1.24-1.555-2.143-2.805-1.43L2.087 11.32c-1.26.72-1.26 2.536 0 3.256l7.108 3.861zm9-8.12v8.12c0 1.24-1.555 2.143-2.805 1.43L8.282 14.471c-1.26-.72-1.26-2.536 0-3.256L15.39 7.06c1.25-.713 2.805.19 2.805 1.43z');
    svg.appendChild(path);
    return svg;
  }
}
