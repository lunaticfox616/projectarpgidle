import { patrons, blessings } from '../data/offerings.mjs';
import { heardPatron, canOffer, divineLine, blessingValue } from '../common/offering.mjs';

export function offerings(d,item,key,owner) {
    if (!item.corrupted) return {reason:'타락한 희귀 장비에만 봉헌할 수 있습니다.'};
    if (item.imprint) return {reason:'기억 조각칼의 기록을 먼저 사용하세요.'};
    const heard=patrons.filter(p=>heardPatron(owner,p));
    if (!heard.length)return {reason:'천문도의 고대 존재를 먼저 처치하세요.'};
    const options=[];
    for(const [base,line] of (item.baseStats||[]).entries()) {
        if(!canOffer(line))continue;
        for(const {boss} of heard) options.push({
            key,choice:base+'-'+boss,cost:1,changes:{tool:key,base,boss}
        });
    }
    return {options,reason:'바칠 수 있는 기본 옵션이 없습니다.'};
}

export function offerLine(item,change,random) {
    const patron=patrons.find(p=>p.boss===change.boss);
    item.baseStats[change.base]=divineLine(rollGift(patron,random),item.regionFind==='votive'?1.5:1);
}

export function rollGift(patron,random) {
    const roll=random();
    if(!Number.isFinite(roll) || roll<0 || roll>=1)throw new RangeError('Invalid offering roll');
    const [id]=patron.gifts[Math.floor(roll*patron.gifts.length)];
    return 'sacred_'+id;
}

// The resolved base already includes the mirror and local quality multiplier. No character-wide limit.
export function addOfferings(result,stats,addStatToBucket) {
    for(const line of stats) {
        const row=blessings.get(line.id);
        if(!row || !(line.val>0)) continue;
        const value=blessingValue(row,line.val);
        if(row.stat) {
            addStatToBucket(result.gearBase,row.stat,row.key==='moon'?value/100:value);
            continue;
        }
        const effects=result.divine??={};
        effects[row.key]=(effects[row.key]||0)+value;
    }
}
