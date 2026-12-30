import { craftFindCraftItem } from './equipment-craft-results.mjs';
import { isJewel } from '../common/bag-item-shape.mjs';
import { offeringLockReason } from '../common/offering.mjs';
import { sapBound } from '../common/season-gear.mjs';
import { forks, rollFork, learnedPalm, weaveLevel } from './story-growth.mjs';
import { mayWeave, skyImprint } from './story-hunt-plan.mjs';
import { palmKeys, palmLessons } from '../data/story-materials.mjs';
import { palmOptions, palmAction, nativePalm } from './story-gear.mjs';
import { channelRank, isArmor, ringRank, ringLimit, relationKeys, sapBases, socketLink, flowKeys, activeFlow } from './story-channels.mjs';

const recipe=(key,cost,changes)=>({key,cost,changes});

function flowRecipes(item,rows) {
    const current=forks(item);
    if (current.length<2) rows.push(recipe('sapElbow',current.length?5:3,{forkIndex:current.length}));
    current.forEach((_,forkIndex)=>rows.push(recipe('sapElbow',3,{forkIndex})));
    for (const sapFlow of flowKeys) {
        if (sapFlow!==activeFlow(item)) rows.push(recipe('sapElbow',4,{sapFlow}));
    }
}

function sapRecipes(item,rows) {
    if (sapBases.includes(item.baseId)) rows.push(recipe('sapElbow',1,{sapShield:!item.sapShield}));
    const rank=channelRank(item);
    if (rank===3) {
        flowRecipes(item,rows);
        if (item.sapHeart===true) return;
    }
    if(rank && !sapBound(item))legacyRoutes(item,rows,rank);
    if (rank===3) rows.push(recipe('sapHeart',1,{sapHeart:true}));
}

// Existing unbound saves keep their old upgrade path. New channels require a prefix.
function legacyRoutes(item,rows,rank) {
    for (const sapRoute of ['store','return']) {
        const same=item.sapRoute===sapRoute;
        if (same && rank===3) continue;
        const sapRank=same ? rank+1 : Math.max(1,rank);
        rows.push(recipe('sapElbow',same?sapRank:1,{sapRoute,sapRank}));
    }
}

function weaponRecipes(item,rows) {
    const current=palmAction(item);
    if(nativePalm(item))for (const action of palmOptions(item)) {
        if (current===action) continue;
        rows.push(recipe('palmTrace'+action,1,{palmAction:action}));
    }
    if (current && !item.firstPalm) rows.push(recipe('firstPalm',1,{firstPalm:true}));
}

function jewelRecipes(item,rows) {
    const rank=ringRank(item);
    if(!rank){
        rows.push(recipe('skyDew',3,{randomRing:true}));
        return;
    }
    const origin=relationKeys.includes(item.ringOrigin)?item.ringOrigin:item.ringRelation;
    for (const ringRelation of relationKeys) {
        const same=ringRelation===item.ringRelation;
        if (same && rank>=ringLimit(item)) continue;
        const natural=item.sownRing!==true;
        const next=same ? rank+1 : Math.max(rank,ringRank({...item,ringRelation:origin}));
        const identity=natural?{ringOrigin:origin}:{sownRing:true};
        rows.push(recipe('skyDew',same?rank*2:1,{ringRank:next,ringRelation,...identity}));
    }
}

function eligibleHome(item) {
    return ['목걸이','반지','허리띠'].includes(item.slot?.replace(/[123]$/,''));
}

function homeRecipes(item,rows) {
    const home=item.voidSocket;
    if (!home?.open || home.fused || home.harvest) return;
    if (!eligibleHome(item)) return;
    const current=socketLink(item);
    for (const skyLink of relationKeys) {
        if ([current,home.jewel?.ringRelation].includes(skyLink)) continue;
        rows.push(current?recipe('skyDew',2,{skyLink}):recipe('skySeed',1,{skyLink}));
    }
}

function inheritanceRows(owner,item,key,rows) {
    if (!palmKeys.includes(key) || !nativePalm(item) || !palmAction(item)) return;
    if (item.palmAwake!==true) {
        rows.push(recipe(key,2,{palmAwake:true}));
        return;
    }
    for (const palmLegacy of palmLessons) {
        if (palmLegacy!==learnedPalm(item) && owner.craftingWorkspace?.lessons?.includes(palmLegacy))
            rows.push(recipe(key,2,{palmLegacy}));
    }
}

function patternRows(item,board,rows) {
    if (!ringRank(item) || !mayWeave(board)) return;
    const current=weaveLevel(item);
    if (item.skyWeave!==board.pattern || !current)
        rows.push(recipe('skyDew',3,{skyWeave:board.pattern,skyLevel:Math.max(1,current)}));
    else if (current<5)
        rows.push(recipe('skyDew',[0,2,3,5,8][current],{skyWeave:board.pattern,skyLevel:current+1}));
}

function storyRecipes(owner,item,key,board) {
    if (!item || !['normal','magic','rare'].includes(item.rarity)) return [];
    if (item.fusedRelic || item.hallReplica || item.uniqueId) return [];
    const rows=[];
    if (isArmor(item)) sapRecipes(item,rows);
    if (item.slot==='무기') weaponRecipes(item,rows);
    if (isJewel(item)) jewelRecipes(item,rows);
    homeRecipes(item,rows);
    if (board) patternRows(item,board,rows);
    inheritanceRows(owner,item,key,rows);
    return rows;
}

