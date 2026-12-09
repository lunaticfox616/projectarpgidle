const CHAOS_RULER_ACTS = [0, 1, 2, 3, 4, 5, 6, 7];

function actFinalBoss(deps, actIndex) {
    const act = deps.STORY_ACTS[actIndex];
    return {
        name: act.bossName,
        assetKey: act.bossStages?.at(-1)?.assetKey ?? deps.ACT_BOSS_ASSET_KEYS[actIndex]
    };
}

/** Each of the first eight Acts contributes its canonical final boss. */
export function rollChaosRuler(deps) {
    return actFinalBoss(deps, deps.rndChoice(CHAOS_RULER_ACTS));
}

/** Old costumes come from the same Act where possible. Legacy Act 9–10 bodies have a stable replacement. */
export function resolveLegacyChaosRuler(deps, record) {
    const legacyAct = /^bossAct([1-8])(?:_\d+)?$/.exec(record.bossAssetKey);
    const actIndex = legacyAct ? Number(legacyAct[1]) - 1 : record.id % CHAOS_RULER_ACTS.length;
    return actFinalBoss(deps, actIndex);
}
