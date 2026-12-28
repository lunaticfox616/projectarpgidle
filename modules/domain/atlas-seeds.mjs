/** null follows ownership until the first explicit choice. Zero is a persistent choice. */
export function selectedSeeds(state) {
    return state.atlas.selectedSeeds ?? state.atlas.seeds;
}

export function chooseSeeds(state, count) {
    const ledger = state.atlas;
    if (ledger.run || !Number.isInteger(count) || count < 0 || count > ledger.seeds) return false;
    ledger.selectedSeeds = count;
    return true;
}

export function restoreSeeds(env, raw, next) {
    const max = env.deps.ATLAS.seeds.max;
    next.seeds = Math.max(0, Math.min(max, Math.floor(Number(raw.seeds) || 0)));
    const clamp = n => Number.isInteger(n) ? Math.max(0, Math.min(next.seeds, n)) : 0;
    next.selectedSeeds = raw.selectedSeeds == null ? null : clamp(raw.selectedSeeds);
    // Old open fights retain their original capped tier and no new spoils or attack sequences.
    if (!next.run || raw.run.appliedSeeds == null || raw.run.board || next.run.map.memory) return;
    next.run.appliedSeeds = clamp(raw.run.appliedSeeds);
}

export function fightTier(env, node, count) {
    return node.tier + count * env.deps.ATLAS.seeds.tierStep;
}

export function seedRewardPercent(env, run) {
    return (run.appliedSeeds ?? 0) * env.deps.ATLAS.seeds.rewardPerSeed;
}

// Round only the fractional bonus at random. No extra roll at zero or for guaranteed whole units.
export function seedRewards(rewards, pct) {
    return rewards.map(([key, amount]) => {
        const extra = amount * pct;
        const partial = extra % 100 > 0 && Math.random() * 100 < extra % 100;
        return [key, amount + Math.floor(extra / 100) + Number(partial)];
    });
}

/** Only the monster curve uses the extra levels. Memory and expedition boards have their own rules. */
export function seedScaling(env, node, run, tier) {
    const count = run.appliedSeeds ?? 0;
    const rules = env.deps.ATLAS.seeds;
    const arena = node.kind === 'apex' || node.kind === 'league' || node.kind === 'pinnacle';
    const combatTier = arena && count ? fightTier(env, node, count) : tier;
    const sovereign = node.id === 'pinnacle_underking' || node.id === 'cosmos_astra';
    return { combatTier, quantity: count * rules.lootPerSeed,
        life: sovereign ? 1 + count * rules.sovereignLifePerSeed : 1 };
}
