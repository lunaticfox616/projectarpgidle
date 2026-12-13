import { active, secondary, cue } from './skill-reactions.mjs';
import { relicTargets } from './incident-after-hit.mjs';
import { restoreRelicLife } from './incident-guard.mjs';

const fireSchool={ignite:'fire',poison:'chaos'};

function firstStudy(enemy) {
    return enemy.ailments?.find(a=>a.time>0 && Object.hasOwn(fireSchool,a.type));
}

export function readImitation(c,h) {
    const hunt=c.owner.actExploration?.storyHunt;
    if (!hunt?.taught || hunt.active || hunt.studied || hunt.record!==h.targetEnemy.explorationPack) return;
    const dot=firstStudy(h.targetEnemy);
    if (dot) hunt.studied=fireSchool[dot.type];
}

// On expiry only. A transferred ember cannot seed another or overwrite an active ignite.
export function passEmber(c,enemy,ail) {
    if (ail.passedEmber) return;
    const target=relicTargets(c,enemy,3,3,false).find(other=>!active(other,'ignite'));
    if (!target) return;
    const time=Math.min(1.5,ail.duration||1.5);
    const ember={type:'ignite',time,duration:time,stacks:1,power:ail.power,passedEmber:true,
        sourceHitDamage:ail.sourceHitDamage,critDotBonusPct:ail.critDotBonusPct,ailmentDotScore:ail.ailmentDotScore};
    (target.ailments??=[]).push(ember);
    cue(c,'relay',enemy,[target]);
}

function poisonCount(enemy) {
    let stacks=0;
    for (const a of enemy.ailments||[]) if (a.type==='poison' && a.time>0) stacks+=a.stacks||1;
    return stacks;
}

function arc(c,h) {
    if (!active(h.targetEnemy,'shock')) return;
    const [other]=relicTargets(c,h.targetEnemy,1,3,false);
    if (!other) return;
    secondary(c,other,h.dealtToEnemy*0.25,'light');
    cue(c,'relay',h.targetEnemy,[other]);
}

const memories={
    rekindle(c,h) {
        const flame=h.hitCrit && active(h.targetEnemy,'ignite');
        if (flame) flame.time=Math.max(flame.time,flame.duration||0);
    },
    venom(c,h) {
        if (poisonCount(h.targetEnemy)>=3) secondary(c,h.targetEnemy,h.dealtToEnemy*0.15,'chaos');
    },
    drain(c,h,b) {
        if (!active(h.targetEnemy,'poison')) return;
        const now=c.deps.getCombatTime();
        if (b.siphonUntil>now) return;
        restoreRelicLife(c.owner,c.pStats,c.deps,0.015);
        b.siphonUntil=now+1500;
    },
    frost(c,h) {
        if (active(h.targetEnemy,'chill') || active(h.targetEnemy,'freeze')) secondary(c,h.targetEnemy,h.dealtToEnemy*0.12,'cold');
    },
    arc,
    cleave(c,h) {
        if (h.targetEnemy.hp>h.targetEnemy.maxHp*0.3) return;
        for (const other of relicTargets(c,h.targetEnemy,2,2,false)) secondary(c,other,h.dealtToEnemy*0.20,'phys');
    }
};

function matchesColor(id,ele) {
    return (id==='physical'?'phys':id==='lightning'?'light':id)===ele;
}

function changedElement(cast,h) {
    return cast.previous && cast.previous!==h.hitElement;
}

function weaveHit(c,h,g,cast) {
    const n=g.weave, id=g.pattern, enemy=h.targetEnemy;
    const add=(pct,ele)=>secondary(c,enemy,h.dealtToEnemy*pct/100,ele);
    if (id==='storm') {
        if (active(enemy,'freeze')) add(15+5*n,'light');
    } else if (id==='cycle') {
        if (changedElement(cast,h)) add(5+3*n,cast.previous);
    } else if (id==='white') {
        if (cast.main) add(6+3*n,'chaos');
    } else if (id==='blaze') {
        if (h.hitElement==='fire') add(1+n,'fire');
    } else {
        if (matchesColor(id,h.hitElement)) add(2+n,h.hitElement);
    }
}

export function growthHit(c,h,g,b,cast) {
    if (b.sapStrike>=1 && h.targetEnemy.hp>0) {
        const strike=b.sapStrike;
        b.sapStrike=0;
        secondary(c,h.targetEnemy,strike,'phys');
        cue(c,'harvest',h.targetEnemy,[]);
    }
    if (g.lesson) memories[g.lesson]?.(c,h,b);
    if (g.weave) weaveHit(c,h,g,cast);
}
