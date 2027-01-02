import { shieldLeader } from '../common/last-echo.mjs';
import { encounterRoll, rollEncounterGroup } from '../common/encounter-roll.mjs';
import { bellBossPending } from '../common/field-groups.mjs';
import { objectDistance } from './exploration-object-rules.mjs';
import { objectReward } from './exploration-object-rewards.mjs';
import { stateGateSealed } from './exploration-state-rules.mjs';

const MAX_ACTIVE=9;

// Keep each monster in its original pack ledger. A death empties the actual source room.
function available(pack,roomId) {
    return pack.stage===null && pack.roomId!==roomId && pack.waiting.length>0 &&
        pack.waiting.length===pack.aliveIds.length && !pack.encounter && !pack.invader &&
        !pack.objectId && !pack.reserve && !pack.rescue && !pack.anchor;
}

function bellSources(run,row,map) {
    const rooms=new Map(map.rooms.map(room=>[room.id,room]));
    const distance=p=>objectDistance(rooms.get(p.roomId),row);
    // Don't pull a recording or hunt group away from its shrine and stack the bell's affixes.
    const hunt=run.storyHunt;
    const sorted=run.packs.filter(p=>p.key!==hunt?.pack && p.key!==hunt?.record && available(p,row.roomId))
        .sort((a,b)=>distance(a)-distance(b));
    const chosen=[];
    let count=0;
    for (const pack of sorted) {
        if (count>=18) break;
        chosen.push(pack);
        count+=pack.waiting.length;
    }
    return chosen;
}

function finalVisitor(run,packs) {
    const bosses=run.packs.filter(p=>p.stage!==null);
    if (bosses.length!==1 || bosses[0].stage!==0 || run.sealed) return null;
    if (bosses[0].waiting.length!==1 || bosses[0].aliveIds.length!==1 || !bosses[0].waiting[0].isBoss) return null;
    if (run.packs.some(p=>p.stage===null && !packs.includes(p) && p.eliteIds.some(id=>p.aliveIds.includes(id)))) return null;
    return bosses[0];
}

function isFieldBell(row) {
    return row.kind==='bell' && !row.wave && !encounterRoll(row)?.unique;
}

export function ringFieldBell(env,run,row) {
    if (!isFieldBell(row) || !run.rooms || run.bossLoot || run.source) return;
    const packs=bellSources(run,row,env.deps.actExplorationMap.forRun(run));
    if (!packs.length) return;
    const boss=run.objects.seed%10===0 ? finalVisitor(run,packs) : null;
    if (boss) packs.push(boss);
    const keys=packs.map(p=>p.key);
    row.chime={keys,entered:0,total:packs.reduce((n,p)=>n+p.aliveIds.length,0),boss:!!boss};
    run.bossLoot={roomId:row.roomId,packKey:keys[0],bellKeys:keys,pendingLoot:[]};
}

function arrivalCells(env,run,row,visitor) {
    const map=env.deps.actExplorationMap.forRun(run),room=map.rooms.find(r=>r.id===row.roomId);
    const doors=map.doors.filter(d=>d.room===room.index);
    const index=row.play==='peal' ? Number(!!row.chime.answer) : row.chime.entered;
    const gate=doors[index%doors.length]?.landings[0] || room;
    const blocked=env.deps.getGridBlockedCells(),spots=[];
    const size=env.deps.getGridUnitFootprint(visitor),terrain=env.deps.getGridPlacementTerrain();
    for (let y=-room.radiusY;y<=room.radiusY-size.rows+1;y++) {
        for (let x=-room.radiusX;x<=room.radiusX-size.columns+1;x++) {
            const spot={gx:room.gx+x,gy:room.gy+y};
            if (objectDistance(spot,env.owner.gridPlayer)<2) continue;
            if (env.deps.canPlaceGridFootprint(blocked,spot.gx,spot.gy,size,terrain)) spots.push(spot);
        }
    }
    return spots.sort((a,b)=>objectDistance(a,gate)-objectDistance(b,gate));
}

// A bell calls the likeness of the boss, never the occupant of the last room.
// The last key holds the loot until the challenger can actually land.
function bindBellVisitor(run,row,source,enemy) {
    const key=`${row.id}:1`;
    row.wave=1;
    Object.assign(enemy,{explorationPack:key,uninvited:true,regenBank:0});
    run.packs.push({key,roomId:row.roomId,stage:null,waiting:[],aliveIds:[enemy.id],eliteIds:[],objectId:row.id,objectWave:1});
    row.chime.keys=row.chime.keys.map(k=>k===source.key?key:k);
    run.bossLoot.bellKeys=row.chime.keys;
}

