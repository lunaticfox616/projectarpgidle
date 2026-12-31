import { divineText } from '../common/offering.mjs';
import { finishEffectText } from '../data/equipment-finishes.mjs';
import { affixKindName, storedKind } from './equipment-affix-kind.mjs';

function headingItem(deps, item, role) {
    const { escapeHTML, getItemCraftTier, getEquipmentGridVisualAsset } = deps;
    const icon = escapeHTML(getEquipmentGridVisualAsset(item));
    const name = escapeHTML(item.name || item.baseName || deps._t('장비'));
    return `<div class="eqw-pair-item"><img src="${icon}" alt="" draggable="false"><div><small>${escapeHTML(role)}　T${getItemCraftTier(item)}</small><b class="${escapeHTML(item.rarity || 'normal')}">${name}</b></div></div>`;
}

export function pairHeading(deps, item, worn, flags, toggle) {
    const title = deps._t('장비 비교');
    const note = flags ? `<small>${deps.escapeHTML(flags)}</small>` : '';
    const from = headingItem(deps, worn, deps._t('장착 중'));
    const to = headingItem(deps, item, deps._t('교체 후'));
    return `<h4 class="eqw-title">${title}${note}${toggle}</h4><div class="eqw-pick eqw-pair">${from}<span aria-hidden="true">→</span>${to}</div>`;
}

function optionValue(deps, stat, base) {
    const id = stat.id || stat.stat;
    const effect = divineText(stat, deps._t) || finishEffectText(stat, deps._t);
    if (effect) return { id: `${id}:${stat.val}`, label: effect, value: '✓' };
    const name = deps._t(stat.statName || deps.getStatName(id));
    const label = name.replace(/\s*[（(]%[)）]$/, '');
    const tier = !base && !deps.isFixedEquipmentAffix(stat) && stat.tier > 0 ? stat.tier : null;
    const value = deps.formatSignedValue(id, stat.val) + (label === name ? '' : '%');
    return { id, label, tier, value };
}

// Match by stat identity within each section. A second roll gets its own row.
function addCell(rows, column, option) {
    let row = rows.find(entry => entry.id === option.id && !entry.cells[column]);
    if (!row) {
        row = { id: option.id, label: option.label, cells: [] };
        rows.push(row);
    }
    row.cells[column] = option;
}

function collectColumn(deps, groups, item, column) {
    const ward = deps.colonyWards.beltRoll(item);
    if (ward != null) addCell(groups.base, column, { id: 'wardSlots', label: deps._t('액막이 칸'), value: String(ward) });
    for (const stat of item.baseStats || []) addCell(groups.base, column, optionValue(deps, stat, true));
    for (const stat of item.stats || []) {
        const rows = groups[storedKind(deps, item, stat)] || groups.extra;
        addCell(rows, column, optionValue(deps, stat, false));
        for (const extra of stat.extraStats || []) addCell(rows, column, optionValue(deps, extra, false));
    }
    collectSpecial(deps, groups, item, column);
}

function collectSpecial(deps, groups, item, column) {
    if (item.chaosInfusion) addCell(groups.special, column, optionValue(deps, item.chaosInfusion, false));
    if (item.encroached?.liberated && item.encroached.chosen) {
        addCell(groups.special, column, optionValue(deps, item.encroached.chosen, false));
    }
}

function valueCell(deps, option) {
    if (!option) return '<td class="eqw-absent">—</td>';
    const tier = option.tier ? `<small>T${deps.escapeHTML(String(option.tier))}</small> ` : '';
    return `<td>${tier}<span>${deps.escapeHTML(option.value)}</span></td>`;
}

function sectionHtml(deps, section, rows, columns, first) {
    const labels = { base: deps._t('기본 옵션'), extra: deps._t('추가 옵션') };
    const name = labels[section] || affixKindName(deps._t, section);
    const head = !first ? '' : columns.map(label => `<th scope="col">${deps.escapeHTML(label)}</th>`).join('');
    const body = rows.map(row => {
        const cells = columns.map((_, index) => valueCell(deps, row.cells[index])).join('');
        return `<tr><th scope="row">${deps.escapeHTML(row.label)}</th>${cells}</tr>`;
    }).join('');
    return `<tbody class="eqw-section-${section}"><tr><th scope="rowgroup" colspan="${first ? 1 : columns.length + 1}">${name}</th>${head}</tr>${body}</tbody>`;
}

export function optionComparison(deps, context, panes) {
    const { item, worn, view } = context;
    const columns = worn.map(slot => worn.length === 1 ? deps._t('장착 중') : deps._t(deps.getDualSlotDisplayLabel(slot)));
    columns.push(deps._t('교체 후'));
    const groups = { base: [], prefix: [], suffix: [], extra: [], special: [] };
    worn.forEach((slot, i) => collectColumn(deps, groups, deps.game.equipment[slot], i));
    collectColumn(deps, groups, item, worn.length);
    const sections = Object.entries(groups).filter(([, rows]) => rows.length);
    if (!sections.length) return panes;
    const table = deps.document.createElement('table');
    table.className = 'eqw-options';
    table.dataset.columns = String(columns.length);
    table.innerHTML = sections.map(([key, rows], index) => sectionHtml(deps, key, rows, columns, index === 0)).join('');
    const full = deps.document.createElement('details');
    full.className = 'eqw-full-items';
    full.innerHTML = `<summary>${deps._t('장비 상세')}</summary>`;
    full.append(panes);
    let open = !!view?.expanded;
    full.open = open;
    full.addEventListener('toggle', () => {
        if (!full.isConnected || full.open === open) return;
        open = full.open;
        deps.equipmentInventoryInteraction.positionInspector();
        if (open) full.querySelector('summary').scrollIntoView({ block: 'start' });
    });
    const result = deps.document.createDocumentFragment();
    const hint = panes.querySelector('.eqw-compare-pane:first-child .equipment-slot-hint');
    if (hint) result.append(hint);
    result.append(table, full);
    return result;
}
