import { createElement } from '../utils/dom-helpers.js';
import i18n from '../../i18n/i18n.js';

export class SegmentedControl {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // segments [{ id, textKey }], onChange, activeId
    this.activeId = options.activeId || options.segments[0].id;
    this.disabled = false;
    this.buttons = {};
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateLabels());
  }

  select(id) {
    if (this.disabled || this.activeId === id) return;
    this.activeId = id;
    this.updateUI();
    if (this.options.onChange) {
      this.options.onChange(id);
    }
  }

  setDisabled(disabled) {
    this.disabled = Boolean(disabled);
    if (this.controlEl) {
      this.controlEl.classList.toggle('opacity-60', this.disabled);
    }
    Object.values(this.buttons).forEach((btn) => {
      btn.disabled = this.disabled;
    });
  }

  /** Updates active segment visually without triggering onChange. */
  setActive(id) {
    if (this.activeId === id) return;
    this.activeId = id;
    this.updateUI();
  }

  render() {
    this.controlEl = createElement('div', {
      className: 'segmented-control w-full',
      role: 'tablist'
    });

    this.options.segments.forEach(seg => {
      const btn = createElement('button', {
        type: 'button',
        role: 'tab',
        'aria-selected': seg.id === this.activeId ? 'true' : 'false',
        className: 'segmented-btn disabled:cursor-not-allowed',
        'data-i18n': seg.textKey,
        onclick: () => this.select(seg.id)
      }, [
        i18n.t(seg.textKey)
      ]);

      this.buttons[seg.id] = btn;
      this.controlEl.appendChild(btn);
    });

    this.updateUI();
    this.container.appendChild(this.controlEl);
  }

  updateUI() {
    Object.entries(this.buttons).forEach(([id, btn]) => {
      const isActive = id === this.activeId;
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      if (isActive) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });
  }

  updateLabels() {
    this.options.segments.forEach(seg => {
      const btn = this.buttons[seg.id];
      if (btn) {
        btn.textContent = i18n.t(seg.textKey);
      }
    });
  }
}
