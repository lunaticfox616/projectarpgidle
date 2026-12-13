import { active, cue, secondary } from './skill-reactions.mjs';
import { relicTargets } from './incident-after-hit.mjs';
import { hitGetEnemyDamageAilmentDps } from './ailment-dot-damage.mjs';
import {
    state, normal, powerful, alone, life, shield, nurse, healCompanion,
    once, cycle, ready, cleanseWhenReady
} from './gear-combo-tools.mjs';

const elements=['fire','cold','light'];
const effects={fire:'combust',cold:'shatter',light:'relay',phys:'harvest',chaos:'whorl'};
const distance=x=>x.c.deps.getGridUnitDistance(x.c.owner.gridPlayer,x.e);
const nearby=(x,limit,radius,farthest=false)=>relicTargets(x.c,x.e,limit,radius,farthest);
const echo=(x,pct,element)=>pulse(x,[x.e],x.damage*pct,element);
const arc=(x,pct,element,n,radius)=>pulse(x,nearby(x,n,radius),x.damage*pct,element);
const farArc=(x,pct,element,radius)=>pulse(x,nearby(x,1,radius,true),x.damage*pct,element);

// These are echoes of settled damage. They go through the resource/death pipeline but never
// trigger another on-hit chain. Many simultaneous procs share a single visual cue per cast.
function pulse(x,targets,amount,element) {
    if (!(amount>=1) || !targets.some(e=>e.hp>0)) return;
    for (const target of targets) secondary(x.c,target,amount,element);
    if (!x.c.owner.isBackgroundCalculation && once(x.c,'gearCue'))
        cue(x.c,effects[element] || 'whorl',x.e,targets);
}

function spend(x,id,pct,element,spread) {
    if (!x.state[id]) return;
    x.state[id]=false;
    if (!spread) return echo(x,pct,element);
    const [n,radius,farthest]=spread;
    pulse(x,nearby(x,n,radius,farthest),x.damage*pct,element);
}

function charge(x,id,n) {
    if (x.basic) x.state[id]=Math.min(n,(x.state[id] || 0)+1);
    if (!x.main || x.state[id]!==n) return false;
    x.state[id]=0;
    return true;
}

function trio(x,key) {
    const lists=x.c.gearTrio ??= {};
    const ids=lists[key] ??= [];
    if (ids.length===3 || ids.includes(x.e.id)) return false;
    ids.push(x.e.id);
    return ids.length===3;
}

function constellation(x) {
    if (!trio(x,'stars')) return;
    const first=x.c.owner.enemies.find(e=>e.id===x.c.gearTrio.stars[0]);
    if (first) pulse(x,[first],x.damage*.45,'light');
}

function streak(x,id,length) {
    const record=x.state[id] ??= {id:x.e.id,count:0};
    if (record.id!==x.e.id) {
        record.id=x.e.id;
        record.count=0;
    }
    record.count=(record.count+1)%length;
    return record.count===0;
}

function crossRange(x) {
    const d=distance(x);
    if (d>=4 && Number.isFinite(d) && x.projectile) x.e.gearArrow ??= x.damage;
    if (d>2 || !x.e.gearArrow) return;
    pulse(x,[x.e],x.e.gearArrow*.3,'phys');
    delete x.e.gearArrow;
}

function returnCut(x) {
    const id=x.state.hound;
    x.state.hound=x.e.id;
    if (id==null || id===x.e.id) return;
    const last=x.c.owner.enemies.find(e=>e.id===id && e.hp>0);
    if (last && active(last,'bleed')) pulse(x,[last],x.damage*.35,'phys');
}

function hexes(x,e=x.e) {
    const rows=x.c.owner.enemyConditionDebuffs?.[e.id];
    return rows?.filter(row=>row.name?.startsWith('talisman:') && row.expiresAt>x.now);
}

const hex=(x,e=x.e)=>hexes(x,e)?.length>0;

function extendHex(x) {
    for (const row of hexes(x) || []) {
        if (row.expiresAt===Number.MAX_SAFE_INTEGER || !once(row,'sage')) continue;
        row.expiresAt+=1000;
        row.durationMs+=1000;
    }
}

function lateHex(x) {
    for (const row of hexes(x) || []) {
        if (row.expiresAt-x.now<=2000 && once(row,'eternity')) echo(x,.45,'chaos');
    }
}

function manual(x) {
    if (x.main && hex(x)) x.state.manual=2;
    if (!x.basic || !x.state.manual) return;
    x.state.manual--;
    echo(x,.2,'chaos');
}

function linkHex(x) {
    const others=nearby(x,Infinity,3).filter(e=>hex(x,e)).slice(0,2);
    pulse(x,others,x.damage*.4,'chaos');
}

