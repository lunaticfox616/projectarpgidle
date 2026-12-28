import { memoryDrop } from './ritual-bases.mjs';
import { atlasSessionNotify } from './atlas-run-events.mjs';
import { ringBaseIndex, uniqueFrame, ordinaryPick } from '../common/region-work.mjs';
import { ordinaryNumber } from '../common/season-gear.mjs';
import { canOffer, divineLine, tributeBase } from '../common/offering.mjs';

/** 수호자의 뿌리 입장권, 정점의 보상은 지도가 끝난 뒤라 바로 지갑으로 간다. 일반 지도의 장비 상자는 그 자리에서 연다. */
export function* atlasSessionGrantSpoils(env, owner, result, zone) {
    if (result.board) (yield* atlasSessionGrantBoardSpoils(env, owner, result.board, zone));
    (yield* atlasSessionGrantChartSpoils(env, owner, result, zone));
    if (result.ticket) (yield { kind: 'atlasSessionEffectAwardCurrency', args: [result.ticket, 1] });
    for (const [key, amount] of result.rewards || []) (yield { kind: 'atlasSessionEffectAwardCurrency', args: [key, amount] });
    if (result.endgame) (yield* atlasSessionGrantEndgameSpoils(env, result.endgame, result.tier, result.nodeId));
    if (result.memory && result.memory.spoils) (yield* atlasSessionGrantMemorySpoils(env, result.memory.spoils, result.tier, zone, owner));
}

/** 천문도 일반 지도의 몫: 장비 상자와 달의 별(dewChance)이 찾은 형체 없는 이슬(별이 준 지침은 완료가 이미 보관함에 넣었다). */
export function* atlasSessionGrantChartSpoils(env, owner, result, zone) {
    if (result.gearBoxes) (yield* atlasSessionOpenGearBoxes(env, owner, result, zone));
    const dew = result.stars ? result.stars.dew : 0;
    if (dew) (yield { kind: 'atlasSessionEffectAwardCurrency', args: ['formlessDew', dew] });
}

/** 장비 상자(개편 A2, B): 지도 보스 보상을 상자 수만큼 굴리고(첫 상자가 그 지도 보스의 보상이다, js/atlas-finds.js openGearBoxes, 런의
 * 지도석 uid로 정한 굴림, 상급 상자는 희귀도 바닥 한 단계 위), 그 상자들만의 영수증(combatLootReceipts.captureApart, 지도 영수증 밖이면
 * null)을 결과 카드에 남긴다. */
export function* atlasSessionOpenGearBoxes(env, owner, result, zone) {
    const opened = (yield { kind: 'atlasSessionEffectOpenGearBoxes', args: [owner, zone, { count: result.gearBoxes, fine: result.gearFine || 0, seed: result.boxSeed }] });
    env.deps.atlas.keepBoxes(owner, opened);
}

function crossGrainDrop(item) {
    if(item?.rarity!=='rare' || item.slot==='허리띠' || uniqueFrame(item))return false;
    if(['regionFind','corrupted','fusedRelic','uniqueId','hallReplica','hiveFixed'].some(k=>item[k]))return false;
    const base=ringBaseIndex(item);
    if(base<0 || item.stats.length<4 || item.stats.some(s=>s.lockedByHoney))return false;
    const candidates=item.stats.filter(s=>ordinaryPick(s) && ordinaryNumber(s) && !s.isMasterwork &&
        !s.isStarlit && Number.isFinite(s.valMax) && s.val<s.valMax);
    if(!candidates.length)return false;
    const line=candidates[Math.floor(Math.random()*candidates.length)];
    item.baseStats.splice(base,1);
    line.val=line.valMax;
    line.lockedByHoney=true;
    item.regionFind='crossGrain';
    return true;
}

export function* atlasSessionGrantBoardSpoils(env, owner, spoils, zone) {
    for (const [key, amount] of spoils.rewards) (yield { kind: 'atlasSessionEffectAwardCurrency', args: [key, amount] });
    // The base variant rolls once per clear, independently of the three-grain currency payout.
    let pending = spoils.boss && Math.random()<.15;
    for (let i = 0; i < spoils.gear; i++) {
        const item = (yield { kind: 'atlasSessionEffectGenerateEquipmentDrop', args: [{ isBoss: true }, { zone, minimumRarity: 'rare' }] });
        if (pending && crossGrainDrop(item))pending=false;
        if (item) (yield { kind: 'atlasSessionEffectAddItemToInventory', args: [item, { guaranteedKeep: true }] });
    }
    (yield* atlasSessionNotify(env, { kind: 'board', message: owner.atlas.board.message }));
}

/** 기억 싸움의 보상: 재화는 지갑으로, 고유와 희귀 장비 하나는 가방으로(가득 차도 남긴다). 장비는 그 투기장의 지역을 기억한다
 * (루프 27부터 세계수 기운). 받은 장비는 기록이 이름을 쓰도록 spoils.items에 남긴다. */
export function* atlasSessionGrantMemorySpoils(env, spoils, tier, zone, owner) {
    for (const [key, amount] of spoils.rewards) (yield { kind: 'atlasSessionEffectAwardCurrency', args: [key, amount] });
    const items = [];
    // 뒤바뀐 고유: 기억의 단계만큼 줄 하나가 바뀐 채로 나온다(js/item-influences.js swapUnique).
    if (spoils.unique) items.push(env.deps.itemInfluences.swapUnique((yield { kind: 'atlasSessionEffectGenerateUniqueItem', args: [tier, null, spoils.unique === 'any' ? null : spoils.unique, zone || undefined] }), spoils.tier));
    if (spoils.gear) {
        const gear=yield { kind:'atlasSessionEffectGenerateEquipmentDrop', args:[{isBoss:true},{zone,minimumRarity:'rare'}] };
        memoryDrop(owner,gear,Math.random);
        items.push(gear);
    }
    spoils.items = items.filter(Boolean);
    for (const item of spoils.items) (yield { kind: 'atlasSessionEffectAddItemToInventory', args: [item, { guaranteedKeep: true }] });
}

function* grantTribute(env, nodeId, giftId, tier) {
    const baseId = tributeBase(nodeId, giftId);
    const base = env.deps.BASE_ITEM_DB.find(row => row.id === baseId);
    if (!base) throw new Error('Unknown atlas tribute for ' + nodeId);
    const item = env.deps.createItemFromBase(base, 'rare', tier, { dropRealm: 'atlasMap' });
    const index = item.baseStats.findLastIndex(canOffer);
    if (index < 0) throw new Error('No eligible offering line on ' + baseId);
    item.baseStats[index] = divineLine(giftId);
    item.corrupted = true;
    item.offeringSealed = true;
    yield { kind: 'atlasSessionEffectAddItemToInventory', args: [item, { guaranteedKeep: true, skipAutoEquip: true }] };
}

/** 후반부 보상은 가방이 가득 차도 남긴다. */
export function* atlasSessionGrantEndgameSpoils(env, spoils, tier, nodeId) {
    if (spoils.giftId) yield* grantTribute(env, nodeId, spoils.giftId, tier);
    for (const [key, amount] of spoils.rewards) (yield { kind: 'atlasSessionEffectAwardCurrency', args: [key, amount] });
    for (const name of [spoils.unique, spoils.sacred].filter(Boolean)) {
        const item = (yield { kind: 'atlasSessionEffectGenerateUniqueItem', args: [tier, null, name] });
        if (item) (yield { kind: 'atlasSessionEffectAddItemToInventory', args: [item, { guaranteedKeep: true }] });
    }
}
