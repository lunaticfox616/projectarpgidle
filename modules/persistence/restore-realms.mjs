import { SKY_TOWER_ZONE_ID } from '../data/sky-tower-limit.mjs';
import { clearedSkyFloor } from '../common/sky-tower.mjs';
import { normalizeSkyFloors } from '../state/sky-tower-progress.mjs';
import { restoreEchoSources } from '../common/echo-sources.mjs';
import { clampFiniteNumber } from './saved-number.mjs';
import { normalizeLoopGateFlags } from './saved-settings.mjs';
import { normalizeSkillSlotsSave } from './saved-gems.mjs';

export function restoreRealmDefaults(deps, context) {
    restoreRealmStatesAndSkyCurrency(deps, context);
    restoreRealmBonusesAndFloors(deps, context);
}

export function restoreUnderworldProgress(deps, context) {
    // A save from before the underworld starts it like a new one (2026-10-19 user: the old copy from chaos realm floors kept only
    // the floor 10 credit, which opened the underworld without its entry conditions).
    context.merged.underworldProgress = { ...(deps.defaultGame.underworldProgress || { highestFloor: 1, currentFloor: 1 }), ...(context.merged.underworldProgress || {}) };
    context.merged.underworldProgress.highestFloor = Math.max(1, Math.floor(clampFiniteNumber(context.merged.underworldProgress.highestFloor, 1, 1)));
    context.merged.underworldProgress.currentFloor = Math.max(1, Math.floor(clampFiniteNumber(context.merged.underworldProgress.currentFloor, 1, 1)));
    context.merged.underworldProgress.deepRewardFloor = Math.floor(clampFiniteNumber(context.merged.underworldProgress.deepRewardFloor, 0, 0, Number.MAX_SAFE_INTEGER - deps.UNDERWORLD_DEEP_FLOOR_REWARD.every));
    let savedRunes = (context.merged.underworldRunes && typeof context.merged.underworldRunes === 'object') ? context.merged.underworldRunes : {};
    let underworld10ClearCredit = !!context.merged.underworldProgress.floor10Cleared
        || Math.max(0, Math.floor(Number(savedRunes.unlockedSlots) || 0)) >= 1
        || Math.max(0, Math.floor(Number(savedRunes.unlockedRunesMaxNumber) || 0)) >= 1;
    context.merged.underworldProgress.floor10Cleared = underworld10ClearCredit;
    if (!underworld10ClearCredit) {
        context.merged.underworldProgress.highestFloor = Math.min(context.merged.underworldProgress.highestFloor, 10);
        context.merged.underworldProgress.currentFloor = Math.min(context.merged.underworldProgress.currentFloor, context.merged.underworldProgress.highestFloor);
    }
}

export function restoreChaosProgress(deps, context) {
    context.merged.chaosRealm.clearedFloors = Array.isArray(context.merged.chaosRealm.clearedFloors) ? Array.from(new Set(context.merged.chaosRealm.clearedFloors.map(v => Math.floor(v || 0)).filter(v => v >= 1))).sort((a, b) => a - b) : [];
    context.merged.chaosRealm.woodsmanBestDamagePct = Math.max(0, Math.min(100, Number(context.merged.chaosRealm.woodsmanBestDamagePct) || 0));
    Object.keys(deps.CHAOS_REALM_DEFAULT_BONUSES).forEach(key => { context.merged.chaosRealm.permanentBonuses[key] = Math.max(0, Number(context.merged.chaosRealm.permanentBonuses[key]) || 0); });
    if (context.merged.chaosRealm.unlocked && context.merged.chaosRealm.highestFloor < 1) context.merged.chaosRealm.highestFloor = 1;
}

export function restoreSkyAndWoodsmanScores(deps, context) {
    restoreSkyLoopFloors(deps, context);
    restoreSkyRewardsAndBoosts(deps, context);
    restoreWoodsmanScoresAndEcho(deps, context);
}

export function restoreEchoAndLoopRecords(deps, context) {
    context.merged.woodsmanEchoRun.timeLeft = clampFiniteNumber(context.merged.woodsmanEchoRun.timeLeft, 0, 0, 30);
    context.merged.woodsmanEchoRun.duration = 30;
    context.merged.woodsmanEchoRun.lastTickAt = clampFiniteNumber(context.merged.woodsmanEchoRun.lastTickAt, 0, 0);
    context.merged.woodsmanEchoRun.sources = restoreEchoSources(context.merged.woodsmanEchoRun.sources);
    context.merged.woodsmanEchoRun.totalDamage = Math.floor(clampFiniteNumber(context.merged.woodsmanEchoRun.totalDamage, 0, 0));
    context.merged.woodsmanEchoRun.bestDps = clampFiniteNumber(context.merged.woodsmanEchoRun.bestDps, 0, 0);
    context.merged.loopProgressBase = { ...(deps.defaultGame.loopProgressBase || {}), ...(context.merged.loopProgressBase || {}) };
    context.merged.loopProgressCurrent = { ...(deps.defaultGame.loopProgressCurrent || {}), ...(context.merged.loopProgressCurrent || {}), ...Object.fromEntries(['bestSkyFloor','bestUnderworldFloor'].map(key => [key, Number.isFinite(context.save?.loopProgressCurrent?.[key]) ? Math.max(0,Math.floor(context.save.loopProgressCurrent[key])) : null])) };
    context.merged.loopProgressBase.specialBosses = Array.isArray(context.merged.loopProgressBase.specialBosses) ? context.merged.loopProgressBase.specialBosses : [];
    context.merged.loopProgressCurrent.specialBosses = Array.isArray(context.merged.loopProgressCurrent.specialBosses) ? context.merged.loopProgressCurrent.specialBosses : [];
    context.merged.loopProgressCurrent.cosmosPlanets = Array.isArray(context.merged.loopProgressCurrent.cosmosPlanets) ? Array.from(new Set(context.merged.loopProgressCurrent.cosmosPlanets.filter(Boolean))) : [];
}