function storyBlock(owner,item) {
    if (!item) return '제작할 장비나 주얼을 선택하세요.';
    if (item.offeringSealed) return offeringLockReason;
    if (owner.woodsmanBuildLock) return '나무꾼 전투 중에는 장비를 바꿀 수 없습니다.';
    if (owner.craftChoice) return '성화의 뿌리 결과를 먼저 고르세요.';
    if (item.locked) return '장비 잠금을 먼저 해제하세요.';
    if (item.corrupted) return '타락한 장비에는 사용할 수 없습니다.';
    return '';
}


function weaponReason(item,key) {
    if (item.slot!=='무기') return '무기를 선택하세요.';
    if (key==='firstPalm') return item.firstPalm ? '이미 무기 고유 동작이 열렸습니다.' : '손금 동작이 있는 고치 또는 손자국 무기가 필요합니다.';
    if (item.palmAwake && palmAction(item)) return '여섯 번의 탄생에서 각성한 무기로 첫 무리를 공격하면 새 기억을 배웁니다.';
    if (key==='palmTrace'+palmAction(item)) return '이미 같은 손금이 새겨져 있습니다.';
    return '이 무기와 손금의 방향이 맞지 않습니다. 고치 무기는 과열, 탐식, 역류를, 손자국 무기는 응고, 허상을 받습니다.';
}

function homeReason(item,key) {
    if (key==='skyDew') return '가방의 주얼이나 겹나이테 홈이 있는 장신구를 선택하세요. 끼운 주얼은 먼저 빼세요.';
    if (!eligibleHome(item)) return '반지, 목걸이, 허리띠에 사용할 수 있습니다.';
    if (socketLink(item)) return '이미 겹나이테 홈입니다. 하늘 이슬로 관계를 바꿀 수 있습니다.';
    if (!item.voidSocket?.open) return '먼저 공허의 끌로 홈을 여세요.';
    return '융합한 홈이나 작물이 든 홈에는 사용할 수 없습니다.';
}

function unavailable(item,key) {
    if (item.rarity==='unique' || item.uniqueId) return '고유 장비와 고유 주얼에는 새길 수 없습니다.';
    if (item.fusedRelic || item.hallReplica) return '융합 유물과 전당 소장품은 시즌 제작 대상에서 제외됩니다.';
    if (['skySeed','skyDew'].includes(key)) return homeReason(item,key);
    if (key==='firstPalm' || palmKeys.includes(key)) return weaponReason(item,key);
    if (!isArmor(item)) return '투구, 갑옷, 장갑, 신발, 완갑, 허리띠 중 하나를 선택하세요.';
    if (item.sapHeart) return '이미 저장과 회귀가 함께 작동합니다.';
    return '3단계 수로가 필요합니다. T15 이상 방어 접두어를 황금 관절로 바꾸면 됩니다.';
}

function rowChoice(row) {
    const c=row.changes;
    if ('forkIndex' in c) return 'fork-'+c.forkIndex;
    if (c.palmAwake) return 'awaken';
    if (c.palmLegacy) return 'inherit-'+c.palmLegacy;
    if (c.skyWeave) return 'weave-'+c.skyWeave;
    if (c.sapFlow) return 'flow-'+c.sapFlow;
    return c.sapRoute || c.ringRelation || c.skyLink || ('sapShield' in c ? 'outlet' : row.key);
}

function preferred(row,item) {
    const c=row.changes;
    if (c.sapRoute) return c.sapRoute===item.sapRoute;
    if (c.ringRelation) return c.ringRelation===item.ringRelation;
    return false;
}

/** Stable choices avoid accidentally switching a route when its last upgrade disappears. */
function selectionReason(item,key,options,row) {
    if (!options.length) return unavailable(item,key);
    if (row) return '';
    return '제작 효과를 선택하세요.';
}

function chooseRow(options,item,choice) {
    if (choice) return options.find(row=>row.choice===choice);
    const current=options.find(row=>preferred(row,item));
    if (current) return current;
    const key=options[0]?.key;
    if (key==='skyDew' && ringRank(item)===ringLimit(item)) return;
    if (key==='sapElbow' && channelRank(item)===3) return;
    return options.find(option=>!option.changes.palmLegacy);
}

export function storyPlan(owner,item,key,choice='',stump) {
    const board=key==='skyDew' && isJewel(item)?skyImprint(owner,stump):null;
    const rows=storyRecipes(owner,item,key,board).filter(row=>row.key===key);
    const options=rows.map(row=>({...row,choice:rowChoice(row)}));
    const row=chooseRow(options,item,choice);
    const reason=storyBlock(owner,item) || selectionReason(item,key,options,row);
    const owned=owner.currencies[key] || 0;
    const shortage=row && !(Number.isSafeInteger(owned) && owned>=row.cost);
    return {options,row,reason,owned,shortage,board,enabled:!!row && !reason && !shortage};
}

/** Commit exactly the previewed option on the same owned item, including after a confirmation. */
export function changeStoryItem(owner,item,snapshot,row,stump) {
    if (craftFindCraftItem(owner,item.id)!==item || snapshot!==JSON.stringify(item)) return false;
    const plan=storyPlan(owner,item,row.key,row.choice,stump);
    if (!plan.enabled || JSON.stringify(row)!==JSON.stringify(plan.row)) return false;
    const change=plan.row.changes;
    const update=resolveStoryChange(item,change);
    owner.currencies[row.key]-=row.cost;
    Object.assign(item,update);
    return true;
}

function resolveStoryChange(item,change) {
    if (change.randomRing) return {ringRelation:relationKeys[Math.floor(Math.random()*relationKeys.length)],ringRank:1,sownRing:true};
    if ('forkIndex' in change)return {sapForks:rollFork(item,change.forkIndex,Math.random)};
    return change;
}
