import { createElement } from '../utils/dom-helpers.js';
import i18n from '../../i18n/i18n.js';

export class Panel {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onToggleCollapse
    this.collapsed = false;
    this.init();
  }

  init() {
    this.render();
  }

  toggle() {
    this.collapsed = !this.collapsed;
    this.updateUI();
    if (this.options.onToggleCollapse) {
      this.options.onToggleCollapse(this.collapsed);
    }
  }

  setCollapsed(collapsed) {
    if (this.collapsed === collapsed) return;
    this.collapsed = collapsed;
    this.updateUI();
    if (this.options.onToggleCollapse) {
      this.options.onToggleCollapse(collapsed);
    }
  }

  render() {
    // Left side/bottom panel
    this.panelEl = createElement('section', {
      id: 'controlPanel',
      className: 'panel-apple flex flex-col w-full md:w-[380px] h-[48dvh] md:h-full z-40 rounded-t-3xl md:rounded-t-none md:rounded-tr-3xl overflow-hidden transition-all duration-300'
    });

    // Header inside panel
    const panelHeader = createElement('div', {
      className: 'flex items-center justify-between px-5 py-3.5 md:py-4 border-b border-border-primary shrink-0'
    });

    this.titleEl = createElement('span', {
      className: 'text-sm font-semibold text-text-secondary tracking-wide uppercase',
      'data-i18n': this.options.titleKey
    }, [
      i18n.t(this.options.titleKey)
    ]);
    panelHeader.appendChild(this.titleEl);

    // Toggle button for collapse (usually only visible on mobile or as a small tab)
    this.toggleBtn = createElement('button', {
      id: 'togglePanelBtn',
      type: 'button',
      'aria-expanded': 'true',
      className: 'btn-apple text-xs px-2.5 py-1 rounded-lg border border-border-primary md:hidden',
      onclick: () => this.toggle()
    });
    panelHeader.appendChild(this.toggleBtn);
    this.panelEl.appendChild(panelHeader);

    // Content area inside panel
    this.contentEl = createElement('div', {
      className: 'flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-5 transition-opacity duration-200'
    });
    this.panelEl.appendChild(this.contentEl);

    // Sticky Footer area inside panel
    this.footerEl = createElement('div', {
      className: 'px-5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] border-t border-border-primary bg-surface-panel/85 backdrop-blur-md flex flex-col gap-3 shrink-0 transition-all duration-300 hidden'
    });
    this.panelEl.appendChild(this.footerEl);

    this.updateUI();
    this.container.appendChild(this.panelEl);
  }

  showFooter(visible) {
    this.footerVisible = visible;
    if (visible && !this.collapsed) {
      this.footerEl.classList.remove('hidden');
    } else {
      this.footerEl.classList.add('hidden');
    }
  }

  updateUI() {
    if (!this.panelEl) return;

    if (this.collapsed) {
      // Mobile collapse: height 64px, fade out contents (desktop stays full height)
      this.panelEl.classList.add('h-[64px]', 'md:h-full', 'md:w-[380px]');
      this.panelEl.classList.remove('h-[48dvh]');
      this.contentEl.classList.add('opacity-0', 'pointer-events-none');
      if (this.footerEl) this.footerEl.classList.add('hidden', 'md:flex');
      this.toggleBtn.setAttribute('aria-expanded', 'false');
      this.toggleBtn.textContent = i18n.t('common.expandPanel');
      this.toggleBtn.setAttribute('data-i18n', 'common.expandPanel');
    } else {
      // Expanded
      this.panelEl.classList.remove('h-[64px]');
      this.panelEl.classList.add('h-[48dvh]', 'md:h-full', 'md:w-[380px]');
      this.contentEl.classList.remove('opacity-0', 'pointer-events-none');
      if (this.footerEl) {
        this.footerEl.classList.remove('md:flex');
        if (this.footerVisible) {
          this.footerEl.classList.remove('hidden');
        } else {
          this.footerEl.classList.add('hidden');
        }
      }
      this.toggleBtn.setAttribute('aria-expanded', 'true');
      this.toggleBtn.textContent = i18n.t('common.collapsePanel');
      this.toggleBtn.setAttribute('data-i18n', 'common.collapsePanel');
    }
  }

  appendChild(el) {
    this.contentEl.appendChild(el);
  }
}
