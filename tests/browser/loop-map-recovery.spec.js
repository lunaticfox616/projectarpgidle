const { test, expect } = require('@playwright/test');
const { pickClass, passLoopCinematic } = require('./helpers');

test('discovered map persists and an earned early loop remains actionable after loading', async ({ page }, info) => {
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/'); await page.locator('#btn-startup-guest').click();
    await pickClass(page, 'warrior');
    await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        game.maxZoneId = 1; checkUnlocks(); updateStaticUI();
    });
    await page.waitForFunction(() => {
        if (window.GameModules.uiRuntime.status().running || window.GameModules.uiRuntime.status().queued) return false;
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false); return true;
    });
    const map = page.locator('#btn-tab-map');
    await expect(map).toBeVisible(); await map.click();
    await expect(page.locator('#tab-map')).toBeVisible();
    await page.evaluate(() => {
        game = mergeDefaults(JSON.parse(JSON.stringify(game))); checkUnlocks(); updateStaticUI();
    });
    await page.waitForFunction(() => !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await expect(map).toBeVisible(); await expect(page.locator('#tab-map')).toBeVisible();
    await page.evaluate(() => {
        game.abyssClearedDepths = [getSeasonAbyssDepthCap(game.season)];
        game.pendingLoopReady = false; game.pendingLoopDecision = false;
        game = mergeDefaults(JSON.parse(JSON.stringify(game)));
        switchTab('tab-battle'); updateStaticUI();
    });
    // 불러온 저장은 액트 1의 이야기 카드를 다시 띄울 수 있다: 카드는 닫고 그 뒤의 루프 진행 단추를 본다.
    await page.waitForFunction(() => {
        if (window.GameModules.uiRuntime.status().running || window.GameModules.uiRuntime.status().queued) return false;
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false); return true;
    });
    const organize = page.locator('#btn-close-all-windows');
    if (await organize.isVisible()) await organize.click();
    const advance = page.locator('#btn-combat-loop-advance');
    await expect(advance).toBeVisible(); await expect(advance).toBeInViewport();
    await page.screenshot({ path: info.outputPath('loop-recovered.png'), scale: 'css' });
    await advance.click(); await page.locator('#game-dialog-cancel').click();
    expect(await page.evaluate(() => game.season)).toBe(1);
    await expect(advance).toBeVisible();
    await advance.click(); await page.locator('#game-dialog-confirm').click();
    await expect.poll(() => page.evaluate(() => game.season)).toBe(2);
    await passLoopCinematic(page);
    await pickClass(page, 'warrior');
    await page.waitForFunction(() => !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await expect(map).toBeVisible(); await expect(advance).toBeHidden();
    expect(await page.evaluate(() => [game.seasonPoints, game.abyssClearedDepths])).toEqual([1, []]);
    // Restoring the journal must not replay ten acts ahead of the new loop's guides.
    expect(await page.evaluate(() => [game.journalEntries.includes('act_10'),
        [activeTutorial, ...tutorialQueue].some(row => row?.key.startsWith('story_act_'))])).toEqual([true, false]);
    expect(errors).toEqual([]);
});
