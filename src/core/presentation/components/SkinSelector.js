import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';

const SKIN_STORAGE_KEY = 'rubik-skin';

const SKIN_OPTIONS = [
  { id: 'classic', textKey: 'common.skinClassic', dotBg: '#1d1d1f' },
  { id: 'stickerless', textKey: 'common.skinStickerless', dotBg: 'linear-gradient(135deg, #00e676 0%, #2979ff 50%, #ffea00 100%)' },
  { id: 'carbon', textKey: 'common.skinCarbon', dotBg: 'repeating-linear-gradient(45deg, #222 0 2px, #3b3b40 2px 4px)' }
];

export function getSavedSkin() {
  try {
    const saved = localStorage.getItem(SKIN_STORAGE_KEY);
    if (saved === 'classic' || saved === 'stickerless' || saved === 'carbon') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'classic';
}

export class SkinSelector {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onChange, activeSkin, insertBeforeEl
    this.activeSkin = options.activeSkin || getSavedSkin();
    this.open = false;
    this.optionButtons = new Map();
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateLabels());
  }

  render() {
    this.wrapper = createElement('div', {
      className: 'relative'
    });

    this.triggerBtn = createElement('button', {
      id: 'skinMenuBtn',
      type: 'button',
      className: 'btn-apple touch-target-expand w-9 h-9 sm:w-auto sm:h-8 px-0 sm:px-2.5 justify-center text-[11px] font-semibold rounded-xl border border-border-primary sm:border-transparent bg-surface-panel/75 sm:bg-transparent backdrop-blur-md sm:backdrop-blur-none flex items-center gap-1 shadow-sm sm:shadow-none sm:hover:bg-black/5 dark:sm:hover:bg-white/10',
      'aria-haspopup': 'true',
      'aria-expanded': 'false',
      'data-i18n-title': 'common.skinMenu',
      title: i18n.t('common.skinMenu'),
      onclick: (e) => {
        e.stopPropagation();
        this.togglePopover();
      }
    }, [
      this.createSkinIcon(),
      createElement('span', { className: 'sr-only sm:not-sr-only', 'data-i18n': 'common.skinMenu' }, [
        i18n.t('common.skinMenu')
      ])
    ]);

    this.popoverEl = createElement('div', {
      id: 'skinPopover',
      role: 'tablist',
      'aria-label': i18n.t('common.skinMenu'),
      className: 'hidden absolute right-0 top-full mt-1.5 z-50 p-1.5 rounded-xl card-apple min-w-[156px] flex flex-col gap-1 shadow-xl'
    });

    for (const skin of SKIN_OPTIONS) {
      const btn = createElement('button', {
        type: 'button',
        role: 'tab',
        'data-i18n': skin.textKey,
        'aria-selected': skin.id === this.activeSkin ? 'true' : 'false',
        style: { '--skin-dot': skin.dotBg },
        className: [
          'w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer border-0 bg-transparent transition-colors',
          "before:content-[''] before:w-3.5 before:h-3.5 before:rounded-full before:border before:border-black/20 dark:before:border-white/25 before:shrink-0 before:[background:var(--skin-dot)]"
        ].join(' '),
        onclick: (e) => {
          e.stopPropagation();
          this.selectSkin(skin.id);
        }
      }, [i18n.t(skin.textKey)]);

      this.optionButtons.set(skin.id, btn);
      this.popoverEl.appendChild(btn);
    }

    this.wrapper.appendChild(this.triggerBtn);
    this.wrapper.appendChild(this.popoverEl);

    if (this.options.insertBeforeEl && this.options.insertBeforeEl.parentNode === this.container) {
      this.container.insertBefore(this.wrapper, this.options.insertBeforeEl);
    } else {
      this.container.appendChild(this.wrapper);
    }

    this._onDocPointerDown = (e) => {
      if (this.open && !this.wrapper.contains(e.target)) {
        this.setOpen(false);
      }
    };
    this._onKeyDown = (e) => {
      if (this.open && e.key === 'Escape') {
        this.setOpen(false);
        this.triggerBtn?.focus();
      }
    };
    document.addEventListener('pointerdown', this._onDocPointerDown);
    document.addEventListener('keydown', this._onKeyDown);

    this.updateSelectionUI();
  }

  togglePopover() {
    this.setOpen(!this.open);
  }

  setOpen(nextOpen) {
    this.open = Boolean(nextOpen);
    this.popoverEl.classList.toggle('hidden', !this.open);
    this.triggerBtn.setAttribute('aria-expanded', this.open ? 'true' : 'false');
    this.triggerBtn.classList.toggle('bg-accent-blue/20', this.open);
    this.triggerBtn.classList.toggle('sm:bg-accent-blue/20', this.open);
    this.triggerBtn.classList.toggle('text-accent-blue', this.open);
  }

  selectSkin(skinId) {
    this.activeSkin = skinId;
    try {
      localStorage.setItem(SKIN_STORAGE_KEY, skinId);
    } catch {
      // Ignore storage errors
    }
    this.updateSelectionUI();
    this.options.onChange?.(skinId);
    this.setOpen(false);
  }

  updateSelectionUI() {
    for (const [id, btn] of this.optionButtons.entries()) {
      const selected = id === this.activeSkin;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
      if (selected) {
        btn.classList.add(
          'bg-accent-blue/15',
          'text-accent-blue',
          'font-semibold',
          "after:content-['✓']",
          'after:ml-auto',
          'after:text-[11px]',
          'after:font-bold'
        );
        btn.classList.remove('text-text-primary', 'hover:bg-black/5', 'dark:hover:bg-white/10');
      } else {
        btn.classList.remove(
          'bg-accent-blue/15',
          'text-accent-blue',
          'font-semibold',
          "after:content-['✓']",
          'after:ml-auto',
          'after:text-[11px]',
          'after:font-bold'
        );
        btn.classList.add('text-text-primary', 'hover:bg-black/5', 'dark:hover:bg-white/10');
      }
    }
  }

  updateLabels() {
    if (!this.triggerBtn) return;
    this.triggerBtn.title = i18n.t('common.skinMenu');
    this.popoverEl?.setAttribute('aria-label', i18n.t('common.skinMenu'));
  }

  createSkinIcon() {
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
    path.setAttribute('d', 'M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9');
    svg.appendChild(path);
    return svg;
  }
}
