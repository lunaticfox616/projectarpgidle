import { ease, share } from './entrance-timing.mjs';

// The rear of the boss room is terrain, not an entrance the hero can interact with.
// Keep its depth and horizon in room coordinates even as the camera moves.
const VEIL = 'assets/stage-scenes/root-seal-v3/regions/act-08-front.png';

function endAge(run, cue) {
    if (run.status !== 'cleared') return 0;
    if (!cue || cue.reduced) return Infinity;
    if (cue.key === 'defeat') return cue.age;
    return cue.key === 'class' ? Infinity : 0;
}

function shedLeaves(ctx, tile, age, count = 9) {
    const dot = Math.max(1, Math.round(tile / 46)), alpha = ctx.globalAlpha;
    for (let i = 0; i < count; i++) {
        const t = share(age - i * 62, 0, 1350 + i * 60);
        if (t === 0 || t === 1) continue;
        const side = i % 2 ? -1 : 1;
        const x = Math.round(side * tile * ((.21 + (i % 4) * .19) * ease(t) + Math.sin(i + 7 * t) * .18));
        const y = Math.round(tile * (1.81 * t * t - .23 * Math.sin(t * 3.14)));
        ctx.globalAlpha = alpha * (1 - share(t, .6, 1));
        ctx.fillStyle = '#815330';
        ctx.fillRect(x, y, 4 * dot, 2 * dot);
        ctx.fillStyle = '#e1aa5e';
        ctx.fillRect(x + dot, y - dot, 3 * dot, 2 * dot);
        ctx.fillStyle = '#ffdfa2';
        ctx.fillRect(x + (t * 6 % 2 < 1 ? dot : 3 * dot), y - dot, 2 * dot, dot);
    }
    ctx.globalAlpha = alpha;
}

// The intact cocoon that left the Crossing opens only after the two boughs let go.
function opening(ctx, image, tile, age) {
    if (!image) return;
    const frame = age < 620 ? 0 : age < 1110 ? 1 : 2;
    const w = Math.round(tile * 2.12), h = Math.round(w * 244 / 192);
    ctx.drawImage(image, frame * 192, 0, 192, 244, -Math.round(w / 2), -h, w, h);
    if (age <= 620 || age >= 2840) return;
    const light = share(age, 620, 1130) * (1 - share(age, 1480, 2840));
    cocoonLight(ctx, 0, -h * .445, w, light);
}

export function cocoonLight(ctx, x, y, w, light) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.globalAlpha *= light;
    const gold = ctx.createRadialGradient(0, 0, 0, 0, 0, w * .51);
    gold.addColorStop(0, '#fffadc');
    gold.addColorStop(.42, 'rgba(255,213,113,.74)');
    gold.addColorStop(1, 'rgba(243,170,75,0)');
    ctx.fillStyle = gold;
    ctx.fillRect(-w, -w, w * 2, w * 2);
    ctx.restore();
}

// The lower twig is behind the crossing. Keep the split on the front limb,
// in its 128-pixel source coordinates so the cut stays put through the recoil.
function splitBark(ctx, size, shake, age) {
    if (shake < 240 || age >= 680) return;
    const t = share(shake, 240, 515), dot = Math.max(1, Math.round(size / 128));
    const n = Math.ceil(11 * t);
    ctx.save();
    ctx.translate(-Math.round(size * .75), -Math.round(size * 124 / 128));
    ctx.globalAlpha *= 1 - share(age, 320, 680);
    for (let i = 0; i < n; i++) {
        const x = Math.round((36 - Math.floor(i * .89) + (i > 5 ? 2 : 0)) * size / 128);
        const y = Math.round((40 + i) * size / 128);
        ctx.fillStyle = '#70362f';
        ctx.fillRect(x - dot, y, dot * 4, dot);
        ctx.fillStyle = i < n - 2 ? '#ffb548' : '#fff1af';
        ctx.fillRect(x, y, dot * 2, dot);
    }
    ctx.restore();
}

function branchStrain(half) {
    if (half < 0 || half >= 1250) return 0;
    const tug = share(half, 0, 295);
    const settle = share(half, 295, 1250);
    return -.048 * tug * tug * Math.cos(settle * 13) * (1 - settle) ** 3;
}

function drawBoughs(ctx, image, tile, age, half) {
    const size = Math.round(tile * 3.3);
    const strain = branchStrain(half) * (1 - share(age, 0, 365));
    ctx.save();
    ctx.beginPath();
    ctx.rect(-size * 2, -size * 1.6, size * 4, size * 1.6 + 1);
    ctx.clip();
    for (const side of [-1, 1]) {
        const release = ease(share(age, side < 0 ? 365 : 460, 1480));
        ctx.save();
        ctx.globalAlpha *= 1 - share(age, 775, 1400);
        ctx.translate(Math.round(side * tile * 1.63), 0);
        if (release || strain) ctx.rotate(side * (release * .81 + strain));
        // Each branch has its own planted pivot. The torn ends meet over the bud.
        ctx.drawImage(image, side < 0 ? 0 : 128, 0, 128, 128,
            -Math.round(size * (side < 0 ? .25 : .75)), -Math.round(size * 124 / 128), size, size);
        if (side === 1) splitBark(ctx, size, half, age);
        ctx.restore();
    }
    ctx.restore();
}

