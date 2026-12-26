import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';

const FACE_REFERENCE = [
  { code: 'U', color: '#ffffff', textDark: true, nameKey: 'faces.U', colorKey: 'colors.white' },
  { code: 'D', color: '#ffea00', textDark: true, nameKey: 'faces.D', colorKey: 'colors.yellow' },
  { code: 'F', color: '#00e676', textDark: true, nameKey: 'faces.F', colorKey: 'colors.green' },
  { code: 'B', color: '#2979ff', textDark: false, nameKey: 'faces.B', colorKey: 'colors.blue' },
  { code: 'R', color: '#e63946', textDark: false, nameKey: 'faces.R', colorKey: 'colors.red' },
  { code: 'L', color: '#ff6d00', textDark: false, nameKey: 'faces.L', colorKey: 'colors.orange' }
];

const GUIDE_3X3 = [
  { num: 1, titleKey: 'help.stages3x3.s1Title', tipKey: 'help.stages3x3.s1Tip', formulas: [] },
  {
    num: 2,
    titleKey: 'help.stages3x3.s2Title',
    tipKey: 'help.stages3x3.s2Tip',
    formulas: [
      { labelKey: 'help.stages3x3.s2InsertLabel', seq: "R' D' R D" },
      { labelKey: 'help.stages3x3.s2EjectLabel', seq: "R' D' R" }
    ]
  },
  {
    num: 3,
    titleKey: 'help.stages3x3.s3Title',
    tipKey: 'help.stages3x3.s3Tip',
    formulas: [
      { labelKey: 'help.stages3x3.s3RightLabel', seq: "D' R' D R D F D' F'" },
      { labelKey: 'help.stages3x3.s3LeftLabel', seq: "D F D' F' D' R' D R" }
    ]
  },
  {
    num: 4,
    titleKey: 'help.stages3x3.s4Title',
    tipKey: 'help.stages3x3.s4Tip',
    formulas: [
      { labelKey: 'help.stages3x3.s4EoLabel', seq: "B R D R' D' B'" }
    ]
  },
  {
    num: 5,
    titleKey: 'help.stages3x3.s5Title',
    tipKey: 'help.stages3x3.s5Tip',
    formulas: [
      { labelKey: 'help.stages3x3.s5SuneLabel', seq: "R D R' D R D2 R'" },
      { labelKey: 'help.stages3x3.s5AntiSuneLabel', seq: "R D2 R' D' R D' R'" }
    ]
  },
  {
    num: 6,
    titleKey: 'help.stages3x3.s6Title',
    tipKey: 'help.stages3x3.s6Tip',
    formulas: [
      { labelKey: 'help.stages3x3.s6AdjLabel', seq: "R' D' R D R F' R2 D R D R' D' R F" },
      { labelKey: 'help.stages3x3.s6DiagLabel', seq: "F' R' D R D R' D' R F R' D' R D R F' R' F" }
    ]
  },
  {
    num: 7,
    titleKey: 'help.stages3x3.s7Title',
    tipKey: 'help.stages3x3.s7Tip',
    formulas: [
      { labelKey: 'help.stages3x3.s7CwLabel', seq: "B2 D L R' B2 L' R D B2" },
      { labelKey: 'help.stages3x3.s7CcwLabel', seq: "B2 D' R' L B2 R L' D' B2" }
    ]
  }
];

const GUIDE_2X2 = [
  {
    num: 1,
    titleKey: 'help.stages2x2.s1Title',
    tipKey: 'help.stages2x2.s1Tip',
    formulas: [
      { labelKey: 'help.stages2x2.s1InsertLabel', seq: "R' D' R D" }
    ]
  },
  {
    num: 2,
    titleKey: 'help.stages2x2.s2Title',
    tipKey: 'help.stages2x2.s2Tip',
    formulas: [
      { labelKey: 'help.stages2x2.s2SuneLabel', seq: "R' D' R D' R' D2 R", highlight: true },
      { labelKey: 'help.stages2x2.s2AntiSuneLabel', seq: "R' D2 R D R' D R" },
      { labelKey: 'help.stages2x2.s2HLabel', seq: "R2 D2 R' D2 R2" },
      { labelKey: 'help.stages2x2.s2PiLabel', seq: "R' D2 R2 D R2 D R2 D2 R'" },
      { labelKey: 'help.stages2x2.s2HeadlightsLabel', seq: "R' D' R D R F' R' F" },
      { labelKey: 'help.stages2x2.s2ChameleonLabel', seq: "F' R' D' R D F" },
      { labelKey: 'help.stages2x2.s2BowtieLabel', seq: "F' R F R' D' R' D R" }
    ]
  },
  {
    num: 3,
    titleKey: 'help.stages2x2.s3Title',
    tipKey: 'help.stages2x2.s3Tip',
    formulas: [
      { labelKey: 'help.stages2x2.s3AdjLabel', seq: "R' D' R D R F' R2 D R D R' D' R F" },
      { labelKey: 'help.stages2x2.s3DiagLabel', seq: "F' R' D R D R' D' R F R' D' R D R F' R' F" }
    ]
  }
];

