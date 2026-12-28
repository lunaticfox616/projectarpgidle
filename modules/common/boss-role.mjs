// Combat still uses isBoss for patterns, poise, loot and the life bar.
// Extra enemies never speak or take credit for the map's own boss.
export function isEncounterBoss(enemy) {
    return !!(enemy?.uninvited || enemy?.roomInvader || enemy?.bossTwin);
}

export function isProgressionBoss(enemy) {
    return !!enemy?.isBoss && !isEncounterBoss(enemy);
}

export function isActStoryBoss(owner, enemy) {
    const run = owner.actExploration;
    if (!run?.act || run.zoneId !== owner.currentZoneId || !isProgressionBoss(enemy) || enemy.chaosActRuler) return false;
    return run.packs.some(pack => pack.stage !== null && pack.key === enemy.explorationPack);
}

export function isSapCarrier(owner, enemy) {
    return enemy?.bossAssetKey === 'bossAct4_1' && owner.actExploration?.act === 4 && isActStoryBoss(owner, enemy);
}

/** Sun and moon trials have a single named guardian. The two final encounters use their own rules. */
export function ancientArenaId(atlas, id) {
    const boss = atlas.lore.bosses.find(row => row.id === id);
    return boss && (boss.path === 'sun' || boss.path === 'moon') ? boss.id : null;
}

// The deacon's second life belongs to the courtyard, even when a different map borrows her art.
export function storyRevival(owner, enemy, rules) {
    if (owner.actExploration?.act !== 2 || !isActStoryBoss(owner, enemy)) return null;
    return Object.hasOwn(rules, enemy.bossAssetKey) ? rules[enemy.bossAssetKey] : null;
}

// Ordinary boss-room guests share the uninvited flag and use a red entrance.
export function isBellVisitor(enemy) {
    return !!enemy?.uninvited && !enemy.redEntrance;
}
