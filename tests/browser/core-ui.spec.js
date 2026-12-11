const { test, expect } = require('@playwright/test');
const { pickClass, revealLoopScreen } = require('./helpers');
const { PRIVATE_PATHS, HAND_PRIVATE_PATHS } = require('../../scripts/lib/private-paths');
// A 404 on private art means a worktree that was not readied (scripts/setup-worktree.js), not a game fault: the failure says so.
const PRIVATE_URL_PATHS = [...PRIVATE_PATHS, ...HAND_PRIVATE_PATHS].map(rel => '/' + rel);
const TEST_ORIGIN = `http://127.0.0.1:${Math.max(1, Number(process.env.PLAYWRIGHT_PORT) || 4173)}/`;

async function openLocalGame(page, path = '/') {
    await page.route('https://**', route => route.fulfill({ status: 204, contentType: 'text/javascript', body: '' }));
    await page.goto(path);
    await expect(page.locator('.startup-local-save-warning')).toContainText('복구되지 않습니다');
    await page.locator('#btn-startup-guest').click();
    await expect(page.locator('#startup-overlay')).not.toHaveClass(/active/, { timeout: 20_000 });
    await expect(page.locator('#loading-overlay')).not.toHaveClass(/active/, { timeout: 20_000 });
    const heroOverlay = page.locator('#loop-hero-select-overlay');
    const needsHeroSelection = await page.evaluate(() => !game.heroSelectionInitialized);
    if (needsHeroSelection) {
        await expect(heroOverlay).toBeVisible();
        await expect(heroOverlay.locator('[data-class-id]')).toHaveCount(6);
        await pickClass(page);
        await expect(heroOverlay).not.toHaveClass(/active/);
    }
    await dismissVisibleTutorials(page);
    await expect(page.locator('#tab-battle')).toHaveClass(/active/);
}

// 로그인하면 채팅이 Supabase Realtime 소켓을 연다(js/social.js syncLiveChat). 시험의 가짜 주소(.invalid)는 이름이 풀리지 않아 브라우저가
// 연결 실패를 콘솔 오류로 남기므로, 소켓은 받아만 두고 답하지 않는다(채팅은 예전처럼 조회로 돈다).
test.beforeEach(async ({ page }) => {
    await page.routeWebSocket(/\/realtime\/v1\/websocket/, () => {});
});

function watchRuntimeFailures(page) {
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('console', message => {
        if (message.type() !== 'error') return;
        if (/Failed to load resource|ERR_NETWORK_ACCESS_DENIED/i.test(message.text())) return;
        failures.push(message.text());
    });
    page.on('response', response => {
        if (response.status() < 400 || !response.url().startsWith(TEST_ORIGIN)) return;
        const unready = PRIVATE_URL_PATHS.some(rel => new URL(response.url()).pathname.startsWith(rel));
        failures.push(`${response.status()} ${response.url()}${unready ? ' (비공개 그림 없음: npm run setup:worktree)' : ''}`);
    });
    page.on('requestfailed', request => {
        if (!request.url().startsWith(TEST_ORIGIN)) return;
        const errorText = request.failure().errorText;
        // 새로고침·화면 이동 때 브라우저가 취소한 요청은 실패가 아니다(없는 자산은 위 404 검사가 잡는다).
        if (/ERR_ABORTED/.test(errorText)) return;
        failures.push(`${errorText} ${request.url()}`);
    });
    return failures;
}

async function dismissVisibleTutorials(page) {
    await page.waitForFunction(() => {
        // Fixture updates can enqueue unlock notices in the next UI frame.
        if (window.GameModules.uiRuntime.status().queued || window.GameModules.uiRuntime.status().running) return false;
        tutorialQueue.length = 0;
        if (activeTutorial) dismissTutorial(false);
        return true;
    });
    await expect(page.locator('#tutorial-overlay.active')).not.toBeVisible();
}

