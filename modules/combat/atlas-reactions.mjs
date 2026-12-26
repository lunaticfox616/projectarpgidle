import { isProgressionBoss } from '../common/boss-role.mjs';
import { activeAtlasRun } from '../common/atlas-hunt.mjs';
import { motionSameCell } from './exploration-motion-cells.mjs';

function observingBoss(owner,cast,stages) {
    if (!activeAtlasRun(owner) || cast.channelContinuation || cast.repeatChannelCast || stages?.length===0) return;
    return owner.enemies.find(e => e.bossLifeId && e.hp > 0 && isProgressionBoss(e));
}

// Observe an actual swing, not each projectile, tick, or damage number it produces.
export function witnessAttack(owner, stats, cast, stages) {
    const enemy = observingBoss(owner,cast,stages);
    if (!enemy) return;
    const sign = enemy.patternArea?.response;
    if (sign?.kind === 'kiln' && !sign.cooled) sign.heat = Math.min(3, sign.heat + 1);
    if (enemy.bossLifeId !== 'pinnacle_observer') return;
    observeSkill(enemy,stats.sSkill,cast,stages);
}

function observeSkill(enemy,skill,cast,stages) {
    if (!skill.mainCooldownMs || skill.basicSkill) return;
    const shape = spellShape(skill.tags || []);
    const sample = stages?.find(row => row.options.attackFootprint?.cells?.length > 1)?.options.attackFootprint.cells;
    enemy.observedSkill = { name: cast.skillName, element: cast.forcedElement || skill.ele, shape,
        offsets: sample?.slice(0, 25).map(cell => ({ x: cell.gx - enemy.gx, y: cell.gy - enemy.gy })) };
}

function spellShape(tags) {
    if (tags.includes('projectile')) return 'ray';
    return tags.includes('area') ? 'burst' : 'blade';
}

const plain = ({gx,gy}) => ({gx,gy});
const near = (a,b) => Math.abs(a.gx-b.gx) + Math.abs(a.gy-b.gy);
const hazard = (cells,p) => cells.some(c => motionSameCell(c,p));

function refuge(floor, cells, blocked, key) {
    return floor.filter(p => Math.abs(p.x)+Math.abs(p.y)===1 && !blocked.has(key(p.gx,p.gy)) && !hazard(cells,p));
}

// Sunlight travels along the boss-to-pillar axis. Its shadow is removed from the actual footprint.
function sunlight(area, floor, blocked, key) {
    const v = { x: area.center.gx - area.source.gx, y: area.center.gy - area.source.gy };
    const step = Math.abs(v.x) > Math.abs(v.y) ? {x:Math.sign(v.x),y:0} : {x:0,y:Math.sign(v.y)||1};
    const exit = refuge(floor,[],blocked,key).find(c=>c.x*step.x+c.y*step.y===0 &&
        floor.some(p=>p.x===c.x-step.x && p.y===c.y-step.y));
    if (!exit) return;
    const pillar = { gx: exit.gx-step.x, gy: exit.gy-step.y };
    const shade = floor.filter(p => (p.gx-pillar.gx)*step.x+(p.gy-pillar.gy)*step.y>0
        && (p.gx-pillar.gx)*step.y===(p.gy-pillar.gy)*step.x);
    // The stone itself stays walkable. Standing on its sunlit face does not grant cover.
    // Keep the authored cadence, including the rotated marks in the second phase.
    const marks=area.cells;
    area.cells = floor.filter(p => !hazard(shade,p)).map(p => ({ ...plain(p),
        beat: marks.find(c=>motionSameCell(c,p))?.beat ?? 2 + Math.sign(p.x*step.x+p.y*step.y) }));
    return { kind:'eclipse', pillar, cells:shade.map(plain) };
}

