import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';
import { describeMove, isDoubleTurn, moveToText } from '../../domain/move-notation.js';

const PHASE_KEYS = {
  // 2x2 LBL
  "第一階段：復原第一層": "phases.lbl_2x2_p1",
  "第二階段：對齊底面方向 (OLL)": "phases.lbl_2x2_p2",
  "第三階段：調整底層位置 (PLL)": "phases.lbl_2x2_p3",
  "雙向尋優最速解": "phases.optimal_2x2",

  // 3x3 LBL
  "第一層：白色十字": "phases.lbl_3x3_p1",
  "第一層：白色角塊": "phases.lbl_3x3_p2",
  "第二層：中層稜塊": "phases.lbl_3x3_p3",
  "第三層：黃十字定向": "phases.lbl_3x3_p4",
  "第三層：黃角定向": "phases.lbl_3x3_p5",
  "第三層：頂角置換": "phases.lbl_3x3_p6",
  "第三層：頂稜置換": "phases.lbl_3x3_p7",

  // 3x3 Kociemba
  "雙向最速解還原步驟": "phases.optimal_3x3",
  "最速解還原步驟": "phases.optimal_3x3"
};

// Ordered longest-first so short 4-move triggers never shadow full OLL/PLL algorithms.
const KNOWN_TRIGGERS = [
  // 3x3 & 2x2 D-layer PLL
  { seq: ["F'", "R'", "D", "R", "D", "R'", "D'", "R", "F", "R'", "D'", "R", "D", "R", "F'", "R'", "F"], labelKey: "algorithms.diagonal" },
  { seq: ["R'", "D'", "R", "D", "R", "F'", "R2", "D", "R", "D", "R'", "D'", "R", "F"], labelKey: "algorithms.adjacent" },
  { seq: ["B2", "D", "L", "R'", "B2", "L'", "R", "D", "B2"], labelKey: "algorithms.edgePll" },
  { seq: ["B2", "D'", "R'", "L", "B2", "R", "L'", "D'", "B2"], labelKey: "algorithms.edgePll" },
  // 2x2 D-layer OLL (9 & 8 moves)
  { seq: ["R'", "D2", "R2", "D", "R2", "D", "R2", "D2", "R'"], labelKey: "algorithms.pi" },
  { seq: ["R'", "D'", "R", "D", "R", "F'", "R'", "F"], labelKey: "algorithms.headlights" },
  { seq: ["F'", "R", "F", "R'", "D'", "R'", "D", "R"], labelKey: "algorithms.bowtie" },
  // 3x3 & 2x2 D-layer Sune / Anti-Sune (7 moves)
  { seq: ["R", "D", "R'", "D", "R", "D2", "R'"], labelKey: "algorithms.sune" },
  { seq: ["R'", "D'", "R", "D'", "R'", "D2", "R"], labelKey: "algorithms.sune" },
  { seq: ["R", "D2", "R'", "D'", "R", "D'", "R'"], labelKey: "algorithms.antisune" },
  { seq: ["R'", "D2", "R", "D", "R'", "D", "R"], labelKey: "algorithms.antisune" },
  // 3x3 Yellow Cross EO & 2x2 OLL (6 & 5 moves)
  { seq: ["B", "R", "D", "R'", "D'", "B'"], labelKey: "algorithms.yellowCross" },
  { seq: ["B", "D", "R", "D'", "R'", "B'"], labelKey: "algorithms.yellowCross" },
  { seq: ["F'", "R'", "D'", "R", "D", "F"], labelKey: "algorithms.chameleon" },
  { seq: ["R2", "D2", "R'", "D2", "R2"], labelKey: "algorithms.h" },
  // Short 4-move triggers
  { seq: ["R'", "D'", "R", "D"], label: "R' D' R D" },
  { seq: ["R", "D", "R'", "D'"], label: "R D R' D'" },
  { seq: ["R", "U", "R'", "U'"], label: "R U R' U'" }
];

function getPhaseDisplayInfo(phase) {
  if (phase?.id) {
    const title = i18n.t(`phases.${phase.id}`);
    const goalKey = phase.id.startsWith('lbl_') ? `lblStage.goal_${phase.id.slice(4)}` : null;
    const goal = goalKey ? i18n.t(goalKey) : '';
    return { title, goal: goal !== goalKey ? goal : '' };
  }
  const key = PHASE_KEYS[phase?.name];
  const title = key ? i18n.t(key) : (phase?.name || '');
  const goalKey = key && key.startsWith('phases.lbl_') ? `lblStage.goal_${key.slice('phases.lbl_'.length)}` : null;
  const goal = goalKey ? i18n.t(goalKey) : '';
  return { title, goal: goal !== goalKey ? goal : '' };
}

