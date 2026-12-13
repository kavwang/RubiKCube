import { createElement } from '../utils/dom-helpers.js';
import i18n from '../../i18n/i18n.js';

const SHORT_PHASE_KEYS = {
  // 2x2
  '第一階段：復原第一層': 'phases.short_lbl_2x2_p1',
  '第二階段：對齊底面方向 (OLL)': 'phases.short_lbl_2x2_p2',
  '第三階段：調整底層位置 (PLL)': 'phases.short_lbl_2x2_p3',
  '雙向尋優最速解': 'phases.short_optimal_2x2',
  // 3x3
  '第一層：白色十字': 'phases.short_lbl_3x3_p1',
  '第一層：白色角塊': 'phases.short_lbl_3x3_p2',
  '第二層：中層稜塊': 'phases.short_lbl_3x3_p3',
  '第三層：黃十字定向': 'phases.short_lbl_3x3_p4',
  '第三層：黃角定向': 'phases.short_lbl_3x3_p5',
  '第三層：頂角置換': 'phases.short_lbl_3x3_p6',
  '第三層：頂稜置換': 'phases.short_lbl_3x3_p7',
  '雙向最速解還原步驟': 'phases.short_optimal_3x3',
  '最速解還原步驟': 'phases.short_optimal_3x3'
};

export class PhaseProgressBar {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onPhaseClick
    this.phases = [];
    this.totalMoves = 0;
    this.currentStep = 0;
    this.pills = [];
    this.init();
  }

  init() {
    this.wrapper = createElement('div', {
      className: 'hidden flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar shrink-0'
    });
    this.container.appendChild(this.wrapper);
    i18n.onLanguageChange(() => this.renderPills());
  }

  setPhases(phases, totalMoves, currentStep = 0) {
    this.phases = phases || [];
    this.totalMoves = totalMoves || 0;
    this.currentStep = currentStep;
    this.renderPills();
  }

  setCurrentStep(step) {
    this.currentStep = step;
    this.updateStates();
  }

  renderPills() {
    this.wrapper.innerHTML = '';
    this.pills = [];

    if (!this.phases.length || this.totalMoves === 0) {
      this.wrapper.classList.add('hidden');
      return;
    }

    this.wrapper.classList.remove('hidden');

    this.phases.forEach((phase, idx) => {
      const nextStart = idx < this.phases.length - 1
        ? this.phases[idx + 1].startIdx
        : this.totalMoves;
      const key = SHORT_PHASE_KEYS[phase.name];
      const label = key ? i18n.t(key) : phase.name;

      const btn = createElement('button', {
        type: 'button',
        className: 'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all whitespace-nowrap cursor-pointer shrink-0',
        onclick: () => this.options.onPhaseClick?.(phase.startIdx)
      }, [label]);

      this.pills.push({ btn, startIdx: phase.startIdx, endIdx: nextStart, label });
      this.wrapper.appendChild(btn);
    });

    this.updateStates();
  }

  updateStates() {
    if (!this.pills.length) return;
    this.pills.forEach(({ btn, startIdx, endIdx, label }) => {
      const done = this.currentStep >= endIdx;
      const active = !done && this.currentStep >= startIdx;

      btn.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all whitespace-nowrap cursor-pointer shrink-0';
      if (done) {
        btn.textContent = `✓ ${label}`;
        btn.classList.add('bg-green-500/15', 'text-green-500', 'border-green-500/30');
      } else if (active) {
        btn.textContent = label;
        btn.classList.add('bg-accent-blue/15', 'text-accent-blue', 'border-accent-blue/40');
        if (this.wrapper.clientWidth > 0) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
        }
      } else {
        btn.textContent = label;
        btn.classList.add('bg-black/5', 'dark:bg-white/5', 'text-text-secondary', 'border-border-primary');
      }
    });
  }
}
