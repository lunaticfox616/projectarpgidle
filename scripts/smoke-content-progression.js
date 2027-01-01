const assert = require('assert');
const vm = require('vm');
const { buildGameRuntime } = require('./lib/game-runtime');
const screenText = require('./lib/screen-text');
const runtime = buildGameRuntime();
vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '../js/content-unlock-guide.js'), 'utf8'), runtime);
const run = code => vm.runInContext(code, runtime);
const json = code => JSON.parse(run(`JSON.stringify(${code})`));
const catalog = json('CONTENT_UNLOCK_CATALOG');
const mainLoops = catalog.filter(row => !row.series && !['battleTrials','fishing','auction'].includes(row.id) && row.minLoop >= 2 && row.minLoop <= 55)
    .map(row => row.minLoop).sort((a, b) => a - b);
assert.deepEqual(mainLoops, Array.from({ length: 54 }, (_, i) => i + 2), 'one new main unlock per loop through loop 55');
const auction = catalog.find(row => row.id === 'auction');
assert.deepEqual([auction.minLoop, auction.cost, auction.after], [20, 2, 'market'], 'auction is an optional market service at loop 20');
for (const [season, paidCosts] of [[3, {craft:2, market:1}], [20, {craft:2, market:1, auction:2}]]) {
    const raw = {season, auction:{version:2}, contentProgression:{version:16, highestLoop:season, unlocked:Object.keys(paidCosts), paidCosts}};
    run(`game=mergeDefaults(${JSON.stringify(raw)})`);
    assert.deepEqual(json('game.contentProgression.paidCosts'), paidCosts);
    run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
    assert.deepEqual(json('game.contentProgression.paidCosts'), paidCosts, 'auction-preview purchases survive a second load at their original prices');
}
for (const row of catalog) {
    for (const id of [row.after, ...(row.requires || [])].filter(Boolean)) {
        assert(catalog.find(parent => parent.id === id).minLoop <= row.minLoop, row.id + ' must be reachable after its predecessors');
    }
}
run('game = mergeDefaults({})');
assert.equal(run('contentProgression.balance()'), 0);
assert(!run("contentProgression.canOpen('tab-char')"));
assert.deepEqual(json('getActRewardChoices(2).map(choice=>choice.slot)'),['반지','목걸이','허리띠']);
assert(!run("contentProgression.purchase('passiveTree').ok"));
run("awardLevelPassivePoint()");
assert.equal(run('game.passivePoints'),0);
assert(!run("contentProgression.canOpen('skill-tab-enhance')"));
assert(!run("contentProgression.canOpen('tab-unregistered-feature')"));
assert(!run("contentProgression.canOpen('tab-map')"));
run("unlockJournalEntry('act_1');contentProgression.sync()");
assert(run("contentProgression.canOpen('tab-journal')"),'first-loop players can read their earned act journal');
assert.equal(run('contentProgression.balance()'),0,'reading records requires no unlock points');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)));contentProgression.sync()');
assert(run("contentProgression.canOpen('tab-journal') && game.journalEntries.includes('act_1')"),'earned first-loop journals remain readable after loading');
run('game=mergeDefaults({})');
run('game.maxZoneId=1;contentProgression.sync()');
assert(run("contentProgression.canOpen('tab-map') && game.unlocks.map"),'discovering the next hunting area opens its map');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)));contentProgression.sync()');
assert(run("contentProgression.canOpen('tab-map') && game.unlocks.map"),'save restoration must not hide an opened map');
run('game.maxZoneId=0;contentProgression.sync()');
assert(run("contentProgression.canOpen('tab-map')"),'an existing map unlock remains available');
// Flasks were removed (2026-10-01): their ledger ids are dropped on load, like any other removed entry.
run("game=mergeDefaults({season:1,contentProgression:{version:7,highestLoop:1,inherited:['flask','flaskUtility'],automatic:['battleTrials']}})");
assert(!json('game.contentProgression.inherited').some(id=>id.startsWith('flask')),'removed flask entries are dropped from the ledger');
run("game.currentZoneId='trial_1';game.killsInZone=9;game=mergeDefaults(JSON.parse(JSON.stringify(game)))");
assert.deepEqual(json('[game.currentZoneId,game.killsInZone,game.enemies,game.encounterPlan]'),[0,0,[],[]],'loading a locked trial returns safely to the starting area');
for (const loop of [1,2,3]) {
 run(`game=mergeDefaults({});game.season=${loop};game.maxZoneId=8;game.contentProgression.automatic=['battleTrials'];contentProgression.sync()`);
 const travel=json('[game.currentZoneId,game.killsInZone,game.inTicketBossFight,game.currencies]');
 run("changeZone('trial_1')");
 assert.deepEqual(json('[game.currentZoneId,game.killsInZone,game.inTicketBossFight,game.currencies]'),travel,'locked direct trial travel must be side-effect free');
 assert(!run("contentProgression.canOpen('map-explore-trials')"),'stored automatic flags cannot bypass advancement purchase');
}
run(`game.season=6;contentProgression.sync();contentProgression.purchase('loopTree');contentProgression.purchase('trials');changeZone('trial_1')`);
assert.equal(run('game.currentZoneId'),'trial_1','purchasing advancement enables trial entry');
run('game=mergeDefaults({})');
let before = json('game');
assert(!run("contentProgression.purchase('support').ok"));
assert.deepEqual(json('game'), before);
run('game.season=2;contentProgression.sync()');
const offers = "CONTENT_UNLOCK_CATALOG.filter(def=>contentProgression.kind(def)==='paid'&&contentProgression.status(def.id).available).map(def=>def.id).sort()";
assert.deepEqual(json(offers),['passiveTree']);
assert.deepEqual(json('getActRewardChoices(2).map(choice=>choice.kind)'),['points']);
assert(run("contentProgression.purchase('passiveTree').ok && contentProgression.canOpen('tab-char')"));
assert.equal(run('contentProgression.balance()'),1);
const firstPurchase=json('game.contentProgression');
run('game.season=3;contentProgression.sync()');
assert.deepEqual(json(offers),['craft']);
assert(run("contentProgression.purchase('craft').ok"));
run('game.season=4;contentProgression.sync()');
assert.deepEqual(json(offers),['support']);
for (const loop of [3, 4, 5, 40]) {
    run(`game=mergeDefaults({});game.season=${loop};contentProgression.sync()`);
    const unspent = json('game');
    for (const id of ['craft', 'support']) {
        assert(!run(`contentProgression.status('${id}').available || contentProgression.purchase('${id}').ok`), `loop ${loop}: ${id} requires the skill tree`);
    }
    assert.deepEqual(json('game'), unspent, 'a blocked purchase spends no points and grants no reward');
    assert(run("contentProgression.purchase('passiveTree').ok"));
    assert(run("contentProgression.status('craft').available"));
    assert.equal(run("contentProgression.status('support').available"), loop >= 4);
}
for (const [owned, other] of [['craft', 'support'], ['support', 'craft']]) {
    run(`game=mergeDefaults({season:5,contentProgression:{version:16,highestLoop:5,unlocked:['${owned}'],paidCosts:{${owned}:2}}})`);
    const migrated = json('[game.contentProgression,game.currencies,game.supports]');
    run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
    assert.deepEqual(json('[game.contentProgression,game.currencies,game.supports]'), migrated);
    assert(run(`contentProgression.isUnlocked('${owned}') && game.contentProgression.paidCosts['${owned}']===2`));
    assert(!run(`contentProgression.isUnlocked('passiveTree') || contentProgression.purchase('${other}').ok`));
    assert(run(`contentProgression.purchase('passiveTree').ok && contentProgression.purchase('${other}').ok`));
}
run("game=mergeDefaults({season:5,contentProgression:{version:17,highestLoop:5,unlocked:['support']}})");
assert(!run("contentProgression.isUnlocked('support')"),'a current record without a predecessor or prior entitlement is rejected');
run("game=mergeDefaults({season:3,contentProgression:{version:17,highestLoop:3,unlocked:['passiveTree','support'],paidCosts:{passiveTree:1,support:2}}})");
const oldBranch = json('[game.contentProgression,game.currencies,game.supports]');
assert(run("contentProgression.isUnlocked('support') && contentProgression.balance()===1"));
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
assert.deepEqual(json('[game.contentProgression,game.currencies,game.supports]'),oldBranch);
{
    const paidCosts = { passiveTree:1, craft:2, fossil:1, fossilRestore:1, jewel:2 };
    const raw = { season:20, currencies:{hiveKey:5,colonyTrace:3}, contentProgression:{
        version:18, highestLoop:20, paidCosts, unlocked:Object.keys(paidCosts), automatic:['underworld'] } };
    run(`game=mergeDefaults(${JSON.stringify(raw)});contentProgression.sync()`);
    for (const id of [...Object.keys(paidCosts),'underworld']) assert(run(`contentProgression.isUnlocked('${id}')`),id);
    assert.deepEqual(json('game.contentProgression.paidCosts'),paidCosts);
    assert.deepEqual(json('[game.currencies.hiveKey,game.currencies.colonyTrace]'),[5,3]);
    assert(!run("contentProgression.canDropCurrency('hiveKey') || contentProgression.canDropCurrency('colonyTrace')"));
    const kept = json('[game.contentProgression,game.currencies]');
    run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));contentProgression.sync()');
    assert.deepEqual(json('[game.contentProgression,game.currencies]'),kept,'repeat loading neither charges nor grants a second unlock reward');
}
for (const withParent of [true, false]) {
    const bought = [...(withParent ? ['loopTree'] : []), 'offlineHours1', 'offlineHours2', 'offlineRate1'];
    run(`game=mergeDefaults({season:5,contentProgression:{version:17,highestLoop:5,unlocked:${JSON.stringify(bought)},automatic:['duel']}})`);
    assert.equal(run("contentProgression.isUnlocked('offlineRate1')"), withParent);
    assert(run("contentProgression.canOpen('map-tab-pvp')"), 'a previously opened automatic feature stays available');
    const snapshot = json('[game.contentProgression, game.currencies]');
    run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));contentProgression.sync()');
    assert.deepEqual(json('[game.contentProgression, game.currencies]'), snapshot, 'legal purchases and rejected orphan branches must both be stable after reload');
}
run(`game=mergeDefaults({});game.season=2;game.contentProgression=${JSON.stringify(firstPurchase)}`);
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert(run("contentProgression.canOpen('tab-char') && !contentProgression.purchase('passiveTree').ok"));
assert.equal(run('contentProgression.balance()'),1);
run('game=mergeDefaults({season:1,level:3,passivePoints:2,contentProgression:{version:14,highestLoop:1}})');
assert(run("contentProgression.canOpen('tab-char')"));
assert.equal(run('game.passivePoints'),2);
run('game=mergeDefaults({season:2,contentProgression:{version:14,highestLoop:2}})');
assert(run("contentProgression.canOpen('tab-char')"));
assert.equal(run('contentProgression.balance()'),2);
assert(run("contentProgression.isUnlocked('journal')"));
run('game.season=3;contentProgression.sync()');
before=json('game');
assert(!run("contentProgression.purchase('journal').ok"),'automatic content cannot spend points');
assert(!run("contentProgression.purchase('craft',game,'formlessDew').ok"));
assert.deepEqual(json('game'),before);
const budBefore=run('game.currencies.magicBud');
assert(run("contentProgression.purchase('craft').ok"));
assert.equal(run('game.currencies.magicBud'),budBefore+1);
assert.equal(run('contentProgression.balance()'),2,'the inherited skill tree costs no points');
assert(!run("contentProgression.purchase('flask').ok"),'the removed flask entry cannot be bought');
assert(!run("contentProgression.purchase('craft').ok"));
assert.equal(run('game.currencies.magicBud'),budBefore+1,'entry material is granted only once');
assert(run("contentProgression.canOpen('tab-map')"),'crafting completion and normal gear are not progression requirements');
run('game.season=4;contentProgression.sync()');
assert(!run("contentProgression.purchase('support',game,'invalid').ok"));
assert(run("contentProgression.purchase('support').ok"));
assert(run("game.supports.includes('가속')"));
before=json('game');
for(const id of ['support','craft','unknown'])assert(!run(`contentProgression.purchase('${id}').ok`));
assert.deepEqual(json('game'),before);
run('game.season=7;contentProgression.sync()');
assert(!run("contentProgression.isUnlocked('fossil')"),'reaching the stage enables a choice, not free growth');
assert(run("contentProgression.purchase('fossil').ok"));
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.equal(run('contentProgression.balance()'),7,'장비 제련 and support cost 2, 화석 제작 1');
assert(run("contentProgression.isUnlocked('fossil')"));
run('game.season=37;contentProgression.sync()');
for (const id of ['gemForge','engraving','fossilRestore','jewel','market','codex']) assert(run(`contentProgression.purchase('${id}').ok`), id);
assert(run("contentProgression.isUnlocked('hall')"),'장비 전당 opens with 고유 도감');
run("game=mergeDefaults({});game.season=6;contentProgression.sync();for(const id of ['passiveTree','craft','support','loopTree','stumpStorage1','bagPage1'])contentProgression.purchase(id)");
assert.equal(run('contentProgression.balance()'),1);
before=json('game');
assert(!run("contentProgression.purchase('trials').ok"));
assert.deepEqual(json('game'),before,'insufficient points must not grant anything or spend points');
run('game=mergeDefaults({});game.season=52;contentProgression.sync()');
// Content opens by itself, but grows from the tree: the row before it has to be open (2026-11-02).
for(const id of ['labyrinth','beehive','voidrift','duel'])assert(!run(`contentProgression.isUnlocked('${id}')`),id);
const autoBudget = run('contentProgression.balance()');
for(const id of ['passiveTree','craft','fossil','fossilRestore','jewel','support'])assert(run(`contentProgression.purchase('${id}').ok`),id);
for(const id of ['labyrinth','beehive','voidrift','duel'])assert(run(`contentProgression.isUnlocked('${id}')`),id);
assert.equal(run('contentProgression.balance()'),autoBudget-9,'the content itself takes no points');
assert(!run("contentProgression.isUnlocked('deepChaos')"));
run('game.abyssClearedDepths=[20];contentProgression.sync()');
assert(run("contentProgression.isUnlocked('deepChaos')"));
// 심화 혼돈 hangs on no unlock: from loop 11 it is the loop condition, and points only come by looping.
assert.deepEqual(json("contentProgression.parents(CONTENT_UNLOCK_CATALOG.find(def=>def.id==='deepChaos'))"),[]);
assert(!run("contentProgression.isUnlocked('chaosRealm')"),'loop alone does not satisfy a boss milestone');
run('game.chaosRealm.unlocked=true;contentProgression.sync()');
assert(!run("contentProgression.isUnlocked('chaosRealm')"),'the milestone alone does not open it before 룬 강화');
assert(run("contentProgression.purchase('gemForge').ok"));
assert(run("contentProgression.isUnlocked('chaosRealm')"));
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)));game.abyssClearedDepths=[];contentProgression.sync()');
assert(run("contentProgression.isUnlocked('deepChaos')"),'permanent opening survives reload and a fresh loop');
run('game.loopDeepPoints=20;game.seasonPoints=7');
before=json('[game.loopDeepPoints,game.loopDeepStats,game.seasonPoints,game.seasonNodes]');
run("allocateLoopDeepStat('flatHp');buySeason(Object.keys(SEASON_NODES)[0])");
assert.deepEqual(json('[game.loopDeepPoints,game.loopDeepStats,game.seasonPoints,game.seasonNodes]'),before,'locked investment keeps accumulated points');
assert(!run("contentProgression.purchase('deepTree').ok"),'requires the earlier growth branch');
assert(run("contentProgression.purchase('loopTree').ok"));
assert(run("contentProgression.purchase('trials').ok"));
run('game.maxZoneId=3;contentProgression.sync()');
assert(run("contentProgression.purchase('deepTree').ok"));
run("allocateLoopDeepStat('flatHp');buySeason(Object.keys(SEASON_NODES)[0])");
assert.equal(run('game.loopDeepPoints'),19);
assert.equal(run('game.loopDeepStats.flatHp'),1);
assert.equal(run('game.seasonPoints'),6);
// 액트 3 입장만으로는 열리지 않고 클리어 시 루프 1에서 무료로 기본 전술과 규칙이 열린다.
run('game=mergeDefaults({});game.maxZoneId=2;contentProgression.sync()');
assert(!run("contentProgression.canOpen('skill-tab-condition')"));
const tacticsBalance = run('contentProgression.balance()');
assert(!run("contentProgression.purchase('tactics').ok"));
run("unlockJournalEntry('act_3');contentUnlockUi.syncOpened()");
assert.equal(run('contentProgression.balance()'), tacticsBalance);
assert(run("game.combatTacticsUnlocked && contentProgression.canOpen('skill-tab-condition')"));
assert(!run("contentProgression.isUnlocked('craft')"), 'tactics do not require crafting');
assert(run("getConditionPatternTriggers(game,false).some(row=>row.id==='hp_below') && getConditionPatternActions(game,false).some(row=>row.id==='target_nearest')"), 'basic conditional tactics work during loop one');
assert(!run("getConditionPatternTriggers(game,false).some(row=>row.id==='elite_present')"), 'advanced requirements stay intact');
assert(!run("contentProgression.purchase('tactics').ok"), 'automatic unlock has no purchase');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert(run("game.combatTacticsUnlocked && contentProgression.canOpen('skill-tab-condition')"), 'free tactics survive reload');
run('game.season=2;game.maxZoneId=0;game.journalEntries=[];contentProgression.sync()');
assert(run("game.combatTacticsUnlocked && contentProgression.canOpen('skill-tab-condition')"), 'automatic access persists across loop progress reset');
run("game=mergeDefaults({season:1,combatTacticsUnlocked:true,settings:{combatTargetPriority:'dangerous',combatPositionMode:'keepRange'},contentProgression:{version:7,highestLoop:1,unlocked:[],inherited:[]}})");
assert(run("contentProgression.isUnlocked('tactics') && game.combatTacticsUnlocked"), 'former act-3 tactics remain usable without a second purchase');
assert.deepEqual(json('[game.settings.combatTargetPriority,game.settings.combatPositionMode]'), ['dangerous','keepRange']);
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.equal(json('game.contentProgression.inherited').filter(id=>id==='tactics').length, 1, 'migration is idempotent');
run("game=mergeDefaults({season:3,maxZoneId:4,journalEntries:['act_3'],contentProgression:{version:8,highestLoop:3,unlocked:[],inherited:[]}})");
assert(run('game.combatTacticsUnlocked'), 'act-three completion also opens tactics in current saves');
run("game=mergeDefaults({season:2,contentProgression:{version:8,highestLoop:2,unlocked:['craft','tactics'],paidCosts:{craft:1,tactics:1},inherited:[]}})");
assert(run("game.combatTacticsUnlocked && contentProgression.isUnlocked('craft')"), 'previous paid tactics remain available');
assert.equal(run('contentProgression.balance()'), 4, 'one-point tactics and crafting come back (crafting is an NPC unlock now); the 4 points loop 2 gave then stay');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.equal(run('contentProgression.balance()'), 4, 'refund is idempotent');
run("game=mergeDefaults({season:3,combatTacticsUnlocked:true,skillAutoRules:[{triggerType:'boss_warning',actionType:'condition_gem',skillName:'긴급 회피'},{triggerType:'hp_below',skillName:'철의 맹세'},{triggerType:'hp_below',triggerValue:30,actionType:'return_town',enabled:true}]})");
assert.deepEqual(json('game.skillAutoRules.map(rule=>rule.actionType)'),['return_town'],'old condition gem rules go, tactic rules stay');
// 'bounty'(삭제된 보물사냥)는 저장에 남아 있어도 무시된다.
run("game=mergeDefaults({season:4,contentProgression:{version:3,highestLoop:4,unlocked:['support','bounty','labyrinth'],inherited:[]}})");
assert(!json('[...game.contentProgression.unlocked,...game.contentProgression.inherited]').includes('bounty'),'removed content ids are dropped on load');
assert(run("contentProgression.isUnlocked('gemForge')"));
assert.equal(run('contentProgression.balance()'),10,'free combat refunds old costs; prior bundled growth stays open');
const migrated=json('game.contentProgression');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.contentProgression'),migrated);
run("game=mergeDefaults({season:2,contentProgression:{version:3,highestLoop:2,unlocked:['trials'],inherited:[]}})");
assert(run("contentProgression.isUnlocked('trials')"));
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert(run("contentProgression.isUnlocked('trials')"),'old paid opening persists despite a new predecessor and later stage');
assert.equal(run('contentProgression.balance()'),3);
run("game=mergeDefaults({season:3,contentProgression:{version:5,highestLoop:Infinity,inherited:['unknown'],unlocked:['fossil','support','support','unknown','craft','research']}})");
assert.deepEqual(json('game.contentProgression.unlocked'),['fossil','support','craft'],'a purchase from before the tree stays whatever its new prerequisites are');
run("game=mergeDefaults({season:2,contentProgression:{version:4,highestLoop:2,inherited:[],unlocked:['support']}})");
assert(run("contentProgression.isUnlocked('support') && contentProgression.isUnlocked('craft')"),'previous branch owners keep their access and inherit the new entry');
const previousLedger=json('game.contentProgression'), previousBud=run('game.currencies.magicBud');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.contentProgression'),previousLedger);
assert.equal(run('game.currencies.magicBud'),previousBud,'migration never replays the entry reward');
run("game=mergeDefaults({season:4,contentProgression:{version:5,highestLoop:4,unlocked:['craft','support','research']}})");
assert.deepEqual(json('game.contentProgression.paidCosts'),{craft:0,support:1},'existing purchases keep their actual old prices; NPC unlocks cost nothing');
assert.equal(run('contentProgression.balance()'),10,'previously reached loops receive the income');
run('game.season=8;contentProgression.sync()');
assert(run("contentProgression.purchase('gemForge').ok"));
assert.equal(run('game.contentProgression.paidCosts.gemForge'),2);
const pricedLedger=json('game.contentProgression');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.contentProgression'),pricedLedger,'new and grandfathered prices survive repeated loading');
run("game=mergeDefaults({season:2,contentProgression:{version:6,highestLoop:2,unlocked:['craft','support','flask'],paidCosts:{craft:-1,support:Infinity,flask:'0'}}})");
assert.deepEqual(json('game.contentProgression.unlocked'),['craft','support']);
assert.deepEqual(json('game.contentProgression.paidCosts'),{craft:0,support:2},'invalid prices fall back to the catalog price, NPC unlocks take none and removed entries go');
run("game=mergeDefaults({contentProgression:null})");
assert.equal(run('contentProgression.balance()'),0);
assert(!run("contentProgression.isUnlocked('craft')"));
run("game=mergeDefaults({season:4,conditionGemUnlocked:true,conditionGemPool:['긴급 회피'],conditionGemLevels:{'긴급 회피':3},contentProgression:{version:2,highestLoop:4,unlocked:['condition','research','gemForge'],inherited:[]}})");
assert(!json('[...game.contentProgression.unlocked,...game.contentProgression.inherited]').includes('condition'),'the removed condition gem entry is dropped, so its points come back');
assert.deepEqual(json("['conditionGemUnlocked','conditionGemPool','conditionGemLevels'].filter(key=>key in game)"),[],'condition gem progress is removed without compensation');
run('const legacy=JSON.parse(JSON.stringify(game));delete legacy.contentProgression;game=mergeDefaults(legacy)');
assert(run("contentProgression.isUnlocked('craft')"));
for(const def of runtime.CONTENT_UNLOCK_CATALOG){
 const seen=new Set();let row=def;
 while(row){assert(!seen.has(row.id),'acyclic prerequisites');seen.add(row.id);row=runtime.CONTENT_UNLOCK_CATALOG.find(candidate=>candidate.id===row.after);}
 const kind=runtime.contentProgression.kind(def);
 assert(['paid','auto'].includes(kind) && !def.npc,`${def.id}: no unlock comes from an NPC`);
 if(def.minLoop>1&&!def.after)assert(['loopTree','passiveTree','deepChaos'].includes(def.id),`${def.id}: every board row grows from a root`);
 // World progress must not stand in the way of the rows behind it (재능 and 코어 stay leaves).
 if(['talent','cube'].includes(def.id))assert(!runtime.CONTENT_UNLOCK_CATALOG.some(row=>runtime.contentProgression.parents(row).includes(def.id)),`${def.id}: nothing waits behind it`);
}
// Locked loot must not leak through boss rewards or offline's shared combat functions.
runtime.Math = Object.create(Math);
runtime.Math.random = () => 0;
run("game=mergeDefaults({});game.season=4;game.currentZoneId=1;game.level=13;contentProgression.sync();contentProgression.purchase('passiveTree')");
assert.equal(run("awardCurrency('bossCore',1,'drop')"),0);
assert.equal(run('game.currencies.bossCore'),0);
assert(json('getCurrencyDrops({isBoss:true})').every(([key])=>!['magicBud','sapBud','goldenRule','bossCore'].includes(key)));
assert(run("contentProgression.canDropCurrency('chaosKey') && contentProgression.canDropCurrency('coreKey')"),'world prerequisite keys remain obtainable');
assert(run("contentProgression.purchase('craft').ok"));
assert.equal(run('game.currencies.magicBud'),1,'first crafting material still arrives exactly once');
assert(json('getCurrencyDrops({isBoss:true})').some(([key])=>key==='magicBud'));
assert(!run("contentProgression.canDropCurrency('fossil')"));
assert(!run("contentProgression.canDropCurrency('sealShard')"));
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
run("game.season=6;contentProgression.sync();contentProgression.purchase('support')");
// An explicit reward/refund is not a monster drop and cannot be silently destroyed.
assert.equal(run("awardCurrency('sealShard',2)"),2);
assert(!run("contentProgression.isUnlocked('talisman')"));
assert.equal(run("talismans.unseal('sealShard').ok"),false,'shards alone do not open talisman unsealing');
assert.equal(run('game.currencies.sealShard'),2,'a refused unseal keeps the shards');
run('game.underworldProgress.highestFloor=11');
assert(!run('coreItems.canDrop()'),'world progress alone cannot drop a locked core');
run("game.contentProgression.inherited.push('cube')");
assert(run('coreItems.canDrop()'));
// Exercise the real loop transition: UI descriptions distinguish access from possessions.
run(`game=mergeDefaults({}); game.season=25; contentProgression.sync();
    contentProgression.purchase('passiveTree');
    contentProgression.purchase('craft');
    game.contentProgression.inherited.push('talisman');
    // 2 points a loop: with the 강화 steps and the later rows owned, loop 25 funds the rest of the catalog
    game.contentProgression.inherited.push(...CONTENT_UNLOCK_CATALOG.filter(def=>def.series||def.since===CONTENT_UNLOCK_TREE_VERSION).map(def=>def.id));
    game.currencies.bossCore=7; game.currencies.skyEssence=8;
    game.currencies.runeShard=10; game.currencies.underCopper=11; game.currencies.enchantedHoney=12;
    game.currencies.voidChisel=13; game.currencies.colonyShard=14;
    game.gemData['이중 베기']=normalizeGemRecord({level:5,bossCoreLevel:3,skyCoreLevel:2});
    game.skyGemEnhancements={'이중 베기':['sky_force']};
    game.beehive.unlockedPermanent=true; game.beehive.cleared=true;
    game.voidRift.breachClears=3; game.voidRift.grandBreachUnlock=true;
    game.underworldRunes.obtainedRunes=[1]; game.underworldRunes.unlockedSlots=1;
    game.underworldRunes.enhanceLvByNo={1:2}; game.underworldRunes.equippedRunes[0]=1;
    game.timeRift={pressure:2,fusionCount:3,altarUnique:{id:'altar-kept'},altarRare:null};
    game.skyTower.unlocked=true; game.skyTower.condensedPower=7; game.skyTower.gemBoosts={'이중 베기':2};
    Object.assign(game.skyTower,{currentFloor:24,highestFloor:25,clearedFloors:[24]});
    game.skyTower.lastResult={season:25,floor:24,kind:'first',condensedPower:13};
    game.settings.postLoopMapCompleteAction='nextZone';
    game.ocean.fishStock={[OCEAN_STATE_FISH_KEYS[0]]:4}; game.ocean.fishCaughtTotal={[OCEAN_STATE_FISH_KEYS[0]]:8}; game.ocean.reefInstalled=2;
    game.colony.wave=7; game.colony.wardInventory=[{id:'ward-reset'}];
    game.talentCards={hero1__warrior:{level:3,score:45,count:2}};
    game.bloomedClassThisLoop='warrior'; game.bloomedTalentThisLoop='hero1'; game.ascendPoints=3;
    game.skillAutoRules=[{id:'keep',enabled:true,priority:1,triggerType:'hp_below',triggerValue:30,actionType:'return_town'}];
`);
const permanentBefore=json('[game.beehive.cleared,game.voidRift.breachClears,game.underworldRunes,game.talentCards,game.skillAutoRules]');
const pointsBefore=run('contentProgression.balance()');
run('triggerSeasonReset()');
assert.equal(run('game.season'),26);
assert.equal(run('contentProgression.balance()'),pointsBefore, 'fully funded growth stops awarding excess points');
assert(run("contentProgression.isUnlocked('craft')"));
assert.deepEqual(json('[game.beehive.cleared,game.voidRift.breachClears,game.underworldRunes,game.talentCards,game.skillAutoRules]'),permanentBefore);
assert.equal(run('game.voidRift.grandBreachUnlock'),false,'an open grand breach closes at the loop (user decision 2026-10-20)');
assert.deepEqual(json("['bossCore','skyEssence','runeShard','underCopper','enchantedHoney','voidChisel','colonyShard'].map(key=>game.currencies[key])"),Array(7).fill(0));
assert(!run("game.gemData['이중 베기']"));
assert.deepEqual(json('game.skyGemEnhancements'),{});
assert.deepEqual(json('[game.timeRift.pressure,game.timeRift.fusionCount,game.timeRift.altarUnique,game.timeRift.altarOpen]'),[2,3,null,false],'the altar empties at the loop (user decision 2026-10-20)');
assert.deepEqual(json("[game.skyTower.condensedPower,game.skyTower.gemBoosts['이중 베기']]"),[7,2]);
assert.deepEqual(json('[getSkyTowerRemainingClears(),game.skyTower.currentFloor]'),[2,25],'the new loop keeps the missed climb and offers the next floor');
assert.equal(run('game.skyTower.lastResult'),null,'a new loop clears the display receipt while preserving permanent sky growth');
assert.equal(run('game.ocean.reefInstalled'),2);
assert.deepEqual(json('[game.ocean.fishStock[OCEAN_STATE_FISH_KEYS[0]],game.ocean.fishCaughtTotal[OCEAN_STATE_FISH_KEYS[0]]]'),[4,8]);
assert.equal(run('game.colony.wave'),run('defaultGame.colony.wave'));
assert.deepEqual(json('game.colony.wardInventory'),[]);
assert.deepEqual(json('[game.bloomedClassThisLoop,game.bloomedTalentThisLoop,game.ascendPoints]'),[null,null,0]);
// New choices split meaningful access; old owners retain the former bundle for free.
run(`game=mergeDefaults({});game.season=8;contentProgression.sync();
    contentProgression.purchase('passiveTree');contentProgression.purchase('support');contentProgression.purchase('gemForge');
    game.skills=['이중 베기'];game.activeSkill='이중 베기';game.gemEnhanceTargetSkill='이중 베기';
    game.gemData['이중 베기']=normalizeGemRecord({});game.currencies.skyEssence=20;game.currencies.bossCore=20;
    game.skyGemEnhancements={'이중 베기':['sky_fury']};`);
