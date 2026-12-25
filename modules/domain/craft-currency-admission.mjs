import { offeringLockReason } from '../common/offering.mjs';
import { craftHarvestBlockReason, hasCraftHarvestCost, isCraftHarvestEquipment } from './craft-harvest.mjs';

const RELIC_ACTIONS = Object.freeze(['divine', 'tainted', 'blessing']);
function qualityReason(deps, slots, mismatch) {
    return item => {
        if (!slots.includes(String(item.slot || ''))) return mismatch();
        if (item.qualityLockedByLimitBreak) return deps._t('한계 돌파로 퀄리티가 고정되었습니다.');
        return Math.floor(item.quality || 0) >= 20 ? deps._t('퀄리티가 이미 최대치입니다.') : '';
    };
}

export function createCurrencyChecks(deps) {
    return Object.freeze({
        ...Object.fromEntries(deps.equipmentCrafting.basicActions.map(action => [action,
            item => deps.equipmentCrafting.basicReason(item, action)])),
        divine: item => item.rarity === 'normal' ? deps._t('일반 장비의 등급을 먼저 올려 주세요.') : '',
        chance: (item, owner) => {
            if (item.rarity !== 'normal') return deps._t('일반 장비에만 사용할 수 있습니다.');
            return deps.uniquePools(owner, item).normal.length ? '' : deps._t('이 베이스로 만들 수 있는 고유 장비가 없습니다.');
        },
        scour: item => ['normal','unique'].includes(item.rarity) ? deps._t('마법 또는 희귀 장비에만 사용할 수 있습니다.') : '',
        tainted: item => {
            if (!item.corrupted) return '';
            if (!deps.isKaleidoscopeShieldItem(item)) return deps._t('이미 타락한 장비입니다.');
            return deps.getItemExplicitOptionCount(item) > deps.EXPLICIT_AFFIX_LINE_CAP ? deps._t('옵션이 가득 차 있습니다.') : '';
        },
        blessing: item => Array.isArray(item.baseStats) && item.baseStats.length ? '' : deps._t('다시 굴릴 기본 옵션이 없습니다.'),
        annulment: item => deps.getAnnulmentRemovableStats(item).length ? '' : deps._t('제거할 수 있는 추가 옵션이 없습니다.'),
        abyssCatalyst: item => {
            if (!(Math.floor(item.quality || 0) > 0)) return deps._t('퀄리티가 1 이상이어야 합니다.');
            return Array.isArray(item.stats) && item.stats.length ? '' : deps._t('추가 옵션이 필요합니다.');
        },
        deepWhetstone: qualityReason(deps, ['무기'], () => deps._t('무기에만 사용할 수 있습니다.')),
        rootIron: qualityReason(deps, ['투구', '갑옷', '방패', '장갑', '신발', '허리띠'], () => deps._t('방어구와 허리띠에만 사용할 수 있습니다.')),
        jewelPolish: qualityReason(deps, ['목걸이', '반지'], () => deps._t('목걸이와 반지에만 사용할 수 있습니다.'))
    });
}

export function currencyBlockReason(env, owner, item, action) {
    if (item.offeringSealed) return offeringLockReason;
    const locked = env.deps.equipmentCrafting.buildLockReason(owner);
    if (locked) return locked;
    const waiting = env.deps.equipmentCrafting.choiceWaitReason(owner);
    if (waiting) return waiting;
    if (item.corrupted && action !== 'tainted') return '타락한 아이템에는 사용할 수 없습니다.';
    if (item.fusedRelic && !RELIC_ACTIONS.includes(action)) return '융합 유물은 황금률, 잿불가지, 축복의 꽃잎만 사용할 수 있습니다.';
    return Object.hasOwn(env.checks, action) ? env.checks[action](item, owner) : env.deps._t('지원하지 않는 재화');
}

function sporeMode(deps, owner, item, currencyKey) {
    owner.sporeCraftModes = owner.sporeCraftModes || {};
    return isCraftHarvestEquipment(deps, item) ? (owner.sporeCraftModes[currencyKey] || 'none') : 'none';
}

function sporeReason(deps, owner, item, action, { mode, guaranteedMod }) {
    const blocked = craftHarvestBlockReason(deps, owner, item, action, { mode });
    if (blocked || mode === 'none' || !deps.equipmentCrafting.basicActions.includes(action)) return blocked;
    if (!guaranteedMod) return deps.equipmentCrafting.rerollActions.includes(action)
        ? '이 장비에는 선택한 수확 계열로 출현 가능한 옵션이 없어 제작할 수 없습니다.'
        : '선택한 수확 계열에서 새로 부여할 수 있는 옵션이 없습니다. 수확 제작을 사용 안 함으로 바꾸거나 해당 계열의 기존 옵션을 제거하세요.';
    return hasCraftHarvestCost(deps, owner, mode) ? '' : '식물이 없어 제작을 시작하지 않았습니다.';
}

// Decide the harvest guarantee, root and added option before either payment is spent.
export function planCurrencyCraft(deps, owner, item, currencyKey, action) {
    const mode = sporeMode(deps, owner, item, currencyKey);
    const spore = deps.equipmentCrafting.basicActions.includes(action) ? mode : 'none';
    const sideBlock = deps.equipmentCrafting.armedSideReason(owner, item, action, spore);
    if (sideBlock) return { reason: sideBlock };
    const omen = deps.equipmentCrafting.omenFor(owner, action, item, mode);
    const guaranteedMod = spore === 'none' ? null : deps.equipmentCrafting.pickSporeMod(item, action, spore, omen);
    const reason = sporeReason(deps, owner, item, action, { mode, guaranteedMod });
    if (reason) return { reason };
    const addedMod = action === 'exalted' ? guaranteedMod || deps.equipmentCrafting.pickAddMod(item, omen) : null;
    return action === 'exalted' && !addedMod
        ? { reason: deps._t('이 장비에 추가로 부여할 수 있는 옵션이 없습니다.') }
        : { spore, guaranteedMod, omen, addedMod };
}

export function currencyAddonReason(deps, owner, item, action, mode) {
    return deps.equipmentCrafting.armedSideReason(owner, item, action, mode)
        || craftHarvestBlockReason(deps, owner, item, action,
            { mode, omen: deps.equipmentCrafting.omenFor(owner, action, item, mode) });
}
