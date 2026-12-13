import { uniqueFrame } from '../common/region-work.mjs';
import { seasonUpgrade, upgradeWithSeason } from './season-upgrade.mjs';
import { itemFlowGetSelectedCraftItem } from './item-craft-selection.mjs';
import { itemFlowGetBaseUpgradeCandidates } from './item-base-candidates.mjs';
import { itemFlowGetBaseUpgradeCost } from './item-base-chain.mjs';
import { itemFlowRollUpgradedBaseStats } from './item-base-rolls.mjs';

export function itemFlowBuildGoldenRuleSpendPrompt(owner, message) {
    let owned = Math.max(0, Math.floor((owner.currencies && owner.currencies.goldenRule) || 0));
    return `${message}\n\n현재 보유: 황금률 ${owned}개`;
}

function currentItemBase(env,item) {
    return env.deps.BASE_ITEM_DB.find(base => base && base.id === item.baseId)
        || env.deps.BASE_ITEM_DB.find(base => base && base.name === item.baseName && base.slot === item.slot);
}

export function* itemFlowUpgradeSelectedItemBase(env, owner) {
    let item = itemFlowGetSelectedCraftItem(env, owner);
    if (!item) return (yield { kind: 'itemLog', args: [env.deps._t('먼저 제작 대상 장비를 선택하세요.'), 'attack-monster'] });
    const currentBase = currentItemBase(env,item);
    if (!currentBase) return (yield { kind: 'itemLog', args: [env.deps._t('현재 베이스 정보를 찾을 수 없습니다.'), 'attack-monster'] });
    const refusal = itemFlowGetBaseUpgradeRefusal(item, currentBase);
    if (refusal) return (yield { kind: 'itemLog', args: [env.deps._t(refusal), 'attack-monster'] });
    let candidates = itemFlowGetBaseUpgradeCandidates(env, currentBase);
    let nextBase = candidates[0];
    if (!nextBase) return (yield { kind: 'itemLog', args: [env.deps._t('해당 계열의 다음 베이스가 없습니다.'), 'attack-monster'] });
    const cost = seasonUpgrade(owner,item,nextBase,itemFlowGetBaseUpgradeCost(env,nextBase));
    owner.pendingBaseUpgrade = { itemId:item.id, from:currentBase.id, nextBaseId:nextBase.id, offer:cost.season||null };
    yield { kind: 'itemShowBaseUpgrade', args: [currentBase, nextBase, cost] };
}

export function* itemFlowCloseBaseUpgradeOverlay(owner) {
    owner.pendingBaseUpgrade = null;
    yield { kind: 'itemCloseBaseUpgrade', args: [] };
}

export function itemFlowGetBaseUpgradeRefusal(item, currentBase = null) {
    if (uniqueFrame(item)) return '고유한 기본 옵션과 양면 장비는 베이스를 바꿀 수 없습니다.';
    if (item.locked) return '장비 잠금을 먼저 해제하세요.';
    if (currentBase && currentBase.realmBase) return '계 전용 베이스 장비는 베이스 업그레이드로 변경할 수 없습니다.';
    if (item.hallReplica) return '전당 소장품은 원본 상태를 보존하므로 제작할 수 없습니다.';
    return item.corrupted ? '타락한 아이템은 더 이상 제작할 수 없습니다.' : '';
}

export function itemFlowGetBaseUpgradeShortfall(env, owner, cost) {
    if (cost.season) {
        const {keys,held,amount}=cost.season;
        const name=keys.length>1?env.deps._t('손금'):env.deps._t(env.deps.ORB_DB[keys[0]].name);
        return held<amount ? env.deps._t('{name} 부족 ({held}/{amount})',{name,held,amount}):'';
    }
    if ((owner.currencies.formlessDew || 0) < cost.formlessDew) return env.deps._t('형체 없는 이슬이 부족합니다. (필요: {formlessDew})', { formlessDew: cost.formlessDew });
    return (owner.currencies.goldenRule || 0) < cost.goldenRule ? env.deps._t('황금률이 부족합니다. (필요: {goldenRule})', { goldenRule: cost.goldenRule }) : '';
}

