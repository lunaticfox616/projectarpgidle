import { fieldReinforcement, scatterLoot } from './field-play.mjs';
import { lastHoard } from '../common/encounter-traits.mjs';
import { ringFieldBell, advanceFieldBell, bellWaitingForKills } from './field-bell.mjs';
import { objectWaveCount } from '../common/field-groups.mjs';
import { encounterRoll } from '../common/encounter-roll.mjs';
import { objectInteractive, objectEntries, objectDistance, objectCancel } from './exploration-object-rules.mjs';
import { objectRemember } from './exploration-object-setup.mjs';
import { objectReward, advancePurse } from './exploration-object-rewards.mjs';
import { objectSpawn, objectWavePlan, objectCreateWave, objectWaveSize, objectCreateMember } from './exploration-object-waves.mjs';
import { progressRunMode } from './exploration-progress-rules.mjs';

/** Explicit click: if distant, walk there. The existing auto-move setting is never changed. */
export function* objectRequest(env, id) {
    const run=env.deps.actExplorationState.current(env.owner);
    if(!objectInteractive(env, run))return false;
    const row=objectEntries(run).find(e=>e.id===id&&e.phase==='ready'&&e.kind!=='ambush');
    if(!row||!env.deps.state.visible(run,row))return false;
    if(objectDistance(env.owner.gridPlayer,row)<=1){env.deps.actExplorationState.lockOn(run,null);(yield* objectUse(env, run,row));return true;}
    if(!env.deps.actExplorationState.selectDestination(run,row,{object:true}))return false;
    run.objects.pendingId=id;return true;
}

function* objectUse(env, run,row) {
    objectCancel(run);run.destination=null;
    if(env.deps.state.isEvent(row)) {
        row.phase='warning';row.remainingMs=env.deps.state.warningMs[row.kind];
        ringFieldBell(env,run,row);
        if (row.kind==='sealed' && row.play) advancePurse(env,run,row,1);
        objectRemember(env, run);
    }
    else (yield* objectReward(env, run,row));
}

export function* objectStep(env, run,elapsedMs) {
    if(!run.objects||run.status!=='active'||env.owner.combatHalted||env.owner.playerHp<=0)return;
    (yield* objectManualStep(env, run));
    (yield* objectAutoStep(env, run));
    for(const row of objectEntries(run).filter(env.deps.state.isEvent))(yield* objectAdvanceEvent(env, run,row,elapsedMs));
}

function* objectManualStep(env, run) {
    if(env.owner.isBackgroundCalculation&&run.objects.pendingId){objectCancel(run);run.destination=null;}
    const pending=objectEntries(run).find(e=>e.id===run.objects.pendingId);
    if(pending&&!env.owner.isBackgroundCalculation&&objectDistance(env.owner.gridPlayer,pending)<=1)(yield* objectUse(env, run,pending));
}

/** Automatic exploration opens a discovered combat object once it stands beside it and nothing else is fighting. */
function* objectAutoStep(env, run) {
    if(progressRunMode(env,run)==='manual'||run.destination||env.deps.state.active(run)||env.owner.enemies.some(e=>e.hp>0))return;
    const row=env.deps.state.autoTarget(run,progressRunMode(env,run));
    if(row&&objectDistance(env.owner.gridPlayer,row)<=1)(yield* objectUse(env, run,row));
}

function* objectAdvanceEvent(env, run,row,elapsedMs) {
    if(row.phase==='ready' && tripsAmbush(env,run,row)) {
        row.phase='warning';row.remainingMs=env.deps.state.warningMs.ambush;
    }
    if(row.phase==='active' && row.play) {
        scatterLoot(env,run,row,elapsedMs);
        if(fieldReinforcement(row,elapsedMs)) yield* objectSpawn(env,run,row);
    }
    if(row.phase==='warning') {
        row.remainingMs=bellWaitingForKills(run,row) ? env.deps.state.warningMs.bell : Math.max(0,row.remainingMs-elapsedMs);
        if(!row.remainingMs) yield* spawnDue(env,run,row);
    }
    (yield* objectFinishWave(env, run,row));
}

function tripsAmbush(env,run,row) {
    return row.kind==='ambush' && objectDistance(env.owner.gridPlayer,row)<=2 && env.deps.state.visible(run,row);
}

