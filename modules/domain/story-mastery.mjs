import { relicTargets } from './incident-after-hit.mjs';
import { cue, secondary, active } from './skill-reactions.mjs';
import { restoreRelicShield, restoreRelicLife } from './incident-guard.mjs';

// Native weapons only. A real handprint may trigger one response, never its echo.
const responses={
    greatsword: (c,h) => h.targetEnemy.hp<=h.targetEnemy.maxHp*0.35 ? 0.25 : 0,
    scimitar: (c,h,prior,now) => prior && prior.id===h.targetEnemy.id && prior.until>=now ? 0.20 : 0,
    shortbow: (c,h) => c.deps.getGridUnitDistance(c.owner.gridPlayer,h.targetEnemy)>=4 ? 0.18 : 0,
    orb: (c,h,prior) => prior && prior.element!==h.hitElement ? 0.20 : 0
};

function supportResponse(c,h,style) {
    if (style==='flask') {
        if (!active(h.targetEnemy,'ignite') && !active(h.targetEnemy,'poison')) return false;
        restoreRelicLife(c.owner,c.pStats,c.deps,0.02);
        cue(c,'harvest',h.targetEnemy,[]);
        return true;
    }
    if (style!=='censer') return false;
    const ally=c.owner.summons?.find(s=>s.alive && s.hp>0);
    if (!ally) return false;
    const [target]=relicTargets(c,ally,1,3,false);
    if (!target) return false;
    secondary(c,target,h.dealtToEnemy*0.2,h.hitElement);
    cue(c,'relay',ally,[target]);
    return true;
}

export function nativeResponse(c,h,b,style,now) {
    if (!style) return;
    const prior=b.lastPalm;
    b.lastPalm={id:h.targetEnemy.id,until:now+4000,element:h.hitElement};
    if (b.responseDue>now) return;
    const mul=responses[style]?.(c,h,prior,now);
    if (mul && h.targetEnemy.hp>0) secondary(c,h.targetEnemy,h.dealtToEnemy*mul,h.hitElement);
    else if (!supportResponse(c,h,style)) return;
    b.responseDue=now+3000;
}

function reach(c,h,bow) {
    const targets=relicTargets(c,h.targetEnemy,bow?1:2,bow?6:2,bow);
    if (!targets.length) return false;
    for (const target of targets) secondary(c,target,h.dealtToEnemy*(bow?0.45:0.25),h.hitElement);
    cue(c,'relay',h.targetEnemy,targets);
    return true;
}

function distil(c,h) {
    const enemy=h.targetEnemy;
    const stacks=Number(!!active(enemy,'poison'))+Number(!!active(enemy,'ignite'));
    if (!stacks || enemy.hp<=0) return false;
    secondary(c,enemy,h.dealtToEnemy*0.2*stacks,h.hitElement);
    restoreRelicShield(c.owner,c.pStats,c.deps,c.pStats.energyShield*0.02*stacks);
    cue(c,'harvest',enemy,[]);
    return true;
}

function incense(c,now) {
    let changed=false;
    for (const s of c.owner.summons||[]) {
        if (s.alive && s.hp>0 && s.hp<s.maxHp) {
            s.hp=Math.min(s.maxHp,s.hp+Math.ceil(s.maxHp*0.05));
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
    secondary(c,h.targetEnemy,h.dealtToEnemy*(blade?0.35:0.4),h.hitElement);
}