test('login preloads bounded battle assets without frame polling and resumes after entry', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    const battleRequests = [];
    page.on('request', request => {
        if (/\/assets\/effects\//.test(request.url())) battleRequests.push(request.url());
    });
    await page.addInitScript(() => {
        window.observedFrames = 0;
        const requestFrame = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => requestFrame(time => {
            window.observedFrames++;
            callback(time);
        });
    });
    await page.route('https://**', route => route.fulfill({ status: 204, body: '' }));
    await page.goto('/');
    await expect(page.locator('#startup-overlay')).toBeVisible();
    await page.waitForFunction(()=>battleAssets.ready);
    expect(battleRequests.length).toBeGreaterThan(0);
    const preparedRequests=battleRequests.length;
    expect(battleRequests.some(url=>url.includes('skill-lava-sheet'))).toBe(false);
    // 로그인 대기에서 움직이는 것은 금빛 나뭇잎뿐이다(css/startup.css .title-leaf: 자리와 투명도만, 화면 합성기가 맡는다)
    expect(await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running'
        && !(animation.effect && animation.effect.target && animation.effect.target.closest('.title-leaf-field'))).length)).toBe(0);
    const frames = await page.evaluate(() => observedFrames);
    await page.waitForTimeout(700);
    expect(await page.evaluate(() => observedFrames)).toBe(frames);
    expect(battleRequests.length).toBe(preparedRequests);
    // Social sign-in stays folded until asked for; the brand buttons are inside it.
    await expect(page.locator('#startup-social-login')).not.toHaveAttribute('open', /.*/);
    await expect(page.locator('#btn-startup-google')).toBeHidden();
    await page.locator('#btn-startup-guest').click();
    await expect(page.locator('#loading-overlay')).not.toHaveClass(/active/);
    await pickClass(page);
    await dismissVisibleTutorials(page);
    // Class selection equips a real primary rune. Only its own effect sheets may be opened on entry.
    const permitted = await page.evaluate(() => {
        const name = game.activeSkill;
        const signature = SKILL_SIGNATURE_SPRITES[SKILL_GEM_VFX_PROFILES[name]?.signature];
        return [signature && SKILL_AREA_VFX_ASSETS[signature.asset], SKILL_FX_ATLAS[name] && SKILL_AREA_VFX_ASSETS.skillFxWorldTree]
            .filter(Boolean).map(path => path.split('/').pop().replace(/\.png$/, '.webp'));
    });
    expect(battleRequests.slice(preparedRequests).map(url => new URL(url).pathname.split('/').pop()).filter(file => !permitted.includes(file))).toEqual([]);
    const playingFrames = await page.evaluate(() => observedFrames);
    await expect.poll(() => page.evaluate(() => observedFrames)).toBeGreaterThan(playingFrames + 3);
    for (let repeat = 0; repeat < 2; repeat++) {
        await page.evaluate(() => openStartupGate());
        await expect(page.locator('#startup-overlay')).toBeVisible();
        await page.waitForTimeout(200);
        const pausedFrames = await page.evaluate(() => observedFrames);
        await page.waitForTimeout(700);
        expect(await page.evaluate(() => observedFrames)).toBe(pausedFrames);
        await page.locator('#btn-startup-back').click();
        await expect(page.locator('#startup-overlay')).not.toBeVisible();
        await expect.poll(() => page.evaluate(() => observedFrames)).toBeGreaterThan(pausedFrames + 3);
        await expect(page.locator('#battlefield-canvas')).toBeVisible();
    }
    expect(failures).toEqual([]);
});

async function prepareResetCase(page, cloud = false) {
    if (cloud) await page.route('**/cloud-save-config.js*', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.CLOUD_SAVE_CONFIG = { enabled: true, supabaseUrl: 'https://reset-test.invalid', supabaseAnonKey: 'test-only' };"
    }));
    await openLocalGame(page);
    await page.evaluate(cloud => {
        game.season = 17;
        game.loopCount = 16;
        if (cloud) {
            window.CLOUD_SAVE_CONFIG = { enabled: true, supabaseUrl: 'https://reset-test.invalid', supabaseAnonKey: 'test-only' };
            cloudState.configured = true;
            applyCloudSession({ access_token: 'reset-test-token', refresh_token: 'reset-refresh', expires_at: 4102444800,
                user: { id: 'reset-account', email: 'reset@example.invalid' } });
            selectSaveSlot('reset-account');   // 계정 모드: 계정 저장 칸(js/save.js saveSlot)
            game.saveMeta.cloudUserId = 'reset-account';
            game.saveMeta.cloudRevision = 2;
        }
        applySeasonContentProgression({ silent: true });
        checkUnlocks();
        detectNewMapUnlockAlarms();
        saveGame({ skipCloudSync: true });
        localStorage.setItem('oldIdleSaveData_v8', localStorage.getItem(LOCAL_SAVE_KEY));
        localStorage.setItem('unrelated-preference', 'keep');
        switchTab('tab-settings');
    }, cloud);
    await dismissVisibleTutorials(page);
    await page.getByRole('button', { name: '저장과 계정', exact: true }).click();
}

