import { woodGroundRegions } from '../common/woodsman-effect-layout.mjs';
export { woodGeometry } from '../common/woodsman-effect-layout.mjs';

export function woodBounds(env, enemy) {
        const map = env.deps.getCombatGridSize(), room = map.owner && env.deps.actExplorationRooms.roomAt(map, enemy);
        if (room) return { x0: room.x0, y0: room.y0, x1: room.x1, y1: room.y1 };
        // The legacy exploration layout has room centres and radii, but no tile-owner lookup.
        const arena = map.rooms?.find(row => row.role === 'boss');
        if (arena) return { x0: arena.gx-arena.radiusX, y0: arena.gy-arena.radiusY,
            x1: arena.gx+arena.radiusX, y1: arena.gy+arena.radiusY };
        return { x0: 0, y0: 0, x1: map.columns - 1, y1: map.rows - 1 };
    }

// Reference artwork coordinate <-> grid cell centre; camera and viewport never affect the simulation.
    export function woodPoint(cell, box) { return { x: 220 + (cell.gx - box.x0) / Math.max(1, box.x1 - box.x0) * 1232,
        y: 500 + (cell.gy - box.y0) / Math.max(1, box.y1 - box.y0) * 360 }; }

export function woodCell(p, box) { return { gx: box.x0 + (p.x - 220) / 1232 * (box.x1 - box.x0),
        gy: box.y0 + (p.y - 500) / 360 * (box.y1 - box.y0) }; }

function groundContains(region, p) {
    if (region.kind === 'band') {
        const left = region.left === 220 ? p.x >= region.left : p.x > region.left;
        const right = region.right === 1452 ? p.x <= region.right : p.x < region.right;
        return left && right && Math.abs(p.y - region.y) <= region.halfDepth;
    }
    const x = p.x - region.x, y = p.y - region.y;
    if (region.kind === 'ring') return Math.abs(Math.hypot(x, y / region.depth) - region.radius) <= region.width;
    const cos = Math.cos(region.angle), sin = Math.sin(region.angle);
    return ((x * cos + y * sin) / region.rx) ** 2 + ((-x * sin + y * cos) / region.ry) ** 2 <= 1;
}

export function woodContactTest(event, age, aspect) {
    const regions = woodGroundRegions(event, age, aspect);
    return p => regions.some(region => groundContains(region, p));
}

export function woodCellsIn(env, box) {
        const terrain = env.deps.getGridPlacementTerrain(), result = [], blocked = new Set();
        for (let gy = box.y0; gy <= box.y1; gy++) for (let gx = box.x0; gx <= box.x1; gx++) {
            if (env.deps.canPlaceGridFootprint(blocked, gx, gy, { columns: 1, rows: 1 }, terrain)) result.push({ gx, gy });
        }
        return result;
    }
