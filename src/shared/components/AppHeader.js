import { createElement } from '../utils/dom-helpers.js';
import { ThemeToggle } from './ThemeToggle.js';
import { LanguageSwitcher } from './LanguageSwitcher.js';
import { SoundToggle } from './SoundToggle.js';
import i18n from '../../i18n/i18n.js';

export class AppHeader {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // titleKey, showBackBtn
    this.init();
  }

  init() {
    this.render();
  }

  render() {
    // Header container
    const header = createElement('header', {
      className: 'w-full px-3.5 py-2.5 sm:px-6 sm:py-3.5 flex items-center justify-between gap-2 border-b border-border-primary bg-surface-panel/60 backdrop-blur-md sticky top-0 z-50 transition-colors duration-300'
    });

    // Left side: Title and Back button
    const leftSide = createElement('div', {
      className: 'flex items-center gap-2.5 sm:gap-4 min-w-0'
    });

    if (this.options.showBackBtn) {
      const backBtn = createElement('a', {
        href: './index.html',
        className: 'btn-apple touch-target-expand text-xs sm:text-sm flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-primary shrink-0'
      }, [
        createElement('span', { className: 'flex items-center' }, [
          this.createBackIcon()
        ]),
        createElement('span', { 'data-i18n': 'common.backHome' }, [
          i18n.t('common.backHome')
        ])
      ]);
      leftSide.appendChild(backBtn);
    }

    const titleClass = this.options.showBackBtn
      ? 'text-sm sm:text-lg font-semibold tracking-tight text-text-primary truncate'
      : 'text-base sm:text-lg font-semibold tracking-tight text-text-primary truncate';

    const title = createElement('h1', {
      className: titleClass,
      'data-i18n': this.options.titleKey
    }, [
      i18n.t(this.options.titleKey)
    ]);
    
    leftSide.appendChild(title);
    header.appendChild(leftSide);

    // Right side: Settings (Sound + Lang + Theme)
    const rightSide = createElement('div', {
      className: 'flex items-center gap-1.5 sm:gap-2.5 shrink-0'
    });

    if (this.options.showBackBtn) {
      new SoundToggle(rightSide);
    }
    new LanguageSwitcher(rightSide);
    new ThemeToggle(rightSide);

    header.appendChild(rightSide);
    this.container.appendChild(header);
  }

  createBackIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.5');
    svg.setAttribute('class', 'w-4 h-4');
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M15.75 19.5L8.25 12l7.5-7.5');
    
    svg.appendChild(path);
    return svg;
  }
}