export function restoreLoopGatesAndSkillSlots(deps, context) {
    restoreCosmosLoopCount(deps, context);
    restoreLoopCompletionAndSlots(deps, context);
}

function restoreRealmStatesAndSkyCurrency(deps, context) {
    context.merged.chaosRealm = { ...(0, deps.createDefaultChaosRealmState)(), ...(context.merged.chaosRealm || {}) };
    context.merged.skyTower = { ...(0, deps.createDefaultSkyTowerState)(), ...(context.merged.skyTower || {}) };
    const legacyCondensedSkyPower = Math.max(0, Math.floor(Number(context.merged.currencies.condensedSkyPower) || 0));
    if (legacyCondensedSkyPower > 0) {
        context.merged.skyTower.condensedPower = Math.max(0, Math.floor(Number(context.merged.skyTower.condensedPower) || 0)) + legacyCondensedSkyPower;
    }
}

function restoreRealmBonusesAndFloors(deps, context) {
    delete context.merged.currencies.condensedSkyPower;
    context.merged.skyTower.skyStone = { ...((0, deps.createDefaultSkyTowerState)().skyStone || {}), ...((context.merged.skyTower || {}).skyStone || {}) };
    context.merged.skyTower.gemBoosts = { ...((context.merged.skyTower || {}).gemBoosts || {}) };
    context.merged.chaosRealm.permanentBonuses = { ...deps.CHAOS_REALM_DEFAULT_BONUSES, ...((context.merged.chaosRealm || {}).permanentBonuses || {}) };
    context.merged.chaosRealm.unlocked = !!context.merged.chaosRealm.unlocked;
    context.merged.chaosRealm.highestFloor = Math.max(0, Math.floor(clampFiniteNumber(context.merged.chaosRealm.highestFloor, 0, 0)));
    context.merged.chaosRealm.currentFloor = Math.max(1, Math.floor(clampFiniteNumber(context.merged.chaosRealm.currentFloor, 1, 1)));
}

function restoreSkyLoopFloors(deps, context) {
    const tower = context.merged.skyTower;
    tower.unlocked = !!tower.unlocked;
    tower.legacyFirstClear = tower.legacyFirstClear === true;
    tower.legacySkyPinnacle = tower.legacySkyPinnacle === true;
    // 종전 루프별 반복 횟수는 누적 등반권을 소모하지 않는다.
    delete tower.loopSeason;
    delete tower.clearedThisLoop;
    normalizeSkyFloors(tower, (0, deps.getSkyTowerLoopClearLimit)(context.merged));
}

// 등반권 도입 전의 층수는 해금 자격으로만 이전한다. 기본값 합성 전 원본의 버전을 확인한다.
export function migrateSkyClimbs(deps, { save, merged }) {
    const version = deps.defaultGame.skyTower.climbVersion;
    const savedVersion = save.skyTower?.climbVersion;
    const tower = merged.skyTower;
    if (Number.isSafeInteger(savedVersion) && savedVersion >= version) {
        if (merged.currentZoneId === SKY_TOWER_ZONE_ID && Number(save.skyTower.currentFloor) !== tower.currentFloor) restartSkyEncounter(deps, merged);
        return;
    }
    const best = merged.records?.best;
    const grants = skyUnlocksBeforeReset(deps, merged, save.skyTower);
    Object.assign(tower, {
        climbVersion: version, ...grants,
        currentFloor: 1, highestFloor: 1, clearedFloors: [], lastResult: null
    });
    if (best?.skyFloor !== undefined) {
        merged.records = { ...merged.records, best: { ...best } };
        delete merged.records.best.skyFloor;
    }
    merged.loopProgressCurrent.bestSkyFloor = 0;
    if (merged.currentZoneId === SKY_TOWER_ZONE_ID) restartSkyEncounter(deps, merged);
}

function skyUnlocksBeforeReset(deps, state, previousTower) {
    const record = state.records?.best?.skyFloor;
    const oldClear = Math.max(clearedSkyFloor(previousTower), state.loopProgressCurrent.bestSkyFloor || 0,
        Number.isSafeInteger(record) ? record : 0);
    const pinnacle = deps.SEASON_BOSS_ZONES.find(zone => zone.pinnacleRequirement?.kind === 'skyFloor');
    const unlocked = oldClear >= pinnacle.pinnacleRequirement.target || state.clearedRootBosses.includes(pinnacle.id);
    return { legacyFirstClear: oldClear > 0 || unlocked, legacySkyPinnacle: unlocked };
}

