import { getCraftPickerBodyHtml } from './static-picker-cards.mjs';

export function getCraftEmptyStateHtml(runtime) {

    return `<div class="cl-empty-head"><strong>${(0, runtime.deps._t)('제작할 장비나 주얼을 고르세요')}</strong><button type="button" id="craft-target-inventory-open" onclick="openCraftItemPickerOverlay('inventory')">${(0, runtime.deps._t)('인벤토리에서 고르기')}</button></div>${getCraftPickerBodyHtml(runtime, 'equip')}`;

}

export function getCraftTargetControlsHtml(runtime) {

    return `<div class="craft-target-actions"><button type="button" id="craft-target-equip-open" onclick="event.stopPropagation(); openCraftItemPickerOverlay('equip')">${(0, runtime.deps._t)('장착 장비')}</button><button type="button" id="craft-target-inventory-open" onclick="event.stopPropagation(); openCraftItemPickerOverlay('inventory')">${(0, runtime.deps._t)('가방')}</button></div>`;

}

export function buildCraftActionButtons(runtime, item) {

    const block = runtime.deps.getBaseUpgradeRefusal(item);
    return `<button onclick="upgradeSelectedItemBase()" ${block ? 'disabled' : ''}>${runtime.deps._t('베이스 업그레이드')}</button>${block ? `<small class="cl-block cl-error">${runtime.deps.escapeHTML(runtime.deps._t(block))}</small>` : ''}`;

}

export function renderStaticCrafting(runtime, itemsTabActive) {
    if (itemsTabActive) {
        let selectedItem=(0, runtime.deps.getSelectedCraftItem)(), details='';
        if(selectedItem){
            let equipSelectedButtonHtml = (0, runtime.deps.isCraftSelectionEquip)() ? '' : `<button onclick="equipSelectedCraftInventoryItem()">${(0, runtime.deps._t)('착용')}</button>`;
            let selectedUniqueEffectHtml = getSelectedUniqueEffectHtml(runtime, selectedItem);
            details=selectedUniqueEffectHtml+'<div class="craft-actions">'+equipSelectedButtonHtml+buildCraftActionButtons(runtime, selectedItem)+'</div>';
        }
        runtime.deps.craftingWorkspaceUi.render(false,{details,useState:runtime.handlers.getMobileCraftCurrencyUseState,targetControls:runtime.handlers.getCraftTargetControlsHtml,emptyState:runtime.handlers.getCraftEmptyStateHtml});
    }
}

function getSelectedUniqueEffectHtml(runtime, selectedItem) {
    let selectedUniqueEffectHint = selectedItem.rarity === 'unique' && selectedItem.uniqueEffect
        ? (0, runtime.deps.getUniqueEffectApplicationHint)(selectedItem, typeof runtime.deps.isCraftSelectionEquip === 'function' && (0, runtime.deps.isCraftSelectionEquip)(), typeof runtime.deps.getCraftSelectionRef === 'function' ? (0, runtime.deps.getCraftSelectionRef)() : null)
        : '';
    let selectedUniqueEffectHtml = selectedItem.rarity === 'unique' && selectedItem.uniqueEffect
        ? `<div class="craft-unique-effect"><strong>${(0, runtime.deps._t)('고유 효과')}</strong><span>${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(selectedItem.uniqueEffect))}</span>${selectedUniqueEffectHint ? `<small>${(0, runtime.deps.escapeHTML)(selectedUniqueEffectHint)}</small>` : ''}</div>`
        : '';
    return selectedUniqueEffectHtml;
}
