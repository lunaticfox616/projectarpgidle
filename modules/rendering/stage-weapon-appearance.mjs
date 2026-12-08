const RARITIES = new Set(['normal', 'magic', 'rare', 'unique']);
/** @type {Map<string, [string, number]>} */
const ELEMENT_STATS = new Map([
    ['fireFlatDmg', ['fire', 3]], ['addedFireDamagePct', ['fire', 2]], ['firePctDmg', ['fire', 1]],
    ['coldFlatDmg', ['cold', 3]], ['addedColdDamagePct', ['cold', 2]], ['coldPctDmg', ['cold', 1]],
    ['lightFlatDmg', ['light', 3]], ['addedLightDamagePct', ['light', 2]], ['lightPctDmg', ['light', 1]],
    ['chaosFlatDmg', ['chaos', 3]], ['addedChaosDamagePct', ['chaos', 2]], ['chaosPctDmg', ['chaos', 1]],
    ['poisonChance', ['poison', 0]]
]);

/** @typedef {{id?: string, val?: number, value?: number, base?: number, amount?: number, extraStats?: WeaponStat[]}} WeaponStat */
/** @typedef {{rarity?: string, itemTier?: number, hiddenTier?: number, baseStats?: WeaponStat[], stats?: WeaponStat[], underEnchant?: WeaponStat, chaosInfusion?: WeaponStat}} StageWeaponItem */

/** @param {WeaponStat} line */
const statValue = line => Number(line.val ?? line.value ?? line.base ?? line.amount);

/**
 * @param {{element: string, priority: number, value: number}} best
 * @param {WeaponStat} [line]
 */
const considerElementLine = (best, line) => {
    const rule = ELEMENT_STATS.get(line?.id);
    if (!rule) return;
    const value = statValue(line);
    if (!Number.isFinite(value) || value <= 0) return;
    const [element, priority] = rule;
    if (priority < best.priority || (priority === best.priority && value <= best.value)) return;
    best.element = element;
    best.priority = priority;
    best.value = value;
};

/** 무기 색은 양수인 피해 옵션을 따른다. 기본 피해, 추가 피해, 증가율, 중독 확률 순으로 우선한다.
 * @param {?StageWeaponItem} [item]
 */
const weaponElement = (item) => {
    if (!item) return null;
    const best = { element: '', priority: 0, value: 0 };
    /** @param {WeaponStat} [line] */
    const consider = line => {
        considerElementLine(best, line);
        line?.extraStats?.forEach(extra => considerElementLine(best, extra));
    };
    (item.baseStats || []).forEach(consider);
    (item.stats || []).forEach(consider);
    consider(item.underEnchant);
    consider(item.chaosInfusion);
    return best.element || null;
};

/**
 * @param {?StageWeaponItem} item
 * @param {string} stance
 * @param {?string} baseKey
 */
export const stageWeaponAppearance = (item, stance, baseKey) => {
    const tier = Number(item?.itemTier ?? item?.hiddenTier ?? 1);
    return {
        stance, baseKey,
        rarity: RARITIES.has(item?.rarity) ? item.rarity : 'normal',
        tier: Number.isFinite(tier) ? Math.max(1, Math.floor(tier)) : 1,
        element: weaponElement(item)
    };
};
