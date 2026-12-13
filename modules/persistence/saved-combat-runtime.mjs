import { restoreCosmosRouteSave } from './saved-cosmos-route.mjs';

// Only combat deadlines (ms), bounded progress and unspent charges survive a resumed room.
function restoreRelicGuard(state) {
    const prior = state.relicGuard;
    if (Object.prototype.toString.call(prior) !== '[object Object]') {
        delete state.relicGuard;
        return;
    }
    const guard = {};
    for (const [key, max] of Object.entries({shellHits:2, tide:2, layers:5, kills:2, wounds:1e15, stone:1e15, slam:1e15})) {
        if (Number.isSafeInteger(prior[key]) && prior[key] > 0 && prior[key] <= max) guard[key] = prior[key];
    }
    for (const [key, ms] of Object.entries({endureReady:30000, rewindReady:8000, shellReady:6000,
        bannerUntil:6000, retaliateUntil:3000, rallyReady:1000})) {
        if (Number.isFinite(prior[key]) && prior[key] > state.combatTimeMs)
            guard[key] = Math.min(prior[key], state.combatTimeMs + ms);
    }
    if (prior.bolt === true) guard.bolt = true;
    state.relicGuard = guard;
}

function restoreBees(state) {
    if (!Array.isArray(state.queenBees)) {
        delete state.queenBees;
        return;
    }
    const now = state.combatTimeMs;
    const active = state.queenBees.filter(bee => Number.isFinite(bee?.nextAt) && Number.isFinite(bee.expiresAt)
        && bee.expiresAt >= now && bee.expiresAt <= now + 4000 && bee.nextAt <= bee.expiresAt);
    state.queenBees = active.filter(bee => Number.isInteger(bee.attacksLeft) && bee.attacksLeft > 0 && bee.attacksLeft <= 4
        && Number.isFinite(bee.hitPct) && bee.hitPct > 0 && bee.hitPct <= 125).slice(-14);
}

export function normalizeSavedCombatRuntime(deps, state) {
    // 지난 지도의 바닥 실타래는 아래 복원이 보관함에 넣는다: 손상된 보관함이면 그 전에 고친다
    state.knitting = deps.knitting.normalize(state.knitting, state.season);
    deps.actExplorationState.groundLoot.normalizeEncounter(state);
    deps.actExplorationState.restore(state);
    deps.combatLootReceipts.normalize(state);
    state.cosmosGravity = null;
    restoreCosmosRouteSave(deps, state);
    const challenge = state.cosmosAtlas.activeChallenge;
    if (challenge) challenge.habitat = deps.cosmosRouteRuntime.habitat(state, challenge.nodeId);
    const time = Number(state.combatTimeMs);
    state.combatTimeMs = Number.isFinite(time) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, time)) : 0;
    restoreRelicGuard(state);
    restoreBees(state);
    delete state.isBackgroundCalculation;
    delete state.backgroundStopReason;
    delete state.backgroundOverflowSalvageCount;
    delete state.backgroundKillMix;
    return state;
}

export function getSavedZoneForValidation(deps, state) {
    if (state.currentZoneId === deps.ATLAS.zoneId) return deps.atlas.zone(state);
    // During boot the current game has no challenge yet; validate the incoming snapshot instead.
    if (state.currentZoneId === 'cosmos_challenge') return (0, deps.createCosmosChallengeZone)(state);
    const zone = (0, deps.getZone)(state.currentZoneId);
    // The zone registry owns valid IDs; array properties such as "constructor" are not zones.
    return zone?.id === state.currentZoneId ? zone : null;
}
