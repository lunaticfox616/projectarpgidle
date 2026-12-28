import { isProgressionBoss } from '../common/boss-role.mjs';
import { layEncounter, echoTrail } from './atlas-reactions.mjs';
import { ancientFloor } from './ancient-floor.mjs';
import { phaseStrike } from '../data/boss-strikes.mjs';
import { beastForms } from '../data/boss-life.mjs';

// A borrowed mechanic keeps its own cue. Advance only on release, never on preview or interruption.
function ownPhase(enemy, plan) {
    if (!plan?.isSpecial || !enemy.bossLifeId || !isProgressionBoss(enemy)) return;
    if (enemy.bossLifeId === 's6_beast_cerberus') return beastForms.indexOf(enemy.monsterVisualId);
    if (plan.signature && plan.mode === enemy.apexMechanic) return plan.phase;
}

export function phaseStrikePreview(enemy, plan, translate) {
    if (plan?.ancient) return { ...plan, phaseTurn:phaseTurn(enemy) };
    const phase = ownPhase(enemy, plan);
    if (phase == null) return plan;
    const turn = phaseTurn(enemy);
    if (turn % 2) return { ...plan, phaseTurn: turn };
    // A warned pre-update move finishes on its original cells and timing.
    if (enemy.patternArea && !enemy.patternArea.strikeGapMs) return plan;
    const strike = phaseStrike(enemy.bossLifeId, phase);
    if (!strike) return plan;
    return strikeCue(plan, translate, strike, { phase, phaseTurn: turn, strikeId: enemy.bossLifeId });
}

function strikeCue(plan, translate, strike, identity) {
    const title = translate(strike.name) + (plan.beat ? ', ' + translate(plan.beat) : '');
    return { ...plan, ...identity,
        label: plan.rewind ? translate('역순') + ' / ' + title : title, actBeat: undefined,
        signature: plan.signature || 'antler', telegraphKind: 'impact',
        warningMs: Math.max(identity.strikeId.startsWith('league_') || identity.strikeId === 's6_beast_cerberus' ? 1100 : 1650, plan.warningMs || 0), recoveryMs: Math.max(480, plan.recoveryMs || 0) };
}

// An eight-step rotation. Legacy saves start at the first move of the current phase.
export function phaseTurn(enemy) {
    const step = enemy.lifeCastStep;
    return Number.isInteger(step) && step >= 0 && step < 8 ? step : 0;
}

const one = { columns: 1, rows: 1 };

// Clip once at warning time. Exclude terrain and props, not living units that can leave the marked floor.
function strikeTerrain(env, center) {
    const { deps } = env, terrain = deps.getGridPlacementTerrain();
    const run = deps.actExplorationState.current(env.owner);
    const solid = new Set(run ? deps.actExplorationState.objects.solidCells(run) : []);
    const room = terrain.map.owner && deps.actExplorationRooms.roomAt(terrain.map, center);
    return cell => deps.canPlaceGridFootprint(solid, cell.gx, cell.gy, one, terrain)
        && (!room || deps.actExplorationRooms.roomAt(terrain.map, cell)?.id === room.id);
}

function strikeFloor(allowed, center, radius) {
    const cells = [];
    for (let gy = center.gy - radius; gy <= center.gy + radius; gy++) {
        for (let gx = center.gx - radius; gx <= center.gx + radius; gx++) {
            if (allowed({gx,gy})) cells.push({ gx, gy, x: gx - center.gx, y: gy - center.gy });
        }
    }
    return cells;
}

function strikeBeat(rows, x, y, turn) {
    const r = rows.length >> 1;
    if (turn === 1) return rows[r-x][r+y];
    if (turn === 2) return rows[r-y][r-x];
    if (turn === 3) return rows[r+x][r-y];
    return rows[r+y][r+x];
}

