// The pulse Bern hears at the gate returns beneath the deaconess. Follow the story clock in both shots.
const unit = v => Math.max(0, Math.min(1, v));

function seam(ctx, span, at) {
    // Taper into the grain. The two forks are breaks in the floor, not a detached cable.
    const fissure = (coords, fill) => {
        ctx.beginPath();
        for (const [x,y] of coords) ctx.lineTo(Math.round(x * span), Math.round(y * span));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
    };
    const gold = ctx.createLinearGradient(0, 0, span, 0);
    const head = 1 - at;
    gold.addColorStop(unit(head - .18), '#bc7831');
    gold.addColorStop(head, '#fff4c1');
    gold.addColorStop(unit(head + .12), '#d79943');
    gold.addColorStop(1, 'rgba(143,71,23,0)');
    fissure([[-.26,.06],[.08,-.048],[.34,-.019],[.43,-.024],[.61,.066],[.74,.05],[1,.119],
        [.7,.10],[.59,.13],[.38,.045],[.18,.061],[.07,.03]], '#452a1d');
    fissure([[.35,.02],[.46,-.067],[.64,-.098],[.49,-.037],[.408,.025]], '#633e24');
    fissure([[-.18,.04],[.09,-.018],[.4,.004],[.61,.085],[.75,.071],[.97,.113],
        [.71,.09],[.6,.108],[.39,.032],[.19,.043],[.09,.004]], gold);
    fissure([[.36,.02],[.463,-.044],[.57,-.073],[.48,-.032],[.39,.022]], gold);
}

function risingSap(ctx, tile, at) {
    const alpha = ctx.globalAlpha, dot = Math.max(1, Math.round(tile / 26));
    for (let i = 0; i < 11; i++) {
        const life = unit(at * 1.85 - (i * 7 % 11) * .065);
        if (!life || life === 1) continue;
        const side = i % 2 ? 1 : -1;
        const x = Math.round(tile * side * (.42 + .085 * (i % 4)) * (1 - .43 * life));
        const y = Math.round(-tile * life * (1 + (i % 5) * .16));
        ctx.globalAlpha = alpha * Math.sin(life * Math.PI);
        ctx.fillStyle = '#ce7b27';
        ctx.fillRect(x - dot, y, dot * 3, dot * 3);
        ctx.fillStyle = '#fff1b5';
        ctx.fillRect(x, y, dot, dot * 2);
    }
    ctx.globalAlpha = alpha;
}

function pulse(ctx, tile, amount) {
    const r = tile * (1.04 + .3 * amount);
    ctx.save();
    ctx.scale(1, .32);
    ctx.globalAlpha *= .47 + amount * .52;
    ctx.globalCompositeOperation = 'lighter';
    const light = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    light.addColorStop(0, 'rgba(255,223,137,.92)');
    light.addColorStop(.55, 'rgba(211,116,23,.56)');
    light.addColorStop(1, 'rgba(178,87,11,0)');
    ctx.fillStyle = light;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
}

export function drawSapPulse(ctx, tile, timing, { age, showMs }, { quiet, below }) {
    const { fillMs, beatMs } = timing;
    const at = (age - beatMs) / fillMs;
    const fade = unit(Math.min((at + .56) * 5, (showMs - age) / 540, (1.38 - at) * 2));
    if (!fade) return;
    ctx.globalAlpha *= fade;
    ctx.save();
    if (below) ctx.transform(1, .072, 0, 1, 0, 0);
    seam(ctx, tile * (below ? 1.65 : 1.8), quiet ? 1 : unit(1 + at * 1.8));
    ctx.restore();
    pulse(ctx, tile, quiet ? .2 : Math.max(0, 1 - Math.abs(at - .07) * 3.4));
    if (!below && !quiet) risingSap(ctx, tile, at);
}

export function createBossRevive(deps) {
    function underfoot(ctx, actor, state, line, quiet) {
        const tile = state.gridProj.tileW;
        const side = actor.x > state.playerPos.x ? -1 : 1;
        ctx.save();
        ctx.translate(Math.round(actor.x + side * tile * .29), Math.round(actor.y + tile * .12));
        ctx.scale(side, 1);
        drawSapPulse(ctx, tile, deps.STAGE_BOSS_REVIVAL, line, { quiet, below: true });
        ctx.restore();
    }

    function draw(ctx, scene, info, age, showMs) {
        if (!scene.projection) return;
        const point = scene.projection.cellToScreen(info.gx, info.gy);
        ctx.save();
        ctx.translate(Math.round(point.x), Math.round(point.y + scene.projection.actorGroundOffsetY));
        ctx.scale(point.x > scene.light.x ? 1 : -1, 1);
        drawSapPulse(ctx, scene.tileW, deps.STAGE_BOSS_REVIVAL, { age, showMs }, { quiet: scene.storyCue?.reduced, below: false });
        ctx.restore();
    }
    return Object.freeze({ draw, underfoot });
}
