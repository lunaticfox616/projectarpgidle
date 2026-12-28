import { clearContinueMapAfterClear } from '../combat/clear-travel.mjs';
import { clearedSkyFloor, skyClimbLimit, skyEntryFloor, skyRepeatPpm } from '../common/sky-tower.mjs';

export function* clearFinishSkyTowerEncounter(env, zone, mapAction) {
    const st = env.deps.ensureSkyTowerState();
    const floor = zone.floor;
    const cleared = clearedSkyFloor(st);
    const limit = skyClimbLimit(env.owner.season);
    const first = floor === cleared + 1 && floor <= limit;
    if (first) recordSkyFloor(env, st, floor, limit);
    const reward = first ? env.deps.getSkyTowerRewardAmount(floor) : repeatReward(floor, cleared);
    st.condensedPower += reward;
    st.lastResult = { season: env.owner.season, floor, kind: first ? 'first' : 'repeat', condensedPower: reward };
    if (reward > 0) {
        const message = env.deps._t('창공의 탑 {floor}층 돌파', { floor });
        const detail = env.deps._t('응축된 창공의 힘 +{condensedPower}', { condensedPower: reward });
        yield { kind: 'finishSay', args: [message + '  ' + detail, 'loot-unique'] };
    }
    const stay = cleared >= limit || ['repeatZone', 'stop'].includes(mapAction);
    st.currentFloor = stay ? floor : Math.min(st.highestFloor, floor + 1);
    env.owner.killsInZone = 0;
    env.owner.currentZoneId = env.deps.SKY_TOWER_ZONE_ID;
    yield* clearContinueMapAfterClear(env, zone);
    yield { kind: 'finishRedraw', args: [] };
    yield { kind: 'queueImportantSave', args: [220] };
}

function recordSkyFloor(env, st, floor, limit) {
    const progress = env.owner.loopProgressCurrent;
    progress.bestSkyFloor = Math.max(progress.bestSkyFloor || 0, floor);
    st.clearedFloors.push(floor);
    st.highestFloor = skyEntryFloor(floor, limit);
    if (floor >= 10) env.deps.unlockJournalEntry('sky_tower_10');
}

function repeatReward(floor, cleared) {
    if (floor > cleared) return 0;
    return Math.random() * 1_000_000 < skyRepeatPpm(floor) ? 1 : 0;
}
