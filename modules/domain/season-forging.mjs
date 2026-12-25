import { offerings, offerLine } from './offerings.mjs';
import { offeringLockReason } from '../common/offering.mjs';
import { uniqueFrame, ordinaryPick, supportsCraftLine } from '../common/region-work.mjs';
import { seasonTools, intrusionLines } from '../data/season-forge.mjs';
import { blessingPercent, ordinaryNumber, rareShape, riskOf } from '../common/season-gear.mjs';
import { craftFindCraftItem } from './equipment-craft-results.mjs';

const recipe=(key,choice,detail={})=>({key,choice,cost:1,changes:{tool:key,...detail}});
const lineId=line=>line.statId || line.id;
const editable=line=>ordinaryNumber(line) && !line.lockedByHoney && !line.lockedByRift;
const copy=value=>JSON.parse(JSON.stringify(value));

const rareTarget=item=>item?.baseId && item.rarity==='rare' && intrusionLines[item.slot];
function block(owner,item,key) {
    if (!rareTarget(item)) return '희귀 장비를 선택하세요.';
    if (item.offeringSealed) return offeringLockReason;
    if (['fusedRelic','uniqueId','hallReplica'].some(key=>item[key])) return '융합 유물과 전당 복제품에는 사용할 수 없습니다.';
    if (owner.woodsmanBuildLock) return '나무꾼 전투 중에는 장비를 바꿀 수 없습니다.';
    if (owner.craftChoice) return '먼저 제작 결과를 선택하세요.';
    if (item.locked) return '장비 잠금을 먼저 해제하세요.';
    if (item.corrupted && key!=='myrrh') return '타락한 장비에는 사용할 수 없습니다.';
    return '';
}

function shell(d,item,key) {
    const used=d.equipmentCrafting.affixCounts(item);
    const rows=['prefix','suffix'].filter(side=>side!==item.barkSide)
        .filter(side=>{
            const rule=rareShape({barkSide:side},null);
            return used.prefix<=rule.prefix && used.suffix<=rule.suffix;
        });
    return {options:rows.map(side=>recipe(key,side,{side})),reason:'줄이 2칸으로 줄어드는 쪽에 옵션이 너무 많습니다.'};
}

function invasion(d,item,key) {
    if (item.rootLine) return {reason:'이미 침범한 옵션이 있습니다.'};
    const mods=intrusionLines[item.slot].filter(id=>d.getAvailableMods({...item,rootLine:id})
        .some(mod=>mod.id===id && !mod.slots.includes(item.slot)));
    return {options:mods.map(id=>recipe(key,id,{id})),reason:'추가할 수 있는 다른 부위의 옵션이 없습니다.'};
}

function accessible(d,item) {
    return item.stats.filter(s=>editable(s) && d.findStoredEquipmentAffix(item,s));
}

function mirrorValue(s) {
    return Number((s.valMin+s.valMax-s.val).toFixed(3));
}

function reversible(s) {
    return !s.isMasterwork && s.val>=s.valMin && s.val<=s.valMax && mirrorValue(s)!==s.val;
}

function numeric(d,item,key) {
    const rows=accessible(d,item).filter(s=>key==='twistedEmber' || reversible(s));
    const indexes=rows.map(s=>item.stats.indexOf(s));
    const options=rows.length?[recipe(key,key,{indexes})]:[];
    if(key==='reversedRing' && item.regionFind==='remembrance' && indexes.length>1)
        for(const index of indexes) options.push(recipe(key,'one-'+index,{index,indexes:[index]}));
    return {options,reason:'변경할 수 있는 일반 수치 옵션이 없습니다.'};
}

function closeSlots(d,item,key) {
    if (item.seasonSeal) return {reason:'이미 빈칸을 영구히 닫았습니다.'};
    const count=6-d.getItemExplicitOptionCount(item);
    if (count<1 || count>3) return {reason:'빈칸이 1~3개인 희귀 장비에 사용하세요.'};
    const indexes=item.stats.flatMap((s,i)=>blessingPercent({seasonSeal:count},s)?[i]:[]);
    if (!indexes.length) return {reason:'증폭할 수 있는 일반 수치 옵션이 없습니다.'};
    return {options:[recipe(key,key,{count,indexes})]};
}

function poolFor(d,item,line) {
    const side=d.equipmentCrafting.storedAffixKind(item,line);
    return d.getAvailableMods(item).filter(mod=>mod.type===side && !mod.compound?.length && !mod.fixedValue);
}