test('save reset clears only local progress for a guest after one confirmation', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    await prepareResetCase(page);
    await page.locator('[onclick="resetGame()"]').click();
    await expect(page.locator('#game-dialog-message')).toContainText('이 기기');
    await page.locator('#game-dialog-cancel').click();
    expect(await page.evaluate(() => game.season)).toBe(17);
    await page.locator('[onclick="resetGame()"]').click();
    // The startup overlay exists before deferred scripts run; await the next document instead.
    await Promise.all([
        page.waitForEvent('domcontentloaded'),
        page.locator('#game-dialog-confirm').click()
    ]);
    await expect(page.locator('#startup-overlay')).toHaveClass(/active/);
    expect(await page.evaluate(() => ({
        loop: game.season, user: cloudState.user,
        legacy: localStorage.getItem('oldIdleSaveData_v8'), other: localStorage.getItem('unrelated-preference')
    }))).toEqual({ loop: 1, user: null, legacy: null, other: 'keep' });
    expect(failures).toEqual([]);
});

test('save reset replaces the signed-in account and does not restore old high-loop progress', async ({ page }, testInfo) => {
    const failures = watchRuntimeFailures(page);
    await prepareResetCase(page, true);
    const oldSave = await page.evaluate(() => JSON.parse(localStorage.getItem(getSaveSlot().key)));
    let remote = { user_id: 'reset-account', save_data: oldSave, revision: 7, updated_at: new Date().toISOString() };
    const writes = [];
    await page.route('https://reset-test.invalid/**', async route => {
        const request = route.request();
        if (request.url().includes('/auth/v1/token')) return route.fulfill({ json: {
            access_token: 'reset-test-token', refresh_token: 'reset-refresh', expires_at: 4102444800,
            user: { id: 'reset-account', email: 'reset@example.invalid' }
        } });
        if (!/\/cloud_saves\?|\/rpc\/commit_cloud_save$/.test(request.url())) return route.fulfill({ json: [] });
        expect(request.headers().authorization).toBe('Bearer reset-test-token');
        if (request.method() === 'GET') {
            expect(request.url()).toContain('user_id=eq.reset-account');
            return route.fulfill({ json: [remote] });
        }
        expect(request.url()).toContain('/rpc/commit_cloud_save');
        const body = request.postDataJSON();
        expect(await page.evaluate(() => ({
            loop: game.season, save: saveGame({ skipCloudSync: true }), exit: pushCloudSaveOnPageExit('visibilitychange')
        }))).toEqual({ loop: 17, save: false, exit: false });
        writes.push(body);
        expect(body.expected_revision).toBe(7);
        remote = { ...remote, save_data: body.next_save_data, revision: 8 };
        await route.fulfill({ json: [{ committed: true, current_revision: 8, saved_at: remote.updated_at }] });
    });
    await page.locator('[onclick="resetGame()"]').click();
    await expect(page.locator('#game-dialog-message')).toContainText('reset@example.invalid');
    expect(await page.evaluate(() => Number(getComputedStyle(document.getElementById('game-dialog-overlay')).zIndex)
        > Number(getComputedStyle(document.getElementById('game-toast-region')).zIndex))).toBe(true);
    await page.locator('#game-dialog-card').screenshot({ path: testInfo.outputPath('account-reset-confirm.png') });
    await Promise.all([
        page.waitForEvent('domcontentloaded'),
        page.locator('#game-dialog-confirm').click()
    ]);
    await expect.poll(() => writes.length).toBe(1);
    await expect(page.locator('#startup-overlay')).toHaveClass(/active/);
    await expect(page.locator('#btn-startup-continue')).toBeVisible();
    expect(await page.evaluate(() => cloudState.user.id)).toBe('reset-account');
    expect(remote.save_data.season).toBe(1);
    expect(remote.save_data.saveMeta.cloudUserId).toBe('reset-account');
    expect(remote.revision).toBe(8);
    // Simulate another device still holding the pre-reset save (revision 7, changes not uploaded). Use the real account entry and transport:
    // the server (revision 8) wins with no question and no file (2026-11-01), and the old progress never goes up.
    await page.evaluate(oldSave => {
        window.CLOUD_SAVE_CONFIG = { enabled: true, supabaseUrl: 'https://reset-test.invalid', supabaseAnonKey: 'test-only' };
        cloudState.configured = true;
        applyCloudSession({ access_token: 'reset-test-token', user: { id: 'reset-account' } });
        selectSaveSlot('reset-account');
        game = mergeDefaults(oldSave);
        game.saveMeta.cloudPending = true;
        persistLocalSave({ touchModifiedAt: false });
        window.__fileOffers = 0;
        requestGameConfirmation = async () => { window.__fileOffers += 1; return false; };
    }, oldSave);
    await page.evaluate(() => enterAccountSave());
    expect(await page.evaluate(() => ({ loop: game.season, offers: window.__fileOffers, revision: game.saveMeta.cloudRevision }))).toEqual({ loop: 1, offers: 0, revision: 8 });
    expect(writes).toHaveLength(1);
    expect(await page.evaluate(() => cloudState.user.id)).toBe('reset-account');
    expect(failures).toEqual([]);
});

