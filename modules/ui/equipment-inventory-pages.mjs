import { bagPageLabels } from '../state/bag-page-labels.mjs';
import { cancelCarry } from './equipment-inventory-carry.mjs';
import { setFocusedKey, getPageIndex, notify } from './equipment-inventory-model.mjs';
import { getEquipmentBagFootprint } from '../domain/item-footprints.mjs';

/** The tab switch queues a redraw. Resolve the item's location in that draw, never against the old page. */
export function revealCraftItem(runtime) {
    const d = runtime.deps, owner = d.game;
    const item = d.getSelectedCraftItem({ includeJewel: true });
    if (!item) return notify(runtime, d._t('선택한 아이템을 찾을 수 없습니다.'));
    d.switchItemSubtab('item-tab-equip');
    if (owner !== d.game || owner.itemSubtab !== 'item-tab-equip') return;
    runtime.state.craftTarget = item;
    d.updateStaticUI();
}

function locateCraftTarget(runtime, layout) {
    const item = runtime.state.craftTarget, d = runtime.deps;
    runtime.state.craftTarget = null;
    if (d.game.itemSubtab !== 'item-tab-equip') return;
    const slot = Object.keys(d.game.equipment).find(key => d.game.equipment[key] === item);
    const entry = slot ? null : layout.entries.find(row => row.item === item);
    if (!slot && !entry) return notify(runtime, d._t('선택한 아이템을 찾을 수 없습니다.'));
    if (entry) runtime.state.activePage = Math.floor(entry.row / layout.rowsPerPage);
    setFocusedKey(runtime, entry ? entry.key : d.equipmentLoadoutRuntime.ensureItemIdentity(item));
    runtime.state.focusedEquipmentSlot = slot || null;
    if (entry && runtime.state.lastPageFilterKey) runtime.state.revealedKey = entry.key;
}

export function setPage(runtime, pageIndex) {
    const { state, deps } = runtime;
    const count = state.resultPages || deps.equipmentInventoryGridRuntime.ensureState(deps.game).pageCount;
    const nextPage = Math.max(0, Math.min(count - 1, Math.floor(Number(pageIndex) || 0)));
    const key = state.resultPages ? 'resultPage' : 'activePage';
    if (nextPage === state[key]) return false;
    cancelCarry(runtime);
    state[key] = nextPage;
    setFocusedKey(runtime, null);
    deps.updateStaticUI();
    return true;
}

function syncPageEditor(runtime) {
    const { state, deps } = runtime;
    const editor = deps.document.getElementById('eqw-page-editor');
    if (!editor) return;
    editor.hidden = !!state.resultPages;
    if (editor.hidden) return;
    const page = state.activePage;
    const label = deps.game.settings.bagPageLabels?.[page];
    if (editor.dataset.page === String(page) && editor.closest('details').open) return;
    editor.dataset.page = String(page);
    editor.querySelector('legend').textContent = deps._t('{page}페이지 설정', { page: page + 1 });
    editor.querySelector('input').value = label?.name || '';
    editor.querySelector('select').value = label?.color || 'gold';
}

export function savePageLabel(runtime) {
    const { state, deps } = runtime;
    const editor = deps.document.getElementById('eqw-page-editor');
    if (!editor || state.resultPages || Number(editor.dataset.page) !== state.activePage) return;
    const labels = [...(deps.game.settings.bagPageLabels || [])];
    labels[state.activePage] = { name: editor.querySelector('input').value, color: editor.querySelector('select').value };
    deps.game.settings.bagPageLabels = bagPageLabels(labels, deps.EQUIPMENT_INVENTORY_MAX_PAGES);
    editor.closest('details').open = false;
    deps.saveGame?.({ skipCloudSync: true });
    deps.updateStaticUI();
}

