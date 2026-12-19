import { createElement } from '../dom-helpers.js';
import soundFX from '../../infrastructure/sound-fx.js';
import i18n from '../../i18n/i18n.js';

export class SoundToggle {
  constructor(container) {
    this.container = container;
    this.init();
  }

  init() {
    this.render();
    soundFX.onChange(() => this.updateUI());
    i18n.onLanguageChange(() => {
      if (this.button) {
        this.button.title = i18n.t('common.soundToggle');
      }
    });
  }

  render() {
    this.button = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand w-9 h-9 sm:w-10 sm:h-10 flex items-center justify-center p-0 rounded-full',
      'aria-label': 'Toggle Sound',
      'aria-pressed': soundFX.enabled ? 'true' : 'false',
      'data-i18n-title': 'common.soundToggle',
      title: i18n.t('common.soundToggle'),
      onclick: () => soundFX.toggle()
    });
    this.updateUI();
    this.container.appendChild(this.button);
  }

  updateUI() {
    if (!this.button) return;
    const on = soundFX.enabled;
    this.button.setAttribute('aria-pressed', on ? 'true' : 'false');
    this.button.innerHTML = on
      ? `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-4 h-4 sm:w-5 sm:h-5"><path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" /></svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="w-4 h-4 sm:w-5 sm:h-5 text-text-secondary"><path stroke-linecap="round" stroke-linejoin="round" d="M17.25 9.75L19.5 12m0 0l2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6l4.72-4.72a.75.75 0 011.28.531V19.94a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.506-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.395C2.806 8.757 3.63 8.25 4.51 8.25H6.75z" /></svg>`;
  }
}
