import { CHAOS_SHADOW } from '../data/clear-values.mjs';
import { share } from './entrance-timing.mjs';

// This is the visitor after the fifth floor, never a target or a second boss.
const W = 72, H = 96;
const FOE = [0, 0, 1, 2, 2, 3];
const FIRE = [0, 1, 2, 1, 0, 3, 2, 0];
const stamp = (ctx, sheet, source, alpha, scale) => {
    if (alpha <= 0) return;
    const { slot, row, x, y } = source;
    const foot = row ? 82 : 87, center = row ? 36 : 27;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.drawImage(sheet, slot * W, row * H, W, H, Math.round(x - center * scale),
        Math.round(y - foot * scale), Math.round(W * scale), Math.round(H * scale));
    ctx.restore();
};

function edgeLight(ctx, x, y, radius, strength) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, 'rgba(255,205,133,' + strength + ')');
    glow.addColorStop(1, 'rgba(207,113,75,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function dark(ctx, sheet, stage, age) {
    const step = Math.floor(share(age, 820, 1810) * FOE.length);
    if (step >= FOE.length) return;
    const alpha = share(age, 260, 600) * (1 - share(age, 1410, 1810));
    const shift = share(age, 1040, 1780) * stage.reach * .36;
    const x = stage.reach + shift, y = -stage.tile * .08;
    edgeLight(ctx, x - stage.tile * .25, y - stage.tile, stage.tile * 1.46, .48 * alpha);
    stamp(ctx, sheet, { slot:FOE[step], row:0, x, y }, alpha * .98, stage.tile * .029);
}

// Flame starts next to the hero. Each tongue burns out where the next one begins.
function kindle(ctx, sheet, stage, age) {
    const { tile, reach } = stage;
    for (let i = 0; i < 6; i++) {
        const t = age - 680 - i * 292;
        if (t < 0 || t >= 998) continue;
        const slot = FIRE[(Math.floor(t / 109) + i) % FIRE.length], u = i / 5;
        const x = tile * .4 + u * (reach + tile * .6), y = -tile * (.05 + u * u * 1.2);
        const a = share(t, 0, 166) * (1 - share(t, 637, 998));
        edgeLight(ctx, x, y - tile * .21, tile * .64, .43 * a);
        stamp(ctx, sheet, { slot, row:1, x, y }, a, tile * (.014 + a * .005 - .005 * u));
    }
}

export function drawShadow(ctx, sheet, cue, state) {
    if (!sheet || cue.key !== 'defeat') return;
    const { playerPos, gridProj, width } = state;
    const size = Math.min(gridProj.tileW, width / 6);
    // The camera crosses the centre as the last target drops. Face the same cell throughout.
    const right = gridProj.cellToScreen(cue.gx, cue.gy).x >= playerPos.x - size * .45;
    const stage = { tile:size, reach:size * 1.85 };
    const age = cue.age + CHAOS_SHADOW.leadMs - 500;
    ctx.save();
    ctx.translate(Math.round(playerPos.x), Math.round(playerPos.y));
    ctx.scale(right ? 1 : -1, 1);
    ctx.imageSmoothingEnabled = false;
    if (cue.reduced) ctx.globalAlpha *= 1 - share(cue.age, 700, 1700);
    dark(ctx, sheet, stage, cue.reduced ? 755 : age);
    kindle(ctx, sheet, stage, cue.reduced ? 1280 : age);
    ctx.restore();
}
