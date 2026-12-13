import { state, alone, powerful, normal, life, shield, cycle, once, ready, removeFirst, cleanseWhenReady } from './gear-combo-tools.mjs';
import { restoreRelicShield } from './incident-guard.mjs';

const cleanse=c=>removeFirst(c,['ignite','bleed','poison']);

function relieve(c) {
    cleanse(c);
    life(c,.03);
}

function bandage(c) {
    const g=state(c);
    if (!(g.wound>0)) return;
    c.deps.addPlayerRecoupInstance(g.wound*.3,2);
    g.wound=0;
}

function crowded(c) {
    let count=0;
    for (const enemy of c.owner.enemies) if (enemy.hp>0 && ++count===3) return true;
    return false;
}

function threeSources(x) {
    const ids=x.state.sources ??= [];
    if (!ids.includes(x.enemy.id)) ids.push(x.enemy.id);
    if (ids.length<3) return false;
    ids.length=0;
    return true;
}

function purgeVenom(x) {
    x.c.owner.playerAilments=x.c.owner.playerAilments.filter(a=>a.type!=='poison');
    x.c.deps.addPlayerRecoupInstance(x.absorbed*.2,3);
}

function thaw(c) {
    removeFirst(c,['chill']);
    life(c,.02);
}

function triggerWhiteHeart(c) {
    removeFirst(c,['bleed']);
    shield(c,.15);
}

function interrupt(enemy) {
    if (!enemy.attackCast) enemy.attackTimer=0;
}

function slow(enemy) {
    if (!enemy.attackCast) enemy.attackTimer=(enemy.attackTimer || 0)*.5;
}

function triggerEarthVein(x) {
    const g=x.state;
    g.earthLoss=(g.earthLoss || 0)+x.loss;
    if (!cycle(g,'earthVein',5)) return;
    x.c.deps.addPlayerRecoupInstance(g.earthLoss*.15,3);
    g.earthLoss=0;
}

function triggerDeepCore(c) {
    const types=['ignite','shock','chill'];
    const count=types.filter(t=>c.owner.playerAilments.some(a=>a.type===t && a.time>0)).length;
    if (count<2 || !ready(c,'deepCore',6000)) return;
    c.owner.playerAilments=c.owner.playerAilments.filter(a=>!types.includes(a.type));
}

function dam(x) {
    if (x.loss) x.state.dry=0;
    else if (x.absorbed && cycleDam(x.state)) shield(x.c,.08);
}

function cycleDam(g) {
    g.dry=((g.dry || 0)+1)%3;
    return g.dry===0;
}

const avoidance={
    bandage,
    wardWall: c => cycle(state(c),'wardWall',3) ? life(c,.04) : shield(c,.02),
    sidestep: c => ready(c,'sidestep',3000) && (removeFirst(c,['bleed']) || shield(c,.03)),
    shadowSlip: c => cycle(state(c),'shadowSlip',2) && relieve(c),
};

function primeCounter(c,r,kind) {
    if (kind==='block') {
        if (r.riposte) state(c).riposte=true;
        if (r.whiteThorn) state(c).whiteThorn=true;
    }
    if (kind==='deflect' && r.fold) state(c).fold=true;
    if (kind==='evade' && r.watch) state(c).watch=true;
}

export function onGearAvoid(c,kind) {
    const r=c.pStats.skillReactions;
    if (!r) return;
    primeCounter(c,r,kind);
    if (r[kind]) for (const id of r[kind]) avoidance[id](c);
}

