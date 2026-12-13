import { lessonNames } from '../data/story-materials.mjs';
import { payStoryHunt } from './story-hunt-loot.mjs';
import { incidentTell } from './incident-common.mjs';

function sapTarget(h,alive) {
    if (h.unique) return alive.slice().sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
    if (h.variant===2) return alive.find(e=>e.id!==h.lead && !h.spent.includes(e.id));
    return alive.find(e=>e.id===h.marks[h.step]);
}

function startPulse(h,alive,now) {
    const sky=h.kind==='sky';
    const mark=sky ? alive.find(e=>e.id===h.marks[h.step]) : sapTarget(h,alive);
    h.target=mark?.id ?? null;
    h.since=now;
    const delay=sky ? 3600+(h.board.links.includes('resonance')?1200:0) :
        h.variant===1 ? [2100,3700,2600][h.step] : 3100;
    h.due=now+delay;
    if (mark) mark.storyPriority=h.due;
}

function saveBranch(h,ok) {
    if (!ok && !h.rescued && h.board.links.includes('feed')) ok=h.rescued=true;
    const colors=h.board.cells.filter(Boolean);
    if (h.board.focus && !colors.slice(0,3).includes(h.board.focus)) colors.unshift(h.board.focus);
    if (ok) h.colors.push(colors[h.step%colors.length]);
    return ok;
}

function crackHeart(h,alive) {
    const heart=alive.find(e=>e.id===h.lead);
    if (heart) heart.energyShield=Math.max(0,(heart.energyShield||0)-heart.maxHp*0.12);
}

function feedCollector(h,alive,mark,ok) {
    const receiver=h.unique ? mark : alive.find(e=>e.id===h.lead);
    if (ok && h.unique) crackHeart(h,alive);
    if (!ok && receiver) receiver.hp=Math.min(receiver.maxHp,receiver.hp+receiver.maxHp*0.24);
}

function settlePulse(h,alive,now,ok) {
    const mark=alive.find(e=>e.id===h.target);
    if (mark) delete mark.storyPriority;
    if (h.target!=null) h.spent.push(h.target);
    if (h.kind==='sky') ok=saveBranch(h,ok);
    else feedCollector(h,alive,mark,ok);
    if (ok) { h.saved++; h.returnAt=now; }
    else h.lost++;
    h.step++;
    h.target=null;
    if (h.step<3) startPulse(h,alive,now);
}

function advancePulses(h,alive,now) {
    const ended=h.kind==='sap' && !h.unique && !h.left.includes(h.lead);
    while (h.step<3) {
        const intercepted=ended || h.target==null || !h.left.includes(h.target);
        if (!intercepted && now<h.due) break;
        settlePulse(h,alive,now,intercepted);
    }
}

function birthBarrier(h) {
    return (h.unique?0.45:0.15)+(h.taught?0.15:0);
}

function begin(h,alive,now) {
    h.active=true;
    h.spent=[];
    h.colors=[];
    h.since=now;
    h.due=now+850;
    const lead=alive.find(e=>e.id===h.lead && e.hp>0);
    if (h.kind==='birth') {
        if (!h.casts.length) h.casts.push({ele:'phys',shape:'single',main:false});
        if (lead) {
            lead.storyPriority=now+500;
            h.origin={gx:lead.gx,gy:lead.gy};
            h.barrier=lead.maxHp*birthBarrier(h);
            lead.energyShield=(lead.energyShield||0)+h.barrier;
        }
        return;
    }
    if (lead && h.kind==='sap') {
        if (h.unique) lead.energyShield=(lead.energyShield||0)+lead.maxHp*0.36;
        else lead.hp=Math.max(1,Math.ceil(lead.hp*0.76));
    }
    startPulse(h,alive,now);
}

function tearVeil(h,lead) {
    lead.energyShield=Math.max(0,(lead.energyShield||0)-(h.barrier||0));
    h.barrier=0;
}

// Use the monster's real attack timer, reach, cast lock and zone damage.
function readyImitation(h,lead,now) {
    if (lead.storyCast || lead.attackCast || now<h.due) return;
    if (h.step>=Math.max(h.casts.length,h.variants.length)+(h.taught?1:0)) return;
    const cast=h.casts[h.step%h.casts.length], n=h.variants[h.step%h.variants.length];
    lead.storyCast={...cast,n};
    lead.attackTimer=1;
}

