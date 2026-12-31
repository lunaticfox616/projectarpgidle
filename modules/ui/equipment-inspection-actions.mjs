/** Presentation only: accepts a complete getPlayerStats snapshot or null, without recalculation. */
export function getInactiveAffixIds(runtime, stats, summonSkills = []) {
    const inactive = new Set();
    // Summons can borrow player damage sources. Keep uncertain mixed builds fully readable.
    if (!stats || summonSkills.length) return inactive;
    const { sSkill, passiveKeystoneFlags: flags } = stats;
    if (!sSkill) return inactive;
    const tags = new Set(sSkill.tags);
    if (!tags.size || tags.has('summon')) return inactive;
    const applies = {
        attackPctDmg: tags.has('attack'),
        spellPctDmg: tags.has('spell') || flags.duel,
        spellFlatDmg: tags.has('spell'),
        spellCritDmg: tags.has('spell'),
        spellLeech: tags.has('spell'),
        leech: tags.has('attack') && !tags.has('spell') && !flags.soulSanctuary
    };
    Object.entries(applies).forEach(([id, enabled]) => { if (!enabled) inactive.add(id); });
    return inactive;
}

export function tooltipBox(runtime, item, slot, equipped, compact = false) {
    const tip = runtime.deps.document.createElement('div');
    tip.className = 'equipment-inspection-tooltip';
    if (compact) tip.dataset.touchPeek = 'active';
    (0, runtime.deps.showItemTooltip)(null, slot, equipped, item, { target: tip, compact });
    return tip;
}

/** Transient reading state belongs to this selection, never to the item or save. */
export function readView(runtime, root) {
    const panes = [...root.querySelectorAll('.eqw-compare-pane')];
    return {
        expanded: !!root.querySelector('.eqw-full-items[open]'),
        pane: root.querySelector('.eqw-compare-pane.active > h5')?.textContent,
        scroll: root.scrollTop,
        bodyScroll: root.querySelector('.eqw-inspector-body')?.scrollTop || 0,
        panes: panes.map(pane => [pane.querySelector('h5').textContent, pane.lastElementChild.scrollTop]),
        deltas: [...root.querySelectorAll('.eqw-deltas[data-eqw-slot]')],
        focus: root.contains(runtime.deps.document.activeElement) ? runtime.deps.document.activeElement : null
    };
}

export function restoreView(runtime, root, view) {
    root.querySelectorAll('.eqw-compare-pane').forEach(pane => {
        const saved = view.panes.find(([label]) => label === pane.querySelector('h5').textContent);
        if (saved) pane.lastElementChild.scrollTop = saved[1];
    });
    root.scrollTop = view.scroll;
    const body = root.querySelector('.eqw-inspector-body');
    if (body) body.scrollTop = view.bodyScroll;
    // Restore a replaced control only when the update itself displaced focus.
    const action = view.focus?.getAttribute('onclick');
    if (!action || view.focus.isConnected || runtime.deps.document.activeElement !== runtime.deps.document.body) return;
    [...root.querySelectorAll('button[onclick]')].find(button => button.getAttribute('onclick') === action)?.focus({ preventScroll: true });
}

export function replaceShell(runtime, root, html, view) {
    if (root.__lastHtml === html) return;
    root.innerHTML = root.__lastHtml = html;
    // Keep expanded delta tables until their new values arrive; no placeholder height jump.
    root.querySelectorAll('.eqw-deltas[data-eqw-slot]').forEach(table => {
        const previous = view?.deltas.find(row => row.dataset.eqwSlot === table.dataset.eqwSlot);
        if (previous) table.replaceWith(previous);
    });
}

// Only the current mobile selection can be expanded. Closing the inspector replaces its details.
function inspectorMode(runtime, root, sameSelection) {
    if (runtime.deps.equipmentWindowUi.inspectorDock(root) !== 'sheet') return 'desktop';
    const comparing = sameSelection && root.querySelector('.eqw-compare-toggle[aria-expanded="true"]');
    if (comparing) return 'compare';
    if (!root.closest('#item-tab-equip') || (sameSelection && root.querySelector('.eqw-detail-toggle[aria-expanded="true"]'))) return 'single';
    return 'peek';
}

function tooltipSignature(deps, item, mode) {
    const equipment = mode === 'single' || mode === 'peek' ? null : deps.game.equipment;
    return JSON.stringify([item, equipment, deps.cachedTooltipStats], (key, value) => key === 'breakdowns' ? undefined : value);
}

