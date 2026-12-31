// Real coreLoop act explorations: ten acts walked to their bosses by direct travel with a reconnect on the way, once-only
// completion, and a manual destination.
const assert=require('node:assert/strict');
const fixture=require('./lib/replay-fixture');

const {runtime,run}=fixture(29);
// The run's facing is random (js/combat-encounters.js rollExplorationFacing); these checks walk the drawn map's fixed coordinates.
run('rollExplorationFacing=()=>undefined;');
const copy=code=>JSON.parse(run(`JSON.stringify(${code})`));
let tick=0;
function advance(count=1) {
    for(let n=0;n<count;n++)run(`coreLoop(${1800000000000+(++tick)*100})`);
}
function start(act,mode) {
    runtime.act=act;runtime.mode=mode;tick=0;
    run(`
        game=mergeDefaults({heroSelectionInitialized:true,selectedHeroId:'hero1',selectedClassId:'warrior',
            level:100,combatTimeMs:1800000000000,settings:{pauseGameOnOverlay:false,mapCompleteAction:'stop'}});
        game.currentZoneId=act-1;game.maxZoneId=act-1;
        // Synthetic overpowered equipment isolates routing/progression from balance and deaths.
        // Attacks, movement, damage, enemy deaths and story completion use the actual game loop.
        game.equipment['무기']={id:90001,slot:'무기',name:'진행 검사',rarity:'rare',
            baseStats:[{id:'flatDmg',val:1000000},{id:'flatHp',val:1000000}],stats:[]};
        startEncounterRun();game.actExploration.mode=mode;game.playerHp=getPlayerStats().maxHp;
    `);
}

for(let act=1;act<=10;act++) {
    start(act,'direct');
    const roster=copy('game.actExploration.packs.map(pack=>pack.aliveIds)');
    advance(80);
    const checkpoint=copy('game.actExploration');
    const player=copy('game.gridPlayer');
    run('game=JSON.parse(serializeSaveState(game));recoverRuntimeState();runUiGlobalFunction("ensureEncounterRun");reconcileMapProgressRuntimeState();');
    assert.deepEqual(copy('game.actExploration'),checkpoint,'reconnect does not replace the authored run with a progress-based wave');
    assert.deepEqual(copy('game.gridPlayer'),player,'reconnect preserves exploration position');
    while(tick<3000 && run('game.actExploration && !game.actExploration.completionApplied'))advance();
    assert.equal(run('game.actExploration?.status'),'cleared',`Act ${act} reaches its boss through real combat`);
    assert.equal(run('game.actExploration.completionApplied'),true);
    if(act===3) {
        assert(run("game.combatTacticsUnlocked && contentProgression.canOpen('skill-tab-condition')"),'actual act-three combat completion opens tactics in loop one');
        assert.equal(run('contentProgression.balance()'),0,'act-three tactics require no unlock points');
    }
    assert.equal(run('game.combatHalted'),true,'stop-on-clear is honored');
    assert.equal(run('game.runProgress'),100,'stopping on a completed exploration displays full progress');
    assert.equal(run('actExplorationState.remainingElites(game.actExploration)'),0);
    assert.ok(run('game.actExploration.packs.reduce((sum,pack)=>sum+pack.aliveIds.length,0)')>0,'direct route leaves optional enemies alive');
    assert.equal(run('game.actExploration.packs.filter(pack=>pack.stage!==null).length'),act===4?2:1);
    assert.deepEqual(copy('game.actExploration.packs.map(pack=>pack.aliveIds)').map((ids,i)=>ids.filter(id=>!roster[i].includes(id))),
        roster.map(()=>[]),'no replacement enemies are rolled during traversal');
    const settled=copy('game');
    advance(20);run('finishEncounterRun();');
    assert.deepEqual(copy('game'),settled,'completed exploration cannot apply rewards or story progression a second time');
    run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));');
    assert.equal(run('game.actExploration.completionApplied'),true,'completed maps remain settled after reconnect');
    assert.equal(run('game.runProgress'),100,'completion progress survives reconnect');
}

// The loop gate stops a fight on an exploration map; the save written on the loop-end screen loads again (2026-10-27: emptying the
// fight left the packs counting monsters the save no longer held, "탐험 저장에서 살아 있는 적이 누락", and a reload showed a new game).
start(10,'direct');
while(tick<600 && !run('game.enemies.some(enemy=>enemy.hp>0&&enemy.explorationPack)'))advance();
assert.ok(run('game.enemies.some(enemy=>enemy.hp>0&&enemy.explorationPack)'),'a fight is under way at the gate');
run('handleSeasonLoopConditionMet();');
assert.equal(run('game.enemies.length'),0,'the loop gate stops the fight');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));');
assert.equal(run('game.pendingLoopReady'),true,'the loop-end screen comes back after the reload');
// Any encounter cleared mid-fight (clearDefeatedEncounter: defeats, the loop gate) leaves a save that loads.
start(10,'direct');
while(tick<600 && !run('game.enemies.some(enemy=>enemy.hp>0&&enemy.explorationPack)'))advance();
run('clearDefeatedEncounter();game=mergeDefaults(JSON.parse(serializeSaveState(game)));');