function cocoon(d,item,key) {
    if (item.cocoonSpent) return {reason:'고치 제련에 실패한 장비입니다. 다른 제작은 가능합니다.'};
    const options=[];
    for (const s of accessible(d,item)) {
        const index=item.stats.indexOf(s), side=d.equipmentCrafting.storedAffixKind(item,s);
        if (side==='special' || new Set(poolFor(d,item,s).map(lineId)).size<3) continue;
        options.push(recipe(key,'line-'+index,{index,risk:riskOf(item)}));
    }
    return {options,reason:'같은 종류에서 서로 다른 후보 세 개를 뽑을 일반 옵션이 없습니다.'};
}

function splitBlocked(item) {
    return item.voidSocket?.open || ['chaosInfusion','underEnchant','influence','seasonSeal','exceptionalBase','encroached'].some(k=>item[k]) ||
        item.baseStats.some(s=>s.altar || s.exceptional) || item.stats.some(s=>s.lockedByRift);
}

function split(d,item,key,owner) {
    if(uniqueFrame(item))return {reason:'특수 기본 옵션이나 양면 무기는 분할할 수 없습니다.'};
    if (item.twinSplit) return {reason:'이미 나눈 장비는 다시 분할할 수 없습니다.'};
    if (!owner.inventory.includes(item)) return {reason:'장비를 해제한 뒤 가방에서 선택하세요.'};
    if (item.stats.length<2) return {reason:'분배할 추가 옵션이 두 줄 이상 필요합니다.'};
    if (splitBlocked(item))
        return {reason:'홈, 주입, 각인, 영향, 닫힌 칸이나 특수 베이스가 없는 장비가 필요합니다.'};
    if (!d.canStoreEquipmentItems([item],owner)) return {reason:'가방에 같은 크기의 장비를 넣을 공간이 필요합니다.'};
    return {options:[recipe(key,key,{count:item.stats.length})]};
}

function exchangeLines(d,item) {
    const cap=d.getItemCraftTier(item);
    const sides={prefix:[],suffix:[]};
    item.stats.forEach((s,index)=>{
        if(!ordinaryPick(s) || !ordinaryNumber(s) || !reversibleTier(s,cap))return;
        const mod=d.findStoredEquipmentAffix(item,s);
        if(!mod || !supportsCraftLine(mod) || s.tier>mod.tierValues.length)return;
        const side=d.equipmentCrafting.storedAffixKind(item,s);
        if(side===mod.type && sides[side])sides[side].push({index,mod,tier:s.tier});
    });
    return sides;
}

function reversibleTier(s,cap) {
    return Number.isInteger(s.tier) && s.tier<=cap && !s.isMasterwork && !s.isStarlit &&
        s.val>=s.valMin && s.val<=s.valMax;
}

function exchangeRanks(d,item,key) {
    if(!d.contentProgression.isUnlocked('ringRoute',d.game))return {reason:'나이테 원정을 먼저 해금하세요.'};
    const {prefix,suffix}=exchangeLines(d,item),options=[];
    for(const a of prefix)for(const b of suffix){
        if(a.tier===b.tier || a.tier>b.mod.tierValues.length || b.tier>a.mod.tierValues.length)continue;
        const pair=[a.index,b.index];
        options.push(recipe(key,pair.join('-'),{pair}));
    }
    return {options,reason:'등급이 서로 다른 일반 접두어와 접미어가 한 줄씩 필요합니다. 고정, 특수, 황금 세공은 제외됩니다.'};
}

function swapRanks(d,item,pair) {
    // Roll both replacements before mutating either slot. Never clamp an unsupported tier.
    const rolls=pair.map((index,i)=>{
        const mod=d.findStoredEquipmentAffix(item,item.stats[index]);
        const tier=item.stats[pair[1-i]].tier;
        return d.rollAffixValueInTierRange(mod,tier,tier);
    });
    pair.forEach((index,i)=>{item.stats[index]=rolls[i];});
}

const methods={secondBark:shell,rootInvasion:invasion,emptyGrace:closeSlots,unfinishedCocoon:cocoon,interlockedRings:exchangeRanks,
    twistedEmber:numeric,reversedRing:numeric,twinSeed:split,myrrh:offerings};

export function seasonPlan(d,item,key,choice='') {
    const owner=d.game;
    let reason=block(owner,item,key);
    if (!reason && item.imprint && ['twinSeed','secondBark','emptyGrace'].includes(key))
        reason='기억 조각칼의 기록을 먼저 사용하세요.';
    const result=reason?{}:methods[key](d,item,key,owner);
    return selectPlan(owner,key,choice,reason,result);
}

function selectPlan(owner,key,choice,reason,result) {
    const options=result.options || [];
    const row=choice?options.find(r=>r.choice===choice):options[0];
    if (!reason && !row) reason=options.length?'제작 효과를 선택하세요.':result.reason;
    const owned=owner.currencies[key] ?? 0;
    const shortage=!Number.isSafeInteger(owned) || owned<1;
    return {options,row,reason,owned,shortage,enabled:!!row && !shortage && !reason};
}