function mirrored(area, floor, exit, sample) {
    if (!sample) return;
    const {source,center}=area, dx=center.gx-source.gx, dy=center.gy-source.gy;
    const line = Math.abs(dx) >= Math.abs(dy);
    const within = p => {
        if (sample.offsets?.length > 1) return sample.offsets.some(d => d.x===-p.x && d.y===-p.y);
        if (sample.shape==='burst') return p.x*p.x+p.y*p.y<=5;
        const depth = line ? p.x*Math.sign(dx) : p.y*Math.sign(dy);
        const side = Math.abs(line ? p.y : p.x);
        return sample.shape==='ray' ? side===0 : depth>=-1 && depth<=1 && side<=2-depth;
    };
    const echo = floor.filter(p => p!==exit && ((!p.x && !p.y) || within(p)));
    if (!echo.length) return;
    // Her spell displaces the last beat. Never warn the same tile twice on this cast.
    const earlier = area.cells.filter(c=>c.beat!==3 && !hazard(echo,c));
    area.cells = earlier.concat(echo.map(p=>({...plain(p),beat:3})));
    return { kind:'mirror', name:sample.name, element:sample.element, cells:echo.map(plain) };
}

function swarms(floor, blocked, key) {
    const ring = floor.filter(c => Math.abs(c.x)+Math.abs(c.y)===1 && !blocked.has(key(c.gx,c.gy)));
    const a=ring[0];
    if (!a) return;
    const b=ring.find(c=>c.x===-a.x && c.y===-a.y) || ring.at(-1);
    return { kind:'blood', cells:(b===a?[a]:[a,b]).map(plain) };
}

export function echoTrail(past, area, floor, blocked, key) {
    const exits = refuge(floor,area.cells,blocked,key);
    const exit = exits.find(c => !hazard(past,c)) || exits[0];
    const cells = past.filter(c => !exit || !motionSameCell(c,exit));
    if (!cells.length) return;
    // The delayed echo is a second impact on the old floor, even where it crosses the new spell.
    return {kind:'thread',cells};
}

export function layEncounter(env, enemy, area, floor, blocked) {
    const key=env.deps.gridCellKey;
    const safe = refuge(floor,area.cells,blocked,key);
    const exit = safe[0];
    switch (enemy.bossLifeId) {
        case 'apex_archbishop': return {kind:'kiln', cells:safe.map(plain), heat:0};
        case 'apex_devourer': return swarms(floor,blocked,key);
        case 'pinnacle_underking': return sunlight(area,floor,blocked,key);
        case 'pinnacle_leviathan': return {kind:'ebb',cells:[]};
        case 'pinnacle_sky': return {kind:'storm',cells:[area.center]};
        case 'cosmos_astra': return {kind:'moon',cells:[plain(exit || area.center)]};
        case 'pinnacle_observer': return mirrored(area,floor,exit,enemy.observedSkill);
    }
}

function drawIn(env, area) {
    const player = env.owner.gridPlayer, run = env.deps.actExplorationState.current(env.owner);
    if (!run || run.motion || env.deps.actExplorationMotion.freeBusy(run)) return;
    const well=area.response.cells[0], dx=well.gx-player.gx, dy=well.gy-player.gy;
    if (!dx && !dy || near(player,well)>4) return;
    const next = plain(player);
    if (Math.abs(dx)>Math.abs(dy)) next.gx+=Math.sign(dx);
    else next.gy+=Math.sign(dy);
    if (hazard(area.cells,next)) return;
    const blocked=env.deps.getGridBlockedCells(player), terrain=env.deps.getGridPlacementTerrain();
    if (env.deps.canPlaceGridFootprint(blocked,next.gx,next.gy,{columns:1,rows:1},terrain))
        env.deps.actExplorationMotion.start(run,player,next,.22,run.motionTimeMs);
}

export function releaseEncounter(env, attack) {
    const {area,move,strikeId}=attack.bossPattern;
    if (strikeId==='apex_weaver') attack.source.previousThread=area.cells.slice(0,49).map(plain);
    if (area?.response?.kind==='thread') delete attack.source.previousThread;
    const sign=area?.response;
    if (!sign) return;
    move.response=sign;
    if (sign.kind==='moon') drawIn(env,area);
    if (sign.kind==='blood') sign.remaining=sign.cells.filter(p=>!p.cut).length;
}