for (const failure of ['network', 'revision-conflict', 'account-change']) {
    test(`save reset preserves local progress on ${failure}`, async ({ page }) => {
        await prepareResetCase(page, true);
        const before = await page.evaluate(() => localStorage.getItem(getSaveSlot().key));
        let writes = 0;
        await page.route('https://reset-test.invalid/**', async route => {
            if (!/\/cloud_saves\?|\/rpc\/commit_cloud_save$/.test(route.request().url())) return route.fulfill({ json: [] });
            if (failure === 'network') return route.fulfill({ status: 503, json: { message: 'test network unavailable' } });
            if (route.request().method() === 'GET') {
                return route.fulfill({ json: [{ user_id: 'reset-account', revision: 7, save_data: JSON.parse(before) }] });
            }
            writes += 1;
            await route.fulfill({ json: [{ committed: false, current_revision: 8 }] });
        });
        await page.locator('[onclick="resetGame()"]').click();
        if (failure === 'account-change') await page.evaluate(() => applyCloudSession({ access_token: 'different-token', user: { id: 'different-account' } }));
        await page.locator('#game-dialog-confirm').click();
        if (failure === 'account-change') {
            // A cancelled old-account action must not notify the replacement account.
            await expect(page.locator('#game-dialog-card')).not.toBeVisible();
            await expect.poll(() => page.evaluate(() => cloudState.busy)).toBe(false);
            await expect(page.locator('#game-toast-region')).toBeEmpty();
            expect(await page.evaluate(() => cloudState.user.id)).toBe('different-account');
        } else {
            await expect(page.locator('#game-toast-region')).toContainText('초기화하지 못했습니다');
        }
        expect(await page.evaluate(() => game.season)).toBe(17);
        expect(await page.evaluate(() => localStorage.getItem(getSaveSlot().key))).toBe(before);
        expect(await page.evaluate(() => ({ busy: cloudState.busy, writable: canPersistLocalSave(), skip: !!window.__skipUnloadSaveOnce })))
            .toEqual({ busy: false, writable: true, skip: false });
        expect(writes).toBe(failure === 'revision-conflict' ? 1 : 0);
        await expect(page.locator('#startup-overlay')).not.toHaveClass(/active/);
    });
}

for (const cloud of [false, true]) {
    test(`save reset handles local storage failure with cloud=${cloud}`, async ({ page }) => {
        await prepareResetCase(page, cloud);
        const before = await page.evaluate(() => localStorage.getItem(getSaveSlot().key));
        let remote = { user_id: 'reset-account', revision: 7, save_data: JSON.parse(before) };
        let writes = 0;
        await page.route('https://reset-test.invalid/**', async route => {
            if (!/\/cloud_saves\?|\/rpc\/commit_cloud_save$/.test(route.request().url())) return route.fulfill({ json: [] });
            if (route.request().method() === 'GET') return route.fulfill({ json: [remote] });
            writes += 1;
            remote = { ...remote, revision: 8, updated_at: new Date().toISOString(), save_data: route.request().postDataJSON().next_save_data };
            await route.fulfill({ json: [{ committed: true, current_revision: 8, saved_at: remote.updated_at }] });
        });
        await page.evaluate(() => {
            const setItem = Storage.prototype.setItem;
            window.restoreTestStorage = () => { Storage.prototype.setItem = setItem; };
            Storage.prototype.setItem = function (key, value) {
                if (key === getSaveSlot().key) throw new DOMException('test quota exceeded', 'QuotaExceededError');
                return setItem.call(this, key, value);
            };
        });
        await page.locator('[onclick="resetGame()"]').click();
        await page.locator('#game-dialog-confirm').click();
        // 서버 초기화 뒤 기기 저장에 실패하면 시작 화면이 다시 열린다: 알림은 시작 화면이 떠 있는 동안 미뤄지므로(js/ui-feedback.js) 그 화면의 상태 줄이 말한다.
        await expect(page.locator(cloud ? '#startup-status' : '#game-toast-region')).toContainText('초기화하지 못했습니다');
        expect(await page.evaluate(() => localStorage.getItem(getSaveSlot().key))).toBe(before);
        expect(await page.evaluate(() => ({ loop: game.season, writable: canPersistLocalSave(), skip: !!window.__skipUnloadSaveOnce })))
            .toEqual({ loop: cloud ? 1 : 17, writable: !cloud, skip: false });
        expect(writes).toBe(cloud ? 1 : 0);
        await page.evaluate(() => window.restoreTestStorage());
        if (cloud) {
            await page.evaluate(() => enterAccountSave());
            expect(await page.evaluate(() => JSON.parse(localStorage.getItem(getSaveSlot().key)).season)).toBe(1);
            expect(writes).toBe(1);
        }
    });
}