export function* itemFlowConfirmSelectedItemBaseUpgrade(env, owner, index=0) {
    let pending = owner.pendingBaseUpgrade;
    if (!pending) return;
    if (owner.woodsmanBuildLock) return (yield { kind: 'itemLog', args: [env.deps._t('☠️ 나무꾼 전투 중에는 장비 옵션을 변경할 수 없습니다.'), 'attack-monster'] });
    const item = findPendingUpgradeItem(owner, pending.itemId);
    if (!item) { (yield* itemFlowCloseBaseUpgradeOverlay(owner)); return (yield { kind: 'itemLog', args: [env.deps._t('대상 장비를 찾을 수 없습니다.'), 'attack-monster'] }); }
    const refusal = itemFlowGetBaseUpgradeRefusal(item);
    if (refusal) { (yield* itemFlowCloseBaseUpgradeOverlay(owner)); return (yield { kind: 'itemLog', args: [env.deps._t(refusal), 'attack-monster'] }); }
    const currentBase = currentItemBase(env,item);
    let nextBase = env.deps.BASE_ITEM_DB.find(base => base && base.id === pending.nextBaseId);
    if (!validTarget(env,currentBase,pending,nextBase)) return yield* itemFlowCloseBaseUpgradeOverlay(owner);
    const cost = seasonUpgrade(owner,item,nextBase,itemFlowGetBaseUpgradeCost(env,nextBase));
    if (!confirmOffer(cost,pending,index)) {
        yield* itemFlowCloseBaseUpgradeOverlay(owner);
        return yield {kind:'itemLog',args:[env.deps._t('재료 또는 장비가 바뀌었습니다. 승급 비용을 다시 확인하세요.'),'attack-monster']};
    }
    const shortfall = itemFlowGetBaseUpgradeShortfall(env, owner, cost);
    if (shortfall) return (yield { kind: 'itemLog', args: [shortfall, 'attack-monster'] });
    applyBaseUpgrade(env, owner, item, nextBase, cost);
    (yield { kind: 'itemLog', args: [baseUpgradeLog(env, currentBase, nextBase, cost), 'loot-magic'] });
    (yield* itemFlowCloseBaseUpgradeOverlay(owner));
    (yield { kind: 'itemRefresh', args: [] });
}

function validTarget(env,base,pending,next) {
    return next && base && !base.realmBase && pending.from===base.id
        && itemFlowGetBaseUpgradeCandidates(env,base)[0]?.id===next.id;
}

function confirmOffer(cost,pending,index) {
    if (!cost.season) return pending.offer===null;
    if (!Number.isInteger(index) || !cost.season.options[index]) return false;
    const original=pending.offer;
    cost.index=index;
    return original?.amount===cost.season.amount && JSON.stringify(original.options?.[index])===JSON.stringify(cost.season.options[index]);
}

function applyBaseUpgrade(env, owner, item, nextBase, cost) {

    item.baseId = nextBase.id;
    item.baseName = nextBase.name;
    env.deps.updateItemName(item); // 마법의, 희귀한은 그대로 두고 베이스 이름만 바뀐다(고유는 제 이름).
    item.itemTier = Math.max(item.itemTier || 1, nextBase.reqTier || 1);
    itemFlowRollUpgradedBaseStats(env, item, nextBase);
    if (cost.season) return upgradeWithSeason(env,owner,item,cost);
    owner.currencies.formlessDew -= cost.formlessDew;
    owner.currencies.goldenRule = Math.max(0, (owner.currencies.goldenRule || 0) - cost.goldenRule);
}

function findPendingUpgradeItem(owner, itemId) {
    const item = (owner.inventory || []).find(v => v && v.id === itemId);
    if (item) return item;
    const equipped = Object.entries(owner.equipment || {}).find(([, value]) => value && value.id === itemId);
    return equipped ? equipped[1] : undefined;
}

function baseUpgradeLog(env, currentBase, nextBase, cost) {
    if (cost.season) {
        const t=env.deps._t;
        const paid=Object.entries(cost.season.options[cost.index].spend).map(([k,n])=>t(env.deps.ORB_DB[k].name)+' '+n);
        return t(currentBase.name)+' → '+t(nextBase.name)+'  ('+paid.join(', ')+')';
    }
    return env.deps._t('🛠️ 베이스 업그레이드: {from} → {to} (형체 없는 이슬 {dew}{rule})', {
        from: env.deps._t((currentBase && currentBase.name) || '기존'), to: env.deps._t(nextBase.name),
        dew: cost.formlessDew, rule: cost.goldenRule ? ` + ${env.deps._t('황금률')} ${cost.goldenRule}` : ''
    });
}
