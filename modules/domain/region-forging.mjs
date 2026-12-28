import { workReady, plainBaseIndex, supportsCraftLine, ordinaryPick, lineText } from '../common/region-work.mjs';
import { ordinaryNumber } from '../common/season-gear.mjs';
import { craftFindCraftItem } from './equipment-craft-results.mjs';
import { availableCraftHarvestModes } from './craft-harvest.mjs';

const methods={sapHeart:'sap',firstPalm:'birth',reversedRing:'harvest',twistedEmber:'ember'};
const row=(tool,choice,details={})=>({key:tool,choice:'region-'+choice,cost:1,changes:{tool,region:methods[tool],...details}});
const usable=(d,item)=>item.stats.filter(s=>ordinaryNumber(s) && ordinaryPick(s) && d.findStoredEquipmentAffix(item,s));
const suffixes=(d,item)=>item.stats.filter(s=>ordinaryPick(s)&&d.equipmentCrafting.storedAffixKind(item,s)==='suffix');
const pool=(d,item)=>d.getAvailableMods(item).filter(supportsCraftLine);
const priceKey=(d,mode)=>d.getSporeCraftPriceKey(mode);

function harvestPool(d,item,line,mode) {
    const side=d.equipmentCrafting.storedAffixKind(item,line);
    return d.equipmentCrafting.filterSporeMods(pool(d,item),mode)
        .filter(m=>m.type===side && m.tierValues.length>=line.tier);
}
function harvestOptions(d,item,lines) {
    if(!d.contentProgression.isUnlocked('advancedSpores',d.game))return [];
    if(item.stats.some(s=>s.craftSource==='spore'))return [];
    const options=[];
    for(const mode of availableCraftHarvestModes(d,d.game).slice(1)){
        for(const line of d.equipmentCrafting.filterSporeMods(lines,mode)){
            const choices=harvestPool(d,item,line,mode);
            if(!choices.length)continue;
            const index=item.stats.indexOf(line);
            options.push(row('reversedRing',mode+'-'+index,{index,mode,candidates:choices.map(m=>m.statName)}));
        }
    }
    return options;
}

function movableBase(d,item,lines) {
    if(!item.blankBase)return [];
    return lines.filter(s=>!item.baseStats.some(base=>base.id===s.id)).map(s=>{
        const index=item.stats.indexOf(s);
        return row('sapHeart',index,{index});
    });
}
function otherSide(d,item) {
    if(!item.dualBirth)return [];
    const n=Math.min(3,suffixes(d,item).length);
    if(!n||pool(d,item).filter(m=>m.type==='suffix').length<n)return [];
    return [row('firstPalm','back',{n})];
}
function tierBounds(d,item,s) {
    return s.tier>1 && s.tier<d.findStoredEquipmentAffix(item,s).tierValues.length;
}
function countAllowed(d,item) {
    return item.regionFind!=='votive' && d.getItemExplicitOptionCount(item)<7 && !item.seasonSeal && pool(d,item).length;
}
function emberOptions(d,item,lines) {
    if(!item.corrupted || item.emberWorked || !d.contentProgression.isUnlocked('emberField',d.game))return [];
    const options=[];
    if(lines.length)options.push('edge');
    if(lines.some(s=>tierBounds(d,item,s)))options.push('tier');
    if(lines.length && countAllowed(d,item))options.push('count');
    if(plainBaseIndex(item)>=0 && basePool(d,item).length)options.push('base');
    return options.map(kind=>row('twistedEmber',kind,{kind}));
}
function basePool(d,item) {
    return pool(d,item).filter(m=>!item.baseStats.some(b=>b.id===m.id));
}
const make={sap:movableBase,birth:otherSide,harvest:harvestOptions,ember:emberOptions};

function available(d,item,region) {
    if(!region || item?.rarity!=='rare' || !item.baseId || !Array.isArray(item.stats))return false;
    if(['fusedRelic','uniqueId','hallReplica','locked','imprint','offeringSealed'].some(k=>item[k]))return false;
    if(d.game.woodsmanBuildLock || d.game.craftChoice || !!item.corrupted!==(region==='ember'))return false;
    return workReady(d.game,region);
}

function extraPrice(d,c) {
    if(c.mode){
        const key=priceKey(d,c.mode);
        return {held:d.stumpBox.harvestPriceHeld(d.game,key),name:d.stumpBox.harvestPriceName(key)};
    }
    if(c.region==='sap')return {held:d.game.currencies.sapElbow||0,name:d.ORB_DB.sapElbow.name};
    return null;
}

