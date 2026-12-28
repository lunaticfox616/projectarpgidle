export const meteorTiers = [21, 25, 30, 35, 40];

// 본 지역에서 이번에 선택한 층만 사용한다. 최고 기록, 캐릭터 레벨, 천문도 포켓은 영향을 주지 않는다.
const bands = /* @__PURE__ */ Object.freeze({
    abyss: [30, 40, 50, 65, 80],
    labyrinth: [80, 110, 140, 170, 200],
    chaosRealm: [1, 8, 15, 23, 30],
    underworld: [1, 10, 20, 30, 50],
    skyTower: [1, 8, 15, 25, 40],
    oceanDepth: [5, 10, 15, 20, 25],
    timeRift: [3, 4, 5, 7, 9],
    meteor: meteorTiers,
    beehive: [21, 30, 40, 50, 65],
    colony: [21, 30, 40, 50, 65],
    beyondBoundary: [1, 2, 3]
});

function progress(zone) {
    switch (zone.type) {
        case 'abyss': return zone.depth;
        case 'oceanDepth': return zone.depthTier;
        case 'timeRift': return zone.pressure;
        case 'meteor': return zone.tier;
        case 'beehive':
        case 'colony': return zone.entryDeepChaosDepth;
        case 'beyondBoundary': return zone.boundaryTier;
        default: return zone.floor;
    }
}

/** T15 위로 열리는 단계 수. 일반 지역과 포켓은 0. */
export function realmSteps(zone) {
    if (!zone || !Object.hasOwn(bands, zone.type)) return 0;
    const value = Number(progress(zone));
    if (!Number.isFinite(value)) return 0;
    const limits = bands[zone.type];
    let count = 0;
    while (count < limits.length && value >= limits[count]) count++;
    return zone.type === 'beyondBoundary' && count ? count + 2 : count;
}

/** season - 1 단위. 혼돈은 지도 환산 루프와 일치시키고 지하계는 전직 시련의 기준을 유지한다. */
export function farmingLoopCap(zone) {
    if (zone.type === 'skyTower') return Math.min(39, Math.max(14, (zone.floor || 1) - 1));
    if (zone.type === 'abyss') return 24 + Math.min(15, Math.max(0, (zone.depth || 1) - 35));
    if (!Object.hasOwn(bands, zone.type)) return Infinity;
    return Math.max(zone.type === 'underworld' ? 30 : 24, 24 + 3 * realmSteps(zone));
}

function meteorLife(tier = 20) {
    return 1 + Math.max(0, tier - 20) * 0.08;
}

// 티어 자체로 강해지는 효과와 겹치는 지역별 추가 배율. 생성과 권장 전투력에서 같이 사용한다.
export function realmLife(zone) {
    const extra = Math.max(0, Math.floor(zone.floor || 1) - 1);
    switch (zone.type) {
        case 'cosmos': return 0.54;
        case 'meteor': return meteorLife(zone.tier);
        case 'chaosRealm': return 3.4 + extra * 0.16;
        case 'skyTower': return 1.75 + extra * 0.095 - 0.5 * Math.max(0, 1 - extra / 29);
        case 'underworld': return 2.7 + extra * 0.09;
        case 'oceanDepth': return 2.25 + Math.max(0, Math.floor(zone.depthTier || 0)) * 0.095;
        case 'labyrinth': return 1 + Math.min(1.2, Math.max(0, extra - 49) * 0.008);
        default: return 1;
    }
}

function skyHit(floor = 1) {
    return 0.7 + Math.min(1, floor / 30) * 0.1;
}

export function realmHit(zone) {
    if (!zone || zone.difficultyBenchmark) return 1;
    switch (zone.type) {
        case 'labyrinth': return 1 - Math.min(0.55, Math.max(0, (zone.floor || 1) - 90) * 0.005);
        case 'cosmos': return 0.72;
        case 'skyTower': return skyHit(zone.floor);
        case 'chaosRealm': return 0.9;
        case 'underworld': return 0.83;
        case 'oceanDepth': return 0.78;
        default: return 1;
    }
}
