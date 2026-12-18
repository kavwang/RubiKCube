import { test, expect } from '@playwright/test';

test.describe('3x3 Solver Page', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('rubik-lang', 'zh-TW');
      window.localStorage.setItem('rubik-theme', 'dark');
    });
    await page.goto('/three-by-three.html');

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

    await expect(page.locator('button[data-i18n="common.editMode"]')).toBeVisible();
    await expect(page.locator('button[data-i18n="common.solveMode"]')).toBeVisible();
    await expect(page.locator('#scrambleInput')).toBeVisible();
    await expect(page.locator('button:has([data-i18n="common.solve"])')).toBeVisible();
  });

  test('should support notation keypad and run the solver flow', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');

    // 1. Open notation keypad and enter "R U R' U'"
    const keypadToggle = page.locator('button[data-i18n-title="common.keypadToggle"]');
    await expect(keypadToggle).toBeVisible();
    await keypadToggle.click();

    await page.locator('.move-chip', { hasText: /^R$/ }).click();
    await page.locator('.move-chip', { hasText: /^U$/ }).click();
    await page.locator('.move-chip', { hasText: /^R$/ }).click();
    await page.locator('.move-chip', { hasText: /CCW/ }).click();
    await page.locator('.move-chip', { hasText: /^U$/ }).click();
    await page.locator('.move-chip', { hasText: /CCW/ }).click();

    await expect(page.locator('#scrambleInput')).toHaveValue("R U R' U'");

    const applyBtn = page.locator('button:has([data-i18n="common.applyFormula"])');
    await expect(applyBtn).toBeVisible();
    await applyBtn.click();

    const statusText = page.locator('.statusBar p');
    await expect(statusText).toBeVisible();
    await expect(statusText).toHaveText(/已套用打亂|Scramble applied/);

    // 2. Click Solve directly from Edit mode (auto-switches to Solve mode)
    const solveBtn = page.locator('button:has([data-i18n="common.solve"])');
    await expect(solveBtn).toBeVisible();
    await solveBtn.click();

    await expect(statusText).toHaveText(/找到解法|已產生|Optimal solution|Kociemba solution|LBL tutorial/);

    const controlsScope = isMobile ? '#controlPanel .playback-controls' : '.card-hud';
    if (!isMobile) {
      await expect(page.locator('#controlPanel .playback-controls')).toBeHidden();
    }
    const nextBtn = page.locator(`${controlsScope} button`).nth(3);
    await expect(nextBtn).toBeVisible();

    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await toggleBtn.click();
    }

    const steps = page.locator('ol.list-none li');
    await expect(steps.first()).toBeVisible();

    await nextBtn.click();
    await expect(steps.first()).toHaveClass(/bg-accent-blue/);

    await nextBtn.click();
    await expect(steps.nth(1)).toHaveClass(/bg-accent-blue/);
  });
});
