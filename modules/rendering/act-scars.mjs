import { ease, share } from './entrance-timing.mjs';

function splitTrunk(ctx, image, tile, age, crack) {
    if (!image) return;
    if (!crack) return;
    const lift = ease(share(age, 690, 2260));
    const scale = tile * 2.8 / 160;
    const w = Math.round(tile * 3.5 * crack);
    const left = -Math.round(w / 2);
    const edge = Math.round(w / 8);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, 128, 0, 128, 32, left, -edge, w, edge * 2);
    if (!lift) return;
    // The tip emerges through the same opening as the stem. Occlude the cut end under the near lip.
    ctx.save();
    ctx.beginPath();
    ctx.rect(-tile * 2, -tile * 3, tile * 5, tile * 3);
    ctx.clip();
    const x = Math.round((-36 - 54 * (1 - lift)) * scale);
    const y = Math.round((3 - 152 * lift) * scale);
    ctx.drawImage(image, 0, 0, 128, 160, x, y, Math.round(128 * scale), Math.round(160 * scale));
    ctx.restore();
    ctx.drawImage(image, 128, 16, 128, 16, left, 0, w, edge);
    const trails = share(age, 790, 1770);
    if (!trails || trails === 1) return;
    ctx.fillStyle = '#9a7453';
    for (let i = 0; i < 7; i++) {
        const up = 4 * trails * (1 - trails);
        const x = tile * (i - 3) * .38 * trails;
        const y = -tile * up * (i % 3 + 1) * .34;
        ctx.fillRect(Math.round(x), Math.round(y), Math.round(tile * .1), Math.round(tile * .06));
    }
}

// Keep the same piece of bark on the floor even as the herald walks, the camera pans or the game pauses.
export class HeraldScar {
    constructor() { this.scars = new WeakMap(); }

    remember(run, beat) {
        if (this.scars.has(run)) return true;
        if (!beat?.position || (beat.half < 0 && beat.end < 0)) return false;
        const { gx, gy } = beat.position;
        if (!Number.isFinite(gx) || !Number.isFinite(gy)) return false;
        this.scars.set(run, { gx, gy, early: beat.half >= 0 && beat.end < 0 });
        return true;
    }

    draw(ctx, sheet, p, run, beat) {
        if (!beat || !this.remember(run, beat)) return;
        const scar = this.scars.get(run), death = beat.end;
        const age = beat.still && death >= 0 ? Infinity : death;
        const width = scar.early ? share(beat.half, 0, 530) : share(age, 430, 1050);
        const tear = beat.still || (scar.early && death >= 0) ? 1 : ease(width);
        const spot = p.cellToScreen(scar.gx + .94, scar.gy);
        ctx.save();
        ctx.translate(Math.round(spot.x), Math.round(spot.y + p.actorGroundOffsetY - p.tileW * .35));
        splitTrunk(ctx, sheet('split-trunk'), p.tileW, age, tear);
        ctx.restore();
    }
}
