import { isSacredRelic } from '../data/sacred-relics.mjs';
import { clampNumber } from '../common/numbers.mjs';
const boolMap = (keys, raw, fallback) => Object.fromEntries(keys.map(key => [key, typeof (raw && raw[key]) === 'boolean' ? raw[key] : fallback[key] !== false]));
const PICK_GROUPS = Object.freeze({
    rarity: settings => settings.itemFilterRarities, slot: settings => settings.itemFilterSlots,
    weapon: settings => settings.itemFilterWeaponCategories, always: settings => settings.itemFilterAlways,
    beams: settings => settings.lootFx.beams, notices: settings => settings.lootFx.notices
});

/** The same normalized pickup targets and retained-item highlights; read state explicitly. */
class EquipmentLootPolicy {
    constructor(tables, deps) { this.tables = tables; this.deps = deps; this.limitedBases = null; }
    statIds() {
        return new Set(this.tables.MOD_DB.flatMap(mod => [mod.statId || mod.id,
            ...(mod.compound || []).map(stat => stat.statId || stat.id)]).filter(Boolean));
    }
    statName(id) { return this.deps.getStatName(id); }
    statOptions() {
        return [...this.statIds()].map(id => ({ id, name: this.statName(id) }))
            .sort((a, b) => a.name.localeCompare(b.name, this.deps.i18n.locale));
    }
    tagOptions() {
        return Object.entries(this.tables.AFFIX_TAG_LABELS).map(([id, name]) => ({ id, name }));
    }
    normalizeRule(rule, validIds) {
        if (!rule || !Number.isFinite(rule.minTier)) return null;
        const minTier = clampNumber(Math.floor(Number(rule.minTier)), 0, 20);
        if (typeof rule.tag === 'string') {
            return Object.hasOwn(this.tables.AFFIX_TAG_LABELS, rule.tag) && Number.isFinite(rule.minCount)
                ? { tag: rule.tag, minCount: clampNumber(Math.floor(Number(rule.minCount)), 1, 6), minTier } : null;
        }
        return validIds.has(rule.statId) && Number.isFinite(rule.minValue) ? { statId: rule.statId, minValue: Math.max(0, Number(rule.minValue)), minTier } : null;
    }
    ruleKey(rule) {
        return rule.tag ? 'tag:' + rule.tag : rule.statId;
    }
    normalizeTargets(input, validIds = this.statIds()) {
        const source = input && typeof input === 'object' ? input : {};
        const seen = new Set();
        const rules = (Array.isArray(source.rules) ? source.rules : []).map(rule => this.normalizeRule(rule, validIds)).filter(rule => {
            if (!rule || seen.has(this.ruleKey(rule))) return false;
            seen.add(this.ruleKey(rule));
            return true;
        }).slice(0, 6);
        return { enabled: source.enabled === true, slot: this.tables.EQUIPMENT_DROP_SLOTS.includes(source.slot) ? source.slot : 'any',
            scope: source.scope === 'all' ? 'all' : 'explicit',
            minMatches: clampNumber(Math.floor(Number(source.minMatches) || 1), 1, Math.max(1, rules.length)), rules };
    }
    normalizeSettings(settings) {
        settings.autoSalvageEnabled = !!settings.autoSalvageEnabled;
        settings.autoSalvageRarities = { ...this.deps.defaults.settings.autoSalvageRarities, ...settings.autoSalvageRarities };
        settings.itemFilterRarities = { ...this.deps.defaults.settings.itemFilterRarities, ...settings.itemFilterRarities };
        settings.itemFilterMinHiddenTier = clampNumber(Math.floor(Number(settings.itemFilterMinHiddenTier) || 1), 1, 20);
        settings.itemFilterTierThreshold = clampNumber(Math.floor(Number(settings.itemFilterTierThreshold) || 10), 1, 20);
        settings.itemFilterMinTierCount = clampNumber(Math.floor(Number(settings.itemFilterMinTierCount) || 0), 0, 6);
        settings.equipmentTargets = this.normalizeTargets(settings.equipmentTargets);
        settings.lootNameColors = this.restoreNameColors(settings.lootNameColors);
        this.normalizePickupDetail(settings);
    }
    normalizePickupDetail(settings) {
        const defaults = this.deps.defaults.settings, rarities = Object.keys(this.tables.ITEM_RARITY_LABELS), tiers = settings.itemFilterMinTiers || {};
        const legacy = rarities.every(key => !(Number(tiers[key]) > 1)) ? settings.itemFilterMinHiddenTier : null;
        settings.itemFilterMinTiers = Object.fromEntries(rarities.map(key => [key, clampNumber(Math.floor(Number(legacy || tiers[key]) || 1), 1, 20)]));
        settings.itemFilterMinHiddenTier = 1;
        settings.itemFilterSlots = boolMap(this.tables.EQUIPMENT_DROP_SLOTS, settings.itemFilterSlots, defaults.itemFilterSlots);
        settings.itemFilterWeaponCategories = boolMap(Object.keys(this.tables.WEAPON_CATEGORIES), settings.itemFilterWeaponCategories, defaults.itemFilterWeaponCategories);
        settings.itemFilterAlways = boolMap(Object.keys(defaults.itemFilterAlways), settings.itemFilterAlways, defaults.itemFilterAlways);
        const fx = settings.lootFx || {};
        settings.lootFx = { beams: boolMap(Object.keys(defaults.lootFx.beams), fx.beams, defaults.lootFx.beams),
            notices: boolMap(Object.keys(defaults.lootFx.notices), fx.notices, defaults.lootFx.notices) };
    }
    pickupPreset(key, zone) {
        const preset = this.tables.ITEM_PICKUP_PRESETS[key];
        if (!preset) return null;
        const tierFloor = preset.tierBelowZoneCap ? Math.max(1, this.deps.getZoneEquipmentTierCap(zone) - preset.tierBelowZoneCap) : 1;
        return { itemFilterEnabled: true, itemFilterRarities: { ...preset.rarities }, itemFilterMinHiddenTier: 1, itemFilterMinTierCount: 0,
            itemFilterMinTiers: { normal: tierFloor, magic: tierFloor, rare: tierFloor, unique: tierFloor },
            itemFilterOnlyNewCodexUnique: !!preset.onlyNewCodexUnique };
    }
    targetLines(item, scope) {
        const stats = item.stats || [];
        return (scope === 'all' ? stats.concat(item.baseStats || [], item.underEnchant || []) : stats).filter(Boolean);
    }
    pickGroup(settings, group) {
        return Object.hasOwn(PICK_GROUPS, group) ? PICK_GROUPS[group](settings) : null;
    }
    togglePick(settings, group, key) {
        const map = this.pickGroup(settings, group);
        if (!map || !Object.hasOwn(map, key)) return false;
        map[key] = map[key] === false;
        return true;
    }
    updatePickup(settings, input) {
        const tiers = input.itemFilterMinTiers;
        if (!Number.isFinite(input.itemFilterTierThreshold) || !Number.isFinite(input.itemFilterMinTierCount)) return false;
        if (!tiers || Object.keys(this.tables.ITEM_RARITY_LABELS).some(key => !Number.isFinite(tiers[key]))) return false;
        const next = { ...settings, itemFilterEnabled: input.itemFilterEnabled === true,
            itemFilterOnlyNewCodexUnique: input.itemFilterOnlyNewCodexUnique === true,
            itemFilterMinTiers: { ...tiers },
            itemFilterTierThreshold: clampNumber(Math.floor(input.itemFilterTierThreshold), 1, 20),
            itemFilterMinTierCount: clampNumber(Math.floor(input.itemFilterMinTierCount), 0, 6) };
        this.normalizePickupDetail(next);
        Object.assign(settings, next);
        return true;
    }
    applyPreset(settings, key, zone) {
        const patch = this.pickupPreset(key, zone);
        if (!patch) return false;
        const next = { ...settings, ...patch };
        this.normalizeSettings(next);
        Object.assign(settings, next);
        return true;
    }
    updateTargets(settings, input) {
        if (!Array.isArray(input.rules) || input.rules.some(rule => !rule)) return false;
        if (new Set(input.rules.map(rule => this.ruleKey(rule))).size !== input.rules.length) return false;
        settings.equipmentTargets = this.normalizeTargets(input);
        return true;
    }
    addTarget(settings, kind) {
        return this.appendRule(settings.equipmentTargets, kind);
    }
    appendRule(filter, kind) {
        if (filter.rules.length >= 6 || !['stat', 'tag'].includes(kind)) return false;
        const field = kind === 'tag' ? 'tag' : 'statId';
        const options = kind === 'tag' ? this.tagOptions() : this.statOptions();
        const option = options.find(row => !filter.rules.some(rule => rule[field] === row.id));
        if (!option) return false;
        const rule = kind === 'tag' ? { tag: option.id, minCount: 2, minTier: 0 } : { statId: option.id, minValue: 0, minTier: 0 };
        filter.rules = [...filter.rules, rule];
        return true;
    }
    removeTarget(settings, index) {
        const filter = settings.equipmentTargets;
        if (!Number.isInteger(index) || index < 0 || index >= filter.rules.length) return false;
        settings.equipmentTargets = this.normalizeTargets({ ...filter, rules: filter.rules.filter((_, i) => i !== index) });
        return true;
    }
    targetStats(lines) {
        return lines.flatMap(stat => [stat, ...(stat.extraStats || []).map(extra => ({ ...extra, tier: stat.tier }))]);
    }
    lineMatchesRule(stat, rule) {
        if (!stat || Number(stat.tier || 0) < rule.minTier) return false;
        return rule.tag ? this.deps.getAffixTags(stat).includes(rule.tag) : stat.id === rule.statId && Number(stat.val) >= rule.minValue;
    }
    ruleMet(rule, lines, expanded) {
        return rule.tag ? lines.filter(line => this.lineMatchesRule(line, rule)).length >= rule.minCount : expanded.some(stat => this.lineMatchesRule(stat, rule));
    }
    meetsOptions(filter, lines) {
        const expanded = this.targetStats(lines);
        return filter.rules.filter(rule => this.ruleMet(rule, lines, expanded)).length >= filter.minMatches;
    }
    matches(item, targetGame) {
        const filter = targetGame.settings && targetGame.settings.equipmentTargets;
        if (!filter || !filter.enabled || !filter.rules.length || !item) return false;
        if (filter.slot !== 'any' && filter.slot !== item.slot) return false;
        return this.meetsOptions(filter, this.targetLines(item, filter.scope));
    }
    // Colour rules are independent of pickup, salvage and target protection. Never widen a damaged rule.
    get nameColorLimit() { return 12; }
    colorBases(slot) {
        return this.tables.BASE_ITEM_DB.filter(base => slot === 'any' || base.slot === slot);
    }
    validColorInput(input) {
        if (typeof input?.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(input.color)) return false;
        if (!Array.isArray(input.rules) || input.rules.length > 6 || typeof input.baseId !== 'string') return false;
        return input.baseId ? this.colorBases(input.slot).some(base => base.id === input.baseId) : input.rules.length > 0;
    }
    normalizeNameColor(input, ids = this.statIds()) {
        if (!this.validColorInput(input)) return null;
        const { slot, scope, minMatches, rules } = this.normalizeTargets(input, ids);
        if (slot !== input.slot || scope !== input.scope || rules.length !== input.rules.length || minMatches !== input.minMatches) return null;
        return { baseId: input.baseId, slot, scope, minMatches, rules, color: input.color.toLowerCase() };
    }
    restoreNameColors(saved) {
        if (!Array.isArray(saved) || !saved.length) return [];
        const ids = this.statIds();
        return saved.slice(0, this.nameColorLimit).map(row => this.normalizeNameColor(row, ids)).filter(Boolean);
    }
    setNameColor(settings, index, input) {
        const list = settings.lootNameColors;
        if (!Number.isInteger(index) || index < 0 || index > list.length || index >= this.nameColorLimit) return false;
        const row = this.normalizeNameColor(input);
        if (!row) return false;
        const next = list.slice();
        next[index] = row;
        settings.lootNameColors = next;
        return true;
    }
    moveNameColor(settings, index, remove) {
        const list = settings.lootNameColors;
        if (!Number.isInteger(index) || !list[index]) return false;
        const next = list.filter((_, i) => i !== index);
        if (!remove) next.unshift(list[index]);
        settings.lootNameColors = next;
        return true;
    }
    colorBaseMatches(item, rule) {
        return (rule.slot === 'any' || rule.slot === item.slot) && (!rule.baseId || rule.baseId === item.baseId);
    }
    nameColor(item, settings) {
        if (!settings.lootNameColors?.length) return null;
        const lines = {};
        for (const rule of settings.lootNameColors) {
            if (!this.colorBaseMatches(item, rule)) continue;
            if (!rule.rules.length) return rule.color;
            lines[rule.scope] ??= this.targetLines(item, rule.scope);
            if (this.meetsOptions(rule, lines[rule.scope])) return rule.color;
        }
        return null;
    }
    isNewUnique(item, state) {
        if (!item || item.rarity !== 'unique') return false;
        const key = this.deps.getUniqueCodexKeyByItem(item), entry = key && state.uniqueCodex ? state.uniqueCodex[key] : null;
        return !!key && !(entry && entry.baseName);
    }
    // Only the best newly retained piece gets the return animation. One-line bases
    // roll exceptional fairly often, so require at least two independent rolls.
    returnFind(item, before, info) {
        if (isSacredRelic(item)) return 'relic';
        if (info.priority === 3) return 'target';
        if (info.rareRoll) return 'rareRoll';
        if (item.exceptionalAllLines && item.baseStats?.length >= 2) return 'exceptional';
        if (this.isNewUnique(item, before)) return 'first';
        return '';
    }
    specialBase(item) {
        this.limitedBases ??= new Set(this.tables.BASE_ITEM_DB.filter(base => base.realmBase || base.dropOnly).map(base => base.id));
        return this.limitedBases.has(item.baseId) || item.baseStats?.some(line => line?.exceptional || line?.altar)
            || item.stats?.some(line => line?.lockedByHoney) || item.latent?.length
            || ['corrupted','influence','voidSocket','encroached','chaosInfusion','exceptionalBase',
                'exceptionalAllLines','regionFind','blankBase','dualBirth'].some(key => item[key]);
    }
    // Presentation only. The existing fineRare filter still uses its wider band.
    rareRoll(item) {
        const rank=this.rollRank(item);
        if(rank==='honey')return this.deps.translate('최고 등급 최대치 벌꿀 고정');
        if(rank==='fossil')return this.deps.translate('화석 전용 옵션 2줄');
        if(rank>=2)return this.deps.translate('최고 등급 옵션 {count}줄',{count:rank});
        if(rank===1)return this.deps.translate('특출 베이스에 최고 등급 옵션');
        return '';
    }
    rollRank(item) {
        const cap=Number(item.affixTierCap);
        if (item.rarity!=='rare' || !(cap>=this.tables.LOOT_OMENS.fineRare.minCap) || !Array.isArray(item.stats))return 0;
        const {top,fossil,honey}=this.rollLines(item,cap);
        if(honey)return 'honey';
        if(fossil>=2)return 'fossil';
        return top>=2 || item.exceptionalBase ? top : 0;
    }
    rollLines(item,cap) {
        let top=0,fossil=0,honey=false;
        for(const stat of item.stats) {
            if (!stat) continue;
            if (stat.fossilExclusive || stat.fossilExclusiveDrop || stat.fossilExclusiveSpore)fossil++;
            if (Number(stat.tier)!==cap) continue;
            top++;
            if (stat.lockedByHoney && Number(stat.valMax)>0 && Number(stat.val)>=Number(stat.valMax))honey=true;
        }
        return {top,fossil,honey};
    }
    floorPriority(row, state) {
        const item = row.item;
        if (this.targetTone(item, state)) return 5;
        if (item.rarity === 'unique') return 4;
        if (row.kind !== 'jewel' && (this.rollRank(item) || this.specialBase(item))) return 3;
        return { rare: 2, magic: 1 }[item.rarity] || 0;
    }
    targetTone(item, state) {
        return this.targetHighlight(item,state)?.color || null;
    }
    targetHighlight(item, targetGame) {
        if (item.rarity === 'unique' && (targetGame.uniqueHuntTargets || []).includes(this.deps.getUniqueCodexKeyByItem(item))) return { targetUnique: true, reason: this.deps.translate('목표 고유 획득'), color: '#7fffd2', priority: 3 };
        if (this.matches(item, targetGame)) return { reason: this.deps.translate('목표 옵션 일치'), color: '#7fffd2', priority: 3 };
        return null;
    }
    highlight(item, targetGame) {
        const target=this.targetHighlight(item,targetGame);
        if(target)return target;
        if (item.rarity === 'unique') return { reason: this.deps.translate('고유 장비 획득'), color: '#ffbb69', priority: 2 };
        const rareRoll=this.rareRoll(item);
        if (rareRoll) return { reason:rareRoll, rareRoll:true, color:'#f3d779', priority:2 };
        if (item.exceptionalBase) return { reason: this.deps.translate('특출 베이스 발견'), color: '#f3d779', priority: 1 };
        if (item.corrupted) return { reason: this.deps.translate('타락 장비 발견'), color: '#e7685c', priority: 1 };
        return null;
    }
    ownedItems(state) {
        const equipped = this.deps.getEquipmentLoadoutOwnedItems(state);
        const stash = state.offlineProgress || {};
        return [...new Set(equipped.concat(state.equipmentTemporaryStorage || [], stash.stash || [], stash.protectedOverflow || []))];
    }
    returnLocations(state) {
        const locations = new Map();
        const offline = state.offlineProgress || {};
        const mark = (list, label) => list?.forEach(item => locations.set(item, label));
        mark(offline.stash, this.deps.translate('방치 보관함'));
        mark(offline.protectedOverflow, this.deps.translate('방치 보관함'));
        mark(state.equipmentTemporaryStorage, this.deps.translate('임시 보관함'));
        mark(Object.values(state.equipment || {}), this.deps.translate('자동 착용'));
        return locations;
    }
    collectHighlights(before, after) {
        const seen = new Set(this.ownedItems(before).map(item => String(item.id)));
        const rows = [], retained = [], locations = this.returnLocations(after);
        const order = ['relic', 'target', 'rareRoll', 'exceptional', 'first', ''];
        for (const item of this.ownedItems(after)) {
            const id = String(item.id);
            if (seen.has(id)) continue;
            seen.add(id);
            retained.push(item);
            const info = this.highlight(item, before);
            if (!info) continue;
            const find = this.returnFind(item, before, info);
            rows.push({ id: item.id, name: item.name, rarity: item.rarity, slot: item.slot, location: locations.get(item) || this.deps.translate('장비창'), ...info, find });
        }
        rows.sort((a, b) => order.indexOf(a.find) - order.indexOf(b.find) || b.priority - a.priority);
        return { items: rows.slice(0, 5), total: rows.length, retained };
    }
}
export const createEquipmentLootPolicy = (tables, deps) => new EquipmentLootPolicy(tables, deps);