function returnPhantom(env,h,lead,now) {
    if (!h.shell || h.shell.until>now || !h.origin) return;
    h.shell=null;
    const {gx,gy}=h.origin, d=env.deps;
    if (d.canPlaceGridFootprint(d.getGridBlockedCells(lead),gx,gy,d.getGridUnitFootprint(lead))) {
        Object.assign(lead,{gx,gy,gridMoveTimer:0});
    }
}

function tickBirth(env,h,alive,now) {
    const lead=alive.find(e=>e.id===h.lead);
    if (!lead) return;
    resolveLinks(h,lead,now);
    readyImitation(h,lead,now);
    returnPhantom(env,h,lead,now);
    if (now>=h.since+5400 && h.barrier) tearVeil(h,lead);
}

function resolveLinks(h,lead,now) {
    if (h.linkDue && now>=h.linkDue) {
        lead.hp=Math.min(lead.maxHp,lead.hp+lead.maxHp*0.18);
        h.linkDue=0;
    }
    if (h.backAt && now>=h.backAt) { tearVeil(h,lead); h.backAt=0; }
    if (h.unique && lead.hp<=lead.maxHp*0.32 && !h.caught) {
        h.caught=now;
        tearVeil(h,lead);
    }
}

function living(owner,h) {
    return owner.enemies.filter(e=>e.hp>0 && h.left.includes(e.id));
}

export function tickStoryHunt(env) {
    const owner=env.owner,h=owner.actExploration?.storyHunt;
    if (!h || (h.paid && !h.remnant)) return;
    if (h.paid) return wakeRemnant(owner,h);
    const alive=living(owner,h);
    if (!alive.length) return;
    const now=env.deps.getCombatTime();
    if (!h.active) begin(h,alive,now);
    if (h.kind==='birth') tickBirth(env,h,alive,now);
    else advancePulses(h,alive,now);
}

function wakeRemnant(owner,h) {
        const next=owner.enemies.find(e=>e.hp>0 && !e.isBoss && e.explorationPack && e.explorationPack!==h.pack);
        if (next) {
            next.storyRemnant=h.remnant;
            next.energyShield=(next.energyShield||0)+next.maxHp*h.lost*0.1;
            h.remnant=null;
        }
}

export function* killStoryHunt(env,enemy,zone) {
    const h=env.owner.actExploration?.storyHunt;
    if (!h || h.paid || !enemy || !h.left.includes(enemy.id)) return;
    const now=env.deps.getCombatTime(), alive=living(env.owner,h);
    if (!h.active) begin(h,[enemy,...alive],now);
    h.left.splice(h.left.indexOf(enemy.id),1);
    countKill(h,alive,now,enemy);
    if (!h.left.length) yield* finishStoryHunt(env,h,enemy,zone,now);
}

function countKill(h,alive,now,enemy) {
    if (h.kind!=='birth') advancePulses(h,alive,now);
    else if (h.variants.includes(4) && enemy.id!==h.lead) h.linkDue=h.linkDue>now ? 0 : now+1350;
}

function* finishStoryHunt(env,h,enemy,zone,now) {
    h.paid=true;
    h.finish=now;
    if (h.kind==='birth') h.saved=h.casts.length;
    if (h.kind==='sky' && h.lost) h.remnant=h.board.cells.find(Boolean);
    payStoryHunt(env,h,enemy,zone);
    if (env.owner.isBackgroundCalculation) {
        const counts=env.owner.backgroundStoryHunts;
        if (counts) recordHuntResult(counts,h);
        return;
    }
    yield* incidentTell(huntSummary(env,h),'gold');
}

function recordHuntResult(counts,h) {
    counts[h.kind]++;
    if (h.unique) counts.unique++;
    if (h.learned) (counts.learned??=[]).push(h.learned);
}

function huntSummary(env,h) {
    const name=h.unique ? uniqueNames[h.kind] : names[h.kind];
    const learned=h.learned?'  '+env.deps._t('새 기억  {name}',{name:env.deps._t(lessonNames[h.learned])}):'';
    const filled=h.orderFilled?'  '+env.deps._t('지정 보상 지급'):'';
    return env.deps._t(name)+'  '+h.saved+'/'+(h.kind==='birth'?h.casts.length:3)+filled+learned;
}

const names={sap:'황금 길의 끝',birth:'여섯 번의 탄생',sky:'함 안의 하늘'};
const uniqueNames={sap:'마지막 공납',birth:'빈손',sky:'누가 뚜껑을 닫는가'};