assert.equal(run('contentProgression.balance()'),9);
assert(!run("contentProgression.isUnlocked('engraving')"));
before=json('[game.gemData,game.skyGemEnhancements,game.currencies]');
assert.deepEqual(json("getSkyEnhancementForSkill('이중 베기')"),[]);
for (const expression of ["applySkyGemEnhancementToActive('sky_swiftness')",'upgradeSkyEngraveCap()',
    'selectGemEngraveSlot(1)',"removeSkyGemEnhancementFromActive('sky_fury',0)"]) assert(!run(expression));
assert.deepEqual(json('[game.gemData,game.skyGemEnhancements,game.currencies]'),before);
run("gemCoreForge.attempt('이중 베기')");
assert.equal(run("game.gemData['이중 베기'].enhanceLevel"),1,'the first step never fails');
run('game.season=37;contentProgression.sync()');
assert(run("contentProgression.purchase('engraving').ok"));
assert.deepEqual(json("getSkyEnhancementForSkill('이중 베기')"),['sky_fury']);
assert(run("applySkyGemEnhancementToActive('sky_swiftness',0)"));
assert(run('upgradeSkyEngraveCap()'));
// 2026-11-06 moved 룬 각인 from loop 4 to 6 (nine more rows moved too): a save that bought it before keeps it on every load (장부 14).
const earlyEngraving=unlocked=>`game=mergeDefaults({});game.season=5;game.contentProgression={version:${unlocked},highestLoop:5,carry:0,paceCarry:0,graftFloor:0,
    unlocked:['support','gemForge','engraving'],paidCosts:{support:2,gemForge:2,engraving:2},inherited:[],grandfathered:[],automatic:[]};
    game.skyGemEnhancements={'이중 베기':['sky_fury']};game=mergeDefaults(JSON.parse(JSON.stringify(game)));`;
