import { preferPotential } from '../common/region-work.mjs';
import { openLines } from '../common/season-gear.mjs';


export function craftGoalResultRarity(env, item, recipe) { return env.deps.equipmentCrafting.basicRule(env.deps.equipmentCrafting.resolveAction(recipe.key,item.rarity))?.rarity || 'rare'; }

export function craftGoalKeptStats(env, item, recipe, omen = null) {
    if (recipe.kind === 'add') return item.stats || [];
    return (item.stats || []).filter(stat => env.deps.equipmentCrafting.keptOnReroll(item, stat) || stat.unremovable || stat.encroachedFinal || !env.deps.equipmentCrafting.onOmenSide(item, stat, omen));
}

export function craftGoalRollPool(env, item, recipe, mode, omen) {
    const kept = craftGoalKeptStats(env, item, recipe, omen);
    const occupied = kept.length + (item.chaosInfusion ? 1 : 0);
    const magic = craftGoalResultRarity(env, item,recipe) === 'magic', cap = magic ? env.deps.EXPLICIT_AFFIX_RULES.magic.prefix + env.deps.EXPLICIT_AFFIX_RULES.magic.suffix : openLines(item,env.deps.EXPLICIT_AFFIX_LINE_CAP);
    if (occupied >= cap) return [];
    // Prefix 3 and suffix 3 (magic 1 and 1): only kinds with room after the kept lines can appear.
    const candidates = goalCandidates(env,item,recipe,kept,magic);
    let pool = env.deps.equipmentCrafting.filterOmenMods(candidates, omen);
    // Rerolls fill at most 2 (magic) / 5 (rare) lines. A guaranteed line can replace the last random one.
    const maxRolled = Math.max(kept.length, cap === 2 ? 2 : 5) - occupied;
    if (recipe.kind === 'reroll' && maxRolled <= 0 && mode === 'none') return [];
    pool = craftGoalFilterSpore(env, pool,item,recipe,mode,maxRolled);
    if (recipe.kind === 'fossil') return craftGoalFossilPool(env, item,recipe,pool,maxRolled);
    return recipe.kind === 'add' ? preferPotential(item,pool) : pool;
}

function goalCandidates(env,item,recipe,kept,magic) {
    return recipe.kind === 'add' ? env.deps.equipmentCrafting.basicAddPool(item) : env.deps.getOpenAffixMods({...item,stats:kept},magic?'magic':'rare');
}

export function craftGoalFilterSpore(env, pool, item, recipe, ...selection) {
const [mode, maxRolled] = selection;
    if (!env.deps.isSporeCraftEquipment(item) || mode === 'none') return pool;
    if (recipe.kind === 'add' || (recipe.kind === 'reroll' && maxRolled <= 1)) return env.deps.equipmentCrafting.filterSporeMods(pool,mode);
    return pool;
}

export function craftGoalFossilPool(env, item, recipe, pool, maxRolled) {
    if(env.deps.equipmentCrafting.getFossilBlockReason(item,recipe.key))return [];
    if(recipe.key==='fossilRift')return openLines(item,env.deps.EXPLICIT_AFFIX_LINE_CAP)-craftGoalKeptStats(env, item,recipe).filter(stat=>stat.id!=='fossilRiftBlank').length-(item.chaosInfusion?1:0)>2?pool:[];
    const candidate={...item,stats:craftGoalKeptStats(env, item,recipe),chaosInfusion:null};
    const guaranteed=recipe.key==='fossilOld'
        ? env.deps.getFossilExclusivePool(candidate).map(mod=>({...mod,fixedValue:true}))
        : env.deps.getFossilGuaranteedPool(item,env.deps.FOSSIL_DB.find(row=>row.key===recipe.key));
    if(!guaranteed.length)return [];
    return maxRolled<=1?guaranteed:[...pool,...guaranteed];
}

export function craftGoalEligible(env, item, recipe) {
    if(!item||!['add','reroll','fossil','value'].includes(recipe.kind))return false;
    if(item.rarity==='unique'||item.corrupted||item.fusedRelic)return false;
    if(recipe.kind==='fossil')return env.deps.FOSSIL_DB.some(row=>row.key===recipe.key);
    if(!Object.hasOwn(env.deps.ORB_DB,recipe.key))return false;
    const action=env.deps.equipmentCrafting.resolveAction(recipe.key,item.rarity);
    return !env.deps.equipmentCrafting.basicReason(item,action);
}

