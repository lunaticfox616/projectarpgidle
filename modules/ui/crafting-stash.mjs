import { palmKeys } from '../data/story-materials.mjs';
import { finishKeys } from '../data/equipment-finishes.mjs';
import { stashHtml, stashShowTab, stashTip, stashCard } from './crafting-stash-view.mjs';

/** Owns the visible currency tab only. Balances and discovered slots are read on each render. */
export function createCraftingStash(deps) {
    const ctx = { deps, state: {}, handlers: {}, api: null };
    const handlers = { stashHtml, stashShowTab, stashTip, stashCard };
    for (const [name, handler] of Object.entries(handlers)) ctx.handlers[name] = handler.bind(undefined, ctx);
    initialize(ctx);
    ctx.api = Object.freeze({ html: ctx.handlers.stashHtml, showTab: ctx.handlers.stashShowTab, tip: ctx.handlers.stashTip, card: ctx.handlers.stashCard });
    return ctx.api;
}

function initialize(ctx) {
    ctx.state.TABS = Object.freeze([
        { id: 'basic', label: '기본', icon: 'formlessDew', groups: [
            { label: '등급', cols: 3, keys: ['magicBud', 'sapBud', 'formlessDew'] },
            { label: '수치', cols: 3, keys: ['goldenRule', 'blessing','reversedRing'] },
            { label: '제거', cols: 2, keys: ['blightSpore', 'pruningShears'] },
            { label: '진화', cols: 1, keys: ['fairyRing'] },
            { label: '재련', cols: 2, keys: ['unfinishedCocoon','interlockedRings'] }] },
        { id: 'special', label: '특수', icon: 'emberBranch', groups: [
            { label:'장비 세공', cols:4, keys:finishKeys },
            { label: '타락', cols: 3, keys: ['emberBranch', 'burningEmberBranch','twistedEmber'] },
            { label: '옵션 칸', cols: 2, keys:['secondBark','emptyGrace'] },
            { label: '분할', cols: 1, keys:['twinSeed'] },
            { label: '고정', cols: 1, keys: ['ouroboros', 'enchantedHoney'] },
            { label: '부여', cols: 2, keys: ['venomStinger', 'voidChisel', 'oceanRerollShard','rootInvasion'] },
            { label: '제단', cols: 2, keys: ['altarEmber', 'altarIchor','myrrh'] }] },
        { id: 'quality', label: '강화', icon: 'catalystFire', groups: [
            { label: '퀄리티', cols: 3, keys: ['deepWhetstone', 'rootIron', 'jewelPolish'] },
            { label:'무기 손금', cols:3, keys:[...palmKeys,'firstPalm'] },
            { label:'수로', cols:2, keys:['sapElbow','sapHeart'] },
            { label:'주얼과 홈', cols:2, keys:['skyDew','skySeed'] },
            { label: '속성', cols: 4, keys: ['abyssCatalyst', 'catalystPhys', 'catalystFire', 'catalystCold', 'catalystLight', 'catalystChaos', 'catalystCrit', 'catalystSummon'] }] },
        { id: 'harvest', label: '수확', groups: [] },
        { id: 'fossil', label: '화석', icon: 'fossilJagged', groups: [
            { label: '정제', cols: 1, keys: ['fossil', 'fossilPrimal', 'fossilAncientPrimal'] },
            { label: '화석', cols: 5, keys: ['fossilJagged', 'fossilBound', 'fossilGale', 'fossilPrismatic', 'fossilAbyssal', 'fossilPrimordial', 'fossilBulwark', 'fossilWedge', 'fossilOld', 'fossilRift'] }] },
        { id: 'omen', label: '뿌리', icon: 'omenWeave', groups: [
            { label: '제작 뿌리', cols: 5, keys: ['omenPruning', 'omenCompost', 'omenWeave', 'omenPyre', 'omenHunger'] }] }
    ]);
    ctx.state.shownTab = '';
}