test('guest mode is local-only and survives reload', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    await openLocalGame(page);
    await page.evaluate(() => {
        game.level = 37;
        saveGame({ touchModifiedAt: true, skipCloudSync: true });
    });
    await page.reload();
    await page.locator('#btn-startup-guest').click();
    await expect.poll(() => page.evaluate(() => game.level)).toBe(37);
    expect(failures).toEqual([]);
});

// 같은 브라우저의 두 탭은 같은 기기 저장을 쓴다(js/game-tab-guard-ui.js): 뒤에 연 탭이 앞 탭의 저장하지 않은 진행까지 받아 잇고,
// 앞 탭은 대기 화면이 되어 더 쓰지 않는다. 대기 화면의 버튼은 같은 방법으로 게임을 되찾는다.
test('a second tab takes the game over with unsaved progress and the first tab stops writing', async ({ page, context }) => {
    const failures = watchRuntimeFailures(page);
    await openLocalGame(page);
    await page.evaluate(() => { game.level = 37; saveGame({ skipCloudSync: true }); game.level = 38; });
    const second = await context.newPage();
    const secondFailures = watchRuntimeFailures(second);
    await openLocalGame(second);
    await expect(page.locator('#startup-standby')).toBeVisible();
    await expect(page.locator('#btn-startup-guest')).toBeHidden();
    expect(await second.evaluate(() => game.level)).toBe(38);
    await second.evaluate(() => { game.level = 39; saveGame({ skipCloudSync: true }); game.level = 40; });
    expect(await page.evaluate(() => saveGame({ skipCloudSync: true }))).toBe(false);
    expect(await second.evaluate(() => JSON.parse(localStorage.getItem(LOCAL_SAVE_KEY)).level)).toBe(39);
    await page.locator('#btn-startup-standby').click();
    // 이 한 걸음은 두 번의 부팅을 차례로 기다린다: 앞 탭이 다시 불러와 인사하고, 뒤 탭이 저장한 뒤 다시 불러와 대기 화면이 된다.
    // 혼자 돌면 5초, 같은 러너의 다른 검사와 겹치면 10초를 넘었다(2026-12-11 측정).
    await expect(second.locator('#startup-standby')).toBeVisible({ timeout: 30_000 });
    await page.locator('#btn-startup-guest').click();
    await expect.poll(() => page.evaluate(() => gameplayStarted && game.level)).toBe(40);
    expect([...failures, ...secondFailures]).toEqual([]);
});

async function openGameWithUpdate(page) {
    await page.route('**/version.json?*', route => route.fulfill({ json: { build: 'test-next-release' } }));
    await page.route(TEST_ORIGIN, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace(
            '<meta name="app-deploy" content="dev">', '<meta name="app-deploy" content="test-current-release">'
        ) });
    });
    await openLocalGame(page);
    await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        game.combatHalted = true;
        game.level = 37;
        saveGame({ skipCloudSync: true });
        game.level = 38;
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.locator('#app-update-notice')).toBeVisible();
}

test('release update waits for settlement and saves current progress before reload', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    await openGameWithUpdate(page);
    await page.evaluate(() => { backgroundCombatRuntime.processing = true; });
    await page.locator('.app-update-reload').click();
    await expect(page.locator('#app-update-notice')).toContainText('새로고침을 멈췄습니다');
    expect(await page.evaluate(() => ({ current: game.level, saved: JSON.parse(localStorage.getItem(LOCAL_SAVE_KEY)).level })))
        .toEqual({ current: 38, saved: 37 });
    await page.evaluate(() => { backgroundCombatRuntime.processing = false; });
    await Promise.all([
        page.waitForEvent('domcontentloaded'),
        page.locator('.app-update-reload').click()
    ]);
    await expect(page.locator('#startup-overlay')).toHaveClass(/active/);
    await expect.poll(() => page.evaluate(() => game.level)).toBe(38);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem(LOCAL_SAVE_KEY)).level)).toBe(38);
    expect(failures).toEqual([]);
});