function lastBranch(ctx, image, tile, age, half) {
    if (!image || age > 2950) return;
    drawBoughs(ctx, image, tile, age, half);
    ctx.translate(0, -tile * 2.03);
    if (half >= 320 && half < 2040 && !age) shedLeaves(ctx, tile, half - 320, 3);
    const cut = share(age, 230, 635);
    if (cut > 0 && cut < 1) {
        ctx.save();
        ctx.rotate(-.74);
        ctx.globalAlpha *= Math.sin(cut * Math.PI);
        const span = Math.round(tile * (1.2 + cut * 1.18));
        ctx.fillStyle = '#ffd682';
        ctx.fillRect(-span / 2, -2, span, 4);
        ctx.fillStyle = '#fff8d2';
        ctx.fillRect(-span / 2, -1, span, 2);
        ctx.restore();
    }
    shedLeaves(ctx, tile, age - 320);
}

function sunlitSteps(ctx, canopy, tile, t) {
    const h = tile * 2.38, w = tile * .78;
    ctx.beginPath();
    ctx.moveTo(-w, 0);
    ctx.lineTo(-w, -h * .63);
    ctx.quadraticCurveTo(-w, -h, 0, -h);
    ctx.quadraticCurveTo(w, -h, w, -h * .63);
    ctx.lineTo(w, 0);
    ctx.clip();
    ctx.fillStyle = '#e8c995';
    ctx.fillRect(-w, -h, w * 2, h);
    if (canopy) ctx.drawImage(canopy, 491, 0, 291, 309, -w, -h, w * 2, h * .73);
    const edge = ctx.createLinearGradient(-w, 0, w, 0);
    edge.addColorStop(0, 'rgba(56,34,62,.85)');
    edge.addColorStop(.48, 'rgba(255,213,153,.04)');
    edge.addColorStop(1, 'rgba(56,34,62,.8)');
    for (let i = 0; i < 6; i++) {
        const r = i / 6;
        const y = Math.round(-h * .38 * (1 - (1 - r) ** 1.6));
        const top = Math.round(-h * .38 * (1 - (1 - r - 1/6) ** 1.6));
        ctx.fillStyle = i % 2 ? '#b78564' : '#a57461';
        ctx.fillRect(-w, top, w * 2, y - top);
        ctx.fillStyle = i < t * 7 ? '#ffe5a6' : '#e1b186';
        ctx.fillRect(-w, top, w * 2, Math.max(1, Math.round((y - top) * .44)));
    }
    ctx.fillStyle = edge;
    ctx.fillRect(-w, -h, w * 2, h);
}

function drawVeil(ctx, image, tile, age, canopy) {
    const t = share(age, 360, 2030);
    const size = Math.round(tile * 3.65);
    ctx.fillStyle = 'rgba(53,29,49,.38)';
    ctx.beginPath();
    ctx.ellipse(0, -tile * .08, tile * 1.51, tile * .14, 0, 0, 2 * Math.PI);
    ctx.fill();
    if (t) {
        ctx.save();
        sunlitSteps(ctx, canopy, tile, t);
        ctx.restore();
    }
    ctx.imageSmoothingEnabled = false;
    const frame = Math.min(8, Math.floor(t * 9));
    ctx.drawImage(image, frame * 256, 0, 256, 256, -Math.round(size / 2), -Math.round(size * 238 / 256), size, size);
}

export class ActPassages {
    constructor(deps, sheet) {
        this.assets = deps.stageAssetRetry;
        this.sheet = sheet;
        this.veil = null;
        this.canopy = null;
        this.tension = new WeakMap();
    }

    observe(run, moment) {
        const age = moment?.half ?? -1;
        this.tension.set(run, moment?.still && age >= 0 ? Infinity : age);
    }

    append(run, room, actors, state) {
        if (run.act !== 8 && run.act !== 10) return;
        const at = endAge(run, state.storyCue?.run === run ? state.storyCue : null);
        const arch = run.act === 8;
        const p = state.gridProj;
        const x = Math.round(p.mapX + (room.x0 + room.x1 + 1) * .5 * p.tileW);
        const y = Math.round(p.mapY + room.y0 * p.tileH + p.tileH * .09);
        // Leave the upper HUD clear even when a full-size tile fills a shallow room.
        const tile = arch ? p.tileW : Math.min(p.tileW, Math.max(p.tileW * .54, (y - state.height * .14) / 3.25));
        const half = this.tension.get(run) ?? -1;
        actors.push({ kind: 'scenery', id: -3012, y, storyPiece: { passage: true, arch, x, y, at, tile, half } });
    }

    draw(ctx, piece) {
        const { tile } = piece;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.imageSmoothingEnabled = false;
        if (piece.arch) {
            this.veil ??= this.assets.image(VEIL);
            this.canopy ??= this.assets.image('assets/ui/region-cards/act-09.webp');
            if (this.assets.loaded(this.veil)) drawVeil(ctx, this.veil, tile, piece.at, this.assets.loaded(this.canopy) ? this.canopy : null);
        } else {
            opening(ctx, this.sheet('mother-cocoon'), tile, piece.at);
            lastBranch(ctx, this.sheet('wheel-boughs'), tile, piece.at, piece.half);
        }
        ctx.restore();
    }
}

// At the Crossing the cocoon leaves intact. Its opening belongs to the next act.
export function riseAtCrossing(cue, y, tile) {
    if (cue.key === 'class') return { y, alpha: 0 };
    if (cue.key !== 'defeat') return { y, alpha: 1 };
    const t = share(cue.age, 1100, Math.max(1650, cue.duration - 190));
    const lift = t * t * (2 - t);
    const pulse = share(cue.age, 160, 860) * (1 - share(t, 0, .76));
    const light = cue.reduced ? 0 : pulse * .72;
    return { y: cue.reduced ? y : Math.round(y - lift * (Math.max(0, y) + tile)), alpha: 1 - share(t, .74, 1), light };
}
