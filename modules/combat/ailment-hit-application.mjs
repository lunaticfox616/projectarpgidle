import { hitPassHitAilmentGates } from '../combat/ailment-hit-gates.mjs';
import { lightFuneralLamp } from '../domain/sacred-battle.mjs';
import { hitIsDamageAilmentType, hitGetEnemyDamageAilmentDps } from '../domain/ailment-dot-damage.mjs';
import { hitGetHitAilmentPower, hitGetAilmentDurationMultiplier, hitFillDamageAilmentPayload, hitRefreshAilmentRow } from '../combat/ailment-hit-payload.mjs';
import { effectGetAilmentTypeFromElement } from '../domain/ailment-probabilities.mjs';
import { ELEMENTAL_HIT_AILMENTS, HIT_AILMENT_RULES } from '../data/skill-combat-values.mjs';
import { addPoisonDose } from '../common/poison-doses.mjs';
import { hitGetEnemyDamageAilmentMaxStacks } from '../combat/ailment-spread.mjs';

/** One ailment from a hit (hit: the target, the hero's stats, crit, options, the hit's ratio and power, its ailment source damage
 * and crit DoT bonus): the gates, then its power and duration, then a new row or the stronger existing row. Returns whether it took.
 * Out of applyEnemyAilmentFromHit on 2026-10-18 with the same rolls in the same order. */
export function hitApplyHitAilment(env, hit, sourceType, forceChance, manifestation) {
    const gate = hitPassHitAilmentGates(env, hit, sourceType, forceChance, manifestation);
    if (!gate) return false;
    const { enemy, pStats } = hit;
    let type = gate.appliedType;
    let damageAilment = hitIsDamageAilmentType(type);
    let power = hitGetHitAilmentPower(hit, type, damageAilment, gate);
    let row = enemy.ailments.find(a => a.type === type && a.time > 0);
    let durationMul = hitGetAilmentDurationMultiplier(env, type, damageAilment, pStats);
    let dur = env.deps.combatSupports.igniteDuration(pStats, type, (damageAilment ? damageAilmentSeconds(hit, type) : (type === 'freeze' ? (0.8 + hit.hitRatio * 4) : (2 + hit.hitRatio * 10))) * durationMul);
    let payload = { type: type, time: dur, duration: dur, power: power, stacks: 1 };
    if (damageAilment) hitFillDamageAilmentPayload(hit, payload, { type, gate });
    if (!acceptDecoratedPayload(env, payload, row, pStats)) return false;
    storeHitPayload(env, hit, payload, row, damageAilment);
    if (type === 'ignite' && pStats.sacredRelic === 'funeralLamp') lightFuneralLamp(env, enemy, payload);
    env.deps.trackHiddenJournalAilment(type, enemy);
    env.deps.afterTalentAilmentApplied?.(enemy, sourceType);
    return true;
}

function acceptDecoratedPayload(env, payload, row, pStats) {
    const type = payload.type;
    const beforeTalent = payload.talentDamageMorePct || 0;
    if (typeof env.deps.decorateTalentAilmentPayload === 'function') env.deps.decorateTalentAilmentPayload(type, payload, pStats);
    if (type === 'ignite') {
        payload.ailmentDotScore *= (100 + (payload.talentDamageMorePct || 0)) / (100 + beforeTalent);
        if (row && payload.ailmentDotScore < (row.ailmentDotScore || row.sourceHitDamage)) return false;
    }
    return true;
}

function storeHitPayload(env, hit, payload, row, damageAilment) {
    const { enemy, pStats } = hit;
    const { type, power, time: dur } = payload;
    if (row) env.deps.enhanceTalentAilmentReapplication?.(enemy, row, type, pStats);
    if (type === 'poison') {
        if (hit.opts.refreshGroup) payload.refreshGroup = hit.opts.refreshGroup;
        addPoisonDose(enemy.ailments, payload, hitGetEnemyDamageAilmentMaxStacks(env, type, pStats));
    } else if (row) hitRefreshAilmentRow(env, row, payload, { type, dur, power, damageAilment, critDotBonusPct: hit.critDotBonusPct, pStats });
    else enemy.ailments.push(payload);
}

/** 피해 상태이상(점화, 중독, 출혈)의 기본 길이(초, 배율 전): 3초. 길이를 정해 둔 룬은 options.damageAilmentSeconds({ bleed: 2 })로 넘긴다(독사의 춤). */
function damageAilmentSeconds(hit, type) { return Number(hit.opts.damageAilmentSeconds?.[type]) || HIT_AILMENT_RULES[type].seconds; }

/** 독초(숲지기 gw2, 2026-11-11): 냉기 타격도 중독을 건다. 중독의 원천 피해는 타격의 coldPoisonPct%. */
export function hitApplyGroveColdPoison(env, hit, ele) {
    if (ele !== 'cold' || !env.deps.hasKeystone('gw2')) return;
    hitApplyHitAilment(env, { ...hit, ailmentPowerSourceDamage: Math.floor(hit.ailmentPowerSourceDamage * env.deps.ASCENDANCY_KEYSTONE_VALUES.gw2.coldPoisonPct / 100) }, 'poison');
}

