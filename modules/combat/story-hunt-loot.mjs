import { specialBase } from '../domain/region-drop.mjs';
import { workReady } from '../common/region-work.mjs';
import { storyPrizes, storyPrizeChance, orderTargets, storyKeepsakes, keepsakeChance, materialOdds } from '../data/story-materials.mjs';
import { studyWeapon } from '../domain/story-growth.mjs';
import { rescueKinds, mayWeave } from '../domain/story-hunt-plan.mjs';
import { incidentReceipt } from './incident-common.mjs';

function orderTarget(owner,hunt) {
    const target=owner.craftingWorkspace?.orders?.[hunt.kind];
    return hunt.saved && target && orderTargets[hunt.kind].includes(target) ? target : '';
}

function applyOrder(owner,hunt) {
    delete owner.craftingWorkspace.orders[hunt.kind];
    hunt.orderFilled=true;
}

function pickBase(d,hunt,target) {
    const prefix=hunt.kind==='sap' ? 'sap_' : [2,4,6].includes(hunt.variant) ? 'cocoon_' : 'palm_';
    const pool=d.BASE_ITEM_DB.filter(row=>row.family==='storyHunt' && row.id.startsWith(prefix));
    if (!target) return d.rndChoice(pool);
    const id=hunt.kind==='sap'?target:prefix+target;
    const match=pool.find(row=>row.id===id);
    if (!match) throw new Error('Missing story base: '+id);
    return match;
}

function twoFaces(owner,hunt,rarity) {
    return hunt.saved && workReady(owner,'birth') && rarity==='rare' && Math.random()<.25;
}

function storyEquipment(env,hunt,enemy,zone) {
    const d=env.deps, levels=d.levelProgression;
    const ilvl=levels.itemLevel(zone,enemy);
    const tier=Math.min(d.getRealmEquipmentHiddenTierCap(zone),levels.maxDropTier(ilvl));
    const target=orderTarget(env.owner,hunt);
    const base=pickBase(d,hunt,target);
    const roll=Math.random(), rarity=roll<0.12 ? 'rare' : roll<0.55 ? 'magic' : 'normal';
    const item=d.createItemFromBase(base,rarity,tier,{affixTierCap:tier,dropRegion:zone.type});
    if (hunt.kind==='sap') {
        const grade=Math.floor(Math.random()*16);
        item.sapGrade=target?Math.max(grade,Math.floor(Math.random()*16)):grade;
    } else {
        item.palmAction=hunt.variant;
        if(twoFaces(env.owner,hunt,rarity))item.dualBirth=true;
        studyWeapon(env.owner,hunt,item,rows=>d.rndChoice(rows));
    }
    const delivered=d.keepEquipmentDrop(enemy,levels.stampItem(item,ilvl),{guaranteedKeep:true});
    if (target && delivered) applyOrder(env.owner,hunt);
    rollKeepsake(env,hunt,enemy,zone,{tier,ilvl});
}

function rollKeepsake(env,hunt,enemy,zone,{tier,ilvl}) {
    const d=env.deps, levels=d.levelProgression;
    if (!hunt.unique || !hunt.saved || Math.random()>=keepsakeChance) return;
    const {name}=storyKeepsakes[hunt.kind];
    const unique=d.generateUniqueItem(tier,null,name,zone);
    if (unique) d.keepEquipmentDrop(enemy,levels.stampItem(unique,ilvl),{guaranteedKeep:true});
}

function storyTalisman(env,enemy,unique,color) {
    const lines=[{kind:'stat',id:'pctHp',value:unique ? 4 : 4+Math.floor(Math.random()*3)}];
    const talisman=unique ? {rarity:'unique',lines,uniqueId:'storyLid',name:'뚜껑을 받친 가지',
        uniqueEffect:'인접한 빈칸 하나 건너 두 작물을 상생으로 연결합니다.'} :
        {rarity:'magic',lines,shadeColor:color,name:'그늘을 품은 부적',
            uniqueEffect:'같은 색 작물 한 칸이 상극으로 멈추면 이 부적이 대신 멈춥니다.'};
    if (!env.deps.placeFloorItem(enemy,'talisman',talisman,'sealShard'))
        env.deps.talismans.receiveWild(env.owner,{talisman,overflow:'sealShard'});
}

