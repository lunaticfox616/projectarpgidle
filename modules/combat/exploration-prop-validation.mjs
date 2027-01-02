import { fieldPlay, objectWaveCount } from '../common/field-groups.mjs';
import { validEcho } from '../common/last-echo.mjs';
import { encounterRoll } from '../common/encounter-roll.mjs';
import { propGrade, propCellKey, propIsEvent, propActive } from './exploration-prop-rules.mjs';
import { kinds, warningMs } from './exploration-objects-values.mjs';

/** A row's own shape: id, kind, chest grade, phase (no map needed). */
function propValidateRowShape(env, row,ids) {
    if(!row || !kinds.includes(row.kind) || typeof row.id!=='string' || ids.has(row.id))throw Error('잘못된 탐험 오브젝트 식별자');
    if(row.kind==='chest'?!propGrade(env, row):row.grade!==undefined)throw Error('잘못된 보급 상자 등급');
    if (!propIsEvent(row) || !encounterRoll(row)) delete row.encounterRoll;
    restoreProcession(row);
    restorePlay(row);
    propValidatePhase(row);
    ids.add(row.id);
}

function restoreProcession(row) {
    if (row.procession!==1 || row.encounterRoll===undefined) delete row.procession;
    if (!row.procession || !validEcho(row.lastEcho)) delete row.lastEcho;
}

function restorePlay(row) {
    if (!fieldPlay(row) || !!encounterRoll(row)?.unique!==(row.play==='devour')) delete row.play;
    restoreBrood(row);
    restoreGlass(row);
    restorePurse(row);
}

function restoreBrood(row) {
    if (row.play!=='brood' || row.broodDead!==true) delete row.broodDead;
    if (row.play!=='hosts' || !validHusks(row.husks)) delete row.husks;
}

function restoreGlass(row) {
    if (row.kind!=='mirror' || !validGlass(row.glass)) delete row.glass;
    if (row.kind!=='forge' || !validCoals(row.coals)) delete row.coals;
}

function validCoals(coals) {
    return Array.isArray(coals) && coals.length<=3 && coals.every(validEcho);
}

function validHusks(husks) {
    return Array.isArray(husks) && husks.length<=3 &&
        husks.every(c=>Number.isSafeInteger(c?.gx) && Number.isSafeInteger(c.gy));
}

function validGlass(glass) {
    return Array.isArray(glass) && glass.length<=4 && glass.every(c=>
        typeof c?.look==='string' && /^[a-z0-9_-]{1,96}$/i.test(c.look) &&
        (c.ele==null || validEcho(c.ele)) && (c.trait==null || typeof c.trait==='string'));
}

function restorePurse(row) {
    delete row.scatterAt;
    const limit=row.play==='gold'?3:Number(row.kind==='sealed' && !!row.play);
    if (row.play!=='gold' || !Number.isInteger(row.goldKilled)) delete row.goldKilled;
    if (!Number.isInteger(row.advanced) || row.phase==='ready' || !limit) delete row.advanced;
    else row.advanced=Math.min(limit,Math.max(0,row.advanced));
}

function propValidateRow(env, run,row,ids,cells) {
    const map=env.deps.actExplorationMap.forRun(run);
    propValidateRowShape(env, row,ids);
    if(!env.deps.actExplorationMap.walkable(map,row,true)||cells.has(propCellKey(row)))throw Error('잘못된 탐험 오브젝트 위치');
    if(!map.rooms.some(r=>r.id===row.roomId&&['battle','optional'].includes(r.role)
        &&Math.abs(row.gx-r.gx)<=r.radiusX&&Math.abs(row.gy-r.gy)<=r.radiusY))throw Error('잘못된 탐험 오브젝트 방');
    cells.add(propCellKey(row));
}

function propValidatePhase(row) {
    if(!['ready','warning','active','spent'].includes(row.phase))throw Error('잘못된 탐험 오브젝트 상태');
    if(!Number.isInteger(row.wave)||row.wave<0||row.wave>objectWaveCount(row))throw Error('잘못된 탐험 오브젝트 차수');
    if(!Number.isFinite(row.remainingMs)||row.remainingMs<0||row.remainingMs>Math.max(...Object.values(warningMs)))throw Error('잘못된 탐험 오브젝트 시계');
    propValidateOrdinaryPhase(row);
}

function propValidateOrdinaryPhase(row) {
    if(!propIsEvent(row) && (row.wave!==0 || !['ready','spent'].includes(row.phase)))throw Error('일반 오브젝트의 전투 상태');
    if(row.phase==='ready'&&row.wave!==0)throw Error('미시작 사건에 출현 기록이 있습니다.');
    if(row.phase==='active'&&row.wave===0)throw Error('시작된 사건의 무리가 없습니다.');
}

function propValidateHeader(source) {
    if(!source||source.version!==1||!Number.isInteger(source.seed)||source.seed<0||source.seed>4294967295)throw Error('잘못된 탐험 오브젝트 저장');
    if(!Array.isArray(source.entries)||source.entries.length>40)throw Error('잘못된 탐험 오브젝트 수량'); // 방 단위 무대는 방마다 놓는다(STAGE_ROOMS.objects.limit)
}

function propValidateReward(source) {
    if(!Number.isFinite(source.quantity)||source.quantity<1||source.quantity>4||!Number.isFinite(source.rarity)||source.rarity<0||source.rarity>500)throw Error('잘못된 탐험 오브젝트 보상 배율');
}

