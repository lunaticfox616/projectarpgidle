import { readyUnique, incidentDistance, woundCompanion } from '../common/unique-formation.mjs';

function soften(e,n) {
    if(!(e.incidentShell>0))return n;
    e.incidentShell--;
    if(!e.incidentShell && e.encounterLaw==='fossil')e.attackTimer=0;
    return Math.max(1,Math.floor(n*(e.encounterLaw==='nest' ? .4 : .5)));
}

function duel(e,n) {
    if(e.incidentHits===1){readyUnique(e);return Math.max(1,Math.floor(n*.25));}
    return e.incidentHits===2?n*2:n;
}

function endure(e,n) {
    const left=e.hp+(e.energyShield || 0);
    if(e.incidentSpent || n<left)return n;
    e.incidentSpent=true;
    readyUnique(e);
    return left-1;
}

const impact = {
    nest:soften, trials:soften, fossil:soften, duel, beyond:endure,
    forge:(e,n)=>e.encounterSize===1 && e.incidentHits%3===0?n+Math.ceil(.2*e.maxHp):n,
    memoryDungeon:(e,n)=>e.incidentHits===3?n+(e.firstWound || 0):n,
    ringRoute:(e,n)=>e.incidentHits>3?Math.ceil(n*1.4):n,
    emberField:(e,n)=>e.lastEmber && e.incidentHits===3?n+Math.ceil(e.maxHp*.45):n
};

export function uniqueDamage(e,n,delivery='hit') {
    // Forge counts strikes. Other laws (e.g. the nest's six layers) count damage instances.
    if(e.encounterLaw==='forge' && delivery==='dot')return n;
    e.incidentHits=(e.incidentHits || 0)+1;
    return impact[e.encounterLaw]?.(e,n) ?? n;
}

// A sleeping half of a pack still participates. Linked damage never chains, rolls loot or kills.
function peers(owner,e) {
    if(!e.explorationPack || !owner)return [];
    const active=owner.enemies.filter(a=>a!==e && a.hp>0 && a.explorationPack===e.explorationPack);
    const pack=owner.actExploration?.packs.find(p=>p.key===e.explorationPack);
    if(pack)active.push(...pack.waiting.filter(a=>a!==e && a.hp>0));
    return active;
}

function rewind(e) {
    if(e.incidentSpent || e.hp<=0 || e.hp>e.maxHp*.5)return;
    e.incidentSpent=true;
    e.hp=Math.ceil(e.maxHp*.75);
    e.attackTimer=0;
}

function meteor(e,owner) {
    if(e.incidentSpent || !e.encounterBearer || e.hp>e.maxHp*.5)return;
    e.incidentSpent=true;
    for(const a of peers(owner,e))if(incidentDistance(a,e)<=3)woundCompanion(a,.4*a.maxHp);
}

function convergence(e) {
    if(e.guardianForm===1 && e.incidentHits<=5)e.attackSpeedVar=(e.attackSpeedVar || 1)*1.1;
    if(e.guardianForm===2)rewind(e);
}

function undertow(e) {
    if(e.incidentHits%6===3)readyUnique(e);
    if(e.incidentHits%6===0)e.attackTimer=0;
}

function onShatter(e,owner) {
    if(e.incidentSpent)return;
    e.incidentSpent=true;
    if(e.encounterLaw==='sky')readyUnique(e);
    if(!e.encounterBearer)return;
    if(e.encounterLaw==='raid')peers(owner,e).forEach(readyUnique);
    if(e.encounterLaw==='underworld')peers(owner,e).forEach(a=>{a.energyShield=0;});
}

function wake(e,owner) {
    if(e.encounterBearer && e.incidentHits===1){
        readyUnique(e);
        peers(owner,e).forEach(readyUnique);
    }
}

const wounds = {
    sleep:wake, timerift:rewind, meteor, convergence, ocean:undertow,
    memoryDungeon:(e,o,n)=>{if(e.incidentHits===1)e.firstWound=n;},
    mirror:(e,o,n)=>woundCompanion(peers(o,e)[0],n*.5),
    breach:(e,o,n)=>{if(e.encounterBearer)woundCompanion(peers(o,e).find(a=>a.encounterBearer),n*.4);},
    colony:(e,o,n)=>{if(!e.encounterBearer)woundCompanion(peers(o,e).find(a=>a.encounterBearer),n*.45);},
    chaosRealm:(e,o,n)=>{
        if(e.incidentHits%4===0)for(const a of peers(o,e))if(incidentDistance(a,e)<=3)woundCompanion(a,n*.6);
    }
};

export function uniqueWound(e,owner,dealt,shield) {
    if(shield>0 && !e.energyShield && ['sky','raid','underworld'].includes(e.encounterLaw))onShatter(e,owner);
    wounds[e.encounterLaw]?.(e,owner,dealt);
}
