import { createInventorySearchView } from './ui/inventory-search-view.mjs';
import { getSearchTokens, matchSearchQuery } from './common/text.mjs';
const inventorySearchView = createInventorySearchView({
    get document() { return document; },
    get escapeHTML() { return escapeHTML; },
    get _t() { return _t; },
    get i18n() { return i18n; },
    get getStatName() { return getStatName; },
    get getItemSlotDisplayLabel() { return getItemSlotDisplayLabel; },
    get getWeaponCategoryName() { return getWeaponCategoryName; },
    get ITEM_RARITY_LABELS() { return ITEM_RARITY_LABELS; },
    get getItemBaseChainInfo() { return getItemBaseChainInfo; },
    get bagItems() { return bagItems; },
    get equipmentTriage() { return window.equipmentTriage; },
    get game() { return window.GameModules.state.game; }
});
safeExposeGlobals({
    getSearchTokens, matchSearchQuery,
    getEquipmentSearchText: inventorySearchView.getEquipmentSearchText,
    getEquipmentInventoryBagView: inventorySearchView.getEquipmentInventoryBagView,
    hasEquipmentInventoryItemTags: inventorySearchView.hasEquipmentInventoryItemTags,
    setEquipmentInventoryView: (key, value) => {
        inventorySearchView.setEquipmentInventoryView(key, value);
        window.GameModules.staticUiView.refreshEquipmentBag();
    },
    getSearchFilterState: inventorySearchView.getSearchFilterState,
    renderSearchSection: (...args) => inventorySearchView.renderSearchSection({
        containerId: args[0], key: args[1], placeholder: args[2],
        rowsHtml: args[3], emptyHtml: args[4], actionButtonsHtml: args[5]
    })
});
