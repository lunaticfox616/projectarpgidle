import { hitGetEnemyDamageAilmentDps } from '../domain/ailment-dot-damage.mjs';
import { active } from '../domain/skill-reactions.mjs';
import { relicTargets } from '../domain/incident-after-hit.mjs';
import { hitCloneEnemyAilmentForSpread, hitMergeEnemyAilment } from './ailment-spread.mjs';

// Each poison dose counts only damage actually paid by that dose. A transferred dose starts
// a new tally. Spending, replacing or cleansing a poison is not a natural expiration.
export function expiredPoison(env,enemy,dose,stats,damage) {
    if(dose.type!=='poison' || !stats.divine?.tide)return damage;
    dose.paidPoison=(dose.paidPoison||0)+damage;
    if(dose.time>0 || enemy.hp<=0)return damage;
    const bonus=Math.floor(dose.paidPoison*stats.divine.tide/100);
    return bonus>0?damage+env.deps.applyDamageToEnemyResource(enemy,bonus,'중독','poison','dot'):damage;
}

function passVenom(env,enemy,stats,count) {
    const target=relicTargets(env,enemy,1,Infinity)[0];
    if(!target)return;
    const doses=enemy.ailments.filter(a=>a.type==='poison' && a.time>0)
        .sort((a,b)=>hitGetEnemyDamageAilmentDps(env,b,stats)-hitGetEnemyDamageAilmentDps(env,a,stats));
    for(const dose of doses.slice(0,Math.floor(count))) {
        const move=hitCloneEnemyAilmentForSpread(env,dose,stats);
        hitMergeEnemyAilment(env,target,move,stats);
    }
}

function* burnRemainder(env,enemy,stats,g) {
    const burn=active(enemy,'ignite');
    if(!burn || enemy.spentPyre)return;
    const amount=hitGetEnemyDamageAilmentDps(env,burn,stats)*burn.time*g.pyre/100;
    const tier=env.deps.getZone(env.owner.currentZoneId).tier;
    const others=relicTargets(env,enemy,Infinity,2);
    if(others.length && !env.owner.isBackgroundCalculation)
        yield {kind:'addBattleFx',args:['skillReaction',{reaction:'combust',origin:{gx:enemy.gx,gy:enemy.gy},
            ends:others.map(e=>({gx:e.gx,gy:e.gy})),duration:340}]};
    for(const other of others) {
        if(other.hp<=0)continue;
        const res=env.deps.getEffectiveEnemyMitigation('fire',tier,other,stats);
        const n=Math.floor(amount*Math.max(0,1-res/100)*env.deps.loopMutation.takenMul(other,'fire'));
        if(n>0)env.deps.applyDamageToEnemyResource(other,n,'봉헌','fire');
        if(other.hp<=0) {
            other.spentPyre=true;
            env.deps.handleEnemyDeath(other,stats);
        }
    }
}

export function* offeringOnDeath(env,enemy,stats) {
    if(!enemy.ailments?.length)return;
    if(stats.divine.venom)passVenom(env,enemy,stats,stats.divine.venom);
    if(stats.divine.pyre)yield* burnRemainder(env,enemy,stats,stats.divine);
}

function replayTarget(env,hit) {
    const living=env.owner.enemies.filter(e=>e.hp>0);
    const first=living.find(e=>e.id===hit.id) || living[0];
    if(!first)return;
    return hit.order===0?first:relicTargets(env,first,hit.order,Infinity)[hit.order-1];
}

export function* echoRecordedHits(env,stats,m) {
    const now=env.deps.getCombatTime();
    const batch=m.echo;
    m.echo=null;
    if(!stats.divine?.reprise)return;
    yield* playBatch(env,stats,m,batch,now);
}

function* playBatch(env,stats,m,batch,now) {
    for(const hit of batch) {
        if(hit.at>now) { (m.echo??=[]).push(hit); continue; }
        const enemy=replayTarget(env,hit);
        if(!enemy || hit.amount<1)continue;
        const damage=env.deps.applyDamageToEnemyResource(enemy,Math.floor(hit.amount),'달의 재현',hit.element);
        if(damage>0 && !env.owner.isBackgroundCalculation)
            yield {kind:'addBattleFx',args:['hit',{enemyId:enemy.id,damage,element:hit.element,color:env.deps.getElementColor(hit.element),duration:210}]};
        if(enemy.hp<=0)env.deps.handleEnemyDeath(enemy,stats);
    }
}
