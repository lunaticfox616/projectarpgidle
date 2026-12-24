const { test, expect } = require('@playwright/test');
const { pickClass } = require('./helpers');

// 균열 등불(rift) 스킨의 "전장 전체 화면" 배치 계약.
// 전장 캔버스가 화면을 채우고, 기록·HUD(미니맵·메뉴 포함)·관리 창은 그 위에 겹친다(전장 크기는 바뀌지 않음).
async function openGame(page, info) {
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/');
    const tap = info.project.use.isMobile ? 'tap' : 'click';
    await page.locator('#btn-startup-guest')[tap]();
    await pickClass(page, 'warrior', { tap: tap === 'tap' });
    await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        game.contentProgression.inherited = ['craft']; contentProgression.sync();
        game.unlocks.items = true; updateStaticUI();
    });
    await page.waitForFunction(() => !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    return errors;
}

const rectOf = (page, selector) => page.locator(selector).evaluate(el => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
});

test('desktop battlefield fills the screen and management windows overlay it', async ({ page }, info) => {
    test.skip(info.project.use.isMobile, 'Desktop stage');
    const errors = await openGame(page, info);
    // 새 모험은 전투 기록을 접은 채 시작한다: 아래 배치는 펼친 기록 창의 계약이다
    await page.evaluate(() => messageFrames.showTab('log'));
    expect(await page.evaluate(() => document.body.dataset.uiSkin)).toBe('rift');
    const viewport = page.viewportSize();
    const field = await rectOf(page, '#battlefield-wrap');
    expect(field.left).toBeLessThanOrEqual(1);
    expect(field.top).toBeLessThanOrEqual(1);
    expect(field.width).toBeGreaterThanOrEqual(viewport.width - 1);
    expect(field.height).toBeGreaterThanOrEqual(viewport.height - 1);
    const canvasPixels = await page.locator('#battlefield-canvas').evaluate(canvas => canvas.width / Number(canvas.dataset.renderScale || 1));
    expect(Math.abs(canvasPixels - field.width)).toBeLessThan(2);

    // 메뉴는 하단 HUD 안(미니맵 양옆 두 날개)에 있고, 지역 줄·HUD·전투 기록은 화면 안에서 서로 겹치지 않고 전장 위에 떠 있다.
    // 전투 기록은 옮기고 크기를 바꾸는 창이다(js/message-frames-ui.js, 2026-10-03). 처음 자리는 예전 기록 판 자리다.
    const zone = await rectOf(page, '.combat-zone-row');
    const hud = await rectOf(page, '.player-hud');
    const feed = await rectOf(page, '#message-frame-main');
    const map = await rectOf(page, '#act-exploration-panel');
    for (const wing of ['.ui-rail-wing-left', '.ui-rail-wing-right']) {
        const menu = await rectOf(page, wing);
        expect(menu.width).toBeGreaterThan(0);
        expect(menu.left).toBeGreaterThanOrEqual(hud.left);
        expect(menu.right).toBeLessThanOrEqual(hud.right);
        expect(menu.bottom).toBeLessThanOrEqual(hud.bottom);
    }
    expect(await page.locator('#tab-header-main .tab-btn:visible').count()).toBeGreaterThan(1);
    expect(Math.abs((map.left + map.right) / 2 - (hud.left + hud.right) / 2)).toBeLessThan(2);
    expect(zone.left).toBeGreaterThanOrEqual(0);
    expect(zone.bottom).toBeLessThanOrEqual(hud.top);
    // 루프 진행, 자동, 귀환, 목표는 지역 줄 안에 같은 크기로 한 줄로 서고(2026-11-03 사용자, 전: 귀환과 목표가 기록 창 위 오른쪽 끝), 기록 창 위에 있다.
    const back = await rectOf(page, '#btn-combat-return');
    const goal = await rectOf(page, '#btn-combat-goal-toggle');
    for (const box of [back, goal]) {
        expect(box.top).toBeGreaterThanOrEqual(zone.top);
        expect(box.bottom).toBeLessThanOrEqual(zone.bottom);
    }
    expect(goal.left).toBeGreaterThanOrEqual(back.right);
    expect(Math.abs(goal.height - back.height)).toBeLessThanOrEqual(1);
    expect(zone.bottom).toBeLessThanOrEqual(feed.top);
    expect(feed.bottom).toBeLessThanOrEqual(hud.top + 1);
    // 기록 글은 예전 기록 판처럼 보통 굵기, 줄 높이 1.5다(창으로 옮기며 굵고 빽빽해져 흰 글이 덩어리로 보였다, 2026-10-03).
    const logText = await page.locator('#log .log-msg').first().evaluate(el => {
        const style = getComputedStyle(el);
        return { weight: style.fontWeight, lineHeight: parseFloat(style.lineHeight) / parseFloat(style.fontSize) };
    });
    expect(logText.weight).toBe('400');
    expect(logText.lineHeight).toBeCloseTo(1.5, 1);
    expect(hud.left).toBeGreaterThanOrEqual(0);
    expect(hud.right).toBeLessThanOrEqual(viewport.width);
    expect(hud.bottom).toBeLessThanOrEqual(viewport.height);

    // 전투 기록을 접어도, 장비 창(도킹)을 열어도 전장 크기는 그대로다.
    const fold = page.locator('#message-frame-main [data-message-action="collapse"]');
    await fold.click();
    await expect(page.locator('#log')).toBeHidden();
    expect((await rectOf(page, '#battlefield-wrap')).width).toBeCloseTo(field.width, 0);
    // 접은 기록은 같은 자리, 같은 폭의 탭 줄만 남는다(빈 판이 그대로 남고 단추가 세로로 갈라졌다, 2026-10-02).
    const folded = await rectOf(page, '#message-frame-main');
    expect(folded.height).toBeLessThan(90);
    expect(folded.width).toBeCloseTo(feed.width, 0);
    expect(folded.bottom).toBeCloseTo(feed.bottom, 0);
    await expect(page.locator('#message-frame-main [data-message-tab]').first()).toBeVisible();
    await expect(fold).toHaveAttribute('data-tip', '펼치기');
    await fold.click();
    await expect(page.locator('#log')).toBeVisible();
    expect((await rectOf(page, '#message-frame-main')).height).toBeCloseTo(feed.height, 0);
    // 보던 탭을 따로 띄우면(⇱) 기록과 채팅이 두 창으로 함께 보이고, 합치면(⇲) 한 창으로 돌아온다.
    await page.locator('#message-frame-main [data-message-action="split"]').click();
    await expect(page.locator('#message-frame-side')).toBeVisible();
    await expect(page.locator('#log')).toBeVisible();
    await expect(page.locator('#tab-social')).toBeVisible();
    await page.locator('#message-frame-side [data-message-action="merge"]').click();
    await expect(page.locator('#message-frame-side')).toBeHidden();
    await expect(page.locator('#log')).toBeVisible();
    // 기록 창은 하단 HUD 위로도 내려간다(2026-10-03 사용자 요청). 탭 줄을 화면 맨 아래로 끌면 메뉴 줄까지 덮고,
    // 위 테두리를 끌어 아래 끝은 그대로 둔 채 키울 수 있다.
    const menuRow = await rectOf(page, '.ui-rail-wing-left');
    // 탭 줄의 빈 곳(마지막 탭과 단추 사이)을 잡는다.
    const bar = await rectOf(page, '#message-frame-main .message-frame-bar');
    const grabX = ((await rectOf(page, '#message-frame-main .message-frame-tabs > :last-child')).right
        + (await rectOf(page, '#message-frame-main .message-frame-actions')).left) / 2;
    await page.mouse.move(grabX, bar.top + bar.height / 2);
    await page.mouse.down();
    await page.mouse.move(grabX, viewport.height - 1, { steps: 6 });
    await page.mouse.up();
    const lowered = await rectOf(page, '#message-frame-main');
    expect(lowered.bottom).toBeGreaterThan(menuRow.top);
    expect(lowered.bottom).toBeLessThanOrEqual(viewport.height);
    expect(lowered.height).toBeCloseTo(feed.height, 0);
    const topEdge = await rectOf(page, '#message-frame-main .message-frame-edge[data-edges="n"]');
    await page.mouse.move(topEdge.left + topEdge.width / 2, topEdge.top + topEdge.height / 2);
    await page.mouse.down();
    await page.mouse.move(topEdge.left + topEdge.width / 2, topEdge.top + topEdge.height / 2 - 120, { steps: 6 });
    await page.mouse.up();
    const taller = await rectOf(page, '#message-frame-main');
    expect(taller.height).toBeCloseTo(lowered.height + 120, 0);
    expect(taller.bottom).toBeCloseTo(lowered.bottom, 0);
    await fold.click();
    await expect(page.locator('#log')).toBeHidden();
    await page.evaluate(() => switchTab('tab-items'));
    await expect(page.locator('#tab-items')).toBeVisible();
    const window = await rectOf(page, '#tab-items');
    expect(window.left).toBeGreaterThanOrEqual(0);
    // 창은 HUD 판 윗변까지 내려와 솟은 미니맵을 덮는다(2026-10-03 사용자 요청). 메뉴 단추 줄은 가려지지 않는다.
    const menu = await rectOf(page, '.ui-rail-wing-left');
    expect(window.bottom).toBeGreaterThan(hud.top);
    expect(window.bottom).toBeLessThanOrEqual(menu.top);
    await expect(page.locator('#btn-tab-character')).toBeVisible();
    // 떠 있는 창은 하단 HUD를 덮고 화면 아래 끝까지 옮길 수 있다(2026-10-04 사용자 요청). 최대화와 붙이기는 위처럼 HUD 판 윗변까지다.
    // 붙은 창의 제목줄을 끌면 그 자리에서 떠 있는 창이 된다.
    // 2026-10-13: 장비 창의 머리에는 제목 대신 탭(장비, 스킬룬)이 놓인다. 탭 오른쪽의 빈 머리를 잡고 끈다.
    const tabs = await rectOf(page, '#tab-items .ui-window-tabs .window-tab:last-child');
    const title = { left: tabs.right + 20, top: tabs.top, height: tabs.height };
    await page.mouse.move(title.left + 20, title.top + title.height / 2);
    await page.mouse.down();
    await page.mouse.move(title.left + 20, viewport.height - 1, { steps: 6 });
    await page.mouse.up();
    const floating = await rectOf(page, '#tab-items');
    expect(floating.bottom).toBeGreaterThan(menu.bottom);
    expect(floating.bottom).toBeLessThanOrEqual(viewport.height);
    // 최대화하면 HUD까지 다 덮는다(2026-10-04 사용자: "최대화 하면 당연히 다 덮어야지").
    await page.locator('#tab-items [data-window-action="maximize"]').click();
    const maximized = await rectOf(page, '#tab-items');
    expect(maximized.bottom).toBeGreaterThan(menu.bottom);
    expect(maximized.bottom).toBeLessThanOrEqual(viewport.height);
    expect(maximized.top).toBeLessThan(floating.top);
    const docked = await rectOf(page, '#battlefield-wrap');
    expect(docked.width).toBeCloseTo(field.width, 0);
    expect(docked.height).toBeCloseTo(field.height, 0);
    expect(errors).toEqual([]);
});