run(earlyEngraving(13));
assert(run("contentProgression.isUnlocked('engraving')"),'a purchase made before its row moved to a later loop survives the load');
assert.equal(run('contentProgression.balance()'),2,'and still counts as spent');
assert.deepEqual(json("getSkyEnhancementForSkill('이중 베기')"),['sky_fury']);
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert(run("contentProgression.isUnlocked('engraving')"),'the second load keeps it too');
run(earlyEngraving('CONTENT_UNLOCK_RECORD_VERSION'));
assert(!run("contentProgression.isUnlocked('engraving')"),'a record written under the moved loops cannot hold a purchase below them');
run(`game=mergeDefaults({});game.season=4;
    game.contentProgression={version:6,highestLoop:4,unlocked:['craft','flask'],paidCosts:{craft:1,flask:1},
        inherited:['support','research','gemForge'],grandfathered:[],automatic:[]};
    game=mergeDefaults(JSON.parse(JSON.stringify(game)));`);
assert(run("contentProgression.isUnlocked('engraving')"));
assert.equal(run('contentProgression.balance()'),11,'the paid flask entry is gone and 장비 제련 is an NPC unlock, so their points come back');
before=json('game.contentProgression');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.contentProgression'),before,'split migration is idempotent and never charges owners again');
for (const id of ['timerift','colony','beehive','voidrift']) {
    assert.equal(run(`CONTENT_UNLOCK_CATALOG.find(def=>def.id==='${id}').cost`),0);
}
// Point cap includes future gated choices and preserves the historical purchase ledger.
run('game=mergeDefaults({})');
const totalCost=run('CONTENT_UNLOCK_CATALOG.reduce((sum,def)=>sum+def.cost,0)');
assert.deepEqual(json('contentProgression.points()'),{balance:0,remaining:totalCost,nextAward:runtime.CONTENT_UNLOCK_POINT_AWARDS.perLoop,complete:false});
// The first loop whose points cover the whole catalog (it moves when a row is added: 공허 소켓 2026-11-06).
run(`game.season=${1+Math.ceil(totalCost/runtime.CONTENT_UNLOCK_POINT_AWARDS.perLoop)};contentProgression.sync()`);
assert.equal(run('contentProgression.balance()'),totalCost);
assert(!run("contentProgression.status('beyond').available"),'future loop gates remain enforced after funding');
before=json('game');
assert.equal(run('contentProgression.points().nextAward'),0);
assert.deepEqual(json('game'),before,'reading the budget never mutates state');
run("game.season=50;contentProgression.sync();for(const id of ['passiveTree','craft','fossil','fossilRestore','craftSimulator'])contentProgression.purchase(id)");
assert.equal(run('contentProgression.balance()'),totalCost-6);
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.equal(run('contentProgression.balance()'),totalCost-6);
assert.deepEqual(json('[game.contentProgression.paidCosts.craft,game.contentProgression.paidCosts.craftSimulator]'),[2,1]);

// A one-point final gap awards only one; inherited access and other resources survive completion.
run(`game=mergeDefaults({});
    game.contentProgression.inherited=CONTENT_UNLOCK_CATALOG.filter(def=>contentProgression.kind(def)!=='auto'&&def.id!=='craftSimulator').map(def=>def.id);
    game.seasonPoints=7;game.currencies.magicBud=9;`);