function setPattern(jewel,hunt) {
    if (!mayWeave(hunt.board)) return;
    jewel.skyWeave=hunt.board.pattern;
    jewel.skyLevel=hunt.saved>=3?3:2;
}

function awardRing(env,hunt,enemy,zone) {
    const d=env.deps;
    const jewel=d.generateJewelDrop(zone,{unique:0,rare:1});
    if (!jewel) return;
    jewel.name='나이테 주얼';
    const target=orderTarget(env.owner,hunt);
    jewel.ringRelation=target || (hunt.board.links.length?d.rndChoice(hunt.board.links):'discipline');
    setPattern(jewel,hunt);
    if (target) jewel.reservedRing=true;
    else if (jewel.stats.length>1) jewel.stats.pop();
    const delivered=d.placeFloorItem(enemy,'jewel',jewel) || d.receiveJewelDrop(jewel).stored;
    if (target && delivered) applyOrder(env.owner,hunt);
}

function storySkyDrops(env,hunt,enemy,zone) {
    const d=env.deps, board=hunt.board;
    const {shades,ring}=rescueKinds(hunt);
    if (shades.length) storyTalisman(env,enemy,false,d.rndChoice(shades));
    if (hunt.saved && hunt.unique && Math.random()<0.18) storyTalisman(env,enemy,true);
    if (ring) awardRing(env,hunt,enemy,zone);
    else if (!board.links.length || !shades.length) {
        const seed={family:'seed',color:d.rndChoice(board.cells.filter(Boolean)),roll:1};
        if (!d.placeFloorItem(enemy,'stump',seed)) d.stumpBox.receiveDrop(env.owner,seed);
    }
}

function awardSeasonTool(d,hunt,enemy) {
    if (hunt.kind==='birth') {
        if (Math.random()<0.12) d.keepCurrencyDrop(enemy,'unfinishedCocoon',1);
        if (Math.random()<0.045) d.keepCurrencyDrop(enemy,'secondBark',1);
        if (hunt.unique && Math.random()<0.12) d.keepCurrencyDrop(enemy,'emptyGrace',1);
    }
    if (hunt.kind==='sky' && Math.random()<0.12) d.keepCurrencyDrop(enemy,'reversedRing',1);
}

function payMaterials(d,hunt,enemy) {
    if (!hunt.saved) return;
    const reward=rollHuntMaterial(hunt,Math.random);
    if (reward) d.keepCurrencyDrop(enemy,reward,1);
    awardSeasonTool(d,hunt,enemy);
    // Separate from the exclusive equipment roll, never replaces it.
    const chance = hunt.focused === true ? storyPrizeChance.focused : storyPrizeChance.normal;
    if (hunt.unique && Math.random()<chance) d.keepCurrencyDrop(enemy,storyPrizes[hunt.kind],1);
}

// One draw for the encounter. A second variant improves the odds, never the stack size.
export function rollHuntMaterial(hunt,random) {
    const birth=hunt.kind==='birth';
    const count=birth?hunt.variants.length:Math.min(3,hunt.saved);
    const rate=materialOdds[hunt.kind]*(hunt.unique && !birth?2:1);
    const roll=random()*100;
    if (!hunt.saved || roll>=rate*count) return;
    if (birth) return 'palmTrace'+hunt.variants[Math.floor(roll/rate)];
    return hunt.kind==='sap'?'sapElbow':'skyDew';
}

function awardRareFrame(env,hunt,enemy,zone) {
    if(!hunt.saved || hunt.kind==='birth' || !workReady(env.owner,hunt.kind))return;
    if(Math.random()>=(hunt.unique?.32:.12))return;
    const d=env.deps,level=d.levelProgression.itemLevel(zone,enemy);
    const tier=Math.min(d.getRealmEquipmentHiddenTierCap(zone),d.levelProgression.maxDropTier(level));
    const item=specialBase(d,hunt.kind,tier,{affixTierCap:tier,dropRegion:zone.type});
    if(item)d.keepEquipmentDrop(enemy,d.levelProgression.stampItem(item,level),{guaranteedKeep:true});
}

export function payStoryHunt(env,hunt,enemy,zone) {
    incidentReceipt(env,() => {
        if (hunt.kind==='sky') storySkyDrops(env,hunt,enemy,zone);
        else storyEquipment(env,hunt,enemy,zone);
        awardRareFrame(env,hunt,enemy,zone);
        payMaterials(env.deps,hunt,enemy);
    });
}
