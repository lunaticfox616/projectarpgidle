import { SKY_TOWER_REWARDS } from '../data/sky-tower-limit.mjs';

function floorNumber(raw) {
    const value = Number(raw);
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

// 해금 전 루프도 포함한다. 별도 지급 기록이 없어 재접속해도 중복 지급되지 않는다.
export function skyClimbLimit(season) {
    return Math.max(1, floorNumber(season));
}

// 옛 저장에는 다음 입장 가능 층만 남아 있기도 하다.
export function clearedSkyFloor(tower) {
    const records = Array.isArray(tower?.clearedFloors) ? tower.clearedFloors : [];
    return records.reduce((best, floor) => Math.max(best, floorNumber(floor)),
        Math.max(0, floorNumber(tower?.highestFloor) - 1));
}

export function skyEntryFloor(cleared, limit) {
    return cleared < limit ? cleared + 1 : cleared;
}

// 반복 사냥 한 판당 백만분율.
export function skyRepeatPpm(floor) {
    const { repeatBasePpm, repeatCapPpm } = SKY_TOWER_REWARDS;
    return Math.min(repeatCapPpm, repeatBasePpm + Math.max(0, floorNumber(floor) - 1));
}