export function propValidate(env, run) {
    const source=run.objects;
    checkBellOwner(run,source);
    if(source===undefined) {
        if(run.packs.some(p=>p.objectId))throw Error('사건 무리에 오브젝트가 없습니다.');
        return;
    }
    propValidateHeader(source);propValidateReward(source);
    // Cells belong to the facing they were placed on (maps turn since 2026-10-04). Records from before carry none: they were
    // placed on the drawn facing, which is also what an older run upgrades to (actExplorationState.upgradeRotation).
    if(source.rotation===undefined)source.rotation=env.deps.actExplorationMap.forRun({...run,rotation:undefined}).rotation;
    if(source.rotation!==env.deps.actExplorationMap.forRun(run).rotation)throw Error('탐험 오브젝트의 맵 방향이 다릅니다.');
    // Chests saved before grades (2026-10-05) open as ordinary wooden ones; filling the default again changes nothing.
    source.entries.forEach(row=>{if(row?.kind==='chest'&&row.grade===undefined)row.grade='wood';});
    const ids=new Set(),cells=new Set();source.entries.forEach(row=>propValidateRow(env, run,row,ids,cells));
    if(run.status==='cleared'&&propActive(run))throw Error('진행 중인 탐험 사건이 완료 처리되었습니다.');
    if(source.entries.filter(propIsEvent).length>1)throw Error('중복 탐험 사건');
    if(source.pendingId!==null&&!source.entries.some(e=>e.id===source.pendingId&&e.phase==='ready'&&e.kind!=='ambush'))throw Error('잘못된 탐험 상호작용 대상');
    run.packs.filter(p=>p.objectId).forEach(pack=>propValidateEventPack(source,pack));
    source.entries.filter(propIsEvent).forEach(row=>propValidateEventOwnership(run,row));
}

function propValidateEventPack(source,pack) {
    const row=source.entries.find(e=>e.id===pack.objectId);
    if(!row||!propIsEvent(row)||pack.roomId!==row.roomId||pack.stage!==null||pack.eliteIds.length||pack.anchor)throw Error('잘못된 탐험 사건 무리');
    propValidateEventSequence(row,pack);
}

function propValidateEventSequence(row,pack) {
    if(!Number.isInteger(pack.objectWave)||pack.objectWave<1||pack.objectWave>row.wave||pack.key!==`${row.id}:${pack.objectWave}`)throw Error('잘못된 탐험 사건 순서');
    if(row.phase==='ready'||(row.phase==='spent'&&pack.aliveIds.length))throw Error('탐험 사건과 몬스터 상태 불일치');
}

function checkBellOwner(run,source) {
    if (run.bossLoot?.bellKeys===undefined) return;
    if (!Array.isArray(source?.entries) || !source.entries.some(row=>row?.kind==='bell' && row.chime))
        throw Error('종의 소집 기록이 없는 전리품');
}

function checkChime(run,row) {
    const keys=row.chime.keys;
    if (!Array.isArray(keys) || !keys.length || keys.length>run.packs.length || new Set(keys).size!==keys.length ||
        keys.some(id=>!run.packs.some(p=>p.key===id))) throw Error('잘못된 종의 소집 기록');
    if (row.kind!=='bell' || row.phase!=='warning' || !validBellWave(run,row)) throw Error('잘못된 종 상태');
    checkChimeCount(row.chime);
    checkBellLoot(run,keys);
}

function validBellWave(run,row) {
    if (!row.wave) return true;
    const {boss,entered,total,keys}=row.chime;
    return row.wave===1 && boss===true && entered===total &&
        run.packs.some(p=>p.objectId===row.id && keys.includes(p.key) && !p.waiting.length && p.aliveIds.length<=1) &&
        !run.packs.some(p=>p.stage!==null && keys.includes(p.key));
}

function checkChimeCount({entered,total}) {
    if (!Number.isSafeInteger(entered) || !Number.isSafeInteger(total) || total<=0 || entered<0 || entered>total)
        throw Error('잘못된 종의 소집 수');
}

function checkBellLoot(run,keys) {
    const alive=run.packs.some(pack=>keys.includes(pack.key) && pack.aliveIds.length);
    if (!alive) {
        if (run.bossLoot) throw Error('종의 소집 종료 후 남은 전리품 기록');
        return;
    }
    const held=run.bossLoot?.bellKeys;
    if (!Array.isArray(held) || held.length!==keys.length || held.some((key,i)=>key!==keys[i]))
        throw Error('종의 전리품 기록 불일치');
}

function propValidateEventOwnership(run,row) {
    if (row.chime) checkChime(run,row);
    const packs=run.packs.filter(p=>p.objectId===row.id);
    if(packs.length!==row.wave)throw Error('탐험 사건 무리 기록이 누락되었습니다.');
    if(row.phase==='active'&&!packs.some(p=>p.aliveIds.length))throw Error('전투 중 사건에 몬스터가 없습니다.');
}

/** The atlas run's copy of its map's objects (js/exploration-object-combat.js remember) at load: its shape only. The copy does not
 * know the room stage layout it was placed on, and checking its cells on the joined generated map threw for every save made in an
 * atlas map on the room stage (2026-10-20 hunt: the save loaded as corrupt). The cells are checked on the real map when it is
 * entered again (actExplorationProgress.objects initialize). */
export function propRestoreAtlas(env, raw) {
    if(raw===undefined)return undefined;
    const objects=JSON.parse(JSON.stringify(raw)),ids=new Set();
    propValidateHeader(objects);propValidateReward(objects);
    objects.entries.forEach(row=>{if(row?.kind==='chest'&&row.grade===undefined)row.grade='wood';propValidateRowShape(env, row,ids);});
    if(objects.entries.some(propIsEvent))throw Error('아틀라스 오브젝트에 중복 전투 사건이 있습니다.');
    objects.pendingId=null;return objects;
}