// Keep a walkable neighbouring escape, even if the intended gap points into a wall.
function strikeCells(floor, free, rows, turn) {
    const beat = c => strikeBeat(rows, c.x, c.y, turn);
    const exit = free.find(c => beat(c) === '.') || free[0];
    const hits = [];
    for (const c of floor) {
        const digit = beat(c);
        if (digit !== '.' && c !== exit) hits.push({ gx: c.gx, gy: c.gy, beat: Number(digit) });
    }
    return hits;
}

// Try another facing only if the wall cut away a beat. Ties keep the scheduled direction.
function fitStrike(env, floor, strike, turn, blocked) {
    const {rows,beats:expected} = strike;

    const free = floor.filter(c => Math.abs(c.x) + Math.abs(c.y) === 1 && !blocked.has(env.deps.gridCellKey(c.gx, c.gy)));
    let best = [], count = 0;
    for (let i = 0; i < 4; i++) {
        const cells = strikeCells(floor, free, rows, (turn + i) % 4);
        const beats = new Set(cells.map(cell => cell.beat)).size;
        if (beats === expected) return cells;
        if (beats > count || (beats === count && cells.length > best.length)) {
            best = cells;
            count = beats;
        }
    }
    return best;
}

export function lockBossArea(env, target, source, state, enemy) {
    if (state.strikeId) return lockPhaseStrike(env, target, source, state, enemy);
    const allowed = strikeTerrain(env, target);
    const area = lockStandardArea(env, target, source, state, allowed);
    if (enemy.bossLifeId === 'apex_weaver' && state.phaseTurn % 2 && enemy.previousThread?.length)
        weavePrevious(env, enemy.previousThread, area, target, allowed);
    return area;
}

// Only the boss footprint is clipped. Player spells share the grid profile builder.
export function lockStandardArea(env, target, source, state, allowed = strikeTerrain(env, target)) {
    const gridProfile = env.deps.COMBAT_GRID_CONFIG.bossPatternProfiles[state.telegraphKind];
    const area = env.deps.getSkillStageFootprint('', {}, { aimCell: target, gridProfile }, source);
    return { ...area, source, cells: area.cells.filter(allowed) };
}

function lockPhaseStrike(env, target, source, state, enemy) {
    const strike = phaseStrike(state.strikeId, state.phase);
    const { rows, gapMs } = strike;
    const center = { gx: target.gx, gy: target.gy };
    const allowed = strikeTerrain(env,center);
    const floor = strikeFloor(allowed, center, rows.length >> 1);
    const blocked = env.deps.getGridBlockedCells(env.owner.gridPlayer);
    const cells = fitStrike(env, floor, strike, state.ancient ? state.phaseTurn % 4 : state.phaseTurn / 2, blocked);
    const area = { kind: 'blast', cells, center, source, strikeGapMs: gapMs };
    if (state.ancient) return ancientFloor(env,enemy,state,area,strikeFloor(allowed,center,6));
    area.response = layEncounter(env, enemy, area, floor, blocked);
    return area;
}

function weavePrevious(env, previousThread, area, target, allowed) {
    const blocked = env.deps.getGridBlockedCells(env.owner.gridPlayer);
    const response = echoTrail(previousThread.filter(allowed), area, strikeFloor(allowed, target, 1), blocked, env.deps.gridCellKey);
    if (!response) return;
    area.response=response;
    area.primaryCells=area.cells;
    const extra=response.cells.filter(p=>!area.cells.some(c=>p.gx===c.gx && p.gy===c.gy));
    area.cells=area.cells.concat(extra);
}

export function strikeStages(area, plan, firstMs) {
    const groups = [];
    for (const cell of area.cells) (groups[cell.beat - 1] ??= []).push(cell);
    // The copied spell always resolves last, including in a reversed sequence.
    if (plan.rewind && area.response?.kind === 'mirror') [groups[0], groups[1]] = [groups[1], groups[0]];
    else if (plan.rewind) groups.reverse();
    return groups.filter(group => group?.length).map((cells, i) => ({ ms: firstMs + i * area.strikeGapMs, cells }));
}
