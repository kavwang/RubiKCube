import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';

export const PALETTE_COLORS = {
  U: { hex: "#ffffff", nameKey: "colors.white" },
  R: { hex: "#e63946", nameKey: "colors.red" },
  F: { hex: "#00e676", nameKey: "colors.green" },
  D: { hex: "#ffea00", nameKey: "colors.yellow" },
  L: { hex: "#ff6d00", nameKey: "colors.orange" },
  B: { hex: "#2979ff", nameKey: "colors.blue" }
};

export class ColorPalette {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onColorSelect, activeColor, size
    this.size = options.size || 3;
    this.targetCount = this.size * this.size;
    this.activeColor = options.activeColor || 'U';
    this.counts = {
      U: this.targetCount,
      R: this.targetCount,
      F: this.targetCount,
      D: this.targetCount,
      L: this.targetCount,
      B: this.targetCount
    };
    this.buttons = {};
    this.compactButtons = {};
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateLabels());
  }

  select(colorKey) {
    this.activeColor = colorKey;
    this.updateUI();
    if (this.options.onColorSelect) {
      this.options.onColorSelect(colorKey);
    }
  }

  setDimmed(dimmed) {
    if (!this.paletteEl) return;
    this.paletteEl.classList.toggle('opacity-50', Boolean(dimmed));
  }

  updateCounts(stickerState) {
    const nextCounts = { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 };
    if (stickerState && typeof stickerState.values === 'function') {
      for (const face of stickerState.values()) {
        if (face && Object.prototype.hasOwnProperty.call(nextCounts, face)) {
          nextCounts[face] += 1;
        }
      }
    }
    this.counts = nextCounts;
    this.renderCounts();
  }

  renderCounts() {
    Object.entries(this.buttons).forEach(([key, { countBadge }]) => {
      if (!countBadge) return;
      const count = this.counts[key] ?? 0;
      const isComplete = count === this.targetCount;
      countBadge.textContent = `${count}/${this.targetCount}`;
      countBadge.className = isComplete
        ? 'color-count-badge ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded-md tabular-nums shrink-0 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 font-semibold'
        : 'color-count-badge ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded-md tabular-nums shrink-0 text-amber-600 dark:text-amber-400 bg-amber-500/15 font-bold';
    });

    Object.entries(this.compactButtons).forEach(([key, { btn }]) => {
      const info = PALETTE_COLORS[key];
      const count = this.counts[key] ?? 0;
      btn.setAttribute('aria-label', `${i18n.t(info.nameKey)} (${count}/${this.targetCount})`);
    });
  }

  render() {
    this.paletteEl = createElement('div', {
      className: 'grid grid-cols-3 gap-1.5 sm:gap-2 w-full color-palette-grid transition-opacity duration-200',
      role: 'radiogroup',
      'aria-label': i18n.t('colors.palette') || 'Color Palette'
    });

    Object.entries(PALETTE_COLORS).forEach(([key, info]) => {
      const isWhite = key === 'U';
      const swatchClasses = [
        'w-4 h-4 rounded border border-black/10 shrink-0 transition-transform duration-200 flex items-center justify-center',
        isWhite
          ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.15)]'
          : 'shadow-[inset_0_1px_1px_rgba(255,255,255,0.4),0_1px_3px_rgba(0,0,0,0.28)]'
      ].filter(Boolean).join(' ');

      const checkColorClass = (key === 'U' || key === 'D') ? 'text-black/80' : 'text-white';
      const checkmark = createElement('span', {
        className: `checkmark text-[10px] leading-none font-bold select-none ${checkColorClass} hidden`
      }, ['✓']);

      const swatch = createElement('span', {
        className: swatchClasses,
        style: { backgroundColor: info.hex }
      }, [checkmark]);

      const label = createElement('span', {
        className: 'text-xs font-medium text-text-primary truncate'
      }, [
        i18n.t(info.nameKey)
      ]);

      const countBadge = createElement('span', {
        className: 'color-count-badge ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded-md tabular-nums shrink-0 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 font-semibold'
      }, [
        `${this.counts[key]}/${this.targetCount}`
      ]);

      const isSelected = key === this.activeColor;

      const btn = createElement('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': isSelected ? 'true' : 'false',
        className: 'btn-apple touch-target-expand flex items-center justify-start gap-1.5 px-2 py-2 rounded-xl border border-border-primary hover:border-accent-blue/30 transition-all duration-200',
        onclick: () => this.select(key)
      }, [
        swatch,
        label,
        countBadge
      ]);

      this.buttons[key] = { btn, swatch, label, countBadge, checkmark };
      this.paletteEl.appendChild(btn);
    });

    this.updateUI();
    this.renderCounts();
    this.container.appendChild(this.paletteEl);
  }

  /** Renders a compact single-row 6-color bar synced with the main palette (for mobile collapsed dock). */
  renderCompactBar(targetContainer) {
    const bar = createElement('div', {
      className: 'grid grid-cols-6 gap-2 w-full compact-color-bar',
      role: 'radiogroup',
      'aria-label': i18n.t('colors.palette') || 'Quick Color Palette'
    });

    Object.entries(PALETTE_COLORS).forEach(([key, info]) => {
      const checkColorClass = (key === 'U' || key === 'D') ? 'text-black/85' : 'text-white';
      const checkmark = createElement('span', {
        className: `text-[11px] font-bold leading-none select-none ${checkColorClass} hidden`
      }, ['✓']);

      const swatch = createElement('span', {
        className: `w-7 h-7 rounded-full border border-black/20 flex items-center justify-center transition-transform duration-150 ${key === 'U' ? 'shadow-[inset_0_0_0_1px_rgba(0,0,0,0.18)]' : ''}`,
        style: { backgroundColor: info.hex }
      }, [checkmark]);

      const count = this.counts[key] ?? 0;
      const btn = createElement('button', {
        type: 'button',
        role: 'radio',
        'aria-checked': key === this.activeColor ? 'true' : 'false',
        'aria-label': `${i18n.t(info.nameKey)} (${count}/${this.targetCount})`,
        className: 'touch-target-expand flex items-center justify-center h-9 rounded-xl border border-transparent bg-transparent cursor-pointer transition-all',
        onclick: () => this.select(key)
      }, [swatch]);

      this.compactButtons[key] = { btn, swatch, checkmark };
      bar.appendChild(btn);
    });

    targetContainer.appendChild(bar);
    this.updateUI();
    return bar;
  }

  updateUI() {
    Object.entries(this.buttons).forEach(([key, { btn, swatch, checkmark }]) => {
      const isSelected = key === this.activeColor;
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');

      if (isSelected) {
        btn.classList.add(
          'ring-2',
          'ring-accent-blue',
          'ring-offset-2',
          'ring-offset-surface-card',
          'border-accent-blue/60',
          'bg-accent-blue/5',
          'dark:bg-accent-blue/10'
        );
        swatch.classList.add('scale-110');
        if (checkmark) checkmark.classList.remove('hidden');
      } else {
        btn.classList.remove(
          'ring-2',
          'ring-accent-blue',
          'ring-offset-2',
          'ring-offset-surface-card',
          'border-accent-blue/60',
          'bg-accent-blue/5',
          'dark:bg-accent-blue/10'
        );
        swatch.classList.remove('scale-110');
        if (checkmark) checkmark.classList.add('hidden');
      }
    });

    Object.entries(this.compactButtons).forEach(([key, { btn, swatch, checkmark }]) => {
      const isSelected = key === this.activeColor;
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      if (isSelected) {
        btn.classList.add('bg-accent-blue/12');
        swatch.classList.add('ring-2', 'ring-accent-blue', 'ring-offset-2', 'ring-offset-surface-panel', 'scale-110');
        checkmark.classList.remove('hidden');
      } else {
        btn.classList.remove('bg-accent-blue/12');
        swatch.classList.remove('ring-2', 'ring-accent-blue', 'ring-offset-2', 'ring-offset-surface-panel', 'scale-110');
        checkmark.classList.add('hidden');
      }
    });
  }

  updateLabels() {
    Object.entries(this.buttons).forEach(([key, { label }]) => {
      const info = PALETTE_COLORS[key];
      label.textContent = i18n.t(info.nameKey);
    });
    this.renderCounts();
  }
}