export function detectTriggersInMoves(moves) {
  const tokens = moves.map((m) => (typeof m === 'number' ? moveToText(m) : m));
  const badges = new Map();
  let i = 0;
  while (i < tokens.length) {
    let matched = null;
    for (const trig of KNOWN_TRIGGERS) {
      if (i + trig.seq.length > tokens.length) continue;
      let ok = true;
      for (let j = 0; j < trig.seq.length; j += 1) {
        if (tokens[i + j] !== trig.seq[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matched = trig;
        break;
      }
    }
    if (matched) {
      badges.set(i, matched);
      i += matched.seq.length;
    } else {
      i += 1;
    }
  }
  return badges;
}

export class StepsList {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onStepClick, onSpeedToggle, speed
    this.moves = [];
    this.phases = [];
    this.currentStep = 0;
    this.speed = options.speed || 1;
    this.stepElements = [];
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateUI());
  }

  setSteps(moves, phases, currentStep = 0) {
    this.moves = moves;
    this.phases = phases;
    this.currentStep = currentStep;
    this.renderList();
  }

  setCurrentStep(step) {
    this.currentStep = step;
    this.updateActiveStep();
  }

  setSpeed(speed) {
    this.speed = speed;
    if (this.speedBtn) {
      this.speedBtn.textContent = `${speed}×`;
      this.speedBtn.title = i18n.t('common.playbackSpeed');
      this.speedBtn.setAttribute('aria-label', `${i18n.t('common.playbackSpeed')}: ${speed}×`);
    }
  }

  render() {
    this.wrapper = createElement('div', {
      className: 'flex flex-col gap-2 w-full flex-1 min-h-0 overflow-hidden'
    });

    const header = createElement('div', {
      className: 'flex items-center justify-between gap-2 shrink-0'
    });

    const title = createElement('h3', {
      className: 'text-xs font-semibold text-text-secondary tracking-wide uppercase',
      'data-i18n': 'common.stepsTitle'
    }, [
      i18n.t('common.stepsTitle')
    ]);

    const rightMeta = createElement('div', {
      className: 'flex items-center gap-1.5 shrink-0'
    });

    this.speedBtn = createElement('button', {
      type: 'button',
      'data-speed-btn': 'true',
      className: 'px-2 py-0.5 text-[11px] font-mono font-bold rounded-full border border-border-primary bg-black/5 dark:bg-white/10 text-text-primary hover:border-accent-blue/40 cursor-pointer transition-colors tabular-nums',
      title: i18n.t('common.playbackSpeed'),
      'aria-label': `${i18n.t('common.playbackSpeed')}: ${this.speed}×`,
      onclick: () => this.options.onSpeedToggle?.()
    }, [`${this.speed}×`]);

    this.counter = createElement('span', {
      className: 'text-xs font-semibold px-2 py-0.5 bg-accent-blue/10 text-accent-blue rounded-full tabular-nums'
    }, ['0 / 0']);

    rightMeta.appendChild(this.speedBtn);
    rightMeta.appendChild(this.counter);
    header.appendChild(title);
    header.appendChild(rightMeta);
    this.wrapper.appendChild(header);

    // List container
    this.listContainer = createElement('div', {
      className: 'panel-scroll flex-1 min-h-[120px] overflow-y-auto border border-border-primary rounded-2xl bg-black/5 dark:bg-white/5 p-1.5 sm:p-2'
    });

    this.listEl = createElement('ol', {
      className: 'flex flex-col gap-1 list-none p-0 m-0'
    });

    this.emptyStateEl = createElement('div', {
      className: 'py-8 px-4 text-center flex flex-col items-center justify-center gap-2 text-text-secondary'
    }, [
      this.createEmptyIcon(),
      createElement('p', {
        className: 'text-xs leading-relaxed m-0',
        'data-i18n': 'common.stepsEmptyHint'
      }, [i18n.t('common.stepsEmptyHint')])
    ]);

    this.listContainer.appendChild(this.listEl);
    this.listContainer.appendChild(this.emptyStateEl);
    this.wrapper.appendChild(this.listContainer);
    this.container.appendChild(this.wrapper);
  }

  createEmptyIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('class', 'w-7 h-7 opacity-45');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9');
    svg.appendChild(path);
    return svg;
  }

  renderList() {
    this.listEl.innerHTML = '';
    this.stepElements = [];

    if (this.moves.length === 0) {
      this.counter.textContent = '0 / 0';
      this.emptyStateEl?.classList.remove('hidden');
      this.listEl.classList.add('hidden');
      return;
    }

    this.emptyStateEl?.classList.add('hidden');
    this.listEl.classList.remove('hidden');
    this.counter.textContent = `${this.currentStep} / ${this.moves.length}`;

    const triggerBadges = detectTriggersInMoves(this.moves);

    this.moves.forEach((move, idx) => {
      // Check if this index starts a new phase
      const currentPhase = this.phases.find(p => p.startIdx === idx);
      if (currentPhase) {
        const { title: phaseName, goal: phaseGoal } = getPhaseDisplayInfo(currentPhase);
        const phaseHeader = createElement('div', {
          className: 'mt-2.5 mb-1 px-2.5 border-l-2 border-accent-blue flex flex-col gap-0.5'
        }, [
          createElement('div', {
            className: 'text-[11px] font-bold text-accent-blue uppercase tracking-wider'
          }, [phaseName]),
          phaseGoal
            ? createElement('div', {
                className: 'text-[10.5px] text-text-secondary leading-snug'
              }, [phaseGoal])
            : null
        ].filter(Boolean));
        this.listEl.appendChild(phaseHeader);
      }

      const desc = describeMove(move, i18n);
      const spaceIdx = desc.indexOf(' ');
      const token = spaceIdx !== -1 ? desc.slice(0, spaceIdx) : desc;
      const detail = spaceIdx !== -1 ? desc.slice(spaceIdx + 1).replace(/^\(|\)$/g, '') : '';
      const halfTurn = isDoubleTurn(token);

      const doubleTag = halfTurn
        ? createElement('span', {
            className: 'px-1 py-0.5 rounded text-[9.5px] font-extrabold font-mono bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0'
          }, ['×2'])
        : null;

      const trig = triggerBadges.get(idx);
      const trigTag = trig
        ? createElement('span', {
            className: 'px-1.5 py-0.5 rounded text-[9.5px] font-semibold bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 shrink-0 max-w-[115px] truncate'
          }, [trig.labelKey ? i18n.t(trig.labelKey) : trig.label])
        : null;

      const nextTag = createElement('span', {
        className: 'hidden px-1.5 py-0.5 rounded text-[10px] font-bold bg-accent-blue/15 text-accent-blue shrink-0'
      }, [i18n.t('common.nextBadge')]);

      const btn = createElement('button', {
        type: 'button',
        className: 'w-full text-left flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-medium cursor-pointer bg-transparent border-0 text-inherit',
        onclick: () => this.options.onStepClick && this.options.onStepClick(idx + 1)
      }, [
        createElement('span', {
          className: 'text-[10px] font-mono text-text-secondary/80 w-5 shrink-0 tabular-nums'
        }, [`${idx + 1}.`]),
        createElement('span', {
          className: halfTurn
            ? 'font-mono font-bold text-xs px-1.5 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/30 shrink-0 min-w-[26px] text-center'
            : 'font-mono font-bold text-xs px-1.5 py-0.5 rounded-md bg-black/5 dark:bg-white/10 text-text-primary shrink-0 min-w-[26px] text-center'
        }, [token]),
        createElement('span', {
          className: 'flex-1 truncate text-text-secondary'
        }, [detail]),
        doubleTag,
        trigTag,
        nextTag
      ].filter(Boolean));

      const li = createElement('li', {
        className: 'rounded-xl transition-all duration-200 hover:bg-black/10 dark:hover:bg-white/10 text-text-secondary border border-transparent'
      }, [btn]);

      this.stepElements.push({ li, btn, nextTag });
      this.listEl.appendChild(li);
    });

    this.updateActiveStep();
  }

  updateActiveStep() {
    this.counter.textContent = `${this.currentStep} / ${this.moves.length}`;

    this.stepElements.forEach(({ li, btn, nextTag }, idx) => {
      const isCompletedPast = idx < this.currentStep - 1;
      const isCompletedCurrent = idx === this.currentStep - 1;
      const isUpcoming = idx === this.currentStep;

      li.classList.remove(
        'bg-accent-blue/15',
        'bg-accent-blue/8',
        'text-accent-blue',
        'border-accent-blue/25',
        'border-accent-blue/40',
        'border-l-2',
        'border-l-accent-blue',
        'font-semibold',
        'opacity-65'
      );

      if (isCompletedCurrent) {
        li.classList.add('bg-accent-blue/15', 'text-accent-blue', 'border-accent-blue/25', 'border-l-2', 'border-l-accent-blue', 'font-semibold');
        li.classList.remove('text-text-secondary');
        btn.setAttribute('aria-current', 'step');

        if (this.listContainer && this.listContainer.clientHeight > 0) {
          li.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      } else if (isUpcoming) {
        li.classList.add('bg-accent-blue/8', 'border-accent-blue/40', 'text-text-primary');
        li.classList.remove('text-text-secondary');
        btn.removeAttribute('aria-current');
      } else if (isCompletedPast) {
        li.classList.add('text-text-secondary', 'opacity-65');
        btn.removeAttribute('aria-current');
      } else {
        li.classList.add('text-text-secondary');
        btn.removeAttribute('aria-current');
      }

      if (nextTag) {
        nextTag.classList.toggle('hidden', !isUpcoming);
      }
    });
  }

  updateUI() {
    this.setSpeed(this.speed);
    this.renderList();
  }
}
