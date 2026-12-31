import { bankLeech } from './divine-strikes.mjs';
import { learnedPalm } from './story-growth.mjs';
import { addChannel, addRing, weaponStyle, ringPower } from './story-channels.mjs';
// Combat-only buffers are deliberately not part of saves or stat snapshots.
// Shared by separately bundled attack, recovery and stat readers on this owner only.
const families = {cocoon:[2,4,6],palm:[3,5]};
export const nativePalm=item=>Object.hasOwn(families,item?.baseId?.split('_')[0]);
export function palmOptions(item) {
    const prefix=item?.baseId?.split('_')[0];
    if (nativePalm(item)) return families[prefix];
    return item?.slot==='무기' && weaponStyle(item) ? [2,3,4,5,6] : [];
}
export function palmAction(item) {
    const allowed=palmOptions(item);
    return allowed.includes(item?.palmAction) ? item.palmAction : nativePalm(item) ? allowed[0] : undefined;
}
export function sapGrade(item) {
    return Number.isInteger(item.sapGrade) && item.sapGrade>=0 && item.sapGrade<=15 ? item.sapGrade : 0;
}
export const gateTicks=item=>20-Math.floor(sapGrade(item)/3);
function addEquipment(result,item) {
    const channel=addChannel(result,item);
    if (item.uniqueEffectKey==='sapBranch') result.branch=true;
    else if (item.uniqueEffectKey==='palmEcho') result.echo=true;
    else if (item.baseId==='sap_gate') {
        result.gate=item.sapShield===true?'shield':'life';
        result.gateTicks=gateTicks(item);
    }
    else if (item.baseId==='sap_conduit') {
        result.rate=(25+sapGrade(item))/100;
        result.limit=(5+Math.floor(sapGrade(item)/5))/100;
        result.shield=item.sapShield===true;
    } else if (palmAction(item)) {
        result.action=palmAction(item);
        result.awakened=item.palmAwake===true;
        result.lesson=learnedPalm(item);
        result.foreign=!nativePalm(item);
        if (!result.foreign) result.nativeStyle=weaponStyle(item);
        if (item.firstPalm===true) result.style=weaponStyle(item);
    }
    else return channel;
    return true;
}

export function storyEquipment(sources,excluded,jewels) {
    /** @type {{echo?: boolean, [effect: string]: unknown}} Effects populated by addEquipment and addRing. */
    const result={}, ids=[];
    for (const [slot,item] of sources) {
        if (!item || excluded.has(slot) || excluded.has('all:'+slot)) continue;
        if (!addEquipment(result,item)) continue;
        ids.push(item.id,item.baseId);
    }
    addRing(result,ids,jewels);

    return ids.length ? {...result,key:ids.join('/')+JSON.stringify(result)} : null;
}
export function storyBuffer(owner,gear) {
    let b=owner.storyCombat;
    if (!b || b.key!==gear.key) {
        b={key:gear.key,store:0,reserve:0,excess:0,delay:0,gateTime:0,branchTime:0,count:0,streak:0,history:{}};
        Object.defineProperty(owner,'storyCombat',{configurable:true,writable:true,enumerable:false,value:b});
    }
    return b;
}

export function combatStoryStats(owner,stats,now) {
    const gear=stats.storyGear;
    if (!gear) { if (owner.storyCombat) delete owner.storyCombat; return stats; }
    const b=storyBuffer(owner,gear);
    if (!gear.rings?.discipline) return stats;
    const recent=Object.values(b.history).filter(at=>at>now-5000).length;
    const value=ringPower(gear.rings.discipline).discipline*Math.min(5,recent+(b.vowUntil>now?2:0));
    if (!value) return stats;
    const add=k=>Math.min(stats['maxRes'+k],stats['res'+k]+value);
    return {...stats,resF:add('F'),resC:add('C'),resL:add('L')};
}

function captureExcess(owner,stats,excess) {
    const g=stats.storyGear;
    if (!(excess>0) || !g) return;
    if (g.storeRate || g.shieldPoolRate || g.evadePoolRate) fillChannels(owner,stats,excess);
    if (!(g.rate || g.branch)) return;
    const b=storyBuffer(owner,g);
    if (g.rate) b.reserve=Math.min(stats.maxHp*g.limit,b.reserve+excess*g.rate);
    if (g.branch) b.excess=Math.min(stats.maxHp*0.06,b.excess+excess);
}

function fillChannels(owner,stats,excess) {
    const g=stats.storyGear,b=storyBuffer(owner,g),input=excess*flowGain(g);
    if(g.storeRate)b.store=Math.min(stats.maxHp*g.storeLimit,b.store+input*g.storeRate);
    if(g.evadePoolRate)b.evadePool=Math.min(stats.maxHp*g.evadePoolLimit,(b.evadePool||0)+input*g.evadePoolRate);
    if(g.shieldPoolRate)b.shieldPool=Math.min(stats.maxHp*g.shieldPoolLimit,(b.shieldPool||0)+input*g.shieldPoolRate);
}

export function onChannelEvade(c) {
    const stats=c.pStats;
    if(!stats.storyGear?.evadePoolRate || c.owner.playerHp<=0)return;
    const b=storyBuffer(c.owner,stats.storyGear);
    if(!(b.evadePool>0))return;
    const spent=Math.min(b.evadePool,c.deps.getPlayerRecoveryHpCap(stats)-c.owner.playerHp);
    if(spent<=0)return;
    b.evadePool-=spent;
    releaseChannel(c,stats,b,spent);
}

