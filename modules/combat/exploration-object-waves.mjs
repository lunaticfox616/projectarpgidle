import { fieldCast, fieldMarker, fieldAnchor, dressFieldGroup, waveInterval } from './field-play.mjs';
import { fieldProcession, incidentGroups, objectWaveCount, hatchSide, quenchedForge } from '../common/field-groups.mjs';
import { fieldEnemies, relics } from '../data/field-incidents.mjs';
import { inheritWave, shieldLeader } from '../common/last-echo.mjs';
import { encounterRoll, rollEncounterEnemy, rollEncounterGroup } from '../common/encounter-roll.mjs';
import { objectDistance } from './exploration-object-rules.mjs';

export function objectSpawnCells(env, run,row,count=objectWaveSize(run,row)) {
    const map=env.deps.actExplorationMap.forRun(run),room=map.rooms.find(r=>r.id===row.roomId);
    // Every grid holder: the hero and its reserved step, living enemies, waiting packs, standing objects and summons.
    const occupied=env.deps.getGridBlockedCells();
    const cells=[];
    for(let y=-room.radiusY;y<=room.radiusY;y++)for(let x=-room.radiusX;x<=room.radiusX;x++) {
        const c={gx:room.gx+x,gy:room.gy+y};
        if(env.deps.actExplorationMap.walkable(map,c,true)&&objectDistance(c,env.owner.gridPlayer)>1&&!occupied.has(`${c.gx},${c.gy}`))cells.push(c);
    }
    return formation(cells,row,env.owner.gridPlayer,count);
}

// Choose from the same legal cells as the warning pass. A wall can shorten a
// pincer or displace a reflection, never prevent the wave from entering.
function formation(cells,row,hero,count) {
    if (!['ambush','mirror','nest','sealed'].includes(row.kind))
        return cells.sort((a,b)=>objectDistance(a,row)-objectDistance(b,row)).slice(0,count);
    const chosen=[];
    while (cells.length && chosen.length<count) {
        const at=fieldAnchor(row,hero,chosen.length) || waveAnchor(row,hero,chosen.length);
        let best=0, cost=Infinity;
        for (let i=0;i<cells.length;i++) {
            const d=objectDistance(at,cells[i])*4+objectDistance(cells[i],row);
            if (d<cost) { best=i; cost=d; }
        }
        chosen.push(cells.splice(best,1)[0]);
    }
    return chosen;
}

function waveAnchor(row,hero,i) {
    const side=i%2 ? 1 : -1;
    if (row.kind==='ambush') return {gx:hero.gx+2*side,gy:hero.gy+Math.floor(i/2)};
    if (row.kind==='nest') return {gx:row.gx+hatchSide(row),gy:row.gy};
    const dx=Math.sign(row.gx-hero.gx),dy=Math.sign(row.gy-hero.gy);
    if (row.kind==='mirror') {
        const direction=row.wave%2 ? -2 : 2;
        return {gx:hero.gx+dx*direction,gy:hero.gy+dy*direction};
    }
    // Keep the key guard by the chest, with the escort arrayed to either side.
    const wing=side*Math.ceil(i/2);
    return {gx:row.gx-dx+dy*wing,gy:row.gy-dy-dx*wing};
}

export function objectWaveSize(run,row) {
    return incidentGroups(row)?.[row.wave] ?? ((row.kind==='ambush'?4:3)+run.objects.seed%2);
}

function assignedRoles(recipe,row) {
    const count=incidentGroups(row)?.[row.wave];
    if(row.kind==='nest')return broodRoles(recipe,row.wave,count);
    if(row.kind==='mirror')return [recipe.ambush[0],recipe.ambush[2],recipe.ambush[3]];
    if(row.kind==='forge')return row.wave===objectWaveCount(row)-1 ? [fieldEnemies.guardian] : fieldEnemies.stokers;
    if(row.kind==='sealed')return sealedRoles(row,count);
    if(row.kind==='ambush')return ambushRoles(row);
}

function broodRoles(recipe,wave,count) {
    const brood=recipe.nest[Math.min(wave,recipe.nest.length-1)];
    return count===1 ? [brood[1]] : brood;
}

function ambushRoles(row) {
    if(fieldProcession(row) && encounterRoll(row).base.id==='gear')
        return row.wave ? fieldEnemies.snipers : [fieldEnemies.keeper];
}

function sealedRoles(row,count) {
    if(encounterRoll(row)?.unique)return [fieldEnemies.keeper,...fieldEnemies.escort];
    if(count===1 && row.wave>0)return [fieldEnemies.keeper];
    return fieldEnemies.escort;
}

function waveRoster(recipe,row) {
    if(row.kind==='bell')return recipe.ambush.slice(row.wave).concat(recipe.ambush.slice(0,row.wave));
    return recipe.ambush;
}

/** One seed per wave: only createEnemy's group index varies. Adding index here too made every member a wisp together.
 * The saved map owns the biome, including an abyss run whose current depth might already have changed. */
