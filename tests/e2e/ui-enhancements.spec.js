import { test, expect } from '@playwright/test';

test.describe('UI/UX P0 & P1 Enhancements', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('rubik-lang', 'zh-TW');
      window.localStorage.setItem('rubik-theme', 'dark');
    });
    await page.goto('/two-by-two.html');

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      await expect(toggleBtn).toBeVisible();
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }
  });

  test('Color Palette should have radiogroup semantics, selection ring, checkmark, and white swatch shadow', async ({ page }) => {
    const palette = page.locator('.color-palette-grid');
    await expect(palette).toHaveAttribute('role', 'radiogroup');

    const buttons = palette.locator('button[role="radio"]');
    await expect(buttons).toHaveCount(6);

    // Initial selected color is 'U' (White)
    const whiteBtn = buttons.first();
    await expect(whiteBtn).toHaveAttribute('aria-checked', 'true');
    await expect(whiteBtn).toHaveClass(/ring-2/);
    await expect(whiteBtn).toHaveClass(/ring-accent-blue/);
    await expect(whiteBtn.locator('.checkmark')).toBeVisible();
    await expect(whiteBtn.locator('.checkmark')).toHaveText('✓');

    // Check white swatch inner shadow
    const whiteSwatch = whiteBtn.locator('span').first();
    await expect(whiteSwatch).toHaveClass(/shadow-\[inset_0_0_0_1px_rgba\(0,0,0,0\.15\)\]/);

    // Switch to another color (e.g. Red 'R')
    const redBtn = buttons.nth(1);
    await expect(redBtn).toHaveAttribute('aria-checked', 'false');
    await redBtn.click();

    await expect(redBtn).toHaveAttribute('aria-checked', 'true');
    await expect(redBtn).toHaveClass(/ring-2/);
    await expect(redBtn.locator('.checkmark')).toBeVisible();
    await expect(redBtn.locator('.checkmark')).toHaveText('✓');

    // Previous white button should now be unchecked
    await expect(whiteBtn).toHaveAttribute('aria-checked', 'false');
  });

  test('Status Bar should have role="status", aria-live="polite", and dynamic SVG icon', async ({ page }) => {
    const statusBar = page.locator('.statusBar');
    await expect(statusBar).toHaveAttribute('role', 'status');
    await expect(statusBar).toHaveAttribute('aria-live', 'polite');

    // Should have breathing dot and SVG icon
    await expect(statusBar.locator('.animate-pulse')).toBeVisible();
    await expect(statusBar.locator('svg')).toBeVisible();

    // Generate random scramble to trigger success/applied status
    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await randomBtn.click();

    // Verify SVG icon updates and is visible
    await expect(statusBar.locator('svg')).toBeVisible();
  });

  test('Playback Controls should be integrated 4-button horizontal grid with uniform height', async ({ page }) => {
    // 1. Scramble and solve
    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await randomBtn.click();

    const solveModeTab = page.locator('button[data-i18n="common.solveMode"]');
    await solveModeTab.click();

    const solveBtn = page.locator('button:has([data-i18n="common.solve"])');
    await solveBtn.click();

    // Verify playback wrapper is a 4-column grid
    const playbackGrid = page.locator('#controlPanel .grid-cols-4');
    await expect(playbackGrid).toBeVisible();

    // Order: Reset -> Prev -> Auto -> Next
    const buttons = playbackGrid.locator('button');
    await expect(buttons).toHaveCount(4);

    const resetBtn = buttons.nth(0);
    const prevBtn = buttons.nth(1);
    const autoBtn = buttons.nth(2);
    const nextBtn = buttons.nth(3);

    // Verify button heights are uniform h-11 and have touch-target-expand
    for (const btn of [resetBtn, prevBtn, autoBtn, nextBtn]) {
      await expect(btn).toHaveClass(/h-11/);
      await expect(btn).toHaveClass(/touch-target-expand/);
    }

    // Verify Next button has primary blue styling
    await expect(nextBtn).toHaveClass(/btn-apple-primary/);

    // Verify titles/i18n
    await expect(resetBtn).toHaveAttribute('title', /回到起點|Reset/);
    await expect(prevBtn).toHaveAttribute('title', /上一步|Prev/);
    await expect(autoBtn).toHaveAttribute('title', /自動播放|Auto/);
    await expect(nextBtn).toHaveAttribute('title', /下一步|Next/);
  });

  test('Floating Solver Card should be centered, have 36px buttons, and dynamic progress bar', async ({ page }) => {
    // 1. Scramble and solve
    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await randomBtn.click();

    const solveModeTab = page.locator('button[data-i18n="common.solveMode"]');
    await solveModeTab.click();

    const solveBtn = page.locator('button:has([data-i18n="common.solve"])');
    await solveBtn.click();

    // Floating solver card
    const card = page.locator('.card-hud');
    await expect(card).toBeVisible();

    // Centered positioning classes
    await expect(card).toHaveClass(/top-3/);
    await expect(card).toHaveClass(/left-1\/2/);
    await expect(card).toHaveClass(/-translate-x-1\/2/);
    await expect(card).toHaveClass(/max-w-\[440px\]/);

    // Check 36px buttons
    const buttons = card.locator('button');
    await expect(buttons).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      await expect(buttons.nth(i)).toHaveClass(/touch-target-expand/);
    }

    // Check progress bar exists
    const progressFill = card.locator('.bg-accent-blue.transition-all');
    await expect(progressFill).toBeAttached();

    // Initially at step 0, width is 0%
    await expect(progressFill).toHaveCSS('width', '0px');

    // Click next step
    const nextBtn = card.locator('button[title="下一步"], button[title="Next Step"]').first();
    const prevBtn = card.locator('button[title="上一步"], button[title="Prev Step"]').first();
    const resetBtn = card.locator('button[title="回到起點"], button[title="Reset Play"]').first();

    // At step 0, prev & reset in FloatingSolverCard must stay disabled
    await expect(prevBtn).toBeDisabled();
    await expect(resetBtn).toBeDisabled();

    // FloatingSolverCard and FPS counter must not overlap
    const cardBox = await card.boundingBox();
    const fpsBox = await page.locator('#fpsCounter').boundingBox();
    expect(cardBox && fpsBox).toBeTruthy();
    const overlaps = !(
      cardBox.x + cardBox.width <= fpsBox.x ||
      fpsBox.x + fpsBox.width <= cardBox.x ||
      cardBox.y + cardBox.height <= fpsBox.y ||
      fpsBox.y + fpsBox.height <= cardBox.y
    );
    expect(overlaps).toBe(false);

    await nextBtn.click();

    // After stepping forward, progress bar expands and becomes visible with width > 0
    await expect(progressFill).toBeVisible();
    await expect(async () => {
      const box = await progressFill.boundingBox();
      expect(box && box.width).toBeGreaterThan(0);
    }).toPass();

    // Back button icon and ColorPalette suffix must survive language switch
    const backBtn = page.locator('header a[href="./index.html"]');
    await expect(backBtn.locator('svg')).toBeVisible();

    const langBtn = page.locator('button[aria-label="Switch Language"]');
    await langBtn.click();
    await expect(backBtn.locator('svg')).toBeVisible();

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    const editTab = page.locator('button[data-i18n="common.editMode"]');
    await editTab.click();
    await expect(page.locator('.color-palette-grid button').first()).toContainText('(U)');
  });
});