function woodShelter(move,player,enemy) {
    const cover=move.cast?.cover;
    if (!cover || move.next!==move.stages.length || !hazard(cover.cells,player)) return;
    if (move.hits.some(key=>key.endsWith(':player'))) return;
    const cube=enemy.woodsmanStumps?.find(c=>c.phase==='idle');
    if (!cube) return;
    cube.suppressedUntil = move.stages.at(-1).resolvedAt + 2400;
    cube.nextSpawnAt = Math.max(cube.nextSpawnAt, cube.suppressedUntil);
    enemy.apexRecoveryUntil+=1200;
    enemy.counterUntil=enemy.apexRecoveryUntil;
}

function opening(enemy,sign,ms) {
    if (sign.broken) return;
    sign.broken=true;
    enemy.apexRecoveryUntil+=ms;
    enemy.counterUntil=enemy.apexRecoveryUntil;
}

function resolveBeat(sign,move,player,enemy) {
    const contact = hazard(sign.cells,player);
    const last = move.next===move.stages.length;
    if (sign.kind==='storm' && last && near(player,sign.cells[0])>=2) opening(enemy,sign,1650);
    if (sign.kind==='eclipse' && last && contact) opening(enemy,sign,1000);
    if (sign.kind==='mirror' && last && !contact) opening(enemy,sign,950);
    return responsePower(sign,move,contact,enemy);
}

function heatPower(sign,contact,enemy) {
    if (contact) { sign.cooled=true; sign.heat=0; }
    if (sign.cooled) opening(enemy,sign,1300);
    return sign.broken ? .58 : 1+.05*sign.heat;
}

function responsePower(sign,move,contact,enemy) {
    switch (sign.kind) {
        case 'kiln':
            return heatPower(sign,contact,enemy);
        case 'blood':
            if (!sign.remaining) opening(enemy,sign,1100);
            return .78 + .18*sign.remaining;
        case 'storm':
            return sign.broken ? .45 : 1;
        case 'ebb': return ebbPower(sign,move,contact,enemy);
        default: return 1;
    }
}

function ebbPower(sign,move,contact,enemy) {
    if (move.next===1) sign.swept=contact;
    if (move.next>1 && contact && !sign.swept) opening(enemy,sign,1200);
    return sign.broken ? .35 : 1;
}

// A projectile bends only in flight. Its original contact time and endpoint are authoritative.
export function lunarPath(owner,row,visual) {
    if (!activeAtlasRun(owner) || row.travelPath || !row.delivery.startsWith('projectile') || visual.targetCells.length!==1) return row.travelPath;
    const sign=owner.enemies.find(e=>e.bossLifeId==='cosmos_astra')?.patternArea?.response;
    if (sign?.kind!=='moon') return;
    const from=visual.sourceCell, to=visual.targetCells[0], well=sign.cells[0];
    const span=row.at-row.launchAt;
    return bendFlight(from,to,well,span);
}

function bendFlight(from,to,well,span) {
    if (!from || !to || !(span>=6) || near(from,to)<2) return;
    const arc=(a,b,c,t)=>a+(b-a)*t+4*t*(1-t)*Math.max(-1,Math.min(1,(c-(a+b)/2)*.65));
    return Array.from({length:7},(_,i)=>({
        gx:arc(from.gx,to.gx,well.gx,i/6), gy:arc(from.gy,to.gy,well.gy,i/6), offsetMs:Math.round(span*i/6)
    }));
}

// Resolve after advancing the cursor but before applying this beat to each occupant.
export function counterBeat(attack, player) {
    const {bossPattern:pattern,source}=attack, {move}=pattern;
    if (move.kind==='woodsman') return woodShelter(move,player,source);
    const sign=move.response;
    if (!sign) return;
    pattern.damageMul *= resolveBeat(sign,move,player,source);
    if (sign.kind==='mirror' && move.next===move.stages.length) pattern.attackElement=sign.element;
}