test('release update preserves unsaved progress until a manual save recovers storage', async ({ page }, testInfo) => {
    await openGameWithUpdate(page);
    const before = await page.evaluate(() => localStorage.getItem(LOCAL_SAVE_KEY));
    await page.evaluate(() => {
        const setItem = Storage.prototype.setItem;
        window.restoreUpdateTestStorage = () => { Storage.prototype.setItem = setItem; };
        Storage.prototype.setItem = function (key, value) {
            if (key === LOCAL_SAVE_KEY) throw new DOMException('test quota exceeded', 'QuotaExceededError');
            return setItem.call(this, key, value);
        };
    });
    await page.locator('.app-update-reload').click();
    await expect(page.locator('#app-update-notice')).toContainText('새로고침을 멈췄습니다');
    expect(await page.evaluate(() => game.level)).toBe(38);
    expect(await page.evaluate(() => localStorage.getItem(LOCAL_SAVE_KEY))).toBe(before);
    await page.locator('#app-update-notice').screenshot({ path: testInfo.outputPath('update-save-failed.png') });
    await page.locator('.app-update-later').click();
    await expect(page.locator('#app-update-notice')).not.toBeVisible();
    await page.evaluate(() => switchTab('tab-settings'));
    await dismissVisibleTutorials(page);
    await page.getByRole('button', { name: '저장과 계정', exact: true }).click();
    await page.getByRole('button', { name: '지금 저장', exact: true }).click();
    await expect(page.locator('#game-toast-region')).toContainText('저장공간이 부족합니다');
    expect(await page.evaluate(() => localStorage.getItem(LOCAL_SAVE_KEY))).toBe(before);
    await page.evaluate(() => window.restoreUpdateTestStorage());
    await page.getByRole('button', { name: '지금 저장', exact: true }).click();
    await expect(page.locator('#game-toast-region')).toContainText('이 기기에 진행을 저장했습니다');
    expect(await page.evaluate(() => getLocalSaveStatus().writable)).toBe(true);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem(LOCAL_SAVE_KEY)).level)).toBe(38);
    await page.locator('#tab-settings').screenshot({ path: testInfo.outputPath('manual-save-recovered.png') });
    await page.reload();
    await expect.poll(() => page.evaluate(() => typeof game === 'undefined' ? null : game.level)).toBe(38);
});

test('manual loop advance asks once and cancel preserves the ready state', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    await openLocalGame(page);
    await page.evaluate(() => {
        game.pendingLoopReady = true;
        game.pendingLoopDecision = false;
        game.combatHalted = true;
        updateStaticUI();
    });
    await revealLoopScreen(page.locator('#loop-ready-overlay'));
    await page.locator('#loop-ready-overlay').getByRole('button', { name: '장비 정리', exact: true }).click();
    const equipmentClose=page.locator('#tab-items [data-window-action="close"]');
    if (await equipmentClose.isVisible()) await equipmentClose.click();
    else await page.evaluate(() => switchTab('tab-battle'));
    await page.locator('#btn-combat-loop-advance').click();
    await expect(page.locator('#game-dialog-overlay')).toHaveClass(/active/);
    await expect(page.locator('#game-dialog-message')).toContainText('정말 지금 루프하시겠습니까?');
    expect(await page.evaluate(() => game.pendingLoopReady)).toBe(true);
    await page.locator('#game-dialog-cancel').click();
    await expect(page.locator('#game-dialog-overlay')).not.toHaveClass(/active/);
    expect(await page.evaluate(() => ({ ready: game.pendingLoopReady, decision: game.pendingLoopDecision })))
        .toEqual({ ready: true, decision: false });
    expect(failures).toEqual([]);
});

