import { isProgressionBoss } from '../common/boss-role.mjs';
import { activeAtlasRun } from '../common/atlas-hunt.mjs';
import { motionSameCell } from './exploration-motion-cells.mjs';

function observingBoss(owner,cast,stages) {
    if (!activeAtlasRun(owner) || cast.channelContinuation || cast.repeatChannelCast || stages?.length===0) return;
    return owner.enemies.find(e => e.bossLifeId === 'pinnacle_observer' && e.hp > 0 && isProgressionBoss(e));
}

// Observe an actual swing, not each projectile, tick, or damage number it produces.
export function witnessAttack(owner, stats, cast, stages) {
    const enemy = observingBoss(owner,cast,stages);
    if (!enemy) return;
    observeSkill(enemy,stats.sSkill,cast,stages);
}

function observeSkill(enemy,skill,cast,stages) {
    if (!skill.mainCooldownMs || skill.basicSkill) return;
    const shape = spellShape(skill.tags || []);
    const sample = stages?.find(row => row.options.attackFootprint?.cells?.length > 1)?.options.attackFootprint.cells;
    enemy.observedSkill = { element: cast.forcedElement || skill.ele, shape,
        offsets: sample?.slice(0, 25).map(cell => ({ x: cell.gx - enemy.gx, y: cell.gy - enemy.gy })) };
}

function spellShape(tags) {
    if (tags.includes('projectile')) return 'ray';
    return tags.includes('area') ? 'burst' : 'blade';
}

const plain = ({gx,gy}) => ({gx,gy});
const hazard = (cells,p) => cells.some(c => motionSameCell(c,p));

function refuge(floor, cells, blocked, key) {
    return floor.filter(p => Math.abs(p.x)+Math.abs(p.y)===1 && !blocked.has(key(p.gx,p.gy)) && !hazard(cells,p));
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
    return { kind:'mirror', element:sample.element };
}

export function echoTrail(past, area, floor, blocked, key) {
    const exits = refuge(floor,area.cells,blocked,key);
    const exit = exits.find(c => !hazard(past,c)) || exits[0];
    const cells = past.filter(c => !exit || !motionSameCell(c,exit));
    if (!cells.length) return;
    // The delayed echo is a second impact on the old floor, even where it crosses the new spell.
    return {kind:'thread',cells};
}

// The footprint and the cast order are the mechanic. Only the mirror changes a strike here.
const styles = {
    apex_archbishop:'kiln', apex_devourer:'blood', pinnacle_underking:'eclipse',
    pinnacle_leviathan:'ebb', pinnacle_sky:'storm', cosmos_astra:'moon'
};

export function layEncounter(env, enemy, area, floor, blocked) {
    if (enemy.bossLifeId==='pinnacle_observer') {
        const [exit]=refuge(floor,area.cells,blocked,env.deps.gridCellKey);
        return mirrored(area,floor,exit,enemy.observedSkill);
    }
    const kind=styles[enemy.bossLifeId];
    if (kind) return {kind};
}

export function releaseEncounter(attack) {
    const {area,move,strikeId}=attack.bossPattern;
    if (strikeId==='apex_weaver') attack.source.previousThread=area.cells.slice(0,49).map(plain);
    if (area?.response?.kind==='thread') delete attack.source.previousThread;
    if (area?.response) move.response=area.response;
}

function finishShelter(move,player,enemy) {
    const cover=move.cast?.cover;
    if (!cover || move.next!==move.stages.length || !hazard(cover.cells,player)) return;
    if (move.hits.some(key=>key.endsWith(':player'))) return;
    const cube=enemy.woodsmanStumps?.find(c=>c.phase==='idle');
    if (!cube) return;
    cube.suppressedUntil = move.stages.at(-1).resolvedAt + 2400;
    cube.nextSpawnAt = Math.max(cube.nextSpawnAt, cube.suppressedUntil);
    enemy.apexRecoveryUntil+=1200;
    enemy.counterUntil=enemy.apexRecoveryUntil;
    return true;
}

// Keep the original recovery bonuses (ms). Check the resolving cells, including reversed
// waves, rather than the union of the whole preview. Crossing a spent cell is safe.
const recovery = {kiln:1300, blood:1100, eclipse:1000, ebb:1200, storm:1650, mirror:950};

function finishStrike(move, source, player, now) {
    move.answer={at:now, success:!move.caught, cell:plain(player)};
    const extra=recovery[move.response.kind];
    if (!move.caught && extra) {
        source.apexRecoveryUntil+=extra;
        source.counterUntil=source.apexRecoveryUntil;
    }
}

export function counterBeat(attack, player, now) {
    const {bossPattern:pattern,source}=attack, {move}=pattern;
    const last=move.next===move.stages.length;
    if (move.kind==='woodsman') {
        if (move.cast?.cover && last)
            move.answer={at:now, success:!!finishShelter(move,player,source), cell:plain(player)};
        return;
    }
    const sign=move.response;
    if (!sign) return;
    if (hazard(pattern.area.cells,player)) move.caught=true;
    if (!last) return;
    if (sign.kind==='mirror') pattern.attackElement=sign.element;
    finishStrike(move,source,player,now);
}
