import { ease, share } from './entrance-timing.mjs';

// These are scenery, drawn under the monsters, telegraphs, loot and navigation layers.
// Fixed props are tied to the painted wall; a dropped blade and an imprint follow the last occupied cell.
function prop(ctx, image, slot, width, foot) {
    const w = Math.round(width), h = Math.round(width * .75);
    ctx.drawImage(image, slot % 3 * 128, Math.floor(slot / 3) * 96, 128, 96,
        -Math.round(w / 2), Math.round(foot) - h, w, h);
}

function glow(ctx, radius, ink, strength) {
    if (strength <= 0) return;
    const alpha = ctx.globalAlpha;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    g.addColorStop(0, ink);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.globalAlpha *= strength;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.globalAlpha = alpha;
}

function imprint(ctx, image, tile, end) {
    const press = ease(share(end, 245, 580));
    ctx.globalAlpha *= press;
    prop(ctx, image, 0, tile * 2.25, tile * .5);
    const flash = share(end, 380, 600) * (1 - share(end, 750, 1930));
    glow(ctx, tile, '#ffcd75', flash * .8);
}

function blade(ctx, image, tile, end) {
    const t = share(end, 125, 750), rebound = share(end, 750, 1010);
    ctx.globalAlpha *= share(end, 125, 270);
    ctx.translate(Math.round(tile * .44 * (t - 1)), Math.round(tile * (2.13 * (t * t - 1) - rebound * (1 - rebound) * .69)));
    ctx.rotate((t - 1) * 1.24 + .09 * Math.sin(rebound * Math.PI));
    if (t >= 1) groundContact(ctx, tile, .95, .08);
    prop(ctx, image, 1, tile * 2, tile * .19);
    if (end < 750 || end > 1040) return;
    ctx.translate(tile * .83, tile * .12);
    glow(ctx, tile * .53, '#ffd7a3', 1 - share(end, 750, 1040));
}

function melt(ctx, image, tile, end) {
    const clear = ease(share(end, 230, 1380));
    if (!clear) return;
    const edge = Math.ceil(tile * 1.78 * clear);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-edge, -tile, edge * 2, tile * 2);
    ctx.clip();
    ctx.globalAlpha *= clear;
    prop(ctx, image, 3, tile * 3.55, tile * .56);
    // Three glints follow the channel between the ice plates, then leave the scene quiet.
    if (Number.isFinite(end)) water(ctx, tile, end);
    ctx.restore();
    const bloom = ease(share(end, 1040, 2100));
    ctx.translate(Math.round(tile * .84), Math.round(tile * .08 * (1 - bloom)));
    ctx.globalAlpha *= bloom;
    prop(ctx, image, 2, tile * 1.32, 0);
}

function water(ctx, tile, end) {
    const size = Math.max(1, Math.round(tile / 31)), alpha = ctx.globalAlpha;
    ctx.fillStyle = '#c4fbff';
    for (let i = 0; i < 3; i++) {
        const t = share(end, 690 + i * 410, 1530 + i * 410);
        ctx.globalAlpha = alpha * Math.sin(Math.PI * t);
        const x = Math.round((.62 - 1.17 * t + .08 * Math.sin(t * 6.28)) * tile);
        ctx.fillRect(x, Math.round((t - .5) * tile * .61), 4 * size, size);
    }
}