function extend(x,kind,seconds,key) {
    const ail=x.has(kind);
    if (ail && once(ail,key)) ail.time+=seconds;
}

function shockedNeighbors(x) {
    return nearby(x,Infinity,2).filter(e=>active(e,'shock')).slice(0,2);
}

function chainShock(x) {
    pulse(x,shockedNeighbors(x),x.damage*.35,'light');
}

function nova(x) {
    pulse(x,[x.e,...nearby(x,2,1)],x.damage*.35,'light');
}

function conducting(x) {
    if (!x.has('shock') || !shockedNeighbors(x).length) return;
    if (ready(x.c,'censer',2000)) shield(x.c,.03);
}

function breaker(x) {
    if (x.basic && x.broke) x.state.breaker=true;
    if (x.main) spend(x,'breaker',.55,x.element);
}

function promise(x) {
    if (x.basic) spend(x,'promise',1,x.element,[3,2]);
    if (x.killed && (x.e.elite || x.e.isElite)) x.state.promise=true;
}

function spectrum(x) {
    if (!elements.includes(x.element)) return;
    const set=x.state.spectrum ??= [];
    if (!set.includes(x.element)) set.push(x.element);
    if (set.length<3) return;
    set.length=0;
    for (const el of elements) echo(x,.8/3,el);
}

function seed(x) {
    if (x.basic && !x.killed) x.e.gearSeed=true;
    if (!x.main || !x.e.gearSeed || !once(x.c,'gardener')) return;
    x.e.gearSeed=false;
    life(x.c,.04);
}

function rallyMinions(owner) {
    for (const s of owner.summons || []) if (s.alive && s.hp>0) healCompanion(s,.15);
}

function temper(x) {
    const prior=x.e.gearTemper;
    x.e.gearTemper=x.element;
    if (prior==='fire' && x.element==='cold' || prior==='cold' && x.element==='fire')
        if (x.has('ignite')) echo(x,.2,'fire');
}

function harmony(c) {
    life(c,.02);
    shield(c,.02);
}

function royalCut(x) {
    if (!x.e.isBoss || x.killed) return;
    if (x.e.hp+x.damage>=x.e.maxHp*.5 && once(x.e,'kingsbane')) x.e.gearCut=x.damage*.3;
    if (!x.e.gearCut || x.e.hp>=x.e.maxHp*.5) return;
    pulse(x,[x.e],x.e.gearCut,'phys');
    x.e.gearCut=0;
}

function serpent(x) {
    if (!x.has('bleed') || !x.has('poison') || !once(x.e,'serpent')) return;
    x.has('bleed').time++;
    x.has('poison').time++;
}

function loneCrown(x) {
    if (x.c.owner.summons?.some(s=>s.alive && s.hp>0)) return;
    if (x.basic && x.crit) x.state.crown ??= x.damage*.4;
    if (!x.main || !x.state.crown) return;
    pulse(x,[x.e],x.state.crown,'phys');
    delete x.state.crown;
}

function poisonCount(enemy) {
    let count=0;
    for (const a of enemy.ailments || []) {
        if (a.type==='poison' && a.time>0) count+=Math.max(1,a.stacks || 1);
    }
    return Math.min(count,4);
}

function poisonBurst(x) {
    const stacks=poisonCount(x.e);
    if (stacks) arc(x,stacks*.15,'chaos',2,2);
}

function movePoison(x) {
    const ail=x.has('poison');
    if (!ail) return;
    const [other]=nearby(x,1,2);
    if (!other) return;
    const raw=hitGetEnemyDamageAilmentDps(x.c,ail,x.c.pStats)*Math.min(1,ail.time);
    const res=x.c.deps.getEffectiveEnemyMitigation('chaos',x.c.zoneTier,other,x.c.pStats);
    pulse(x,[other],raw*Math.max(0,1-res/100)*x.c.deps.loopMutation.takenMul(other,'chaos'),'chaos');
}

function sting(x) {
    if (x.main && poisonCount(x.e)>=3 && ready(x.c,'queenSting',3000,x.e)) echo(x,.3,'chaos');
}

function burningCrowd(x) {
    let total=0;
    for (const e of x.c.owner.enemies) {
        if ((e.hp>0 || e===x.e) && active(e,'ignite') && ++total===3) return true;
    }
    return false;
}

function landing(x) {
    if (x.main && x.killed) x.state.landing ??= x.damage*.15;
    if (!x.basic || !x.state.landing) return;
    pulse(x,[x.e],x.state.landing,x.element);
    delete x.state.landing;
}

