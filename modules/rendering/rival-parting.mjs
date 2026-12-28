import { share } from './entrance-timing.mjs';

// Both sheets follow the six entries, in order, starting with the second fruit.
const SLOT = /* @__PURE__ */ Object.freeze({ rival_overheat: 0, rival_dull: 1, rival_glutton: 2, rival_afterimage: 3, rival_backedge: 4, rival_masterwork: 5 });
const ORIGINAL = /* @__PURE__ */ Object.freeze({ w: 212, h: 128, feet: [106, 123], cols: 6 });
const PIXEL = /* @__PURE__ */ Object.freeze({ w: 76, h: 48, feet: [38, 46], cols: 6 });

export const hasRivalPose = zoneId => Object.hasOwn(SLOT, zoneId);

export function rivalFall(cue, source, small) {
    if (!source || cue.key !== 'defeat' || !cue.ended) return null;
    const index = SLOT[cue.rival];
    if (index === undefined || (!cue.reduced && cue.age < 152)) return null;
    return { index, source, clip: small ? PIXEL : ORIGINAL, rival: cue };
}

// Work in the original sheet's coordinates, inside the roster's facing transform.
// During the farewell all motion uses the same paused clock as the subtitle.
export function paintRival(ctx, dots, art, from, at) {
    const age = Math.max(0, art.rival.age - 152), fx = EFFECTS[art.index];
    if (art.index === SLOT.rival_afterimage && !art.rival.reduced) return loseShape(ctx, dots, art, from, at);
    dots.blit(ctx, art.source, from, at, true);
    if (art.rival.reduced || !fx) return;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(at.scale * from.w / ORIGINAL.w, at.scale * from.h / ORIGINAL.h);
    fx(ctx, age);
    ctx.restore();
}

function mote(ctx, x, y, size, tone) {
    ctx.fillStyle = tone;
    ctx.fillRect(Math.round(x), Math.round(y), size, size);
}

function heat(ctx, ms) {
    const opacity = ctx.globalAlpha;
    for (let i = 0; i < 14; i++) {
        const u = share(ms, i * 85, i * 85 + 730);
        if (u <= 0 || u >= 1) continue;
        ctx.globalAlpha = opacity * (1 - u * u);
        const x = 84 + i * 31 % 53 - u * 24, y = 69 + i * 23 % 19 - u * 81;
        mote(ctx, x, y, 6, '#e25e23');
        mote(ctx, x + 1, y, 4, '#ffe699');
    }
}

// Follow the pre-painted fracture down the breastplate.
function fissure(ctx, ms) {
    const line = [[121,55],[121,65],[112,71],[114,75],[104,81],[100,86]];
    ctx.globalAlpha *= 1 - share(ms, 580, 1430);
    ctx.strokeStyle = '#ffe3a9';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(...line[0]);
    for (let i = 1; i < line.length && i * 94 <= ms; i++) ctx.lineTo(...line[i]);
    ctx.stroke();
}

// The last drops never quite reach the hand.
function hunger(ctx, ms) {
    const opacity = ctx.globalAlpha;
    for (let i = 0; i < 3; i++) {
        const u = share(ms, i * 170, i * 170 + 1060);
        if (u <= 0 || u >= 1) continue;
        const x = 167 + 21 * i - (45 + i * 18) * u;
        const y = 119 - (47 - 9 * i) * Math.sin(Math.PI * u);
        ctx.globalAlpha = opacity * (1 - share(u, .76, 1));
        mote(ctx, x, y, 6, '#bb622f');
        mote(ctx, x, y - 1, 4, '#ffdb83');
    }
}

// Release the hand first. The lighter plate and cloak lose opacity together,
// while the sword on the ground stays solid to the end of the shot.
function loseShape(ctx, dots, art, from, at) {
    const age = art.rival.age, t = share(age, 350, 1100);
    const dx = from.w * at.scale / ORIGINAL.w, dy = from.h * at.scale / ORIGINAL.h;
    const other = share(age, 1140, 2250);
    ctx.save();
    ctx.beginPath();
    ctx.rect(at.x, at.y, dx * (181 - 61 * t), dy * 128);
    ctx.clip();
    ctx.globalAlpha *= 1 - other;
    dots.blit(ctx, art.source, from, at, true);
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(at.x + dx * 135, at.y + dy * 105, dx * 62, dy * 23);
    ctx.clip();
    dots.blit(ctx, art.source, from, at, true);
    ctx.restore();
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.scale(dx, dy);
    scatter(ctx, age);
    ctx.restore();
}

function scatter(ctx, age) {
    const alpha = ctx.globalAlpha;
    for (let i = 0; i < 23; i++) {
        const hand = i < 8;
        const u = share(age - (hand ? 465 + i * 80 : 860 + i * 42), 0, 636);
        if (u <= 0 || u >= 1) continue;
        const x = hand ? 168 - i * 6 : 48 + (i * 19 % 62);
        const y = hand ? 56 + (i % 4) * 2 : 42 + (i * 37 % 68);
        ctx.globalAlpha = alpha * (1 - u * u);
        mote(ctx, x + u * (4 + i % 3) * 3, y - u * 38, Math.ceil(5 - 3 * u), i % 2 ? '#e8c1f4' : '#a579b5');
    }
}

// Three veins trace the actual roots of the ruined courtyard, before room mirroring.
const BARK = [
    [[314,115],[330,109],[352,91],[359,66]],
    [[381,143],[400,120],[404,107],[396,88],[399,65]],
    [[459,135],[433,113],[422,88],[424,65]]
];

function runnel(ctx, path, cycle) {
    const head = cycle * path.length;
    for (let i = 1; i < path.length; i++) {
        const [x, y] = path[i - 1], [u, v] = path[i];
        const t = head - i + 1, spread = Math.max(0, 1 - Math.abs(t - .5) * .82);
        ctx.strokeStyle = spread > .48 ? '#ffcd67' : '#aa6434';
        ctx.lineWidth = spread > .48 ? 2.5 : 1.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(u, v);
        ctx.stroke();
        if (t >= 0 && t < 1) mote(ctx, x + (u - x) * t - 1.5, y + (v - y) * t, 4, '#fff3c2');
    }
}

export function courtSap(ctx, far, moment, file) {
    if (moment?.rival !== 'rival_backedge' || !moment.position || file !== 'act-06-boss.png') return;
    if (moment.end >= 1100) return;
    const time = moment.still ? 570 : moment.now - Math.max(0, moment.end);
    ctx.save();
    ctx.globalAlpha *= .88 * (1 - share(moment.end, 0, 1100));
    ctx.translate(far.x, far.y);
    ctx.scale(far.w / 710, far.w / 710);
    for (let i = 0; i < BARK.length; i++) runnel(ctx, BARK[i], (time + i * 520) % 1450 / 1450);
    ctx.restore();
}

function blade(ctx, ms) {
    if (ms > 425) return;
    ctx.globalAlpha *= 1 - ms / 425;
    ctx.fillStyle = '#ffe6a1';
    ctx.fillRect(172, 120, 4, 2);
    for (const d of [-1, 1]) {
        mote(ctx, 174 + d * ms * .065, 119 - 12 * Math.sin(ms / 425 * Math.PI), 3, '#efba69');
    }
}

const EFFECTS = [heat, fissure, hunger, null, null, blade];
