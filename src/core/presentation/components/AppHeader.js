import { createElement } from '../dom-helpers.js';
import { ThemeToggle } from './ThemeToggle.js';
import { LanguageSwitcher } from './LanguageSwitcher.js';
import { SoundToggle } from './SoundToggle.js';
import { LblHelpModal } from './LblHelpModal.js';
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
      className: 'w-full px-3.5 py-2.5 sm:px-6 sm:py-3 flex items-center justify-between gap-2 border-b border-border-primary bg-surface-panel/75 backdrop-blur-xl shadow-xs sticky top-0 z-50 transition-colors duration-300'
    });

    // Left side: Title and Back button
    const leftSide = createElement('div', {
      className: 'flex items-center gap-2.5 sm:gap-4 min-w-0'
    });

    if (this.options.showBackBtn) {
      const backBtn = createElement('a', {
        href: './index.html',
        className: 'btn-apple touch-target-expand text-xs sm:text-sm flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg border border-border-primary shrink-0',
        title: i18n.t('common.backHome'),
        'data-i18n-title': 'common.backHome'
      }, [
        createElement('span', { className: 'flex items-center' }, [
          this.createBackIcon()
        ]),
        createElement('span', { className: 'sr-only sm:not-sr-only', 'data-i18n': 'common.backHome' }, [
          i18n.t('common.backHome')
        ])
      ]);
      leftSide.appendChild(backBtn);
    }

    const activeSize = this.options.activeSize;
    if (activeSize === 2 || activeSize === 3) {
      const switcher = createElement('nav', {
        'aria-label': 'Cube Size',
        className: 'inline-flex items-center p-0.5 rounded-lg bg-black/5 dark:bg-white/10 border border-border-primary shrink-0'
      }, [
        this.createSizeLink(2, './two-by-two.html', 'common.size2x2', activeSize === 2),
        this.createSizeLink(3, './three-by-three.html', 'common.size3x3', activeSize === 3)
      ]);
      leftSide.appendChild(switcher);
    }

    const brandMarkVisibility = (activeSize === 2 || activeSize === 3) ? 'hidden md:inline-flex ' : 'inline-flex ';
    const brandMark = createElement('span', {
      className: `${brandMarkVisibility}items-center justify-center w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500/20 to-emerald-500/20 border border-sky-400/25 text-sky-500 dark:text-sky-300 shrink-0`,
      'aria-hidden': 'true'
    }, [this.createCubeMarkIcon(activeSize)]);

    const titleVisibility = (activeSize === 2 || activeSize === 3) ? 'hidden md:block ' : '';
    const titleClass = this.options.showBackBtn
      ? `${titleVisibility}text-sm sm:text-base font-bold tracking-tight text-text-primary truncate`
      : 'text-base sm:text-lg font-bold tracking-tight text-text-primary truncate';

    const title = createElement('h1', {
      className: titleClass,
      'data-i18n': this.options.titleKey
    }, [
      i18n.t(this.options.titleKey)
    ]);
    
    leftSide.appendChild(brandMark);
    leftSide.appendChild(title);
    header.appendChild(leftSide);

    // Right side: Settings (Sound + Help + Lang + Theme)
    const rightSide = createElement('div', {
      className: 'flex items-center gap-1 sm:gap-2 shrink-0'
    });

    if (this.options.showBackBtn) {
      new SoundToggle(rightSide);
    }

    const defaultHelpTab = activeSize === 2 ? '2x2' : '3x3';
    this.helpModal = new LblHelpModal({ defaultTab: defaultHelpTab });
    this.helpBtn = createElement('button', {
      id: 'helpGuideBtn',
      type: 'button',
      className: 'btn-apple touch-target-expand w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center p-0 border border-border-primary bg-surface-card/65 backdrop-blur-md rounded-xl text-text-primary hover:text-sky-500 dark:hover:text-sky-300',
      'aria-label': 'LBL Help Guide',
      'data-i18n-title': 'help.openBtn',
      title: i18n.t('help.openBtn'),
      onclick: () => this.helpModal.open(defaultHelpTab)
    }, [this.createHelpIcon()]);
    rightSide.appendChild(this.helpBtn);

    new LanguageSwitcher(rightSide);
    new ThemeToggle(rightSide);

    header.appendChild(rightSide);
    this.container.appendChild(header);
  }

  createSizeLink(size, href, textKey, isActive) {
    const activeAccent = size === 2
      ? 'bg-sky-500/18 text-sky-600 dark:text-sky-300 ring-1 ring-sky-400/35 shadow-xs font-bold'
      : 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-400/35 shadow-xs font-bold';
    const stateClasses = isActive
      ? activeAccent
      : 'text-text-secondary hover:text-text-primary font-medium';
    const attrs = {
      href,
      'data-size-switch': String(size),
      'data-i18n': textKey,
      className: `px-2.5 py-1 text-xs rounded-md transition-all ${stateClasses}`
    };
    if (isActive) {
      attrs['aria-current'] = 'page';
    }
    return createElement('a', attrs, [i18n.t(textKey)]);
  }

  createCubeMarkIcon(activeSize) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('class', activeSize === 3 ? 'w-3.5 h-3.5 text-emerald-500 dark:text-emerald-300' : 'w-3.5 h-3.5 text-sky-500 dark:text-sky-300');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9');
    svg.appendChild(path);
    return svg;
  }

  createHelpIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('class', 'w-4 h-4 sm:w-[18px] sm:h-[18px]');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('d', 'M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z');
    svg.appendChild(path);
    return svg;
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
