import { realmLife, realmHit } from '../common/realm-progression.mjs';
import { UNDERWORLD_ENTRY_BENCHMARK_HP_MULTIPLIER, UNDERWORLD_ENTRY_BENCHMARK_DAMAGE_MULTIPLIER, ENTRY_BOSS_EASING } from '../data/enemy-entry-tuning.mjs';

export function buildIsUnderworldEntryBenchmark(zone) {
    return !!zone && zone.difficultyBenchmark === 'underworld1';
}

export function buildGetDifficultyBenchmarkProfile(zone) {
    const benchmark = String(zone && zone.difficultyBenchmark || '');
    if (benchmark === 'rival31') return { hp: 1, damage: 1, attackRate: 1, clearTimeSec: 30 };
    if (benchmark === 'underworld1') return floorBenchmark({ type: 'underworld', floor: 1 }, 0.78, 0.76, 24);
    if (benchmark === 'underworld30') return floorBenchmark({ type: 'underworld', floor: 30 }, 0.78, 0.76, 30);
    if (benchmark === 'ocean1000') return floorBenchmark({ type: 'oceanDepth', depthTier: 10 }, 1, 1, 30);
    if (benchmark === 'sky30') return floorBenchmark({ type: 'skyTower', floor: 30 }, 1.08, 1.05, 30);
    if (benchmark === 'cosmosFinal') return { hp: 1, damage: 1, attackRate: 1, clearTimeSec: 45 };
    return null;
}

function floorBenchmark(zone, damage, attackRate, clearTimeSec) {
    return { hp: realmLife(zone), damage: damage * realmHit(zone), attackRate, clearTimeSec };
}

/** A boss's entry easing: the underworld entry benchmark's own, else its floor's in ENTRY_BOSS_EASING (the underworld's floor 1, the sky
 * tower's floors 1-5), else none. Boss life, boss hits and the panel's recommended power all read it. */
export function buildGetEntryBossTuning(zone, isBoss) {
    if (!isBoss || !zone) return { hp: 1, damage: 1 };
    if (buildIsUnderworldEntryBenchmark(zone)) {
        return { hp: UNDERWORLD_ENTRY_BENCHMARK_HP_MULTIPLIER, damage: UNDERWORLD_ENTRY_BENCHMARK_DAMAGE_MULTIPLIER };
    }
    const floors = Object.hasOwn(ENTRY_BOSS_EASING, zone.type) ? ENTRY_BOSS_EASING[zone.type] : [];
    return floors[Math.max(1, Math.floor(Number(zone.floor) || 1)) - 1] || { hp: 1, damage: 1 };
}

export function buildGetUnderworldEnemyDamageMultiplier(env, zone) {
    if (!zone || zone.type !== 'underworld') return 1;
    let floor = Math.max(1, Math.floor(Number(zone.floor) || 1));
    let mediumStart = env.deps.UNDERWORLD_DIFFICULTY_CONFIG.flatDamageThroughFloor;
    let deepStart = env.deps.UNDERWORLD_DIFFICULTY_CONFIG.mediumDamageThroughFloor;
    let deepEnd = env.deps.UNDERWORLD_DIFFICULTY_CONFIG.deepDamageThroughFloor;
    let mediumFloors = Math.min(Math.max(0, floor - mediumStart), deepStart - mediumStart);
    let deepFloors = Math.min(Math.max(0, floor - deepStart), deepEnd - deepStart);
    return 1
        + mediumFloors * env.deps.UNDERWORLD_DIFFICULTY_CONFIG.mediumDamagePerFloor
        + deepFloors * env.deps.UNDERWORLD_DIFFICULTY_CONFIG.deepDamagePerFloor;
}

export function buildResolveMapEstimateContentScale(env, zone) {
    const benchmark = buildGetDifficultyBenchmarkProfile(zone);
    if (benchmark) return benchmarkContentScale(zone, benchmark);
    const scale = { hp: realmLife(zone), damage: 1, clearTimeSec: 24 };
    if (zone.type === 'act') scale.clearTimeSec = 18;
    if (zone.type === 'underworld') scale.damage = 0.78 * buildGetUnderworldEnemyDamageMultiplier(env, zone);
    applyChallengeEstimateScale(env, zone, scale);
    return scale;
}

function benchmarkContentScale(zone, benchmark) {
    return {
        hp: benchmark.hp * (zone.type === 'beyondBoundary' ? Math.max(1, Number(zone.boundaryHpMul) || 1) : 1),
        damage: benchmark.damage * (zone.type === 'beyondBoundary' ? Math.max(1, Number(zone.boundaryDamageMul) || 1) : 1),
        clearTimeSec: benchmark.clearTimeSec
    };
}

function applyChallengeEstimateScale(env, zone, scale) {
    if (zone.type === 'timeRift' || zone.type === 'seasonBoss') scale.clearTimeSec = 30;
    if (zone.type === 'beehive') scale.clearTimeSec = 30;
    if (zone.type === 'colony') {
        scale.hp = 3.4;
        scale.damage = 1.45;
    }
    if (zone.type === 'grandBreach') scale.clearTimeSec = 35;
    if (zone.type === 'cosmos') {
        const galaxyBoss = typeof env.deps.getCosmosGalaxyBossMechanic === 'function'
            && !!env.deps.getCosmosGalaxyBossMechanic(zone.cosmosNodeId);
        scale.clearTimeSec = galaxyBoss ? 55 : 40;
    }
}