export function render(runtime, root, item, equippedSlot, info) {
    const selection = `${runtime.deps.equipmentInventoryGridRuntime.getItemKey(item)}:${equippedSlot || ''}`;
    const sameSelection = selection === runtime.state.activeSelection && root.contains(runtime.state.activeDetails);
    const mode = inspectorMode(runtime, root, sameSelection);
    const html = runtime.deps.equipmentWindowUi.inspectorHtml(item, equippedSlot, info, mode);
    const signature = tooltipSignature(runtime.deps, item, mode);
    if (sameSelection && root.__lastHtml === html && signature === runtime.state.activeSignature) return;
    const view = sameSelection && root.dataset.eqwMode === mode ? readView(runtime, root) : null;
    replaceShell(runtime, root, html, view);
    root.dataset.eqwMode = mode;
    runtime.state.activeDetails = root.querySelector('.equipment-inspection-details');
    runtime.state.activeSignature = signature;
    runtime.state.activeSelection = selection;
    runtime.deps.itemTooltipComparisonScheduler.cancel();
    if (['single', 'peek'].includes(mode)) renderSingle(runtime, root, item, equippedSlot);
    else renderComparison(runtime, root, item, equippedSlot, view);
    // An empty set of tables also cancels pending calculations from the previous view.
    runtime.deps.equipmentWindowUi.fillDeltas(root, item, signature);
    if (view) restoreView(runtime, root, view);
    else root.scrollTop = root.querySelector('.eqw-inspector-body').scrollTop = 0;
}

function renderSingle(runtime, root, item, equippedSlot) {
    const compact = root.dataset.eqwMode === 'peek';
    const tip = tooltipBox(runtime, item, equippedSlot, !!equippedSlot, compact);
    const title = tip.querySelector('.tooltip-title');
    if (title) root.querySelector('.eqw-single-name').replaceChildren(title);
    if (compact && !runtime.deps.bagItems.isSpecial(item)) {
        tip.insertAdjacentHTML('afterbegin', runtime.deps.levelProgressionUi.item(item, !!equippedSlot, equippedSlot, true));
    }
    root.dataset.eqwPanes = '1';
    runtime.state.activeDetails.replaceChildren(tip);
}

function renderComparison(runtime, root, item, equippedSlot, view) {
    const worn = equippedSlot ? [] : runtime.deps.equipmentWindowUi.wornSlots(item);
    const panes = [{ tab: '선택한 장비', label: (0, runtime.deps._t)('선택한 장비'), node: tooltipBox(runtime, item, equippedSlot, !!equippedSlot) }];
    worn.forEach(slot => {
        const name = (0, runtime.deps._t)((0, runtime.deps.getDualSlotDisplayLabel)(slot));
        panes.push({ tab: worn.length > 1 ? (0, runtime.deps._t)('지금 {name}', { name }) : '지금 장착', label: (0, runtime.deps._t)('지금 장착, {name}', { name }), node: tooltipBox(runtime, runtime.deps.game.equipment[slot], slot, true) });
    });
    // 세 칸(고른 장비, 지금 낀 왼쪽과 오른쪽)도 한 줄에 놓는다(2026-11-08 사용자): 뜨는 창 폭이 칸 수를 따른다(css/equipment-window.css).
    root.dataset.eqwPanes = String(Math.min(3, panes.length));
    runtime.state.activeDetails.replaceChildren(runtime.deps.equipmentWindowUi.compareNode(panes, view?.pane, { item, worn, view }));
}

export function decorateLoadout(runtime) {
    const root = runtime.deps.document.getElementById('ui-equip-list');
    if (!root) return;
    runtime.deps.levelProgressionUi.decorateSlots(root);
    const current = Object.fromEntries(Object.entries(runtime.deps.game.equipment).map(([slot, item]) => [slot, item?.id]));
    const now = runtime.deps.Date.now();
    root.querySelectorAll('.equipment-slot').forEach(card => {
        const slot = card.dataset.slot;
        if (runtime.state.previousEquipment && current[slot] && current[slot] !== runtime.state.previousEquipment[slot]) runtime.state.changedUntil.set(slot, now + 1000);
        card.classList.toggle('equipment-just-equipped', runtime.state.changedUntil.get(slot) > now);
    });
    runtime.state.previousEquipment = current;
}
