import { fieldDeath, fieldRoomDeath } from './field-play.mjs';
import { isProgressionBoss } from '../common/boss-role.mjs';
import { encounterRoll, rollEncounterGroup, storyRoll } from '../common/encounter-roll.mjs';
import { encounterLoss } from '../common/encounter-traits.mjs';
import { inheritWave, waveElement } from '../common/last-echo.mjs';
import { fieldProcession } from '../common/field-groups.mjs';
import { atlasExpeditions } from '../data/atlas-expeditions.mjs';
import { stateAtBossRoom, releaseReserve, stateCurrent, stateBossReady } from './exploration-state-rules.mjs';
import { stateRevealRoom, stateNoticer } from './exploration-state-vision.mjs';
import { BOSS_ENTRANCE_MS } from './exploration-state-values.mjs';
import { activeAtlasRun, triggerAtlasBreak, woodsmanArena, chartWoodsman } from '../common/atlas-hunt.mjs';

/** False until the player has stood at the boss room for BOSS_ENTRANCE_MS; the first such step opens the entrance. */
function stateEntranceHoldMs(env, state,run,pack) {
    if(pack.waiting.some(enemy=>enemy.atlasPhase>0))return 1050;
    if(woodsmanArena(state) && pack.waiting.some(chartWoodsman))
        return env.deps.WOODSMAN_BATTLE.intro.revealMs+env.deps.WOODSMAN_BATTLE.intro.speechMs;
    const seen=!run.source && Object.hasOwn(state.records?.actBest||{},run.zoneId);
    return seen?1200:BOSS_ENTRANCE_MS;
}

function stateBossAwake(env, state,run,o) {
    const room=o.map.rooms.find(row=>row.id===o.pack.roomId),open=env.memo.entrances.get(run);
    if(!stateAtBossRoom(o.map,room,state.gridPlayer))return false;
    if(!open || open.key!==o.pack.key || o.now<open.at) {
        const holdMs=stateEntranceHoldMs(env, state,run,o.pack);
        env.deps.groundLoot.beginBoss(run,o.pack,o.pack.waiting);
        env.memo.entrances.set(run,{key:o.pack.key,at:o.now,holdMs});stateRevealRoom(env, run,o.map,room);return false;
    }
    if(o.now-open.at<open.holdMs)return false;
    env.memo.entrances.delete(run);
    return true;
}

/** 난입 보스가 들이닥치는 동안(js/combat-room-invader.js) 그 방의 다른 무리도 기다린다. */
function stateHeldByEntrance(env, run,pack) {
    const open=env.memo.entrances.get(run);
    return !!open && !!open.roomId && open.key!==pack.key && open.roomId===pack.roomId;
}

/** 입장을 지금 연다: 처음 들어선 방의 난입과 싸우는 도중의 불청객처럼 주인공이 관문을 밟지 않는 입장. { at, holdMs, roomId } */
export function stateOpenEntrance(env, run,pack,o) {
    env.deps.groundLoot.beginBoss(run,pack,pack.waiting);
    env.memo.entrances.set(run,{key:pack.key,...o});
}

/** A visible boss keeps waiting through its entrance, and in background hunts set to stop before bosses. */
function stateHoldBoss(env, state,run,o) {
    if(stateHeldByEntrance(env, run,o.pack))return true;
    // 끝 방의 조용한 무리(quiet: 보스 없이 끝나는 한 줄 지도의 마지막 무리, js/combat-encounters.js createRoomPackOf)는 다른 방의 무리처럼 바로 덤빈다
    if((o.pack.stage===null && !o.pack.invader) || o.pack.quiet)return false;
    // Stop before transferring a visible boss: a strong build could otherwise kill it
    // in this same tick, before the replay's next safety-policy check can see it.
    return !stateBossAwake(env, state,run,o);
}

/** @returns {?{key:string, at:number, holdMs:number}} The boss entrance in progress (combat ms), if any. */
export function stateEntrance(env, run) {return run && env.memo.entrances.get(run) || null;}

// Apply to the entire waiting group on first contact, even on a ranged pull.
// The pack's saved index prevents reapplying the modifiers on later joins.
function startHuntGroup(run,pack) {
    const hunt=run.storyHunt;
    if (hunt?.pack!==pack.key || pack.encounterRoll!==undefined || hunt.paid) return;
    const roll=storyRoll(hunt);
    if (!roll) return;
    pack.encounterRoll=hunt.encounterRoll;
    rollEncounterGroup(pack.waiting,roll);
    if (roll.money) pack.waiting[0].encounterRoll=pack.encounterRoll;
}

