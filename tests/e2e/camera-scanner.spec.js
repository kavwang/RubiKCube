import { test, expect } from '@playwright/test';

test.describe('Camera Scanner Modal (Fake MediaStream with Contour)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('rubik-lang', 'zh-TW');
      window.localStorage.setItem('rubik-theme', 'dark');

      // Render an off-center, slightly rotated 2x2 cube face on dark background
      window.__mockFaceColor = '#00e676';
      const mockCanvas = document.createElement('canvas');
      mockCanvas.width = 480;
      mockCanvas.height = 480;
      const ctx = mockCanvas.getContext('2d');

      const paint = () => {
        ctx.fillStyle = '#1b1f27';
        ctx.fillRect(0, 0, mockCanvas.width, mockCanvas.height);

        ctx.save();
        ctx.translate(255, 232);
        ctx.rotate(0.14); // ~8 deg tilt
        const cubeSpan = 220;
        const half = cubeSpan / 2;

        // Cube black plastic frame
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(-half, -half, cubeSpan, cubeSpan);

        // 2x2 stickers
        const cell = cubeSpan / 2;
        const pad = 10;
        ctx.fillStyle = window.__mockFaceColor || '#00e676';
        for (let r = 0; r < 2; r += 1) {
          for (let c = 0; c < 2; c += 1) {
            ctx.fillRect(
              -half + c * cell + pad,
              -half + r * cell + pad,
              cell - pad * 2,
              cell - pad * 2
            );
          }
        }
        ctx.restore();
      };

      paint();
      setInterval(paint, 50);

      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: async () => {
            paint();
            return mockCanvas.captureStream(15);
          },
          enumerateDevices: async () => [
            { kind: 'videoinput', deviceId: 'mock-back', label: 'Back Camera' },
            { kind: 'videoinput', deviceId: 'mock-front', label: 'Front Camera' }
          ]
        }
      });
    });
  });

  test('should detect cube contour, capture all 6 faces, and apply to 2x2 cube', async ({ page }) => {
    await page.goto('/two-by-two.html');

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    const scanBtn = page.locator('button:has([data-i18n="camera.scanBtn"])');
    await expect(scanBtn).toBeVisible();
    await expect(scanBtn).toBeInViewport();
    await scanBtn.click();

    const dialog = page.locator('div[role="dialog"]');
    await expect(dialog).toBeVisible();

    await expect(dialog.locator('video')).toBeVisible();
    await page.waitForFunction(() => {
      const v = document.querySelector('div[role="dialog"] video');
      return v && v.videoWidth > 0 && v.readyState >= 2;
    });

    const captureBtn = dialog.locator('button:has-text("擷取此面"), button:has-text("重拍此面")');

    // Auto capture defaults to OFF so it does not falsely race through all 6 faces
    const autoCheckbox = dialog.locator('input[type="checkbox"]');
    await expect(autoCheckbox).not.toBeChecked();

    // Contour detector should enable capture button once cube outline is found
    await expect(captureBtn).toBeEnabled({ timeout: 5000 });

    // Order is F -> R -> B -> L -> U -> D
    const faceHexes = ['#00e676', '#e63946', '#2979ff', '#ff6d00', '#ffffff', '#ffea00'];
    for (let i = 0; i < faceHexes.length; i += 1) {
      await page.evaluate((hex) => {
        window.__mockFaceColor = hex;
      }, faceHexes[i]);
      await page.waitForTimeout(160);
      await expect(captureBtn).toBeEnabled();
      await captureBtn.click();
    }

    await expect(dialog).toContainText('已掃描 6 / 6 面');
    await expect(dialog.locator('#scanValidationBanner')).toContainText(/合理性檢查通過|Verified/);

    const applyBtn = dialog.locator('button:has-text("套用到方塊")');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    await expect(dialog).toBeHidden();
    await expect(page.locator('.statusBar p')).toContainText(/已套用相機掃描結果|Applied camera scan/);
  });

  test('should reject invalid 6-face scan and prevent applying unsolvable cube', async ({ page }) => {
    await page.goto('/two-by-two.html');

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    await page.locator('button:has([data-i18n="camera.scanBtn"])').click();
    const dialog = page.locator('div[role="dialog"]');
    await expect(dialog).toBeVisible();

    await page.waitForFunction(() => {
      const v = document.querySelector('div[role="dialog"] video');
      return v && v.videoWidth > 0 && v.readyState >= 2;
    });

    const captureBtn = dialog.locator('button:has-text("擷取此面"), button:has-text("重拍此面")');
    await expect(captureBtn).toBeEnabled({ timeout: 5000 });

    // Capture the exact same green color for all 6 faces (physically impossible cube)
    for (let i = 0; i < 6; i += 1) {
      await captureBtn.click();
    }

    await expect(dialog).toContainText('已掃描 6 / 6 面');
    await expect(dialog.locator('#scanValidationBanner')).toContainText(/狀態不合理|Invalid cube/);
    await expect(dialog.locator('button:has-text("套用到方塊")')).toBeDisabled();
  });

  test('should highlight suspect twisted corners in orange on 2D preview grid and face tabs', async ({ page }) => {
    await page.goto('/two-by-two.html');

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    await page.locator('button:has([data-i18n="camera.scanBtn"])').click();
    const dialog = page.locator('div[role="dialog"]');
    await expect(dialog).toBeVisible();

    await page.waitForFunction(() => {
      const v = document.querySelector('div[role="dialog"] video');
      return v && v.videoWidth > 0 && v.readyState >= 2;
    });

    const captureBtn = dialog.locator('button:has-text("擷取此面"), button:has-text("重拍此面")');
    await expect(captureBtn).toBeEnabled({ timeout: 5000 });

    // Scan valid solved 2x2 cube: F, R, B, L, U, D
    const faceHexes = ['#00e676', '#e63946', '#2979ff', '#ff6d00', '#ffffff', '#ffea00'];
    for (const hex of faceHexes) {
      await page.evaluate((h) => { window.__mockFaceColor = h; }, hex);
      await page.waitForTimeout(140);
      await captureBtn.click();
    }
    await expect(dialog.locator('#scanValidationBanner')).toContainText(/合理性檢查通過|Verified/);

    // Manually twist URF corner CW via 2D preview cells: U[3]=R, R[0]=F, F[1]=U
    // Select Red brush -> click U tab -> click cell 3
    await dialog.locator('button[title="紅"], button[title="Red"]').click();
    await dialog.locator('button[data-has-suspect]', { hasText: /^U/ }).click();
    await dialog.locator('button[data-suspect]').nth(3).click();

    // Select Green brush -> click R tab -> click cell 0
    await dialog.locator('button[title="綠"], button[title="Green"]').click();
    await dialog.locator('button[data-has-suspect]', { hasText: /^R/ }).click();
    await dialog.locator('button[data-suspect]').nth(0).click();

    // Select White brush -> click F tab -> click cell 1
    await dialog.locator('button[title="白"], button[title="White"]').click();
    await dialog.locator('button[data-has-suspect]', { hasText: /^F/ }).click();
    await dialog.locator('button[data-suspect]').nth(1).click();

    // Now URF is twisted: U, R, F tabs & URF cells must be marked orange!
    await expect(dialog.locator('button[data-has-suspect="true"]')).toHaveCount(3);
    const fCell1 = dialog.locator('button[data-suspect]').nth(1);
    await expect(fCell1).toHaveAttribute('data-suspect', 'true');
    await expect(fCell1).toHaveClass(/border-orange-400/);
    await expect(fCell1).toHaveClass(/ring-orange-400/);
    await expect(dialog.locator('button:has-text("套用到方塊")')).toBeDisabled();
  });

  test('3x3 camera scan button should be immediately visible in viewport without scrolling', async ({ page }) => {
    await page.goto('/three-by-three.html');

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    const scanBtn = page.locator('button:has([data-i18n="camera.scanBtn"])');
    await expect(scanBtn).toBeVisible();
    await expect(scanBtn).toBeInViewport();
  });
});
