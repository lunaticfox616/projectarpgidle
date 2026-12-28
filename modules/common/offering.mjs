import { patrons, blessings } from '../data/offerings.mjs';
import { nativeBaseProtected } from '../data/region-work.mjs';

const listed=(arr,id)=>Array.isArray(arr) && arr.includes(id);
export const offeringLockReason='봉헌이 끝난 장비는 더 이상 제작할 수 없습니다.';
export const offeringOpen=owner=>patrons.some(p=>heardPatron(owner,p));
export function heardPatron(owner,p) {
    const kills=owner.atlas?.endgame?.kills?.[p.boss];
    return (Number.isSafeInteger(kills) && kills>0) || listed(owner.atlas?.completed,p.boss) ||
        listed(owner.clearedRootBosses,p.boss);
}

export const canOffer = s=>!!s?.id && !nativeBaseProtected.includes(s.id) && !s.exceptional &&
    !s.settled && !s.lockedByHoney && !s.lockedByRift;

// Levels, chains and transferred stacks have no fractional unit.
export const blessingValue=(row,value)=>row.stat?.endsWith('GemLevel') || row.key==='chain' || row.key==='venom'
    ? Math.round(value) : Number(value.toFixed(3));

// 정산에는 옵션 키 하나만 남긴다. 다른 보스의 기록으로 장비를 표시하지 않는다.
export function tributeBase(boss,giftId) {
    if (typeof giftId!=='string') return;
    const patron=patrons.find(p=>p.boss===boss);
    if (patron?.gifts.some(([key])=>'sacred_'+key===giftId)) return patron.tributeBase;
}

export function divineLine(id,scale=1) {
    const row=blessings.get(id);
    if (!row) return null;
    const val=blessingValue(row,row.value*scale);
    return {id,val,valMin:val,valMax:val,statName:row.text.replace('{n}',String(val)),tier:0,fixedValue:true};
}

export function divineText(line,t) {
    const row=blessings.get(line.id);
    if (!row) return '';
    return t(row.text,{n:blessingValue(row,line.val)});
}

const eligible = item => item.rarity==='rare' && item.corrupted;

function restoreLine(item,id) {
    if (typeof id!=='string' || !id.startsWith('sacred_')) return;
    if(!eligible(item))return null;
    return divineLine(id,item.regionFind==='votive'?1.5:1);
}

export function restoreOfferings(item) {
    const sealed=item.offeringSealed===true;
    delete item.offeringSealed;
    if (!Array.isArray(item.baseStats)) return;
    let count=0;
    for (let i=item.baseStats.length-1;i>=0;i--) {
        const line=restoreLine(item,item.baseStats[i]?.id);
        if(line===null)item.baseStats.splice(i,1);
        else if(line){item.baseStats[i]=line;count++;}
    }
    // Old builds have no seal. A naturally dropped votive has one innate sacred line.
    const native=item.regionFind==='votive'?1:0;
    if (count>native || (sealed && eligible(item))) item.offeringSealed=true;
}
