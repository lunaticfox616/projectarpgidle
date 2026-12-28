import { realmSteps } from '../common/realm-progression.mjs';
import {workReady,plainBaseIndex,supportsCraftLine,ordinaryPick} from '../common/region-work.mjs';
import {regionChance} from '../data/region-work.mjs';

function randomLine(d,mod,tier) {
    const high=Math.min(tier,mod.tierValues.length);
    return {...d.rollAffixValueInTierRange(mod,Math.max(1,high-4),high),side:mod.type};
}
function rollDormant(d,item) {
    const pool=d.getAvailableMods(item).filter(supportsCraftLine);
    const mods=['prefix','suffix'].map(side=>pool.filter(m=>m.type===side));
    if (mods.some(rows=>!rows.length))return false;
    item.latent=mods.map(rows=>randomLine(d,d.pickWeightedMod(rows),d.getItemCraftTier(item)));
    return true;
}

export function specialBase(d,kind,tier,origin) {
    const pool=d.BASE_ITEM_DB.filter(b=>!b.dropOnly && !b.realmBase && b.reqTier<=tier &&
        b.baseStats.length>1 && b.slot!=='허리띠' && plainBaseIndex(b)>=0);
    if(!pool.length)return null;
    const item=d.createItemFromBase(d.rndChoice(pool),kind==='sky'?'normal':'rare',tier,origin);
    if(kind==='sky'){
        // Reserve both candidates before filling the four visible lines. Some helmets
        // have only two possible prefixes, both of which a normal rare can use up.
        item.rarity='rare';
        if(!rollDormant(d,item))return null;
        const mods=d.pickRandomMods(d.getAvailableMods(item),4,{prefix:2,suffix:2});
        item.stats=mods.map(mod=>d.rollAffixValue(mod,d.getItemCraftTier(item)));
        d.updateItemName(item);
        return item;
    }
    const i=plainBaseIndex(item);
    if(i<0)return null;
    item.baseStats.splice(i,1);
    item.blankBase=true;
    return item;
}

function unusualLine(d,item,side,high,bestOfTwo=false) {
    const pool=d.getAvailableMods(item).filter(m=>m.type===side && supportsCraftLine(m) && m.tierValues.length>=high);
    if(!pool.length)return null;
    const mod=d.pickWeightedMod(pool);
    const first=d.rollAffixValueInTierRange(mod,high,high);
    if(!bestOfTwo)return first;
    const second=d.rollAffixValueInTierRange(mod,high,high);
    return second.val>first.val?second:first;
}
function depthDrop(d,item,ocean) {
    const tier=d.getItemCraftTier(item);
    const i=item.stats.findIndex(ordinaryPick);
    if(i<0)return false;
    const source=item.stats[i],kind=d.equipmentCrafting.storedAffixKind(item,source);
    const value=unusualLine(d,item,kind,ocean?Math.max(1,Math.floor(tier/2)):Math.min(20,tier+1),!ocean && tier===20);
    if(!value)return false;
    if(ocean)item.stats[i]={...source,extraStats:[value],oceanPair:true};
    else item.stats[i]={...value,deepTier:true};
    return true;
}
function doubleFossil(d,item) {
    const copy={...item,stats:item.stats.slice()};
    for(let i=copy.stats.filter(s=>s.fossilExclusiveDrop).length;i<2;i++){
        const pool=d.getFossilExclusivePool(copy);
        if(!pool.length)return false;
        const s=d.rollAffixValueInTierRange(d.pickWeightedMod(pool),1,d.getItemCraftTier(copy));
        if(copy.stats.length>=6){
            const pos=copy.stats.findIndex(ordinaryPick);
            if(pos<0)return false;
            copy.stats.splice(pos,1);
        }
        copy.stats.push({...s,fossilExclusiveDrop:true});
    }
    item.stats=copy.stats;
    return true;
}
function overfull(d,item) {
    const copy={...item,stats:item.stats.slice()};
    while(copy.stats.length<7) {
        const room=d.equipmentCrafting.affixRoom(copy,'rare');
        const side=room.prefix?'prefix':room.suffix?'suffix':'prefix';
        const mod=unusualLine(d,copy,side,Math.max(1,Math.ceil(d.getItemCraftTier(copy)*.6)));
        if(!mod)return false;
        copy.stats.push(mod);
    }
    item.stats=copy.stats;
    item.corrupted=true;
    return true;
}
function sibling(d,item) {
    const base=d.BASE_ITEM_DB.find(b=>b.id===item.baseId);
    if(!base)return null;
    const other=d.createItemFromBase(base,'rare',item.itemTier,{affixTierCap:item.affixTierCap,dropRealm:item.dropRealm});
    other.itemLevel=item.itemLevel;
    other.regionFind=item.regionFind='colony';
    return other;
}
function markHiveDrop(d,item) {
    if(item.stats.length<4 || item.stats.some(s=>s.lockedByHoney))return false;
    const lines=item.stats.filter(s=>!s.lockedByRift && !s.craftSource);
    if(!lines.length)return false;
    lines[Math.floor(d.random()*lines.length)].lockedByHoney=true;
    item.hiveFixed=true;
    return true;
}
const transform={
    beehive:markHiveDrop,
    labyrinth:doubleFossil,underworld:(d,item)=>depthDrop(d,item,false),
    oceanDepth:(d,item)=>depthDrop(d,item,true),chaosRealm:overfull
};
const route={ocean:'oceanDepth',hive:'beehive'};
function shouldRoll(d,owner,item,key,zone) {
    if(!Object.hasOwn(regionChance,key) || item.rarity!=='rare' || item.corrupted || item.chaosInfusion)return false;
    if(!workReady(owner,key))return false;
    const unlock=key==='oceanDepth'?'ocean':key==='labyrinth'?'fossilRestore':key;
    // 도전 구역은 지도에서 나온 모든 티어에 같은 확률 보정을 적용한다.
    const weight=zone.pocket ? 0.25 : 1+0.08*realmSteps(zone);
    return d.content.isUnlocked(unlock,owner) && d.random()<regionChance[key]*weight;
}
export function regionDrop(d,owner,item,zone) {
    const key=route[zone.pocket] || zone.pocket || zone.type;
    if(!shouldRoll(d,owner,item,key,zone))return null;
    if(key==='colony')return sibling(d,item);
    if(transform[key](d,item))item.regionFind=key;
    return null;
}