assert.deepEqual(json('contentProgression.points()'),{balance:0,remaining:1,nextAward:1,complete:false});
const loopSummary = () => screenText(run('loopSettlementUi.summaryHtml()'));
assert(loopSummary().includes('해금 포인트 +1'));
assert(run("getNextMajorContentUnlock(game).description.includes('1점')"));
run('game.season=27;contentProgression.sync()');
assert.equal(run('contentProgression.balance()'),1);
assert.equal(run('contentProgression.points().nextAward'),0);
assert(run("contentProgression.purchase('craftSimulator').ok"));
assert.deepEqual(json('contentProgression.points()'),{balance:0,remaining:0,nextAward:0,complete:true});
assert.equal(run('getNextMajorContentUnlock(game)'),null);
assert(loopSummary().includes('전체 해금 완료'));
assert(!loopSummary().includes('해금 포인트 +'));
assert(!run("contentProgression.isUnlocked('cosmos')"),'automatic world progress is independent of paid completion');
const ownedBefore=json('game.contentProgression.inherited');
const resourcesBefore=json('[game.currencies.magicBud,game.currencies.goldenRule,game.seasonPoints]');
run('game.season=50;contentProgression.sync();game=mergeDefaults(JSON.parse(JSON.stringify(game)));contentProgression.sync()');
assert.equal(run('contentProgression.balance()'),0);
assert.deepEqual(json('game.contentProgression.inherited'),ownedBefore);
assert.deepEqual(json('[game.currencies.magicBud,game.currencies.goldenRule,game.seasonPoints]'),resourcesBefore);
assert(run("CONTENT_UNLOCK_CATALOG.filter(def=>contentProgression.kind(def)!=='auto').every(def=>contentProgression.isUnlocked(def.id))"));
before=json('game');
assert(!run("contentProgression.purchase('craftSimulator').ok"));
assert(!run("contentProgression.purchase('craft').ok"));
assert.deepEqual(json('game'),before,'completed purchases cannot replay entry rewards');
run("game=mergeDefaults({season:4,bountyHunt:{version:5,remaining:0,pending:{id:'x',status:'reward',offerIds:[]},completed:3}})");
assert.equal(run("'bountyHunt' in game"),false,'removed treasure-hunt state is discarded without a reward');
// 루프 2의 첫 투자와 루프 3에서 다음 갈래를 살 포인트가 모자라는 상태.
// 목표는 고를 수 없는 선택을 재촉하지 않고 다음 해금까지 남은 점수를 센다(2026-10-04 사용자 보고).
run('game=mergeDefaults({});game.season=2;game.contentProgression.inherited=[];contentProgression.sync()');
assert.equal(run('contentProgression.balance()'),2);
assert.deepEqual(json('[getNextMajorContentUnlock(game).id,getNextMajorContentUnlock(game).actionTabId]'),['content-choice','tab-unlocks']);
assert.equal(run('getNextMajorContentUnlock(game).requirements[0].met'),true);
assert(run("contentProgression.purchase('passiveTree').ok"));
assert.equal(run('contentProgression.cheapestOpen(game)'),null);
run("game.season=6;contentProgression.sync();for(const id of ['craft','support','loopTree','stumpStorage1','bagPage1'])contentProgression.purchase(id)");
assert.equal(run('contentProgression.cheapestOpen(game).cost'),2);
const waiting=json('getNextMajorContentUnlock(game)');
assert.deepEqual(waiting.requirements[0],{label:'해금 포인트',met:false,current:1,target:2},'the next unlock waits for points');
run('game.season=7;contentProgression.sync()');
assert.equal(run('getNextMajorContentUnlock(game).requirements[0].met'),true,'the next loop makes the choice actionable again');
// 2026-10-21 NPC 해금 분리: 이전 표(루프 2~5에 4, 4, 3, 3)로 받은 포인트는 남고(carry) NPC 해금에 낸 포인트는 돌아온다. 불러오기가
// 산 해금을 빼거나 넘친 포인트(그루터기 함 접붙이기 점수)를 줄이지 않는다.
const catalogRow=id=>runtime.CONTENT_UNLOCK_CATALOG.find(def=>def.id===id);
// 강화 steps (2026-10-25) did not exist in these saves.
const formerGifts=['craft','fossil','fossilRestore','codex','advancedSpores'];
const growthIds=[...formerGifts,...runtime.CONTENT_UNLOCK_CATALOG.filter(def=>runtime.contentProgression.kind(def)!=='auto'&&!def.series&&!def.since).map(def=>def.id)];
const boughtBy12=['craft','fossil','fossilRestore','codex','advancedSpores','support','gemForge','engraving','loopTree','trials','jewel','talisman','craftSimulator','deepTree'];
const oldPrices=Object.fromEntries(boughtBy12.map(id=>[id,formerGifts.includes(id)?1:catalogRow(id).cost]));
const oldSave={season:12,contentProgression:{version:8,highestLoop:12,unlocked:boughtBy12,paidCosts:oldPrices,inherited:[]}};
assert.equal(run(`contentProgression.overflow(${JSON.stringify(oldSave)})`),run(`contentProgression.overflow(mergeDefaults(${JSON.stringify(oldSave)}))`),'the stump box reads the same overflow from the saved and the loaded ledger');
run(`game=mergeDefaults(${JSON.stringify(oldSave)})`);
assert.deepEqual(json('game.contentProgression.unlocked'),boughtBy12,'every unlock bought under the earlier table survives loading');
assert.equal(run('game.contentProgression.carry'),7);
assert.equal(run("Object.values(game.contentProgression.paidCosts).reduce((a,b)=>a+b,0)"),17,'NPC unlocks bought for points are refunded');
assert.equal(run('contentProgression.balance()'),12,'loop 12: 22 points from the awards and 7 carried, 17 paid; the 강화 steps, 재능, 룬 각성 and 코어 can take them');
const carried=json('game.contentProgression');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.contentProgression'),carried,'the carry is fixed once and never applied twice');
const giftedAll=growthIds;
const giftedSave={season:20,contentProgression:{version:8,highestLoop:20,unlocked:giftedAll,paidCosts:Object.fromEntries(giftedAll.map(id=>[id,0])),inherited:[]}};
assert.equal(run(`contentProgression.overflow(mergeDefaults(${JSON.stringify(giftedSave)}))`),44,'a save that took its unlocks from NPCs keeps every overflow point the earlier table gave');
// 2026-11-02 트리(장부 11): 트리 전 저장은 잃는 것이 없다. 그 루프까지 열렸던 줄은 물려받고, 콘텐츠는 앞 해금을 따지지 않으며, 넘치던 점수는 그대로 남는다.
const treeSave={season:40,maxZoneId:9,contentProgression:{version:10,highestLoop:40,carry:0,graftFloor:0,paceCarry:0,unlocked:['support','loopTree','offlineHours1'],paidCosts:{support:2,loopTree:2,offlineHours1:1},inherited:[],automatic:['market','labyrinth','hall'],grandfathered:[]}};
const treeOverflow=run(`contentProgression.overflow(${JSON.stringify(treeSave)})`);
run(`game=mergeDefaults(${JSON.stringify(treeSave)})`);
assert.equal(run('game.contentProgression.version'),runtime.CONTENT_UNLOCK_RECORD_VERSION);
for(const id of ['craft','market','codex','fossil','memoryDungeon','regionAffix','emberField','sapWound','bossVariant','ringRoute','garden','nursery','rootMemory','graft','stumpSeal1','stumpSeal3','stumpQuality1','knitting'])assert(run(`contentProgression.isUnlocked('${id}')`),`${id} was open at loop 40 and stays open for free`);
for(const id of ['memoryDeep','ancientSeed','stumpSeal4','stumpQuality2','oilSecond','roomOne'])assert(!run(`contentProgression.isUnlocked('${id}')`),`${id} waits for its own loop`);
assert(run("contentProgression.isUnlocked('labyrinth')&&contentProgression.isUnlocked('hall')&&contentProgression.isUnlocked('ocean')&&contentProgression.isUnlocked('colony')"),'content that opened by loop stays open without the rows before it');
assert(run('contentProgression.overflow(game)')>=treeOverflow,'new prices never shrink the graft points a save had');
assert(run("contentProgression.holds('stumpSeal3',game)&&!contentProgression.holds('stumpSeal4',game)"));
const treeLedger=json('game.contentProgression');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.contentProgression'),treeLedger,'the move to the tree happens once');
// 불러오는 중(장부 복원 전) 그루터기 함과 아틀라스가 읽는 값: 옛 기록은 그때 규칙(루프)대로 본다. 봉인 칸과 품질이 깎이면 안 된다.
assert(run(`contentProgression.holds('stumpSeal3',${JSON.stringify(treeSave)})&&!contentProgression.holds('stumpSeal4',${JSON.stringify(treeSave)})`),'a saved record before the tree reads by loop');
assert(run("contentProgression.holds('memoryDungeon',{season:21})&&!contentProgression.holds('memoryDungeon',{season:20})"),'no ledger reads by loop');
// 새 게임은 나무를 따른다: 루프가 닿아도 앞 해금과 값이 있어야 열린다. 저장해도 그대로다.
run('game=mergeDefaults({});game.season=40;contentProgression.sync()');
assert.equal(run('game.contentProgression.looseContent'),false);
for(const id of ['craft','memoryDungeon','stumpSeal1','labyrinth','ocean'])assert(!run(`contentProgression.isUnlocked('${id}')`),`${id} waits for the tree in a new game`);
assert(!run("contentProgression.holds('stumpSeal1',game)"),'reaching the loop alone buys nothing');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.equal(run('game.contentProgression.looseContent'),false,'loading a new-game save does not loosen it');
assert(!run("contentProgression.isUnlocked('craft')"));
// 루프 포인트 알림(js/goal-system.js)은 지금 살 노드가 있을 때만 뜬다: 다음 고리가 루프 5를 기다리거나 루프 패시브가 잠겨 있으면 조용하다.
run("game=mergeDefaults({});game.season=3;game.contentProgression.inherited=['craft','loopTree'];contentProgression.sync();game.seasonPoints=1");
assert.equal(run('hasSpendableSeasonPoint()'),true);
run('game.seasonNodes=SEASON_NODE_ROWS.slice(0,4).flat()');
assert.equal(run('hasSpendableSeasonPoint()'),false,'the next ring waits for loop 5');
run('game.season=5');
assert.equal(run('hasSpendableSeasonPoint()'),true);
run("game.contentProgression.inherited=['craft'];contentProgression.sync()");
assert.equal(run('hasSpendableSeasonPoint()'),false,'points saved before the loop passive opens are not a goal');
// The simulator is a separate permanent purchase; reaching a loop or loading an old save never grants it.
run('game=mergeDefaults({});contentProgression.sync()');
assert(!run("contentProgression.isUnlocked('craftSimulator')"));
run("game.season=11;contentProgression.sync();for(const id of ['passiveTree','craft','fossil'])contentProgression.purchase(id)");
before=json('game');
assert(!run("contentProgression.purchase('craftSimulator').ok"));
assert.deepEqual(json('game'),before,'early simulator purchase spends nothing');
run('game.season=12;contentProgression.sync()');
assert(run("contentProgression.status('craftSimulator').available"));
assert(!run("contentProgression.isUnlocked('craftSimulator')"),'loop twelve offers a choice, not automatic access');
const simulatorPoints=run('contentProgression.balance()');
assert(run("contentProgression.purchase('craftSimulator').ok"));
assert.equal(run('contentProgression.balance()'),simulatorPoints-1);
before=json('game');
assert(!run("contentProgression.purchase('craftSimulator').ok"));
assert.deepEqual(json('game'),before,'duplicate unlock spends nothing');
run('game.season=28;game=mergeDefaults(JSON.parse(JSON.stringify(game)));contentProgression.sync()');
assert(run("contentProgression.isUnlocked('craftSimulator')"),'purchase survives a new loop and reload');
assert.equal(run('game.contentProgression.paidCosts.craftSimulator'),1);
run('game=mergeDefaults({});game.season=27;contentProgression.sync()');
before=json('game');
assert(!run("contentProgression.purchase('craftSimulator').ok"),'crafting must be unlocked first');
assert.deepEqual(json('game'),before);
for(const saved of [{season:20},{season:20,contentProgression:{version:8,highestLoop:20,unlocked:['craft'],paidCosts:{craft:1}}}]){
    run(`game=mergeDefaults(${JSON.stringify(saved)});contentProgression.sync()`);
    assert(run("contentProgression.isUnlocked('craft')"));
    assert(!run("contentProgression.isUnlocked('craftSimulator')"),'old crafting access does not inherit the new simulator purchase');
}
// Memory leaves: one discovery, one journal bonus, no repeat currency exchange; old saves and loop resets preserve discoveries.
{
    run("game=mergeDefaults({season:40,level:100,atlas:{unlocked:true,leaves:{counts:{roots_spring:15},woven:{roots_hive:2}}}})");
    assert.deepEqual(json('game.atlas.leaves.seen').sort(),['roots_hive','roots_spring']);
    assert.equal(run("game.journalBonuses.filter(b=>b.entryId.startsWith('memory_leaf_')).length"),2);
    const held=json('({leaves:game.atlas.leaves,bonuses:game.journalBonuses,currencies:game.currencies})');
    run("memoryLeaves.receive(game,'roots_spring');game=mergeDefaults(JSON.parse(JSON.stringify(game)))");
    assert.deepEqual(json('({leaves:game.atlas.leaves,bonuses:game.journalBonuses,currencies:game.currencies})'),held);
    run("game.season++;atlas.onLoopReset(game);game=mergeDefaults(JSON.parse(JSON.stringify(game)))");
    assert.deepEqual(json('game.atlas.leaves'),held.leaves);
    assert.equal(run("game.journalBonuses.filter(b=>b.entryId.startsWith('memory_leaf_')).length"),2);
    run("actExplorationState.groundLoot.dropLeaf(game,{gx:1,gy:1},'map_maker');game=mergeDefaults(JSON.parse(JSON.stringify(game)))");
    assert(!run("game.atlas.leaves.seen.includes('map_maker')"),'a saved floor leaf does not unlock its journal');
    run("collectExplorationFloorLoot(actExplorationState.groundLoot.takeNear(game.knitting.fieldDrops,{gx:1,gy:1},game.knitting.fieldDrops.groundLoot[0].dropAt+1000,0))");
    assert(run("game.atlas.leaves.seen.includes('map_maker')"),'picking up the saved leaf unlocks its journal');
    run("game.atlas.leaves.seen=MEMORY_LEAVES.list.map(r=>r.id)");
    assert.equal(run("memoryLeaves.rollKill(game,{type:'atlasMap'},{isBoss:true},()=>{throw Error('all discovered')})"),null);
}
// Knitting (2026-10-22): a loop-40 floor no saved unlock record can bypass, the 165-kind catalogue, value weights without learning or
// once guarantees, home over rank bonus, internal unique weights, fixed homes, every exchange per class, save/loop, floor and offline.
{
const row = id => json(`knitting.row(${JSON.stringify(id)})`);
const fresh = season => run(`game=mergeDefaults({season:${season},maxZoneId:9,selectedClassId:'warrior'});
    game.contentProgression.unlocked=['craft','knitting'];game.contentProgression.looseContent=true;contentProgression.sync()`);
// Unlock floor: bought, and no earlier than loop 40.
fresh(39);
assert(!run("contentProgression.isUnlocked('knitting')"), 'loop 39 is closed');
run('game.season=40;contentProgression.sync()');
assert(run("contentProgression.isUnlocked('knitting')"), 'loop 40 opens once it is bought');
// Older saves: every kind of unlock record is held back; collection data stays untouched.
const held = { season: 5, counts: { 'first-row': 2 }, seen: ['first-row', 'ruby-stitch'], knitted: { 'first-row': 1 }, once: [] };
run(`game=mergeDefaults({season:5,maxZoneId:9,selectedClassId:'warrior',knitting:${JSON.stringify(held)}});
    Object.assign(game.contentProgression,{unlocked:['craft','knitting'],inherited:['knitting'],automatic:['knitting'],legacy:true});`);
assert(!run("contentProgression.isUnlocked('knitting')"), 'unlocked, inherited, automatic and legacy records stay closed before loop 40');
assert.equal(run("knitting.rollKill(game,{type:'act',id:9},{isBoss:true,level:game.level},()=>0)"), null, 'no thread drops before the floor');
assert.equal(json("knittingRewards.knit('first-row')").ok, false, 'no exchange before the floor');
run(`game.contentProgression=contentProgression.restore({version:9,highestLoop:5,unlocked:['craft','knitting'],inherited:['knitting'],automatic:['knitting']},game,true)`);
assert(!run("contentProgression.isUnlocked('knitting')"), 'the save boundary does not reopen it');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('game.knitting.counts'), held.counts, "this loop's stock survives a reload while closed");
assert.deepEqual(json('game.knitting.knitted'), held.knitted);
assert.deepEqual(json('game.knitting.seen').sort(), held.seen.slice().sort());
// Catalogue: 165 kinds, real IDs and unlock links, named-unique grades, 60 home zones (10 acts, the 50 chart maps) with 1-4 kinds each.
assert.deepEqual(json('knittingRewards.catalogProblems()'), [], 'ids, names, grades, sets, sources, unlock links, rewards, unique grades and homes');
assert.equal(run('KNITTING.list.length'), 165);
assert(run('KNITTING.rankBonus < KNITTING.homeBonus'), 'a home outranks a rank-only bonus');
const homeCounts = json(`[...Array.from({length:10},(_,i)=>'act:'+i),...atlas.nodes.filter(n=>n.kind==='map').map(n=>'node:'+n.id)]
    .map(key=>[key,KNITTING.list.filter(row=>(row.homes||[]).includes(key)).length])`);