export class LblHelpModal {
  constructor(options = {}) {
    this.doc = options.doc || document;
    this.activeTab = options.defaultTab || '3x3';
    this.isOpen = false;
    this.overlayEl = null;
    this.tabButtons = {};
    this._onKeyDown = (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    };
    i18n.onLanguageChange(() => {
      if (this.isOpen) this.renderContent();
    });
  }

  open(defaultTab) {
    if (defaultTab === '2x2' || defaultTab === '3x3' || defaultTab === 'notation') {
      this.activeTab = defaultTab;
    }
    if (!this.overlayEl) {
      this.buildOverlay();
    }
    this.renderContent();
    if (!this.overlayEl.parentNode) {
      this.doc.body.appendChild(this.overlayEl);
    }
    this.overlayEl.classList.remove('hidden');
    this.overlayEl.classList.add('flex');
    this.isOpen = true;
    this.doc.addEventListener('keydown', this._onKeyDown);
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.doc.removeEventListener('keydown', this._onKeyDown);
    if (this.overlayEl) {
      this.overlayEl.classList.add('hidden');
      this.overlayEl.classList.remove('flex');
    }
  }

  setTab(tab) {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.renderContent();
  }

  buildOverlay() {
    this.overlayEl = createElement('div', {
      id: 'lblHelpModal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'lblHelpModalTitle',
      className: 'hidden fixed inset-0 z-[100] items-center justify-center p-3 sm:p-6 bg-slate-950/65 backdrop-blur-sm',
      onclick: (e) => {
        if (e.target === this.overlayEl) this.close();
      }
    });

    this.dialogEl = createElement('div', {
      className: 'card-apple w-full max-w-[680px] max-h-[86dvh] flex flex-col overflow-hidden rounded-2xl border border-border-primary shadow-2xl'
    });

    // Header
    this.headerEl = createElement('div', {
      className: 'px-4 sm:px-5 pt-4 pb-3 border-b border-border-primary flex items-start justify-between gap-3 shrink-0'
    });

    this.titleGroupEl = createElement('div', { className: 'min-w-0' });
    this.titleEl = createElement('h2', {
      id: 'lblHelpModalTitle',
      className: 'text-base sm:text-lg font-extrabold tracking-tight text-text-primary m-0'
    }, ['']);
    this.subtitleEl = createElement('p', {
      className: 'text-[11px] sm:text-xs text-text-secondary mt-0.5 mb-0'
    }, ['']);
    this.titleGroupEl.appendChild(this.titleEl);
    this.titleGroupEl.appendChild(this.subtitleEl);

    this.closeBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand w-8 h-8 p-0 rounded-xl border border-border-primary shrink-0 text-sm font-bold',
      'aria-label': i18n.t('help.close'),
      onclick: () => this.close()
    }, ['✕']);

    this.headerEl.appendChild(this.titleGroupEl);
    this.headerEl.appendChild(this.closeBtn);

    // Tabs row
    this.tabsWrapEl = createElement('div', {
      className: 'px-4 sm:px-5 pt-3 pb-2 shrink-0'
    });
    this.tabListEl = createElement('div', {
      className: 'segmented-control w-full',
      role: 'tablist'
    });
    ['3x3', '2x2', 'notation'].forEach((tabId) => {
      const btn = createElement('button', {
        type: 'button',
        role: 'tab',
        'data-help-tab': tabId,
        'aria-selected': 'false',
        className: 'segmented-btn text-[11px] sm:text-xs font-semibold py-1.5',
        onclick: () => this.setTab(tabId)
      }, ['']);
      this.tabButtons[tabId] = btn;
      this.tabListEl.appendChild(btn);
    });
    this.tabsWrapEl.appendChild(this.tabListEl);

    // Scrollable body
    this.bodyEl = createElement('div', {
      className: 'panel-scroll flex-1 min-h-0 overflow-y-auto px-4 sm:px-5 pb-5 pt-1 flex flex-col gap-3'
    });

    this.dialogEl.appendChild(this.headerEl);
    this.dialogEl.appendChild(this.tabsWrapEl);
    this.dialogEl.appendChild(this.bodyEl);
    this.overlayEl.appendChild(this.dialogEl);
  }

  renderContent() {
    if (!this.overlayEl) return;

    this.titleEl.textContent = i18n.t('help.title');
    this.subtitleEl.textContent = i18n.t('help.subtitle');
    this.closeBtn.setAttribute('aria-label', i18n.t('help.close'));
    this.closeBtn.title = i18n.t('help.close');

    const tabLabels = {
      '3x3': i18n.t('help.tab3x3'),
      '2x2': i18n.t('help.tab2x2'),
      notation: i18n.t('help.tabNotation')
    };
    Object.entries(this.tabButtons).forEach(([tabId, btn]) => {
      const active = this.activeTab === tabId;
      btn.textContent = tabLabels[tabId];
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.classList.toggle('active', active);
    });

    this.bodyEl.innerHTML = '';

    // Orientation callout
    const callout = createElement('div', {
      className: 'rounded-xl border border-sky-500/25 bg-sky-500/10 px-3 py-2.5 flex flex-col gap-0.5'
    }, [
      createElement('div', {
        className: 'text-xs font-bold text-sky-600 dark:text-sky-300'
      }, [i18n.t('help.orientationTitle')]),
      createElement('p', {
        className: 'text-[11px] text-text-secondary m-0 leading-relaxed'
      }, [i18n.t('help.orientationDesc')])
    ]);
    this.bodyEl.appendChild(callout);

    if (this.activeTab === '3x3') {
      GUIDE_3X3.forEach((stage) => this.bodyEl.appendChild(this.createStageCard(stage, 'emerald')));
    } else if (this.activeTab === '2x2') {
      GUIDE_2X2.forEach((stage) => this.bodyEl.appendChild(this.createStageCard(stage, 'sky')));
    } else {
      this.bodyEl.appendChild(this.createNotationSection());
    }
  }

  createStageCard(stage, accent) {
    const badgeClass = accent === 'emerald'
      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
      : 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30';

    const card = createElement('section', {
      className: 'rounded-xl border border-border-primary bg-black/5 dark:bg-white/5 p-3 sm:p-3.5 flex flex-col gap-2'
    }, [
      createElement('div', { className: 'flex items-center gap-2' }, [
        createElement('span', {
          className: `px-1.5 py-0.5 rounded-md text-[10px] font-extrabold font-mono border shrink-0 ${badgeClass}`
        }, [`${stage.num}`]),
        createElement('h3', {
          className: 'text-xs sm:text-sm font-bold text-text-primary m-0'
        }, [i18n.t(stage.titleKey)])
      ]),
      createElement('p', {
        className: 'text-[11px] sm:text-xs text-text-secondary leading-relaxed m-0'
      }, [i18n.t(stage.tipKey)])
    ]);

    if (!stage.formulas.length) {
      card.appendChild(createElement('div', {
        className: 'text-[11px] italic text-text-secondary/85 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/5 border border-border-primary/60'
      }, [i18n.t('help.noFormulaTip')]));
      return card;
    }

    const list = createElement('div', { className: 'flex flex-col gap-1.5 pt-0.5' });
    stage.formulas.forEach((f) => {
      list.appendChild(this.createFormulaRow(f));
    });
    card.appendChild(list);
    return card;
  }

  createFormulaRow(formula) {
    const borderClass = formula.highlight
      ? 'border-amber-500/35 bg-amber-500/8'
      : 'border-border-primary bg-surface-card/70';

    const copyBtn = createElement('button', {
      type: 'button',
      className: 'px-2 py-0.5 rounded-md text-[10px] font-semibold border border-border-primary bg-black/5 dark:bg-white/10 text-text-secondary hover:text-text-primary cursor-pointer transition-colors shrink-0',
      onclick: async () => {
        try {
          await navigator.clipboard?.writeText(formula.seq);
        } catch {
          // Ignore clipboard errors in restricted environments
        }
        copyBtn.textContent = `✓ ${i18n.t('help.copied')}`;
        copyBtn.classList.add('text-emerald-500');
        setTimeout(() => {
          copyBtn.textContent = i18n.t('help.copy');
          copyBtn.classList.remove('text-emerald-500');
        }, 1200);
      }
    }, [i18n.t('help.copy')]);

    const tokensWrap = createElement('div', {
      className: 'flex flex-wrap gap-1'
    });
    formula.seq.split(/\s+/).filter(Boolean).forEach((tok) => {
      const isDouble = tok.endsWith('2');
      tokensWrap.appendChild(createElement('code', {
        className: isDouble
          ? 'px-1.5 py-0.5 rounded-md text-[11px] font-mono font-extrabold bg-amber-500/18 text-amber-700 dark:text-amber-300 border border-amber-500/35'
          : 'px-1.5 py-0.5 rounded-md text-[11px] font-mono font-bold bg-black/5 dark:bg-white/10 text-text-primary border border-border-primary'
      }, [tok]));
    });

    return createElement('div', {
      className: `rounded-lg border px-2.5 py-2 flex flex-col gap-1.5 ${borderClass}`
    }, [
      createElement('div', { className: 'flex items-center justify-between gap-2' }, [
        createElement('span', { className: 'text-[11px] font-semibold text-text-primary' }, [i18n.t(formula.labelKey)]),
        copyBtn
      ]),
      tokensWrap
    ]);
  }

  createNotationSection() {
    const wrap = createElement('div', { className: 'flex flex-col gap-3' });

    // 6 Faces Grid
    const facesCard = createElement('section', {
      className: 'rounded-xl border border-border-primary bg-black/5 dark:bg-white/5 p-3 sm:p-3.5 flex flex-col gap-2'
    }, [
      createElement('h3', { className: 'text-xs sm:text-sm font-bold text-text-primary m-0' }, [i18n.t('help.notation.facesTitle')])
    ]);
    const faceGrid = createElement('div', { className: 'grid grid-cols-2 sm:grid-cols-3 gap-2' });
    FACE_REFERENCE.forEach((f) => {
      faceGrid.appendChild(createElement('div', {
        className: 'flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-border-primary bg-surface-card/70'
      }, [
        createElement('span', {
          className: `w-6 h-6 rounded-md font-mono font-extrabold text-xs flex items-center justify-center border border-black/15 shrink-0 ${f.textDark ? 'text-slate-900' : 'text-white'}`,
          style: { backgroundColor: f.color }
        }, [f.code]),
        createElement('div', { className: 'min-w-0 leading-tight' }, [
          createElement('div', { className: 'text-[11px] font-bold text-text-primary truncate' }, [i18n.t(f.nameKey)]),
          createElement('div', { className: 'text-[10px] text-text-secondary truncate' }, [i18n.t(f.colorKey)])
        ])
      ]));
    });
    facesCard.appendChild(faceGrid);
    wrap.appendChild(facesCard);

    // Turn modifiers
    const modsCard = createElement('section', {
      className: 'rounded-xl border border-border-primary bg-black/5 dark:bg-white/5 p-3 sm:p-3.5 flex flex-col gap-2'
    }, [
      createElement('h3', { className: 'text-xs sm:text-sm font-bold text-text-primary m-0' }, [i18n.t('help.notation.modsTitle')]),
      this.createLegendRow('R', i18n.t('help.notation.cwDesc'), false),
      this.createLegendRow("R'", i18n.t('help.notation.ccwDesc'), false),
      this.createLegendRow('R2', i18n.t('help.notation.halfDesc'), true)
    ]);
    wrap.appendChild(modsCard);

    // Keyboard shortcuts
    const scCard = createElement('section', {
      className: 'rounded-xl border border-border-primary bg-black/5 dark:bg-white/5 p-3 sm:p-3.5 flex flex-col gap-2'
    }, [
      createElement('h3', { className: 'text-xs sm:text-sm font-bold text-text-primary m-0' }, [i18n.t('help.notation.shortcutsTitle')]),
      this.createLegendRow('Space / →', i18n.t('help.notation.scNext'), false),
      this.createLegendRow('←', i18n.t('help.notation.scPrev'), false),
      this.createLegendRow('Ctrl+Z / ⌘Z', i18n.t('help.notation.scUndo'), false),
      this.createLegendRow('Ctrl+Y / ⌘⇧Z', i18n.t('help.notation.scRedo'), false)
    ]);
    wrap.appendChild(scCard);

    return wrap;
  }

  createLegendRow(keyText, descText, isAmber) {
    return createElement('div', {
      className: 'flex items-center justify-between gap-2 text-xs'
    }, [
      createElement('code', {
        className: isAmber
          ? 'px-2 py-0.5 rounded-md font-mono font-extrabold text-[11px] bg-amber-500/18 text-amber-700 dark:text-amber-300 border border-amber-500/35 shrink-0'
          : 'px-2 py-0.5 rounded-md font-mono font-bold text-[11px] bg-surface-card border border-border-primary text-text-primary shrink-0'
      }, [keyText]),
      createElement('span', { className: 'text-[11px] text-text-secondary text-right' }, [descText])
    ]);
  }
}
