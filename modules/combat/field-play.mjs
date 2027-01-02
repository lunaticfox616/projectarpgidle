import { fieldEnemies } from '../data/field-incidents.mjs';
import { forgeTemper } from '../data/field-plays.mjs';
import { objectWaveCount } from '../common/field-groups.mjs';
import { encounterRoll } from '../common/encounter-roll.mjs';
import { encounterLoss } from '../common/encounter-traits.mjs';
import { shieldLeader, waveElement, validEcho } from '../common/last-echo.mjs';

// A reflection only borrows the appearance and combat trait, never the source's
// identity, elite credit, scripted drops or ownership of a room.
function keepReflection(row,enemy) {
    const look=enemy.spriteVariantId;
    if (!look || enemy.critter || enemy.fieldForm==='reflection') return;
    const glass=row.glass ??= [];
    const sample={look,trait:enemy.trait?.id,ele:validEcho(enemy.ele)?enemy.ele:undefined};
    storeSample(glass,sample,row.play);
}

function storeSample(glass,sample,play) {
    if (play==='glass') {
        if (glass.length<3) glass.push(sample);
        return;
    }
    if (sample.trait) glass.unshift(sample);
    else if (glass.length<4) glass.push(sample);
    if (glass.length>4) glass.pop();
}

export function fieldRoomDeath(run,pack,enemy,enemies) {
    if (run.bossLoot?.bellKeys) bellDeath(run,pack,enemy,enemies);
    if (pack.stage!==null || enemy.isBoss || pack.objectId) return;
    const glass=run.objects?.entries.find(r=>r.kind==='mirror' && r.play && r.phase==='ready');
    if (glass && glass.roomId===pack.roomId) keepReflection(glass,enemy);
}

function bellDeath(run,pack,enemy,enemies) {
    for (const guard of enemies) if (guard.bellGuard===enemy.id) {
        guard.energyShield=Math.max(0,guard.energyShield-Math.ceil(guard.maxHp*.22));
        delete guard.bellGuard;
    }
    // Object-owned waves already resolve their roll in answerIncidentKill.
    if (pack.objectId || !run.bossLoot.bellKeys.includes(pack.key)) return;
    const bell=run.objects.entries.find(row=>row.chime);
    if (bell) encounterLoss(encounterRoll(bell),pack,enemy,enemies,false);
}

function absorb(queen,enemy) {
    queen.feasts=Math.min(6,(queen.feasts||0)+1);
    queen.ele=enemy.ele;
    queen.attackTimer=1;
    if (enemy.encounterRank%2) shieldLeader(queen,.05);
    else queen.attackSpeedVar*=1.08;
    queen.encounterOutline=forgeTemper[queen.ele]?.color;
}

export function fieldDeath(row,enemy,enemies,pack) {
    if (row.kind==='nest') return hatchDeath(row,enemy,enemies,pack);
    if (row.kind==='mirror' && pack.objectWave===1) keepReflection(row,enemy);
    if (row.kind==='forge' && pack.objectWave<objectWaveCount(row)) bankEmber(row,enemy);
    if (row.play==='lock' && enemy.encounterRank===0)
        for (const guard of enemies) if (guard.explorationPack===pack.key) guard.energyShield=0;
}

function bankEmber(row,enemy) {
    const ele=waveElement(enemy);
    if (validEcho(ele) && (row.coals?.length||0)<3) (row.coals??=[]).push(ele);
}

function hatchDeath(row,enemy,enemies,pack) {
    if (row.play==='gold') {
        row.goldKilled=Math.min(4,(row.goldKilled||0)+1);
        row.scatterAt={gx:enemy.gx,gy:enemy.gy};
    }
    if (enemy.parasiteHost) (row.husks??=[]).push({gx:enemy.gx,gy:enemy.gy});
    if (row.play==='brood' && pack.objectWave===1 && enemy.fieldForm==='brood') row.broodDead=true;
    if (row.play!=='devour') return;
    const queen=enemies.find(e=>e.explorationPack===pack.key && e.fieldForm==='brood' && e.hp>0);
    if (queen) absorb(queen,enemy);
}

export function fieldCast(row,recipe) {
    if (['mirror','ambush'].includes(row.kind) && row.play!=='volley') return recipe.ambush;
    if (row.play==='hosts' && row.wave===0) return recipe.ambush;
    if (['devour','brood'].includes(row.play)) return recipe.nest[0];
    if (row.play==='volley' || row.play==='snare') return row.wave ? fieldEnemies.snipers : [fieldEnemies.keeper];
    if (['lock','theft'].includes(row.play)) return [fieldEnemies.keeper,...fieldEnemies.escort];
}

export function fieldMarker(row,marker,i) {
    if (!row.play || row.kind!=='mirror' || !row.wave || !row.glass?.length) return marker;
    const n=row.play==='twin' ? Math.floor(i/2) : i;
    const sample=row.glass[n%row.glass.length];
    marker.fieldVisualId=sample.look;
    marker.reflectedTrait=sample.trait;
    return marker;
}

function raiseBrood(e,i,row) {
    if (!i && !row.wave) {
        e.fieldForm='brood';
        e.maxHp=e.hp=Math.ceil(e.maxHp*1.8);
        if (row.play==='devour') e.incidentShell=6;
        return;
    }
    e.fieldForm='larva';
    e.hp=e.maxHp=Math.ceil(e.maxHp*.48);
    if (row.play==='devour') e.ele=['fire','light','chaos','cold','phys'][i%5];
}

