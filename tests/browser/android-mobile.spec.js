const { test, expect } = require('@playwright/test');
const { pickClass } = require('./helpers');

async function openMobile(page, native = false) {
    await page.setViewportSize({ width: 412, height: 915 });
    if (native) await page.addInitScript(() => {
        // Only the OS/plugin boundary is faked. Gameplay, DOM and storage remain real.
        window.androidEvents = {};
        window.androidCalls = [];
        window.Capacitor = {
            isNativePlatform: () => true,
            registerPlugin: name => ({
                addListener: async (event, listener) => { window.androidEvents[event] = listener; },
                getLaunchUrl: async () => undefined,
                minimizeApp: async () => window.androidCalls.push('minimize'),
                close: async () => window.androidCalls.push('close'),
                open: async options => window.androidCalls.push({ name, ...options })
            })
        };
    });
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/');
    await page.locator('#btn-startup-guest').tap();
    await pickClass(page, 'warrior', { tap: true });
    await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
        hideInfoTooltip();
    });
}

test('Android auth uses external PKCE and ignores unrelated deep links', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Android plugin boundary');
    await openMobile(page, true);
    const original = page.url();
    await page.evaluate(async () => {
        window.supabaseClient = { auth: { signInWithOAuth: async request => {
            window.androidAuthRequest = request;
            return { data: { url: 'https://accounts.google.com/o/oauth2/v2/auth' }, error: null };
        } } };
        await loginWithOAuthProvider('google');
    });
    expect(await page.evaluate(() => window.androidAuthRequest.options)).toMatchObject({
        redirectTo: 'rignin://auth/callback', skipBrowserRedirect: true
    });
    expect(page.url()).toBe(original);
    expect(await page.evaluate(() => window.androidCalls)).toContainEqual({
        name: 'Browser', url: 'https://accounts.google.com/o/oauth2/v2/auth'
    });
    const userBefore = await page.evaluate(() => cloudState.user);
    await page.evaluate(() => window.androidEvents.appUrlOpen({ url: 'rignin://other/callback?code=untrusted' }));
    expect(await page.evaluate(() => cloudState.user)).toEqual(userBefore);
    await page.evaluate(() => window.androidEvents.browserFinished());
    expect(await page.evaluate(() => cloudState.busy)).toBe(false);
});

test('Android adopts a confirmed social session once and keeps the guest slot untouched', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Android plugin boundary');
    await openMobile(page, true);
    const user = { id: 'android-login-test', email: 'login@example.invalid', identities: [{ provider: 'google' }] };
    const exchanges = [];
    await page.route('**/auth/v1/**', route => {
        const request = route.request(), url = new URL(request.url());
        if (url.pathname.endsWith('/token') && request.method() === 'POST') {
            const body = request.postDataJSON();
            exchanges.push([url.searchParams.get('grant_type'), body.auth_code, !!body.code_verifier]);
            return route.fulfill({ json: { access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600, user } });
        }
        return route.fulfill({ json: user });
    });
    const url = await page.evaluate(async () => {
        await loginWithOAuthProvider('google');
        return window.androidCalls.at(-1).url;
    });
    expect(new URL(url).searchParams.get('code_challenge')).toBeTruthy();
    const state = await page.evaluate(async () => {
        const slot = localStorage.getItem(LOCAL_SAVE_KEY);
        const event = { url: 'rignin://auth/callback?code=example-login-code' };
        document.dispatchEvent(new Event('visibilitychange'));
        const pending = window.androidEvents.appUrlOpen(event);
        window.androidEvents.browserFinished();
        await pending;
        await window.androidEvents.appUrlOpen(event);
        return [cloudState.user?.id, cloudState.busy, slot === localStorage.getItem(LOCAL_SAVE_KEY),
            window.androidCalls.filter(action => action === 'close').length];
    });
    expect(state).toEqual([user.id, false, true, 1]);
    expect(exchanges).toEqual([['pkce', 'example-login-code', true]]);
});