test('mobile portrait keeps the battlefield visible while the log and minimap share the lower panel', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Mobile stage');
    const errors = await openGame(page, info);
    const zone = await rectOf(page, '#tab-battle .combat-zone-row');
    const field = await rectOf(page, '#battlefield-wrap');
    const hud = await rectOf(page, '#tab-battle .player-hud');
    const feed = await rectOf(page, '#tab-battle .combat-feed');
    const nav = await rectOf(page, '#tab-header-bottom');
    const actions = await rectOf(page, '#tab-battle .combat-zone-actions');
    expect(zone.top).toBeGreaterThanOrEqual(0);
    expect(field.top).toBeGreaterThanOrEqual(zone.bottom - 1);
    expect(field.height).toBeGreaterThan(0);
    expect(hud.top).toBeGreaterThanOrEqual(field.bottom - 1);
    expect(feed.top).toBeGreaterThanOrEqual(hud.bottom - 1);
    expect(actions.top).toBeGreaterThanOrEqual(feed.bottom - 1);
    expect(actions.bottom).toBeLessThanOrEqual(nav.top + 1);
    await expect(page.locator('#log')).toBeHidden();
    const map = page.locator('#mobile-combat-map-dock');
    await expect(map).toBeVisible();
    const toggle = page.locator('#btn-combat-feed-tab');
    await toggle.tap();
    await expect(page.locator('#log')).toBeVisible();
    await expect(map).toBeHidden();
    expect((await rectOf(page, '#battlefield-wrap')).height).toBeCloseTo(field.height, 0);
    expect((await rectOf(page, '#log')).bottom).toBeLessThanOrEqual(nav.top + 1);
    await toggle.tap();
    await expect(page.locator('#log')).toBeHidden();
    await expect(map).toBeVisible();
    expect(errors).toEqual([]);
});