assert.equal(homeCounts.length, 60);
homeCounts.forEach(([key, n]) => assert(n >= 1 && n <= 4, `${key}: ${n}`));

assert(row('echo-weft').unlocks.includes('gemForge') && row('primal-dust').unlocks.includes('fossil'), 'currency unlock links are data, not inference');
// No learning or once guarantee: an unknitted save gets the plain value draw; the act 10 jackpot is one rare weighted entry.
fresh(40);
const lv = 'level:game.level';
const seq = values => `(() => { const s = ${JSON.stringify(values)}; let i = 0; return () => s[i++]; })()`;
const topDraw = run(`knitting.rollKill(game,{type:'act',id:0},{isBoss:true,${lv}},${seq([0, 0.999])})`);
assert(topDraw && topDraw !== 'first-row', 'no learning drop: a passed kill draws by value');
const tail = json(`knitting.weighted(knitting.dropPool(game,{type:'act',id:9},{isBoss:true}),{type:'act',id:9},{isBoss:true}).map(e=>[e.row.id,e.weight])`);
const hem = tail.find(([id]) => id === 'last-hem');
assert(hem && hem[1] > 0 && tail.some(([id, w]) => id !== 'last-hem' && w > hem[1]), 'last-hem competes by weight');
assert.notEqual(run(`knitting.rollKill(game,{type:'act',id:9},{isBoss:true,${lv}},()=>0)`), 'last-hem', 'the first act 10 kill does not lay it');
run("knitting.markDrop(game,'last-hem')");
assert(!run("knitting.dropPool(game,{type:'act',id:9},{isBoss:true}).some(row=>row.id==='last-hem')"), 'once per loop is only a cap');
// Value weights: no better grade outweighs or outpaces a lower one; a home beats a rank-only kind of the same grade.
const zones = [[{ type: 'act', id: 0 }, {}], [{ type: 'act', id: 0 }, { isBoss: true }], [{ type: 'act', id: 9 }, { isBoss: true }],
    [{ type: 'atlasMap', atlasRegion: 'roots', atlasNode: 'sun1', atlasKind: 'map' }, {}],
    [{ type: 'atlasMap', atlasRegion: 'garden', atlasNode: 'sunCoalGorge', atlasKind: 'map' }, { isBoss: true }], [{ type: 'abyss' }, { isElite: true }]];
const pool = (zone, enemy) => { const z = JSON.stringify(zone), e = JSON.stringify(enemy);
    return json(`knitting.weighted(knitting.dropPool(game,${z},${e}),${z},${e}).map(x=>({id:x.row.id,g:x.row.grade,s:x.row.set,w:x.weight}))`); };
for (const [zone, enemy] of zones) {
    const list = pool(zone, enemy), z = JSON.stringify(zone);
    assert(list.length > 0, z);
    for (const a of list) for (const b of list) if (a.g < b.g) {
        assert(b.w <= a.w + 1e-9, `${z}: ${b.id} outweighs lower-grade ${a.id}`);
        assert(b.w / b.s <= a.w / a.s + 1e-9, `${z}: ${b.id} finishes faster than lower-grade ${a.id}`);
    }
}
const act0Boss = pool(zones[1][0], zones[1][1]), weigh = id => act0Boss.find(x => x.id === id).w;
assert(weigh('root-tip') > weigh('knotted-vow'), 'an act boss favours its home thread over a rank-only thread of the same grade');
assert(pool(zones[3][0], zones[3][1]).find(x => x.id === 'moss-burrow').w > run('KNITTING.grades[2].weight'), 'a map favours its own home thread');
// Internal unique weights: the whole pool up to the reward tier, same band same chance, reviewed stronger uniques rarer, no leaks.
const uniques = json("knittingRewards.uniquePool({uniquePool:'general',tier:20},game).map(u=>({name:u.name,t:u.reqTier||1,w:knittingRewards.uniqueWeight(u)}))");
const weightOf = name => uniques.find(u => u.name === name).w;
assert(uniques.some(u => u.t <= 4) && uniques.some(u => u.t >= 17), 'not narrowed to a near-tier window');

assert.equal(weightOf('생존자의 외투'), weightOf('헝겊 순례자'), 'same band, same chance');
assert(weightOf('왕을 베는 고목') < weightOf('생존자의 외투'), 'a higher band is rarer');
assert(weightOf('새벽 현자 후드') < weightOf('생존자의 외투') && weightOf('군단 지휘관의 투구') < weightOf('맹세의 바르부트'),
    'reviewed stronger uniques are rarer inside their band');
assert(!uniques.some(u => u.name === '초월자 파쇄검'), 'ultra rare never enters');
// Before loop 40 a kill stops at the first gate: no random draw, no thread, no floor row, no receipt.
fresh(39);
const lockedCost = json(`(() => { const real = Math.random; let draws = 0; Math.random = () => { draws++; return real(); };
    try { for (let i = 0; i < 2000; i++) { knitting.rollKill(game, getZone(0), { isBoss: i % 7 === 0, level: game.level });
        rollKnittingYarn({ isBoss: true, level: game.level }, getZone(0)); } }
    finally { Math.random = real; }
    return { draws, counts: game.knitting.counts, once: game.knitting.once }; })()`);
assert.equal(lockedCost.draws, 0, 'a locked kill draws no random number');
assert.deepEqual(lockedCost.counts, {}); assert.deepEqual(lockedCost.once, []);
fresh(40);
const lockedColony = json(`(() => { const owner = mergeDefaults({ season: 14, maxZoneId: 9, selectedClassId: 'warrior' });
    owner.contentProgression.unlocked = ['craft']; contentProgression.sync(owner);
    return { open: contentProgression.isUnlocked('colony', owner),
        names: knittingRewards.uniquePool({ uniquePool: 'colony', tier: 20 }, owner).map(u => u.name) }; })()`);
assert.equal(lockedColony.open, false, 'a loop-14 owner has the colony locked by its real rule');
assert(!lockedColony.names.includes('파수탑 감시 투구'), 'a locked content unique does not leak into its pool');
assert(json("knittingRewards.uniquePool({uniquePool:'colony',tier:20},game).map(u=>u.name)").includes('파수탑 감시 투구'),
    'the same pool holds it once the colony is open');
assert.deepEqual(json("knittingRewards.uniquePool({uniquePool:'cosmosBoss',tier:20},game)"), [], 'pools outside the list do not leak');
// Save and loop: real exchange, double click, loop reset keeps records.
fresh(40);
assert.deepEqual(json('knitting.visible(game)'), [], 'undiscovered names are absent, not placeholders');
run("for(let i=0;i<4;i++)knitting.receive(game,'first-row')");
const budBefore = run('game.currencies.magicBud');
assert(json("knittingRewards.knit('first-row')").ok);
assert.equal(run('game.currencies.magicBud'), budBefore + 3);
assert.equal(json("knittingRewards.knit('first-row')").ok, false, 'a double click cannot spend the same set twice');
run("game.knitting.counts['first-row']=3;game.season++;knitting.resetForLoop(game)");
assert.equal(run("game.knitting.counts['first-row']||0"), 0);
assert(run("game.knitting.seen.includes('first-row') && game.knitting.knitted['first-row']===1"));
// 창공석 보상은 창공의 탑 상태에 쌓인다: 재화 칸에 들어가면 창공석 화면에 보이지 않고 다음 루프에 사라졌다.
run("game.contentProgression.inherited=CONTENT_UNLOCK_CATALOG.map(def=>def.id);contentProgression.sync();game.skyTower.unlocked=true;game.skyTower.condensedPower=2;for(let i=0;i<6;i++)knitting.receive(game,'cloud-thread')");
assert(json("knittingRewards.knit('cloud-thread')").ok, 'the sky thread set knits');
assert.deepEqual(json('[game.skyTower.condensedPower, game.currencies.condensedSkyPower||0]'), [3, 0], 'condensed sky power lands in the sky tower state');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert(run("game.knitting.seen.includes('first-row') && game.knitting.knitted['first-row']===1"));
const badKnitting = json("knitting.normalize({season:1,counts:{'first-row':10,unknown:99},seen:['unknown'],knitted:{'first-row':2},once:['last-hem']},2)");
assert.deepEqual(badKnitting.counts, {}); assert.deepEqual(badKnitting.seen, ['first-row']); assert.deepEqual(badKnitting.once, []);
// Floor and offline paths: the same draw arrives as the same count; a floor row settled at a save boundary is received once.
fresh(40);
const drawn = run(`knitting.rollKill(game,{type:'act',id:0},{isBoss:true,${lv}},()=>0)`);
const countOf = id => run(`game.knitting.counts[${JSON.stringify(id)}]||0`);
const beforeOffline = countOf(drawn);
run(`game.isBackgroundCalculation=true;{const r=Math.random;Math.random=()=>0;
    try{rollKnittingYarn({isBoss:true,${lv}},{type:'act',id:0});}finally{Math.random=r;game.isBackgroundCalculation=false;}}`);
assert.equal(countOf(drawn), beforeOffline + 1, 'offline settlement receives the same thread through knitting.receive');
const beforeForeground = countOf(drawn);
run(`{const r=Math.random;Math.random=()=>0;try{rollKnittingYarn({isBoss:true,${lv}},{type:'act',id:0});}finally{Math.random=r;}}`);

assert.equal(countOf(drawn), beforeForeground, 'a foreground thread waits on the ground even outside an exploration map');
run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
const field = json('game.knitting.fieldDrops.groundLoot[0]');
assert.equal(field.yarn, drawn, 'saving before pickup preserves the unclaimed thread');
const takeField = at => run(`collectExplorationFloorLoot(actExplorationState.groundLoot.takeNear(game.knitting.fieldDrops,${JSON.stringify(field)},${at},0))`);
takeField(field.dropAt);
assert.equal(countOf(drawn), beforeForeground, 'a flying thread cannot be taken');
takeField(field.dropAt + 1000);
takeField(field.dropAt + 1200);
assert.equal(countOf(drawn), beforeForeground + 1, 'the landed thread can only be received once');
const departing = countOf('loose-end');
run("var exitingFloor={groundLoot:[{gx:1,gy:1,kind:'yarn',yarn:'loose-end'}]};actExplorationState.groundLoot.leaveFloor(game,exitingFloor)");
assert.equal(countOf('loose-end'), departing, 'leaving mid-drop carries the unclaimed collectible');
assert.equal(run("game.knitting.fieldDrops.groundLoot.filter(row=>row.yarn==='loose-end').length"),1);
run("actExplorationState.groundLoot.leaveFloor(game,exitingFloor)");
assert.equal(run("game.knitting.fieldDrops.groundLoot.filter(row=>row.yarn==='loose-end').length"),1,'the same departure cannot carry it twice');
const beforeFloor = countOf('loose-end');
run("var savedFloor={groundLoot:[{gx:1,gy:1,kind:'yarn',yarn:'loose-end'}]};actExplorationState.groundLoot.settleOnLoad(game,savedFloor)");
assert.equal(countOf('loose-end'), beforeFloor + 1, 'a floor yarn settled at a save boundary is received once');
run('actExplorationState.groundLoot.settleOnLoad(game,savedFloor)');
assert.equal(countOf('loose-end'), beforeFloor + 1, 'settling the same floor again receives nothing');
const before = json('game.knitting');
run("knitting.receive(game,'loose-end')");
const gains = json(`knitting.gainedBetween(${JSON.stringify(before)},game.knitting)`);
assert.equal(gains.total, 1);
// Every exchange with everything open; one equipment, no automation.
run(`game=mergeDefaults({season:40,maxZoneId:9,selectedClassId:'warrior'});
    game.contentProgression.unlocked=CONTENT_UNLOCK_CATALOG.map(row=>row.id);contentProgression.sync();
    game.knitting.seen=KNITTING.list.map(row=>row.id); game.settings.autoEquip=true; game.settings.autoSalvageEnabled=true;`);