// 복원과 검증을 마친 옛 층의 전리품은 정상 퇴장처럼 정산한다. 보상 추첨은 하지 않는다.
function restartSkyEncounter(deps, state) {
    if (state.actExploration) deps.actExplorationState.groundLoot.settleOnLoad(state, state.actExploration);
    Object.assign(state, {
        actExploration: null, enemies: [], encounterPlan: [], encounterIndex: 0,
        killsInZone: 0, runProgress: 0, moveTimer: 0, moveTotalTime: 0
    });
}

function restoreSkyRewardsAndBoosts(deps, context) {
    context.merged.skyTower.lastResult = (0, deps.normalizeSkyTowerResult)(context.merged.skyTower.lastResult, context.merged.season);
    context.merged.skyTower.condensedPower = Math.max(0, Math.floor(clampFiniteNumber(context.merged.skyTower.condensedPower, 0, 0)));
    context.merged.skyTower.skyStone.level = Math.max(0, Math.min((0, deps.getSkyStoneMaxLevel)(), Math.floor(clampFiniteNumber(context.merged.skyTower.skyStone.level, 0, 0))));
    context.merged.skyTower.skyStone.crafted = !!context.merged.skyTower.skyStone.crafted || context.merged.skyTower.skyStone.level > 0;
    Object.keys(context.merged.skyTower.gemBoosts).forEach(name => { context.merged.skyTower.gemBoosts[name] = Math.max(0, Math.min((0, deps.getSkyTowerGemBoostMaxLevel)(), Math.floor(clampFiniteNumber(context.merged.skyTower.gemBoosts[name], 0, 0)))); if (context.merged.skyTower.gemBoosts[name] <= 0) delete context.merged.skyTower.gemBoosts[name]; });
    if (!context.merged.skyTower.unlocked && ((context.merged.season || 1) > 15 || ((context.merged.season || 1) >= 15 && (context.merged.loopProgressCurrent && context.merged.loopProgressCurrent.chaos20Cleared)))) context.merged.skyTower.unlocked = true;
}

function restoreWoodsmanScoresAndEcho(deps, context) {
    context.merged.woodsmanPendingScore = Math.max(0, Math.floor(clampFiniteNumber(context.merged.woodsmanPendingScore, deps.defaultGame.woodsmanPendingScore || 0, 0)));
    context.merged.woodsmanLifetimeScore = Math.max(0, Math.floor(clampFiniteNumber(context.merged.woodsmanLifetimeScore, deps.defaultGame.woodsmanLifetimeScore || 0, 0)));
    context.merged.woodsmanSettledScore = Math.max(0, Math.floor(clampFiniteNumber(context.merged.woodsmanSettledScore, deps.defaultGame.woodsmanSettledScore || 0, 0)));
    context.merged.woodsmanEchoRun = (context.merged.woodsmanEchoRun && typeof context.merged.woodsmanEchoRun === 'object') ? context.merged.woodsmanEchoRun : { active:false, timeLeft:0, duration:30, lastTickAt:0, totalDamage:0, bestDps:0 };
    context.merged.woodsmanEchoRun.active = !!context.merged.woodsmanEchoRun.active && context.merged.currentZoneId === deps.WOODSMAN_ECHO_ZONE_ID;
}

function restoreCosmosLoopCount(deps, context) {
    context.merged.cosmosLoopCount = Math.max(0, Math.floor(clampFiniteNumber(context.merged.cosmosLoopCount, deps.defaultGame.cosmosLoopCount || 0, 0)));
}

function restoreLoopCompletionAndSlots(deps, context) {
    context.merged.lastLoopAdvancePath = ['chaos', 'cosmos'].includes(context.merged.lastLoopAdvancePath) ? context.merged.lastLoopAdvancePath : null;
    context.merged.loopProgressCurrent.chaos20Cleared = !!context.merged.loopProgressCurrent.chaos20Cleared || (Array.isArray(context.merged.abyssClearedDepths) && context.merged.abyssClearedDepths.map(v => Math.floor(v || 0)).includes(20));
    if (!context.merged.skyTower.unlocked && (context.merged.season || 1) >= 15 && context.merged.loopProgressCurrent.chaos20Cleared) context.merged.skyTower.unlocked = true;
    normalizeLoopGateFlags(context.merged);
    context.merged.ascendPoints = Math.max(0, Math.floor(clampFiniteNumber(context.merged.ascendPoints, deps.defaultGame.ascendPoints, 0)));
    context.merged.ascendRank = Math.max(0, Math.floor(clampFiniteNumber(context.merged.ascendRank, deps.defaultGame.ascendRank, 0, 5)));
    // 재능 개화는 5
    normalizeSkillSlotsSave(deps, context.merged);
    if (Array.isArray(context.merged.woodsmanBuildSnapshot?.skills)) normalizeSkillSlotsSave(deps, context.merged.woodsmanBuildSnapshot);
}