export function onChannelShieldLoss(c,lost) {
    if(!(lost>0) || !c.pStats.storyGear?.shieldPoolRate || c.owner.playerHp<=0)return;
    const b=storyBuffer(c.owner,c.pStats.storyGear);
    if(!(b.shieldPool>0))return;
    const spent=Math.min(b.shieldPool,lost);
    b.shieldPool-=spent;
    pour(c,c.pStats,spent,true);
}

export function storyRecovery(owner,stats,cap,amount,leech=false) {
    const g=stats.storyGear;
    if (g?.gate && leech && amount>0) {
        const b=storyBuffer(owner,g);
        b.delay+=amount*0.3;
        if (!b.gateTime) b.gateTime=g.gateTicks;
        amount*=0.7;
    }
    const after=owner.playerHp+amount;
    if (leech) bankLeech(owner,stats,after-cap);
    if (after>cap) captureExcess(owner,stats,after-cap);
    owner.playerHp=Math.min(cap,after);
}

function pour(env,stats,amount,shield) {
    const owner=env.owner;
    if (owner.playerHp<=0) return;
    if (shield) owner.playerEnergyShield=Math.min(env.deps.getPlayerEnergyShieldRecoveryCap(stats),(owner.playerEnergyShield||0)+amount*0.7);
    else owner.playerHp=Math.min(env.deps.getPlayerRecoveryHpCap(stats),owner.playerHp+amount);
}

function feedAlly(env,stats,b) {
    const owner=env.owner,cap=env.deps.getPlayerRecoveryHpCap(stats);
    let ratio=owner.playerHp/cap, target=null;
    for (const s of owner.summons||[]) {
        if (!s.alive || !(s.hp>0) || !(s.hp/s.maxHp<ratio)) continue;
        target=s;
        ratio=s.hp/s.maxHp;
    }
    if (!(ratio<1)) return;
    if (target) {
        const amount=Math.min(b.excess,target.maxHp-target.hp);
        target.hp+=amount;
        target.branchDamage=Math.min(stats.maxHp*0.06,(target.branchDamage||0)+amount);
    } else pour(env,stats,b.excess,false);
    b.excess=0;
    b.branchTime=10;
}

function openGate(env,stats,b) {
    if (!b.delay || (b.gateTime>0 && env.owner.playerHp>stats.maxHp/2)) return;
    pour(env,stats,b.delay,stats.storyGear.gate==='shield');
    b.delay=0;
    b.gateTime=0;
}

// Independent 100 ms tick windows. All three together can bank at most 12% of maximum life.
const refunds=[['fastRefund',10],['refund',20],['slowRefund',30]];
const flowGain=g=>1+0.15*(g.spring||0);

function releaseChannel(c,stats,b,amount) {
    const {owner,deps}=c, g=stats.storyGear;
    const before=owner.playerHp;
    pour(c,stats,amount,false);
    const paid=owner.playerHp-before;
    if (!(paid>0)) return;
    if (g.guard) {
        const cap=deps.getPlayerEnergyShieldRecoveryCap(stats);
        owner.playerEnergyShield=Math.min(cap,(owner.playerEnergyShield||0)+paid*0.35*g.guard);
    }
    if (g.edge) b.sapStrike=Math.min(stats.maxHp*0.04*g.edge,(b.sapStrike||0)+paid*0.5*g.edge);
}

function queueRefund(stats,b,loss) {
    if (!stats.storyGear.hasRefund) return;
    let room=Math.max(0,stats.maxHp*0.12-(b.banked||0));
    for (const [key,ticks] of refunds) {
        const rate=stats.storyGear[key];
        if (!rate || !room) continue;
        const gain=Math.min(room,loss*rate*flowGain(stats.storyGear));
        const lane=(b.returns??={})[key]??={ticks,value:0};
        lane.value+=gain;
        b.banked=(b.banked||0)+gain;
        room-=gain;
    }
}

function settleReturn(env,stats,b) {
    if (!b.returns) return;
    for (const [key] of refunds) {
        const lane=b.returns[key];
        if (!lane || --lane.ticks>0) continue;
        releaseChannel(env,stats,b,lane.value);
        b.banked=Math.max(0,b.banked-lane.value);
        b.returns[key]=null;
    }
}
export function tickStoryRecovery(env,stats) {
    const gear=stats.storyGear;
    if (!(gear.gate || gear.branch || gear.hasRefund) || env.owner.playerHp<=0) return;
    const b=storyBuffer(env.owner,gear);
    settleReturn(env,stats,b);
    if (b.gateTime>0) b.gateTime--;
    openGate(env,stats,b);
    if (b.branchTime>0) b.branchTime--;
    if (!b.branchTime && b.excess>0) feedAlly(env,stats,b);
}

function routeDamage(c,b,g,loss,returned) {
    queueRefund(c.pStats,b,loss);
    if (!(b.store>0)) return;
    const missing=c.deps.getPlayerRecoveryHpCap(c.pStats)-c.owner.playerHp;
    const amount=Math.min(loss-returned,b.store,missing);
    if (!(amount>0)) return;
    b.store-=amount;
    releaseChannel(c,c.pStats,b,amount);
}
export function onStoryLifeLoss(c,loss) {
    const g=c.pStats.storyGear;
    if (!(loss>0) || c.owner.playerHp<=0 || !g) return;
    const b=storyBuffer(c.owner,g), used=Math.min(loss,b.reserve);
    b.reserve-=used;
    if (used>0) pour(c,c.pStats,used,g.shield);
    routeDamage(c,b,g,loss,g.shield?0:used);
    openGate(c,c.pStats,b);
}
