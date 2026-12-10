// 각 줄은 무기 도트 기준의 앞쪽 위치, 높이, 폭이다. 안쪽은 밝게, 바깥쪽은 옅게 그린다.
export const STAGE_SWEEP_SPRITE_FILE = 'weapons-32/delivery/vfx-slash.png';
const SWEEP_CELL = 96;
const SWEEP_FRAME_MS = 60;

/** @typedef {{shape:string, x:number, y:number, strength:number, reach:number, age:number, upward:boolean, cardinal:boolean}} StageTrail */
const STREAKS = {
    thrust: {
        edge: [[5, -2, 13], [0, -1, 25], [1, 0, 28], [5, 1, 18], [10, 2, 9]],
        light: [[9, -1, 13], [5, 0, 22], [13, 1, 7]]
    },
    sweep: {
        edge: [
            [2, -31, 4], [4, -30, 6], [6, -29, 7], [8, -28, 8], [10, -27, 8], [12, -26, 8],
            [14, -25, 8], [16, -24, 8], [17, -23, 8], [19, -22, 7], [20, -21, 7], [21, -20, 7],
            [22, -19, 7], [23, -18, 7], [24, -17, 7], [25, -16, 7], [25, -15, 8], [26, -14, 7],
            [27, -13, 7], [27, -12, 7], [28, -11, 7], [28, -10, 7], [29, -9, 6], [29, -8, 6],
            [29, -7, 6], [30, -6, 5], [30, -5, 5], [30, -4, 5], [30, -3, 5], [30, -2, 5], [30, -1, 5],
            [30, 0, 5], [30, 1, 5], [30, 2, 4], [29, 3, 5], [29, 4, 4], [29, 5, 4], [29, 6, 3],
            [28, 7, 3], [28, 8, 2], [28, 9, 1]
        ],
        light: [
            [7, -29, 4], [10, -28, 5], [12, -27, 5], [15, -26, 4], [17, -25, 4], [19, -24, 4],
            [21, -23, 3], [22, -22, 3], [23, -21, 3], [24, -20, 3], [25, -19, 3], [26, -18, 3],
            [27, -17, 3], [28, -16, 3], [29, -15, 3], [29, -14, 3], [30, -13, 3], [30, -12, 3],
            [31, -11, 3], [31, -10, 3], [32, -9, 2], [32, -8, 2], [32, -7, 2], [32, -6, 2], [33, -5, 1],
            [33, -4, 1], [33, -3, 1], [33, -2, 1], [33, -1, 1], [33, 0, 1], [32, 1, 1], [32, 2, 1],
            [31, 3, 1], [31, 4, 1], [30, 5, 1]
        ]
    }
};

const SWEEP_FLECKS = [[34, 0, 1], [31, 4, 2], [35, 6, 1], [30, 8, 1]];

/** 궤적의 끝을 손잡이 앞이나 위에 붙인다. 올려치기에서는 가로와 세로를 바꾼다. */
const positionSweep = (ctx, trail, pivotX, pivotY) => {
    if (trail.upward) {
        ctx.transform(0, -1, -1, 0, Math.round(trail.x + pivotY), Math.round(trail.y + pivotX));
    } else {
        ctx.translate(Math.round(trail.x - pivotX), Math.round(trail.y - pivotY));
    }
};

const drawTrailSpans = (ctx, spans, { origin, xBase, xDot, yDot, fade }) => {
    const firstRow = -31 + fade * 34;
    for (const [x, y, width] of spans) {
        if (y < firstRow) continue;
        const inner = Math.floor(width * fade * 0.55);
        const left = Math.round(xBase + (x + inner) * xDot), right = Math.round(xBase + (x + width) * xDot);
        const a = Math.round(origin + y * yDot), b = Math.round(origin + (y + 1) * yDot);
        ctx.fillRect(left, Math.min(a, b), right - left, Math.abs(b - a));
    }
};

/** @param {CanvasRenderingContext2D} ctx @param {StageTrail} trail @param {number} dot */
const drawDotTrail = (ctx, trail, dot) => {
    const { edge, light } = STREAKS[trail.shape];
    const alpha = ctx.globalAlpha * trail.strength;
    const xDot = dot * trail.reach;
    const sweep = trail.shape === 'sweep';
    const yDot = sweep ? xDot : dot;
    // 휘두른 방향 끝으로 호를 걷어 내고 마지막에 작은 도트만 남긴다.
    const fade = sweep ? Math.max(0, trail.age) / 100 : 0;
    const flecks = fade >= 1;
    const frame = { origin: trail.cardinal ? 0 : trail.y, xBase: trail.cardinal ? 0 : trail.x, xDot, yDot, fade: flecks ? 0 : fade };
    /** @type {Array<[number[][], string, number]>} */
    const layers = flecks ? [[SWEEP_FLECKS, '#f7edd8', 0.9]] : [[edge, '#ae9c90', 0.42], [light, '#f7edd8', 0.78]];
    ctx.save();
    if (trail.cardinal) positionSweep(ctx, trail, 0, 8 * yDot);
    for (const [spans, colour, opacity] of layers) {
        ctx.fillStyle = colour;
        ctx.globalAlpha = alpha * opacity;
        drawTrailSpans(ctx, spans, frame);
    }
    ctx.restore();
};

/** @param {CanvasRenderingContext2D} ctx @param {StageTrail} trail @param {number} dot @param {CanvasImageSource} sheet */
const drawSweepSprite = (ctx, trail, dot, sheet) => {
    const frame = trail.age < 0 ? 0 : Math.min(3, 1 + Math.floor(trail.age / SWEEP_FRAME_MS));
    const scale = dot * trail.reach;
    const dx = scale * (trail.cardinal ? 0.45 : 0.44), dy = scale * 0.62;
    // 원화의 마지막 휘두름 끝은 71행이다. 전용 내려찍기는 기존 사선 기준점을 쓴다.
    const pivotY = (trail.cardinal ? 71 : 58) * dy;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha *= 0.9 * Math.min(1, trail.strength * (frame === 0 ? 1 : 2));
    positionSweep(ctx, trail, 8 * dx, pivotY);
    ctx.drawImage(sheet, frame * SWEEP_CELL, 0, SWEEP_CELL, SWEEP_CELL, 0, 0,
        Math.round(SWEEP_CELL * dx), Math.round(SWEEP_CELL * dy));
    ctx.restore();
};

/** A short contact mark spreads along the ground below the planted shaft. */
const drawPlantImpact = (ctx, trail, dot) => {
    const spread = (1.25 + trail.age / 31) * dot;
    const length = Math.max(1, 1.35 * dot * trail.strength);
    const height = Math.max(1, dot * 0.32);
    ctx.save();
    ctx.globalAlpha *= trail.strength * 0.8;
    ctx.fillStyle = '#e6cd99';
    ctx.fillRect(Math.round(trail.x - spread - length), Math.round(trail.y), Math.ceil(length), Math.ceil(height));
    ctx.fillRect(Math.round(trail.x + spread), Math.round(trail.y), Math.ceil(length), Math.ceil(height));
    ctx.restore();
};

/** @param {CanvasRenderingContext2D} ctx @param {StageTrail} trail @param {number} dot @param {?{ready:boolean,source:?CanvasImageSource}} [sheet] */
export const drawStageWeaponTrail = (ctx, trail, dot, sheet = null) => {
    if (trail.shape === 'plant') return drawPlantImpact(ctx, trail, dot);
    if (trail.shape === 'sweep' && sheet?.ready && sheet.source) {
        drawSweepSprite(ctx, trail, dot, sheet.source);
        return;
    }
    drawDotTrail(ctx, trail, dot);
};