// Results have no physical empty cells. Only the item's key and inventory index are actionable.
function matchingPage(runtime, rows) {
    const { state, deps } = runtime;
    const short = deps.uiDisplay.matches('(max-width: 640px) and (max-height: 839px)');
    const height = short ? (deps.uiDisplay.matches('(max-height: 759px)') ? 3 : 4) : 5;
    const columns = 8, size = columns * height;
    if (state.resultSize && size !== state.resultSize) state.resultPage = Math.floor(state.resultPage * state.resultSize / size);
    state.resultSize = size;
    const matched = rows.filter(row => row.filterMatched);
    state.resultPages = Math.max(1, Math.ceil(matched.length / size));
    state.resultPage = Math.min(state.resultPage, state.resultPages - 1);
    const start = state.resultPage * size;
    const entries = matched.slice(start, start + size).map(({item}, i) => ({
        key: deps.equipmentInventoryGridRuntime.getItemKey(item), item, column: i % columns,
        row: Math.floor(i / columns), columns: 1, rows: 1, result: true
    }));
    return { columns, rows: height, rowsPerPage: height, pageCount: state.resultPages, page: state.resultPage, entries, matches: matched.length };
}

function displayPage(runtime, layout, rows, filterKey) {
    const { state, deps } = runtime;
    if (filterKey !== state.lastPageFilterKey) {
        state.lastPageFilterKey = filterKey;
        state.resultPage = 0;
        state.revealedKey = null;
        cancelCarry(runtime);
    }
    if (state.craftTarget) locateCraftTarget(runtime, layout);
    if (filterKey && !state.revealedKey && !state.touchArrange) return matchingPage(runtime, rows);
    state.resultPages = 0;
    return deps.equipmentInventoryGridRuntime.getPageLayout(layout, getPageIndex(runtime, layout.pageCount));
}

function resultLabel(deps, view, rows) {
    if (view.matches === undefined) return '';
    if (rows[0]?.purpose === 'upgrade' && deps.equipmentTriage.isAnalyzing()) return deps._t('분석 중');
    return deps._t('검색 결과 {count}개', { count: view.matches });
}

export function renderPageControls(runtime, layout, rows, filterKey) {
    const view = displayPage(runtime, layout, rows, filterKey);
    const { deps, state } = runtime;
    const root = deps.document.getElementById('ui-equipment-inventory-pages');
    const label = deps.document.getElementById('ui-inventory-page-label');
    if (label) {
        const text = resultLabel(deps, view, rows);
        if (label.textContent !== text) label.textContent = text;
        label.hidden = !text;
    }
    renderTemporaryStorage(runtime);
    syncPageEditor(runtime);
    if (root) {
        deps.writeHtmlIfChanged(root, pageControlsHtml(runtime, state.resultPages ? view : layout, view.page));
        keepPageInView(runtime, root, view.page);
    }
    return view;
}

function pageControlsHtml(runtime, layout, page) {
    const { _t, game, escapeHTML } = runtime.deps;
    const result = !!runtime.state.resultPages;
    if (result && layout.pageCount === 1) return '';
    const used = result ? [] : getPageCellsUsed(runtime, layout), cells = layout.columns * layout.rowsPerPage;
    const pages = Array.from({ length: layout.pageCount }, (_, index) => {
        const label = result ? null : game.settings.bagPageLabels?.[index];
        const name = escapeHTML(label?.name || '');
        const text = result ? _t('검색 결과 {page}/{count}', { page: index + 1, count: layout.pageCount })
            : _t('{value}페이지, {used}/{cells}칸', { value: index + 1, used: used[index], cells });
        return pageButton(index, index === page, { name, color: label?.color || 'gold', text: name ? name + '  ' + text : text }, result ? 0 : used[index] / cells);
    });
    const buttons = pages.map(row => row.button).join('');
    const now = layout.pageCount > 1 ? `<span class="equipment-inventory-page-now">${_t('{page} / {count} 페이지', { page: page + 1, count: layout.pageCount })}</span>` : '';
    if (pages.length <= 4) return buttons + now;
    const options = pages.map(row => row.option).join('');
    const tone = result ? 'gold' : game.settings.bagPageLabels?.[page]?.color || 'gold';
    return buttons + `<select class="equipment-page-select" data-tone="${tone}" aria-label="${_t('장비 인벤토리 페이지')}" onchange="equipmentInventoryInteraction.setPage(Number(this.value))">${options}</select>` + now;
}

