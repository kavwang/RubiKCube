import { createElement } from '../dom-helpers.js';
import { PALETTE_COLORS } from './ColorPalette.js';
import i18n from '../../i18n/i18n.js';

const COORD_TO_CORNER_2X2 = {
  '1,1,1': 'URF',
  '-1,1,1': 'UFL',
  '-1,1,-1': 'ULB',
  '1,1,-1': 'UBR',
  '1,-1,1': 'DFR',
  '-1,-1,1': 'DLF',
  '-1,-1,-1': 'DBL',
  '1,-1,-1': 'DRB'
};

// Cross net grid placement: [row, col]
const NET_FACES = [
  { face: 'U', row: 0, col: 1 },
  { face: 'L', row: 1, col: 0 },
  { face: 'F', row: 1, col: 1 },
  { face: 'R', row: 1, col: 2 },
  { face: 'B', row: 1, col: 3 },
  { face: 'D', row: 2, col: 1 }
];

function slotKeyForNetCell(size, face, row, col) {
  if (size === 3) {
    let x = 0;
    let y = 0;
    let z = 0;
    if (face === 'U') { x = col - 1; y = 1; z = row - 1; }
    else if (face === 'R') { x = 1; y = 1 - row; z = 1 - col; }
    else if (face === 'F') { x = col - 1; y = 1 - row; z = 1; }
    else if (face === 'D') { x = col - 1; y = -1; z = 1 - row; }
    else if (face === 'L') { x = -1; y = 1 - row; z = col - 1; }
    else { x = 1 - col; y = 1 - row; z = -1; }
    return `${x},${y},${z}_${face}`;
  }

  let rx = 1;
  let ry = 1;
  let rz = 1;
  if (face === 'U') { rx = col === 0 ? -1 : 1; ry = 1; rz = row === 0 ? -1 : 1; }
  else if (face === 'R') { rx = 1; ry = row === 0 ? 1 : -1; rz = col === 0 ? 1 : -1; }
  else if (face === 'F') { rx = col === 0 ? -1 : 1; ry = row === 0 ? 1 : -1; rz = 1; }
  else if (face === 'D') { rx = col === 0 ? -1 : 1; ry = -1; rz = row === 0 ? 1 : -1; }
  else if (face === 'L') { rx = -1; ry = row === 0 ? 1 : -1; rz = col === 0 ? -1 : 1; }
  else { rx = col === 0 ? 1 : -1; ry = row === 0 ? 1 : -1; rz = -1; }
  const corner = COORD_TO_CORNER_2X2[`${rx},${ry},${rz}`];
  return `${corner}_${face}`;
}

export class CubeNetPreview {
  constructor(container, options = {}) {
    this.container = container;
    this.size = options.size || 3;
    this.options = options; // onCellClick
    this.open = false;
    this.stickerState = new Map();
    this.cellButtons = new Map();
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateSummary());
  }

  toggle() {
    this.open = !this.open;
    this.netBody.classList.toggle('hidden', !this.open);
    this.toggleBtn.setAttribute('aria-expanded', this.open ? 'true' : 'false');
    this.chevronEl.textContent = this.open ? '▲' : '▼';
  }

  setState(stickerState) {
    this.stickerState = new Map(stickerState);
    this.updateCells();
  }

  render() {
    this.wrapper = createElement('div', {
      className: 'w-full rounded-xl border border-border-primary bg-black/5 dark:bg-white/5 overflow-hidden'
    });

    this.toggleBtn = createElement('button', {
      type: 'button',
      'aria-expanded': 'false',
      className: 'w-full px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold text-text-primary cursor-pointer bg-transparent border-0',
      onclick: () => this.toggle()
    });

    const leftTitle = createElement('span', { className: 'flex items-center gap-1.5' }, [
      createElement('span', { 'aria-hidden': 'true' }, ['⊞']),
      createElement('span', { 'data-i18n': 'common.cubeNetToggle' }, [i18n.t('common.cubeNetToggle')])
    ]);

    const rightSide = createElement('span', { className: 'flex items-center gap-2' });
    this.summaryBadge = createElement('span', {
      className: 'text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-500/15 text-green-500'
    }, [i18n.t('common.cubeNetReady')]);
    this.chevronEl = createElement('span', { className: 'text-[10px] text-text-secondary', 'aria-hidden': 'true' }, ['▼']);
    rightSide.appendChild(this.summaryBadge);
    rightSide.appendChild(this.chevronEl);

    this.toggleBtn.appendChild(leftTitle);
    this.toggleBtn.appendChild(rightSide);
    this.wrapper.appendChild(this.toggleBtn);

    this.netBody = createElement('div', {
      className: 'hidden px-3 pb-3 pt-1 flex flex-col items-center gap-2'
    });

    const crossGrid = createElement('div', {
      className: 'grid grid-cols-4 gap-1.5 w-fit'
    });

    for (const { face, row, col } of NET_FACES) {
      const faceBox = createElement('div', {
        className: `grid ${this.size === 3 ? 'grid-cols-3' : 'grid-cols-2'} gap-0.5 p-1 rounded-lg bg-slate-900/20 dark:bg-slate-950/65 border border-border-primary shadow-inner relative`,
        style: {
          gridRowStart: String(row + 1),
          gridColumnStart: String(col + 1)
        }
      });

      for (let r = 0; r < this.size; r += 1) {
        for (let c = 0; c < this.size; c += 1) {
          const slotKey = slotKeyForNetCell(this.size, face, r, c);
          const cellSize = this.size === 3 ? 'w-4 h-4 sm:w-4.5 sm:h-4.5' : 'w-5 h-5 sm:w-6 sm:h-6';
          const btn = createElement('button', {
            type: 'button',
            className: `${cellSize} rounded-[3px] border border-black/25 cursor-pointer transition-transform hover:scale-110 hover:z-10 active:scale-90 touch-manipulation`,
            title: `${face}`,
            onclick: () => this.options.onCellClick?.(slotKey)
          });
          this.cellButtons.set(slotKey, btn);
          faceBox.appendChild(btn);
        }
      }

      crossGrid.appendChild(faceBox);
    }

    this.netBody.appendChild(crossGrid);
    this.wrapper.appendChild(this.netBody);
    this.container.appendChild(this.wrapper);
    this.updateCells();
  }

  updateCells() {
    for (const [slotKey, btn] of this.cellButtons.entries()) {
      const colorFace = this.stickerState.get(slotKey) ?? null;
      btn.style.backgroundColor = colorFace ? PALETTE_COLORS[colorFace].hex : '#2b2d34';
      btn.classList.toggle('ring-1', !colorFace);
      btn.classList.toggle('ring-amber-400', !colorFace);
    }
    this.updateSummary();
  }

  updateSummary() {
    if (!this.summaryBadge) return;
    let missing = 0;
    for (const slotKey of this.cellButtons.keys()) {
      if (!this.stickerState.get(slotKey)) missing += 1;
    }

    if (missing > 0) {
      this.summaryBadge.textContent = i18n.t('common.cubeNetMissing', { n: missing });
      this.summaryBadge.className = 'text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500';
    } else {
      this.summaryBadge.textContent = i18n.t('common.cubeNetReady');
      this.summaryBadge.className = 'text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-500/15 text-green-500';
    }
  }
}
