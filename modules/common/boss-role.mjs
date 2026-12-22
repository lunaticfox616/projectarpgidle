// Combat still uses isBoss for patterns, poise, loot and the life bar.
// Extra enemies never speak or take credit for the map's own boss.
export function isEncounterBoss(enemy) {
    return !!(enemy?.uninvited || enemy?.roomInvader || enemy?.bossTwin);
}

export function isProgressionBoss(enemy) {
    return !!enemy?.isBoss && !isEncounterBoss(enemy);
}

// Ordinary boss-room guests share the uninvited flag and use a red entrance.
export function isBellVisitor(enemy) {
    return !!enemy?.uninvited && !enemy.redEntrance;
}
