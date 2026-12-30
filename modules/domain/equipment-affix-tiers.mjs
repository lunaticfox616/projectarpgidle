import { realmSteps } from '../common/realm-progression.mjs';


/** 고유 장비의 제작 한도도 최대 T20이다. */
export function equipmentAffixGetUniqueCraftTier(env, item) {
    return env.deps.clampNumber(Math.floor(Number(item.hiddenTier || item.itemTier) || 1), 1, 20);
}

export function equipmentAffixGetItemCraftTier(env, item) {
    if (!item) return 1;
    if (item.rarity === 'unique') return equipmentAffixGetUniqueCraftTier(env, item);
    if (Number.isFinite(item.affixTierCap)) return env.deps.clampNumber(Math.floor(item.affixTierCap), 1, item.affixTierCap >= 11 ? 20 : 10);
    const existingHighAffixTier = (Array.isArray(item.stats) ? item.stats : []).reduce((max, stat) => Math.max(max, Math.floor(Number(stat && stat.tier) || 0)), 0);
    if (existingHighAffixTier >= 11) return env.deps.clampNumber(Math.max(existingHighAffixTier, Math.floor(Number(item.hiddenTier) || 1)), 11, 20);
    if (Number.isFinite(item.hiddenTier)) return env.deps.clampNumber(Math.floor(item.hiddenTier), 1, 10);
    if (Number.isFinite(item.itemTier)) return env.deps.clampNumber(Math.floor(item.itemTier), 1, 10);
    return 1;
}

export function equipmentAffixGetRealmEquipmentHiddenTierCap(env, zone) {
    if (!zone) return 1;
    const cap = env.REALM_EQUIPMENT_TIER_CAPS[zone.type];
    if (cap) return cap(zone);
    const steps = realmSteps(zone);
    return steps ? 15 + steps : Math.min(15, Math.max(1, Math.floor(Number(zone.tier) || 1)));
}

/** The highest equipment tier a plain monster of the zone drops (elites and bosses can roll a little higher). */
export function equipmentAffixGetZoneEquipmentTierCap(env, zone) {
    if (!zone) return 1;
    const itemLevel = env.deps.levelProgression.itemLevel(zone, { isBoss: false, isElite: false });
    return Math.min(equipmentAffixGetRealmEquipmentHiddenTierCap(env, zone), env.deps.levelProgression.maxDropTier(itemLevel));
}

export function equipmentAffixGetChaosDepthEquipmentTierCap(depth) {
    const steps = realmSteps({ type: 'abyss', depth });
    return steps ? 15 + steps : Math.min(15, 10 + Math.floor((Math.max(1, Math.floor(Number(depth) || 1)) - 1) / 5));
}

export function equipmentAffixGetRealmEquipmentAffixTierCap(zone, hiddenTierCap) {
    const itemTier = Math.max(1, Math.floor(Number(hiddenTierCap) || 1));
    if (zone && ['cosmos', 'atlasMap'].includes(zone.type)) return Math.min(20, itemTier);
    return Math.min(15 + realmSteps(zone), itemTier);
}

/**
 * @param {{type?: string, storyOrder?: number, id?: number, depth?: number, equivalentChaosDepth?: number, tier?: number}|null} zone
 * @param {{isBoss?: boolean, isElite?: boolean}|null} enemy
 * @param {number} [ceiling] 상점 등 획득처별 상한. 추첨 전에 적용한다.
 * @returns {{min: number, max: number}}
 */
export function equipmentAffixGetRealmItemDropTierRange(env, zone, enemy, ceiling = 20) {
    const maxTier = Math.min(ceiling, equipmentAffixGetRealmEquipmentHiddenTierCap(env, zone));
    const width = enemy && enemy.isBoss ? 2 : (enemy && enemy.isElite ? 3 : 4);
    return { min: Math.max(1, maxTier - width), max: maxTier };
}

export function equipmentAffixGetDroppedAffixTierRange(env, itemTier) {
    const maxTier = env.deps.clampNumber(Math.floor(Number(itemTier) || 1), 1, 20);
    return { min: 1, max: maxTier };
}

export function equipmentAffixGetCraftTierRangeForItem(env, item, source) {
    return craftTierRange(equipmentAffixGetItemCraftTier(env, item),source);
}

export function craftTierRange(maxTier,source) {
    if (maxTier < 11) return { min: 1, max: maxTier };
    return { min: source === 'spore' ? 9 : 10, max: maxTier };
}

/** Includes legacy special rolls that predate fixedValue metadata. Does not change their values. */
export function equipmentAffixIsFixedEquipmentAffix(env, stat) {
    if (stat.fixedValue) return true;
    if (!stat.fossilExclusive && !stat.fossilExclusiveDrop && !stat.fossilExclusiveSpore) return false;
    if (stat.fossilExclusive && !stat.tier) return true;
    return env.deps.FOSSIL_EXCLUSIVE_MODS.some(mod => (mod.statId || mod.id) === stat.id && mod.step === 0);
}

export function equipmentAffixGetTierDisplayLevel(env, tierValue) {
    return env.deps.clampNumber(Math.max(1, Math.floor(Number(tierValue) || 1)), 1, 20);
}

/** tier-1 ~ tier-20. 색은 css/layout.css가 T10, T11~T14, T15, T16~T19, T20으로 묶는다. */
export function equipmentAffixGetTierClassName(env, tierValue) {
    return `tier-${equipmentAffixGetTierDisplayLevel(env, tierValue)}`;
}