function groundContact(ctx, tile, span, base) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,12,19,.52)';
    ctx.beginPath();
    ctx.ellipse(0, tile * base, tile * span, tile * .165, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function garden(ctx, image, tile, time) {
    const open = ease(share(time.end, 245, 2630));
    const exhale = time.still ? 0 : share(time.half, 0, 1450);
    const dusk = (1 - open) * (.65 + .25 * exhale);
    ctx.save();
    ctx.globalAlpha *= 1 - dusk;
    groundContact(ctx, tile, 1.47, -.32);
    prop(ctx, image, 4, tile * 3.8, 0);
    ctx.restore();
    if (!dusk) return;
    for (const side of [-1, 1]) {
        ctx.save();
        const current = time.still ? 0 : .43 * Math.sin(time.now / 1640 + side);
        ctx.translate((side * (.91 + open * 3.1) + current) * tile, (-.74 + current * .23) * tile);
        ctx.scale(2.3, 1);
        glow(ctx, tile * 1.78, side === 1 ? '#828d51' : '#566433', dusk * .71);
        ctx.translate(tile * .26 * side, tile * (.52 + exhale * .23));
        ctx.scale(1.54, .25);
        glow(ctx, tile * 1.6, '#b1b371', dusk * (.34 + .16 * exhale));
        ctx.restore();
    }
}

// Keep the painted fixtures fully visible across phone and desktop crops. Only the unoccupied
// masonry at either end takes the excess width. The original floor and all board coordinates stay fixed.
function altarWall(ctx, stage) {
    const { wall, width, height, small } = stage;
    const cols = wall.naturalWidth || wall.width, rows = wall.naturalHeight || wall.height;
    const srcH = small ? rows : Math.round(stage.ground * rows);
    const ratio = cols / srcH;
    const span = Math.round(Math.min(width * (small ? 1.92 : 1.34), height * (small ? 1.9 : .88)));
    const rise = Math.round(span / ratio), top = stage.y - rise;
    const left = Math.round((width - span) / 2);
    if (top > 0) {
        ctx.fillStyle = '#1e1720';
        ctx.fillRect(0, 0, width, top);
    }
    if (left <= 0) ctx.drawImage(wall, 0, 0, cols, srcH, left, top, span, rise);
    else {
        const edge = Math.round(cols * .17), side = Math.round(span * edge / cols);
        ctx.drawImage(wall, 0, 0, edge, srcH, 0, top, side + left, rise);
        ctx.drawImage(wall, edge, 0, cols - edge * 2, srcH, left + side, top, span - side * 2, rise);
        ctx.drawImage(wall, cols - edge, 0, edge, srcH, left + span - side, top, width - left - span + side, rise);
    }
    if (top > 0) {
        const roof = ctx.createLinearGradient(0, top, 0, top + rise * .27);
        roof.addColorStop(0, '#1e1720');
        roof.addColorStop(1, 'rgba(30,23,32,0)');
        ctx.fillStyle = roof;
        ctx.fillRect(0, top, width, Math.ceil(rise * .27));
    }
    return { x: left, y: top, w: span, rise };
}

function crystal(ctx, unit, beat) {
    ctx.save();
    ctx.scale(unit, unit);
    const tick = Math.round(Math.sin(beat * .45) * 2);
    ctx.fillStyle = '#bce7fb';
    ctx.beginPath();
    ctx.moveTo(-5, 0);
    ctx.lineTo(-1, -11);
    ctx.lineTo(0, -4 + tick);
    ctx.lineTo(-2, 7);
    ctx.fill();
    ctx.fillStyle = '#ddfcff';
    ctx.fillRect(2, 2 + tick, 1, 4);
    ctx.restore();
}

const forks = [
    [[-6,-11],[1,-5],[-4,-4],[2,0],[0,4]],
    [[7,-9],[1,-8],[5,-3],[1,-2],[0,5]],
    [[1,-15],[-2,-7],[3,-5],[0,1],[-1,5]]
];

function rod(ctx, unit, beat) {
    ctx.scale(unit, unit);
    ctx.strokeStyle = '#fff3bc';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (const [x, y] of forks[beat % 3]) ctx.lineTo(x, y);
    ctx.stroke();
}

const hearths = [[.28,.493],[.504,.496],[.751,.367]];
const hearthsSmall = [[.36,.636],[.5,.59],[.636,.377]];
const inks = ['#ff9b35','#bdeaff','#ffdb86'];
function altar(ctx, image, stage, time) {
    const { x, y, w, rise } = altarWall(ctx, stage);
    const positions = stage.small ? hearthsSmall : hearths;
    const beat = time.still ? 0 : Math.floor(time.now / 135);
    for (const [i, point] of positions.entries()) {
        const strength = 1 - share(time.end, 210 + i * 620, 830 + i * 620);
        if (!strength) continue;
        ctx.save();
        ctx.translate(Math.round(x + point[0] * w), Math.round(y + point[1] * rise));
        ctx.globalAlpha *= strength;
        const lit = time.half < 0 ? .61 : .87;
        glow(ctx, w * .071, inks[i], lit + .07 * Math.sin(beat + i));
        const unit = Math.max(1, w / 410);
        if (i === 0) {
            if (beat % 2) ctx.scale(-1, 1);
            prop(ctx, image, 5, w * .071, 0);
        } else if (i === 1) crystal(ctx, unit, beat);
        else rod(ctx, unit, beat);
        ctx.restore();
    }
}

function floorAnchor(p, room, moment) {
    const gx = (room.x0 + room.x1) / 2;
    if (moment.trial === 'trial_3') return p.cellToScreen(gx, room.y0 + .49);
    const bx = moment.position?.gx ?? gx, by = moment.position?.gy ?? room.y0 + 2;
    const x = Math.max(room.x0 + 1, Math.min(room.x1 - 1, bx));
    const y = Math.max(room.y0, by - 1.16);
    return p.cellToScreen(x, y);
}

export function drawTrial(ctx, image, view, p, stage) {
    const { moment, room } = view;
    const end = moment.still && moment.end >= 0 ? Infinity : moment.end;
    const time = { ...moment, end };
    const tile = p.tileW;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (time.trial === 'trial_2') {
        if (room.mirror) { ctx.translate(stage.width, 0); ctx.scale(-1, 1); }
        altar(ctx, image, stage, time);
    }
    else {
        const point = floorAnchor(p, room, time);
        ctx.translate(Math.round(point.x), Math.round(point.y));
        if (time.trial === 'trial_3') garden(ctx, image, tile, time);
        else if (end >= 0) fallen[time.trial](ctx, image, tile, end);
    }
    ctx.restore();
}

const fallen = Object.freeze({ trial_1: imprint, trial_4: blade, trial_5: melt });
