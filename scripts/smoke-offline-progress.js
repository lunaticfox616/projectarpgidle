const assert = require('assert');
const vm = require('vm');
const { buildGameRuntime } = require('./lib/game-runtime');

// 방치 정산의 시간과 효율(2026-10-25 사용자: 영구 방치 성장을 해금에 통합): 해금 탭 강화의 시간 인식과 전투 효율 단계로 읽고,
// 옛 저장은 잔재로 올린 단계를 물려받으며 방치 보관함의 장비는 가방으로 돌아온다. 보관함과 방치 지시는 없다.
(async function runOfflineProgressSmoke() {

const runtime = buildGameRuntime();
const run = code => vm.runInContext(code, runtime);
const json = code => JSON.parse(run(`JSON.stringify(${code})`));
const { mergeDefaults, simulateBackgroundCombat, simulateBackgroundCombatChunked } = runtime;

// Restored passive combat history is normalized once, but remains live and isolated across saves/replay copies.
// Entries of enemies the save no longer holds are dropped on restore (2026-11-19): 7 is still in the fight, 6 is long gone.
run(`game = mergeDefaults({heroSelectionInitialized:true, playerHp:100, enemies:[{id:7,name:'정예',hp:50,maxHp:50,isElite:true}], passiveSpecialization:{
    karma:{byEnemy:{7:'125.9', 6:40, invalid:'bad', negative:-1},buff:{targetId:'7',morePct:10,actionsLeft:0}},
    cycleBuffs:[null,{type:'unknown',cycle:1,expiresAt:500}],fanaticism:{stacks:-2}}});`);
assert.deepStrictEqual(json('game.passiveSpecialization.karma'), {byEnemy:{7:125},buff:null});
run('getPlayerStats(); getPlayerStats();');
assert.strictEqual(run('game.passiveSpecialization.karma.byEnemy[7]'),125,'stat reads preserve accumulated karma');
run("recordPassiveCycleAilmentEnd('chill',5,1000);");
const originalSpecialization = run('JSON.stringify(game.passiveSpecialization)');
run('const committedKarmaGame=game; game=JSON.parse(JSON.stringify(game));');
run("ensurePassiveSpecializationState(); recordPassiveCycleAilmentEnd('chill',5,1000);");
assert.strictEqual(run("getActivePassiveCycleBuffEffects(1001).find(effect=>effect.stat==='coldPctDmg').val"),10,'a copied state reads live buffs');
assert.deepStrictEqual(json('getActivePassiveCycleBuffEffects(7000)'),[],'the buff still expires');
assert.strictEqual(run('JSON.stringify(committedKarmaGame.passiveSpecialization)'),originalSpecialization,'a replay copy cannot expire committed buffs');
run('game=committedKarmaGame; game.passiveSpecialization={karma:{byEnemy:{7:"20.8"}}}; ensurePassiveSpecializationState();');
assert.deepStrictEqual(json('game.passiveSpecialization.karma.byEnemy'),{7:20},'a replacement is validated again');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)));');
assert.deepStrictEqual(json('game.passiveSpecialization.karma.byEnemy'),{7:20},'reload preserves the remaining history');

// A new game counts 3 hours at 30%; each step raises them, and the outside sources stop at the cap.
run('game = mergeDefaults({})');
assert.deepStrictEqual(json('[getOfflineProgressConfig(game).recognitionHours, getOfflineProgressConfig(game).baseEfficiencyRate]'), [3, 0.3]);
run(`game.season = 8; contentProgression.sync();
    game.contentProgression.inherited.push('loopTree', 'stumpStorage1');
    for (const id of ['offlineHours1', 'offlineHours2', 'offlineRate1']) if (!contentProgression.purchase(id).ok) throw new Error(id);`);
