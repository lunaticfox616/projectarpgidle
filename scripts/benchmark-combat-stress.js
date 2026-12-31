// npm run probe -- --save tests/fixtures/world-tree-atlas/legal-build.json --size 390x844 --query art=16px --precise-memory --script scripts/benchmark-combat-stress.js --out artifacts/stress/run
// Synthetic casts bypass cooldowns, never hit resolution. The wall interval includes browser work.
// CPU timings are JS submission cost; heap samples include garbage awaiting collection.
// Timing arrays are [mean, p95, max] in ms, heapMiB is [start, peak, end].
// outcome is [damage, targets hit, delayed hits still pending, items on the ground].
return (async function runCombatStress() {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    async function until(ready) {
        for (let i = 0; i < 200; i++) { if (ready()) return; await sleep(100); }
        throw Error('Game did not become ready');
    }
    const overlay = document.querySelector('#loop-hero-select-overlay');
    if (overlay?.offsetWidth) {
        if (!game.seenTutorials.includes('opening_done')) game.seenTutorials.push('opening_done');
        overlay.querySelector('[data-class-id="warrior"]').click();
        const start = overlay.querySelector('#loop-hero-select-start');
        if (start?.offsetWidth) start.click();
        await until(() => overlay.querySelector('.basic-skill-choice'));
        overlay.querySelector('.basic-skill-choice').click();
    }
    await until(() => battleAssets.ready && !isLoadingOverlayOpen() && !isStartupOverlayOpen());
    await sleep(400);
    await until(() => stageSkillVfx.ready());
    window.GameModules.application.timers.stopCombat();
    window.GameModules.battlePresentation.stopGameLoop();
    const combat = window.GameModules.state.combat;
    const ground = actExplorationState.groundLoot;
    const skill = '번개 타격';
    let rng = 19;
    Math.random = () => ((rng = (Math.imul(1664525, rng) + 1013904223) >>> 0) / 4294967296);
    game.currentZoneId = 0;
    game.combatHalted = true;
    game.settings.autoMove = false;
    game.settings.pauseGameOnOverlay = false;
    game.playerHp = getPlayerStats().maxHp;
    game.activeSkill = skill;
    game.summons = [];
    startEncounterRun(true);
    const run = game.actExploration;
    run.mode = 'manual';
    const origin = {...game.gridPlayer}, map = actExplorationMap.forRun(run);
    const cells = [];
    for (let reach = 1; reach < 10; reach++) {
        for (let y = -reach; y <= reach; y++) for (let x = -reach; x <= reach; x++) {
            const c = { gx: origin.gx + x, gy: origin.gy + y };
            if (Math.max(Math.abs(x), Math.abs(y)) === reach && actExplorationMap.walkable(map, c)) cells.push(c);
        }
    }
    if (cells.length < 25) throw Error('Not enough walkable cells');
    actExplorationState.discover(run, origin);
    const base = getPlayerStats();
    const loot = Array.from({ length: 120 }, () => generateEquipmentDrop({ isBoss: false }, { zone: getZone(29), minimumRarity: 'rare' }));
    const hp = 1e12;
    function prepare(count) {
        rng = 111;
        clearBattleVisualBacklog();
        stageSkillVfx.clear();
        stageSkillSigil.clear();
        if (typeof redrawnSkillFx === 'object') redrawnSkillFx.reset();
        if (typeof attackFxClear === 'function') attackFxClear();
        combat.pendingSkillStageHits = [];
        run.groundLoot = [];
        game.gridPlayer = {...origin};
        game.enemies = Array.from({ length: count }, (_, i) => Object.assign(
            createEnemy(getZone(0), {at: 20, count}, i), cells[i], {hp, maxHp: hp, spawnStamp: 0}));
        battleVisualState.enemySmoothPos = {};
        if (activeTutorial) dismissTutorial(false);
        discardQueuedNotices();
        if (isRewardOpen()) closeRewardOverlay();
        updateStaticUI();
        renderBattlefield(true);
    }
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    const round = x => Number(x.toFixed(2));
    function summary(times) {
        const sorted = [...times].sort((a, b) => a - b);
        const mean = times.reduce((a, b) => a + b, 0) / times.length;
        return [mean, sorted[Math.ceil(times.length * .95) - 1], sorted.at(-1)].map(round);
    }
    function tick(stats, index, rate) {
        game.combatTimeMs = getCombatTime() + 100;
        const fire = Math.floor((index + 1) * rate / 5) - Math.floor(index * rate / 5);
        for (let i = 0; i < fire; i++) performPlayerAttack(stats, { skillName: skill, forcedCrit: false });
        const pending = combat.pendingSkillStageHits.length;
        processPendingSkillStageHits();
        return { fire, pending };
    }
    async function measure(name, count, rate, drops, length = 90) {
        prepare(count);
        await frame();
        window.GameModules.battlePresentation.stopGameLoop();
        const visualStart = battleVisualState.visualNow + 2500;
        const sSkill = { ...base.sSkill, ...SKILL_DB[skill], finalLevel: 1, dmg: 1, spd: 1 };
        const stats = { ...base, aspd: 2 * rate, sSkill };
        const logic = [], draw = [], intervals = [];
        const memory = () => performance.memory?.usedJSHeapSize / 1048576;
        const heap = memory();
        let previous = await frame(), queued = 0, casts = 0, painted = 0, peak = 0;
        for (let f = 0; f < length; f++) {
            const time = await frame();
            intervals.push(time - previous);
            previous = time;
            battleVisualState.visualNow = visualStart + f * 100 / 3;
            battleVisualState.lastWallNow = performance.now();
            if (f % 3 === 0) {
                const start = performance.now();
                if (f === 0 && drops) loot.forEach((item, i) => ground.place(run, cells[i % 25], item));
                const { fire, pending } = tick(stats, f / 3, rate);
                casts += fire;
                queued = Math.max(queued, pending);
                logic.push(performance.now() - start);
            }
            const submit = performance.now();
            battleVisualState.lastWallNow = submit;
            if (renderBattlefield(true, 100 / 3)) painted++;
            draw.push(performance.now() - submit);
            peak = Math.max(peak, memory());
        }
        const damage = game.enemies.map(e => hp - e.hp);
        const piles = document.querySelectorAll('.battle-loot-drop.is-floor.landed');
        if (painted !== length || !damage.some(value => value > 0)) throw Error('Incomplete scenario ' + name);
        if (drops) {
            // The map redirects drops away from doors, so distinct input cells can share a pile.
            const expected = ground.piles(run);
            if (run.groundLoot.length !== loot.length || ground.falling(run, getCombatTime()) || piles.length !== expected.length) {
                throw Error('Ground loot rows ' + run.groundLoot.length + ', piles ' + piles.length + '/' + expected.length);
            }
        }
        return {
            name, casts, queued, painted,
            logic: summary(logic), draw: summary(draw), interval: summary(intervals),
            over33: intervals.filter(t => t > 33.5).length, heapMiB: [heap, peak, memory()].map(round),
            outcome: [damage.reduce((a, b) => a + b, 0), damage.filter(x => x > 0).length, combat.pendingSkillStageHits.length, run.groundLoot.length],
            worstDrawFrame: draw.indexOf(Math.max(...draw)), piles: piles.length
        };
    }

    prepare(25);
    for (let i = 0; i < 12; i++) {
        if (activeTutorial) dismissTutorial(false);
        discardQueuedNotices();
        await sleep(110);
    }
    await measure('warmup', 25, 10, false, 30);
    const results = [];
    const rounds = Math.max(1, Math.min(5, Number(new URLSearchParams(location.search).get('stressRuns')) || 1));
    const cases = [
        ['normal', 5, 1, false], ['pack', 25, 1, false], ['speed', 5, 10, false],
        // Give the loot queue its full 3 s plus the flight and pickup delay.
        ['chain', 5, 100, false], ['loot', 5, 1, true, 135]
    ];
    for (let i = 0; i < rounds; i++) {
        for (const args of cases) {
            results.push(await measure(...args));
            if (!i) await window.__shot(args[0]);
        }
    }
    return results;
})();
