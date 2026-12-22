// Only scalar combat state travels with a monster. No pointers between enemies survive a save.
export function uniqueShield(e,amount) {
    const shield=e.energyShield || 0;
    e.energyShield=Math.max(shield,Math.min(e.maxHp,shield+Math.ceil(amount)));
    e.maxEnergyShield=Math.max(e.maxEnergyShield || 0,e.energyShield);
}

export function readyUnique(e) {
    e.attackTimer=Math.max(e.attackTimer || 0,1);
}

// Secondary damage must not bypass the normal kill, loot and pack-clear path.
export function woundCompanion(e,amount) {
    if(e?.hp>0)e.hp=Math.max(1,e.hp-Math.floor(amount));
}

export function incidentDistance(a,b) {
    return Math.max(Math.abs(a.gx-b.gx),Math.abs(a.gy-b.gy));
}

function mark(e) {
    e.encounterBearer=true;
}

function barrier(e) {
    uniqueShield(e,e.maxHp*.35);
}

function guardGroup(group) {
    mark(group[0]);
    group.forEach(barrier);
}

function convergence(group,stage) {
    for(const e of group) {
        e.guardianForm=stage ?? e.encounterRank%3;
        if(e.guardianForm===0)barrier(e);
    }
}

const openings = {
    sealed:g=>{mark(g[0]);g.slice(1).forEach(barrier);},
    nest:g=>{if(g.length===1)g[0].incidentShell=6;},
    ambush:g=>{if(g.length===4)mark(g[0]);},
    sleep:g=>mark(g[0]),
    raid:g=>{mark(g[0]);barrier(g[0]);},
    stray:g=>mark(g.find(e=>e.stray) ?? g[0]),
    hive:g=>mark(g[0]),
    meteor:g=>mark(g[0]),
    breach:g=>{mark(g[0]);mark(g[g.length-1]);},
    underworld:guardGroup,
    colony:g=>mark(g[0]),
    labyrinth:guardGroup,
    sky:g=>g.forEach(barrier),
    convergence,
    fossil:g=>g.forEach(e=>{e.incidentShell=3;}),
    fishing:g=>mark(g[0]),
    battleTrials:g=>mark(g[0]),
    emberField:g=>mark(g[0]),
    sapWound:g=>mark(g[0]),
    nursery:g=>mark(g.reduce((a,b)=>a.maxHp<=b.maxHp?a:b)),
    treasure:g=>{mark(g[0]);uniqueShield(g[0],g[0].maxHp);}
};

export function openUniqueGroup(group,kind,stage) {
    for(const e of group)e.encounterLaw=kind;
    openings[kind]?.(group,stage);
}

function ordered(living,fallen) {
    return living.slice().sort((a,b)=>incidentDistance(a,fallen)-incidentDistance(b,fallen) || a.encounterRank-b.encounterRank);
}

function inherit(foes,dead) {
    if(!dead.encounterBearer)return;
    const next=ordered(foes,dead)[0];
    mark(next);
    barrier(next);
    readyUnique(next);
}

function relay(foes,dead) {
    if(!dead.encounterBearer)return;
    const next=ordered(foes,dead).pop();
    mark(next);
    if(dead.encounterLaw==='stray')next.attackTimer=0;
    else next.energyShield=0;
}

function ambush(foes,dead) {
    if(dead.encounterSize!==4)return;
    if(dead.encounterBearer)return foes.forEach(readyUnique);
    const lead=foes.find(e=>e.encounterBearer);
    if(lead)lead.damageMul=(lead.damageMul || 1)*.8;
}

function sap(foes) {
    const lead=foes.find(e=>e.encounterBearer);
    if(!lead || lead.hp>=lead.maxHp)return;
    woundCompanion(lead,.12*lead.maxHp);
    for(const e of foes)if(e!==lead)e.hp=Math.min(e.maxHp,e.hp+Math.ceil(e.maxHp*.25));
}

function growth(foes) {
    const sprout=foes.find(e=>e.encounterBearer);
    if(!sprout)return;
    const gain=Math.ceil(.2*sprout.maxHp);
    sprout.maxHp+=gain;
    sprout.hp+=gain;
    sprout.incidentGrowth=(sprout.incidentGrowth || 0)+1;
    if(sprout.incidentGrowth===3)readyUnique(sprout);
}

function constellation(foes,dead) {
    const stars=ordered(foes,dead);
    woundCompanion(stars[0],stars[0].hp*.4);
    barrier(stars[stars.length-1]);
}

function hook(foes,dead) {
    if(!dead.encounterBearer)return;
    const next=ordered(foes,dead)[0];
    woundCompanion(next,next.hp*.5);
    next.attackTimer=0;
}

function kindle(foes,dead) {
    if(dead.encounterBearer)mark(ordered(foes,dead)[0]);
    if(foes.length===1){foes[0].lastEmber=true;foes[0].incidentHits=0;}
}

function disarm(guards,fallen) {
    if(!fallen.encounterBearer)return;
    for(const guard of guards) {
        guard.energyShield=0;
        guard.attackTimer=0;
        guard.attackCast=null;
    }
}

const loss = {
    sealed:disarm,
    ambush, stray:relay, labyrinth:relay, hive:inherit, cosmos:constellation, fishing:hook, emberField:kindle,
    sapWound:sap, nursery:growth,
    trials:(g,d)=>{if(g.length===1)g[0].incidentShell=d.encounterSize-1;},
    battleTrials:(g,d)=>{if(d.encounterBearer)guardGroup(g);},
    deepChaos:(g,d)=>uniqueShield(g.reduce((a,b)=>a.hp<=b.hp?a:b),d.maxHp*.4),
    witheredGarden:(g,d)=>g.forEach(e=>{if(incidentDistance(e,d)<=2)woundCompanion(e,e.hp*.3);}),
    treasure:g=>g.forEach(e=>{if(e.encounterBearer)e.energyShield=Math.floor(e.energyShield/2);}),
    redAltar:g=>g.forEach(e=>{readyUnique(e);woundCompanion(e,e.hp*.15);}),
    blueAltar:g=>g.forEach(e=>{uniqueShield(e,.4*e.maxHp*Math.max(0,Math.min(e.attackTimer || 0,1)));e.attackTimer=0;})
};

export function uniqueLoss(fallen,living) {
    if(living.length)loss[fallen.encounterLaw]?.(living,fallen);
}
