import { growthHit, readImitation } from './story-growth-effects.mjs';
import { triggerPalm, followPalm, nativeResponse, storyStrike, resolveStoryHit } from './story-mastery.mjs';
import { palmPower, echoCounterMs } from '../data/story-materials.mjs';
import { ringPower } from './story-channels.mjs';
import { storyBuffer } from './story-gear.mjs';
import { secondary } from './skill-reactions.mjs';
import { hitGetEnemyDamageAilmentDps } from './ailment-dot-damage.mjs';
import { restoreRelicShield, restoreRelicLife } from './incident-guard.mjs';

function recordHunt(c,main) {
    const h=c.owner.actExploration?.storyHunt;
    if (h?.kind!=='birth' || h.active || h.paid || h.casts.length>=3) return;
    if (!c.targets.some(row=>row.enemy.explorationPack===h.record)) return;
    const sample=castShape(c,main);
    if (c.pStats.storyGear?.awakened) h.taught=sample.taught=true;
    h.casts.push(sample);
}

function castShape(c,main) {
    const skill=c.pStats.sSkill;
    const shape=skill.tags?.includes('projectile')?'line':skill.tags?.includes('area')?'area':'single';
    return {main,shape,ele:c.swingElement};
}

function bloomActive(g,b,now) {
    return g.pair==='bloom' && Object.values(b.history).filter(at=>at>now-5000).length>=3;
}

function useRing(c,g,b,cast) {
    const ele=c.swingElement,now=c.deps.getCombatTime();
    cast.previous=b.ele;
    if (g.rings.discipline) b.history[ele]=now;
    if (g.rings.feed && b.ele && b.ele!==ele && !(b.until>now)) {
        restoreRelicShield(c.owner,c.pStats,c.deps,c.pStats.energyShield*ringPower(g.rings.feed).feed/100);
        if (bloomActive(g,b,now)) {
            restoreRelicLife(c.owner,c.pStats,c.deps,0.02);
        }
        b.until=now+1000;
    }
    if (g.rings.resonance) advanceResonance(g,b,cast,ele);
    if (cast.burst && g.pair==='vow') b.vowUntil=now+5000;
    b.ele=ele;
}

function advanceResonance(g,b,cast,ele) {
    if (b.ele!==ele) {
        if (g.pair==='relay' && b.streak===2 && !b.relayed) b.relayed=true;
        else { b.streak=0; b.relayed=false; }
    }
    if (++b.streak<4) return;
    cast.burst=ringPower(g.rings.resonance).resonance/100;
    b.streak=0;
    b.relayed=false;
}

export function beginStoryCast(c) {
    if (c.isStageReplay || c.options.repeatChannelCast || c.channelContinuationRequested) return;
    return castState(c);
}

function needsCast(gear,owner) { return gear?.action || gear?.rings || gear?.edge || owner.actExploration?.storyHunt?.kind==='birth'; }

function castState(c) {
    const main=c.pStats.sSkill.mainCooldownMs>0 && !c.pStats.sSkill.basicSkill;
    recordHunt(c,main);
    const gear=c.pStats.storyGear;
    if (!needsCast(gear,c.owner)) return;
    const cast={main,key:gear?.key};
    if (!gear) return cast;
    const b=storyBuffer(c.owner,gear);
    if (gear.rings) useRing(c,gear,b,cast);
    if (gear.action===2 && !main) b.count=Math.min(3,b.count+1);
    return cast;
}

// A copied basic cast leaves an opening for a main skill and vice versa.
// Each echo can only shed its own ward once, including on a multi-hit attack.
function answerEcho(c,hunt,enemy,cast) {
    const echo=hunt.echo;
    if (!hunt.barrier || !echo || echo.answeredAt!=null || cast.main===echo.main) return;
    const now=c.deps.getCombatTime();
    if (now<echo.at || now-echo.at>echoCounterMs || !(enemy.energyShield>0)) return;
    const amount=Math.min(hunt.barrier,enemy.energyShield,enemy.maxHp*.15);
    hunt.barrier-=amount;
    enemy.energyShield-=amount;
    echo.answeredAt=now;
}

function crackBirth(c,h,cast) {
    const hunt=c.owner.actExploration?.storyHunt;
    if (hunt?.kind!=='birth' || hunt.lead!==h.targetEnemy.id) return;
    if (!hunt.variants.includes(3)) return answerEcho(c,hunt,h.targetEnemy,cast);
    breakHardenedShell(hunt,h,cast);
}

function breakHardenedShell(hunt,h,cast) {
    if (!cast.main || (hunt.element && hunt.element!==h.hitElement)) {
        hunt.cracked=true;
        h.targetEnemy.energyShield=Math.max(0,(h.targetEnemy.energyShield||0)-(hunt.barrier||0));
        hunt.barrier=0;
    }
    hunt.element=h.hitElement;
}