test('all unlocked mobile navigation entries open without page overflow or runtime errors', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Full mobile menu reachability');
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await openMobile(page);
    await page.evaluate(() => {
        game.level = 100; game.season = 100;
        game.contentProgression.inherited = CONTENT_UNLOCK_CATALOG.map(row => row.id); contentProgression.sync();
        Object.keys(game.unlocks).forEach(key => { game.unlocks[key] = true; });
        // 거래 단추(2026-11-06)는 화면 전체 갱신이 켠다(js/ui.js): 메뉴 갱신만으로는 안 보인다.
        updateStaticUI(); updateTabUnlockButtons(); applyTabHeaderOrder(); updateTabNotificationDots();
    });
    await page.waitForFunction(() => !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await expect(page.locator('#tab-header-bottom > .tab-btn:visible')).toHaveCount(7);
    await expect(page.locator('#btn-mobile-nav-more')).toBeVisible();
    const ids = await page.locator('.tab-header > .tab-btn').evaluateAll(elements => elements
        .filter(el => el.id.startsWith('btn-tab-') && el.style.display !== 'none' && !el.hidden && el.dataset.mergedTabMember !== '1')
        .map(el => el.id));
    // 묶인 창의 화면(스킬룬, 해금, 전직, 재능, 도감, 전적, NPC)은 제 단추가 없다: 2026-10-16부터 재능과 NPC도 묶여 단추가 열 개다.
    expect(ids.length).toBeGreaterThanOrEqual(10);
    const overflows = [];
    for (const id of ids) {
        if (!await page.locator('#' + id).isVisible()) await page.locator('#btn-mobile-nav-more').tap();
        await page.locator('#' + id).tap();
        await page.waitForFunction(() => {
            if (window.GameModules.uiRuntime.status().running || window.GameModules.uiRuntime.status().queued) return false;
            tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false);
            return true;
        });
        const target = page.locator('#' + id.replace(/^btn-/, ''));
        await expect(target).toBeVisible();
        const geometry = await target.evaluate(el => ({ overflow: el.scrollWidth - el.clientWidth,
            nodes: [...el.querySelectorAll('*')].filter(child => child.getClientRects().length
                && child.getBoundingClientRect().right > el.getBoundingClientRect().right + 1)
                .slice(0, 5).map(child => ({ id: child.id, className: child.className, width: child.getBoundingClientRect().width })) }));
        if (geometry.overflow > 1) overflows.push({ id, ...geometry });
    }
    expect(overflows).toEqual([]);
    expect(errors).toEqual([]);
    await info.attach('visited-mobile-tabs', { body: JSON.stringify(ids), contentType: 'application/json' });
});

test('the phone dock exposes only unlocked tabs and opens the map as soon as it unlocks', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Phone bottom dock');
    await openMobile(page);
    const dock = page.locator('#tab-header-bottom');
    const visible = () => dock.locator(':scope > :is(.tab-btn, .mobile-nav-more):visible')
        .evaluateAll(elements => elements.map(el => el.id).sort());
    const map = page.locator('#btn-tab-map');
    await expect.poll(visible).toEqual(['btn-tab-battle', 'btn-tab-settings']);
    await expect(page.locator('#btn-combat-gear')).toBeVisible();
    await expect(map).toBeHidden();
    await page.evaluate(() => { game.maxZoneId = 1; checkUnlocks(); updateStaticUI(); });
    await expect(map).toBeVisible();
    await page.waitForFunction(() => !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    await page.evaluate(() => { tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false); });
    await expect.poll(visible).toEqual(['btn-mobile-nav-more', 'btn-tab-battle', 'btn-tab-map', 'btn-tab-settings']);
    await map.tap();
    await expect(page.locator('#tab-map')).toBeVisible();
});

