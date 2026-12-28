// Sun encounters keep these props outside the target grid. Only the core that falls
// from Cernunnos uses his last measured position. Neither is a loot pick-up.
const ALTAR = 0, EMBER = 1, CORE = 2, HEARTWOOD = 3;

function stamp(ctx, sheet, index, side, { x, y }) {
    const cell = sheet.naturalHeight;
    ctx.drawImage(sheet, cell * index, 0, cell, cell,
        Math.round(x - side * .5), Math.round(y - side * 122 / 128), side, side);
}

function castLight(ctx, x, y, radius, alpha) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, 'rgba(255,184,65,' + alpha + ')');
    light.addColorStop(.46, 'rgba(239,91,18,' + alpha * .48 + ')');
    light.addColorStop(1, 'rgba(157,49,11,0)');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

function coals(ctx, sheet, at, beat) {
    const { x, y, tile } = at;
    const level = y - .95 * tile;
    stamp(ctx, sheet, ALTAR, Math.round(tile * 2.7), at);
    stamp(ctx, sheet, EMBER, Math.round(tile * 1.92), { x, y:level });
    castLight(ctx, x, level - tile * .27, tile * 1.14, .44 + .14 * beat);
}

function crack(ctx, sheet, at, beat) {
    const { x, y, tile } = at;
    stamp(ctx, sheet, HEARTWOOD, Math.round(tile * 3.2), at);
    castLight(ctx, x, y - tile * .22, tile * .76, .53 + .14 * beat);
}

// A single fall and a short second bounce. The shell stops moving before the two beats of light.
function sapSeed(ctx, sheet, at, beat) {
    const { x, y, tile, age, still } = at;
    const t = still ? 1 : Math.max(0, Math.min(1, (age - 165) / 730));
    const h = t < .73 ? 1.35 * (1 - (t / .73) ** 2) : .17 * Math.sin(Math.PI * (t - .73) / .27);
    const dx = x + at.side * tile * (1 - (1 - t) ** 2), base = y - h * tile;
    ctx.globalAlpha *= Math.min(1, t * 5, Math.max(0, at.remaining / 440));
    ctx.fillStyle = 'rgba(27,10,10,.54)';
    ctx.beginPath();
    ctx.ellipse(dx, y, tile * .52, tile * .115, 0, 0, Math.PI * 2);
    ctx.fill();
    const pulse = still || t < 1 ? 0 : Math.max(0, beat) ** 7;
    const size = Math.round(tile * (1.55 + pulse * .14));
    stamp(ctx, sheet, CORE, size, { x:dx, y:base });
    castLight(ctx, dx, base - size * .22, tile * (1.05 + pulse * .5), .4 + pulse * .52);
}

export function drawOffering(ctx, sheet, at) {
    if (!sheet) return;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const beat = at.still ? 0 : Math.cos(at.now / 185);
    if (at.seed) sapSeed(ctx, sheet, at, beat);
    else if (at.altar) coals(ctx, sheet, at, beat);
    else crack(ctx, sheet, at, beat);
    ctx.restore();
}

export function appendOfferings(deps, owner, room, actors, state) {
    if (!owner.actExploration.source.arena) return;
    const node = owner.atlas?.run?.map.node;
    if (node !== 'apex_archbishop' && node !== 'apex_devourer') return;
    const p = state.gridProj, tile = p.tileW;
    const x = p.mapX + ((room.x0 + room.x1 + 1) * .5 + 2.72) * tile;
    const y = Math.round(p.mapY + room.y0 * p.tileH);
    const offering = { x, y, tile, now:state.now, still:deps.uiDisplay.reducedEffects(), altar:node === 'apex_archbishop' };
    actors.push({ kind:'scenery', id:-3020, y, storyPiece: { offering } });
    const cue = state.storyCue;
    if (cue?.ancient !== 'apex_devourer' || cue.key !== 'defeat') return;
    const spot = p.cellToScreen(cue.gx, cue.gy);
    const foot = spot.y + p.actorGroundOffsetY;
    const side = spot.x > p.width - 2.2 * tile ? -1 : 1;
    const seed = { ...offering, x:spot.x, y:foot, age:cue.age, remaining:cue.duration - cue.age, side, seed:true };
    actors.push({ kind:'scenery', id:-3021, y:foot + .01, storyPiece:{ offering:seed } });
}
