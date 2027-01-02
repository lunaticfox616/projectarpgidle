import { relicTargets } from './incident-after-hit.mjs';
import { cue, secondary, active } from './skill-reactions.mjs';
import { restoreRelicShield, restoreRelicLife } from './incident-guard.mjs';
import { palmPower } from '../data/story-materials.mjs';

// One bonus per target and cast. A single-target hit needs no map.
// The winning option supplies both the damage and its element.
export function storyStrike(h,target,amount,element=h.hitElement) {
    if (!(amount>=1) || !(target.hp>0)) return;
    if (target===h.targetEnemy) {
        if (amount>(h.storyDamage||0)) {
            h.storyDamage=amount;
            h.storyElement=element;
        }
        return;
    }
    recordSplash(h,target,amount,element);
}

function recordSplash(h,target,amount,element) {
    const others=h.storySplash??=new Map();
    if (amount>(others.get(target)?.amount||0)) others.set(target,{amount,element});
}

export function resolveStoryHit(c,h) {
    if (h.storyDamage) secondary(c,h.targetEnemy,h.storyDamage,h.storyElement);
    if (h.storySplash) {
        for (const [target,hit] of h.storySplash) secondary(c,target,hit.amount,hit.element);
    }
    if (h.palmLife) restoreRelicLife(c.owner,c.pStats,c.deps,h.palmLife);
    if (h.palmShield) restoreRelicShield(c.owner,c.pStats,c.deps,h.palmShield);
    h.storyDamage=h.palmLife=h.palmShield=0;
    h.storySplash=h.storyElement=undefined;
}

const responses={
    greatsword: (c,h) => h.targetEnemy.hp<=h.targetEnemy.maxHp*0.35 ? palmPower.native.greatsword : 0,
    scimitar: (c,h,prior,now) => prior && prior.id===h.targetEnemy.id && prior.until>=now ? palmPower.native.scimitar : 0,
    shortbow: (c,h) => c.deps.getGridUnitDistance(c.owner.gridPlayer,h.targetEnemy)>=4 ? palmPower.native.shortbow : 0,
    orb: (c,h,prior) => prior && prior.element!==h.hitElement ? palmPower.native.orb : 0
};

function supportResponse(c,h,style) {
    if (style==='flask') {
        if (!active(h.targetEnemy,'ignite') && !active(h.targetEnemy,'poison')) return false;
        h.palmLife=Math.max(h.palmLife||0,palmPower.native.flask/100);
        cue(c,'harvest',h.targetEnemy,[]);
        return true;
    }
    if (style!=='censer') return false;
    const ally=c.owner.summons?.find(s=>s.alive && s.hp>0);
    if (!ally) return false;
    const [target]=relicTargets(c,ally,1,3,false);
    if (!target) return false;
    storyStrike(h,target,h.dealtToEnemy*palmPower.native.censer/100);
    cue(c,'relay',ally,[target]);
    return true;
}

export function nativeResponse(c,h,b,style,now) {
    if (!style) return;
    const prior=b.lastPalm;
    b.lastPalm={id:h.targetEnemy.id,until:now+4000,element:h.hitElement};
    if (b.responseDue>now) return;
    const mul=responses[style]?.(c,h,prior,now);
    if (mul && h.targetEnemy.hp>0) storyStrike(h,h.targetEnemy,h.dealtToEnemy*mul/100);
    else if (!supportResponse(c,h,style)) return;
    b.responseDue=now+3000;
}

function reach(c,h,bow) {
    const targets=relicTargets(c,h.targetEnemy,bow?1:2,bow?6:2,bow);
    if (!targets.length) return false;
    for (const target of targets) storyStrike(h,target,h.dealtToEnemy*(bow?palmPower.mastery.shortbow:palmPower.mastery.greatsword)/100);
    cue(c,'relay',h.targetEnemy,targets);
    return true;
}

function distil(c,h) {
    const enemy=h.targetEnemy;
    const stacks=Number(!!active(enemy,'poison'))+Number(!!active(enemy,'ignite'));
    if (!stacks || enemy.hp<=0) return false;
    storyStrike(h,enemy,h.dealtToEnemy*palmPower.mastery.flask*stacks/100);
    h.palmShield=Math.max(h.palmShield||0,c.pStats.energyShield*0.01*stacks);
    cue(c,'harvest',enemy,[]);
    return true;
}

function incense(c,now) {
    let changed=false;
    for (const s of c.owner.summons||[]) {
        if (s.alive && s.hp>0 && s.hp<s.maxHp) {
            s.hp=Math.min(s.maxHp,s.hp+Math.ceil(s.maxHp*palmPower.mastery.censer/100));
            changed=true;
        } else if (!s.alive && s.respawnAt>now) {
            s.respawnAt=Math.max(now,s.respawnAt-1000);
            changed=true;
        }
    }
    return changed;
}

function releaseStyle(c,h,b,style,now) {
    if (style==='greatsword' || style==='shortbow') return reach(c,h,style==='shortbow');
    if (style==='flask') return distil(c,h);
    if (style==='censer') return incense(c,now);
    if (style==='scimitar' && h.targetEnemy.hp<=0) return false;
    b.follow={style,until:now+3000,id:h.targetEnemy.id,element:h.hitElement};
    return true;
}

export function triggerPalm(c,h,b,style,now) {
    if (!style || b.styleDue>now) return;
    if (releaseStyle(c,h,b,style,now)) b.styleDue=now+2000;
}

export function followPalm(c,h,b,main) {
    const next=b.follow;
    if (!next || h.targetEnemy.hp<=0) return;
    if (c.deps.getCombatTime()>=next.until) { b.follow=null; return; }
    const blade=next.style==='scimitar';
    if (blade ? main || next.id!==h.targetEnemy.id : next.element===h.hitElement) return;
    b.follow=null;
    storyStrike(h,h.targetEnemy,h.dealtToEnemy*(blade?palmPower.mastery.scimitar:palmPower.mastery.orb)/100);
}