function startFlight(e,i) {
    e.fieldForm='runner';
    e.flightCorner=i%4;
    e.flightMs=2200;
    e.encounterOutline='#ffcf56';
}

function nestForm(row,e,i) {
    switch(row.play) {
        case 'gold': startFlight(e,i); break;
        case 'hosts':
            if (!row.wave) {e.parasiteHost=true;e.encounterOutline='#c4dc78';break;}
            e.attackTimer=.85;
            e.fieldForm='larva';
            break;
        case 'brood': case 'devour': raiseBrood(e,i,row);break;
        default:
            e.fieldForm='larva';
            e.maxHp=e.hp=Math.ceil(e.maxHp*.68);
            e.attackSpeedVar*=1.18;
    }
}

function temper(e,element) {
    if (!validEcho(element)) return;
    e.ele=element;
    e.temper=element;
    e.encounterSparks=e.encounterOutline=forgeTemper[element].color;
    if (element==='cold' || element==='phys') return;
    e.attackKind='ranged';
    e.attackRange=element==='light'?5:3;
    e.attackDelivery=element==='fire'?'magicCell':'projectileCell';
    if (element==='chaos') e.leechPct=Math.max(8,e.leechPct||0);
}

function fireKiln(row,group) {
    if (row.wave!==objectWaveCount(row)-1) return;
    const coals=row.coals||[];
    group.forEach((e,i)=>{
        const ele=row.play==='crucible'?coals[i]:row.lastEcho;
        if (ele!=='cold') e.damageMul*=1.2;
        temper(e,ele);
        if (row.play==='temper') shieldLeader(e,.08*coals.filter(c=>c!=='cold').length);
    });
}

function openChest(row,group) {
    if (row.play==='lock') {
        group[0].encounterBearer=true;
        group.slice(1).forEach(e=>shieldLeader(e,.55));
    }
    if (row.play==='theft') startFlight(group[0],0);
    if (row.play==='snare' && row.wave) group.forEach(e=>{e.attackTimer=.94;});
}

function mirrorCopies(row,group) {
    if (!row.wave || !row.glass?.length) return;
    group.forEach((e,i)=>{
        const n=row.play==='twin'?Math.floor(i/2):i;
        const memory=row.glass[n%row.glass.length];
        if (validEcho(memory.ele)) e.ele=memory.ele;
        if (row.play==='glass') e.attackTimer=Math.max(0,1-i*.28);
    });
}

export function dressFieldGroup(row,group) {
    switch(row.kind) {
        case 'sealed':openChest(row,group);break;
        case 'nest':group.forEach((e,i)=>nestForm(row,e,i));break;
        case 'mirror':mirrorCopies(row,group);break;
        case 'forge':fireKiln(row,group);break;
        case 'ambush':
            group.forEach(e=>{e.attackTimer=row.play==='flank'?.55:.85;});
            break;
    }
}

// An active group may overlap the next. The same 100 ms clock is used in replay.
const intervals={snare:420,volley:650,hunt:750,brood:1200};
export function waveInterval(row) {
    if (row.wave>=objectWaveCount(row)) return 0;
    return intervals[row.play] || 0;
}

export function fieldReinforcement(row,ms) {
    if (row.wave>=objectWaveCount(row) || !ms || row.broodDead) return false;
    if (row.play==='hosts') return !!row.husks?.length;
    if (!waveInterval(row)) return false;
    row.remainingMs=Math.max(0,row.remainingMs-ms);
    return row.remainingMs===0;
}

export function fieldAnchor(row,hero,index) {
    if (row.play==='hosts' && row.husks?.length) return row.husks[0];
    const side=index%2 ? 1 : -1;
    if (['swarm','gold','devour'].includes(row.play))
        return {gx:row.gx+(1+Math.floor(index/4))*side,gy:row.gy+(index%4<2?1:-1)};
    if (['flank','twin'].includes(row.play))
        return {gx:hero.gx+side*2,gy:hero.gy+Math.floor(index/2)};
    return rearAnchor(row,hero,index);
}

function rearAnchor(row,hero,index) {
    if (row.play==='glass') {
        const dir=(Math.sign(row.gx-hero.gx)||1)*(row.wave?-1:1);
        return {gx:hero.gx+dir*2,gy:hero.gy+index-1};
    }
    if (row.play==='hunt' || (row.wave && ['volley','snare'].includes(row.play))) {
        const dir=Math.sign(hero.gx-row.gx)||1;
        return {gx:hero.gx+dir*3,gy:hero.gy+index-1};
    }
    if (row.play==='shatter' && row.wave) return {gx:row.gx+index-1,gy:row.gy+1};
}

// Do not push enemies out of the room or chase them forever. After a short
// scatter they rejoin normal combat, including pathfinding and attack timers.
export function scatterLoot(env,run,row,ms) {
    if (!ms || (row.play!=='gold' && row.play!=='theft')) return;
    const room=env.deps.actExplorationMap.forRun(run).rooms.find(r=>r.id===row.roomId);
    for (const e of env.owner.enemies) {
        if (!e.flightMs || e.explorationPack!==row.id+':1') continue;
        e.flightMs=Math.max(0,e.flightMs-ms);
        const gx=room.gx+(e.flightCorner%2?1:-1)*(room.radiusX-1);
        const gy=room.gy+(e.flightCorner<2?1:-1)*(room.radiusY-1);
        env.deps.advanceGridUnitMovement(e,{gx,gy},ms/1000,.24);
    }
}
