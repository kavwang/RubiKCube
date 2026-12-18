import { test, expect } from '@playwright/test';

test.describe('2x2 Solver Page', () => {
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

  test('should load page layouts and elements', async ({ page }) => {
    await expect(page.locator('#viewer canvas')).toBeVisible();
    await expect(page.locator('#controlPanel')).toBeVisible();
    await expect(page.locator('#resetViewBtn')).toBeVisible();

    // Mode tabs segmented control
    await expect(page.locator('button[data-i18n="common.editMode"]')).toBeVisible();
    await expect(page.locator('button[data-i18n="common.solveMode"]')).toBeVisible();

    // Palette is shown by default in Edit Mode
    await expect(page.locator('.color-palette-grid button')).toHaveCount(6);

    // Solve CTA is directly reachable from Edit Mode without switching tabs
    await expect(page.locator('button:has([data-i18n="common.solve"])')).toBeVisible();
  });

  test('should run the solver flow seamlessly from Edit mode', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');

    // 1. Generate random scramble in Edit mode
    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await expect(randomBtn).toBeVisible();
    await randomBtn.click();

    const statusText = page.locator('.statusBar p');
    await expect(statusText).toBeVisible();
    await expect(statusText).toHaveText(/已套用打亂|Scramble applied/);

    // 2. Click Solve directly from Edit mode (auto-switches to Solve mode)
    const solveBtn = page.locator('button:has([data-i18n="common.solve"])');
    await expect(solveBtn).toBeVisible();
    await solveBtn.click();

    await expect(statusText).toHaveText(/找到解法|已產生|Optimal solution|LBL tutorial/);

    // Playback controls: mobile uses bottom sheet playback grid, desktop uses unified FloatingSolverCard
    const controlsScope = isMobile ? '#controlPanel .playback-controls' : '.card-hud';
    if (!isMobile) {
      await expect(page.locator('#controlPanel .playback-controls')).toBeHidden();
    }

    const resetBtn = page.locator(`${controlsScope} button`).nth(0);
    const prevBtn = page.locator(`${controlsScope} button`).nth(1);
    const nextBtn = page.locator(`${controlsScope} button`).nth(3);

    await expect(nextBtn).toBeVisible();
    await expect(prevBtn).toBeVisible();
    await expect(resetBtn).toBeVisible();

    if (isMobile) {
      // Expand sheet to inspect steps list
      const toggleBtn = page.locator('#togglePanelBtn');
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await toggleBtn.click();
    }

    const steps = page.locator('ol.list-none li');
    await expect(steps.first()).toBeVisible();

    // Click Next twice and verify step highlight advances
    await nextBtn.click();
    await expect(steps.first()).toHaveClass(/bg-accent-blue/);

    await nextBtn.click();
    await expect(steps.nth(1)).toHaveClass(/bg-accent-blue/);
  });
});
