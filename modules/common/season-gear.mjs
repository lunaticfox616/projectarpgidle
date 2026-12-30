import { intrusionLines, vacancyPercent, cocoonRisk } from '../data/season-forge.mjs';
import { storyArmor, circulation } from '../data/story-materials.mjs';

// Converted channels permanently occupy the original prefix. Pre-conversion saves have no sapYield.
export function sapBound(item) {
    return Number.isInteger(item?.sapYield) && item.sapYield>=80 && item.sapYield<=100 &&
        storyArmor.includes(item.slot) && circulation.includes(item.sapRoute);
}

export function rareShape(item,rule) {
    const shape=item?.barkSide==='prefix'?{prefix:4,suffix:2}:item?.barkSide==='suffix'?{prefix:2,suffix:4}:rule;
    return shape && sapBound(item)?{...shape,prefix:shape.prefix-1}:shape;
}

export function openLines(item,cap) {
    const n=item?.seasonSeal;
    return cap-Number(sapBound(item))-(Number.isInteger(n) && n>=1 && n<=3?n:0);
}

export function invadingId(item) {
    return item?.rootLine && intrusionLines[item.slot]?.includes(item.rootLine)?item.rootLine:'';
}

export function allowsLine(item,mod) {
    return !!item.rootLine && mod.id===invadingId(item) && ['prefix','suffix'].includes(mod.type) && !mod.compound?.length;
}

export function riskOf(item) {
    const n=item.cocoonUses;
    return cocoonRisk[Number.isSafeInteger(n) && n>0 ? Math.min(n,cocoonRisk.length-1) : 0];
}

export function ordinaryNumber(line) {
    return !!(line?.tier && line.valMax>line.valMin && Number.isFinite(line.val) && !line.fixedValue &&
        !line.extraStats?.length && !['craftSource','oceanBenchOptionId','fossilExclusive','isEchoMod','lockedByRift','venomStingerBonus','fossilExclusiveDrop'].some(key=>line[key]));
}

const scalable=/^(?:flatDmg|weaponFlatDmgPct|pctDmg|\w+PctDmg|flatHp|pctHp|strength|dexterity|intelligence|accuracy|armor|evasion|energyShield|armorPct|evasionPct|energyShieldPct|aspd|crit|critDmg|move|resF|resL|resC|resAll|resChaos|regen|regenFlat|spellFlatDmg|spellFlatPct)$/;
export function blessingPercent(item,line) {
    if (!item?.seasonSeal || !ordinaryNumber(line) || !scalable.test(line.id)) return 0;
    return vacancyPercent[6-openLines(item,6)];
}

export function cleanSeasonGear(item) {
    if (item.barkSide!=='prefix' && item.barkSide!=='suffix') delete item.barkSide;
    if (!invadingId(item)) delete item.rootLine;
    if (openLines(item,6)===6 || item.stats.length+(item.chaosInfusion?1:0)>openLines(item,6)) delete item.seasonSeal;
    cleanUses(item);
}

function cleanUses(item) {
    if (!Number.isSafeInteger(item.cocoonUses) || item.cocoonUses<1) delete item.cocoonUses;
    for(const key of ['cocoonSpent','twinSplit','hiveFixed','twistedRoll']) if(item[key]!==true) delete item[key];
}
