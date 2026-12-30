import { supportsCraftLine, ordinaryPick } from '../common/region-work.mjs';
import { ordinaryNumber, openLines } from '../common/season-gear.mjs';
import { palmDecayPercent } from '../data/story-materials.mjs';
import { craftTierRange } from './equipment-affix-tiers.mjs';

// Shared by matching rings and the handprints. Keep protected and out-of-range rolls in place.
export function exchangeLines(d,item) {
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
        !s.unremovable && !s.fossilExclusiveSpore && s.val>=s.valMin && s.val<=s.valMax;
}

const option=(tool,choice,details)=>({key:tool,choice:'forge-'+choice,cost:1,changes:{tool,...details}});
const lostTier=random=>Number(random()*100<palmDecayPercent);
const pick=(rows,random)=>rows[Math.floor(random()*rows.length)];
const reroll=(d,mod,tier)=>d.rollAffixValueInTierRange(mod,tier,tier);

function heatOptions(d,item,side,lines) {
    const cap=d.getItemCraftTier(item);
    const limit=line=>Math.min(cap,line.mod.tierValues.length);
    return lines.flatMap(a=>{
        const partners=lines.filter(b=>b!==a && a.tier+b.tier>2 && a.tier+b.tier<limit(a)+limit(b));
        if (!partners.length) return [];
        return [option('palmTrace2',a.index,{side,index:a.index,partners:partners.map(p=>p.index)})];
    });
}

function feedingOptions(d,item,side,lines) {
    const rows=[];
    for(const [i,a] of lines.entries())for(const b of lines.slice(i+1)){
        const high=Math.max(a.tier,b.tier);
        if(high>Math.min(a.mod.tierValues.length,b.mod.tierValues.length)) continue;
        const indexes=[a.index,b.index];
        rows.push(option('palmTrace4',indexes.join('-'),{side,indexes,high}));
    }
    return rows;
}

// Prefer the specific family (e.g. summon over generic damage), then the narrower damage type.
const priority=['summon','fire','cold','light','chaos','physical','crit','dot','projectile','aoe','melee',
    'speed','gem','penetration','life','recovery','attribute','resistance','defense','elemental','spell','attack','damage'];
function echoPool(d,item,index) {
    const tags=d.getAffixTags(item.stats[index]);
    const family=priority.find(tag=>tags.includes(tag));
    const room=d.equipmentCrafting.affixRoom(item);
    return family?d.getAvailableMods(item).filter(m=>supportsCraftLine(m) && room[m.type]>0 &&
        d.getAffixTags(m).includes(family)):[];
}

function echoOptions(d,item,side,lines) {
    if(d.getItemExplicitOptionCount(item)>=openLines(item,6))return [];
    return lines.flatMap(({index})=>{
        const pool=echoPool(d,item,index);
        if (!pool.length)return [];
        return [option('palmTrace5',index,{index,side,candidates:pool.map(m=>m.statName)})];
    });
}

function frozenPool(d,item,side) {
    return d.getAvailableMods(item).filter(m=>m.type===side && supportsCraftLine(m));
}
function canFreeze(d,item,side,lines) {
    const pool=frozenPool(d,item,side);
    // Highest first. Every later tier can also use any of the earlier candidates.
    return lines.map(line=>line.tier).sort((a,b)=>b-a).every((tier,i)=>
        pool.filter(m=>m.tierValues.length>=tier).length>i);
}
function sideOptions(d,item,tool,side,lines) {
    if(tool==='palmTrace2')return heatOptions(d,item,side,lines);
    if(tool==='palmTrace4')return feedingOptions(d,item,side,lines);
    if(tool==='palmTrace5')return echoOptions(d,item,side,lines);
    if(!lines.length || (tool==='palmTrace3' && !canFreeze(d,item,side,lines)))return [];
    return [option(tool,side,{side,indexes:lines.map(l=>l.index)})];
}
const reasons={
    palmTrace2:'등급을 나눌 수 있는 일반 접두어 또는 접미어가 같은 쪽에 두 줄 필요합니다.',
    palmTrace3:'등급을 유지하며 전부 교체할 수 있는 일반 옵션이 필요합니다.',
    palmTrace4:'등급을 물려받을 수 있는 같은 쪽 일반 옵션 두 줄이 필요합니다.',
    palmTrace5:'같은 계열의 다른 옵션이 들어갈 빈칸이 필요합니다.',
    palmTrace6:'등급을 다시 굴릴 일반 옵션이 필요합니다.'
};
export function palmOptionsForCraft(d,item,tool) {
    if(item.slot!=='무기')return {reason:'희귀 무기를 선택하세요.'};
    const options=Object.entries(exchangeLines(d,item)).flatMap(([side,lines])=>sideOptions(d,item,tool,side,lines));
    return {options,reason:reasons[tool]};
}

function heat(d,item,c,random) {
    const i=c.index,j=pick(c.partners,random), stats=item.stats;
    const a=d.findStoredEquipmentAffix(item,stats[i]),b=d.findStoredEquipmentAffix(item,stats[j]);
    const loss=lostTier(random), sum=stats[i].tier+stats[j].tier-loss;
    const cap=d.getItemCraftTier(item);
    const low=Math.max(1,sum-Math.min(cap,b.tierValues.length)),high=Math.min(sum-1,cap,a.tierValues.length);
    const next=low+Math.floor(Math.max(random(),random())*(high-low+1));
    stats[i]=reroll(d,a,next);
    stats[j]=reroll(d,b,sum-next);
    return {loss,indexes:[i,j]};
}

function freeze(d,item,c,random) {
    const tiers=c.indexes.map(i=>item.stats[i].tier);
    const loss=lostTier(random) && tiers.some(t=>t>1)?1:0;
    let pool=frozenPool(d,item,c.side);
    const order=[...c.indexes].sort((a,b)=>item.stats[b].tier-item.stats[a].tier);
    for(const i of order){
        const tier=Math.max(1,item.stats[i].tier-loss);
        const mod=d.pickWeightedMod(pool.filter(m=>m.tierValues.length>=tier));
        pool=pool.filter(m=>m.id!==mod.id);
        item.stats[i]=reroll(d,mod,tier);
    }
    return {loss,indexes:c.indexes};
}

function feed(d,item,c,random) {
    const winner=pick(c.indexes,random);
    const mod=d.findStoredEquipmentAffix(item,item.stats[winner]);
    const loss=c.high>1?lostTier(random):0;
    const [first,second]=c.indexes;
    item.stats[first]=reroll(d,mod,c.high-loss);
    item.stats.splice(second,1);
    return {loss,indexes:[first]};
}
function rollTier(d,item,mod) {
    const {min,max}=craftTierRange(d.getItemCraftTier(item),'normal');
    return d.rollAffixValueInTierRange(mod,min,max);
}
function echo(d,item,c) {
    const pool=echoPool(d,item,c.index);
    const index=item.stats.length;
    item.stats.push(rollTier(d,item,d.pickWeightedMod(pool)));
    return {indexes:[index]};
}
function reverse(d,item,c) {
    for(const i of c.indexes){
        const mod=d.findStoredEquipmentAffix(item,item.stats[i]);
        item.stats[i]=rollTier(d,item,mod);
    }
    return {indexes:c.indexes};
}
const apply={palmTrace2:heat,palmTrace3:freeze,palmTrace4:feed,palmTrace5:echo,palmTrace6:reverse};
export function forgePalm(d,item,c,random) {
    const draft={...item,stats:item.stats.slice()};
    const result=apply[c.tool](d,draft,c,random);
    item.stats=draft.stats;
    return result;
}
