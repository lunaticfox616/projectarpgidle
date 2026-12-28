import {workLoops,nativeBaseProtected} from '../data/region-work.mjs';
export const workReady=(owner,key)=>Number.isSafeInteger(owner.season) && owner.season>=workLoops[key];
export const plainBaseIndex=item=>(item.baseStats||[]).findIndex(s=>!s.altar&&!s.exceptional&&!s.settled&&!s.id?.startsWith('sacred_')&&!nativeBaseProtected.includes(s.id));
export const supportsCraftLine=m=>!m.compound?.length && !m.fixedValue && m.tierValues?.length && (!m.statId || m.id===m.statId) && m.id!=='projectileExtraShots';
export const ringBaseIndex=item=>item.baseStats?.length>1 ? plainBaseIndex(item) : -1;
export const uniqueFrame=item=>item.blankBase || item.dualBirth || ['crossGrain','remembrance','votive'].includes(item.regionFind) || item.baseStats?.some(s=>s.settled);
export const ordinaryPick=s=>s.tier>0 && !s.fixedValue && !s.extraStats?.length && !s.lockedByHoney && !s.lockedByRift && !s.fossilExclusiveDrop && !s.craftSource;
export const lineText=s=>(s.statName||s.id)+' +'+s.val;
export function storedPotential(item,mod) {
    return item.latent?.find(s=>s.id===mod.id && s.side===mod.type);
}
export function preferPotential(item,pool) {
    if (!item.latent) return pool;
    const dormant = pool.filter(m => storedPotential(item,m));
    return dormant.length ? dormant.map(m => ({ ...m, weight:1, potentialTier:storedPotential(item,m).tier })) : pool;
}
export function cleanRegionWork(item,deps) {
    cleanBase(item);
    if (item.latent) {
        const rows=cleanRows(item.latent,deps,2);
        if (!rows.length || item.corrupted || new Set(rows.map(s=>s.side)).size!==rows.length) delete item.latent;
        else item.latent=rows;
    }
    if (item.backLines) {
        const rows=cleanRows(item.backLines,deps,3).filter(s=>s.side==='suffix');
        if (!item.dualBirth || !rows.length) delete item.backLines;
        else item.backLines=rows;
    }
}
function cleanBase(item) {
    // The preview marked equipment without changing its stats. Retire only that unused marker.
    if(item.regionFind==='ringRoute')delete item.regionFind;
    if(item.dualBirth!==true || item.slot!=='무기') delete item.dualBirth;
    if(item.blankBase!==true || item.baseStats?.some(s=>s.settled))delete item.blankBase;
}
const invalidRow=s=>!s || !Number.isInteger(s.tier)||s.tier<1||!Number.isFinite(s.val);
function cleanRows(raw,deps,cap) {
    if(!Array.isArray(raw))return [];
    const used=new Set(),out=[];
    for(const s of raw.slice(0,cap)){
        if(invalidRow(s)||used.has(s.id))continue;
        const mod=deps.MOD_DB.find(m=>m.id===s.id&&m.type===s.side&&supportsCraftLine(m));
        if(!mod || s.tier>mod.tierValues.length)continue;
        // Use the same snapped bounds as the roll (e.g. a 4.21 lower bound rolls 4.2).
        const {min,max,step}=deps.getListedAffixTierRange(mod,s.tier);
        if(s.val<min || s.val>max || Math.abs(s.val/step-Math.round(s.val/step))>1e-7)continue;
        used.add(s.id);
        out.push({id:mod.id,side:mod.type,statName:mod.statName,val:s.val,tier:s.tier,valMin:min,valMax:max,
            sourceModId:mod.id,valueStep:step,affixBalanceVersion:mod.affixBalanceVersion});
    }
    return out;
}