run('game.atlas.unlocked=true');
for (const kind of json('KNITTING.list')) {
    run(`game.inventory=[];game.knitting.counts[${JSON.stringify(kind.id)}]=${kind.set}`);
    const made = json(`knittingRewards.knit(${JSON.stringify(kind.id)},()=>0.25)`);
    assert(made.ok, `${kind.id}: ${made.reason}`);
    if (kind.reward.gear || kind.reward.unique || kind.reward.uniquePool) {
        assert.equal(run('game.inventory.length'), 1, `${kind.id} stores exactly one equipment, regardless of automation`);
        if (kind.reward.gear?.influence) assert.equal(run('game.inventory[0].influence'), kind.reward.gear.influence);
        if (kind.reward.unique) assert.equal(made.made.item.name, kind.reward.unique);
    }
}
// The fossil boots keep the shared pool contract (same-effect normal lines may coexist) for every class and draw.
// Mapstone exchanges are all-or-nothing, including the atlas's UID counter.
run("game.knitting.counts['cartographer-rubbing']=5;game.atlas.stash=Array.from({length:ATLAS.stashCap-1},()=>atlasMaps.create('sun1',1,'normal',()=>0))");
const mapStock=json('({atlas:game.atlas,knitting:game.knitting,counter:window.GameModules.state.session.itemIdCounter})');
assert.equal(run("knittingRewards.knit('cartographer-rubbing').ok"),false);
assert.deepEqual(json('({atlas:game.atlas,knitting:game.knitting,counter:window.GameModules.state.session.itemIdCounter})'),mapStock);
run('game.atlas.stash=[]');
assert(run("knittingRewards.knit('cartographer-rubbing').ok"));
assert.equal(run('game.atlas.stash.length'),2);
assert(run("game.atlas.stash.every(m=>m.rarity==='rare')"));
for (const cls of ['warrior', 'wanderer', 'archer', 'occultist', 'alchemist', 'cleric']) for (const draw of [0, 0.25, 0.5, 0.75, 0.999999]) {
    run(`game.selectedClassId=${JSON.stringify(cls)};game.inventory=[];game.knitting.counts['buried-print']=6`);
    const made = json(`knittingRewards.knit('buried-print',()=>${draw})`);
    assert(made.ok, `buried-print ${cls} ${draw}: ${made.reason}`);
    assert.equal(run('game.inventory[0].stats.filter(s=>s.fossilExclusiveDrop).length'), 1, 'exactly the one promised fossil line');
}
// Refusals keep every material: full bag, woodsman lock, returns that would recurse, mint a jackpot or raise the grade.
run(`game.inventory=Array.from({length:getInventoryLimit(game)},()=>createItemFromBase(BASE_ITEM_DB.find(row=>row.id==='ruby_ring'),'rare',3));
    game.knitting.counts['buried-print']=6;`);

const stocked = json('({inventory:game.inventory,knitting:game.knitting,counter:window.GameModules.state.session.itemIdCounter})');
assert.equal(json("knittingRewards.knit('buried-print')").ok, false);
assert.deepEqual(json('({inventory:game.inventory,knitting:game.knitting,counter:window.GameModules.state.session.itemIdCounter})'), stocked, 'a full bag consumes no stock or item ids');
run("game.inventory=[];game.woodsmanBuildLock=true;game.knitting.counts['first-row']=4");
assert.equal(json("knittingRewards.knit('first-row')").ok, false);
run("game.woodsmanBuildLock=false;game.knitting.seen=['unravelled','clock-seam','last-hem'];game.knitting.counts.unravelled=3");
assert.equal(json("knittingRewards.knit('unravelled')").ok, false, 'returns cannot recurse or mint one-piece jackpots');
run("game.knitting.seen=['unravelled','twin-loop']");
assert.equal(json("knittingRewards.knit('unravelled')").ok, false, 'a grade-2 return never mints a grade-3 thread');
}

// Content uniques never leak through generic pools or forced-name rewards before their source is open.
{
    const contentUniques=json('UNIQUE_DB.filter(row=>row.contentUnlock)');
    for (const unique of contentUniques) {
        const named=JSON.stringify(unique.name), zone=JSON.stringify({...unique.dropOnly,floor:unique.dropOnly.minFloor||100});
        run('game=mergeDefaults({season:1,level:1})');
        assert.equal(run(`generateUniqueItem(30,null,${named},${zone})`),null,unique.name+' locked');
        run('game=mergeDefaults({season:40,level:100});game.contentProgression.unlocked=CONTENT_UNLOCK_CATALOG.map(row=>row.id)');
        assert.equal(run(`uniqueDropsInZone(UNIQUE_DB.find(row=>row.name===${named}),{type:'act',id:0})`),false);
        assert.equal(run(`uniqueDropsInZone(UNIQUE_DB.find(row=>row.name===${named}),${zone})`),true);
        assert.equal(run(`generateUniqueItem(30,null,${named},${zone}).name`),unique.name);
        assert.equal(run(`isUniqueEligibleForBlackMarket(UNIQUE_DB.find(row=>row.name===${named}))`),false);
    }
    run("game.knitting.seen=KNITTING.list.map(row=>row.id)");
    assert(run("knitting.yarnPool(game,'unravelled').every(row=>row.yarnOut!==false)"));
    for(let i=0;i<80;i++) {
        run("game.inventory=[];game.knitting.counts['buried-print']=6");
        assert(run("knittingRewards.knit('buried-print').ok"));
        assert(run("game.inventory[0].stats.filter(row=>row.fossilExclusiveDrop).length===1"));
        assert(run("equipmentCrafting.affixCounts(game.inventory[0]).prefix<=3 && equipmentCrafting.affixCounts(game.inventory[0]).suffix<=3"));
        run("game.inventory=[];game.knitting.counts['guardian-knot']=5");
        assert(run("knittingRewards.knit('guardian-knot').ok"));
        assert(run("game.inventory[0].stats.some(row=>itemInfluences.lineInfluence(row)==='guardian')"));
    }
}
// Real zone caps must allow the new content rewards; a forced named item at tier 30 cannot prove this.
{
    const originalRandom = Math.random;
    try {
        const observed = json(`(() => {
            game=mergeDefaults({season:40});
            game.contentProgression.unlocked=CONTENT_UNLOCK_CATALOG.map(row=>row.id);
            let seed=42022;
            Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
            const zones=[...[4,5,9,10].map(floor=>{game.labyrinthFloor=floor;return getZone(LABYRINTH_ZONE_ID)}),
                ...['trial_1','trial_2',METEOR_FALL_ZONE_ID,'beehive_run','grand_breach_run',OCEAN_ZONE_ID,
                    'colony_run',SKY_TOWER_ZONE_ID,BEYOND_BOUNDARY_ZONE_ID].map(id=>getZone(id))];
            return zones.map(zone=>{
                game.level=levelProgression.monsterLevel(zone,{isBoss:true});
                const names=new Set();
                for(let i=0;i<2048;i++) {
                    const item=generateRealmBossUniqueDrop(zone,{isBoss:true});
                    if(item) {
                        names.add(item.name);
                        // Boss item levels span two values; a one-level look-ahead roll is valid, an unreachable source range is not.
                        if(UNIQUE_DB.find(row=>row.name===item.name)?.contentUnlock && levelProgression.requirements(item).level>levelProgression.itemLevel(zone,{isBoss:true},()=>0.999)) {
                            throw Error(item.name+' requires a level above its source item-level range');
                        }
                    }
                }
                return {id:zone.id,floor:zone.floor,names:[...names]};
            });
        })()`);
        for(const name of json('UNIQUE_DB.filter(row=>row.contentUnlock).map(row=>row.name)')) {
            assert(observed.some(row=>row.names.includes(name)),name+' must be obtainable from an actual content boss');
        }
        assert(!observed[0].names.includes('미궁 수문장의 관'),'no crown before floor 5');
        assert(!observed[2].names.includes('층계참의 반지'),'no ring before floor 10');
        assert(!observed[4].names.includes('도전자의 증표'),'no challenger reward in first trial');
        assert(observed[5].names.includes('도전자의 증표'),'second trial can grant its early unique');
    } finally { Math.random = originalRandom; }
}
// Every first-loop act has a usable reward, including saves that previously queued hidden support rewards.
{
    const originalGetElement = runtime.document.getElementById;
    const rewardNodes = new Map(['reward-overlay','reward-kicker','reward-title','reward-body','reward-grid','reward-next'].map(id=>[id,runtime.document.createElement('div')]));
    runtime.document.getElementById=id=>rewardNodes.get(id)||originalGetElement(id);
    try {
    run('game=mergeDefaults({});game.level=30;game.maxZoneId=8;game.claimableActRewards=[1,5]');
    for(let id=0;id<10;id++) assert(run(`getActRewardChoices(${id}).some(choice=>isActRewardChoiceAvailable(choice))`),'act '+(id+1)+' has an available reward');
    assert.deepEqual(json('getAvailableActRewardZoneIds()'),[1,5]);
    assert(run('getActRewardChoices(1).some(choice=>choice.kind==="item")'));
    run('game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
    const selected = json('getActRewardChoices(1)[0]');
    const previewBase = json('buildActRewardPreviewItem(1,getActRewardChoices(1)[0])');
    run(`claimActRewardChoice(1,0,${JSON.stringify(encodeURIComponent(selected.claimKey))})`);
    assert(run('game.claimedActRewards.includes(1) && !game.claimableActRewards.includes(1)'));
    const granted = json('[...game.inventory,...Object.values(game.equipment)].find(item=>item?.slot==="투구")');
    assert.equal(granted.baseId,previewBase.baseId,'displayed reward base is actually granted');
    assert.deepEqual(granted.baseStats.map(({id,val})=>[id,val]),previewBase.baseStats.map(({id,val})=>[id,val]),'displayed base rolls do not change at claim time');
    const afterClaim=json('[game.inventory,game.equipment,game.currencies,game.passivePoints]');
    run('claimActRewardChoice(1,0)');
    assert.deepEqual(json('[game.inventory,game.equipment,game.currencies,game.passivePoints]'),afterClaim,'repeated claim grants nothing');
    const stale = json('getActRewardChoices(5)[0]');
    run("game.season=2;game.contentProgression.unlocked=['craft','support'];contentProgression.sync()");
    assert(run('getActRewardChoices(5).every(choice=>choice.kind==="support")'));
    run(`claimActRewardChoice(5,0,${JSON.stringify(encodeURIComponent(stale.claimKey))})`);
    assert(run('game.claimableActRewards.includes(5) && !game.claimedActRewards.includes(5)'),'stale button cannot grant a different reward');
    assert(!run('getAvailableActRewardZoneIds().includes(1)'),'support unlock cannot reopen a claimed fallback');
    const support = json('getActRewardChoices(5)[0]');
    run(`game.supports.push(${JSON.stringify(support.gem)})`);
    assert.notEqual(json('getActRewardChoices(5)[0]').desc,support.desc);
    run(`claimActRewardChoice(5,0,${JSON.stringify(encodeURIComponent(support.claimKey))})`);
    assert(run('game.claimedActRewards.includes(5)'),'description changes do not block the same reward claim');
    assert(run(`getActRewardConfig(1,{...game,season:1,contentProgression:{...game.contentProgression,unlocked:[],inherited:[],automatic:[]}}).choices.some(row=>row.kind==='item')`));
    assert(run("getActRewardConfig(1,game).choices.every(row=>row.kind==='support')"),'availability follows the supplied owner');
    } finally { runtime.document.getElementById=originalGetElement; }
}
// A paid boundary run must not be created while the loop gate refuses travel.
for (const gate of ['pendingLoopReady','pendingLoopDecision']) {
    run(`game=mergeDefaults({season:50,maxZoneId:29});game.beyondBoundary.unlocked=true;
        game.beyondBoundary.selectedIntensityId='etched';game.currencies.formlessDew=10;
        game.currentZoneId=29;game.${gate}=true;`);
    const beforeEntry=json('[game.currentZoneId,game.currencies,game.beyondBoundary]');
    run('enterBeyondBoundaryRun()');
    assert.deepEqual(json('[game.currentZoneId,game.currencies,game.beyondBoundary]'),beforeEntry,
        'a refused boundary entry keeps the wallet and run unchanged');
}
// Boundary encounters stay consecutive; the final payout respects the chosen completion action.
for (const [action,wave] of [['stop',5],['nextZone',5],['stop',1]]) {
    run(`game=mergeDefaults({season:50,maxZoneId:29});game.contentProgression.inherited.push('craft');
        game.beyondBoundary.unlocked=true;game.beyondBoundary.selectedRewardFocusId='currency';
        startBeyondBoundaryRun(1,game);game.beyondBoundary.activeRun.wave=${wave};
        game.currentZoneId=BEYOND_BOUNDARY_ZONE_ID;game.moveTimer=0;game.settings.mapCompleteAction='${action}';
        finishBeyondBoundaryEncounter(getZone(game.currentZoneId),'${action}',{say:addLog,unlocks:checkUnlocks,redraw:updateStaticUI});`);
    if (wave < 5) {
        assert.equal(run('game.beyondBoundary.activeRun.wave'),2,'a middle encounter advances the same paid run');
        assert.equal(run('game.currentZoneId'),run('BEYOND_BOUNDARY_ZONE_ID'));
        assert(run('!game.combatHalted && game.moveTimer>0'),'stop applies after the tier, not between its encounters');
        assert.deepEqual(json('[game.beyondBoundary.completions,game.currencies.magicBud,game.currencies.formlessDew]'),[0,0,0],
            'a middle encounter grants no final payout');
        continue;
    }
    assert.deepEqual(json('[game.beyondBoundary.activeRun,game.beyondBoundary.completions,game.beyondBoundary.bestTier,game.beyondBoundary.highestTier]'),
        [null,1,1,2],'the final encounter commits one completed tier');
    assert.deepEqual(json('[game.beyondBoundary.seals.edge,game.currencies.magicBud,game.currencies.formlessDew]'),
        [{level:1,xp:0},3,2],'both completion actions grant the same seal experience and focused reward');
    assert.equal(run('game.currentZoneId'),0,'a completed boundary run returns to its origin');
    if (action === 'stop') {
        assert(run('game.combatHalted && game.moveTimer===0'),'stop keeps the returned hero out of combat');
        assert.equal(run('actExplorationState.current(game)?.zoneId'),0,'a stopped return still prepares its destination room');
    } else assert(run('!game.combatHalted && game.moveTimer>0'),'normal completion resumes hunting at the return zone');
    const settled=json('[game.beyondBoundary,game.currencies]');
    run(`finishBeyondBoundaryEncounter(getZone(game.currentZoneId),'${action}',{say:addLog,unlocks:checkUnlocks,redraw:updateStaticUI})`);
    assert.deepEqual(json('[game.beyondBoundary,game.currencies]'),settled,'a completed tier cannot pay twice');
}
// Floor entry refusal must not change progress; a completion receipt is display-only.
for (const [prepare, floor] of [['game.maxZoneId=4;',5],['game.pendingLoopReady=true;',5],['',11],['',Infinity]]) {
    run(`game=mergeDefaults({season:6,maxZoneId:9,labyrinthFloor:3,labyrinthUnlockedMaxFloor:10});${prepare}`);
    const previous=json('[game.currentZoneId,game.labyrinthFloor,game.killsInZone,game.inTicketBossFight]');
    run(`enterLabyrinthFloor(${floor})`);
    assert.deepEqual(json('[game.currentZoneId,game.labyrinthFloor,game.killsInZone,game.inTicketBossFight]'),previous,'refused labyrinth entry preserves the active run');
}
run("game=mergeDefaults({season:6,maxZoneId:9,labyrinthFloor:8,labyrinthUnlockedMaxFloor:10,currencies:{fossil:3},labyrinthLastResult:{season:6,floor:7,currencies:{fossil:1}}})");
const labyrinthStored=json('[game.currencies,game.labyrinthLastResult]');
run('getLabyrinthZoneNow(5);game=mergeDefaults(JSON.parse(JSON.stringify(game)));');
assert.equal(run('game.labyrinthFloor'),8,'previewing another floor does not change the active floor');
assert.deepEqual(json('[game.currencies,game.labyrinthLastResult]'),labyrinthStored,'loading a floor receipt does not pay it again');
// A defeated training target cannot farm combat rewards or record the same measurement twice.
run("game=mergeDefaults({season:20,maxZoneId:9,selectedClassId:'warrior',loopStarterWeaponGranted:true});game.currentZoneId=WOODSMAN_ECHO_ZONE_ID;game.combatTimeMs=100000;Object.assign(game.woodsmanEchoRun,{active:true,timeLeft:20,lastTickAt:100000,returnZoneId:9});game.enemies=[dressWoodsmanEchoDummy(createEnemy(getZone(OUTSIDE_CHAOS_ZONE_ID),{at:0,count:1,boss:true},0))]");
const practiceOwned=json('[game.exp,game.loopKills,game.currencies,game.inventory,game.weaponMastery]');
run('game.enemies[0].hp=0;handleEnemyDeath(game.enemies[0],getPlayerStats())');
assert.deepEqual(json('[game.exp,game.loopKills,game.currencies,game.inventory,game.weaponMastery]'),practiceOwned,'a training target grants no kill rewards');
assert(run('game.records.echo.last.damage>0 && game.records.echo.runs===1'),'the final blow is measured once');
const practiceRecord=json('[game.currentZoneId,game.records.echo]');
run('finishWoodsmanEchoRun();game=mergeDefaults(JSON.parse(JSON.stringify(game)))');
assert.deepEqual(json('[game.currentZoneId,game.records.echo]'),practiceRecord,'repeated finish and restoration cannot duplicate a measurement');
run("game.currentZoneId=WOODSMAN_ECHO_ZONE_ID;game.settings.townReturnAction='stop';Object.assign(game.woodsmanEchoRun,{active:true,timeLeft:25,lastTickAt:getCombatTime(),returnZoneId:0});returnToTown();for(let i=0;i<30;i++)advanceTravelTick();finishWoodsmanEchoRun()");
assert(run('game.currentZoneId===0 && game.combatHalted && !game.woodsmanEchoRun.active'),'returning from practice cancels the measurement and stops in the original zone');
assert.deepEqual(json('game.records.echo'),practiceRecord[1],'cancelled practice cannot add a record');
// A pass is spent only when a new floor falls. Old per-loop counters are irrelevant.
run("game=mergeDefaults({season:50,maxZoneId:9,loopProgressCurrent:{chaos20Cleared:true},skyTower:{...createDefaultSkyTowerState(),unlocked:true,currentFloor:48,highestFloor:49,clearedFloors:[48],condensedPower:10}});game.currentZoneId=SKY_TOWER_ZONE_ID;game.settings.mapCompleteAction='nextZone'");
const skyStatus = () => json('[game.skyTower.currentFloor,game.skyTower.highestFloor,getSkyTowerRemainingClears(),game.skyTower.condensedPower]');
assert.deepEqual(skyStatus(),[48,49,2,10],'two passes remain after clearing 48 floors in the new tower');
function finishSkyWithRoll(roll) {
    run(`(() => {
        const random = Math.random;
        try {
            Math.random = () => ${roll};
            game.actExploration=null;
            finishEncounterRun();
        } finally { Math.random = random; }
    })()`);
}
finishSkyWithRoll(0.5);
assert.deepEqual(skyStatus(),[49,49,2,10],'a repeat does not spend a pass');
finishSkyWithRoll(0.99);
assert.deepEqual(skyStatus(),[50,50,1,33],'floor 49 always pays');
finishSkyWithRoll(0.99);
assert.deepEqual(skyStatus(),[50,50,0,79],'floor 50 pays double and does not open the next floor');
const skyFinished=json('game.skyTower');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));normalizeLocalRuntimeAfterLoad();ensureEncounterRun();reconcileMapProgressRuntimeState();for(let i=0;i<10;i++)coreLoop(getCombatTime()+100)');
assert(run('!game.combatHalted'),'loading after the last climb still allows hunting');
assert.deepEqual(json('game.skyTower'),skyFinished,'a sky receipt is restored without paying again');
finishSkyWithRoll(0.000060);
assert.deepEqual(skyStatus(),[50,50,0,79],'just outside the 50th floor repeat chance');
run("game.settings.mapCompleteAction='repeatZone'");
finishSkyWithRoll(0.000058);
assert.deepEqual(skyStatus(),[50,50,0,80],'a rare repeat pays one and never advances');
run("game.settings.mapCompleteAction='stop';game.skyTower.currentFloor=1");
finishSkyWithRoll(0.000058);
assert(run('game.combatHalted && game.skyTower.condensedPower===80'),'a lower floor has a smaller chance and respects stop');
run('game.season=52;ensureSkyTowerState()');
assert.deepEqual(skyStatus(),[1,51,2,80],'skipping a loop preserves its pass');
// Before cumulative passes the save could be dozens of floors ahead of the current loop.
run(`game=mergeDefaults({season:50,maxZoneId:29,loopProgressCurrent:{chaos20Cleared:true}});
    game.currentZoneId=SKY_TOWER_ZONE_ID;
    Object.assign(game.skyTower,{unlocked:true,currentFloor:70,highestFloor:71,clearedFloors:[10,30,70],
        condensedPower:123,skyStone:{crafted:true,level:3},gemBoosts:{'회오리':2},
        lastResult:{season:50,floor:70,kind:'first',condensedPower:17}});
    game.records.best.skyFloor=70;
    game.records.best.underworldFloor=19;
    game.loopProgressCurrent.bestSkyFloor=70;
    game.settings.mapCompleteAction='nextZone';
    startEncounterRun();`);