function archive(x) {
    if (!elements.includes(x.element)) return;
    if (x.basic) x.state.library=x.element;
    if (!x.main || !x.state.library || x.state.library===x.element) return;
    echo(x,.25,x.state.library);
    delete x.state.library;
}

function hourglass(x) {
    if (x.main) x.e.gearSand={at:x.now,damage:x.damage,element:x.element};
    const sand=x.e.gearSand;
    if (!sand || !x.basic || x.now<sand.at || x.now>sand.at+2000) return;
    pulse(x,[x.e],sand.damage*.15,sand.element);
    delete x.e.gearSand;
}

function prolongPoison(x) {
    const ail=x.e.ailments.find(row=>row.type==='poison' && row.time>0 && !row.gearHorn);
    if (!ail) return;
    ail.gearHorn=true;
    ail.time++;
}

function runeHeart(x) {
    if (x.main && x.crit) x.state.runeHeart=true;
    if (!x.basic || !x.state.runeHeart) return;
    shield(x.c,.06);
    x.state.runeHeart=false;
}

function resonant(x) {
    if (!x.main && !x.basic) return;
    const prev=x.e.gearResonance;
    if (prev && prev.main!==x.main) pulse(x,[x.e],prev.damage*.1,prev.element);
    x.e.gearResonance={main:x.main,damage:x.damage,element:x.element};
}

function balance(x) {
    const last=x.state.balance;
    x.state.balance=x.element;
    if (!elements.includes(last) || !elements.includes(x.element) || last===x.element) return;
    cleanseWhenReady(x.c,'balance',3000,['ignite','chill','freeze','shock']);
}

function loneHunt(x) {
    if (x.crit || !alone(x.c,x.e)) {
        x.e.gearHunt=0;
        return;
    }
    x.e.gearHunt=((x.e.gearHunt || 0)+1)%3;
    if (x.e.gearHunt===0) echo(x,.5,'phys');
}

function growth(x) {
    if (normal(x.e)) {
        if (x.killed) x.state.growth=Math.min(5,(x.state.growth || 0)+1);
        return;
    }
    if (!x.state.growth) return;
    echo(x,x.state.growth*.1,x.element);
    x.state.growth=0;
}

function lantern(x) {
    if (normal(x.e) && x.crit) x.state.lantern=true;
    if (x.e.isElite || x.e.elite) spend(x,'lantern',.35,'fire');
}

function awaken(x) {
    const ids=x.state.awakened ??= [];
    if (x.basic && !x.killed && ids.length<3 && !ids.includes(x.e.id)) ids.push(x.e.id);
    if (!x.main || ids.length<3) return;
    const targets=x.c.owner.enemies.filter(e=>e.hp>0 && ids.includes(e.id));
    pulse(x,targets,x.damage*.2,x.element);
    ids.length=0;
}

function spring(x) {
    const full=x.c.owner.playerHp>=x.c.deps.getPlayerRecoveryHpCap(x.c.pStats);
    if (full && x.basic) x.state.spring=Math.min(3,(x.state.spring || 0)+1);
    if (full || x.state.spring!==3) return;
    life(x.c,.04);
    x.state.spring=0;
}

function venomTrail(x) {
    const mark=x.state.venomTrail;
    if (mark && x.e.id!==mark.id && mark.count) echo(x,.08*mark.count,'chaos');
    x.state.venomTrail={id:x.e.id,count:poisonCount(x.e)};
}

function charged(x) {
    if (x.main && x.has('shock')) x.state.charged=true;
    if (x.basic) spend(x,'charged',.45,'light',[3,2]);
}

function triggerBigBang(x) {
    if (alone(x.c,x.e)) echo(x,.4,'fire');
    else arc(x,.8,'fire',6,4);
}

function orbit(x) {
    if (!alone(x.c,x.e)) return;
    const d=distance(x);
    if (Number.isFinite(d) && d>=3) x.e.gearOrbit=true;
    if (!x.e.gearOrbit || d>1 || !ready(x.c,'orbit',5000)) return;
    x.e.gearOrbit=false;
    life(x.c,.05);
    shield(x.c,.05);
}

function firstLight(x) {
    if (!x.e.isBoss) return;
    if (x.basic && once(x.e,'firstLight')) x.e.gearFirstLight=x.damage;
    if (!x.main || !x.e.gearFirstLight) return;
    pulse(x,[x.e],x.e.gearFirstLight,'light');
    delete x.e.gearFirstLight;
}