assert.deepStrictEqual(json('[getOfflineProgressConfig(game).recognitionHours, getOfflineProgressConfig(game).baseEfficiencyRate]'), [9, 0.32]);
assert.strictEqual(run('getOfflineProgressConfig(game).effectiveLimitMs'), 9 * 3600000 * 0.32);
run('game = mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.strictEqual(run('getOfflineProgressConfig(game).recognitionHours'), 9, 'bought steps survive a reload');
assert.strictEqual(run(`getOfflineProgressConfig({ ...game, atlas: { epoch: { perks: { calm: 99 } } } }).efficiencyRate <= OFFLINE_PROGRESS_EFFICIENCY_CAP`), true);

// An old save: its remnant levels become steps (efficiency's last level is now the 5th step), its stash gear comes back to the bag
// and nothing of the old system is left; a second load changes nothing.
const oldSave = {
    season: 30, loopCount: 29, inventory: [],
    contentProgression: { version: 9, highestLoop: 30, carry: 0, unlocked: [], paidCosts: {}, inherited: [] },
    offlineProgress: { version: 1, recognitionLevel: 7, efficiencyLevel: 6, stashLevel: 2, huntDirectiveUnlocked: true, stash: [{ name: 'old-stash', rarity: 'rare', slot: '반지1', baseStats: [] }], protectedOverflow: [] },
    currencies: { timeRemnant: 40 }
};
run(`game = mergeDefaults(${JSON.stringify(oldSave)})`);
assert.deepStrictEqual(json('[getOfflineProgressConfig(game).recognitionHours, getOfflineProgressConfig(game).baseEfficiencyRate]'), [24, 0.4]);
assert.strictEqual(run('getEquipmentInventoryPageCount(game)'), 7, 'loop 30 kept the 7 bag pages it had');
assert.deepStrictEqual(json("[game.offlineProgress === undefined, game.currencies.timeRemnant === undefined, [...game.inventory, ...game.equipmentTemporaryStorage].filter(item => item.name === 'old-stash').length]"), [true, true, 1]);
const loaded = run('JSON.stringify(game)');
run('game = mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.strictEqual(run('JSON.stringify(game.contentProgression)'), JSON.stringify(JSON.parse(loaded).contentProgression), 'the inheritance happens once');

// Away combat has no directive stops any more: a hunt that kills nothing still runs its whole time.
const snapshot = mergeDefaults({ loopCount: 0, inventory: [], heroSelectionInitialized: true, playerHp: 100, moveTimer: 600, moveTotalTime: 600, enemies: [], encounterPlan: [] });
const syncResult = simulateBackgroundCombat({ elapsedMs: 360000, snapshot });
assert.strictEqual(syncResult.processedMs, 360000, 'the whole away time is settled');
assert.strictEqual(syncResult.stopReason || null, null);
runtime.setTimeout = fn => setImmediate(fn);
const asyncResult = await simulateBackgroundCombatChunked({ elapsedMs: 360000, snapshot });
assert.strictEqual(asyncResult.processedMs, syncResult.processedMs);

// A recorded auto fight uses the same rules regardless of real time, UI randomness or how often it yields.
const fixture = require('./lib/replay-fixture')(123);
fixture.run('game.settings.mapCompleteAction="repeatZone"; game.playerHp=getPlayerStats().maxHp;');
const client = fixture.runtime, replay = client.GameModules.combat.replay;
const live = () => JSON.stringify([fixture.run('game'), client.captureCombatRuntime()]);
const initial = live(), random = client.Math.random;
const recording = replay.capture(90099, 59);
const source = JSON.stringify(recording);
const canonical = result => JSON.parse(JSON.stringify(result));
const expected = replay.play(recording);
assert.ok(expected.metrics.kills > 0);
assert.strictEqual(expected.processedMs, 90000);
client.Date.now = () => 1888800000000;
const stepped = replay.start(recording);
while (replay.step(stepped)) random();
assert.deepStrictEqual(canonical(replay.finish(stepped)), canonical(expected), 'one tick at a time');
const chunked = await client.simulateBackgroundCombatChunked({ ...recording, onProgress() {
    assert.strictEqual(client.Math.random, random);
    assert.strictEqual(live(), initial);
    random();
} });
assert.deepStrictEqual(canonical(chunked), canonical(expected), 'same fight after yielding');
assert.strictEqual(JSON.stringify(recording), source);
assert.strictEqual(replay.play(replay.capture(0, 0)).steps, 0);
assert.throws(() => replay.capture(10, -1), /uint32/);
await assert.rejects(client.simulateBackgroundCombatChunked({ ...recording, onProgress() { throw new Error('interrupted'); } }), /interrupted/);
assert.strictEqual(live(), initial, 'replay does not award loot or spend the live cooldowns');
assert.strictEqual(client.Math.random, random);

// The initial projectile is still flying when the first support hop would otherwise land.
const checkChainSchedule = (away) => fixture.run(`(() => {
    game.isBackgroundCalculation = ${away};
    game.actExploration = null;
    game.gridPlayer = {gx:1,gy:3};
    game.enemies = [3,4,5].map((gx,i) => ({gx,gy:3,id:i+1,hp:100}));
    GameModules.state.combat.pendingSkillStageHits = [];
    const stages = game.enemies.map((enemy,i) => ({
        kind: i ? 'supportChain' : 'primary', delayMs:i*120, damageMultiplier:1,
        ...(i && {chainFromEnemyId:i,delivery:'instantTarget'}), targets:[{enemy,mult:1}]
    }));
    const rows = queuePendingSkillStageHits(stages,{sSkill:SKILL_DB['연발 사격']},{skillName:'연발 사격',baseDelayMs:100});
    return rows.map(row=>[row.launchAt-getCombatTime(), row.at-getCombatTime()]);
})()`);
const liveTimes = checkChainSchedule(false), awayTimes = checkChainSchedule(true);
assert.ok(liveTimes[1][1]>liveTimes[0][1] && liveTimes[2][1]>liveTimes[1][1], 'chain lands after its source');
assert.deepStrictEqual(awayTimes,liveTimes, 'away projectiles keep the same chain launch and impact times');

// Away in a root boss fight: the result applies. It was refused after the whole replay, so every retry and reload failed (2026-11-03).
run("game = mergeDefaults({ season: 2, currentZoneId: 's2_boss_frost', inTicketBossFight: true, heroSelectionInitialized: true, playerHp: 100 })");
assert.strictEqual(run('shouldApplyBackgroundCombatResult(getBackgroundCombatSignature(game))'), true, 'a ticket boss fight settles');

console.log('smoke-offline-progress: ok');
}()).catch(error => { console.error(error); process.exitCode = 1; });
