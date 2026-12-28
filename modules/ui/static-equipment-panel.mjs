export function renderEquipmentBagPanel(runtime, isItemRarityVisible, renderRarityFilterChips, bagInCraftPicker) {

    (0, runtime.deps.syncSalvageControlsFromSettings)();
    if (typeof runtime.deps.salvageRecoveryUi !== 'undefined') runtime.deps.salvageRecoveryUi.refreshShortcut();
    let invRarityFilterHost = runtime.deps.document.getElementById('ui-inventory-rarity-filter');
    if (invRarityFilterHost) (0, runtime.deps.writeHtmlIfChanged)(invRarityFilterHost, renderRarityFilterChips('inventory'));
    if (runtime.deps.equipmentTriage) {
        runtime.deps.equipmentTriage.autoStart();
        runtime.deps.equipmentTriage.render();
    }
    // The crafting picker borrows this bag but hides the controls for item tags.
    const { rows, filterKey } = runtime.deps.getEquipmentInventoryBagView(isItemRarityVisible, !bagInCraftPicker);
    runtime.deps.equipmentWindowUi.renderBag();
    const equipmentGridLayout = runtime.deps.equipmentInventoryGridRuntime.ensureState(runtime.deps.game);
    const equipmentPageLayout = runtime.deps.equipmentInventoryInteraction.renderPageControls(equipmentGridLayout, rows, filterKey);
    const equipmentPageKeys = new Set(equipmentPageLayout.entries.map(entry => entry.key));
    const revealed = runtime.deps.equipmentInventoryInteraction.getRevealedKey();
    const equipmentPageRows = rows.filter(row => {
        const key = runtime.deps.equipmentInventoryGridRuntime.getItemKey(row.item);
        return equipmentPageKeys.has(key) && (row.tagMatched || key === revealed);
    });
    // 드래그 중에는 포인터 캡처 중인 DOM을 유지하고, 놓을 때 배치를 갱신한다.
    if (!runtime.deps.equipmentInventoryInteraction.isCarrying()) {
        const grid = runtime.deps.document.querySelector('#ui-inventory-list > .search-result-list');
        if (!grid) return;
        const html = runtime.deps.renderEquipmentInventoryGrid(equipmentPageLayout, equipmentPageRows);
        runtime.deps.writeHtmlIfChanged(grid, html);
        grid.classList.toggle('is-compact-results', equipmentPageLayout.matches !== undefined);
        grid.dataset.equipmentGridRows = String(equipmentPageLayout.rows);
    }
    // The inspector needs its anchor on the newly displayed page.
    (0, runtime.deps.renderEquipmentInventoryInspector)(equipmentPageRows);
}

/** A bag filter changes no build or world state. Keep a real crafting picker on its full refresh path. */
export function refreshEquipmentBag(runtime) {
    const deps = runtime.deps;
    if (deps.craftPickerHostUi.shows('inventory')) return deps.updateStaticUI();
    deps.combatEquipmentStats.withinTick(() => {
        renderEquipmentBagPanel(runtime, runtime.handlers.isItemRarityVisible, runtime.handlers.renderRarityFilterChips, false);
    });
}

export function renderStaticEquipment(runtime, context) {
    const { itemsTabActive, pStats } = context;
    if (itemsTabActive) {
        (0, runtime.deps.renderEquipmentLoadoutSummary)(pStats);
        if (runtime.deps.equipmentLoadoutUi) runtime.deps.equipmentLoadoutUi.render();
        (0, runtime.deps.renderPaperdoll)('ui-equip-list', false);
    } else if (runtime.deps.craftPickerHostUi.shows('equip')) (0, runtime.deps.renderPaperdoll)('ui-equip-list', false);
    // 가방은 장비 창, 그루터기 함 탭의 왼쪽 보석이 띄운 자리(그 자리로 옮기는 것은 syncEquipmentBag), 또는 제작실의 인벤토리 고르기 창에 그린다.
    const bagInCraftPicker = runtime.deps.craftPickerHostUi.shows('inventory');
    if (runtime.deps.stumpBoxUi.syncEquipmentBag(itemsTabActive) || itemsTabActive || bagInCraftPicker) {
        renderEquipmentBagPanel(runtime, runtime.handlers.isItemRarityVisible, runtime.handlers.renderRarityFilterChips, bagInCraftPicker);
    }
}