export function objectWavePlan(env, run,row,zone) {
    if(!['act','abyss'].includes(zone.type))return null;
    const act=zone.type==='act'?run.act:(run.source?.style==='act'?run.source.act:null);
    if(!Number.isInteger(act)||!Object.hasOwn(env.deps.MONSTER_COMBAT_ROLES.objectEncounters,act))throw Error('탐험 사건의 액트 생태가 잘못되었습니다.');
    const recipe=env.deps.MONSTER_COMBAT_ROLES.objectEncounters[act];
    const fixed=chooseRoles(recipe,row);
    return {at:Math.abs(env.deps.hashSeed(`${run.objects.seed}:${row.id}:${row.kind==='mirror'?0:row.wave}:${run.zoneId}:object-wave`))%100,
        roster:fixed || waveRoster(recipe,row),fixed:!!fixed};
}

function chooseRoles(recipe,row) {
    return (row.play && fieldCast(row,recipe)) || assignedRoles(recipe,row);
}

function objectWaveMarker(row,index,plan) {
    const marker={at:plan?plan.at:row.wave*11+index,count:1,boss:false,elite:false,storyStage:null};
    if(plan) {
        const id=plan.roster[index%plan.roster.length];
        if(plan.fixed)marker.fieldVisualId=id;
        else marker.packVisualId=id;
    }
    return fieldMarker(row,marker,index);
}

export function objectCreateMember(env,zone,row,index,plan) {
    const enemy = env.deps.createEnemy(zone,objectWaveMarker(row,index,plan),index);
    return rollEncounterEnemy(enemy,encounterRoll(row),index);
}

export function objectCreateWave(env, run,row,zone,plan) {
    const group=Array.from({length:objectWaveSize(run,row)},(_,index)=>
        env.deps.createEnemy(zone,objectWaveMarker(row,index,plan),index));
    const roll=encounterRoll(row);
    rollEncounterGroup(group,roll);
    if(!row.play && row.kind==='nest' && group.length===1 && row.wave>0)group[0].fieldForm='brood';
    if(relics[row.kind] || row.kind==='nest' && row.wave>1)group.forEach(enemy=>shapeRelicWave(enemy,row));
    if(fieldProcession(row)) dressProcession(group,row,roll);
    if(row.play) dressFieldGroup(row,group);
    return group;
}

function equipProcession(group,row) {
    if(row.kind==='mirror' && row.wave>0)group.forEach(e=>shieldLeader(e,.3));
    if(group.length!==1)return;
    shieldLeader(group[0],.55);
    group[0].damageMul*=1.15;
}

function dressProcession(group,row,roll) {
    const lead=group[0], base=roll.base.id;
    if(base==='gear')equipProcession(group,row);
    if(base==='currency')for(const enemy of group) {
        enemy.attackSpeedVar*=1.12;
        enemy.maxHp=enemy.hp=Math.ceil(enemy.maxHp*.92);
    }
    if(row.wave>0 && (base==='treasure' || row.kind==='ambush'))
        group.forEach(e=>{e.attackTimer=Math.max(e.attackTimer,.8);});
    lead.encounterSparks=roll.base.color;
    if(!row.play && row.wave>0 && !quenchedForge(row))inheritWave(lead,row.lastEcho);
}

function shapeRelicWave(enemy,row) {
    const last=row.wave===objectWaveCount(row)-1;
    if(row.kind==='mirror' && row.wave) {
        enemy.attackSpeedVar*=1+.18*row.wave;
        enemy.fieldForm='reflection';
        enemy.encounterOutline=enemy.encounterSparks='#75dce1';
    }
    if(row.kind==='bell') {
        enemy.attackTimer=row.wave===4?1:.2*row.wave;
        enemy.encounterSparks='#d8abff';
    }
    if(last && (row.kind==='forge'||enemy.fieldForm==='brood')) shapeGuardian(enemy,row);
}

function shapeGuardian(enemy,row) {
    enemy.maxHp*=2;
    enemy.hp=enemy.maxHp;
    const cold=quenchedForge(row);
    if (!cold && !row.play) enemy.damageMul*=1.2;
    enemy.encounterSparks=cold?'#92e3fc':'#ffc960';
    if(row.kind==='forge')enemy.encounterOutline=cold?'#92e3fc':'#ff862c';
}

export function* objectSpawn(env, run,row) {
    const count=objectWaveSize(run,row);
    const cells=objectSpawnCells(env, run,row,count);
    if(cells.length<count){row.remainingMs=200;return;}
    const key=`${row.id}:${row.wave+1}`,zone=env.deps.getZone(run.zoneId),plan=objectWavePlan(env, run,row,zone);
    const enemies=objectCreateWave(env, run,row,zone,plan);
    enemies.forEach((enemy,index)=>Object.assign(enemy,cells[index],
        {explorationPack:key,gridMoveTimer:0,regenBank:0,spawnStamp:env.deps.getBattleSpawnStamp()}));
    if(plan)env.deps.explorationPackFormation.placeRanks(enemies,{front:env.owner.gridPlayer});
    run.packs.push({key,roomId:row.roomId,stage:null,waiting:[],aliveIds:enemies.map(e=>e.id),eliteIds:[],objectId:row.id,objectWave:row.wave+1});
    env.owner.enemies.push(...enemies);row.wave++;row.phase='active';row.remainingMs=waveInterval(row);
    if (row.play==='hosts' && row.wave>1) row.husks?.shift();
    (yield {kind:'dispatchRuntimeEvent',args:['exploration-object',{kind:'spawn',objectKind:row.kind,encounterRoll:row.encounterRoll,wave:row.wave,name:env.deps.state.name(row)}]});
}
