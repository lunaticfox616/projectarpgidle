import { bossLifeIdFor, bossLifeRule, beastForms, shadowMoves } from '../data/boss-life.mjs';
import { isProgressionBoss } from '../common/boss-role.mjs';
import { triggerAtlasBreak } from '../common/atlas-hunt.mjs';

// Legacy bodies occupy the interval between two cuts. A fresh boss starts at the top of interval zero.
export function startBossLife(enemy, id, phase = 0) {
    const rule = bossLifeRule(id);
    if (!rule || !isProgressionBoss(enemy) || enemy.bossLifeId) return;
    const upper = phase ? rule.cuts[phase - 1] : 1, lower = rule.cuts[phase] || 0;
    const left = lower + (upper - lower) * (enemy.hp / enemy.maxHp);
    enemy.bossLifeId = id;
    const factor = lifeFactor(id, rule.hp, phase);
    enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * factor));
    enemy.hp = Math.max(1, Math.round(enemy.maxHp * left));
    // Keep flat recovery per tick near the old value, including variant regeneration.
    if (enemy.regenRate > 0) enemy.regenRate /= factor;
    if (enemy.maxEnergyShield > 0) {
        enemy.energyShield = Math.round(enemy.energyShield * rule.hp);
        enemy.maxEnergyShield = Math.round(enemy.maxEnergyShield * rule.hp);
    }
    if (id === 'pinnacle') setShadow(enemy, phase);
}

function lifeFactor(id, factor, phase) {
    // The old Weaver's two echo bodies spawned with only 60% of the boss's health.
    return id === 'apex_weaver' && (phase === 1 || phase === 2) ? factor / .6 : factor;
}

function setShadow(enemy, phase) {
    enemy.patternMode = 'apex';
    enemy.apexMechanic = shadowMoves[phase];
    enemy.atlasPhase = phase;
    enemy.atlasPhaseCount = shadowMoves.length;
}

function changeBeast(c, enemy, previous, phase) {
    const melee = enemy.attackKind === 'melee';
    enemy.monsterVisualId = beastForms[phase];
    enemy.ele = 'phys';
    if (previous === 0) enemy.critChance += 14;
    if (phase === 2) {
        enemy.atkMul *= 2.1 / 1.7;
        enemy.hybridElement = 'chaos';
    }
    c.deps.assignEnemyGridCombatProfile(enemy);
    if (!melee && enemy.attackKind === 'melee') enemy.attackSpeedVar *= .8;
}

function changeAtlas(c, enemy, phase) {
    const visual = enemy.monsterVisualId, mode = enemy.patternMode;
    if (enemy.bossLifeId === 'pinnacle') setShadow(enemy, phase);
    else c.deps.atlasEndgame.tuneStage(enemy, c.zone, phase);
    if (mode === 'woodsman') enemy.patternMode = mode;
    if (enemy.bossVariant) c.deps.bossVariants.dress(enemy);
    if (enemy.monsterVisualId !== visual) c.deps.assignEnemyGridCombatProfile(enemy);
    triggerAtlasBreak(c.owner, enemy, c.deps.getCombatTime());
}

// A released attack owns its warning and impact. Remember a crossing even if the boss heals before impact.
function busy(c, enemy) {
    return enemy.patternTelegraphKey || enemy.attackCast ||
        c.deps.pendingEnemyCombatAttacks.some(row => row.enemyId === enemy.id);
}

function targetPhase(enemy, cuts, current) {
    let phase = current;
    while (phase < cuts.length && enemy.hp / enemy.maxHp <= cuts[phase]) phase++;
    const queued = enemy.pendingLifePhase;
    if (Number.isInteger(queued) && queued > phase && queued <= cuts.length) return queued;
    return phase;
}

function ownsLife(zone, enemy) {
    return isProgressionBoss(enemy) && enemy.hp > 0 && bossLifeIdFor(zone) === enemy.bossLifeId;
}

export function advanceBossLife(c, enemy) {
    const rule = bossLifeRule(enemy.bossLifeId);
    if (!rule || !ownsLife(c.zone, enemy)) return;
    const beast = enemy.bossLifeId === 's6_beast_cerberus';
    const current = beast ? beastForms.indexOf(enemy.monsterVisualId) : enemy.atlasPhase;
    const phase = targetPhase(enemy, rule.cuts, current);
    if (phase === current) return;
    if (busy(c, enemy)) {
        enemy.pendingLifePhase = phase;
        return;
    }
    delete enemy.pendingLifePhase;
    enemy.lifeCastStep = 0;
    if (beast) changeBeast(c, enemy, current, phase);
    else changeAtlas(c, enemy, phase);
    enemy.specialPlan = null;
    enemy.nextPatternState = null;
    c.deps.refreshBossPatternPreview(enemy);
}
