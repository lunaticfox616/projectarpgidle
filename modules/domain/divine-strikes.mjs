import { active, secondary } from './skill-reactions.mjs';
import { hitGetEnemyDamageAilmentDps } from './ailment-dot-damage.mjs';
import { relicTargets } from './incident-after-hit.mjs';

// This room's timers and unspent damage use the same reset boundary as other on-hit effects.
// No actor references go in saves. Each queued attack receives its own short-lived cast record.
const memory=owner=>(owner.relicGuard??={}).offering??={};

export function bankLeech(owner,stats,amount) {
    if (!stats?.divine?.blood || !(amount>0)) return;
    const m=memory(owner);
    m.leech=(m.leech||0)+amount*stats.divine.blood/100;
}

export function fanFlames(c) {
    const time=c.pStats.divine?.bellows;
    if(!time)return;
    for(const e of relicTargets(c,c.owner.gridPlayer,Infinity,2)) {
        const a=active(e,'ignite');
        if(a)a.time+=time;
    }
}

export function fallenSummon(c,stats,summon) {
    if(!stats.divine?.mourning)return;
    const amount=Math.floor(summon.maxHp*stats.divine.mourning/100);
    for(const enemy of relicTargets(c,summon,Infinity,2)) {
        if(enemy.hp<=0)continue;
        c.deps.applyDamageToEnemyResource(enemy,amount,'봉헌','phys');
        if(enemy.hp<=0)c.deps.handleEnemyDeath(enemy,stats);
    }
}

function baseHit(c,h,g,m) {
    const e=h.targetEnemy;
    if(g.brand)tickBrand(c,e,g.brand);
    if(g.herd) {
        const count=c.owner.summons.filter(s=>s.alive&&s.hp>0&&!s.isGhost).length;
        secondary(c,e,h.dealtToEnemy*g.herd*count/100,h.hitElement);
    }
    if(g.overflow && m.excess) {
        secondary(c,e,m.excess,'phys');
        m.excess=0;
    }
}

function tickBrand(c,e,seconds) {
    const burn=active(e,'ignite');
    if(!burn)return;
    const res=c.deps.getEffectiveEnemyMitigation('fire',c.zoneTier,e,c.pStats);
    const dps=hitGetEnemyDamageAilmentDps(c,burn,c.pStats);
    secondary(c,e,dps*seconds*(1-res/100)*c.deps.loopMutation.takenMul(e,'fire'),'fire');
}

function majorHit(c,h,g,m) {
    if(g.blood && m.leech) {
        const res=c.deps.getEffectiveEnemyMitigation('phys',c.zoneTier,h.targetEnemy,c.pStats);
        secondary(c,h.targetEnemy,m.leech*(1-res/100),'phys');
        m.leech=0;
    }
    if(g.overflow && h.directExcess>0) m.excess=(m.excess||0)+h.directExcess*g.overflow/100;
}

function elementalEcho(c,h,m,pct) {
    if(m.previous && m.element!==h.hitElement) secondary(c,h.targetEnemy,m.previous*pct/100,'cold');
    m.previous=h.dealtToEnemy;
    m.element=h.hitElement;
}

function bonusHits(c,h,g) {
    const e=h.targetEnemy,amount=h.dealtToEnemy/100;
    if(g.daybreak && h.fullAtContact)secondary(c,e,amount*g.daybreak,'fire');
    if(g.cinder && h.hitCrit && active(e,'ignite'))secondary(c,e,amount*g.cinder,'fire');
    if(g.depth && festering(e))secondary(c,e,amount*g.depth,'chaos');
    if(g.horizon && c.deps.getGridUnitDistance(c.owner.gridPlayer,e)>=4)secondary(c,e,amount*g.horizon,'light');
}

const festering=e=>active(e,'poison') && active(e,'bleed');

function piercing(c,h,pct) {
    if(!c.pStats.sSkill.tags?.includes('projectile'))return;
    if(c.stageKind!=='pierceThrough' || c.options.stageIndex!==c.stageCount-1)return;
    secondary(c,h.targetEnemy,h.dealtToEnemy*pct/100,h.hitElement);
}

export function divineContact(c,h) {
    const g=c.pStats.divine,m=memory(c.owner);
    const skill=c.pStats.sSkill;
    bonusHits(c,h,g);
    if(g.eclipse)elementalEcho(c,h,m,g.eclipse);
    if(g.flight)piercing(c,h,g.flight);
    if(skill.basicSkill)baseHit(c,h,g,m);
    else if(skill.mainCooldownMs>0)majorHit(c,h,g,m);
    if(c.pStats.prayerCast)recordHit(c,h,c.pStats.prayerCast);
}

export function stepFrom(owner,stats,from) {
    if(stats.divine?.departure)memory(owner).departure={gx:from.gx,gy:from.gy};
}

export function shortenStep(owner,until) {
    const m=owner.relicGuard?.offering;
    if(!m?.cut)return until;
    const result=until-m.cut;
    m.cut=0;
    return result;
}

function reprise(c,m,g,cast) {
    m.count=((m.count||0)+1)%3;
    if(m.count===1) {
        m.first=[];
        cast.hits=m.first;
    } else if(m.count===0 && m.first?.length) {
        const target=c.targets[0].enemy;
        const now=c.deps.getCombatTime();
        const groups=[...new Set(m.first.map(hit=>hit.group))];
        (m.echo??=[]).push(...m.first.map(hit=>({...hit,order:groups.indexOf(hit.group),at:now+hit.delay,amount:hit.amount*g.reprise/100,id:target.id})));
        delete m.first;
    }
}

function beat(m,g) {
    if(g.tock && (m.basic=((m.basic||0)+1)%6)===0)m.cut=(m.cut||0)+g.tock*1000;
}

export function divineCast(c) {
    const g=c.pStats.divine;
    if(!g || c.options.repeatChannelCast || c.channelContinuationRequested)return;
    const skill=c.pStats.sSkill,m=memory(c.owner);
    if(skill.basicSkill)return beat(m,g);
    if(!skill.mainCooldownMs || skill.tags?.includes('mobility'))return;
    const cast={at:c.deps.getCombatTime(),from:m.departure};
    delete m.departure;
    if(g.reprise)reprise(c,m,g,cast);
    c.pStats.prayerCast=cast;
}

function recordHit(c,h,cast) {
    const e=h.targetEnemy;
    if(cast.hits)cast.hits.push({delay:c.deps.getCombatTime()-cast.at,amount:h.dealtToEnemy,element:h.hitElement,
        group:e.id});
    if(!cast.from)return;
    const enemy=relicTargets(c,cast.from,1,Infinity)[0];
    if(!enemy)return;
    secondary(c,enemy,h.dealtToEnemy*c.pStats.divine.departure/100,h.hitElement);
    if(!cast.shown && !c.owner.isBackgroundCalculation) {
        c.deps.addBattleFx('skillReaction',{reaction:'relay',origin:cast.from,ends:[{gx:enemy.gx,gy:enemy.gy}],duration:320});
        cast.shown=true;
    }
}