export function craftGoalGet(env, item, recipe, mode, omen = null) {
    if(!craftGoalEligible(env, item,recipe))return [];
    if (recipe.kind === 'value') return [];
    const pool = craftGoalRollPool(env, item, recipe, mode, omen);
    const rows = pool.flatMap(mod => [mod,...(mod.compound || [])].map(stat => ({
        id: stat.statId || stat.id, name: env.deps.getStatName(stat.statId || stat.id),
        maxTier: craftGoalMaxTierFor(env,item,stat)
    })));
    const unique=new Map();
    rows.forEach(row=>{if(!unique.has(row.id)||unique.get(row.id).maxTier<row.maxTier)unique.set(row.id,row);});
    return [...unique.values()].sort((a,b) => a.name.localeCompare(b.name, env.deps.locale));
}

/** Tags this craft can still roll, with how many lines can carry one (kept lines plus distinct rollable stats) and the best tier. */
export function craftGoalTags(env, item, recipe, mode, omen = null) {
    if (!craftGoalEligible(env, item, recipe) || recipe.kind === 'value') return [];
    const pool = craftGoalRollPool(env, item, recipe, mode, omen), kept = craftGoalKeptStats(env, item, recipe, omen);
    return Object.keys(env.deps.AFFIX_TAG_LABELS).map(tag => {
        const rows = pool.filter(mod => env.deps.getAffixTags(mod).includes(tag)), held = kept.filter(stat => env.deps.getAffixTags(stat).includes(tag));
        const tiers = [...rows.map(mod => craftGoalMaxTierFor(env,item,mod)), ...held.map(stat => Number(stat.tier) || 0)];
        const rollable = new Set(rows.map(mod => mod.statId || mod.id)).size;
        return { id: tag, name: env.deps.AFFIX_TAG_LABELS[tag], rollable, maxTier: Math.max(0, ...tiers), maxCount: Math.min(openLines(item,env.deps.EXPLICIT_AFFIX_LINE_CAP), held.length + rollable) };
    }).filter(row => row.rollable > 0);
}

/** The live pool, including blocked groups, using the same base, influence and prefix/suffix admission as actual rolls. */
export function craftGoalMaxTierFor(env, item, mod) {
    if (mod.potentialTier) return mod.potentialTier;
    return mod.fixedValue ? 0 : Math.min(env.deps.getItemCraftTier(item), mod.tierValues?.length || 20);
}

function catalogueWeights(env,item,recipe,pool,omen) {
    if (recipe.kind === 'fossil') return env.deps.weighFossilTagMods(pool, recipe.key);
    if (pool[0]?.potentialTier) return pool;
    return env.deps.equipmentCrafting.weighOmenPool(item, pool, omen);
}

export function craftGoalCatalogue(env, item, recipe, mode, omen = null) {
    if (!craftGoalEligible(env, item, recipe) || recipe.kind === 'value') return [];
    const pool = craftGoalRollPool(env, item, recipe, mode, omen), ids = new Set(pool.map(mod => mod.id));
    const candidates = env.deps.buildAvailableModPool(item).map(row => row.mod);
    const all = [...new Map([...candidates, ...pool].map(mod => [mod.id, mod])).values()];
    const kept = craftGoalKeptStats(env, item, recipe, omen), occupied = new Set(kept.flatMap(env.deps.getExplicitModStatIds));
    const room = env.deps.equipmentCrafting.affixRoom({ ...item, stats: kept }, craftGoalResultRarity(env, item,recipe));
    const weights = catalogueWeights(env,item,recipe,pool,omen);
    const weightOf = mod => Math.max(0.01, Number(mod.weight) || 1), total = weights.reduce((sum, mod) => sum + weightOf(mod), 0);
    return all.map(mod => {
        const allowed = ids.has(mod.id), maxTier = craftGoalMaxTierFor(env, item, mod);
        const reason = craftGoalCatalogueBlockReason(env, mod, { occupied, room, omen });
        const weighted = weights.find(row => row.id === mod.id), weight = weighted ? weightOf(weighted) : 0;
        return { id: mod.id, statId: mod.statId || mod.id, statIds: env.deps.getExplicitModStatIds(mod), name: mod.statName || env.deps.getStatName(mod.statId || mod.id), kind: env.deps.equipmentCrafting.affixKind(mod),
            tags: env.deps.getAffixTags(mod), maxTier, weight, share: total ? weight / total : 0, allowed, reason: allowed ? '' : reason };
    }).sort((a, b) => Number(b.allowed) - Number(a.allowed) || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, env.deps.locale));
}

