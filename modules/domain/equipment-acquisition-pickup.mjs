import { acquireSalvageItemObject, acquireSalvageJewelObject } from './equipment-salvage-execution.mjs';
import { pickupAdmission, acquirePassesItemPickupFilter, acquireGetAcquiredItemAutoEquipSlot } from './equipment-acquisition-filters.mjs';
import { acquireRecordEquipmentAcquisition } from './equipment-acquisition-codex.mjs';

/** A bought item into the bag (the NPC shops js/npc-shop.js, the black market js/black-market.js): kept whatever the pickup filter
 * and auto-salvage say, never worn on its own, then moved to place (a bag cell { column, row }, row over all pages) when given.
 * The shop checked the room first: a full bag would salvage it. */
export function* acquireStowBoughtItem(env, owner, item, place = null) {
    if (!(yield* acquireAddItemToInventory(env, owner, item, { ignoreFilter: true, ignoreAutoSalvage: true, skipAutoEquip: true }))) return false;
    env.deps.equipmentInventoryGridRuntime.ensureState(owner);
    if (place) env.deps.equipmentInventoryGridRuntime.placeInventoryItem(env.deps.equipmentInventoryGridRuntime.getItemKey(item), place.column, place.row, owner);
    return true;
}

/** Resolve auto-salvage, then capacity, at pickup time. Gear that would stay but finds the bag full is lost, not salvaged,
 * and nothing shows it (2026-11-25 사용자: 가득 차서 못 얻은 장비로 재화를 얻지 않게, 없는 아이템이라 보여 주지 않는다). Guaranteed gear goes over the limit instead. */
export function* acquireStoreEquipmentPickup(env, owner, item, { guaranteedKeep, ignoreAutoSalvage }) {
    if (!ignoreAutoSalvage && owner.settings.autoSalvageEnabled && owner.settings.autoSalvageRarities?.[item.rarity])
        return (yield* acquireSalvageEquipmentPickup(env, owner, item));
    const fits = env.deps.canStoreEquipmentItems([item], owner);
    if (!fits && !guaranteedKeep) return { accepted: false, kind: 'overflow' };
    owner.inventory.push(item);
    return { accepted: true, kind: fits ? 'stored' : 'protected' };
}

export function* acquireSalvageEquipmentPickup(env, owner, item) {
    const rewards = (yield* acquireSalvageItemObject(env, owner, item, true, {}));
    return { accepted: false, kind: 'salvaged', rewards, log: true };
}

export function* acquireAddItemToInventory(env, owner, item, options, outcome = null) {
    env.deps.normalizeItem(item);
    const logLoot = owner.settings.showLootLog;
    const { guaranteedKeep, ignoreFilter, ignoreAutoSalvage } = pickupAdmission(env, owner, item, options);
    if (!ignoreFilter && !acquirePassesItemPickupFilter(env, owner, item)) return false;
    const autoEquipSlot = acquireGetAcquiredItemAutoEquipSlot(env, owner, item, options);
    if (autoEquipSlot) {
        (yield* acquireRecordEquipmentAcquisition(env, owner, item));
        if (logLoot) (yield { kind: 'acquisitionLog', args: [env.deps._t("🛡️ 빈 {autoEquipSlot} 슬롯에 자동 장착: <span class='loot-{rarity}'>[{name}]</span>", { autoEquipSlot, rarity: item.rarity, name: env.deps._t(item.name) }), 'loot-rare', { item }] });
        (yield { kind: 'acquisitionUnlocks', args: [] });
        return true;
    }
    const result = (yield* acquireStoreEquipmentPickup(env, owner, item, { guaranteedKeep, ignoreAutoSalvage }));
    if (outcome) outcome.salvaged = result.kind === 'salvaged';
    if (result.accepted) { (yield* acquireRecordEquipmentAcquisition(env, owner, item)); (yield { kind: 'acquisitionUnlocks', args: [] }); }
    yield* publishPickupResult(env, item, result, logLoot);
    return result.accepted;
}

function* publishPickupResult(env, item, result, logLoot) {
    if (result.kind === 'protected') (yield { kind: 'acquisitionLog', args: [env.deps._t('🎒 인벤토리가 가득 찼지만 [{name}]{particle} 유실 방지를 위해 초과 보관됩니다.', { name: env.deps.getItemDisplayName(item), particle: env.deps.pickParticle(item.name, '은', '는') }), 'attack-monster'] });
    else if (logLoot && result.rewards && result.log)
        (yield { kind: 'acquisitionLog', args: [`자동해체: <span class='loot-${item.rarity}'>[${env.deps._t(item.name)}]</span>, ${(yield { kind: 'acquisitionSalvageText', args: [result.rewards] })}`, 'loot-normal'] });
}

/** A prepaid natural ring is protected once, including when an offline or restored floor settles.
 * Ordinary jewels go straight into the bag. With the bag full one is lost at any rarity (no temporary
 * storage). One whose rarity the auto-salvage takes is salvaged instead of kept
 * (bagItems.salvagedOnDrop); the receipt then reads stored: false with the bag not full. */
export function* acquireReceiveJewelDrop(env, owner, jewel) {
    if(jewel.reservedRing!==true && env.deps.bagItems.salvagedOnDrop(jewel, owner))return {jewel,inventoryFull:false,stored:false,protectOverflow:false,shardGain:(yield* acquireSalvageJewelObject(env, owner, jewel,true))};
    const added=env.deps.bagItems.addJewel(jewel, owner);
    if(added.stored)env.deps.combatLootReceipts.item(owner,jewel,'jewel'); // 가방에 들어온 주얼만 지도 결과에 적는다(장비와 같다)
    return {jewel,inventoryFull:added.protectOverflow||!added.stored,...added};
}