test('equipment presets swap owned gear atomically and stay usable on narrow screens', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    await openLocalGame(page);
    const initial = await page.evaluate(() => {
        window.GameModules.application.timers.stopCombat();
        game.combatHalted = true;
        game.level = 100;
        game.season = 20;
        game.contentProgression.inherited=CONTENT_UNLOCK_CATALOG.map(row=>row.id);
        Object.keys(game.unlocks).forEach(key => { game.unlocks[key] = true; });
        const swordBase = BASE_ITEM_DB.find(base => base.slot === '무기' && !base.dropOnly && !base.realmBase);
        const helmetBase = BASE_ITEM_DB.find(base => base.slot === '투구' && !base.dropOnly && !base.realmBase);
        const sword = createItemFromBase(swordBase, 'rare', 10);
        const helmet = createItemFromBase(helmetBase, 'rare', 10);
        const bossSword = createItemFromBase(swordBase, 'rare', 12);
        sword.name = '사냥검';
        helmet.name = '사냥 투구';
        bossSword.name = '보스검';
        game.equipment = { ...defaultGame.equipment, '무기': sword, '투구': helmet };
        game.inventory = [bossSword];
        switchTab('tab-items');
        switchItemSubtab('item-tab-equip');
        updateStaticUI();
        return { swordId: sword.id, helmetId: helmet.id, bossSwordId: bossSword.id };
    });
    await dismissVisibleTutorials(page);

    const panel = page.locator('.equipment-preset-panel');
    expect(failures).toEqual([]);
    const loadoutToggle = page.locator('.eqw-pane-switch [data-pane="loadout"]');
    const openLoadout = async () => {
        if (await loadoutToggle.isVisible()) await loadoutToggle.click();
    };
    await openLoadout();
    await expect(panel).toBeVisible();
    await expect(panel.locator('.equipment-preset-slot')).toHaveCount(3);
    // 세팅 한 줄(2026-10-10 장비창 개편): 저장 단추, 적용 중인 세팅은 .applied, 부위 수는 툴팁(data-tip).
    // 저장과 번호는 세트 창을 열고, 창의 확인 단추로 저장하거나 바꾼다(2026-10-24 통합 빌드 세트).
    const confirmSet = page.locator('#equipment-build-review [data-build-confirm]');
    await panel.getByRole('button', { name: '저장', exact: true }).click();
    await confirmSet.click();
    await expect(panel.locator('.equipment-preset-slot').first()).toHaveClass(/applied/);
    await expect(panel.locator('.equipment-preset-slot').first()).toHaveAttribute('data-tip', /2부위/);

    await page.evaluate(ids => {
        const savedSword = game.equipment['무기'];
        const bossSword = game.inventory.find(item => item.id === ids.bossSwordId);
        const copiedSword = JSON.parse(JSON.stringify(savedSword));
        copiedSword.id = Math.max(ids.swordId, ids.helmetId, ids.bossSwordId) + 1000;
        game.equipment['무기'] = bossSword;
        game.inventory = [savedSword, copiedSword];
        selectForCrafting('무기', true);
        updateStaticUI();
    }, initial);
    await expect(panel.locator('.equipment-preset-slot').first()).not.toHaveClass(/applied/);
    const inventoryItems = page.locator('#ui-inventory-list .equipment-grid-item');
    const bagTab = page.locator('.eqw-pane-switch [data-pane="inventory"]');
    if (await bagTab.isVisible()) await bagTab.click();
    // 칸에는 표시가 하나만 나온다(분석의 +N%가 있으면 세팅 대신): 세팅 포함은 칸의 이름(aria-label)으로 찾는다
    const protectedItem = page.locator('#ui-inventory-list .equipment-grid-item[aria-label*="장비 세팅에 포함"]');
    await expect(protectedItem).toHaveCount(1);
    await protectedItem.click();
    await expect(page.locator('#ui-equipment-inventory-inspector')).toContainText('세팅 보호');
    await expect(page.locator('#ui-equipment-inventory-inspector .equipment-card-danger:disabled')).toHaveCount(1);
    await page.keyboard.press('Escape');
    const sameNameSalvage = page.locator('#ui-inventory-list .equipment-grid-item:not([aria-label*="장비 세팅에 포함"])');
    await expect(sameNameSalvage).toHaveCount(1);
    await sameNameSalvage.click();
    await expect(page.locator('#ui-equipment-inventory-inspector')).not.toContainText('세팅 보호');
    // 휴대폰 카드는 장착만 앞에 두고 잠금, 해체 같은 단추를 '장비 관리' 서랍에 둔다(2026-10-23)
    const manage = page.locator('#ui-equipment-inventory-inspector .eqw-manage-toggle');
    if (await manage.isVisible()) await manage.click();
    await page.locator('#ui-equipment-inventory-inspector .equipment-card-danger:not(:disabled)').click();
    await expect(page.locator('#ui-inventory-list .equipment-grid-item')).toHaveCount(1);
    await dismissVisibleTutorials(page);
    await openLoadout();
    await panel.locator('.equipment-preset-slot').first().click(); // 저장된 세트를 누르면 세트가 크게 열린다
    await confirmSet.click(); // 불러오기를 눌러야 바꾼다

    const applied = await page.evaluate(ids => ({
        weaponId: game.equipment['무기'] && game.equipment['무기'].id,
        helmetId: game.equipment['투구'] && game.equipment['투구'].id,
        inventoryIds: game.inventory.map(item => item.id),
        savedWeaponProtected: equipmentLoadoutRuntime.isReferenced(game.equipment['무기']),
        craftSelection: getCraftSelectionRef()
    }), initial);
    expect(applied).toEqual({
        weaponId: initial.swordId,
        helmetId: initial.helmetId,
        inventoryIds: [initial.bossSwordId],
        savedWeaponProtected: true,
        craftSelection: null
    });
    await expect(panel.locator('.equipment-preset-slot').first()).toHaveClass(/applied/);

    await page.setViewportSize({ width: 320, height: 800 });
    await page.evaluate(() => setEquipmentMobilePane('loadout'));
    await expect(panel).toBeVisible();
    const layout = await panel.evaluate(element => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: document.documentElement.clientWidth };
    });
    expect(layout.left).toBeGreaterThanOrEqual(-1);
    expect(layout.right).toBeLessThanOrEqual(layout.width + 1);
    expect(failures).toEqual([]);
});