/** Transfers the waiting enemies that notice the hero (noticer) into combat without re-rolling or respawning them. now = combat ms. */
export function stateEngage(env, state,now=env.deps.getCombatTime()) {
    const run=stateCurrent(state);if(!run || run.status!=='active')return [];
    const map=env.deps.actExplorationMap.forRun(run),noticed=stateNoticer(env, run,map,state.gridPlayer),added=[];
    for(const pack of run.packs) {
        if(!pack.waiting.length || !stateBossReady(run,pack))continue;
        const ready=pack.waiting.filter(noticed);
        if(!ready.length || stateHoldBoss(env, state,run,{map,pack,now}))continue;
        startHuntGroup(run,pack);
        env.deps.groundLoot.beginBoss(run,pack,ready);
        const ids=new Set(ready.map(enemy=>enemy.id));
        pack.waiting=pack.waiting.filter(enemy=>!ids.has(enemy.id));
        added.push(...ready);
    }
    if(added.length) {
        state.enemies.push(...added);
        beginAtlasPhase(state,added,now);
    }
    stateNoteJoins(env, added);
    return added;
}

function stateNoteJoins(env, added) {for(const enemy of added)if(enemy.isBoss)env.memo.joins.set(enemy,env.deps.getCombatTime());}

function beginAtlasPhase(owner,added,now) {
    const run=activeAtlasRun(owner);
    if (!run) return;
    const boss=added.find(enemy=>isProgressionBoss(enemy) && enemy.atlasPhase>(run.brokenPhase || 0));
    if (boss) triggerAtlasBreak(owner,boss,now);
}

/** Combat ms when a boss joined the fight this session (null when it was not seen joining: a restored save, another mode). */
export function stateJoinedAt(env, enemy) {return enemy && env.memo.joins.has(enemy) ? env.memo.joins.get(enemy) : null;}

/** Ordinary monsters that have not noticed the hero yet, within reach tiles of cell (Chebyshev). Bosses wait for their entrance. */
export function stateDormantNear(state,cell,reach) {
    const run=stateCurrent(state);if(!run || run.status!=='active')return [];
    return run.packs.filter(pack=>pack.stage===null && !pack.invader).flatMap(pack=>pack.waiting)
        .filter(enemy=>enemy.hp>0 && Math.max(Math.abs(enemy.gx-cell.gx),Math.abs(enemy.gy-cell.gy))<=reach);
}

/** An attack reached these monsters: the ones still waiting join the fight, like noticed ones. Others are left alone. */
export function stateWake(env,state,enemies) {
    const run=stateCurrent(state);if(!run || !enemies.length)return [];
    const ids=new Set(enemies.map(enemy=>enemy.id)),added=[];
    for(const pack of run.packs.filter(row=>row.stage===null && !row.invader)) {
        const struck=pack.waiting.filter(enemy=>ids.has(enemy.id));
        if(!struck.length)continue;
        startHuntGroup(run,pack);
        env.deps.groundLoot.beginBoss(run,pack,struck);
        pack.waiting=pack.waiting.filter(enemy=>!ids.has(enemy.id));
        added.push(...struck);
    }
    state.enemies.push(...added);
    return added;
}

/** 경계하는 무리 (data ACT_EXPLORATION_ALERT): a listening pack that has not noticed the hero hears a fight once a monster in
 * it is hurt within hearReach tiles of any member; every member then joins (wake). Returns those members, none outside a map. */
export function stateAlerted(env, state) {
    const run=stateCurrent(state);if(!run || run.status!=='active')return [];
    const packs=run.packs.filter(pack=>pack.alert && pack.waiting.length);
    const hurt=packs.length ? state.enemies.filter(enemy=>enemy.hp>0 && enemy.hp<enemy.maxHp).concat(env.memo.deathNoises.get(run)||[]) : [];
    env.memo.deathNoises.delete(run);
    const reach=env.deps.ACT_EXPLORATION_ALERT.hearReach;
    const hears=enemy=>hurt.some(source=>Math.max(Math.abs(enemy.gx-source.gx),Math.abs(enemy.gy-source.gy))<=reach);
    return packs.filter(pack=>pack.waiting.some(hears)).flatMap(pack=>pack.waiting);
}

