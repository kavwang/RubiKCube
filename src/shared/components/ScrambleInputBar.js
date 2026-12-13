import { createElement } from '../utils/dom-helpers.js';
import i18n from '../../i18n/i18n.js';

const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];

export class ScrambleInputBar {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onInput, onApply
    this.keypadOpen = false;
    this.init();
  }

  init() {
    this.render();
  }

  getValue() {
    return this.inputEl?.value ?? '';
  }

  setValue(value) {
    if (this.inputEl) {
      this.inputEl.value = value;
    }
  }

  setDisabled(disabled) {
    if (this.applyBtn) this.applyBtn.disabled = disabled;
    if (this.keypadToggleBtn) this.keypadToggleBtn.disabled = disabled;
    if (this.inputEl) this.inputEl.disabled = disabled;
  }

  toggleKeypad() {
    this.keypadOpen = !this.keypadOpen;
    this.keypadEl.classList.toggle('hidden', !this.keypadOpen);
    this.keypadToggleBtn.setAttribute('aria-expanded', this.keypadOpen ? 'true' : 'false');
    this.keypadToggleBtn.classList.toggle('bg-accent-blue/15', this.keypadOpen);
    this.keypadToggleBtn.classList.toggle('text-accent-blue', this.keypadOpen);
    this.keypadToggleBtn.classList.toggle('border-accent-blue/40', this.keypadOpen);
  }

  appendFace(face) {
    const val = this.getValue().trimEnd();
    this.setValue(val ? `${val} ${face}` : face);
    this.options.onInput?.();
  }

  applyModifier(mod) {
    const tokens = this.getValue().trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return;
    const last = tokens[tokens.length - 1];
    const base = last[0];
    if (!FACES.includes(base)) return;
    tokens[tokens.length - 1] = last.endsWith(mod) ? base : `${base}${mod}`;
    this.setValue(tokens.join(' '));
    this.options.onInput?.();
  }

  backspaceToken() {
    const tokens = this.getValue().trim().split(/\s+/).filter(Boolean);
    tokens.pop();
    this.setValue(tokens.join(' '));
    this.options.onInput?.();
  }

  clearTokens() {
    this.setValue('');
    this.options.onInput?.();
  }

  render() {
    this.wrapper = createElement('div', {
      className: 'flex flex-col gap-2 w-full'
    });

    const row = createElement('div', {
      className: 'flex items-center gap-1.5 w-full'
    });

    this.inputEl = createElement('input', {
      id: 'scrambleInput',
      type: 'text',
      autocomplete: 'off',
      autocapitalize: 'characters',
      spellcheck: 'false',
      className: 'input-apple flex-1 min-w-0 h-10 px-3 py-1.5 font-mono text-xs sm:text-sm',
      'data-i18n-placeholder': 'common.formulaPlaceholder',
      placeholder: i18n.t('common.formulaPlaceholder'),
      oninput: () => this.options.onInput?.(),
      onkeydown: (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          this.options.onApply?.(this.getValue());
        }
      }
    });

    this.keypadToggleBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand h-10 px-2.5 text-xs font-semibold rounded-xl border border-border-primary shrink-0',
      title: i18n.t('common.keypadToggle'),
      'data-i18n-title': 'common.keypadToggle',
      'aria-expanded': 'false',
      'aria-label': i18n.t('common.keypadToggle'),
      onclick: () => this.toggleKeypad()
    }, ['⌨']);

    this.applyBtn = createElement('button', {
      type: 'button',
      className: 'btn-apple touch-target-expand h-10 px-3 text-xs font-semibold rounded-xl border border-border-primary shrink-0',
      onclick: () => this.options.onApply?.(this.getValue())
    }, [
      createElement('span', { 'data-i18n': 'common.applyFormula' }, [i18n.t('common.applyFormula')])
    ]);

    row.appendChild(this.inputEl);
    row.appendChild(this.keypadToggleBtn);
    row.appendChild(this.applyBtn);
    this.wrapper.appendChild(row);

    // Collapsible mobile-friendly notation keypad
    this.keypadEl = createElement('div', {
      className: 'hidden flex flex-col gap-1.5 p-2 rounded-xl border border-border-primary bg-black/5 dark:bg-white/5'
    });

    const faceRow = createElement('div', { className: 'grid grid-cols-6 gap-1.5' });
    for (const face of FACES) {
      faceRow.appendChild(createElement('button', {
        type: 'button',
        className: 'move-chip',
        onclick: () => this.appendFace(face)
      }, [face]));
    }

    const modRow = createElement('div', { className: 'grid grid-cols-4 gap-1.5' });
    modRow.appendChild(createElement('button', {
      type: 'button',
      className: 'move-chip',
      onclick: () => this.applyModifier("'")
    }, ["' (CCW)"]));
    modRow.appendChild(createElement('button', {
      type: 'button',
      className: 'move-chip',
      onclick: () => this.applyModifier('2')
    }, ['2 (180°)']));
    modRow.appendChild(createElement('button', {
      type: 'button',
      className: 'move-chip',
      onclick: () => this.backspaceToken()
    }, ['⌫']));
    modRow.appendChild(createElement('button', {
      type: 'button',
      className: 'move-chip text-red-500',
      onclick: () => this.clearTokens()
    }, ['CLR']));

    this.keypadEl.appendChild(faceRow);
    this.keypadEl.appendChild(modRow);
    this.wrapper.appendChild(this.keypadEl);

    this.container.appendChild(this.wrapper);
  }
}
