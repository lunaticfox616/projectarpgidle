import { relicTargets } from './incident-after-hit.mjs';
import { hitGetEnemyDamageAilmentDps } from './ailment-dot-damage.mjs';

// Read the ailments that existed before this hit. Secondary damage never casts, crits or applies ailments.
export const active = (e,kind) => e.ailments?.find(a=>a?.type===kind && a.time>0);
const position = e => ({gx:e.gx,gy:e.gy});

export function cue(c,kind,from,targets) {
    if (c.owner.isBackgroundCalculation) return;
    c.deps.addBattleFx('skillReaction',{reaction:kind,origin:position(from),ends:targets.map(position),duration:340});
}

export function secondary(c,target,amount,element) {
    if (!(target.hp>0) || !(amount>=1)) return;
    const damage=c.deps.applyDamageToEnemyResource(target,Math.floor(amount),'고유 장비 연계',element);
    if (damage && !c.owner.isBackgroundCalculation)
        c.deps.addBattleFx('hit',{enemyId:target.id,damage,element,noLine:true,color:c.deps.getElementColor(element),duration:205});
}

function blast(c,enemy,amount,kind) {
    const ice=kind==='shatter';
    const targets=relicTargets(c,enemy,ice?4:2,2);
    if (!ice) targets.unshift(enemy);
    for (const target of targets) secondary(c,target,amount,ice?'cold':'fire');
    cue(c,kind,enemy,targets);
}

function shatter(c,h) {
    const enemy=h.targetEnemy,freeze=active(enemy,'freeze');
    if (!freeze) return;
    // A lethal hit keeps the frost on the corpse for the shatter animation.
    if (enemy.hp>0) freeze.time=0;
    blast(c,enemy,h.dealtToEnemy*.55,'shatter');
}

function cashDot(c,enemy,kind) {
    const ail=active(enemy,kind);
    if (!ail) return;
    const seconds=Math.min(1,ail.time),poison=kind==='poison';
    const element=poison?'fire':'phys';
    const resist=c.deps.getEffectiveEnemyMitigation(element,c.zoneTier,enemy,c.pStats);
    const raw=hitGetEnemyDamageAilmentDps(c,ail,c.pStats)*seconds*Math.max(1,ail.stacks || 1);
    const amount=raw*Math.max(0,1-resist/100)*c.deps.loopMutation.takenMul(enemy,element);
    if (!(amount>=1)) return;
    if (poison) {
        enemy.ailments.splice(enemy.ailments.indexOf(ail),1);
        blast(c,enemy,amount,'combust');
    } else {
        ail.time-=seconds;
        secondary(c,enemy,amount,'phys');
        cue(c,'harvest',enemy,[]);
    }
}

function nextShock(c,path) {
    const from=path.at(-1);
    let best=4,next;
    for (const other of c.owner.enemies) {
        if (!(other.hp>0) || path.includes(other) || !active(other,'shock'))continue;
        const d=c.deps.getGridUnitDistance(from,other);
        if (d<best) { next=other;best=d; }
    }
    return next;
}

function relay(c,h) {
    if (c.relayUsed || !active(h.targetEnemy,'shock')) return;
    const path=[h.targetEnemy];
    while (path.length<3) {
        const next=nextShock(c,path);
        if (!next) break;
        path.push(next);
        secondary(c,next,h.dealtToEnemy*.35,'light');
    }
    if (path.length===1) return;
    c.relayUsed=true;
    cue(c,'relay',path[0],path.slice(1));
}

function ember(c,h,skill) {
    const now=c.deps.getCombatTime(),enemy=h.targetEnemy;
    if (skill.targetMode!=='whirl') {
        if (h.hitElement==='fire') {
            const guard=c.owner.relicGuard ??= {};
            markEmber(c,guard,enemy,now);
        }
        return;
    }
    const cell=c.owner.relicGuard?.ember;
    if (!cell || !(cell.until>now && cell.until<=now+3000)) return;
    if (!(Math.max(Math.abs(cell.gx-enemy.gx),Math.abs(cell.gy-enemy.gy))<=1)) return;
    cell.until=0;
    delete c.owner.relicGuard.ember;
    blast(c,enemy,h.dealtToEnemy*.6,'whorl');
}

function markEmber(c,guard,enemy,now) {
    if (guard.ember) guard.ember.until=0;
    guard.ember={...position(enemy),until:now+3000};
    if (!c.owner.isBackgroundCalculation) c.deps.addBattleFx('emberCell',{origin:guard.ember,duration:3000});
}

function settleWounds(c,h,r,skill) {
    if (r.combust && h.hitElement==='fire') cashDot(c,h.targetEnemy,'poison');
    if (r.harvest && h.hitElement==='phys' && skill.mainCooldownMs>0) cashDot(c,h.targetEnemy,'bleed');
}

export function reactToContact(c,h) {
    const {skillReactions:r,sSkill:skill}=c.pStats;
    if (r.whorl) ember(c,h,skill);
    if (r.shatter && skill.basicSkill?.family==='greatsword') shatter(c,h);
    settleWounds(c,h,r,skill);
    if (r.relay && skill.tags?.includes('projectile')) relay(c,h);
}
