// The first room is the bottom of the well. Keep its single shaft of light in shot on a phone
// even when the floor is much wider than the camera. Do not repeat the bright part across a seam.
export function wellWall(far, bottom, width, dot) {
    const cover = Math.max(width, bottom * far.width / far.height);
    return Math.max(cover, Math.min(width * 1.32, far.width * dot)) / far.width;
}

export function wellOrigin(width, span, centre, parallax) {
    const left = (width - span) / 2 + (centre - width / 2) * parallax;
    return Math.round(Math.max(width - span, Math.min(0, left)));
}

// Cache the soft part once. The ground stays at the spawn point after the player walks away.
function sunlight(document) {
    const light = document.createElement('canvas');
    light.width = 192;
    light.height = 192;
    const ctx = light.getContext('2d');
    const ray = ctx.createLinearGradient(0, 0, 192, 0);
    ray.addColorStop(.04, '#ffd78900');
    ray.addColorStop(.36, '#ffc76f1a');
    ray.addColorStop(.51, '#ffe6a829');
    ray.addColorStop(.68, '#ffe0a519');
    ray.addColorStop(.97, '#ffc76f00');
    ctx.fillStyle = ray;
    ctx.fillRect(0, 0, 192, 152);
    ctx.globalCompositeOperation = 'destination-in';
    const fall = ctx.createLinearGradient(0, 0, 0, 152);
    fall.addColorStop(0, '#0000');
    fall.addColorStop(.48, '#000');
    fall.addColorStop(.83, '#000');
    fall.addColorStop(1, '#0000');
    ctx.fillStyle = fall;
    ctx.fillRect(0, 0, 192, 152);
    ctx.globalCompositeOperation = 'source-over';
    ctx.translate(96, 142);
    ctx.scale(1, .46);
    const pool = ctx.createRadialGradient(0, 0, 15, 0, 0, 96);
    pool.addColorStop(0, '#ffc77549');
    pool.addColorStop(.66, '#e7ab5424');
    pool.addColorStop(1, '#d5943600');
    ctx.fillStyle = pool;
    ctx.fillRect(-96, -96, 192, 192);
    return light;
}

// Use the same two falling leaves as on the title screen, at the scale of a single hand.
function drift(ctx, sheet, now, tile) {
    const size = Math.max(6, Math.round(tile * .24));
    for (let i = 0; i < 3; i++) {
        const period = 5100 + 700 * i;
        const age = (now + i * 1940) % period, t = age / period;
        const frame = Math.floor(age / (149 + 23 * i)) % 12;
        const dx = (i - 1) * .76 + .42 * Math.sin(8 * t + i * 2.85);
        const dy = (i % 2 ? -.45 : .12) - 6.6 * (1 - t);
        ctx.globalAlpha = .84 * Math.min(1, t * 6, (1 - t) * 8);
        ctx.drawImage(sheet, frame * 15, i % 2 * 15, 15, 15, Math.round(tile * dx), Math.round(tile * dy), size, size);
    }
}

export class WellLight {
    constructor(deps) {
        this.deps = deps;
        this.light = null;
        this.sheet = null;
    }

    draw(ctx, room, p, now) {
        const at = p.cellToScreen(room.gx, room.gy), tile = p.tileW;
        if (at.x < -tile * 2 || at.x > p.width + tile * 2) return;
        this.light ??= sunlight(this.deps.document);
        ctx.save();
        ctx.translate(Math.round(at.x), Math.round(at.y + p.actorGroundOffsetY));
        ctx.globalCompositeOperation = 'screen';
        ctx.drawImage(this.light, -tile * 1.85, -tile * 3.55, tile * 3.7, tile * 4.8);
        ctx.globalCompositeOperation = 'source-over';
        if (now !== null) {
            this.sheet ??= this.deps.stageAssetRetry.image('assets/ui/title-leaves.png');
            if (this.deps.stageAssetRetry.loaded(this.sheet)) drift(ctx, this.sheet, now, tile);
        }
        ctx.restore();
    }
}