/** Death is idempotent; waiting enemies cannot be killed by an unrelated event. */
export function stateRecordDeath(env, state,enemy) {
    const run=stateCurrent(state);
    if(!run || run.completionApplied || !['active','cleared'].includes(run.status) || enemy.hp>0)return false;
    const pack=run.packs.find(row=>row.key===enemy.explorationPack);
    if(!pack || pack.waiting.some(row=>row.id===enemy.id))return false;
    const index=pack.aliveIds.indexOf(enemy.id);if(index<0)return false;
    pack.aliveIds.splice(index,1);
    answerIncidentKill(state,run,pack,enemy);
    env.deps.groundLoot.finishBoss(state,run,enemy);
    stageSuccessor(env,state,run,enemy);
    stateNoteDeathNoise(env, run,enemy);
    const bosses=run.packs.filter(row=>row.stage!==null);
    if(bosses.every(row=>row.aliveIds.length===0) && !env.deps.objects.active(run))run.status='cleared';
    return true;
}

function answerIncidentKill(state,run,pack,enemy) {
    fieldRoomDeath(run,pack,enemy,state.enemies);
    const site=pack.objectId ? fieldSite(run,pack,enemy,state.enemies) : pack;
    const burst=!!pack.reserve && !pack.aliveIds.length;
    answerExpeditionKill(state,run,pack,enemy);
    if (!site || site.encounterRoll===undefined) return;
    const roll=encounterRoll(site);
    if (!burst) encounterLoss(roll,pack,enemy,state.enemies);
    else if(roll?.effects?.includes('brood'))pack.waiting.forEach(e=>{e.attackTimer=1;});
}

function fieldSite(run,pack,enemy,enemies) {
    const site=run.objects.entries.find(row=>row.id===pack.objectId);
    if (site?.play) fieldDeath(site,enemy,enemies,pack);
    if (site && !pack.aliveIds.length && fieldProcession(site)) site.lastEcho=waveElement(enemy);
    return site;
}

function answerExpeditionKill(state,run,pack,enemy) {
    if (!run.source?.pocket || pack.stage !== null) return;
    const effect = atlasExpeditions[run.source.pocket][Number(pack.roomId.slice(1))-1]?.[2];
    if (!effect) return;
    const burst = pack.reserve && pack.aliveIds.length === 0;
    const marks = state.isBackgroundCalculation ? null : rememberPulse(run,pack,enemy,effect,burst);
    crackComb(pack,enemy,marks);
    if (burst) releaseReserve(pack);
    applyKillResponse(state.enemies,pack,enemy,effect,marks);
    if (!pack.aliveIds.length) passRootEcho(state,run,pack,enemy);
}

// Only a cleared room (not the gap before reinforcements) echoes. Mutate waiting units once.
function passRootEcho(state,run,pack,enemy) {
    const site=state.atlas?.run?.passages?.sites.find(s=>s.used && s.type===run.source.pocket);
    if (!site?.graft) return;
    const next=run.packs[run.packs.indexOf(pack)+1]?.waiting[0];
    inheritWave(next,waveElement(enemy));
}

function rememberPulse(run,pack,enemy,effect,burst) {
    const shells = burst && pack.encounter === 'hive' ? pack.reserve.map(row => ({
        gx:row.gx, gy:row.gy, guard:row.isElite || row.monsterVisualId === 'hive-guard'
    })) : [];
    const marks = [];
    Object.defineProperty(pack,'echoFx',{configurable:true,
        value:{gx:enemy.gx,gy:enemy.gy,at:run.motionTimeMs,effect,burst:!!burst,shells,marks}});
    return marks;
}

function weaken(target, share) {
    target.hp = Math.max(1, target.hp - Math.ceil(target.maxHp * share));
}

function crackComb(pack,enemy,marks) {
    if (pack.encounter !== 'hive' || !pack.reserve) return;
    for (const larva of pack.reserve) {
        if (larva.hp !== larva.maxHp || Math.max(Math.abs(larva.gx-enemy.gx),Math.abs(larva.gy-enemy.gy))>2) continue;
        weaken(larva,.2);
        marks?.push({gx:larva.gx,gy:larva.gy});
    }
}