// 클라우드 부담 줄이기(2026-10-03, Supabase 무료 플랜의 전송량): 업로드 전 확인은 세이브 요약만 받는다. 전에는 자동 업로드
// 한 번마다 세이브 전체를 두 번 내려받았다. 64KiB를 넘는 세이브도 화면이 숨겨지는 순간 올라간다(전에는 keepalive라 브라우저가 막았다).
test('cloud sync reads only a save summary before uploading, and a big save still uploads when the page hides', async ({ page }) => {
    const failures = watchRuntimeFailures(page);
    await page.route('**/cloud-save-config.js*', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.CLOUD_SAVE_CONFIG = { enabled: true, supabaseUrl: 'https://traffic-test.invalid', supabaseAnonKey: 'test-only' };"
    }));
    const reads = [];
    const commits = [];
    let revision = 2;
    await page.route('https://traffic-test.invalid/**', async route => {
        const request = route.request();
        const url = decodeURIComponent(request.url());
        if (request.method() === 'GET' && url.includes('/cloud_saves?')) {
            reads.push(url);
            const row = { user_id: 'traffic-account', updated_at: '2026-10-01T00:00:00Z', revision };
            const save = { season: 1, loopCount: 0, saveMeta: { cloudRevision: revision } };
            return route.fulfill({ json: [url.includes('save_data->') ? { ...row, ...save } : { ...row, save_data: save }] });
        }
        if (url.endsWith('/rpc/commit_cloud_save')) {
            commits.push(Buffer.byteLength(request.postData() || ''));
            revision += 1;
            return route.fulfill({ json: [{ committed: true, current_revision: revision, saved_at: new Date().toISOString() }] });
        }
        return route.fulfill({ json: [] });
    });
    await openLocalGame(page);
    await page.evaluate(() => {
        cloudState.configured = true;
        applyCloudSession({ access_token: 'traffic-token', refresh_token: 'traffic-refresh', expires_at: 4102444800,
            user: { id: 'traffic-account', email: 'traffic@example.invalid' } });
        selectSaveSlot('traffic-account');
        game.saveMeta.cloudUserId = 'traffic-account';
        game.saveMeta.cloudRevision = 2;
        game.level = Math.max(game.level, 5);
        saveGame({ skipCloudSync: true });
    });
    await page.evaluate(() => syncCloudSave({ automatic: true }));
    await expect.poll(() => commits.length).toBe(1);
    expect(reads, 'an upload reads nothing first: the commit itself checks the revision').toEqual([]);

    await page.evaluate(() => {
        game.records = { ...(game.records || {}), trafficPad: 'x'.repeat(90000) };
        cloudState.lastCloudCommitAt = 0;
        return pushCloudSaveOnPageExit('visibilitychange');
    });
    await expect.poll(() => commits.length).toBe(2);
    expect(commits[1]).toBeGreaterThan(64 * 1024);
    expect(failures).toEqual([]);
});