export function hitApplyEnemyAilmentFromHit(env, enemy, pStats, input) {
    if (!enemy || enemy.hp <= 0) return;
    let ele = (pStats.sSkill && pStats.sSkill.ele) || 'phys';
    let primaryType = effectGetAilmentTypeFromElement(ele);
    const hit = createAilmentHit(env, enemy, pStats, { ...input, element: ele });
    enemy.ailments = Array.isArray(enemy.ailments) ? enemy.ailments : [];
    applyHitAilmentTypes(env, hit, primaryType);
    burstFullCatalystAilments(env, enemy, pStats);
}

function createAilmentHit(env, enemy, pStats, input) {
    const { hitDamage, isCrit, options, element } = input;
    let opts = (options && typeof options === 'object') ? options : {};
    let ailmentPowerSourceDamage = ailmentPowerFromDamage(env, pStats, hitDamage, opts);
    let critDotBonusPct = criticalDotBonus(opts, isCrit);
    let hitRatio = Math.max(0.001, Math.min(0.35, ailmentPowerSourceDamage / Math.max(1, enemy.maxHp || 1)));
    let hitPower = Math.sqrt(Math.max(1, ailmentPowerSourceDamage)) * 0.01;
    return { enemy, pStats, isCrit, opts, element, hitRatio, hitPower, ailmentPowerSourceDamage, critDotBonusPct };
}

function ailmentPowerFromDamage(env, pStats, hitDamage, opts) {
    let sourceHitDamage = Math.max(0, Math.floor(Number(opts.ailmentSourceDamage !== undefined ? opts.ailmentSourceDamage : hitDamage) || 0));
    let catalystAilmentMul = (env.deps.hasKeystone('ct1')) ? 2 : 1;
    return Math.max(0, Math.floor(sourceHitDamage * Math.max(0.01, Number(pStats && pStats.ailmentPowerMultiplier) || 1) * catalystAilmentMul));
}

function criticalDotBonus(opts, isCrit) {
    return Math.max(0, Number(opts.critDotBonusPct !== undefined ? opts.critDotBonusPct : (isCrit ? 50 : 0)) || 0);
}

function applyHitAilmentTypes(env, hit, primaryType) {
    const { pStats, opts, element: ele } = hit;
    const applyAilmentType = (type, forceChance, manifestation) => hitApplyHitAilment(env, hit, type, forceChance, manifestation);
    applyAilmentType(primaryType, opts.primaryAilmentChance);
    const distributed = pStats.passiveKeystoneFlags?.elementalDistribution;
    if (distributed) applyDistributedAilments(env, hit, primaryType);
    else if (ele === 'cold' && !env.deps.shouldTalentSkipColdFreeze?.()) applyAilmentType('freeze');
    hitApplyGroveColdPoison(env, hit, ele);
    if (pStats.passiveForbiddenManifestation) {
        ['ignite', 'chill', 'shock', 'poison', 'bleed'].forEach(type => {
            if (type !== primaryType && !(distributed && ELEMENTAL_HIT_AILMENTS.includes(type))) applyAilmentType(type, undefined, true);
        });
    }
    Object.entries(opts.additionalAilmentChances || {}).forEach(([type, chance]) => {
        if (type !== primaryType && !(distributed && ELEMENTAL_HIT_AILMENTS.includes(type))) applyAilmentType(type, chance);
    });
}

// Extra eligibility uses the same resistance, freeze-strength and critical rolls as a native hit.
// An explicit on-hit affix and this keystone grant a single attempt at the better chance.
function applyDistributedAilments(env, hit, primaryType) {
    for (const type of ELEMENTAL_HIT_AILMENTS) {
        if (type === primaryType || (type === 'freeze' && env.deps.shouldTalentSkipColdFreeze?.())) continue;
        const extra = hit.opts.additionalAilmentChances?.[type];
        const chance = Number.isFinite(extra) ? Math.max(extra, (hit.pStats[type + 'Chance'] || 0) / 100) : undefined;
        hitApplyHitAilment(env, hit, type, chance);
    }
}

function activeDamageAilment(ail) {
    return !!ail && hitIsDamageAilmentType(ail.type) && !((ail.time || 0) <= 0);
}

function burstFullCatalystAilments(env, enemy, pStats) {
    if (!env.deps.hasKeystone('ct8')) return;
    const now = env.deps.getCombatTime();
    if (!((env.owner.catalystBurstReadyAt || 0) <= now)) return;
    const poisonCount = enemy.ailments.reduce((n, ail) => n + Number(ail.type === 'poison' && ail.time > 0), 0);
    const ready = enemy.ailments.some(ail => activeDamageAilment(ail)
        && (ail.type === 'poison' ? poisonCount : (ail.stacks || 1)) >= hitGetEnemyDamageAilmentMaxStacks(env, ail.type, pStats));
    if (!ready) return;
    let burst = 0;
    (enemy.ailments || []).forEach(ail => {
        if (!activeDamageAilment(ail)) return;
        const dps = hitGetEnemyDamageAilmentDps(env, ail, pStats);
        burst += Math.max(0, Math.floor(dps * Math.min(2, ail.time || 0)));
        ail.time = 0;
    });
    if (burst > 0) {
        env.deps.applyDamageToEnemyResource(enemy, burst, '파열 용해');
        env.owner.catalystBurstReadyAt = now + 1000;
    }
}
