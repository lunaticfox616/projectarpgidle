import { MOBILE_CRAFT_ORB_KEYS } from './static-ui-data.mjs';

import { honeyBlockReason } from '../domain/equipment-workshop-modifiers.mjs';

export function getCraftOrbUseState(runtime, key, item) {

    if (!item) return { enabled: false, reason: (0, runtime.deps._t)('아이템 미선택') };
    if ((runtime.deps.game.currencies[key] || 0) <= 0) return { enabled: false, reason: (0, runtime.deps._t)('재화 부족') };
    let actionKey = runtime.deps.equipmentCrafting.resolveAction(key, item.rarity);
    // 막는 까닭은 제작이 스스로 쓰는 규칙 그대로다(craftCurrencyUse.blockReason: 성화의 뿌리 선택 대기, 타락, 융합 유물, 등급과 자리).
    const block = runtime.deps.craftCurrencyUse.blockReason(item, actionKey);
    if (block) return { enabled: false, reason: block };
    let sporeMode = (0, runtime.deps.isSporeCraftEquipment)(item) ? (runtime.deps.game.sporeCraftModes[key] || 'none') : 'none';
    const sporeBlock = runtime.deps.craftCurrencyUse.addonReason(item, actionKey, sporeMode);
    if (sporeBlock) return { enabled: false, reason: sporeBlock };
    if (isCraftSporeCostMissing(runtime, key, item, sporeMode)) {
        return { enabled: false, reason: runtime.deps.craftingCatalogUi.sporeShortage(sporeMode) };
    }
    return { enabled: true, reason: (0, runtime.deps._t)('사용 가능') };

}

function isCraftSporeCostMissing(runtime, key, item, sporeMode) {
    return ['magicBud','sapBud','formlessDew'].includes(key)
        && typeof runtime.deps.isSporeCraftEquipment === 'function'
        && (0, runtime.deps.isSporeCraftEquipment)(item)
        && sporeMode !== 'none'
        && typeof runtime.deps.hasSporeCraftCost === 'function'
        && !(0, runtime.deps.hasSporeCraftCost)(sporeMode);
}

export function getMobileCraftCurrencyUseState(runtime, key, item) {

    if (!key || !runtime.deps.ORB_DB[key]) return { enabled: false, reason: (0, runtime.deps._t)('재화를 선택하세요.') };
    if ((runtime.deps.game.currencies[key] || 0) <= 0) return { enabled: false, reason: (0, runtime.deps._t)('보유량 없음') };
    if (!item) return { enabled: false, reason: (0, runtime.deps._t)('아이템을 선택하세요.') };
    if (item.fusedRelic || item.corrupted) return getCraftOrbUseState(runtime, key, item);
    return resolveMobileCraftCurrencyUseState(runtime, key, item);
}

function resolveMobileCraftCurrencyUseState(runtime, key, item) {
    if (MOBILE_CRAFT_ORB_KEYS.includes(key)) return getCraftOrbUseState(runtime, key, item);
    const { _t, equipmentSockets, getVenomStingerRefusal } = runtime.deps;
    let block = '';
    if (key === 'enchantedHoney') block = honeyBlockReason(item);
    else if (key === 'venomStinger') block = getVenomStingerRefusal(item);
    else if (key === 'voidChisel') {
        if (!equipmentSockets.isAccessory(item)) block = _t('반지, 목걸이, 허리띠에만 홈을 뚫을 수 있습니다.');
        else if (equipmentSockets.hasVoidSocket(item)) block = _t('이미 홈이 있는 장비입니다.');
    } else block = _t('지원하지 않는 재화');
    return { enabled: !block, reason: block ? _t(block) : _t('사용 가능') };
}