const oldSkySave=json('JSON.parse(serializeSaveState(game))');
delete oldSkySave.skyTower.climbVersion;
assert(oldSkySave.actExploration?.packs.length,'fixture has an old floor in progress');
run(`game=mergeDefaults(${JSON.stringify(oldSkySave)})`);
assert.deepEqual(skyStatus(),[1,1,50,123],'release all accumulated passes without crediting a floor or spending power');
assert.deepEqual(json('[game.skyTower.clearedFloors,game.skyTower.lastResult,game.actExploration,game.enemies.length]'),[[],null,null,0]);
assert.deepEqual(json('[game.records.best.skyFloor,game.loopProgressCurrent.bestSkyFloor,game.records.best.underworldFloor]'),[null,0,19]);
assert.deepEqual(json("[getSkyStoneReductionPct(),getSkyTowerGemBoostLevel('회오리'),game.journalEntries.includes('sky_tower_10')]"),[15,2,true]);
const elahaOpen = () => run("getSeasonBossProgressGate(getZone('pinnacle_sky'),game).met");
assert(elahaOpen(),'a player who reached 30 retains entry even without killing Elaha');
run('normalizeLocalRuntimeAfterLoad();ensureEncounterRun()');
assert(run("getZone(game.currentZoneId).floor===1 && game.actExploration.zoneId===SKY_TOWER_ZONE_ID"));
finishSkyWithRoll(0.99);
assert.deepEqual(skyStatus(),[2,2,49,128],'the new floor pays its full first reward');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
assert.deepEqual(skyStatus(),[2,2,49,128],'reloading does not reset the tower a second time');
assert(elahaOpen());
run("game=mergeDefaults({season:50,skyTower:{currentFloor:30,highestFloor:30,clearedFloors:[29,29,-1,null]}})");
assert(!elahaOpen(),'access to floor 30 is not a clear');
assert.deepEqual(skyStatus(),[1,1,50,0]);
run("game=mergeDefaults({season:16,skyTower:{climbVersion:1,unlocked:true,currentFloor:88,highestFloor:89,clearedFloors:[1,2,88]}})");
assert.deepEqual(skyStatus(),[3,3,14,0],'a damaged record cannot consume the rest of the climb budget');
assert(!elahaOpen(),'a damaged floor cannot grant the sky pinnacle');
run("game=mergeDefaults({season:16,skyTower:{unlocked:true,highestFloor:31}})");
assert(elahaOpen(),'legacy records above the new limit still preserve earned access');
assert.deepEqual(skyStatus(),[1,1,16,0]);
// The loop start (2026-11-09 스킬 전달본 V3.14): the basic skill is picked with the class from two random elements, never the mutation's
// immune one, and the offer holds while the loop lasts (js/basic-skills.js).
run("game=mergeDefaults({season:5,selectedClassId:'archer'});game.loopMutationSeason=5");
const basicOffer=json('basicSkills.offer(game)');
assert(basicOffer.length===2 && !basicOffer.includes(json('loopMutation.of(5).immune')),'two elements, never the immune one');
assert.deepEqual(json('basicSkills.offer(game)'),basicOffer,'reopening the pick keeps its offer');
run(`basicSkills.grant(game,'archer','${basicOffer[1]}')`);
assert(run(`game.weaponBlockedSkill===basicSkills.nameOf('bow','${basicOffer[1]}') && game.skills.includes(game.weaponBlockedSkill) && !game.basicSkillOffer`),'the picked basic skill joins the runes and is worn');
assert(run('!loopMutation.bites(game) || getEquippedWeaponStance()==="bow"'),'the mutation waits while the basic skill rests for its weapon');
// The first kill drops the class weapon once; in a new game it waits in the bag for its equip guide instead of the auto-equip, the guide
// resumes after loading, and closing it equips the weapon. A save from the starter rune days wears its rune and keeps its first-kill flag.
run("game=mergeDefaults({selectedClassId:'warrior',seenTutorials:[]});grantLoopStarterWeaponOnFirstKill();grantLoopStarterWeaponOnFirstKill()");
assert(run("game.inventory.length===1 && game.starterWeaponTutorialPending===game.inventory[0].id && getEquippedWeaponStance()==='unarmed'"),'the first kill drops one class weapon into the bag');
const weaponWaiting=json('[game.inventory.map(item=>item.id),game.starterWeaponTutorialPending]');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));tutorialQueue=[];checkUnlocks()');
assert.deepEqual(json('[game.inventory.map(item=>item.id),game.starterWeaponTutorialPending]'),weaponWaiting,'reloading keeps the waiting weapon');
assert(run('tutorialQueue.some(row=>row.key===basicSkills.weaponGuide)'),'an unfinished weapon guide resumes after loading');
// Equipping hides the item tooltip, which this headless page lacks: lend it one for the call.
const withTooltipBox = code => run(`(()=>{const get=document.getElementById;document.getElementById=id=>id==='item-tooltip-box'?{style:{}}:get.call(document,id);try{${code}}finally{document.getElementById=get;}})()`);
withTooltipBox('equipSkippedStarterWeapon(basicSkills.weaponGuide)');
assert(run("getEquippedWeaponStance()==='greatsword' && game.starterWeaponTutorialPending===null && game.inventory.length===0"),'closing the resumed guide equips the weapon');
run("game=mergeDefaults({skills:['기본 공격','이중 베기'],starterGemTutorialPending:'이중 베기',loopStarterGemGranted:true})");
assert(run("game.activeSkill==='이중 베기' && game.loopStarterWeaponGranted===true && !('starterGemTutorialPending' in game)"),'an old starter rune guide save wears its rune');
// A zero base resonance is a balance, not a missing default: every two sealed runes give one (2026-11-09), and a restore takes its share back.
for (const [type,name,other] of [['Skill','서리바람 내지르기','이중 베기'],['Support','가속','생명력 흡수']]) {
    run("game=mergeDefaults({saveVersion:21,skills:['기본 공격','서리바람 내지르기','이중 베기'],supports:['가속','생명력 흡수'],resonancePower:0,gemData:{'서리바람 내지르기':{level:7,exp:23}},supportGemData:{'가속':{level:6,exp:19,unlockedTier:2}}})");
    const runeGrowth=json('[game.gemData,game.supportGemData]');
    run(`seal${type}Gem('${name}');seal${type}Gem('${name}')`);
    assert.equal(run('gemDropRewards.resonanceCap(game,{})'),0,'one sealed rune gives no resonance yet, and sealing it twice counts once');
    run(`seal${type}Gem('${other}')`);
    assert.equal(run('gemDropRewards.resonanceCap(game,{})'),1,'two sealed runes give one resonance');
    run(`game=mergeDefaults(JSON.parse(serializeSaveState(game)));unseal${type}Gem('${name}');unseal${type}Gem('${name}')`);
    assert.deepEqual(json('[game.resonancePower,gemDropRewards.resonanceCap(game,{})]'),[0,0],'a reload keeps the base, and a restore takes the pair share back once');
    assert.deepEqual(json('[game.gemData,game.supportGemData]'),runeGrowth,'sealing, reload and restoration preserve rune growth');
}
// Saves before version 21 kept 1 resonance per seal in the base: the load takes it out once, then two seals give one.
run("game=mergeDefaults({skills:['기본 공격'],sealedSkills:['이중 베기','서리바람 내지르기'],sealedSupports:['가속'],resonancePower:13})");
assert.deepEqual(json('[game.resonancePower,gemDropRewards.resonanceCap(game,{})]'),[10,11],'an old base loses its seal share once');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
assert.deepEqual(json('[game.resonancePower,gemDropRewards.resonanceCap(game,{})]'),[10,11],'reloading a converted save does not take the seals out again');
// New hive offers follow actual crafting access; an old promised offer is not rerolled here.
run('game=mergeDefaults({});game.season=20;contentProgression.sync()');
assert.deepEqual(json('getBeehiveRewardPool(1).map(row=>row.type)'),['pollen','beeswax']);
run(`contentProgression.purchase('passiveTree');contentProgression.purchase('craft')`);
assert(run("getBeehiveRewardPool(1).some(row=>row.type==='bundle') && !getBeehiveRewardPool(1).some(row=>row.type==='jewelShard')"),
    'basic crafting rewards can appear before fossil and jewel rewards');
