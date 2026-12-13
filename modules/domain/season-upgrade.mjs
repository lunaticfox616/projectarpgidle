import { hasSkySeason } from './story-hunt-plan.mjs';
import { palmKeys } from '../data/story-materials.mjs';
import { seasonValues } from '../data/season-forge.mjs';

const secondary={palmTrace2:['aspd',12,16],palmTrace3:['physIgnore',7,10],palmTrace4:['leech',0.6,0.9],
    palmTrace5:['crit',11,14],palmTrace6:['dotPctDmg',21,30]};
const jewelry=['목걸이','반지','허리띠'];
const protectedStats=['flatDmg','spellFlatDmg','baseBlockChance','flaskUtilSlots','projectileExtraChance'];

function exchangeable(item,base) {
    if (item.rarity==='unique' || item.baseStats.some(s=>s.altar || s.exceptional)) return -1;
    return base.baseStats.findIndex(s=>!protectedStats.includes(s.id));
}

function materialKeys(owner,slot) {
    const journal=owner.journalEntries || [];
    if (slot==='무기') return journal.includes('act_10')?palmKeys:[];
    if (jewelry.includes(slot)) return journal.includes('woodsman_echo') && hasSkySeason(owner.stumpBox)?['skyDew']:[];
    return journal.includes('act_4')?['sapElbow']:[];
}

function sortedPurse(owner,keys) {
    return keys.map(key=>{
        const n=owner.currencies[key];
        return {key,n:Number.isSafeInteger(n) && n>0?n:0};
    }).sort((a,b)=>b.n-a.n);
}

function spendPlan(purse,first,amount) {
    const spend={};
    let left=amount;
    for (const row of [first,...purse.filter(p=>p!==first)]) {
        if (row.n>0 && left>0) spend[row.key]=Math.min(row.n,left);
        left-=spend[row.key]||0;
    }
    return spend;
}

function replacement(item,base,row,top) {
    const index=exchangeable(item,base);
    if (index<0 || !secondary[row.key]) return null;
    const [id,mid,last]=secondary[row.key];
    if (base.baseStats.some((s,i)=>i!==index && s.id===id)) return null;
    return {index,id,val:top?last:mid,from:base.baseStats[index].id};
}

// Market appraisals retain the unrounded, original value even for an undiscovered season.
export function seasonUpgrade(owner,item,base,cost) {
    const value=cost.totalDewValue;
    // The highest ring upgrade costs 185 dew. Accessory chains end before the weapon price tier.
    if (value<(jewelry.includes(base.slot)?185:225)) return cost;
    const keys=materialKeys(owner,base.slot);
    if (!keys.length) return cost;
    const purse=sortedPurse(owner,keys),amount=Math.ceil(value/seasonValues[keys[0]]);
    const held=purse.reduce((total,p)=>total+p.n,0);
    const options=purse.filter(p=>p.n>0).map(row=>({
        spend:spendPlan(purse,row,amount),replace:replacement(item,base,row,value>=625)
    }));
    if (keys.length>1 && options.some(o=>o.replace)) options.unshift({spend:options[0].spend,replace:null});
    if (!options.length) options.push({spend:{},replace:null});
    return {...cost,formlessDew:0,goldenRule:0,season:{amount,held,keys,options}};
}

export function upgradeWithSeason(env,owner,item,cost) {
    const {spend,replace}=cost.season.options[cost.index];
    for (const [key,n] of Object.entries(spend)) owner.currencies[key]-=n;
    if (!replace) return;
    const {index,id,val}=replace;
    item.baseStats[index]={id,val,valMin:val,valMax:val,baseRollMin:val,baseRollMax:val,
        statName:env.deps.getStatName(id),fixedValue:true,seasonOrigin:true};
}
