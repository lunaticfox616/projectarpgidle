import { uniqueLoss } from './unique-formation.mjs';
// Applied once to a group, after its members and any reinforcements have been separated.
function life(enemy,scale) {
    enemy.maxHp=Math.ceil(enemy.maxHp*scale);
    enemy.hp=Math.ceil(enemy.hp*scale);
}

function fortify(enemy) {
    life(enemy,1.35);
    enemy.attackSpeedVar*=.85;
    enemy.damageMul*=1.24;
}

function lone(enemy) {
    enemy.damageMul*=1.25;
    enemy.attackSpeedVar*=1.2;
}

const opening={
    ward:(e,i)=>{ if(!i)life(e,1.45); },
    moult:e=>life(e,1.2),
    aim:(e,i)=>{ if(i){e.attackTimer=.75;e.damageMul*=1.18;} },
    twin:(e,i,group)=>{ if(i%2){e.attackSpeedVar=group[i-1].attackSpeedVar;e.damageMul*=1.25;} },
    glass:e=>{e.damageMul*=1.22;},
    smith:(e,i)=>{if(!i)fortify(e);},
    dream:e=>{e.attackTimer=0;},
    rushdown:e=>{life(e,.88);e.attackTimer=.7;e.attackSpeedVar*=1.22;},
    wander:(e,i)=>{if(i)life(e,1.15);else e.attackSpeedVar*=1.25;},
    survivor:(e,i,group)=>{if(group.length===1)lone(e);},
    orbit:(e,i)=>{if(i%2)e.attackSpeedVar*=1.28;else life(e,1.28);},
    pressure:e=>life(e,1.3),
    regrowth:e=>{e.regenRate+=.01;},
    bait:(e,i)=>{if(!i)life(e,.7);},
    riposte:e=>{life(e,1.2);e.attackTimer=0;e.damageMul*=1.23;}
};

export function applyEncounterTraits(enemy,roll,index,group) {
    // A bell may pull an already rolled pack in parts. Keep its original formation.
    enemy.encounterRank??=index;
    enemy.encounterSize??=group.length;
    for (const key of roll.effects) opening[key]?.(enemy,index,group);
}

function heal(e,rate) {
    e.hp=Math.min(e.maxHp,e.hp+Math.ceil(e.maxHp*rate));
}

function prime(e) {
    e.attackTimer=Math.max(e.attackTimer,1);
}

function shatter(e,rate) {
    e.hp=Math.max(1,e.hp-Math.ceil(e.hp*rate));
}

export function lastHoard(e) {
    heal(e,.25);
    e.equipmentDropMul*=1.3;
}

function quicken(e) {
    e.attackTimer=Math.min(1,e.attackTimer+.35);
}

// Triggered only on an authoritative death. No scans during idle frames or while the player is elsewhere.
const response={
    ward:(e,c)=>{if(c.leader)e.damageMul*=.8;},
    hoard:(e,c)=>{if(c.last)lastHoard(e);},
    brood:(e,c)=>{if(c.leader)prime(e);},
    moult:e=>{shatter(e,.1);e.attackSpeedVar*=1.15;},
    pincer:(e,c)=>{if(c.distance>3)prime(e);},
    glass:(e,c)=>{if(c.distance<=2)shatter(e,.18);},
    heat:(e,c)=>{if(c.distance<=2)e.damageMul*=1.14;},
    dirge:e=>{if(e.encounterRank===0){heal(e,.15);e.damageMul*=1.1;}},
    toll:quicken,
    dream:e=>{e.damageMul*=1.12;},
    survivor:(e,c)=>{if(c.last)lone(e);},
    siphon:(e,c)=>{if(c.distance<=2)heal(e,.14);},
    tide:(e,c)=>{if(c.distance>2)e.attackSpeedVar*=1.2;else e.attackTimer=0;},
    pressure:(e,c)=>{if(c.first)e.attackSpeedVar*=1.15;},
    relay:(e,c)=>{if(c.next){prime(e);e.damageMul*=1.18;}},
    rewind:(e,c)=>{if(c.first){heal(e,.3);e.attackTimer=0;}},
    regrowth:e=>{e.regenRate+=.005;},
    bait:(e,c)=>{if(c.leader)e.damageMul*=1.3;}
};

export function encounterLoss(roll,pack,fallen,enemies,includeWaiting=true) {
    if(!roll?.effects || !pack.aliveIds.length)return;
    if(!roll.unique && !roll.effects.length)return;
    const living=enemies.filter(e=>e.hp>0 && e.explorationPack===pack.key);
    if (includeWaiting) living.push(...pack.waiting.filter(e=>e.hp>0));
    if(roll.unique)return uniqueLoss(fallen,living);
    respondToLoss(roll,pack,fallen,living);
}

function respondToLoss(roll,pack,fallen,living) {
    const ranks=living.map(e=>e.encounterRank);
    const after=ranks.filter(i=>i>fallen.encounterRank);
    const next=Math.min(...(after.length ? after : ranks));
    for(const target of living) {
        const context={leader:fallen.encounterRank===0,last:pack.aliveIds.length===1,
            first:pack.aliveIds.length===fallen.encounterSize-1,next:target.encounterRank===next,
            distance:Math.max(Math.abs(target.gx-fallen.gx),Math.abs(target.gy-fallen.gy))};
        for (const key of roll.effects) response[key]?.(target,context);
    }
}