const insufficient=n=>!Number.isSafeInteger(n)||n<1;

function extraOptions(d,item,key) {
    const region=methods[key];
    return available(d,item,region) ? make[region](d,item,usable(d,item)) : [];
}

export function regionPlan(d,item,key,choice,old={options:[],row:undefined,enabled:false}) {
    const extra=extraOptions(d,item,key);
    if(!extra.length)return old;
    const options=[...old.options,...extra];
    const selected=choice?extra.find(r=>r.choice===choice):options[0];
    if(!selected?.changes.region)return {...old,options};
    const owned=d.game.currencies[key]??0, shortage=insufficient(owned);
    const cost=extraPrice(d,selected.changes);
    const missing=cost && (!Number.isSafeInteger(cost.held) || cost.held<3);
    return {options,row:selected,owned,shortage,cost,missing,enabled:!shortage&&!missing};
}

function settle(item,index) {
    const s=item.stats.splice(index,1)[0];
    item.baseStats.push(freeze(s));
    delete item.blankBase;
    return [s];
}
function freeze(s) {
    return {...s,settled:true,fixedValue:true,valMin:s.val,valMax:s.val,baseRollMin:s.val,baseRollMax:s.val};
}
function alternate(d,item,n) {
    const options=pool(d,item).filter(m=>m.type==='suffix');
    const tier=d.getItemCraftTier(item);
    item.backLines=Array.from({length:n},()=>{
        const mod=d.pickWeightedMod(options);
        options.splice(options.indexOf(mod),1);
        return {...d.rollAffixValue(mod,tier),side:'suffix'};
    });
    return item.backLines;
}
function harvest(d,item,c) {
    const line=item.stats[c.index];
    const mod=d.pickWeightedMod(harvestPool(d,item,line,c.mode));
    const next=d.rollAffixValueInTierRange(mod,line.tier,line.tier);
    item.stats[c.index]={...next,craftSource:'spore'};
    return [next];
}
function changeCount(d,item,lines,up) {
    if(!up){
        const lost=lines[Math.floor(Math.random()*lines.length)];
        item.stats.splice(item.stats.indexOf(lost),1);
        return;
    }
    item.stats.push(d.rollAffixValue(d.pickWeightedMod(pool(d,item)),d.getItemCraftTier(item)));
}
function temper(d,item,kind) {
    const up=Math.random()<.5;
    const lines=usable(d,item).filter(s=>kind!=='tier'||tierBounds(d,item,s));
    const s=lines[Math.floor(Math.random()*lines.length)];
    if(kind==='count')changeCount(d,item,lines,up);
    if(kind==='tier'){
        const tier=s.tier+(up?1:-1);
        item.stats[item.stats.indexOf(s)]=d.rollAffixValueInTierRange(d.findStoredEquipmentAffix(item,s),tier,tier);
    }
    if(kind==='edge')s.val=up?s.valMax:s.valMin;
    if(kind==='base'){
        const mod=d.pickWeightedMod(basePool(d,item));
        item.baseStats[plainBaseIndex(item)]=freeze(d.rollAffixValue(mod,d.getItemCraftTier(item)));
    }
    item.emberWorked=true;
    return kind==='base'?item.baseStats:item.stats;
}
function transform(d,item,c) {
    if(c.region==='sap')return settle(item,c.index);
    if(c.region==='birth')return alternate(d,item,c.n);
    if(c.region==='harvest')return harvest(d,item,c);
    return temper(d,item,c.kind);
}

function payRegionCost(d,owner,c,key) {
    if(c.mode)for(let i=0;i<3;i++)d.stumpBox.payHarvestPrice(owner,priceKey(d,c.mode));
    if(c.region==='sap')owner.currencies.sapElbow-=3;
    owner.currencies[key]--;
}

export function applyRegionTool(d,item,snapshot,selected) {
    const owner=d.game;
    if(craftFindCraftItem(owner,item.id)!==item || JSON.stringify(item)!==snapshot)return null;
    const plan=regionPlan(d,item,selected.key,selected.choice);
    if(!plan.enabled || JSON.stringify(plan.row)!==JSON.stringify(selected))return null;
    const c=plan.row.changes;
    const draft={...item,stats:item.stats.map(s=>({...s})),baseStats:item.baseStats.slice()};
    const lines=transform(d,draft,c);
    payRegionCost(d,owner,c,selected.key);
    if(c.region==='sap')delete item.blankBase;
    Object.assign(item,draft);
    return {detail:lines.map(lineText).join(' / ')};
}
