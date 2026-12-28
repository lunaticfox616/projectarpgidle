import { ease, share } from './entrance-timing.mjs';
import { riseAtCrossing } from './act-passages.mjs';

// One closed cocoon throughout the encounter. During the embrace it belongs to the
// moving body instead of the background. The final hand position is in map units.
export class CrossingCocoon {
    constructor() { this.rows = new WeakMap(); }

    observe(run, moment) {
        if (!this.rows.has(run)) this.rows.set(run, {});
        this.rows.get(run).moment = moment;
    }

    pose(run, state, actors, home) {
        const row = this.rows.get(run);
        if (run.status === 'cleared') {
            if (state.storyCue?.run !== run) return { alpha: 0 };
            return release(row?.held, state, home);
        }
        return this.approach(row?.moment, state, actors, home, row);
    }

    approach(at, state, actors, home, row) {
        const id = at?.position?.id;
        if (!id || !(at.half > 0) || !home.image) return home;
        if (!actors.some(actor => actor.kind === 'enemy' && actor.id === id)) return home;
        state.cradle = { row, home, id, t: at.still ? 1 : ease(share(at.half, 0, 880)) };
        return { alpha: 0 };
    }
}

function release(held, state, home) {
    const cue = state.storyCue, grid = state.gridProj;
    if (!held) return { ...home, ...riseAtCrossing(cue, home.y, grid.tileW) };
    const t = cue.reduced ? 1 : cue.key === 'defeat' ? ease(share(cue.age, 140, 1320)) : 0;
    const x0 = grid.mapX + held.u * grid.tileW;
    const y0 = grid.mapY + held.v * grid.tileH;
    const h0 = held.h * grid.tileW, h = h0 + (home.h - h0) * t;
    const x = x0 + (home.x - x0) * t + held.side * Math.sin(Math.PI * t) * home.h * .55;
    const y = y0 + (home.y - home.h * home.anchor - y0) * t + h * home.anchor;
    return { x, scale: home.scale * h / home.h, depth: grid.mapY + held.depth * grid.tileH + .5,
        ...riseAtCrossing(cue, y, grid.tileW) };
}

// Reuse the real foreground arm from the current cel. Its fork is above the bowl of
// the pod in the simplified sprites. The classic robe's cuff sits below the chin.
function arm(ctx, small, pose, base, repaint) {
    const { x, y, h } = base;
    const raised = pose.clip === 'attack' && pose.index > 1 && pose.index < 5;
    const points = small ? [[-.03,-.63],[.09,-.56],[.42,-.59],[.42,-.45],[-.03,-.45]]
        : raised ? [[-.06,-.74],[.5,-.93],[.5,-.68],[.03,-.56]]
        : [[-.09,-.57],[.019,-.5],[.12,-.39],[.12,-.326],[-.09,-.44]];
    ctx.save();
    ctx.beginPath();
    for (const [u,v] of points) ctx.lineTo(x + u * h, y + v * h);
    ctx.closePath();
    ctx.clip();
    repaint();
    ctx.restore();
}

export function shelter(ctx, actor, pose, at, repaint) {
    const { dot, position, hop, west, p } = at, { row, t, home } = p.cradle;
    const grid = p.projection, small = !!actor.mobileBoss;
    const base = { x: position.x, y: position.y - hop * dot, h: actor.height * dot };
    const handX = base.x + base.h * (small ? .26 : .149);
    const handY = base.y - base.h * (small ? .58 : .522);
    const fromX = west ? 2 * p.x - home.x : home.x, fromY = home.y - home.h * home.anchor;
    const h = Math.round(home.h + ((small ? .49 : .462) * base.h - home.h) * t);
    const w = Math.round(h * 192 / 244);
    const x = Math.round(fromX + (handX - fromX) * t + Math.sin(Math.PI * t) * home.h * .55);
    const y = Math.round(fromY + (handY - fromY) * t);
    row.held = { u: ((west ? 2 * p.x - x : x) - grid.mapX) / grid.tileW,
        v: (y - grid.mapY) / grid.tileH, h: h / grid.tileW, side: west ? -1 : 1, depth: (p.y - grid.mapY) / grid.tileH };
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(home.image, 0, 0, 192, 244, x - Math.round(w / 2), y - Math.round(h / 2), w, h);
    if (t > .65) arm(ctx, small, pose, base, repaint);
    ctx.restore();
}