const strikes={
    riposte: x => spend(x,'riposte',.4,'phys'),
    fold: x => x.main && spend(x,'fold',.45,'phys',[2,2]),
    whiteThorn: x => spend(x,'whiteThorn',.3,'phys',[3,2]),
    dawn: x => charge(x,'dawn',3) && shield(x.c,.08),
    ironFace: x => x.element==='phys' && x.has('bleed') && ready(x.c,'ironFace',2000) && life(x.c,.02),
    starCluster: x => constellation(x),
    hiddenKnife: x => x.basic && streak(x,'hiddenKnife',3) && echo(x,.4,'phys'),
    static: x => x.killed && x.has('shock') && arc(x,.4,'light',2,3),
    thunder: x => x.crit && x.has('shock') && farArc(x,.5,'light',3),
    pilgrim: x => x.killed && normal(x.e) && cycle(x.state,'pilgrim',3) && life(x.c,.03),
    marksman: x => crossRange(x),
    sunfire: x => x.basic && x.has('ignite') && cycle(x.e,'sunfire',2) && arc(x,.4,'fire',3,1),
    commander: x => x.main && once(x.c,'commander') && nurse(x.c.owner,null,.12),
    hound: x => returnCut(x),
    sage: x => extendHex(x),
    fireLord: x => x.crit && x.element==='fire' && extend(x,'ignite',.5,'fireLord'),
    stormBlade: x => x.has('shock') && distance(x)<=1 && chainShock(x),
    taintedHeart: x => x.killed && x.element==='chaos' && poisonBurst(x),
    breaker,
    promise,
    skyfall: x => x.has('shock') && cycle(x.e,'skyfall',3) && nova(x),
    stellar: x => spectrum(x),
    eternity: x => lateHex(x),
    drift: x => x.has('poison') && distance(x)>=3 && once(x.e,'drift') && extend(x,'poison',1,'drift'),
    manual,
    horizon: x => x.main && once(x.c,'horizon') && distance(x)>=4 && arc(x,.6,'chaos',1,Infinity),
    gardener: x => seed(x),
    sacredFire: x => x.main && x.killed && x.has('ignite') && rallyMinions(x.c.owner),
    keyring: x => x.broke && farArc(x,.7,x.element,3),
    flask: x => temper(x),
    censer: x => conducting(x),
    choir: x => trio(x,'choir') && ready(x.c,'choir',2000) && harmony(x.c),
    kingsbane: x => royalCut(x),
    gale: x => x.basic && x.killed && arc(x,.5,'phys',1,2),
    sap: x => x.killed && (x.has('bleed') || x.has('poison')) && ready(x.c,'sap',1000) && life(x.c,.02),
    serpent,
    emptyThrone: x => loneCrown(x),
    mead: x => x.killed && movePoison(x),
    queenSting: x => sting(x),
    incense: x => x.main && once(x.c,'incense') && burningCrowd(x) && arc(x,.5,'fire',4,2),
    landing,
    challenger: x => x.e.isBoss && charge(x,'challenger',3) && echo(x,.30,x.element),
    glass: x => x.broke && hex(x) && arc(x,.6,x.element,3,3),
    watch: x => x.projectile && spend(x,'watch',.45,x.element,[1,4,true]),
    library: x => archive(x),
    hourglass,
    rupture: x => x.killed && x.crit && x.has('bleed') && arc(x,.55,'phys',3,2),
    horn: x => x.basic && powerful(x.e) && x.has('poison') && cycle(x.e,'horn',4) && prolongPoison(x),
    runeHeart,
    resonant,
    balance,
    echoOrb: x => x.basic && hex(x) && linkHex(x),
    loneHunt,
    growth,
    lookout: x => x.e.isBoss && x.e.attackTimer>=.5 && ready(x.c,'lookout',4000) && shield(x.c,.05),
    lantern,
    awakened: x => awaken(x),
    spring,
    venomTrail,
    charged,
    verdict: x => x.main && hex(x) && x.e.ailments?.some(a=>a.time>0) && once(x.e,'verdict') && echo(x,.55,'chaos'),
    bigBang: x => x.main && x.e.isBoss && once(x.e,'bigBang') && triggerBigBang(x),
    orbit,
    firstLight,
};

export function gearContact(c,h,keys) {
    const e=h.targetEnemy, skill=c.pStats.sSkill;
    const x={
        c,e,damage:h.dealtToEnemy,crit:h.hitCrit,element:h.hitElement,
        state:state(c),now:c.deps.getCombatTime(),has:kind=>active(e,kind),
        basic:!!skill.basicSkill,main:skill.mainCooldownMs>0,projectile:skill.tags?.includes('projectile'),
        killed:e.hp<=0,broke:h.relicShield>0 && !(e.energyShield>0)
    };
    for (const id of keys) strikes[id](x);
}