const hurt={
    dent: x => x.loss >= x.stats.maxHp*.15 && x.recoup(.25,3),
    dragonScale: x => x.loss && threeSources(x) && cleanse(x.c),
    votive: x => x.loss && cleanseWhenReady(x,'votive',6000,['ignite','shock','freeze']),
    astral: x => x.broken && purgeVenom(x),
    barbute: x => x.crossed && once(x.state,'barbute') && x.recoupMax(.10,4),
    survivor: x => x.loss && alone(x.c,x.enemy) && cycle(x.enemy,'survivor',3) && life(x.c,.03),
    belfry: x => x.broken && normal(x.enemy) && ready(x.c,'belfry',5000) && interrupt(x.enemy),
    tide: x => x.absorbed && !x.loss && ready(x.c,'tide',3000) && thaw(x.c),
    whiteHeart: x => x.crossed && ready(x.c,'whiteHeart',8000) && triggerWhiteHeart(x.c),
    nameless: x => x.loss && x.enemy.isBoss && once(x.enemy,'nameless') && x.recoup(.5,4),
    daybreak: x => x.loss && cleanseWhenReady(x,'daybreak',5000,['ignite']) && life(x.c,.04),
    aegis: x => x.broken && x.enemy.isBoss && ready(x.c,'aegis',10000) && shield(x.c,.2),
    sacredPlate: x => x.loss && x.enemy.isBoss && cycle(x.enemy,'sacredPlate',4) && relieve(x.c),
    bastion: x => x.loss && crowded(x.c) && x.recoup(.12,2),
    oathkeeper: x => x.broken && ready(x.c,'oathkeeper',8000) && x.recoupMax(.06,3),
    veteran: x => x.loss && x.crit && x.recoup(.30,2),
    gatekeeper: x => x.loss && powerful(x.enemy) && ready(x.c,'gatekeeper',2000) && shield(x.c,.03),
    venomPlate: x => x.loss && cleanseWhenReady(x,'venomPlate',3000,['poison']) && life(x.c,.03),
    earthVein: x => x.loss && triggerEarthVein(x),
    golem: x => x.loss >= x.stats.maxHp*.2 && normal(x.enemy) && interrupt(x.enemy),
    deepCore: x => (x.absorbed || x.loss) && triggerDeepCore(x.c),
    dam,
    radiance: x => x.crossed && ready(x.c,'radiance',6000) && restoreRelicShield(x.c.owner,x.stats,x.c.deps,x.loss*.5),
    corrosion: x => x.broken && cleanse(x.c) && shield(x.c,.12),
    giantHeart: x => x.loss && x.c.owner.playerHp < x.stats.maxHp*.25 && ready(x.c,'giantHeart',15000) && x.recoupMax(.12,6),
    gravity: x => x.loss && crowded(x.c) && normal(x.enemy) && ready(x.c,'gravity',2000) && slow(x.enemy),
    secondHeart: x => x.broken && x.c.owner.playerHp < x.stats.maxHp*.5 && once(x.state,'secondHeart') && shield(x.c,.35),
};

// The hit is settled, with shields and lethal-hit prevention already applied.
// Recoup only life actually lost. A blocked hit can spend a prior wound but cannot create it twice.
function woundContext(c,enemy,h) {
    const before=h.playerResourceBeforeHit-h.beforeEsForCr8;
    const loss=Math.max(0,before-c.owner.playerHp);
    const absorbed=Math.max(0,h.beforeEsForCr8-c.owner.playerEnergyShield);
    if (!loss && !absorbed) return;
    const g=state(c),stats=c.pStats;
    return {
        c,enemy,stats,loss,absorbed,state:g,crit:h.enemyCritDotBonusPct>0,
        crossed:before>=stats.maxHp*.5 && c.owner.playerHp<stats.maxHp*.5,
        broken:absorbed>0 && !c.owner.playerEnergyShield,
        recoup:(pct,seconds)=>c.deps.addPlayerRecoupInstance(loss*pct,seconds),
        recoupMax:(pct,seconds)=>c.deps.addPlayerRecoupInstance(stats.maxHp*pct,seconds)
    };
}

export function afterGearHit(c,enemy,h) {
    const r=c.pStats.skillReactions;
    if (!(r.hurt || r.bandage) || c.owner.playerHp<=0) return;
    const x=woundContext(c,enemy,h);
    if (!x) return;
    if (r.bandage && x.loss) x.state.wound=x.loss;
    if (r.hurt) for (const id of r.hurt) hurt[id](x);
}
