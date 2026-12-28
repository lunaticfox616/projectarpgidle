

export function refineGetEncroachmentLiberationTier(env, item) {
    return env.deps.getItemCraftTier(item);
}

export function refineRollEncroachmentLiberationOptions(env, item) {
    if (!item || !item.encroached || item.encroached.liberated) return [];
    let liberationTier = refineGetEncroachmentLiberationTier(env, item);
    item.encroached.pendingOptions = Array.isArray(item.encroached.pendingOptions) ? item.encroached.pendingOptions.filter(Boolean).slice(0, 3) : [];
    // 전용 옵션마다 가능한 최대 등급이 다르다. 이미 제시한 후보는 장비 등급과 무관하게 유지한다.
    if (item.encroached.pendingOptions.length) return item.encroached.pendingOptions;
    let existing = env.deps.getItemOccupiedExplicitModIds(item);
    let pool = env.deps.getAvailableMods(item).filter(mod => !existing.has(mod.statId || mod.id));
    let picks = env.deps.pickRandomMods(pool, 3);
    item.encroached.pendingOptions = picks.map(mod => ({ ...env.deps.rollAffixValueInTierRange(mod, liberationTier, liberationTier), encroachedCandidate: true }));
    return item.encroached.pendingOptions;
}
