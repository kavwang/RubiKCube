import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';

export class Panel {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onToggleCollapse, titleKey
    this.collapsed = false;
    this.footerVisible = true;
    this._touchStartY = null;
    this._isDraggingSheet = false;
    this._didDragMove = false;
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateToggleLabel());
  }

  toggle() {
    this.collapsed = !this.collapsed;
    this.updateUI();
    this.options.onToggleCollapse?.(this.collapsed);
  }

  setCollapsed(collapsed) {
    if (this.collapsed === collapsed) return;
    this.collapsed = collapsed;
    this.updateUI();
    this.options.onToggleCollapse?.(collapsed);
  }

  render() {
    this.panelEl = createElement('section', {
      id: 'controlPanel',
      className: 'panel-apple flex flex-col w-full md:w-[380px] lg:w-[400px] md:h-full z-40 rounded-t-3xl md:rounded-2xl border border-b-0 md:border-b overflow-hidden transition-all duration-300'
    });

    // Sheet top handle + header bar
    const panelHeader = createElement('div', {
      className: 'flex flex-col px-3.5 sm:px-5 pt-2 pb-2.5 sm:pt-4 sm:pb-3 border-b border-border-primary shrink-0 select-none'
    });

    // Drag handle (mobile only)
    const dragZone = createElement('div', {
      className: 'md:hidden flex justify-center pb-2 cursor-grab active:cursor-grabbing touch-none',
      ontouchstart: (e) => {
        this._touchStartY = e.touches?.[0]?.clientY ?? null;
        this._isDraggingSheet = this._touchStartY !== null;
        this._didDragMove = false;
        if (this._isDraggingSheet) {
          this.panelEl.style.transition = 'none';
        }
      },
      ontouchmove: (e) => {
        if (!this._isDraggingSheet || this._touchStartY === null) return;
        const currentY = e.touches?.[0]?.clientY ?? this._touchStartY;
        const dy = currentY - this._touchStartY;
        if (Math.abs(dy) > 10) {
          this._didDragMove = true;
        }
        if (!this.collapsed && dy > 0) {
          this.panelEl.style.transform = `translateY(${Math.min(220, dy)}px)`;
        } else if (this.collapsed && dy < 0) {
          this.panelEl.style.transform = `translateY(${Math.max(-18, dy * 0.25)}px)`;
        }
      },
      ontouchend: (e) => {
        if (this._touchStartY === null) return;
        const endY = e.changedTouches?.[0]?.clientY ?? this._touchStartY;
        const dy = endY - this._touchStartY;
        this._touchStartY = null;
        this._isDraggingSheet = false;
        this.panelEl.style.transition = '';
        this.panelEl.style.transform = '';
        if (dy > 36 && !this.collapsed) {
          this.setCollapsed(true);
        } else if (dy < -36 && this.collapsed) {
          this.setCollapsed(false);
        }
      },
      ontouchcancel: () => {
        this._touchStartY = null;
        this._isDraggingSheet = false;
        this.panelEl.style.transition = '';
        this.panelEl.style.transform = '';
      },
      onclick: () => {
        if (this._didDragMove) {
          this._didDragMove = false;
          return;
        }
        this.toggle();
      }
    }, [
      createElement('span', { className: 'sheet-handle-pill' })
    ]);
    panelHeader.appendChild(dragZone);

    const headerRow = createElement('div', {
      className: 'flex items-center justify-between gap-2.5'
    });

    // Slot for Mode SegmentedControl (always visible even when sheet is collapsed)
    this.headerSlotEl = createElement('div', {
      className: 'flex-1 min-w-0'
    });
    headerRow.appendChild(this.headerSlotEl);

    // Mobile expand/collapse button
    this.toggleLabelEl = createElement('span', { 'data-i18n': 'common.collapsePanel' }, [
      i18n.t('common.collapsePanel')
    ]);
    this.toggleChevronEl = createElement('span', { 'aria-hidden': 'true', className: 'text-[10px]' }, ['▼']);
    this.toggleBtn = createElement('button', {
      id: 'togglePanelBtn',
      type: 'button',
      'aria-expanded': 'true',
      className: 'btn-apple touch-target-expand md:hidden shrink-0 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-border-primary flex items-center gap-1',
      onclick: () => this.toggle()
    }, [this.toggleLabelEl, this.toggleChevronEl]);
    headerRow.appendChild(this.toggleBtn);
    panelHeader.appendChild(headerRow);
    this.panelEl.appendChild(panelHeader);

    // Collapsible main content area
    this.contentEl = createElement('div', {
      className: 'panel-scroll flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-5 py-3 sm:py-4 flex flex-col gap-3.5 sm:gap-4 transition-opacity duration-200'
    });
    this.panelEl.appendChild(this.contentEl);

    // Mobile-only quick dock shown when panel is collapsed
    this.collapsedDockEl = createElement('div', {
      className: 'md:hidden shrink-0 px-3.5 py-2 border-b border-border-primary hidden'
    });
    this.panelEl.appendChild(this.collapsedDockEl);

    // Sticky Footer (Status + Primary Solve/Playback Controls) - stays visible on mobile even when collapsed
    this.footerEl = createElement('div', {
      className: 'px-3.5 sm:px-4 pt-2.5 sm:pt-3 pb-[calc(0.65rem+env(safe-area-inset-bottom))] sm:pb-4 border-t border-border-primary bg-surface-panel/90 backdrop-blur-md flex flex-col gap-2.5 shrink-0'
    });
    this.panelEl.appendChild(this.footerEl);

    this.updateUI();
    this.container.appendChild(this.panelEl);
  }

  showFooter(visible) {
    this.footerVisible = visible;
    this.footerEl.classList.toggle('hidden', !visible);
  }

  updateToggleLabel() {
    if (!this.toggleLabelEl) return;
    const key = this.collapsed ? 'common.expandPanel' : 'common.collapsePanel';
    this.toggleLabelEl.setAttribute('data-i18n', key);
    this.toggleLabelEl.textContent = i18n.t(key);
    if (this.toggleChevronEl) {
      this.toggleChevronEl.textContent = this.collapsed ? '▲' : '▼';
    }
  }

  updateUI() {
    if (!this.panelEl) return;

    if (this.collapsed) {
      this.panelEl.classList.remove('max-h-[52dvh]');
      this.contentEl.classList.add('hidden', 'md:flex');
      this.collapsedDockEl.classList.remove('hidden');
      this.toggleBtn.setAttribute('aria-expanded', 'false');
    } else {
      this.panelEl.classList.add('max-h-[52dvh]', 'md:max-h-none');
      this.contentEl.classList.remove('hidden', 'md:flex');
      this.collapsedDockEl.classList.add('hidden');
      this.toggleBtn.setAttribute('aria-expanded', 'true');
    }

    if (this.footerEl) {
      this.footerEl.classList.toggle('hidden', !this.footerVisible);
    }
    this.updateToggleLabel();
  }

  appendChild(el) {
    this.contentEl.appendChild(el);
  }
}
