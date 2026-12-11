const { test, expect } = require('@playwright/test');
const { pickClass } = require('./helpers');

// Review 2026-10-01: a new character kept the default class's reachable nodes, so the first skill-tree open fitted
// half the tree at the minimum zoom with the start node off screen; phone taps also had to land within ~5 px of a node.
async function openTreeAsPlayer(page, touch) {
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/');
    const press = locator => touch ? locator.tap() : locator.click();
    await press(page.locator('#btn-startup-guest'));
    await pickClass(page, 'warrior', { tap: touch });
    await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        // The skill tree is bought in 해금 from loop 2 (2026-11-09). A player there got the stump box at act 10 and read its
        // notices then: left unseen, the box is granted at the next screen refresh and its notice covers the tree a moment later.
        game.seenTutorials.push('unlock_stump_box', 'tutorial_stump_starter');
        game.season = 2; game.loopCount = 1; contentProgression.sync(); contentProgression.purchase('passiveTree');
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        game.passivePoints = 1; updateStaticUI();
    });
    if (touch) await press(page.locator('#btn-mobile-nav-more'));
    await press(page.locator('#btn-tab-char'));
    await page.waitForFunction(() => window.GameModules.passiveScene.state.passiveCameraInitialized);
    await page.waitForTimeout(200);
}

function nodeOnScreen(page, id) {
    return page.evaluate(nodeId => {
        const canvas = document.getElementById('tree-canvas'), rect = canvas.getBoundingClientRect();
        const { passiveCanvasMetrics, camX, camY, camZoom } = window.GameModules.passiveScene.state;
        const viewW = passiveCanvasMetrics.width || rect.width, viewH = passiveCanvasMetrics.height || rect.height;
        const node = PASSIVE_TREE.nodes[nodeId];
        const x = rect.left + (viewW / 2 + camX + node.x * camZoom) * rect.width / viewW;
        const y = rect.top + (viewH / 2 + camY + node.y * camZoom) * rect.height / viewH;
        return { x, y, zoom: camZoom, rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } };
    }, id);
}

test('the first skill-tree open centres the chosen class start at a readable zoom', async ({ page }, info) => {
    const touch = !!info.project.use.isMobile;
    await openTreeAsPlayer(page, touch);
    expect(await page.evaluate(() => [...reachableNodes].filter(id => /^pt_start_/.test(id) && id !== getPassiveTreeRootNodeId()))).toEqual([]);
    // The class start's id comes from the tree (the authored tree renamed pt_start_warrior).
    const start = await nodeOnScreen(page, await page.evaluate(() => getPassiveTreeRootNodeId()));
    expect(start.zoom).toBeGreaterThan(0.25);
    const middleX = (start.rect.left + start.rect.right) / 2;
    expect(Math.abs(start.x - middleX)).toBeLessThan(40);
    expect(start.y).toBeGreaterThan(start.rect.top + 40);
    expect(start.y).toBeLessThan(start.rect.bottom - 40);
});

test('a finger near a small passive node selects it on phones', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Touch hit radius');
    await openTreeAsPlayer(page, true);
    const next = await page.evaluate(() => [...reachableNodes].find(id => getPassiveActivationPath(id).length === 1));
    const spot = await nodeOnScreen(page, next);
    await page.touchscreen.tap(spot.x + 12, spot.y + 9);
    await expect(page.locator('#passive-mobile-detail')).toBeVisible();
    await expect(page.locator('#passive-mobile-detail')).toContainText(await page.evaluate(id => window.GameModules.passiveScene.nodes.getPassiveNodeDisplayName(PASSIVE_TREE.nodes[id]), next));
});

test('the first-passive guide steps aside for the phone node sheet and points at its confirm button', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Phone node sheet');
    await openTreeAsPlayer(page, true);
    await page.evaluate(() => { tutorialActionUi.start({ key: 'tutorial_first_passive', tabId: 'tab-char' }); });
    await expect(page.locator('#tutorial-action-card')).toBeVisible();
    const next = await page.evaluate(() => [...reachableNodes].find(id => getPassiveActivationPath(id).length === 1));
    const spot = await nodeOnScreen(page, next);
    await page.touchscreen.tap(spot.x, spot.y);
    const confirm = page.locator('#passive-mobile-detail [data-passive-confirm]');
    await expect(confirm).toHaveClass(/tutorial-action-target/);
    // #1155 docks the guide beside the target. The contract is that the confirm button remains tappable,
    // whether the guide is docked or hidden; verify hit testing and the actual allocation below.
    const box = await confirm.boundingBox();
    expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x, y)?.closest('[data-passive-confirm]'), [box.x + box.width / 2, box.y + box.height / 2])).toBe(true);
    await confirm.tap();
    await expect.poll(() => page.evaluate(() => game.passives.length)).toBe(1);
});