export function rememberDots(c,h) {
    if (c.pStats.storyGear?.action===6) h.beforeStoryDots=new Set(h.targetEnemy.ailments||[]);
}

export function markInheritedDots(c,h) {
    if (c.options.storyCast) readImitation(c,h);
    if (!h.beforeStoryDots || c.options.storyCast?.main!==false) return;
    for (const a of h.targetEnemy.ailments||[]) {
        if ((a.type==='ignite' || a.type==='poison') && !h.beforeStoryDots.has(a)) a.fromPalm=c.pStats.storyGear.key;
    }
}

function advanceDots(c,target,mul,key) {
    let advanced=false;
    for (const ail of target.ailments||[]) {
        if (ail.fromPalm!==key || ail.time<=0 || !['ignite','poison'].includes(ail.type)) continue;
        const seconds=ail.time*palmPower.advance/100*mul, element=ail.type==='ignite'?'fire':'chaos';
        const resist=c.deps.getEffectiveEnemyMitigation(element,c.zoneTier,target,c.pStats);
        const raw=hitGetEnemyDamageAilmentDps(c,ail,c.pStats)*seconds*Math.max(1,ail.stacks||1);
        const damage=raw*Math.max(0,1-resist/100)*c.deps.loopMutation.takenMul(target,element);
        if (!(damage>=1) || !(target.hp>0)) continue;
        ail.time-=seconds;
        secondary(c,target,damage,element);
        advanced=true;
    }
    return advanced;
}

function mirror(c,h,spot,mul) {
    if (!spot) return false;
    const other=c.owner.enemies.find(e=>e!==h.targetEnemy && e.hp>0 && e.gx===spot.gx && e.gy===spot.gy);
    if (!other) return false;
    storyStrike(h,other,h.dealtToEnemy*palmPower.mirror/100*mul);
    return true;
}

function inherit(c,h,g,b,mul) {
    const enemy=h.targetEnemy;
    if (g.action===6) return advanceDots(c,enemy,mul,g.key);
    if (g.action===5) return mirror(c,h,b.spot,mul);
    if (g.action===3) {
        const drained=(h.relicShield||0)-(enemy.energyShield||0);
        if (!(drained>0)) return false;
        h.palmShield=Math.min(c.pStats.energyShield*palmPower.shieldCap,drained*palmPower.shield)/100*mul;
    }
    if (g.action===4) h.palmLife=Math.max(h.palmLife||0, Math.min(palmPower.leech/100,h.dealtToEnemy/c.pStats.maxHp)*mul);
    if (g.action===2) storyStrike(h,enemy,h.dealtToEnemy*palmPower.overheat/100*mul);
    return true;
}

function armed(n,b) {return n===2 ? b.count===3 : n===6 || b.ready;}

function finishPalm(c,h,g,b,now) {
    b.count=0;
    b.ready=false;
    b.palmDue=now+1000*(g.foreign?palmPower.ordinarySeconds:palmPower.nativeSeconds);
    if (g.style) triggerPalm(c,h,b,g.style,now);
    else nativeResponse(c,h,b,g.nativeStyle,now);
}

function spend(c,h,g,b) {
    const repeat=!!b.repeat, now=c.deps.getCombatTime();
    const ready=armed(g.action,b);
    if (!repeat && (!ready || b.palmDue>now)) return;

    if (!inherit(c,h,g,b,repeat?0.5:1)) return;
    if (!repeat) finishPalm(c,h,g,b,now);
    b.repeat=g.echo && !repeat && !(b.cool>now);
    if (b.repeat) b.cool=now+8000;
}

export function storyContact(c,h) {
    const cast=c.options.storyCast;
    if (!cast || h.linkedFrom) return;
    crackBirth(c,h,cast);
    const g=c.pStats.storyGear;
    if (!g || g.key!==cast.key) return;
    const b=storyBuffer(c.owner,g);
    transfer(c,h,g,b,cast);
}

function transfer(c,h,g,b,cast) {
    if (g.action===4 && !cast.main && h.targetEnemy.hp<=0) b.ready=true;
    if (cast.hit) return;
    cast.hit=true;
    growthHit(c,h,g,b,cast);
    if (cast.burst) storyStrike(h,h.targetEnemy,h.dealtToEnemy*cast.burst);
    if (g.action) applyHandprint(c,h,g,b,cast);
    resolveStoryHit(c,h);
}

function applyHandprint(c,h,g,b,cast) {
    followPalm(c,h,b,cast.main);
    const fromMain=g.action===3 || g.action===5;
    if (fromMain && cast.main) {
        b.ready=true;
        b.spot={gx:h.targetEnemy.gx,gy:h.targetEnemy.gy};
    } else if (fromMain!==cast.main) spend(c,h,g,b);
}
