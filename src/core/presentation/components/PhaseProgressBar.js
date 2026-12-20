import { createElement } from '../dom-helpers.js';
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

const CANONICAL_LBL_PHASES = {
  2: [
    { id: 'lbl_2x2_p1', name: '第一階段：復原第一層' },
    { id: 'lbl_2x2_p2', name: '第二階段：對齊底面方向 (OLL)' },
    { id: 'lbl_2x2_p3', name: '第三階段：調整底層位置 (PLL)' }
  ],
  3: [
    { id: 'lbl_3x3_p1', name: '第一層：白色十字' },
    { id: 'lbl_3x3_p2', name: '第一層：白色角塊' },
    { id: 'lbl_3x3_p3', name: '第二層：中層稜塊' },
    { id: 'lbl_3x3_p4', name: '第三層：黃十字定向' },
    { id: 'lbl_3x3_p5', name: '第三層：黃角定向' },
    { id: 'lbl_3x3_p6', name: '第三層：頂角置換' },
    { id: 'lbl_3x3_p7', name: '第三層：頂稜置換' }
  ]
};

export function getShortPhaseLabel(phaseOrName) {
  if (phaseOrName && typeof phaseOrName === 'object') {
    if (phaseOrName.id) {
      return i18n.t(`phases.short_${phaseOrName.id}`);
    }
    const key = SHORT_PHASE_KEYS[phaseOrName.name];
    return key ? i18n.t(key) : phaseOrName.name;
  }
  const key = SHORT_PHASE_KEYS[phaseOrName];
  return key ? i18n.t(key) : phaseOrName;
}

export class PhaseProgressBar {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onPhaseClick, size
    this.size = options.size || 3;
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

  buildDisplayPhases() {
    if (!this.phases.length) return [];

    // Compute exact [startIdx, endIdx) for each returned phase
    const computed = this.phases.map((phase, idx) => {
      const endIdx = typeof phase.endIdx === 'number'
        ? phase.endIdx
        : (idx < this.phases.length - 1 ? this.phases[idx + 1].startIdx : this.totalMoves);
      return { id: phase.id, name: phase.name, startIdx: phase.startIdx, endIdx };
    });

    const canonicalList = CANONICAL_LBL_PHASES[this.size] || [];
    const canonicalIds = new Set(canonicalList.map((c) => c.id));
    const canonicalNames = new Set(canonicalList.map((c) => c.name));
    const isLblSolution = computed.some((p) => (p.id && canonicalIds.has(p.id)) || canonicalNames.has(p.name));
    if (!isLblSolution) {
      return computed.map((p) => ({ ...p, preSolved: false }));
    }

    // Show the complete canonical LBL timeline (all 7 or 3 stages), marking 0-move stages as already completed
    const byKey = new Map();
    for (const p of computed) {
      if (p.endIdx > p.startIdx) {
        if (p.id) byKey.set(p.id, p);
        if (p.name) byKey.set(p.name, p);
      }
    }

    let runningIdx = 0;
    return canonicalList.map(({ id, name }) => {
      const found = byKey.get(id) || byKey.get(name);
      if (found) {
        runningIdx = found.endIdx;
        return { ...found, id: found.id || id, preSolved: false };
      }
      return { id, name, startIdx: runningIdx, endIdx: runningIdx, preSolved: true };
    });
  }

  renderPills() {
    this.wrapper.innerHTML = '';
    this.pills = [];

    if (!this.phases.length || this.totalMoves === 0) {
      this.wrapper.classList.add('hidden');
      return;
    }

    this.wrapper.classList.remove('hidden');

    const displayPhases = this.buildDisplayPhases();
    displayPhases.forEach((phase) => {
      const label = getShortPhaseLabel(phase);
      const btn = createElement('button', {
        type: 'button',
        className: 'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all whitespace-nowrap cursor-pointer shrink-0',
        onclick: () => this.options.onPhaseClick?.(phase.startIdx)
      }, [label]);

      this.pills.push({
        btn,
        startIdx: phase.startIdx,
        endIdx: phase.endIdx,
        preSolved: phase.preSolved,
        label
      });
      this.wrapper.appendChild(btn);
    });

    this.updateStates();
  }

  updateStates() {
    if (!this.pills.length) return;
    this.pills.forEach(({ btn, startIdx, endIdx, preSolved, label }) => {
      const done = (preSolved && this.currentStep >= startIdx) || (!preSolved && this.currentStep >= endIdx);
      const active = !preSolved && !done && this.currentStep >= startIdx;

      btn.className = 'px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all whitespace-nowrap cursor-pointer shrink-0';
      if (done) {
        btn.textContent = `✓ ${label}`;
        btn.classList.add('bg-emerald-500/15', 'text-emerald-600', 'dark:text-emerald-400', 'border-emerald-500/30');
      } else if (active) {
        btn.textContent = label;
        btn.classList.add('bg-sky-500/18', 'text-sky-600', 'dark:text-sky-300', 'border-sky-400/45', 'shadow-[0_0_12px_rgba(14,165,233,0.25)]');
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
