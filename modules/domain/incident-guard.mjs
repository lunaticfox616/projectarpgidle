// Relic state belongs to the combatant. Times are combat-clock ms, recoup durations are seconds.
export function restoreRelicLife(owner, stats, deps, fraction) {
    if (!(owner.playerHp > 0)) return;
    const cap = deps.getPlayerRecoveryHpCap(stats);
    const gain = Math.floor(stats.maxHp * fraction);
    if (cap > owner.playerHp) owner.playerHp = Math.min(cap, owner.playerHp + gain);
}

export function restoreRelicShield(owner, stats, deps, amount) {
    if (!(amount > 0) || !(owner.playerHp > 0)) return;
    const cap = deps.getPlayerEnergyShieldRecoveryCap(stats);
    const current = owner.playerEnergyShield || 0;
    if (cap > current) owner.playerEnergyShield = Math.min(cap, current + Math.floor(amount));
}

function shell(guard, h, now) {
    if (guard.shellReady > now) return;
    const blocked = Math.floor(h.remaining * .3);
    h.remaining -= blocked;
    guard.stone = (guard.stone || 0) + blocked;
    guard.shellHits = (guard.shellHits || 0) + 1;
    if (guard.shellHits < 3) return;
    guard.shellReady = now + 6000;
    guard.shellHits = 0;
    guard.slam = guard.stone;
    guard.stone = 0;
}

export function protectRelicHit(c, enemy, h) {
    const relics = c.pStats.incidentRelics;
    if (!relics || !(h.remaining > 0)) return;
    if (relics.trials && !enemy.relicTrialSpent && !c.owner.enemies.some(e => e !== enemy && e.hp > 0)) {
        h.remaining = Math.max(1, Math.floor(h.remaining / 2));
        enemy.relicTrialSpent = true;
    }
    if (relics.fossil) shell(c.owner.relicGuard ??= {}, h, c.deps.getCombatTime());
}

export function endureRelicHit(c, h) {
    if (!c.pStats.incidentRelics?.beyond || h.nextPlayerHp > 0 || c.owner.playerHp <= 0) return;
    const guard = c.owner.relicGuard ??= {};
    const now = c.deps.getCombatTime();
    if (guard.endureReady > now) return;
    guard.endureReady = now + 30000;
    guard.retaliateUntil = now + 3000;
    h.remaining = Math.max(0, c.owner.playerHp - 1);
    h.nextPlayerHp = 1;
}

function molt(c, guard, damage) {
    guard.wounds = (guard.wounds || 0) + damage;
    guard.layers = (guard.layers || 0) + 1;
    if (guard.layers < 6) return;
    const rows = c.owner.playerAilments;
    const index = rows.findIndex(ail => ail.time > 0 && c.deps.isDamageAilmentType(ail.type));
    if (index >= 0) rows.splice(index, 1);
    c.deps.addPlayerRecoupInstance(guard.wounds * .3, 4);
    guard.layers = 0;
    guard.wounds = 0;
}

function tide(c, guard) {
    guard.tide = ((guard.tide || 0) + 1) % 3;
    if (guard.tide) return;
    const shield = c.owner.playerEnergyShield;
    const missing = c.pStats.energyShield - shield;
    restoreRelicShield(c.owner, c.pStats, c.deps, missing * (shield > 0 ? .30 : .45));
}

function rewind(c, guard, damage) {
    const now = c.deps.getCombatTime();
    const hp = c.owner.playerHp;
    const half = c.pStats.maxHp / 2;
    if (guard.rewindReady > now || hp > half || hp + damage <= half) return;
    c.deps.addPlayerRecoupInstance(damage * .5, 2);
    guard.rewindReady = now + 8000;
}

function onShieldImpact(c, relics, before) {
    if (relics.sky && before > 0 && !c.owner.playerEnergyShield) (c.owner.relicGuard ??= {}).bolt = true;
    if (relics.ocean) tide(c, c.owner.relicGuard ??= {});
}

export function respondToRelicHit(c, h) {
    const relics = c.pStats.incidentRelics;
    if (c.owner.playerHp <= 0) return;
    const lost = h.playerResourceBeforeHit - h.beforeEsForCr8 - c.owner.playerHp;
    if (lost <= 0 && h.beforeEsForCr8 <= c.owner.playerEnergyShield) return;
    onShieldImpact(c, relics, h.beforeEsForCr8);
    if (relics.nest && lost > 0) molt(c, c.owner.relicGuard ??= {}, lost);
    if (relics.timerift && lost > 0) rewind(c, c.owner.relicGuard ??= {}, lost);
}
