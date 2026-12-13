import { HIT_AILMENT_RULES } from '../data/skill-combat-values.mjs';
import { restoreRelicLife, restoreRelicShield } from './incident-guard.mjs';

// Distances use actual footprints (including wide bosses). Ties keep combat order.
export function relicTargets(ctx, origin, limit, radius, farthest) {
    const targets = [];
    for (const enemy of ctx.owner.enemies) {
        if (enemy === origin || !(enemy.hp > 0)) continue;
        const cells = ctx.deps.getGridUnitDistance(origin, enemy);
        if (!Number.isFinite(cells) || cells > radius) continue;
        const score = farthest ? -cells : cells;
        const at = targets.findIndex(row => row.score > score);
        if (at >= 0) targets.splice(at, 0, { enemy, score });
        else if (targets.length < limit) targets.push({ enemy, score });
        if (targets.length > limit) targets.pop();
    }
    return targets.map(row => row.enemy);
}

// These are secondary damage, never an extra skill cast. The parent attack settles deaths once.
function echo(c, targets, amount, element) {
    const damage = Math.floor(amount);
    if (damage <= 0) return;
    for (const enemy of targets) {
        if (enemy.hp <= 0) continue;
        const dealt = c.deps.applyDamageToEnemyResource(enemy, damage, '사건 장비', element);
        if (!dealt || c.owner.isBackgroundCalculation) continue;
        c.deps.addBattleFx('hit', {enemyId:enemy.id, damage:dealt, element,
            color:c.deps.getElementColor(element), duration:210, syncToSwing:true});
    }
}

function strikeArea(c, enemy, amount, element) {
    const targets = relicTargets(c, enemy, 2, 2);
    targets.unshift(enemy);
    echo(c, targets, amount, element);
}

function fallingStar(c, enemy, damage) {
    enemy.relicStarPower = Math.max(enemy.relicStarPower || 0, damage);
    enemy.relicStars = ((enemy.relicStars || 0) + 1) % 3;
    if (enemy.relicStars) return;
    const peak = enemy.relicStarPower;
    enemy.relicStarPower = 0;
    strikeArea(c, enemy, peak * .75, 'fire');
}

function spreadDamage(c, h, gear) {
    const enemy = h.targetEnemy;
    const amount = h.dealtToEnemy;
    if (c.relicRaid) {
        c.relicRaid = false;
        echo(c, relicTargets(c, enemy, 2, Infinity), amount * .35, h.hitElement);
    }
    if (gear.breach) {
        const rate = h.hitElement === 'chaos' ? .45 : .3;
        echo(c, relicTargets(c, enemy, 1, Infinity, true), amount * rate, 'chaos');
    }
    if (gear.fishing && c.deps.getGridUnitDistance(c.owner.gridPlayer, enemy) === 3)
        echo(c, relicTargets(c, enemy, 1, Infinity), amount * .25, h.hitElement);
    if (gear.chaosRealm) {
        enemy.relicRiftHits = ((enemy.relicRiftHits || 0) + 1) % 4;
        if (!enemy.relicRiftHits) echo(c, relicTargets(c, enemy, 4, 2), amount * .8, 'chaos');
    }
}

function unseal(c, enemy) {
    for (const other of c.owner.enemies) {
        if (other !== enemy && other.hp > 0 && other.energyShield > 0)
            c.deps.applyDamageToEnemyResource(other, Math.ceil(other.energyShield / 2), '사건 장비');
    }
}

function shellBreak(c, h, gear) {
    const enemy = h.targetEnemy;
    if (gear.sealed && h.relicShield > 0 && enemy.energyShield <= 0) unseal(c, enemy);
    if (!gear.labyrinth || enemy.relicCompass) return;
    enemy.relicCompass = true;
    if (enemy.energyShield > 0 && c.deps.getGridUnitDistance(c.owner.gridPlayer, enemy) >= 4)
        c.deps.applyDamageToEnemyResource(enemy, Math.ceil(enemy.energyShield / 2), '사건 장비');
}

function rallyColony(c, now) {
    const guard = c.owner.relicGuard ??= {};
    if (guard.rallyReady > now) return;
    for (const summon of c.owner.summons || []) {
        if (summon.alive || !(summon.respawnAt > now)) continue;
        summon.respawnAt = Math.max(now, summon.respawnAt - 500);
        guard.rallyReady = now + 1000;
    }
}

function bleedingSap(c, enemy) {
    const wound = enemy.ailments?.find(row => row.type === 'bleed' && row.time > 0);
    if (!wound) return;
    enemy.relicBlood = ((enemy.relicBlood || 0) + 1) % 3;
    if (enemy.relicBlood) return;
    wound.time = Math.max(wound.time, wound.duration || HIT_AILMENT_RULES.bleed.seconds);
    restoreRelicLife(c.owner, c.pStats, c.deps, .03);
}

function reclaim(c, enemy, gear) {
    const now = c.deps.getCombatTime();
    if (gear.colony) rallyColony(c, now);
    if (gear.sapWound) bleedingSap(c, enemy);
    if (gear.blueAltar && enemy.attackTimer >= .5 && !(enemy.relicTitheReady > now)) {
        restoreRelicShield(c.owner, c.pStats, c.deps, c.pStats.energyShield * .05);
        enemy.relicTitheReady = now + 2000;
    }
    if (gear.beyond && c.owner.relicGuard?.retaliateUntil > now) {
        c.owner.relicGuard.retaliateUntil = 0;
        restoreRelicLife(c.owner, c.pStats, c.deps, .15);
    }
}

function consumeMarks(c, h, gear) {
    const enemy = h.targetEnemy;
    if (gear.stray) delete enemy.relicMarked;
    if (gear.emberField) delete enemy.relicEmber;
    if (gear.ambush && h.talentWasFull && !enemy.isBoss && !enemy.isElite && !enemy.elite && !enemy.attackCast)
        enemy.attackTimer = (enemy.attackTimer || 0) * .5;
}

function releaseCharge(c, h, gear) {
    const enemy = h.targetEnemy;
    if (gear.deepChaos && enemy.hp <= 0 && h.hitElement === 'chaos')
        restoreRelicShield(c.owner, c.pStats, c.deps, c.pStats.energyShield * .08);
    shellBreak(c, h, gear);
    if (gear.sky && c.owner.relicGuard?.bolt) {
        c.owner.relicGuard.bolt = false;
        strikeArea(c, enemy, h.dealtToEnemy * .55, 'light');
    }
    if (gear.meteor && h.hitCrit) fallingStar(c, enemy, h.dealtToEnemy);
}

export function afterRelicHit(c, h) {
    const gear = c.pStats.incidentRelics;
    consumeMarks(c, h, gear);
    releaseCharge(c, h, gear);
    if (gear.colony || gear.sapWound || gear.blueAltar || gear.beyond) reclaim(c, h.targetEnemy, gear);
    if (c.relicRaid || gear.breach || gear.fishing || gear.chaosRealm) spreadDamage(c, h, gear);
}
