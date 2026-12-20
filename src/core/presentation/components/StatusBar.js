import { createElement } from '../dom-helpers.js';
import i18n from '../../i18n/i18n.js';

export class StatusBar {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options;
    this.statusKey = options.initialKey || 'status.initializing';
    this.statusVars = options.initialVars || {};
    this.customText = null;
    this.type = 'info'; // info, success, warning, error
    this.init();
  }

  init() {
    this.render();
    i18n.onLanguageChange(() => this.updateUI());
  }

  setStatus(key, variables = {}, type = 'info') {
    this.statusKey = key;
    this.statusVars = variables;
    this.customText = null;
    this.type = type;
    this.updateUI();
  }

  setRawText(text, type = 'info') {
    this.customText = text;
    this.statusKey = null;
    this.statusVars = {};
    this.type = type;
    this.updateUI();
  }

  render() {
    this.wrapper = createElement('div', {
      className: 'statusBar border border-border-primary rounded-xl sm:rounded-2xl bg-black/5 dark:bg-white/5 px-3 py-2 sm:px-4 sm:py-2.5 flex items-center gap-2 transition-all duration-300',
      role: 'status',
      'aria-live': 'polite'
    });

    // Pulse dot
    this.dot = createElement('span', {
      className: 'w-2 h-2 rounded-full bg-accent-blue animate-pulse shrink-0'
    });
    this.wrapper.appendChild(this.dot);

    // Icon container
    this.iconEl = createElement('span', {
      className: 'flex items-center justify-center shrink-0 w-4 h-4'
    });
    this.wrapper.appendChild(this.iconEl);

    // Text label
    this.textEl = createElement('p', {
      className: 'text-xs font-semibold text-text-primary m-0 leading-snug'
    });
    this.wrapper.appendChild(this.textEl);

    this.container.appendChild(this.wrapper);
    this.updateUI();
  }

  updateUI() {
    if (!this.textEl) return;

    // Apply color and icon depending on type
    this.dot.className = 'w-2 h-2 rounded-full animate-pulse shrink-0';
    this.wrapper.className = 'statusBar border rounded-xl sm:rounded-2xl px-3 py-2 sm:px-4 sm:py-2.5 flex items-center gap-2 transition-all duration-300';
    this.iconEl.innerHTML = '';

    if (this.type === 'error') {
      this.dot.classList.add('bg-red-500', 'shadow-[0_0_8px_rgba(239,68,68,0.65)]');
      this.wrapper.classList.add('border-red-500/30', 'bg-red-500/10');
      this.iconEl.appendChild(this.createErrorIcon());
    } else if (this.type === 'success') {
      this.dot.classList.add('bg-emerald-500', 'shadow-[0_0_8px_rgba(16,185,129,0.65)]');
      this.wrapper.classList.add('border-emerald-500/30', 'bg-emerald-500/10');
      this.iconEl.appendChild(this.createSuccessIcon());
    } else if (this.type === 'warning') {
      this.dot.classList.add('bg-amber-500', 'shadow-[0_0_8px_rgba(245,158,11,0.65)]');
      this.wrapper.classList.add('border-amber-500/30', 'bg-amber-500/10');
      this.iconEl.appendChild(this.createWarningIcon());
    } else {
      // Info
      this.dot.classList.add('bg-sky-500', 'shadow-[0_0_8px_rgba(14,165,233,0.6)]');
      this.wrapper.classList.add('border-border-primary', 'bg-black/5', 'dark:bg-white/5');
      this.iconEl.appendChild(this.createInfoIcon());
    }

    if (this.customText) {
      this.textEl.textContent = this.customText;
    } else if (this.statusKey) {
      this.textEl.textContent = i18n.t(this.statusKey, this.statusVars);
    }
  }

  createSuccessIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4 text-green-500 shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', 'M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z');
    path.setAttribute('clip-rule', 'evenodd');
    svg.appendChild(path);
    return svg;
  }

  createErrorIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4 text-red-500 shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', 'M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z');
    path.setAttribute('clip-rule', 'evenodd');
    svg.appendChild(path);
    return svg;
  }

  createWarningIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4 text-amber-500 shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', 'M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z');
    path.setAttribute('clip-rule', 'evenodd');
    svg.appendChild(path);
    return svg;
  }

  createInfoIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('class', 'w-4 h-4 text-accent-blue shrink-0');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill-rule', 'evenodd');
    path.setAttribute('d', 'M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5h.253a.25.25 0 01.244.304l-.459 2.066A1.75 1.75 0 0010.747 15H11a.75.75 0 000-1.5h-.253a.25.25 0 01-.244-.304l.459-2.066A1.75 1.75 0 009.253 9H9z');
    path.setAttribute('clip-rule', 'evenodd');
    svg.appendChild(path);
    return svg;
  }
}