// Preserve the source tier's true range even when a previous masterwork widened valMax.
export function emberRange(d,item,s) {
    const tier=d.findStoredEquipmentAffix(item,s)?.tierValues?.[s.tier-1];
    const [a,b]=Array.isArray(tier)?tier:[s.valMin,s.valMax];
    const step=s.valueStep>0?s.valueStep:0.01;
    return {lo:Number((Math.ceil(a*0.7/step-1e-7)*step).toFixed(3)),
        hi:Number((Math.floor(b*1.3/step+1e-7)*step).toFixed(3)),step};
}

function changeNumbers(d,item,changes,random) {
    for (const i of changes.indexes) {
        const s=item.stats[i];
        if (changes.tool==='reversedRing') s.val=mirrorValue(s);
        else {
            const {lo,hi,step}=emberRange(d,item,s);
            s.val=Number((lo+Math.floor(random()*(1+Math.round((hi-lo)/step)))*step).toFixed(3));
            s.valMin=lo;
            s.valMax=hi;
            delete s.isStarlit;
            delete s.isMasterwork;
        }
        if (s.originalVal!=null) s.originalVal=s.val;
    }
    if (changes.tool==='twistedEmber') {delete item.latent; item.twistedRoll=item.corrupted=true;}
}

function pickThree(d,item,index) {
    let pool=poolFor(d,item,item.stats[index]);
    const cap=d.getItemCraftTier(item);
    return Array.from({length:3},()=>{
        const mod=d.pickWeightedMod(pool);
        pool=pool.filter(m=>lineId(m)!==lineId(mod));
        const stats=item.stats.slice();
        stats[index]=d.rollAffixValue(mod,cap);
        return copy({stats,rarity:item.rarity,name:item.name,chaosInfusion:item.chaosInfusion||null});
    });
}

function hatch(d,item,change,random) {
    const {risk,index}=change;
    const lost=risk>0 && random()*100<risk;
    const options=lost?null:pickThree(d,item,index);
    item.cocoonUses=Math.min(5,(item.cocoonUses||0)+1);
    if (lost) {
        item.stats.splice(index,1);
        item.cocoonSpent=true;
        return;
    }
    item.stats=copy(options[0].stats);
    d.game.craftChoice={itemId:item.id,options,cocoon:true};
}

// The twin receives only the base, its share of the lines, crafting constraints and trade provenance.
const splitFields=['baseId','slot','baseName','name','rarity','itemTier','hiddenTier','affixTierCap','itemLevel',
    'requirementsVersion','blockBaseVersion','dropRegion','dropRealm','baseStats','tradeLocked','auctionBound',
    'hallRelistBlocked','barkSide','rootLine','cocoonUses','cocoonSpent','seasonOrigin'];
function twins(d,item,random) {
    const lines=item.stats.slice(), half=Math.floor(lines.length/2);
    const other=copy(Object.fromEntries(splitFields.filter(k=>Object.hasOwn(item,k)).map(k=>[k,item[k]])));
    other.stats=Array.from({length:half},()=>lines.splice(Math.floor(random()*lines.length),1)[0]);
    if(item.latent?.length===2) other.latent=[item.latent.pop()];
    other.id=d.allocateItemId();
    other.twinSplit=item.twinSplit=true;
    item.stats=lines;
    if (item.hiveFixed && other.stats.some(s=>s.lockedByHoney)) {other.hiveFixed=true;delete item.hiveFixed;}
    d.game.inventory.push(other);
    return other;
}

export function applySeasonTool(d,item,snapshot,row,random=Math.random) {
    if (!Object.hasOwn(seasonTools,row.key) || craftFindCraftItem(d.game,item.id)!==item || JSON.stringify(item)!==snapshot) return null;
    const plan=seasonPlan(d,item,row.key,row.choice);
    if (!plan.enabled || JSON.stringify(row)!==JSON.stringify(plan.row)) return null;
    const result=resolveTool(d,item,row.changes,random);
    d.game.currencies[row.key]--;
    return result;
}

function resolveTool(d,item,change,random) {
    let twin;
    switch(change.tool) {
        case 'myrrh':
            offerLine(item,change,random);
            item.offeringSealed=true;
            break;
        case 'interlockedRings': swapRanks(d,item,change.pair); break;
        case 'secondBark': item.barkSide=change.side; break;
        case 'rootInvasion': item.rootLine=change.id; break;
        case 'emptyGrace': item.seasonSeal=change.count; break;
        case 'unfinishedCocoon': hatch(d,item,change,random); break;
        case 'twinSeed': twin=twins(d,item,random); break;
        default: changeNumbers(d,item,change,random);
    }
    return {twin};
}
