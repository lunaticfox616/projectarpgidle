import {workLoops,nativeBaseProtected} from '../data/region-work.mjs';
export const workReady=(owner,key)=>Number.isSafeInteger(owner.season) && owner.season>=workLoops[key];
export const plainBaseIndex=item=>(item.baseStats||[]).findIndex(s=>!s.altar&&!s.exceptional&&!s.settled&&!nativeBaseProtected.includes(s.id));
export const supportsCraftLine=m=>!m.compound?.length && !m.fixedValue && m.tierValues?.length && (!m.statId || m.id===m.statId) && m.id!=='projectileExtraShots';
export const uniqueFrame=item=>item.blankBase || item.dualBirth || item.baseStats?.some(s=>s.settled);
export const ordinaryPick=s=>s.tier>0 && !s.fixedValue && !s.extraStats?.length && !s.lockedByHoney && !s.lockedByRift && !s.fossilExclusiveDrop && !s.craftSource;
export const lineText=s=>(s.statName||s.id)+' +'+s.val;
export function storedPotential(item,mod) {
    return item.latent?.find(s=>s.id===mod.id && s.side===mod.type);
}
export function cleanRegionWork(item,mods) {
    cleanBase(item);
    if (item.latent) {
        const rows=cleanRows(item.latent,mods,2);
        if (!rows.length || item.corrupted || new Set(rows.map(s=>s.side)).size!==rows.length) delete item.latent;
        else item.latent=rows;
    }
    if (item.backLines) {
        const rows=cleanRows(item.backLines,mods,3).filter(s=>s.side==='suffix');
        if (!item.dualBirth || !rows.length) delete item.backLines;
        else item.backLines=rows;
    }
}
function cleanBase(item) {
    if(item.dualBirth!==true || item.slot!=='무기') delete item.dualBirth;
    if(item.blankBase!==true || item.baseStats?.some(s=>s.settled))delete item.blankBase;
}
const invalidRow=s=>!s || !Number.isInteger(s.tier)||s.tier<1||!Number.isFinite(s.val);
function cleanRows(raw,mods,cap) {
    if(!Array.isArray(raw))return [];
    const used=new Set(),out=[];
    for(const s of raw.slice(0,cap)){
        if(invalidRow(s)||used.has(s.id))continue;
        const mod=mods.find(m=>m.id===s.id&&m.type===s.side&&supportsCraftLine(m));
        const range=mod?.tierValues[s.tier-1];
        if(!range||s.val<range[0]||s.val>range[1])continue;
        used.add(s.id);
        out.push({id:mod.id,side:mod.type,statName:mod.statName,val:s.val,tier:s.tier,valMin:range[0],valMax:range[1],
            valueStep:mod.valueStep,affixBalanceVersion:mod.affixBalanceVersion});
    }
    return out;
}
