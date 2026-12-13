import { SegmentedControl } from './SegmentedControl.js';

const SKIN_STORAGE_KEY = 'rubik-skin';

export function getSavedSkin() {
  try {
    const saved = localStorage.getItem(SKIN_STORAGE_KEY);
    if (saved === 'classic' || saved === 'stickerless' || saved === 'carbon') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'classic';
}

export class SkinSelector {
  constructor(container, options = {}) {
    this.container = container;
    this.options = options; // onChange, activeSkin
    this.activeSkin = options.activeSkin || getSavedSkin();
    this.init();
  }

  init() {
    this.control = new SegmentedControl(this.container, {
      segments: [
        { id: 'classic', textKey: 'common.skinClassic' },
        { id: 'stickerless', textKey: 'common.skinStickerless' },
        { id: 'carbon', textKey: 'common.skinCarbon' }
      ],
      activeId: this.activeSkin,
      onChange: (skin) => {
        this.activeSkin = skin;
        try {
          localStorage.setItem(SKIN_STORAGE_KEY, skin);
        } catch {
          // Ignore storage errors
        }
        this.options.onChange?.(skin);
      }
    });
  }
}
