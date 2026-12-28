import { drawInscription } from './inscription-props.mjs';
import { ease, share } from './entrance-timing.mjs';

// The sap in the mane, the broken conduit and the wound are at the feet of the actors.
// No hit areas, targets, loot, or independent clocks survive the shot.
function pool(ctx, radius, ink) {
    ctx.fillStyle = ink;
    for (const [x, y, w, h] of [[0,0,1,.23],[.83,.08,.54,.15],[-.2,.17,.53,.13],[1.72,.06,.1,.055]]) {
        ctx.beginPath();
        ctx.ellipse(x * radius, y * radius, w * radius, h * radius, 0, 0, Math.PI * 2);
        ctx.fill();
    }
}

function resin(ctx, x, y, size) {
    const d = Math.max(1, Math.round(size));
    ctx.fillStyle = '#a25417';
    ctx.fillRect(x - d, y - 2 * d, d * 2, d * 4);
    ctx.fillRect(x - 2 * d, y - d, d * 4, d * 2);
    ctx.fillStyle = '#ffb731';
    ctx.fillRect(x - d, y - d, d * 2, d * 2);
    ctx.fillStyle = '#fff8c2';
    ctx.fillRect(x, y - d, d, d);
}

function fromMane(ctx, tile, age, reduced) {
    const t = share(age, 630, 2600);
    if (!t) return;
    ctx.translate(0, -tile * .55);
    const halo = ctx.createRadialGradient(0, 0, 0, 0, 0, tile * .63);
    halo.addColorStop(0, 'rgba(255,207,95,.84)');
    halo.addColorStop(1, 'rgba(204,111,21,0)');
    ctx.fillStyle = halo;
    ctx.globalAlpha *= ease(t);
    ctx.fillRect(-tile, -tile, tile * 2, tile * 2);
    if (reduced) return;
    const alpha = ctx.globalAlpha;
    for (let i = 0; i < 10; i++) {
        const up = share(age - 580 - i * 195, 0, 1580);
        if (up === 0 || up === 1) continue;
        const x = Math.round(tile * (.14 * Math.sin(5 * up + i) + (i % 3 - 1) * .23));
        const y = Math.round(-tile * (up * up * 2.9 + up * .51));
        ctx.globalAlpha = alpha * (1 - share(up, .59, 1));
        resin(ctx, x, y, tile / (i % 3 ? 33 : 19));
    }
}

export function poolingSap(ctx, tile, mark) {
    if (mark.half < 0) return;
    const rise = mark.still ? 1 : ease(share(mark.half, 30, 1480));
    const drain = mark.end < 0 ? 0 : mark.still ? 1 : ease(share(mark.end, 790, 2600));
    const r = tile * 1.27 * rise * (1 - drain);
    if (r <= 0) return;
    ctx.translate(-.11 * tile, tile * .21);
    pool(ctx, r * .99, '#652e17');
    pool(ctx, r * .91, '#be6f20');
    pool(ctx, r * .795, '#f4bd45');
    pool(ctx, r * .64, '#ffdb74');
    const glint = mark.still ? .35 : Math.sin(mark.half * .004) * .27 + .58;
    ctx.fillStyle = '#fff8db';
    ctx.fillRect(Math.round(-r * .7), Math.round(r * .052), Math.round(r * .38 * glint), Math.max(1, Math.round(r / 28)));
    ctx.fillRect(Math.round(r * .83), Math.round(-r * .017), Math.round(r * .28 * glint), Math.max(1, Math.round(r / 25)));
}

export function brokenConduit(ctx, image, tile, age) {
    if (!image) return;
    tornFloor(ctx, tile * .65);
    drawInscription(ctx, image, { inscription: 15, x: 0, y: 0 }, tile);
    if (age < 380) return;
    ctx.translate(tile * .5, 0);
    const spill = ease(share(age, 960, 2940));
    pool(ctx, tile * .59 * spill, '#ac511b');
    pool(ctx, tile * .43 * spill, '#efa735');
    if (!Number.isFinite(age)) return;
    const drip = (age - 380) % 660 / 660;
    resin(ctx, 0, Math.round(-tile * .82 * (1 - drip * drip)), tile / 22);
}

function sapless(ctx, tile, age) {
    const stain = ease(share(age, 1800, 2970));
    ctx.translate(-tile * .34, tile * .04);
    pool(ctx, tile * .73 * stain, '#361a24');
    pool(ctx, tile * .52 * stain, '#762734');
}

function tornFloor(ctx, tile) {
    ctx.save();
    ctx.scale(tile, tile);
    ctx.fillStyle = '#2d211f';
    ctx.beginPath();
    for (const [x,y] of [[-1.6,.17],[-.77,-.03],[-.98,-.12],[-.47,-.12],[.26,-.22],
        [.68,-.07],[1.53,-.12],[.68,.07],[.91,.2],[.29,.12],[-.42,.22],[-.56,.07]]) ctx.lineTo(x,y);
    ctx.fill();
    ctx.strokeStyle = '#bb9765';
    ctx.lineWidth = .04;
    ctx.beginPath();
    ctx.moveTo(-.77,.05);
    ctx.lineTo(-.45,.22);
    ctx.lineTo(.24,.13);
    ctx.stroke();
    ctx.restore();
}

export function drawRemains(ctx, cue, pose) {
    const { x, y, tile, facing } = pose;
    const act = cue.run.act;
    if (![1,4].includes(act) || !['defeat','class'].includes(cue.key)) return;
    const age = cue.reduced || cue.key !== 'defeat' ? Infinity : cue.age;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(facing === 'west' ? 1 : -1, 1);
    if (act === 1) fromMane(ctx, tile, age, cue.reduced);
    if (act === 4) sapless(ctx, tile, age);
    ctx.restore();
}
