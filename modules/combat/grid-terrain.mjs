import { cellHasGridCell, cellGetCombatGridSize, cellIsGridFootprintInside, cellGridCellKey, cellGetGridUnitKeys } from './grid-units.mjs';

export function cellGetGridPlacementTerrain(env) {
    const run=env.deps.actExplorationState.current(env.owner);
    const observer = env.owner.currentZoneId === env.deps.BEYOND_BOUNDARY_UNLOCK_BOSS_ID ? env.deps.bossMoves.observer : null;
    return { map: cellGetCombatGridSize(env), sealed: !!run && env.deps.actExplorationState.gateSealed(run),
        holes: observer?.floor(run)?.keys, permanent: observer?.sealedFloor(run)?.keys };
}

export function cellCanPlaceGridFootprint(blocked, gx, gy, {env, footprint, terrain = cellGetGridPlacementTerrain(env)}) {
    const map = terrain.map;
    if (!cellIsGridFootprintInside(gx, gy, footprint, map)) return false;
    const walk = map.tiles ? cellGridWalkMask(env, map, terrain.sealed) : null;
    for (let dx = 0; dx < footprint.columns; dx++) for (let dy = 0; dy < footprint.rows; dy++) {
        const cx = gx + dx, cy = gy + dy;
        const key = cellGridCellKey(cx, cy);
        if (cellIsGridPlacementBlocked(blocked, terrain, key) || (walk && !walk[cy * map.columns + cx])) return false;
    }
    return true;
}

export function cellGridWalkMask(env, map, sealed) {
    let masks = env.memo.gridWalkMasks.get(map);
    if (!masks) env.memo.gridWalkMasks.set(map, masks = [null, null]);
    const slot = sealed ? 1 : 0;
    if (masks[slot]) return masks[slot];
    const mask = env.deps.actExplorationMap.walkMask(map, sealed);
    masks[slot] = mask;
    return mask;
}

// Most units occupy one tile. Avoid allocating an array and a footprint per
// waiting monster on every step. An overlapping boss still releases its whole footprint.
function reserveUnit(env, unit, size, blocked, own) {
    if (!unit?.isBoss) {
        if (!cellHasGridCell(env, unit, size)) return;
        const key = cellGridCellKey(unit.gx, unit.gy);
        if (!own?.has(key)) blocked.add(key);
        return;
    }
    const keys = cellGetGridUnitKeys(env, unit, size);
    if (!own || !keys.some(key => own.has(key))) for (const key of keys) blocked.add(key);
}

export function cellGetGridBlockedCells(env, excludeUnit, waiting = 'keys') {
    let blocked = new Set(), size = cellGetCombatGridSize(env);
    let addUnit = unit => {
        if (unit === excludeUnit) return;
        reserveUnit(env, unit, size, blocked, null);
    };
    addUnit(env.owner.gridPlayer);
    (env.owner.enemies || []).forEach(enemy => { if (enemy && enemy.hp > 0) addUnit(enemy); });
    cellAddExplorationGridReservations(env, blocked, excludeUnit, waiting);
    env.deps.woodsmanStumps.cells(excludeUnit).forEach(cell => blocked.add(cellGridCellKey(cell.gx, cell.gy)));
    (env.owner.summons || []).forEach(summon => { if (summon && !summon.isGhost && summon.alive && (summon.hp || 0) > 0) addUnit(summon); });
    return blocked;
}

export function cellAddExplorationGridReservations(env, blocked, excludeUnit, waiting = 'keys') {
    const run=env.deps.actExplorationState.current(env.owner);if(!run)return;
    env.deps.actExplorationState.objects.solidCells(run).forEach(key=>blocked.add(key));
    env.deps.actExplorationDoors.guideCells(run).forEach(key=>blocked.add(key)); // 이야기 NPC가 선 칸: 아무도 그 칸에 서지 않는다
    cellReserveColonyDefenseCore(env, blocked,run);
    // 기다리는 무리의 자리는 비워 둔다. 다만 그 자리에 이미 서 있는 유닛(같은 자리에서 차례를 기다리는 다음 단계의 보스 위에 선 지금의
    // 보스: 액트 4)은 가두지 않는다. 가두면 어느 쪽으로 한 칸을 가도 그 자리와 겹쳐 한 걸음도 떼지 못했다(2026-10-14, 보스가 걷게 되며 드러남).
    if (waiting !== 'ignore') reserveWaiting(env, blocked, run, excludeUnit, waiting);
    if(run.motion && excludeUnit!==env.owner.gridPlayer)blocked.add(cellGridCellKey(run.motion.to.gx,run.motion.to.gy));
}

// Only the internal route search consumes numeric indices. Preserve the public
// Set of "x,y" keys and the overlap rule for either unit's multi-cell footprint.
function reserveWaiting(env, blocked, run, unit, waiting) {
    const size = cellGetCombatGridSize(env), indexed = waiting === 'indices' && !unit.isBoss;
    const own = new Set(cellGetGridUnitKeys(env, unit, size));
    for (const pack of run.packs) for (const enemy of pack.waiting) {
        if (!indexed || enemy?.isBoss) reserveUnit(env, enemy, size, blocked, own);
        else if (cellHasGridCell(env, enemy, size) && (enemy.gx !== unit.gx || enemy.gy !== unit.gy)) {
            blocked.add(enemy.gy * size.columns + enemy.gx);
        }
    }
}

export function cellReserveColonyDefenseCore(env, blocked,run) {
    if(run.zoneId!=='colony_run' || !env.owner.colony?.inRun)return;
    const core=env.deps.actExplorationMap.forRun(run).colonyDefense?.core;
    if(core)blocked.add(cellGridCellKey(core.gx,core.gy));
}

function cellIsGridPlacementBlocked(blocked,terrain,key) {return blocked.has(key) || terrain.holes?.has(key) || terrain.permanent?.has(key);}
