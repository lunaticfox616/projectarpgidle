import { moveSteps, movePlain } from './boss-move-geometry.mjs';
import { BOSS_MOVE_RULES } from './boss-move-values.mjs';
import { moveBlastMove, moveMoveKind } from './boss-move-style.mjs';

/** The area's lanes from the boss outward: a fan's rays, or a line's cells; only cells the warning covered. */
    export function moveLanesOf(env, area, source) {
        const keys = new Set(area.cells.map(cell => env.deps.gridCellKey(cell.gx, cell.gy)));
        if (area.kind === 'fan') {
            return (area.rays || []).map(tip => env.deps.gridLineCells(source.gx, source.gy, tip.gx, tip.gy, 16)
                .filter(cell => keys.has(env.deps.gridCellKey(cell.gx, cell.gy))));
        }
        return [area.cells.slice().sort((a, b) => moveSteps(source, a) - moveSteps(source, b))];
    }

/** Lanes advancing together: the k-th cell of every lane lands at firstMs + k × stepMs. */
    export function moveLaneStages(lanes, rule) {
        const length = Math.max(0, ...lanes.map(lane => lane.length));
        return Array.from({ length }, (_, k) => ({ ms: rule.firstMs + k * rule.stepMs,
            cells: lanes.flatMap((lane, index) => (lane[k] ? [{ gx: lane[k].gx, gy: lane[k].gy, lane: index }] : [])) }));
    }

export function moveBeamStages(env, area, source) {
        const rule = BOSS_MOVE_RULES.beam, cells = moveLanesOf(env, area, source)[0].map(cell => ({ gx: cell.gx, gy: cell.gy, lane: 0 }));
        return Array.from({ length: rule.ticks }, (_, k) => ({ ms: rule.firstMs + k * rule.tickMs, cells, share: rule.tickShare }));
    }

export function moveGrindStages(area) {
        const rule = BOSS_MOVE_RULES.grind, cells = area.cells.map(movePlain);
        return Array.from({ length: rule.ticks }, (_, k) => ({ ms: rule.firstMs + k * rule.tickMs, cells, share: rule.tickShare }));
    }

function firstRing(area, cell) {
    const { gx, gy } = area.center;
    return Math.abs(cell.gx - gx) + Math.abs(cell.gy - gy) <= 1;
}

function firstCross(area, cell) { return cell.gx === area.center.gx && cell.gy === area.center.gy; }

export function ringFirstCells(area) { return area.cells.filter(cell => firstRing(area, cell)); }
export function crossFirstCells(area) { return area.cells.filter(cell => firstCross(area, cell)); }

// Split only cells already admitted by the terrain and range rules. Equal beats land together.
const actBeats = {
    out: (x,y) => Number(Math.abs(x)+Math.abs(y)>1),
    in: (x,y) => Number(Math.abs(x)+Math.abs(y)<=1),
    wings: x => Math.abs(x) ? 0 : 1,
    road: (x,y) => Number(y!==0),
    shears: (x,y) => Number(Math.abs(y)>=Math.abs(x)),
    veil: (x,y,side) => 1 + Math.sign(x)*side,
    hands: (x,y,side) => Number((x-y)*side>=0)
};

export function actBlastStages(area, state) {
    const beat = actBeats[state.actBeat];
    if (!beat || area.kind !== 'blast' || !area.radius || !area.center) return;
    const { gx,gy } = area.center, side = area.source.gx > gx ? -1 : 1;
    const groups = [[],[],[]];
    for (const cell of area.cells) {
        const x=cell.gx-gx, y=cell.gy-gy;
        const order = radialCrossOrder(state.actBeat, area.shape, x, y);
        groups[order ?? beat(x,y,side)].push(movePlain(cell));
    }
    const rule = BOSS_MOVE_RULES[moveBlastMove(area,null)];
    return groups.filter(group => group.length).map((cells,index) => ({ cells, ms:rule.firstMs+index*rule.gapMs }));
}

function radialCrossOrder(beat, shape, x, y) {
    if (shape !== 'cross') return;
    if (beat === 'in') return Number(x===0 && y===0);
    if (beat === 'out') return Number(x!==0 || y!==0);
}

/** Ordinary staged patterns can recover the first wave from a legacy locked warning. */
export function bossWarningFirstWaveCells(area, telegraphKind = null) {
    const wave = moveMoveKind(area, telegraphKind, null);
    if (wave === 'rings') return ringFirstCells(area);
    if (wave === 'cross') return crossFirstCells(area);
    return null;
}

export function moveRingStages(area) {
        const rule = BOSS_MOVE_RULES.rings;
        return [{ ms: rule.firstMs, cells: ringFirstCells(area).map(movePlain) },
            { ms: rule.firstMs + rule.gapMs, cells: area.cells.filter(cell => !firstRing(area, cell)).map(movePlain) }];
    }

export function moveCrossStages(area) {
        const rule = BOSS_MOVE_RULES.cross;
        return [{ ms: rule.firstMs, cells: crossFirstCells(area).map(movePlain) },
            { ms: rule.firstMs + rule.gapMs, cells: area.cells.filter(cell => !firstCross(area, cell)).map(movePlain) }];
    }

export function moveScatterStages(area) {
        const rule = BOSS_MOVE_RULES.scatter, cells = area.cells.map(movePlain);
        for (let i = cells.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [cells[i], cells[j]] = [cells[j], cells[i]];
        }
        const size = Math.ceil(cells.length / rule.waves);
        return Array.from({ length: rule.waves }, (_, k) => ({ ms: rule.firstMs + k * rule.gapMs, cells: cells.slice(k * size, (k + 1) * size) }))
            .filter(stage => stage.cells.length);
    }

export function moveStagesOf(env, kind, area, source) {
        if (area.actStages?.length) return area.actStages;
        if (kind === 'volley' || kind === 'chain') return moveLaneStages(moveLanesOf(env, area, source), BOSS_MOVE_RULES[kind]);
        if (kind === 'beam') return moveBeamStages(env, area, source);
        if (kind === 'grind') return moveGrindStages(area);
        if (kind === 'rings') return moveRingStages(area);
        return kind === 'cross' ? moveCrossStages(area) : moveScatterStages(area);
    }