// Review 2026-10-01: the tapped class card tooltip stayed over the HUD after the battle started.
// QA 2026-10-01: one tap on a phone started the game while the start gem and weapon lived only in the hover tooltip, so the
// class was chosen blind. Phones select on the first tap and start from "이 직업으로 시작"; PC keeps one click and the tooltip.
test('a class card shows its start gem before the pick and leaves no class tooltip over the battle HUD', async ({ page }, info) => {
    const mobile = !!info.project.use.isMobile;
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/');
    await page.locator('#btn-startup-guest')[mobile ? 'tap' : 'click']();
    const overlay = page.locator('#loop-hero-select-overlay');
    const detail = overlay.locator('#loop-hero-select-detail');
    const start = overlay.locator('#loop-hero-select-start');
    const gemLine = classId => page.evaluate(id => `기초 스킬: ${BASIC_SKILL_WEAPONS.find(row => row.family === basicSkills.familyOf(id)).base}`, classId);
    // 직업을 정하면 같은 창이 기초 스킬의 속성을 묻는다(js/passives.js openLoopBasicSkillPick)
    const pickElement = async () => {
        await expect(overlay).toHaveClass(/active/);
        await overlay.locator('.basic-skill-choice').first()[mobile ? 'tap' : 'click']();
    };
    const started = () => page.evaluate(() => game.heroSelectionInitialized);
    if (mobile) {
        await expect(start).toBeDisabled();
        await overlay.locator('[data-class-id="occultist"]').tap();
        await expect(detail).toContainText(await gemLine('occultist'));
        await expect(overlay).toHaveClass(/active/);
        expect(await started()).toBe(false);
        await expect(page.locator('#info-tooltip')).toBeHidden();
        await overlay.locator('[data-class-id="warrior"]').tap();
        await expect(detail).toContainText(await gemLine('warrior'));
        await expect(overlay.locator('[aria-pressed="true"]')).toHaveAttribute('data-class-id', 'warrior');
        expect(await started()).toBe(false);
        await expect(start).toBeInViewport({ ratio: 1 });
        expect((await start.boundingBox()).height).toBeGreaterThanOrEqual(44);
        await start.tap();
        await pickElement();
    } else {
        await expect(start).toBeHidden();
        await overlay.locator('[data-class-id="warrior"]').hover();
        await expect(page.locator('#info-tooltip')).toContainText(await gemLine('warrior'));
        await overlay.locator('[data-class-id="warrior"]').click();
        await pickElement();
    }
    await expect(overlay).not.toHaveClass(/active/);
    expect(await page.evaluate(() => [game.heroSelectionInitialized, game.selectedClassId])).toEqual([true, 'warrior']);
    await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
    if (mobile) await expect(page.locator('#info-tooltip')).toBeHidden();
});

test('HUD gem hover details follow the mouse and never stay behind after a tap', async ({ page }, info) => {
    // Review 2026-10-01: tapping the mobility gem (the dash) left its gem tooltip over the battlefield on phones.
    const mobile = !!info.project.use.isMobile;
    if (mobile) await openMobile(page);
    else {
        await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
        await page.goto('/');
        await page.locator('#btn-startup-guest').click();
        await pickClass(page, 'warrior');
        await page.waitForFunction(() => battleAssets.ready && !window.GameModules.uiRuntime.status().running && !window.GameModules.uiRuntime.status().queued);
        await page.evaluate(() => { window.GameModules.application.timers.stopCombat(); tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false); });
    }
    await page.evaluate(() => {
        game.mobilitySkill = Object.keys(SKILL_DB).find(name => SKILL_DB[name].tags?.includes('mobility'));
        hideInfoTooltip(); renderCombatSkillHud();
    });
    const slot = page.locator('#ui-combat-skill-gems .player-hud-skill-slot.mobility');
    if (mobile) {
        await slot.tap();
        await expect(page.locator('#info-tooltip')).toBeHidden();
    } else {
        await slot.hover();
        await expect(page.locator('#info-tooltip')).toBeVisible();
        await page.mouse.move(5, 5);
        await expect(page.locator('#info-tooltip')).toBeHidden();
    }
});

// Review round 3 #3: an opened goal drawer stayed over half of every tab. Outside taps on the battle screen keep it open by
// design; a screen change folds it unless pinned.
test('the phone goal drawer folds on a screen change unless pinned', async ({ page }, info) => {
    test.skip(!info.project.use.isMobile, 'Phone goal drawer');
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/');
    await page.locator('#btn-startup-guest').tap();
    await pickClass(page, 'warrior', { tap: true });
    await page.waitForFunction(() => battleAssets.ready && !isStartupOverlayOpen() && !isLoadingOverlayOpen());
    await page.evaluate(() => { tutorialQueue.length = 0; if (activeTutorial) dismissTutorial(false); });
    const opener = page.locator('#btn-combat-goal-toggle');
    const drawer = page.locator('#ui-goal-drawer');
    await expect(opener).toBeVisible({ timeout: 15000 });
    await opener.tap();
    await expect(drawer).toHaveClass(/expanded/);
    await page.locator('#btn-combat-gear').tap();
    await expect(page.locator('#tab-items')).toBeVisible();
    await expect(drawer).not.toHaveClass(/expanded/);
    await page.locator('#btn-tab-battle').tap();
    await opener.tap();
    await expect(drawer).toHaveClass(/expanded/);
    await page.locator('#ui-goal-pin').tap();
    await page.locator('#btn-combat-gear').tap();
    await expect(page.locator('#tab-items')).toBeVisible();
    await expect(drawer).toHaveClass(/expanded/);
});
