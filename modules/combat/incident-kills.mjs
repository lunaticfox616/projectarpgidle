import { relicTargets } from '../domain/incident-after-hit.mjs';
import { restoreRelicLife } from '../domain/incident-guard.mjs';
import { hitCloneEnemyAilmentForSpread, hitMergeEnemyAilment } from './ailment-spread.mjs';

function passBanner(env) {
    const guard = env.owner.relicGuard ??= {};
    guard.kills = ((guard.kills || 0) + 1) % 3;
    if (guard.kills) return;
    guard.bannerUntil = env.deps.getCombatTime() + 6000;
    for (const summon of env.owner.summons || []) {
        if (!summon.alive || !(summon.hp > 0)) continue;
        summon.hp = Math.min(summon.maxHp, summon.hp + Math.floor(summon.maxHp * .2));
    }
}

function passMark(env, enemy) {
    for (const other of env.owner.enemies) delete other.relicMarked;
    const [next] = relicTargets(env, enemy, 1, Infinity, true);
    if (next) next.relicMarked = true;
}

function passEmbers(env, enemy, stats) {
    const fire = enemy.ailments?.find(row => row.type === 'ignite' && row.time > 0);
    if (!fire) return;
    const copy = hitCloneEnemyAilmentForSpread(env, fire, stats);
    for (const other of relicTargets(env, enemy, 2, Infinity)) {
        if (hitMergeEnemyAilment(env, other, copy, stats)) other.relicEmber = true;
    }
}

function scatterPoison(env, enemy) {
    let doses = 0;
    for (const row of enemy.ailments) {
        if (row.type === 'poison' && row.time > 0 && ++doses === 4) break;
    }
    if (!doses) return;
    const amount = Math.floor(enemy.maxHp * (3 * doses) / 100);
    for (const other of env.owner.enemies) {
        if (other.hp <= 0 || env.deps.getGridUnitDistance(enemy, other) > 2) continue;
        const damage = other.isBoss ? Math.min(amount, Math.floor(other.maxHp / 100)) : amount;
        env.deps.applyDamageToEnemyResource(other, damage, '사건 장비', 'poison');
    }
}

function unguardTreasure(env, enemy) {
    if (enemy.isElite || enemy.elite || enemy.isBoss) return;
    for (const other of env.owner.enemies) {
        if (!(other.isElite || other.elite) || other.hp <= 0 || !(other.energyShield > 0)) continue;
        env.deps.applyDamageToEnemyResource(other, Math.ceil(other.energyShield / 2), '사건 장비');
    }
}

// The victim has already been retired. killHandleEnemyDeath settles all collateral victims.
export function incidentKill(env, enemy, stats) {
    const gear = stats.incidentRelics;
    if (gear.stray) passMark(env, enemy);
    if (gear.battleTrials) passBanner(env);
    if (gear.emberField) passEmbers(env, enemy, stats);
    if (gear.witheredGarden && enemy.ailments) scatterPoison(env, enemy);
    if (gear.treasure) unguardTreasure(env, enemy);
    if (gear.redAltar && env.owner.playerHp * 2 <= stats.maxHp) restoreRelicLife(env.owner, stats, env.deps, .08);
}