// A pre-split save may be inside the breach or in the brief payout delay.
// Keep the active enemy's health and id. Only the missing room occupant is new.
function resumeBreach(env,run,row) {
    if (!row.chime.boss || row.wave) return;
    const source=run.packs.find(p=>p.stage===0 && row.chime.keys.includes(p.key));
    if (!source || source.waiting.length) return;
    const visitor=env.owner.enemies.find(e=>e.hp>0 && source.aliveIds.includes(e.id));
    const room=env.deps.actExplorationMap.forRun(run).rooms.find(r=>r.id===source.roomId);
    const enemy=env.deps.createEnemy(env.deps.getZone(run.zoneId),{at:0,count:1,boss:true,storyStage:0,plainBoss:true},0);
    Object.assign(enemy,{gx:room.gx,gy:room.gy,explorationPack:source.key,gridMoveTimer:0,regenBank:0,spawnStamp:0});
    source.aliveIds=[enemy.id];source.waiting=[enemy];
    if (visitor) bindBellVisitor(run,row,source,visitor);
    else row.chime.keys=row.chime.keys.filter(k=>k!==source.key);
}

function bellVisitor(env,run,row,pack) {
    const zone=env.deps.getZone(run.zoneId);
    const enemy=env.deps.createEnemy(zone,{at:0,count:1,boss:true,storyStage:0,plainBoss:true},0);
    if (pack.waiting[0].footprint) enemy.footprint={...pack.waiting[0].footprint};
    bindBellVisitor(run,row,pack,enemy);
    return [enemy];
}

function sendVisitors(env,run,row,pack,roomLeft) {
    if (pack.stage===0 && stateGateSealed(run)) return null;
    const spots=arrivalCells(env,run,row,pack.waiting[0]);
    if (!spots.length) return null;
    const group=pack.stage===0 ? bellVisitor(env,run,row,pack) : pack.waiting.splice(0,Math.min(spots.length,4,roomLeft));
    if (pack.stage===null) {
        rollEncounterGroup(group,encounterRoll(row));
        if (row.play==='vigil') vigilGuard(group);
    }
    group.forEach((enemy,i)=>Object.assign(enemy,spots[i],{
        spawnStamp:env.deps.getBattleSpawnStamp(),gridMoveTimer:0,attackTimer:Math.max(.55,enemy.attackTimer)
    }));
    row.chime.entered+=group.length;
    env.owner.enemies.push(...group);
    return {kind:'spawn',objectKind:'bell',name:env.deps.state.name(row),wave:row.chime.entered,
        encounterRoll:row.encounterRoll,cell:spots[0],breach:pack.stage!==null,count:group.length};
}

// Hold the existing warning clock until the last summoned group dies.
// Only the bell's source packs count, even if another room still has enemies.
export function bellWaitingForKills(run,row) {
    return bellBossPending(row) && run.packs.some(p=>
        p.stage===null && p.aliveIds.length && row.chime.keys.includes(p.key));
}

function pendingVisitors(run,row) {
    const sources=row.chime.keys.map(key=>run.packs.find(p=>p.key===key));
    const pack=sources.find(p=>p.waiting.length);
    if (pack?.stage===0 && sources.some(p=>p.stage===null && p.aliveIds.length)) return null;
    return pack;
}

// A boss without room to land stays in its own room. Never unlock the map or pay for that boss.
function* leaveBossBehind(env,run,row,pack) {
    const cache=run.bossLoot;
    cache.bellKeys=cache.bellKeys.filter(key=>key!==pack.key);
    env.deps.actExplorationState.groundLoot.finishBoss(env.owner,run,row);
    delete row.chime;
    yield* objectReward(env,run,row);
}

// The warning holds the door lock even in the gap between groups.
export function* advanceFieldBell(env,run,row) {
    resumeBreach(env,run,row);
    const pack=pendingVisitors(run,row);
    if (pack===undefined && !run.bossLoot) {
        delete row.chime;
        yield* objectReward(env,run,row);
        return;
    }
    row.remainingMs=200;
    const roomLeft=MAX_ACTIVE-env.owner.enemies.length;
    if (!pack || roomLeft<=0) return;
    const message=sendVisitors(env,run,row,pack,roomLeft);
    if (!message && pack.stage===0 && !env.owner.enemies.length) return yield* leaveBossBehind(env,run,row,pack);
    if (!message) return;
    row.remainingMs=bellInterval(row,env.deps.state.warningMs.bell);
    yield {kind:'dispatchRuntimeEvent',args:['exploration-object',message]};
}

function bellInterval(row,normal) {
    if (bellBossPending(row)) return normal;
    if (row.play==='toll') return Math.max(300,normal-25*row.chime.entered);
    if (row.play==='peal') {
        row.chime.answer=!row.chime.answer;
        return row.chime.answer ? 260 : 860;
    }
    return normal;
}

function vigilGuard(group) {
    group[0].encounterOutline='#d8abff';
    for (const enemy of group.slice(1)) {
        shieldLeader(enemy,.22);
        enemy.bellGuard=group[0].id;
    }
}