// Cerberus has one target per phase. A legacy save's living heads fold into that target only once,
// keeping damage already dealt and unpaid rewards; the extra records never enter the target list.
start(1,'direct');
run(`game.currentZoneId='s6_beast_cerberus';game.season=6;game.loopCount=5;startEncounterRun(true);`);
assert.deepEqual(copy('game.actExploration.packs.filter(p=>p.stage!==null).map(p=>p.aliveIds.length)'),[1]);
run(`{
    const pack=game.actExploration.packs.find(p=>p.stage===0),body=pack.waiting[0],parts=body.cerberusRewards;
    body.hp-=7;
    body.cerberusHeadIndex=2;
    // Reconstitute the pre-integration save shape, not a mock of the migration owner.
    body.hp-=parts.reduce((sum,e)=>sum+e.hp,0);body.maxHp-=parts.reduce((sum,e)=>sum+e.maxHp,0);
    delete body.cerberusRewards;pack.waiting.push(...parts);pack.aliveIds.push(...parts.map(e=>e.id));pack.eliteIds.push(...parts.map(e=>e.id));
}`);
const cerberusHp=run('game.actExploration.packs[0].waiting.reduce((sum,e)=>sum+e.hp,0)');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));');
assert.equal(run('game.actExploration.packs[0].waiting.length'),1);
assert.equal(run('game.actExploration.packs[0].waiting[0].hp'),cerberusHp);
assert.equal(run('game.actExploration.packs[0].waiting[0].cerberusRewards.length'),3);
assert.equal(run('game.actExploration.packs[0].waiting[0].cerberusHeadIndex'),2,'reload preserves the next attached head');
const cerberusSaved=copy('game.actExploration');
run('game=mergeDefaults(JSON.parse(serializeSaveState(game)));');
assert.deepEqual(copy('game.actExploration'),cerberusSaved,'repeated load cannot heal or duplicate the heads');

// Manual mode waits for a destination, stops there, and resumes when switched to full exploration.
start(1,'manual');
const entry=copy('game.gridPlayer');
advance(20);
assert.deepEqual(copy('game.gridPlayer'),entry,'manual mode waits for an actual destination');
run(`{
    const map=actExplorationMap.layout(1),next=actExplorationMap.neighbors(map,game.gridPlayer)[0];
    if(!actExplorationState.selectDestination(game.actExploration,next))throw Error('Visible manual destination rejected');
}`);
const target=copy('game.actExploration.destination');
advance(20);
assert.equal(run('game.gridPlayer.gx'),target.gx);assert.equal(run('game.gridPlayer.gy'),target.gy);
assert.equal(run('game.actExploration.destination'),null,'manual travel stops at the selected cell');
run('game.actExploration.mode="full";');advance(30);
assert.notDeepEqual(copy('game.gridPlayer'),entry,'switching to full exploration resumes travel');

// Two deliveries of the same currency to one tile can straddle a pickup, including after a reload.
start(1,'manual');
const budsBefore=run('game.currencies.magicBud');
run(`{
    const ground=actExplorationState.groundLoot,run=game.actExploration,cell=game.gridPlayer;
    ground.placeCurrency(run,cell,'magicBud',5);
    game.combatTimeMs+=1200;
    ground.placeCurrency(run,cell,'magicBud',7);
    game=mergeDefaults(JSON.parse(serializeSaveState(game)));
}`);
assert.equal(run('actExplorationProgress.collectPile(game.gridPlayer)'),1,'only the landed lot is picked up after reconnect');
assert.equal(run('game.currencies.magicBud'),budsBefore+5);
assert.equal(run('actExplorationProgress.collectPile(game.gridPlayer)'),0,'the second lot is still falling');
run('game.combatTimeMs+=1200;actExplorationProgress.collectPile(game.gridPlayer);actExplorationProgress.collectPile(game.gridPlayer);');
assert.equal(run('game.currencies.magicBud'),budsBefore+12,'the second landing pays exactly once');

// Only one ring fits. A clicked name has first claim; without a click the rare ring wins.
start(1,'manual');
run(`{
    const base=BASE_ITEM_DB.find(row=>row.slot==='반지'&&!row.dropOnly&&!row.realmBase);
    const ring=()=>createItemFromBase(base,'normal',7);
    game.inventory=[];
    game.settings.autoEquipEmptySlots=true;
    game.settings.itemFilterEnabled=true;
    game.settings.itemFilterAlways={};
    game.settings.itemFilterRarities={normal:false};
    game.equipment['반지1']=null;
    if(addItemToInventory(ring()) || game.equipment['반지1'])throw Error('Filtered ring reached an empty slot');
    game.settings.itemFilterEnabled=false;
    game.settings.autoEquipEmptySlots=false;
    game.settings.autoSalvageEnabled=false;
    const test=ring();
    while(canStoreEquipmentItems([test],game) && game.inventory.length<600)game.inventory.push(ring());
    if(canStoreEquipmentItems([test],game))throw Error('Expected a finite bag');
    const run=game.actExploration, ground=actExplorationState.groundLoot;
    for(const manual of [false,true]){
        game.inventory.pop();
        const chosen=ring(), rare=createItemFromBase(base,'rare',7);
        const order=manual?[rare,chosen]:[chosen,rare];
        for(const item of order)ground.place(run,game.gridPlayer,item);
        game.combatTimeMs+=1200;
        if(manual)actExplorationProgress.collectPile(game.gridPlayer,run.groundLoot.find(row=>row.item===chosen));
        else collectExplorationFloorLoot(ground.takeAll(run));
        if(!game.inventory.includes(manual?chosen:rare)||game.inventory.includes(manual?rare:chosen))throw Error('Wrong ring in last bag cell');
    }
}`);
console.log('Real coreLoop: 10 acts, direct travel, reconnect, manual destination and once-only completion: OK');