export function craftGoalCatalogueBlockReason(env, mod, { occupied, room, omen }) {
    if (!env.deps.equipmentCrafting.filterOmenMods([mod], omen).length) return '선택한 뿌리의 대상 아님';
    if (env.deps.getExplicitModStatIds(mod).some(id => occupied.has(id))) return '보존 옵션과 중복';
    return !env.deps.equipmentCrafting.fitsRoom(room, mod) ? '접두나 접미 자리 부족' : '선택한 제작의 후보 아님';
}

/** The study's one input: keep candidate admission, button admission and rehearsal on the same selection. */
export function craftGoalStudy(env, context) {
    const { item, recipe, mode, omen } = context;
    return { rows: craftGoalCatalogue(env, item, recipe, mode, omen), reason: craftGoalRehearsalReason(env, item, recipe, mode, omen) };
}

export function craftGoalRehearsalSideReason(env, item, action, mode, omen) {
    return env.deps.equipmentCrafting.omenReason(item, action, omen, mode) || env.deps.equipmentCrafting.getSporeBlockReason(item, action, mode);
}

export function craftGoalRehearsalReason(env, item, recipe, mode = 'none', omen = null) {
    if (!craftGoalEligible(env, item, recipe) || !env.deps.equipmentCrafting.basicActions.includes(env.deps.equipmentCrafting.resolveAction(recipe.key, item.rarity))) return '이 재화의 제작 연습은 아직 지원하지 않습니다.';
    const action = env.deps.equipmentCrafting.resolveAction(recipe.key, item.rarity);
    if (omen && omen.effect === 'side') return craftGoalRehearsalSideReason(env, item, action, mode, omen);
    return env.deps.equipmentCrafting.getSporeBlockReason(item, action, mode) || (!craftGoalRollPool(env, item, recipe, mode, omen).length ? '부여 가능한 옵션이 없습니다.' : '')
        || craftGoalSporeGapReason(env, item, action, mode);
}

/** The live craft refuses a spore mode with nothing of its family left to give (js/item-rolls.js useCurrency): so does practice. */
export function craftGoalSporeGapReason(env, item, action, mode) {
    const spore = mode !== 'none' && env.deps.isSporeCraftEquipment(item);
    return spore && !env.deps.equipmentCrafting.sporePool(item, action, mode).length ? '선택한 수확 계열에서 새로 붙을 수 있는 옵션이 없습니다.' : '';
}

/** Roll on an isolated item only. Never swaps game, spends currency, allocates inventory ids, logs or saves. The result keeps the
 * item's id: it is shown, never put in the bag (a second item with that id would be a duplicate). omen: a 제작 뿌리 to practise
 * with ({ key, side, effect }, equipmentCrafting.omenSpec, owned or not): it changes the roll only where the live craft would use it. */
export function craftGoalRehearse(env, item, recipe, mode = 'none', omen = null) {
    const reason = craftGoalRehearsalReason(env, item, recipe, mode, omen);
    if (reason) throw Error(reason);
    const result = JSON.parse(JSON.stringify(item)), action = env.deps.equipmentCrafting.resolveAction(recipe.key, item.rarity);
    // 수확 보장은 실제 제작과 같은 함수로 고르고 굴린다(js/item-rolls.js useCurrency와 같은 규칙).
    let guaranteedStat = null;
    const used = env.deps.equipmentCrafting.omenFits(item, action, omen, mode) ? omen : null;
    if (mode !== 'none' && env.deps.isSporeCraftEquipment(item)) {
        const mod = env.deps.equipmentCrafting.pickSporeMod(item, action, mode, omen);
        if (!mod) throw Error('보장할 수확 옵션이 없습니다.');
        guaranteedStat = env.deps.equipmentCrafting.rollSporeLine(item, mod, used);
    }
    env.deps.equipmentCrafting.applyBasic(result, action, { guaranteedStat, omen: used });
    return result;
}

export function craftGoalRehearseStudy(env, context) {
    const { item, recipe, mode, omen } = context;
    return craftGoalRehearse(env, item, recipe, mode, omen);
}