function* spawnDue(env,run,row) {
    if (row.chime) yield* advanceFieldBell(env,run,row);
    else yield* objectSpawn(env,run,row);
}

function* objectFinishWave(env, run,row) {
    if(row.phase!=='active')return;
    const alive=run.packs.some(p=>p.objectId===row.id&&p.aliveIds.length);
    if(row.play==='gold') {
        advancePurse(env,run,row,Math.min(3,row.goldKilled||0),row.scatterAt);
        delete row.scatterAt;
    }
    if(!alive) {
        if(!row.broodDead && row.wave<objectWaveCount(row)){
            row.phase='warning';
            row.remainingMs=row.play?280:env.deps.state.warningMs[row.kind];
        }
        else (yield* objectReward(env, run,row));
    }
}

export function* objectAfterDeath(env, run) {
    if(!run||run.completionApplied||run.status==='failed')return;
    for(const row of objectEntries(run).filter(env.deps.state.isEvent))if(row.phase==='active')(yield* objectAdvanceEvent(env, run,row,0));
    if(!env.deps.state.active(run)&&run.packs.filter(p=>p.stage!==null).every(p=>!p.aliveIds.length))run.status='cleared';
}

/** Only called at authoritative contact time, with the actual damaging cells, even if the monster already died. */
export function* objectArea(env, cells) {
    const run=env.deps.actExplorationState.current(env.owner);
    if(!run||run.status!=='active'||!cells?.length)return;
    if(env.owner.playerHp<=0||env.owner.combatHalted)return;
    const map=env.deps.actExplorationMap.forRun(run),hit=new Set(cells.filter(c=>env.deps.actExplorationMap.walkable(map,c,true)).map(c=>`${c.gx},${c.gy}`));
    for(const row of objectEntries(run).filter(row=>['pot','crate'].includes(row.kind)&&row.phase==='ready').filter(row=>hit.has(`${row.gx},${row.gy}`)))(yield* objectReward(env, run,row));
}

export function* objectStage(env, row) {
    if(row.delivery.startsWith('projectile'))return;
    const footprint=row.options.attackFootprint;
    if(!['arc','nova','blast','cone','line'].includes(footprint?.kind))return;
    if(footprint.kind==='blast'&&!footprint.radius)return;
    let cells=footprint.cells;
    if(row.wave) {
        const wave=row.wave,start=row.at-(row.options.stageDelayMs||0);
        const radius=Math.min(wave.reach,Math.max(0,env.deps.getCombatTime()-start)/wave.msPerCell);
        cells=cells.filter(c=>env.deps.getGridWaveDrawnDistance(wave,c,env.deps.getCombatTime())<=radius);
    } else if(row.whirl)cells=cells.map(c=>({gx:c.gx+env.owner.gridPlayer.gx-row.sourceCell.gx,gy:c.gy+env.owner.gridPlayer.gy-row.sourceCell.gy}));
    (yield* objectArea(env, cells));
}

/** Resolve the same groups as live play. Only old events without a roster interleave creation and death rolls. */
function resolveProjectedWave(env,run,row,zone,kill) {
    const plan=objectWavePlan(env,run,row,zone),roll=encounterRoll(row);
    const enemies=plan || roll?.effects ? objectCreateWave(env,run,row,zone,plan) : null;
    const count=objectWaveSize(run,row);
    // Keep the last survivor's loot modifier even when this fight is projected without taking turns.
    if(count>1 && roll?.effects?.includes('hoard'))lastHoard(enemies[count-1]);
    run.packs.push({key:`${row.id}:${row.wave+1}`,roomId:row.roomId,stage:null,waiting:[],aliveIds:[],eliteIds:[],objectId:row.id,objectWave:row.wave+1});
    for(let i=0;i<count;i++) {
        const enemy=enemies ? enemies[i] : objectCreateMember(env,zone,row,i,plan);
        kill(Object.assign(enemy,{gx:row.gx,gy:row.gy}));
    }
}

export function* objectSettleProjected(env, run,row,kill) {
    if(row.phase!=='ready')return;
    if(env.deps.state.isEvent(row)) {
        const zone=env.deps.getZone(run.zoneId);
        const count=row.play==='brood'?1:objectWaveCount(row);
        for(;row.wave<count;row.wave++)resolveProjectedWave(env,run,row,zone,kill);
    }
    (yield* objectReward(env,run,row));
}
