import { brokenConduit, poolingSap } from './act-remains.mjs';
import { drawSapPulse } from './boss-revive.mjs';
import { ease, share } from './entrance-timing.mjs';

// Ground clutter belongs to the room, under the telegraphs. Never follow a moving
// enemy with the torn earth, the pipe or the cloth after it has touched the floor.
export class ActGround {
    constructor(sheet, timing) {
        this.sheet = sheet;
        this.timing = timing;
        this.places = new WeakMap();
    }

    draw(ctx, run, p, beat) {
        if (![1,2,3,8].includes(run.act) || !beat?.position) return;
        const { gx, gy, id } = beat.position;
        if (!Number.isFinite(gx) || !Number.isFinite(gy)) return;
        if (this.places.get(run)?.id !== id) this.places.set(run, { gx, gy, id });
        const place = this.places.get(run);
        const at = p.cellToScreen(place.gx, place.gy);
        ctx.save();
        ctx.translate(Math.round(at.x), Math.round(at.y + p.actorGroundOffsetY));
        ctx.imageSmoothingEnabled = false;
        this.paint(ctx, run.act, p.tileW, beat);
        ctx.restore();
        place.beat = beat;
    }

    paint(ctx, act, tile, beat) {
        if (act === 1) return roots(ctx, this.sheet('mane-earth'), tile, beat);
        if (act === 3) return pipe(ctx, this.sheet('inscriptions'), tile, beat);
        if (act === 8) return wind(ctx, this.sheet('veil-gust'), tile, beat);
        const age = beat.half;
        if (age < 0 || beat.end >= 0) return;
        drawSapPulse(ctx, tile, this.timing, { age, showMs: 2870 }, { quiet: beat.still, below: true });
    }

    feed(run, state) {
        const place = this.places.get(run);
        if (!place || place.beat.intro < 0 || place.beat.end >= 0) return;
        state.siphon = place;
    }
}

function roots(ctx, art, tile, beat) {
    if (!art) return;
    const span = Math.round(tile * 5.21);
    ctx.drawImage(art, -Math.round(span / 2), -Math.round(span / 6), span, Math.round(span / 4));
    poolingSap(ctx, tile, beat);
}

const SOCKET_X = 2.26, SOCKET_Y = .51;
function pipe(ctx, image, tile, beat) {
    ctx.translate(Math.round(tile * SOCKET_X), Math.round(tile * SOCKET_Y));
    ctx.scale(-1, 1);
    brokenConduit(ctx, image, tile, beat.end >= 0 && beat.still ? Infinity : beat.end);
}

// Lip offsets in sheet pixels from the authored feet, including the wing stroke.
const MOUTH = {
    walk: [[46,53],[50,51],[46,50],[24,51],[36,52],[43,55]],
    attack: [[55,55],[46,55],[27,60],[74,61],[66,63],[52,51]]
};
const SMALL_MOUTH = {
    idle: [[21,26],[21,27],[21,29],[20,29],[21,29],[21,29],[22,29],[22,28],[21,27]],
    attack: [[21,26],[20,26],[22,27],[20,28],[20,30],[19,30],[20,28],[21,26],[21,27]],
    spell_casting: [[21,26],[20,25],[19,30],[19,31],[17,31],[17,31],[17,30],[18,28],[21,26]]
};

// Curve the proboscis between the actual head and the broken lip of the tube.
// A charge or knockback can carry her out of reach. Never stretch it across the room.
export function drawSiphon(ctx, actor, pose, { dot, position, west, hop, p }) {
    const { gx, gy, beat } = p.siphon, projection = p.projection, tile = projection.tileW;
    const base = projection.cellToScreen(gx, gy);
    const lip = base.x + tile * (SOCKET_X - .51);
    const x = (west ? p.x * 2 - lip : lip);
    const y = base.y + projection.actorGroundOffsetY + tile * (SOCKET_Y - 1.15);
    const mouths = actor.mobileBoss ? SMALL_MOUTH : MOUTH;
    const mouth = mouths[pose.clip]?.[pose.index];
    if (!mouth) return;
    const from = { x: position.x + mouth[0] * dot, y: position.y - dot * (hop + mouth[1]) };
    const far = Math.hypot(x - from.x, y - from.y) / tile;
    if (far > 4.52) return;
    const extend = beat.still ? 1 : ease(share(beat.intro, 0, 460));
    ctx.save();
    ctx.globalAlpha *= 1 - share(far, 3.86, 4.52);
    drink(ctx, from, { x: from.x + (x - from.x) * extend, y: from.y + (y - from.y) * extend }, tile * extend, beat);
    ctx.restore();
}

function drink(ctx, a, b, tile, beat) {
    if (tile < 1) return;
    const floor = Math.max(a.y, b.y) + tile * 1.32;
    const bend = { x: a.x + .24 * tile, y: floor };
    const end = { x: b.x + .34 * tile, y: floor - tile * .32 };
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.bezierCurveTo(bend.x, bend.y, end.x, end.y, b.x, b.y);
    ctx.strokeStyle = '#241e29';
    ctx.lineWidth = Math.max(2, Math.round(tile / 8));
    ctx.stroke();
    ctx.strokeStyle = beat.half < 0 ? '#764d33' : '#e49329';
    ctx.lineWidth = Math.max(1, Math.round(tile / 24));
    ctx.stroke();
    if (beat.half < 0 || beat.still) return;
    for (const offset of [0, .5]) {
        const t = (beat.half / 1140 + offset) % 1, u = 1 - t;
        const x = u*u*u*b.x + 3*t*u*(u*end.x + t*bend.x) + t*t*t*a.x;
        const y = u*u*u*b.y + 3*t*u*(u*end.y + t*bend.y) + t*t*t*a.y;
        const dot = Math.max(2, Math.round(tile / 12));
        ctx.fillStyle = '#fff2ae';
        ctx.fillRect(Math.round(x - dot / 2), Math.round(y - dot / 2), dot, dot);
    }
}

const GUST = [90, 225, 362, 490, 670, 818, 1010];
function gustFrame(age) {
    let frame = 0;
    while (frame < GUST.length && age >= GUST[frame]) frame++;
    return frame;
}

function wind(ctx, art, tile, beat) {
    if (!art) return;
    const age = beat.half;
    if (age < 0 || age >= 1780) return;
    let frame = beat.still && age > 0 ? 2 : 0;
    if (!beat.still) frame = gustFrame(age);
    if (beat.end >= 0) {
        if (beat.still || beat.end >= 630) return;
        ctx.globalAlpha *= 1 - share(beat.end, 0, 630);
    }
    const w = Math.round(tile * 5.7), h = Math.round(w * 40 / 144);
    ctx.globalAlpha *= .91 * share(age, 0, 145) * (1 - share(age, 1080, 1780));
    ctx.scale(-1, 1);
    ctx.drawImage(art, frame * 144, 0, 144, 40, -Math.round(tile * 4.79), -Math.round(h * .82), w, h);
}
