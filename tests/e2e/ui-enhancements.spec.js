import { test, expect } from '@playwright/test';

test.describe('UI/UX Mobile & Desktop Ergonomics', () => {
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

  test('Color Palette should have radiogroup semantics, selection ring, checkmark, and synced mobile quick bar', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');
    const palette = page.locator('.color-palette-grid');
    await expect(palette).toHaveAttribute('role', 'radiogroup');

    const buttons = palette.locator('button[role="radio"]');
    await expect(buttons).toHaveCount(6);

    const whiteBtn = buttons.first();
    await expect(whiteBtn).toHaveAttribute('aria-checked', 'true');
    await expect(whiteBtn).toHaveClass(/ring-2/);
    await expect(whiteBtn).toHaveClass(/ring-accent-blue/);
    await expect(whiteBtn.locator('.checkmark')).toBeVisible();
    await expect(whiteBtn.locator('.checkmark')).toHaveText('✓');

    const whiteSwatch = whiteBtn.locator('span').first();
    await expect(whiteSwatch).toHaveClass(/shadow-\[inset_0_0_0_1px_rgba\(0,0,0,0\.15\)\]/);

    // Switch to Red 'R'
    const redBtn = buttons.nth(1);
    await expect(redBtn).toHaveAttribute('aria-checked', 'false');
    await redBtn.click();

    await expect(redBtn).toHaveAttribute('aria-checked', 'true');
    await expect(whiteBtn).toHaveAttribute('aria-checked', 'false');

    // On mobile, collapsing the sheet reveals the synced quick-paint color bar
    if (isMobile) {
      await page.locator('#togglePanelBtn').click();
      const compactBar = page.locator('.compact-color-bar');
      await expect(compactBar).toBeVisible();
      await expect(compactBar.locator('button[role="radio"]').nth(1)).toHaveAttribute('aria-checked', 'true');

      // Select Green 'F' from the quick bar and expand to verify sync
      await compactBar.locator('button[role="radio"]').nth(2).click();
      await page.locator('#togglePanelBtn').click();
      await expect(buttons.nth(2)).toHaveAttribute('aria-checked', 'true');
    }
  });

  test('Status Bar should stay visible even when mobile sheet is collapsed', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');
    const statusBar = page.locator('.statusBar');
    await expect(statusBar).toHaveAttribute('role', 'status');
    await expect(statusBar).toHaveAttribute('aria-live', 'polite');

    await expect(statusBar.locator('.animate-pulse')).toBeVisible();
    await expect(statusBar.locator('svg')).toBeVisible();

    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await randomBtn.click();
    await expect(statusBar.locator('svg')).toBeVisible();

    if (isMobile) {
      await page.locator('#togglePanelBtn').click();
      await expect(statusBar).toBeVisible();
      await expect(statusBar.locator('p')).toHaveText(/已套用打亂|Scramble applied/);
    }
  });

  test('Playback Controls should be unified 4-button layout on mobile and desktop', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');
    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await randomBtn.click();

    const solveBtn = page.locator('button:has([data-i18n="common.solve"])');
    await solveBtn.click();

    const playbackGrid = page.locator('#controlPanel .playback-controls');
    if (isMobile) {
      await expect(playbackGrid).toBeVisible();

      const buttons = playbackGrid.locator('button');
      await expect(buttons).toHaveCount(4);

      const [resetBtn, prevBtn, autoBtn, nextBtn] = [
        buttons.nth(0),
        buttons.nth(1),
        buttons.nth(2),
        buttons.nth(3)
      ];

      for (const btn of [resetBtn, prevBtn, autoBtn, nextBtn]) {
        await expect(btn).toHaveClass(/h-11/);
        await expect(btn).toHaveClass(/touch-target-expand/);
      }

      await expect(nextBtn).toHaveClass(/btn-apple-primary/);
      await expect(resetBtn).toHaveAttribute('title', /回到起點|Reset/);
      await expect(prevBtn).toHaveAttribute('title', /上一步|Prev/);
      await expect(autoBtn).toHaveAttribute('title', /自動播放|Auto/);
      await expect(nextBtn).toHaveAttribute('title', /下一步|Next/);

      const nextBox = await nextBtn.boundingBox();
      const autoBox = await autoBtn.boundingBox();
      expect(nextBox && autoBox).toBeTruthy();
      expect(nextBox.width).toBeGreaterThan(autoBox.width);
      expect(nextBox.width * nextBox.height).toBeGreaterThan(autoBox.width * autoBox.height);
    } else {
      await expect(playbackGrid).toBeHidden();
      const card = page.locator('.card-hud');
      await expect(card).toBeVisible();
      const buttons = card.locator('button');
      await expect(buttons).toHaveCount(5);

      const [resetBtn, prevBtn, autoBtn, nextBtn, speedBtn] = [
        buttons.nth(0),
        buttons.nth(1),
        buttons.nth(2),
        buttons.nth(3),
        buttons.nth(4)
      ];
      await expect(nextBtn).toHaveClass(/btn-apple-primary/);
      await expect(resetBtn).toHaveAttribute('title', /回到起點|Reset/);
      await expect(prevBtn).toHaveAttribute('title', /上一步|Prev/);
      await expect(autoBtn).toHaveAttribute('title', /自動播放|Auto/);
      await expect(nextBtn).toHaveAttribute('title', /下一步|Next/);
      await expect(speedBtn).toHaveText('1×');

      const nextBox = await nextBtn.boundingBox();
      const autoBox = await autoBtn.boundingBox();
      expect(nextBox && autoBox).toBeTruthy();
      expect(nextBox.width).toBeGreaterThan(autoBox.width);
      expect(nextBox.width * nextBox.height).toBeGreaterThan(autoBox.width * autoBox.height);
    }
  });

  test('Desktop HUD / Mobile Thumb Dock should track next move cleanly without overlapping toolbar', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');

    // FPS counter should be hidden in normal mode
    await expect(page.locator('#fpsCounter')).toBeHidden();

    const randomBtn = page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")');
    await randomBtn.click();

    const solveBtn = page.locator('button:has([data-i18n="common.solve"])');
    await solveBtn.click();

    if (isMobile) {
      // Mobile hides floating desktop card (no duplicate controls) and uses bottom thumb dock
      await expect(page.locator('.card-hud')).toBeHidden();
      const collapsedDock = page.locator('#controlPanel');
      await expect(collapsedDock).toContainText(/下一步：|Next:/);

      const nextBtn = page.locator('#controlPanel .playback-controls button').nth(3);
      await expect(nextBtn).toBeVisible();
      await nextBtn.click();
    } else {
      const card = page.locator('.card-hud');
      await expect(card).toBeVisible();
      await expect(card).toHaveClass(/bottom-4/);
      await expect(card).toHaveClass(/left-1\/2/);
      await expect(card).toHaveClass(/-translate-x-1\/2/);

      // Step 0 displays NEXT move matching 3D arrow
      await expect(card).toContainText(/下一步：|Next:/);

      const buttons = card.locator('button');
      await expect(buttons).toHaveCount(5);
      for (let i = 0; i < 5; i++) {
        await expect(buttons.nth(i)).toHaveClass(/touch-target-expand/);
      }

      const progressFill = card.locator('.bg-accent-blue.transition-all');
      await expect(progressFill).toBeAttached();
      await expect(progressFill).toHaveCSS('width', '0px');

      const nextBtn = card.locator('button[title="下一步"], button[title="Next Step"]').first();
      const prevBtn = card.locator('button[title="上一步"], button[title="Prev Step"]').first();
      const resetBtn = card.locator('button[title="回到起點"], button[title="Reset Play"]').first();

      await expect(prevBtn).toBeDisabled();
      await expect(resetBtn).toBeDisabled();

      const cardBox = await card.boundingBox();
      const toolbarBox = await page.locator('#viewportToolbar').boundingBox();
      expect(cardBox && toolbarBox).toBeTruthy();
      const overlaps = !(
        cardBox.x + cardBox.width <= toolbarBox.x ||
        toolbarBox.x + toolbarBox.width <= cardBox.x ||
        cardBox.y + cardBox.height <= toolbarBox.y ||
        toolbarBox.y + toolbarBox.height <= cardBox.y
      );
      expect(overlaps).toBe(false);

      await nextBtn.click();
      await expect(async () => {
        const box = await progressFill.boundingBox();
        expect(box && box.width).toBeGreaterThan(0);
      }).toPass();
    }

    // Back button icon and ColorPalette count badge must survive language switch
    const backBtn = page.locator('header a[href="./index.html"]');
    await expect(backBtn.locator('svg')).toBeVisible();

    const langBtn = page.locator('button[aria-label="Switch Language"]');
    await langBtn.click();
    await expect(backBtn.locator('svg')).toBeVisible();

    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    const editTab = page.locator('button[data-i18n="common.editMode"]');
    await editTab.click();
    const firstColorBtn = page.locator('.color-palette-grid button').first();
    await expect(firstColorBtn).toContainText('White');
    await expect(firstColorBtn).toContainText('4/4');
  });

  test('should support 2D Cube Net, Skin Popover, Flip View, Sound Toggle, and Phase Progress Bar', async ({ page }) => {
    // Sound toggle in header
    const soundBtn = page.locator('button[aria-label="Toggle Sound"]');
    await expect(soundBtn).toBeVisible();
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'true');
    await soundBtn.click();
    await expect(soundBtn).toHaveAttribute('aria-pressed', 'false');

    // Flip view button in viewport toolbar
    const flipBtn = page.locator('#flipViewBtn');
    await expect(flipBtn).toBeVisible();
    await flipBtn.click();
    await expect(flipBtn).toContainText(/回到正面|Flip Front/);
    await flipBtn.click();
    await expect(flipBtn).toContainText(/翻看背面|Flip Back/);

    // 2D Cube Net toggle
    const netToggle = page.locator('button:has([data-i18n="common.cubeNetToggle"])');
    await expect(netToggle).toBeVisible();
    await netToggle.click();
    await expect(netToggle).toHaveAttribute('aria-expanded', 'true');

    // Skin popover in viewport toolbar (Classic / Stickerless / Carbon)
    const skinMenuBtn = page.locator('#skinMenuBtn');
    await expect(skinMenuBtn).toBeVisible();
    await skinMenuBtn.click();
    const skinPopover = page.locator('#skinPopover');
    await expect(skinPopover).toBeVisible();

    const stickerlessTab = skinPopover.locator('button[data-i18n="common.skinStickerless"]');
    await expect(stickerlessTab).toBeVisible();
    await stickerlessTab.click();
    await expect(skinPopover).toBeHidden();

    // Re-open to verify selection persisted
    await skinMenuBtn.click();
    await expect(stickerlessTab).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Escape');
    await expect(skinPopover).toBeHidden();

    // Scramble & Solve to verify Phase Progress Bar
    await page.locator('button:has-text("隨機打亂"), button:has-text("Random Scramble")').click();
    await page.locator('button:has([data-i18n="common.solve"])').click();
    await expect(page.locator('.statusBar p')).toHaveText(/找到解法|已產生|Optimal solution|LBL tutorial/);

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      await page.locator('#togglePanelBtn').click();
    }

    await expect(page.locator('#controlPanel button:has-text("第一層"), #controlPanel button:has-text("Layer 1")')).toBeVisible();

    // LBL Stage HUD should be visible in 3D viewport and not overlap #viewportToolbar
    const stageHud = page.locator('#lblStageHud');
    await expect(stageHud).toBeVisible();
    await expect(stageHud).toContainText(/LBL\s+\d\/3/);

    const hudBox = await stageHud.boundingBox();
    const toolbarBox = await page.locator('#viewportToolbar').boundingBox();
    expect(hudBox && toolbarBox).toBeTruthy();
    const hudOverlapsToolbar = !(
      hudBox.x + hudBox.width <= toolbarBox.x ||
      toolbarBox.x + toolbarBox.width <= hudBox.x ||
      hudBox.y + hudBox.height <= toolbarBox.y ||
      toolbarBox.y + toolbarBox.height <= hudBox.y
    );
    expect(hudOverlapsToolbar).toBe(false);
  });

  test('should support header 2x2/3x3 switcher, auto-re-solve on method toggle, and debug FPS flag', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');

    // Header 2x2 -> 3x3 quick switcher
    const switch3x3 = page.locator('header a[data-size-switch="3"]');
    await expect(switch3x3).toBeVisible();
    await switch3x3.click();
    await expect(page).toHaveURL(/\/three-by-three\.html/);

    // Verify debug=1 reveals FPS counter
    await page.goto('/three-by-three.html?debug=1');
    await expect(page.locator('#fpsCounter')).toBeVisible();

    if (isMobile) {
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    }

    // Apply scramble and solve with LBL, then switch to Kociemba and verify auto re-solve
    await page.locator('#scrambleInput').fill("R U R' U'");
    await page.locator('button:has([data-i18n="common.applyFormula"])').click();
    await page.locator('button:has([data-i18n="common.solve"])').click();
    await expect(page.locator('.statusBar p')).toHaveText(/LBL/);

    if (isMobile) {
      await page.locator('#togglePanelBtn').click();
    }

    const kociembaBtn = page.locator('#controlPanel button[data-i18n="solver.fastest3x3"]').first();
    await kociembaBtn.click();
    await expect(page.locator('.statusBar p')).toHaveText(/Kociemba/);
  });

  test('should support 180° single-step moves, playback speed toggle, Undo/Redo, 2x2 formula input, URL share, and face labels', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');

    // 1. Face orientation labels toggle in viewport toolbar
    const faceLabelsBtn = page.locator('#faceLabelsBtn');
    await expect(faceLabelsBtn).toBeVisible();
    await expect(faceLabelsBtn).toHaveAttribute('aria-pressed', 'false');
    await faceLabelsBtn.click();
    await expect(faceLabelsBtn).toHaveAttribute('aria-pressed', 'true');

    // 2. 2x2 scramble formula input + 180° R2 stays single step
    const formulaInput2x2 = page.locator('#scrambleInput');
    await expect(formulaInput2x2).toBeVisible();
    await formulaInput2x2.fill('R2');
    await page.locator('button:has([data-i18n="common.applyFormula"])').click();

    // Undo should revert R2 back to solved, Redo should restore R2
    const undoBtn = page.locator('#undoEditBtn');
    const redoBtn = page.locator('#redoEditBtn');
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();
    await expect(redoBtn).toBeEnabled();
    await redoBtn.click();

    // Solve R2 -> must stay 1 single step ("R2"), not two "R" steps
    await page.locator('button:has([data-i18n="common.solve"])').click();
    await expect(page.locator('.statusBar p')).toHaveText(/共 1 步|1 steps/);

    if (isMobile) {
      await page.locator('#togglePanelBtn').click();
    }
    const steps = page.locator('ol.list-none li');
    await expect(steps).toHaveCount(1);
    await expect(steps.first()).toContainText('R2');

    // 3. Playback speed toggle cycles 1× -> 2× -> 0.5× -> 1× across synced controls
    const speedBtn = page.locator('#controlPanel [data-speed-btn]').first();
    await expect(speedBtn).toHaveText('1×');
    await speedBtn.click();
    await expect(speedBtn).toHaveText('2×');
    await speedBtn.click();
    await expect(speedBtn).toHaveText('0.5×');
    await speedBtn.click();
    await expect(speedBtn).toHaveText('1×');

    // 4. URL ?scramble= preload works on 3x3
    await page.goto('/three-by-three.html?scramble=R2+U2');
    await expect(page.locator('#scrambleInput')).toHaveValue('R2 U2');
    await expect(page.locator('.statusBar p')).toHaveText(/已套用打亂|Scramble applied/);
  });

  test('3x3 LBL Stage HUD should detect live stage in edit mode and track playback stages', async ({ page }) => {
    await page.goto('/three-by-three.html');
    const stageHud = page.locator('#lblStageHud');

    // Starts solved -> shows 7/7 solved badge
    await expect(stageHud).toBeVisible();
    await expect(stageHud).toContainText(/7\/7/);

    // Apply a move sequence that leaves only Stage 3 (Middle Edges) unsolved
    const formulaInput = page.locator('#scrambleInput');
    await formulaInput.fill("D' R' D R D F D' F'");
    await page.locator('button:has([data-i18n="common.applyFormula"])').click();

    await expect(stageHud).toContainText(/LBL\s+3\/7/);
    await expect(stageHud).toContainText(/中層稜塊|Middle Edges/);

    // Solve with LBL -> HUD shows stage step counter and PhaseProgressBar shows all 7 stages (including pre-solved Cross & Corners)
    await page.locator('button:has([data-i18n="common.solve"])').click();
    await expect(page.locator('.statusBar p')).toHaveText(/LBL/);
    await expect(stageHud).toContainText(/本階段|Stage\s+\d+\/\d+/);

    const isMobile = test.info().project.name.includes('mobile');
    if (isMobile) {
      await page.locator('#togglePanelBtn').click();
    }
    await expect(page.locator('#controlPanel button:has-text("✓ 白十字"), #controlPanel button:has-text("✓ Cross")')).toBeVisible();
    await expect(page.locator('#controlPanel button:has-text("✓ 白角"), #controlPanel button:has-text("✓ Corners")')).toBeVisible();
  });

  test('regression: playback boundary disable states, Turn->Solve orbit unlock, stale scramble clear, and method switch share/solved guards', async ({ page }) => {
    const isMobile = test.info().project.name.includes('mobile');
    await page.goto('/two-by-two.html');

    // 1. Solved cube in Solve Mode: toggling solver method must NOT trigger solvedAlready status
    const ensurePanelExpanded = async () => {
      if (!isMobile) return;
      const toggleBtn = page.locator('#togglePanelBtn');
      const text = await toggleBtn.innerText();
      if (text.includes('展開') || text.includes('Expand')) {
        await toggleBtn.click();
      }
    };

    const solveTab = page.locator('button[data-i18n="common.solveMode"]');
    await solveTab.click();
    await expect(page.locator('.statusBar p')).toHaveText(/解題模式|Solve mode/);
    await ensurePanelExpanded();
    await page.locator('#controlPanel button[data-i18n="solver.fastest2x2"]:visible').first().click();
    await expect(page.locator('.statusBar p')).not.toHaveText(/目前已是復原狀態|already solved/);

    // Switch back to Edit Mode and LBL
    const editTab = page.locator('button[data-i18n="common.editMode"]');
    await editTab.click();
    await page.locator('#controlPanel button[data-i18n="solver.lbl"]:visible').first().click();

    // 2. Apply single 1-move scramble R2 and solve -> verify boundary button disabled states
    await page.locator('#scrambleInput').fill('R2');
    await page.locator('button:has([data-i18n="common.applyFormula"])').click();

    // Switch to Turn mode BEFORE entering Solve Mode
    await page.locator('button[data-i18n="common.toolTurn"]').click();
    await page.locator('button:has([data-i18n="common.solve"])').click();
    await expect(page.locator('.statusBar p')).toHaveText(/共 1 步|1 steps/);

    if (isMobile) {
      const resetBtn = page.locator('#controlPanel .playback-controls button').nth(0);
      const prevBtn = page.locator('#controlPanel .playback-controls button').nth(1);
      const autoBtn = page.locator('#controlPanel .playback-controls button').nth(2);
      const nextBtn = page.locator('#controlPanel .playback-controls button').nth(3);

      await expect(resetBtn).toBeDisabled();
      await expect(prevBtn).toBeDisabled();
      await expect(nextBtn).toBeEnabled();
      await expect(autoBtn).toBeEnabled();

      await nextBtn.click();
      await expect(page.locator('.statusBar p')).toHaveText(/完成|Completed/);
      await expect(resetBtn).toBeEnabled();
      await expect(prevBtn).toBeEnabled();
      await expect(nextBtn).toBeDisabled();
      await expect(autoBtn).toBeDisabled();
    } else {
      const card = page.locator('.card-hud');
      const resetBtn = card.locator('button[title="回到起點"], button[title="Reset Play"]').first();
      const prevBtn = card.locator('button[title="上一步"], button[title="Prev Step"]').first();
      const autoBtn = card.locator('button[title="自動播放"], button[title="Auto Play"]').first();
      const nextBtn = card.locator('button[title="下一步"], button[title="Next Step"]').first();

      await expect(resetBtn).toBeDisabled();
      await expect(prevBtn).toBeDisabled();
      await expect(nextBtn).toBeEnabled();
      await expect(autoBtn).toBeEnabled();

      await nextBtn.click();
      await expect(page.locator('.statusBar p')).toHaveText(/完成|Completed/);
      await expect(resetBtn).toBeEnabled();
      await expect(prevBtn).toBeEnabled();
      await expect(nextBtn).toBeDisabled();
      await expect(autoBtn).toBeDisabled();
    }

    // 3. Dragging directly on the cube canvas in Solve Mode after Turn mode must orbit camera (wait until celebration settles)
    const canvas = page.locator('#viewer canvas');
    const box = await canvas.boundingBox();
    expect(box).toBeTruthy();
    // Clip to the central cube area to avoid desktop floating HUD overlays affecting stability comparison
    const cubeClip = {
      x: Math.round(box.x + box.width * 0.3),
      y: Math.round(box.y + box.height * 0.22),
      width: Math.round(box.width * 0.4),
      height: Math.round(box.height * 0.5)
    };
    // Wait for the 1.85s celebration animation + CSS transition to finish, then verify canvas is stable before dragging
    let beforeDrag;
    await expect(async () => {
      const s1 = await page.screenshot({ clip: cubeClip, animations: 'disabled' });
      await page.waitForTimeout(200);
      const s2 = await page.screenshot({ clip: cubeClip, animations: 'disabled' });
      expect(Buffer.compare(s1, s2)).toBe(0);
      beforeDrag = s2;
    }).toPass({ timeout: 10000 });
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5 + 80, box.y + box.height * 0.5 + 30, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const afterDrag = await page.screenshot({ clip: cubeClip, animations: 'disabled' });
    expect(Buffer.compare(beforeDrag, afterDrag)).not.toBe(0);

    // 4. Method toggle on formula scramble must preserve ?scramble= in share URL
    await ensurePanelExpanded();
    await page.locator('#controlPanel button[data-i18n="solver.fastest2x2"]:visible').first().click();
    await expect(page.locator('.statusBar p')).toHaveText(/雙向最速解|Optimal solution/);
    await ensurePanelExpanded();
    await editTab.click();
    await page.locator('#shareStateBtn').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('scramble')).toBe('R2');

    // 5. Painting a sticker via 2D net clears stale #scrambleInput text
    await page.locator('button:has([data-i18n="common.cubeNetToggle"])').click();
    await page.locator('#controlPanel .grid.grid-cols-4.w-fit button').first().click();
    await expect(page.locator('#scrambleInput')).toHaveValue('');
  });

  test('Help button in header should open LBL formula guide modal with 2x2, 3x3, and notation tabs', async ({ page }) => {
    const helpBtn = page.locator('#helpGuideBtn');
    await expect(helpBtn).toBeVisible();
    await helpBtn.click();

    const modal = page.locator('#lblHelpModal');
    await expect(modal).toBeVisible();

    // On /two-by-two.html, defaults to the 2x2 tab
    const tab2x2 = modal.locator('button[data-help-tab="2x2"]');
    const tab3x3 = modal.locator('button[data-help-tab="3x3"]');
    const tabNotation = modal.locator('button[data-help-tab="notation"]');
    await expect(tab2x2).toHaveAttribute('aria-selected', 'true');
    await expect(modal).toContainText('Sune');

    // Switch to 3x3 LBL guide and verify key formulas appear (token chips join without spaces in textContent)
    await tab3x3.click();
    await expect(tab3x3).toHaveAttribute('aria-selected', 'true');
    await expect(modal).toContainText("BRDR'D'B'");
    await expect(modal).toContainText("R'D'RD");

    // Switch to Notation & Keys tab
    await tabNotation.click();
    await expect(tabNotation).toHaveAttribute('aria-selected', 'true');
    await expect(modal).toContainText('Space / →');

    // Escape closes modal cleanly
    await page.keyboard.press('Escape');
    await expect(modal).toBeHidden();
  });
});
