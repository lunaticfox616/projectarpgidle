// Only positive direct hits count. Damage from ailments, summoned allies and linked enemies never advances a cycle.
// A target owns its counters. All keys are optional primitives so old saves start at the first hit.
function cadence(enemy,key,period,pct) {
    enemy[key]=((enemy[key] || 0)+1)%period;
    return enemy[key]===0?pct:0;
}

function alternate(enemy,key,value,pct) {
    const old=enemy[key];
    enemy[key]=value;
    return old!==undefined && old!==value?pct:0;
}

function distance(c, enemy) {
    return c.deps.getGridUnitDistance(c.owner.gridPlayer, enemy);
}

function chorus(enemy,c,h) {
    const element={fire:1,cold:2,light:4}[h.hitElement];
    if(!element)return 0;
    enemy.relicElements=(enemy.relicElements || 0)|element;
    if(enemy.relicElements!==7)return 0;
    enemy.relicElements=0;
    return 90;
}

function memory(enemy,c,h) {
    if(enemy.relicMemoryDone)return 0;
    if(!enemy.relicMemory)enemy.relicMemory=h.dmg;
    else if(!enemy.relicMemoryReady)enemy.relicMemoryReady=true;
    else {
        enemy.relicMemoryDone=true;
        return Math.floor(enemy.relicMemory*.6);
    }
    return 0;
}

function outnumbered(owner,limit) {
    let n=0;
    for(const enemy of owner.enemies)if(enemy.hp>0 && ++n>=limit)return true;
    return false;
}

function etiquette(enemy) {
    const turns=enemy.relicDuel || 0;
    if(turns>=2)return 0;
    enemy.relicDuel=turns+1;
    return turns===0?-40:110;
}

const powers={
    sealed:e=>e.energyShield>0?45:0,
    ambush:e=>e.hp>=e.maxHp?35:0,
    mirror:(e,c,h)=>alternate(e,'relicCrit',!!h.hitCrit,30),
    forge:e=>cadence(e,'relicForge',3,66),
    bell:e=>cadence(e,'relicBell',13,600),
    sleep:e=>e.attackCast?38:0,
    stray:e=>e.relicMarked ? 65 : 0,
    battleTrials:(e,c)=>c.owner.relicGuard?.bannerUntil > c.deps.getCombatTime() ? 25 : 0,
    emberField:e=>e.relicEmber ? 50 : 0,
    convergence:chorus,
    colony:(e,c)=>c.owner.summons?.some(s=>s && !s.alive && s.hp<=0)?26:0,
    labyrinth:(e,c)=>distance(c,e)>=4?24:0,
    cosmos:(e,c)=>alternate(e,'relicNear',distance(c,e)<=1,50),
    trials:(e,c)=>outnumbered(c.owner,2)?0:18,
    memoryDungeon:memory,
    ringRoute:e=>{
        const count=e.relicRings || 0;
        e.relicRings=Math.min(7,count+1);
        return count*3;
    },
    fishing:(e,c)=>distance(c,e)===3?36:0,
    duel:etiquette,
    deepChaos:(e,c,h)=>h.hitElement==='chaos'?4*Math.floor(10*(e.maxHp-e.hp)/e.maxHp):0,
    treasure:e=>e.isElite && e.hp*2<=e.maxHp?42:0,
    redAltar:(e,c)=>c.owner.playerHp*2<=c.pStats.maxHp?28:0,
    blueAltar:e=>e.attackTimer>=.5?24:0,
    raid:(e,c)=>{ c.relicRaid ??= outnumbered(c.owner,4); return 0; }
};

function armamentDamage(c, h) {
    const relics = c.pStats.incidentRelics;
    let extra = 0;
    if (relics.underworld && distance(c, h.targetEnemy) <= 1) {
        const ratio = h.targetEnemy.energyShield > 0 ? .12 : .06;
        extra = Math.floor(Math.min(h.dmg * .4, c.pStats.armor * ratio));
    }
    if (relics.fossil && c.owner.relicGuard?.slam > 0) {
        extra += Math.min(h.dmg, c.owner.relicGuard.slam);
        c.owner.relicGuard.slam = 0;
    }
    return extra;
}

// Multiple items add their hit modifiers before rounding. Opposite-ring copies do not double count.
export function incidentStrike(c,h) {
    let bonus=0,echo=0;
    for(const key of c.pStats.incidentStrikes) {
        const value=powers[key]?.(h.targetEnemy,c,h) ?? 0;
        if (key==='bell' && value) h.requiem=true;
        if(key==='memoryDungeon')echo=value;
        else bonus+=value;
    }
    echo += armamentDamage(c, h);
    h.dmg=Math.max(1,Math.floor(h.dmg*(100+bonus)/100)+echo);
}

export function addIncidentStrike(result,key) {
    if(!Object.hasOwn(powers,key) && key !== 'underworld' && key !== 'fossil')return;
    const applied=result.incidentStrikes ??= [];
    if(!applied.includes(key))applied.push(key);
}