run("game.season=CONTENT_UNLOCK_CATALOG.find(def=>def.id==='jewel').minLoop;contentProgression.sync();contentProgression.purchase('fossil');contentProgression.purchase('fossilRestore');contentProgression.purchase('jewel')");
assert.equal(run('getBeehiveRewardPool(1).length'),8,'the existing full reward pool returns after the corresponding unlocks');
// A newly opened underground stone number grants its first usable copy once; claim flags survive loading and loops.
run('game=mergeDefaults({season:13,loopCount:12});grantUnderworldFloorMilestone(10,game.underworldProgress)');
assert.deepEqual(json('game.underworldRunes.obtainedRunes'),[1],'opening the first slot must also grant its first stone');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));grantUnderworldFloorMilestone(10,game.underworldProgress)');
assert.deepEqual(json('game.underworldRunes.obtainedRunes'),[1],'re-clearing after load cannot duplicate a milestone stone');
run('grantUnderworldFloorMilestone(20,game.underworldProgress)');
assert.deepEqual(json('game.underworldRunes.obtainedRunes'),[1,2],'the next milestone grants its newly opened number');
const milestoneRunes=json('game.underworldRunes');
run('triggerSeasonReset();grantUnderworldFloorMilestone(20,game.underworldProgress)');
assert.deepEqual(json('game.underworldRunes'),milestoneRunes,'a new loop keeps stones and cannot reclaim a permanent milestone');
run('game.currencies.runeShard=0;game.currencies.underGold=0;grantUnderworldFloorMilestone(310,game.underworldProgress)');
assert.deepEqual(json('[game.currencies.runeShard,game.currencies.underGold]'),[70,24],'deep floors keep their material rewards');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));grantUnderworldFloorMilestone(310,game.underworldProgress)');
assert.deepEqual(json('[game.currencies.runeShard,game.currencies.underGold]'),[70,24],'deep-floor material claims persist across loading');
// Durable guide notices survive both waiting and interrupted display; expiration is not acknowledgement.
{
    const originalGet = runtime.document.getElementById, originalCreate = runtime.document.createElement;
    const nodes = new Map(), created = [];
    function guideElement() {
        const node = originalCreate('div'), children = new Map();
        created.push(node);
        node.style.removeProperty = () => {}; node.style.setProperty = () => {}; node.style.getPropertyValue = () => '';
        node.getClientRects = () => []; node.focus = () => {};
        node.showModal = () => { node.open = true; }; node.close = () => { node.open = false; };
        node.querySelector = selector => {
            if (!children.has(selector)) children.set(selector, guideElement());
            return children.get(selector);
        };
        return node;
    }
    runtime.document.createElement = guideElement;
    runtime.document.getElementById = id => {
        if (!/^(tutorial-|tab-|btn-tab-)/.test(id) && !['chk-hide-act-journal','info-tooltip','item-tooltip-box'].includes(id)) return originalGet(id);
        if (!nodes.has(id)) { const node = guideElement(); node.id = id; nodes.set(id, node); }
        return nodes.get(id);
    };
    try {
        run("game=mergeDefaults({});discardQueuedNotices();setStartupOverlayActive(false);queueTutorialNotice('notice_history_test','보관 시험','안내 본문','tab-items')");
        assert.deepEqual(json('[game.tutorialHistory[0].status,game.seenTutorials.includes("notice_history_test")]'),['pending',false],'queueing is not reading or delivery');
        run("game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();queueTutorialNotice('notice_history_test','보관 시험','안내 본문','tab-items');tutorialActionUi.quietUntil=0;showNextTutorial()");
        assert(run("activeTutorial.key==='notice_history_test' && tutorialQueue.length===0 && game.tutorialHistory.length===1 && game.tutorialHistory[0].status==='displayed' && game.tutorialHistory[0].readAt===0"),'a pending save shows one card without marking it read');
        run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();tutorialActionUi.quietUntil=0;showNextTutorial()');
        assert(run("activeTutorial.key==='notice_history_test' && tutorialQueue.length===0"),'an interrupted displayed card is recovered exactly once');
        run('dismissTutorial(false);game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();tutorialActionUi.quietUntil=0;showNextTutorial()');
        assert(run("!activeTutorial && tutorialQueue.length===0 && game.tutorialHistory[0].status==='read'"),'an acknowledged card never repeats after reload');
        run("queueTutorialNotice('notice_history_timeout','놓친 시험','검색할 본문 <img src=x onerror=alert(1)>','tab-items');showNextTutorial();tutorialActionUi.noticeUntil=0;tutorialActionUi.expireNotice(Date.now());game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();tutorialActionUi.quietUntil=0;showNextTutorial()");
        assert(run("!activeTutorial && game.tutorialHistory.find(row=>row.key==='notice_history_timeout').status==='unread'"),'timeout remains unread without repeating automatically');
        run("game=mergeDefaults({seenTutorials:['unlock_items']});discardQueuedNotices();queueTutorialNotice('unlock_items','옛 장비 안내','옛 본문','tab-items')");
        assert(run("tutorialQueue.length===0"),'old seen flags remain consumed');
        run("game=mergeDefaults({seenTutorials:['unlock_items'],tutorialHistory:[{key:'unlock_items',title:'예전',body:'이전 본문',status:'read'},{key:'tutorial_first_gear',title:'최신 안내',body:'최신 본문',status:'pending',queuedAt:100}]});discardQueuedNotices();window.GameModules.state.tutorials.sync(game)");
        assert(run("game.tutorialHistory.length===1 && game.tutorialHistory[0].body==='최신 본문' && game.tutorialHistory[0].status==='pending' && tutorialQueue.length===1"),'legacy read aliases cannot replace a newer pending guide or its body');
        run("window.GameModules.state.tutorials.transition(game,'unlock_items','read');game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();window.GameModules.state.tutorials.sync(game)");
        assert(run("game.tutorialHistory.length===1 && game.tutorialHistory[0].status==='read' && tutorialQueue.length===0"),'acknowledging either alias consumes the canonical guide after reload');
        run("game=mergeDefaults({seenTutorials:['unlock_items'],tutorialHistory:[{key:'unlock_items',title:'예전',body:'이전 본문',status:'read'},{key:'tutorial_first_gear',title:'놓친 최신 안내',body:'유지할 본문',status:'unread',displayedAt:200}]});discardQueuedNotices();window.GameModules.state.tutorials.sync(game)");
        assert(run("game.tutorialHistory.length===1 && game.tutorialHistory[0].body==='유지할 본문' && game.tutorialHistory[0].status==='unread'"),'a newer missed guide keeps its unread status when legacy aliases are restored');
        run("game=mergeDefaults({tutorialHistory:[{key:'unlock_underworld',title:'지하계',body:'읽은 안내',status:'read',readAt:100},{key:'unlock_content_underworld',title:'지하계',body:'중복 안내',status:'pending',queuedAt:200}]});discardQueuedNotices();window.GameModules.state.tutorials.sync(game)");
        assert(run("game.tutorialHistory.length===1 && game.tutorialHistory[0].key==='unlock_content_underworld' && game.tutorialHistory[0].status==='read' && tutorialQueue.length===0"),'a later duplicate cannot revive an explicitly acknowledged regional notice');
        run("game=mergeDefaults({selectedClassId:'warrior'});var starterWeapon=createClassStarterWeapon('warrior');game.inventory.push(starterWeapon);game.starterWeaponTutorialPending=starterWeapon.id;discardQueuedNotices();queueTutorialNotice(basicSkills.weaponGuide,'첫 무기','장착 안내','tab-items')");
        run("window.GameModules.state.tutorials.transition(game,basicSkills.weaponGuide,'read');game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();window.GameModules.state.tutorials.sync(game)");
        assert(run("game.tutorialHistory.find(row=>row.key===basicSkills.weaponGuide).status==='read' && tutorialQueue.length===0 && game.starterWeaponTutorialPending===game.inventory[0].id"),'acknowledging the starter notice persists across reload without equipping or repeating');
        const beforeOpeningGet = runtime.document.getElementById, beforeOpeningInterval = runtime.setInterval;
        let openingTick;
        runtime.document.getElementById = id => id === 'battlefield-canvas' ? guideElement() : beforeOpeningGet(id);
        runtime.setInterval = callback => { openingTick = callback; return 0; };
        try { vm.runInContext(require('fs').readFileSync(require('path').join(__dirname, '../js/opening-journey-ui.js'), 'utf8'), runtime); }
        finally { runtime.document.getElementById = beforeOpeningGet; runtime.setInterval = beforeOpeningInterval; }
        run("game.seenTutorials.push('opening_intro','opening_rise','opening_move','opening_attack');game.settings.autoMove=true");
        openingTick();
        assert(run("openingJourney.autoLocked() && !game.seenTutorials.includes('opening_done')"),'acknowledgement cannot finish the first-weapon lesson while no weapon is worn');
        withTooltipBox('equipItemById(game.inventory[0].id)');
        openingTick();
        assert(run("getEquippedWeaponStance()==='greatsword' && !openingJourney.autoLocked()"),'actually equipping the first weapon finishes the acknowledged lesson after reload');
        run("game=mergeDefaults({tutorialHistory:[null,{key:'bad key',title:'x',body:'x'},{key:'notice_bad',title:'손상',body:'본문',status:'wrong',tabId:'javascript:alert(1)',queuedAt:Infinity},{key:'notice_dup',title:'x',body:'x',status:'pending'},{key:'notice_dup',title:'x',body:'x',status:'read'}]})");
        assert.deepEqual(json('game.tutorialHistory.map(row=>[row.key,row.status,row.tabId])'),[['notice_bad','unread',null],['notice_dup','read',null]],'corrupt states and duplicate records cannot force arbitrary navigation or repeat an acknowledged guide');
        run("game=mergeDefaults({tutorialHistory:Array.from({length:1800},(_,i)=>({key:'notice_'+i,title:'x'.repeat(400),body:'y'.repeat(7000),status:'pending'}))})");
        assert(run('game.tutorialHistory.length===320 && game.tutorialHistory.every(row=>row.title.length===180 && row.body.length===5000)'),'imported oversized histories have bounded record counts and text');
        run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));discardQueuedNotices();window.GameModules.state.tutorials.sync(game)');
        assert(run('tutorialQueue.length===320 && new Set(tutorialQueue.map(row=>row.key)).size===320'),'bounded restored guides have no duplicate queue entries');
    } finally {
        runtime.document.getElementById = originalGet;
        runtime.document.createElement = originalCreate;
    }
}
// The hive used to grant its bonus at the journal unlock. Preserve it for legacy
// saves but never pay a newly earned objective on reload or offline reconciliation.
run("game=mergeDefaults({season:22, journalEntries:['beehive_queen','labyrinth_10']})");
assert.deepEqual(json('game.npcQuests.claimed'),['doors','hive']);
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
assert.equal(run("game.journalBonuses.filter(b=>b.entryId==='beehive_queen').length"),1);
run("game=mergeDefaults({season:22,npcQuests:{accepted:['hive']}});game.isBackgroundCalculation=true;unlockJournalEntry('beehive_queen');game.isBackgroundCalculation=false");
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)))');
assert.deepEqual(json('game.npcQuests.accepted'),['hive']);
assert.deepEqual(json('game.npcQuests.claimed'),[]);
assert(run("game.journalEntries.includes('beehive_queen')"));
assert(!run("game.journalBonuses.some(b=>b.entryId==='beehive_queen')"));
console.log('smoke-content-progression passed');
