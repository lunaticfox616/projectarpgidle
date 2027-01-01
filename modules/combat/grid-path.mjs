import { cellGetGridUnitFootprint, cellHasGridCell } from './grid-units.mjs';
import { cellGetGridPlacementTerrain, cellGridWalkMask } from './grid-terrain.mjs';
import { GRID_EIGHT_STEPS, GRID_CARDINAL_STEPS } from './combat-grid-values.mjs';

// One byte per cell. An already visited cell can still be a free side of a diagonal.
const VISITED = 1, BLOCKED = 2;

function markBlocked(cells, blocked, width, height) {
    for (const key of blocked) {
        if (typeof key === 'number') { cells[key] = BLOCKED; continue; }
        const comma = key.indexOf(','), gx = Number(key.slice(0, comma)), gy = Number(key.slice(comma + 1));
        if (gx >= 0 && gy >= 0 && gx < width && gy < height) cells[gy * width + gx] = BLOCKED;
    }
}

// The common 1x1 walker needs no footprint scan. Both sides of a diagonal
// are within bounds when its start and destination are in bounds.
function singleCellMove(cells, walk, width, inside) {
    const wall = i => (cells[i] & BLOCKED) || (walk && !walk[i]);
    return (gx, gy, d) => {
        const x = gx + d.dx, y = gy + d.dy, at = y * width + x;
        if (!inside(x, y) || cells[at] || (walk && !walk[at])) return false;
        if (d.dx && d.dy && (wall(gy * width + x) || wall(y * width + gx))) return false;
        cells[at] = VISITED;
        return true;
    };
}

export function cellCreateGridStepSearch(env, unit, tx, ty, blocked) {
    const footprint = cellGetGridUnitFootprint(env, unit), cols = footprint.columns, rows = footprint.rows;
    const terrain = cellGetGridPlacementTerrain(env), map = terrain.map, width = map.columns, height = map.rows;
    const cells = new Uint8Array(width * height);
    markBlocked(cells, blocked, width, height);
    if (terrain.holes) markBlocked(cells, terrain.holes, width, height);
    if (terrain.permanent) markBlocked(cells, terrain.permanent, width, height);
    const walk = map.tiles ? cellGridWalkMask(env, map, terrain.sealed) : null;
    cells[unit.gy * width + unit.gx] |= VISITED;
    const inside = (gx, gy) => gx >= 0 && gy >= 0 && gx + cols <= width && gy + rows <= height;
    /** No cell of the footprint at (gx, gy) is blocked or unwalkable (the sealed gate counts as a wall). All of them are inside the map. */
    const free = (gx, gy) => {
        for (let dx = 0; dx < cols; dx++) for (let dy = 0; dy < rows; dy++) {
            const at = (gy + dy) * width + gx + dx;
            if ((cells[at] & BLOCKED) || (walk && !walk[at])) return false;
        }
        return true;
    };
    const side = (x, y) => inside(x, y) && free(x, y);
    return {
        cheb: (gx, gy) => Math.max(0, gx - tx, tx - (gx + cols - 1), gy - ty, ty - (gy + rows - 1)),
        // A one-cell walker cannot do better than the closest cardinal neighbour of an occupied destination.
        stopDistance: cols===1 && rows===1 && (cells[ty*width+tx] & BLOCKED) ? 1 : 0,
        man: (gx, gy) => Math.abs(gx + (cols - 1) / 2 - tx) + Math.abs(gy + (rows - 1) / 2 - ty),
        // Discard visited destinations before testing the two sides of a diagonal.
        move: cols === 1 && rows === 1 ? singleCellMove(cells, walk, width, inside) : (gx, gy, d) => {
            const x = gx + d.dx, y = gy + d.dy, at = y * width + x;
            if (!inside(x, y) || cells[at] || !free(x, y)) return false;
            if (d.dx && d.dy && (!side(x, gy) || !side(gx, y))) return false;
            cells[at] = VISITED;
            return true;
        }
    };
}

export function cellSortedGridSteps(unit, search, diagonal) {
    return [...(diagonal ? GRID_EIGHT_STEPS : GRID_CARDINAL_STEPS)].sort((a, b) =>
        search.cheb(unit.gx + a.dx, unit.gy + a.dy) - search.cheb(unit.gx + b.dx, unit.gy + b.dy) ||
        search.man(unit.gx + a.dx, unit.gy + a.dy) - search.man(unit.gx + b.dx, unit.gy + b.dy));
}

export function cellGridStepToward(env, unit, {tx, ty, blocked, diagonal}) {
    if (!cellHasGridCell(env, unit)) return false;
    const search = cellCreateGridStepSearch(env, unit, tx, ty, blocked);
    if (search.man(unit.gx, unit.gy) <= search.stopDistance) return false;
    const directions = cellSortedGridSteps(unit, search, diagonal);
    return walkSearch(unit,search,directions);
}

function walkSearch(unit,search,directions) {
    const qx = [unit.gx], qy = [unit.gy], qf = [-1]; // 큐: 칸과, 그 칸에 이르는 첫걸음의 큐 번호(시작 칸은 -1)
    let best = 0, bestCheb = search.cheb(unit.gx, unit.gy), bestMan = search.man(unit.gx, unit.gy);
    for (let head = 0; head < qx.length && bestMan>search.stopDistance; head++) {
        for (const direction of directions) {
            const gx = qx[head] + direction.dx, gy = qy[head] + direction.dy;
            if (!search.move(qx[head], qy[head], direction)) continue;
            const cheb = search.cheb(gx, gy), index = qx.length;
            qx.push(gx); qy.push(gy); qf.push(qf[head] < 0 ? index : qf[head]);
            if (cheb > bestCheb) continue;
            const man = search.man(gx, gy);
            if (cheb < bestCheb || man < bestMan) { best = index; bestCheb = cheb; bestMan = man; }
        }
    }
    if (qf[best] < 0) return false;
    unit.gx = qx[qf[best]];
    unit.gy = qy[qf[best]];
    return true;
}
