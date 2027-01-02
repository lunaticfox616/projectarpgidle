import { branchChannels, weaveLevel } from './story-growth.mjs';
import { sapBound } from '../common/season-gear.mjs';
import { WEAPON_BASE_CATEGORIES } from '../data/weapon-categories.mjs';
import { circulation, storyArmor, relationKeys, sapBases } from '../data/story-materials.mjs';

export { relationKeys, sapBases };
export const weaponStyle=item=>WEAPON_BASE_CATEGORIES[item?.baseId];
export const isArmor=item=>storyArmor.includes(item?.slot);
export const isChannel=item=>isArmor(item) && circulation.includes(item.sapRoute);
export const isRing=jewel=>relationKeys.includes(jewel?.ringRelation);
export const socketLink=item=>item?.voidSocket?.open && relationKeys.includes(item.skyLink) ? item.skyLink : '';
export const ringLimit=jewel=>jewel.sownRing===true ||
    (relationKeys.includes(jewel.ringOrigin) && jewel.ringOrigin!==jewel.ringRelation) ? 2 : 3;
const level=(v,max)=>Number.isInteger(v) && v>0 ? Math.min(v,max) : 1;
export const channelRank=item=>isChannel(item)?level(item.sapRank,3):0;
export const ringRank=jewel=>isRing(jewel)?level(jewel.ringRank,ringLimit(jewel)):0;
export const storePercent=rank=>1+2*rank;
export const returnPercent=rank=>rank+1;
export const reservePercent=rank=>(rank+1)/2;
export const ringPower=rank=>({resonance:12+6*rank,feed:rank+2,discipline:rank+2});

export const flowKeys=['steady','swift','deep'];
export const activeFlow=item=>channelRank(item)===3 && flowKeys.includes(item.sapFlow)?item.sapFlow:'steady';
const profiles={
    swift:{store:9,cap:1,refund:3,seconds:1},
    deep:{store:6,cap:3,refund:5,seconds:3}
};
export function flowProfile(item) {
    const rank=channelRank(item), flow=activeFlow(item);
    const base=profiles[flow] || {store:storePercent(rank),cap:reservePercent(rank),refund:returnPercent(rank),seconds:2};
    if(!sapBound(item))return base;
    const scaled=value=>Number((value*item.sapYield/100).toFixed(2));
    return {...base,store:scaled(base.store),refund:scaled(base.refund)};
}

function addStorage(g,item,profile,twin) {
    const route=item.sapRoute;
    if(route==='return' && !twin)return;
    const bucket=route==='shield'?'shieldPool':route==='evade'?'evadePool':'store';
    const rate=profile.store/100, limit=profile.cap/100;
    const current=g[bucket+'Rate']||0;
    if (current>rate || (current===rate && g[bucket+'Limit']>=limit)) return;
    g[bucket+'Rate']=rate;
    g[bucket+'Limit']=limit;
}

// One recovery window per effect. Keep rate and duration from the same piece.
function addRefund(g,profile) {
    const slots=['','fastRefund','refund','slowRefund'];
    const old=slots.findIndex(slot=>slot && g[slot]>0);
    const rate=profile.refund/100;
    if (old>0) {
        const current=g[slots[old]];
        if (current>rate || (current===rate && old<=profile.seconds)) return;
        delete g[slots[old]];
    }
    g.hasRefund=true;
    g[slots[profile.seconds]]=rate;
}

export function addChannel(g,item) {
    const rank=channelRank(item);
    if (!rank) return false;
    const twin=rank===3 && item.sapHeart===true;
    const profile=flowProfile(item);
    branchChannels(g,item);
    addStorage(g,item,profile,twin);
    if (twin || item.sapRoute==='return') {
        addRefund(g,profile);
    }
    return true;
}

export function pairKind(a,b) {
    if (a===b || !relationKeys.includes(a) || !relationKeys.includes(b)) return '';
    if (![a,b].includes('discipline')) return 'relay';
    return [a,b].includes('feed')?'bloom':'vow';
}

// One active jewel. Prefer a live pair, then the highest rank, then equipment order.
export function addRing(g,ids,jewels) {
    let best=0;
    for (const {jewel,skyLink} of jewels) {
        const rank=ringRank(jewel);
        if (!rank) continue;
        const pair=skyLink && skyLink!==jewel.ringRelation;
        const score=rank+(pair?4:0);
        if (score<=best) continue;
        best=score;
        g.rings={[jewel.ringRelation]:rank};
        if (pair) g.rings[skyLink]=1;
        g.pair=pairKind(skyLink,jewel.ringRelation);
        g.ringId=jewel.id;
        g.weave=weaveLevel(jewel);
        g.pattern=g.weave?jewel.skyWeave:undefined;
    }
    if (best) ids.push(g.ringId);
}
