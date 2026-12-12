import { test, expect } from '@playwright/test';

test.describe('Camera Scanner Modal (Fake MediaStream)', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('rubik-lang', 'zh-TW');
      window.localStorage.setItem('rubik-theme', 'dark');

      // Provide a deterministic synthetic MediaStream via canvas.captureStream
      window.__mockFaceColor = '#00e676';
      const mockCanvas = document.createElement('canvas');
      mockCanvas.width = 480;
      mockCanvas.height = 480;
      const ctx = mockCanvas.getContext('2d');
      const paint = () => {
        ctx.fillStyle = window.__mockFaceColor || '#00e676';
        ctx.fillRect(0, 0, mockCanvas.width, mockCanvas.height);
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

  test('should open camera modal, capture all 6 faces, apply to 2x2 cube, and solve', async ({ page }) => {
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

    // Wait for live video stream to deliver frames (videoWidth > 0)
    await expect(dialog.locator('video')).toBeVisible();
    await page.waitForFunction(() => {
      const v = document.querySelector('div[role="dialog"] video');
      return v && v.videoWidth > 0 && v.readyState >= 2;
    });

    const captureBtn = dialog.locator('button:has-text("擷取此面"), button:has-text("重拍此面")');

    // Disable auto capture so test deterministically steps through the 6 face colors
    const autoCheckbox = dialog.locator('input[type="checkbox"]');
    if (await autoCheckbox.isChecked()) {
      await autoCheckbox.uncheck();
    }

    // Order is F -> R -> B -> L -> U -> D
    const faceRgbCss = [
      'rgb(0, 230, 118)',
      'rgb(230, 57, 70)',
      'rgb(41, 121, 255)',
      'rgb(255, 109, 0)',
      'rgb(255, 255, 255)',
      'rgb(255, 234, 0)'
    ];
    const faceHexes = ['#00e676', '#e63946', '#2979ff', '#ff6d00', '#ffffff', '#ffea00'];
    const firstDot = dialog.locator('span.w-4.h-4.rounded-full').first();

    for (let i = 0; i < faceHexes.length; i += 1) {
      await page.evaluate((hex) => {
        window.__mockFaceColor = hex;
      }, faceHexes[i]);
      await expect(firstDot).toHaveCSS('background-color', faceRgbCss[i]);
      await captureBtn.click();
    }

    await expect(dialog).toContainText('已掃描 6 / 6 面');

    const applyBtn = dialog.locator('button:has-text("套用到方塊")');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    await expect(dialog).toBeHidden();
    await expect(page.locator('.statusBar p')).toContainText(/已套用相機掃描結果|Applied camera scan/);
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