function applyKillResponse(enemies,pack,enemy,effect,marks) {
    let nearest, distance = Infinity;
    for (const target of enemies) {
        if (target.hp <= 0 || target.explorationPack !== pack.key) continue;
        if (effect === 'siphon') {
            const d = (target.gx-enemy.gx)**2 + (target.gy-enemy.gy)**2;
            if (d < distance) { nearest = target; distance = d; }
        } else respondToKill(target,enemy,effect,marks);
    }
    if (nearest) {
        nearest.hp = Math.min(nearest.maxHp, nearest.hp + Math.ceil(nearest.maxHp*.12));
        marks?.push({gx:nearest.gx,gy:nearest.gy});
    }
}

function respondToKill(target,enemy,effect,marks) {
    const near = Math.max(Math.abs(target.gx-enemy.gx),Math.abs(target.gy-enemy.gy)) <= 3;
    if (effect === 'ebb' && near) target.attackTimer = 0;
    if (effect === 'fracture' && near) weaken(target,.12);
    if (effect === 'flare' && near) target.damageMul *= 1.09;
    if (effect === 'vein' || effect === 'reverse') return terrainResponse(target,enemy,effect,near,marks);
    respondToPackKill(target,enemy,effect);
}

function terrainResponse(target,enemy,effect,near,marks) {
    if (effect === 'vein' && (target.gx===enemy.gx || target.gy===enemy.gy)) {
        weaken(target,.18);
        marks?.push({gx:target.gx,gy:target.gy});
    }
    if (effect === 'reverse' && near && isCharging(target)) {
        target.attackTimer = 1 - target.attackTimer;
        marks?.push({gx:target.gx,gy:target.gy});
    }
}

function isCharging(target) {
    return !target.attackCast && target.attackTimer>=0 && target.attackTimer<1;
}

function respondToPackKill(target,enemy,effect) {
    if (effect === 'swarm') target.attackSpeedVar *= 1.08;
    if (effect === 'drain') target.hp = Math.min(target.maxHp,target.hp+Math.ceil(target.maxHp*.07));
    if (effect === 'regrow') target.regenRate = (target.regenRate || 0)+.002;
    if (effect === 'rush') target.attackTimer = Math.max(target.attackTimer,.7);
    if (effect === 'rally') target.damageMul *= enemy.isElite ? .72 : 1.06;
}

function stageSuccessor(env,state,run,enemy) {
    if (enemy.bossLifeId || !(enemy.atlasPhase+1<enemy.atlasPhaseCount)) return;
    const next=run.packs.find(pack=>pack.stage===enemy.atlasPhase+1)?.waiting[0];
    if (!next) return;
    const map=env.deps.actExplorationMap.forRun(run);
    const probe={...next,gx:enemy.gx,gy:enemy.gy}, cells=env.deps.getGridUnitCells(probe);
    const occupied=[state.gridPlayer,...state.enemies,...(state.summons || [])].filter(row=>row && row!==enemy);
    const blocked=new Set(occupied.flatMap(row=>env.deps.getGridUnitCells(row)).map(cell=>env.deps.gridCellKey(cell.gx,cell.gy)));
    if (cells.length!==env.deps.getGridUnitCells(next).length) return;
    if (cells.every(cell=>env.deps.actExplorationMap.walkable(map,cell) && !blocked.has(env.deps.gridCellKey(cell.gx,cell.gy))))
        Object.assign(next,{gx:enemy.gx,gy:enemy.gy});
}

/** Remembers where a monster died while a listening pack still waits (read once by alerted). */
function stateNoteDeathNoise(env, run,enemy) {
    if(!run.packs.some(pack=>pack.alert && pack.waiting.length))return;
    const cells=env.memo.deathNoises.get(run)||[];
    cells.push({gx:enemy.gx,gy:enemy.gy});env.memo.deathNoises.set(run,cells);
}

/** Keep surviving optional monsters owned when the completed map stops rendering combat. */
export function stateRetireCombat(state) {
    const run=stateCurrent(state);
    for(const enemy of state.enemies.filter(row=>row.hp>0)) {
        const pack=run.packs.find(row=>row.key===enemy.explorationPack);
        if(pack)pack.waiting.push(enemy);
    }
    state.enemies=[];
}
