import { equipmentInventorySlot, setEquipmentSlotFilter, equipmentMobilePane } from '../state/search-filters.mjs';
import { getInventoryRarityFilterKeys, getInventoryRarityFilter } from './static-inventory-filters.mjs';

const ITEM_TAG_GROUPS = ['option', 'unique'];

function equipmentSearchStatText(deps, stat, resolveName) {
    const value = stat || {};
    const name = value.statName || (resolveName ? deps.getStatName(value.id || '') : '');
    return `${value.id || ''} ${name || ''}`;
}

export function getEquipmentSearchText(runtime, item) {
    const deps = runtime.deps;
    const base = (item.baseStats || []).map(stat => equipmentSearchStatText(deps, stat, false)).join(' ');
    const stats = (item.stats || []).map(stat => equipmentSearchStatText(deps, stat, true)).join(' ');
    const under = item.underEnchant ? `${equipmentSearchStatText(deps, item.underEnchant, true)} ${item.underEnchant.val || ''}` : '';
    return `${item.name || ''} ${item.baseName || ''} ${deps.getItemSlotDisplayLabel(item)} ${deps.getWeaponCategoryName(item)} ${item.rarity || ''} ${deps.ITEM_RARITY_LABELS[item.rarity] || ''} ${base} ${stats} ${under}`;
}

function renderTagSelect(runtime, id, allLabel, tags, value) {
    const deps = runtime.deps;
    const select = deps.document.getElementById(id);
    if (!select) return;
    const choices = Array.from(tags).sort((a, b) => a[1].localeCompare(b[1], deps.i18n.locale));
    const signature = JSON.stringify([allLabel, choices]);
    if (select.dataset.optionSignature !== signature) {
        // Keep the native picker intact while the rest of the bag refreshes.
        if (select === deps.document.activeElement && select.dataset.optionSignature) {
            select.dataset.optionUpdatePending = 'true';
            return;
        }
        const options = choices.map(([key, label]) => `<option value="${deps.escapeHTML(key)}">#${deps.escapeHTML(label)}</option>`).join('');
        select.innerHTML = `<option value="">${deps.escapeHTML(allLabel)}</option>${options}`;
        select.dataset.optionSignature = signature;
    }
    delete select.dataset.optionUpdatePending;
    if (select.value !== value) select.value = value;
}

function getItemTagSelection(runtime) {
    const owner = runtime.deps.game;
    if (runtime.state.tagOwner !== owner) {
        runtime.state.tagOwner = owner;
        runtime.state.itemTags = { option: '', unique: '' };
    }
    return runtime.state.itemTags;
}

export function hasEquipmentInventoryItemTags(runtime) {
    return Object.values(getItemTagSelection(runtime)).some(Boolean);
}

function getItemOptions(item) {
    const baseStats = Array.isArray(item.baseStats) ? item.baseStats : [];
    const stats = Array.isArray(item.stats) ? item.stats : [];
    return [...baseStats, ...stats, item.underEnchant, item.stat].filter(Boolean);
}

function collectItemOption(deps, tags, stat) {
    const id = String(stat.id || '').trim();
    const name = String(stat.statName || '').trim();
    if (!id && !name) return '';
    const key = id ? `id:${id}` : `name:${name}`;
    if (tags.has(key)) return key;
    const localized = deps.getStatName(id) || id;
    tags.set(key, localized !== id ? localized : deps._t(name || id));
    return key;
}

function describeBagRows(runtime) {
    const { deps } = runtime;
    const tags = { slot: new Map(), option: new Map(), unique: new Map() };
    const rows = deps.game.inventory.flatMap((item, idx) => {
        if (!item) return [];
        if (item.slot && !tags.slot.has(item.slot)) tags.slot.set(item.slot, deps.getItemSlotDisplayLabel(null, item.slot));
        const uniqueName = item.rarity === 'unique' ? String(item.name || item.baseName || '') : '';
        const unique = uniqueName && `name:${uniqueName}`;
        if (unique && !tags.unique.has(unique)) tags.unique.set(unique, deps._t(uniqueName));
        const options = getItemOptions(item).map(stat => collectItemOption(deps, tags.option, stat));
        return [{ item, idx, options, unique }];
    });
    return { tags, rows };
}