function pageButton(index, active, { name, color, text }, share) {
    const fillClass = share >= 1 ? ' is-full' : share >= 0.75 ? ' is-high' : '';
    const option = `<option value="${index}" ${active ? 'selected' : ''}>${text}</option>`;
    const button = `<button type="button" class="equipment-page-button${active ? ' active' : ''}${fillClass}" data-tone="${color}" onclick="equipmentInventoryInteraction.setPage(${index})" aria-pressed="${active}" aria-label="${text}" data-tip="${text}">
        <i class="page-fill" style="height:${Math.round(share * 100)}%" aria-hidden="true"></i><span>${index + 1}</span>${name ? `<b>${name}</b>` : ''}</button>`;
    return { button, option };
}

/** The cells each page's items cover (2026-10-27 사용자: 쪽 단추가 차오르게 해 눌러 보지 않고도 얼마나 찼는지 알게). */
export function getPageCellsUsed(runtime, layout) {
    let used = Array(layout.pageCount).fill(0);
    layout.entries.forEach(entry => {
        let index = Math.floor(entry.row / layout.rowsPerPage);
        if (index < used.length) used[index] += entry.columns * entry.rows;
    });
    return used;
}

export function keepPageInView(runtime, root, page) {
    let button = root.children[page];
    if (page === runtime.state.pageInView || !button || !runtime.deps.uiDisplay.matches('(max-width: 640px)') || !root.clientWidth) return;
    runtime.state.pageInView = page;
    let box = root.getBoundingClientRect(), at = button.getBoundingClientRect();
    if (root.scrollWidth > root.clientWidth) root.scrollLeft += at.left + at.width / 2 - (box.left + box.width / 2);
}

export function renderTemporaryStorage(runtime) {
    let root = runtime.deps.document.getElementById('ui-equipment-temporary-storage');
    if (!root) return;
    let items = runtime.deps.equipmentInventoryGridRuntime.getTemporaryItems(runtime.deps.game);
    root.hidden = items.length === 0;
    if (items.length === 0) {
        (0, runtime.deps.writeHtmlIfChanged)(root, '');
        return;
    }
    let cards = items.map(item => {
        let key = runtime.deps.equipmentInventoryGridRuntime.getItemKey(item);
        let footprint = getEquipmentBagFootprint(item);
        return `<button type="button" class="equipment-temporary-item rarity-${item.rarity || 'normal'}${runtime.deps.itemInfluencesUi.influenceClasses(item)}" style="${runtime.deps.itemInfluencesUi.influenceStyle(item)}" data-temporary-key="${(0, runtime.deps.escapeHTML)(key)}" onclick="equipmentInventoryInteraction.restoreTemporaryItem(this.dataset.temporaryKey)"><img src="${(0, runtime.deps.getEquipmentGridVisualAsset)(item)}" alt="" draggable="false"><span>${(0, runtime.deps.escapeHTML)(item.name || item.baseName || '장비')}</span><small>${(0, runtime.deps._t)('{columns}×{rows}, 회수', { columns: footprint.columns, rows: footprint.rows })}</small></button>`;
    }).join('');
    (0, runtime.deps.writeHtmlIfChanged)(root, `<header><strong>${(0, runtime.deps._t)('임시 보관함')}</strong><span>${(0, runtime.deps._t)('{length}개', { length: items.length })}</span></header><p>${(0, runtime.deps._t)('이전 배치에서 복구된 장비입니다. 빈칸을 확보한 뒤 눌러서 회수하세요. 루프가 끝나면 비워집니다.')}</p><div>${cards}</div>`);
}

export function restoreTemporaryItem(runtime, itemKey) {
    cancelCarry(runtime);
    let result = runtime.deps.equipmentInventoryGridRuntime.restoreTemporaryItem(itemKey, runtime.deps.game);
    if (!result.ok) {
        notify(runtime, result.reason || '인벤토리에 회수할 공간이 없습니다.', 'warning');
        return false;
    }
    if (typeof runtime.deps.saveGame === 'function') (0, runtime.deps.saveGame)({ skipCloudSync: true });
    if (typeof runtime.deps.updateStaticUI === 'function') (0, runtime.deps.updateStaticUI)();
    notify(runtime, (0, runtime.deps._t)('{item} 인벤토리로 회수했습니다.', { item: (0, runtime.deps.withObjectParticle)((0, runtime.deps._t)(result.item.name || '장비')) }), 'success');
    return true;
}
