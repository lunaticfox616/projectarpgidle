export const activeAtlasRun = owner => owner.currentZoneId === 'atlas_map' ? owner.atlas?.run : null;
export const huntMatch = (owner,enemy,key,trait) =>
    !!activeAtlasRun(owner)?.stars?.[key] && !!enemy?.huntTraits?.includes(trait);

/** An adjustment applies to a timer already running at contact. Never bank it for a later cast. */
export function adjustAtlasCooldown(owner, channel, deadline) {
    const run = activeAtlasRun(owner), change = run?.tacticalCredit?.[channel];
    if (!change) return deadline;
    delete run.tacticalCredit[channel];
    return Math.max(0,Math.min(deadline,change.at) + Math.max(0,deadline-change.at-change.ms));
}

export function advanceAtlasCooldown(run,at,ms) {
    const pending = run.tacticalCredit ||= {};
    for (const key of ['mobility','returnTown','position']) pending[key] = {at,ms};
}

export function atlasCombatStats(owner,stats,now) {
    const run = activeAtlasRun(owner);
    if (!run) return stats;
    const fruit = now < run.fruitionUntil;
    const lava = run.stars?.huntLava && standsOnLava(owner,now);
    if (!fruit && !lava) return stats;
    const maxResF = Math.min(90, stats.maxResF + 3*Number(!!lava));
    return {...stats, aspd:stats.aspd * (1 + .25*Number(!!lava) + .2*Number(fruit)), crit:stats.crit + 10*Number(fruit),
        maxResF, resF:lava ? Math.min(stats.rawResF,maxResF) : stats.resF};
}

function standsOnLava(owner,now) {
    return owner.actExploration?.huntFields?.some(field =>
        field.kind === 'lava' && field.zone === owner.currentZoneId && now >= field.start+650 && now <= field.end &&
        field.gx === owner.gridPlayer.gx && field.gy === owner.gridPlayer.gy);
}