function getBagTagFilters(runtime, tags, includeItemTags) {
    const itemTags = includeItemTags ? getItemTagSelection(runtime) : { option: '', unique: '' };
    for (const group of ITEM_TAG_GROUPS) {
        if (!tags[group].has(itemTags[group])) itemTags[group] = '';
    }
    const slot = equipmentInventorySlot(runtime.deps.game);
    const rarities = getInventoryRarityFilter(runtime);
    const hiddenRarities = getInventoryRarityFilterKeys().filter(rarity => !rarities[rarity]);
    return { ...itemTags, slot: tags.slot.has(slot) ? slot : '', hiddenRarities };
}

function itemMatchesTags(row, filters, isItemRarityVisible) {
    const { option, unique, slot } = filters;
    return (!slot || row.item.slot === slot) && isItemRarityVisible(row.item)
        && (!option || row.options.includes(option)) && (!unique || row.unique === unique);
}

function syncBagTagControls(runtime, tags, filters, active) {
    const { deps } = runtime;
    renderTagSelect(runtime, 'ui-equipment-slot-filter', deps._t('모든 칸'), tags.slot, filters.slot);
    renderTagSelect(runtime, 'ui-equipment-option-filter', deps._t('모든 옵션'), tags.option, filters.option);
    renderTagSelect(runtime, 'ui-equipment-unique-filter', deps._t('모든 고유 장비'), tags.unique, filters.unique);
    const reset = deps.document.getElementById('ui-equipment-tag-reset');
    if (reset) reset.disabled = !active;
    const summary = deps.document.getElementById('ui-equipment-tag-summary');
    if (!summary) return;
    const labels = Object.keys(tags).map(group => tags[group].get(filters[group])).filter(Boolean);
    if (filters.hiddenRarities.length) {
        const selected = getInventoryRarityFilterKeys().filter(rarity => !filters.hiddenRarities.includes(rarity));
        labels.unshift(...selected.map(rarity => deps._t(deps.ITEM_RARITY_LABELS[rarity])));
    }
    const text = labels.map(label => `#${label}`).join(' · ') || (active ? deps._t('표시할 장비가 없습니다.') : '');
    if (summary.textContent !== text) summary.textContent = text;
    summary.hidden = !active;
}

export function getEquipmentInventoryBagView(runtime, isItemRarityVisible, includeItemTags = true) {
    const { tags, rows } = describeBagRows(runtime);
    const filters = getBagTagFilters(runtime, tags, includeItemTags);
    const filterActive = Boolean(filters.slot || filters.option || filters.unique || filters.hiddenRarities.length);
    syncBagTagControls(runtime, tags, filters, filterActive);
    const matchedRows = rows.reverse().map(row => {
        const tagMatched = itemMatchesTags(row, filters, isItemRarityVisible);
        return { item: row.item, idx: row.idx, filterActive, tagMatched, filterMatched: tagMatched };
    });
    const triage = runtime.deps.equipmentTriage;
    const triageFilter = triage?.currentFilter() || 'all';
    const filterKey = filterActive || triageFilter !== 'all' ? JSON.stringify([filters, triageFilter]) : '';
    return { rows: triage ? triage.filterRows(matchedRows) : matchedRows, filterKey };
}

function resetBagTags(runtime) {
    for (const group of ITEM_TAG_GROUPS) getItemTagSelection(runtime)[group] = '';
    setEquipmentSlotFilter(runtime.deps.game, 'slot', 'all');
    const rarities = getInventoryRarityFilter(runtime);
    for (const rarity of getInventoryRarityFilterKeys()) rarities[rarity] = true;
}

export function setEquipmentInventoryView(runtime, key, value) {
    if (key === 'reset') resetBagTags(runtime);
    else if (ITEM_TAG_GROUPS.includes(key)) getItemTagSelection(runtime)[key] = String(value || '');
    else setEquipmentSlotFilter(runtime.deps.game, key, value);
    runtime.deps.updateStaticUI();
}

export function syncEquipmentMobilePane(runtime) {
    const pane = equipmentMobilePane(runtime.deps.game);
    const workspace = runtime.deps.document.querySelector('#item-tab-equip .equipment-workspace');
    if (!workspace || workspace.dataset.mobilePane === pane) return;
    workspace.dataset.mobilePane = pane;
    for (const button of workspace.querySelectorAll('.eqw-pane-switch [data-pane]')) {
        button.setAttribute('aria-pressed', String(button.dataset.pane === pane));
    }
}

export function setEquipmentMobilePane(runtime, pane) {
    if (!['inventory', 'loadout'].includes(pane)) return;
    equipmentMobilePane(runtime.deps.game, pane);
    syncEquipmentMobilePane(runtime);
    if (typeof runtime.deps.saveGame === 'function') runtime.deps.saveGame({ skipCloudSync: true });
}
