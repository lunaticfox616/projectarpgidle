import { share } from './entrance-timing.mjs';

// Replace only the far wall of each named arena. The original floor, cover and grid stay in sync.
const tidefire = 'ancient-tidefire.png';
const walls = Object.freeze({
    apex_archbishop: ['underworld', 'hearth'], pinnacle_underking: ['underworld', 'crucible', tidefire],
    pinnacle_sky: ['sky', 'summit'], cosmos_astra: ['cosmos', 'lunette'],
    pinnacle_observer: ['beyond', 'origin'],
    pinnacle_leviathan: ['ocean-trench', null, tidefire]
});

function entryVista(zone, region, small) {
    if (zone.type !== 'act' || region !== 'act-10') return null;
    return { file: (small ? 'mobile/' : '') + 'wheel-approach.png', detail: null };
}

export const ancientBackdrop = (zone, view, small) => {
    if (!zone) return null;
    if (view.room.role === 'entry') return entryVista(zone, view.map.region, small);
    if (view.room.role !== 'boss') return null;
    const wall = walls[zone.atlasStages ?? zone.id];
    if (!wall || view.map.region !== wall[0]) return null;
    const file = wall[1] && (small ? 'mobile/' : '') + 'ancient-' + wall[1] + '-far.png';
    return { file, detail: wall[2] };
};

// Keep the eclipse circular on a wide monitor. Only the dim side walls take the extra width.
// Height is independent of the player's ground row, so the furnace doesn't breathe while walking.
export function drawAncientWall(ctx, art, view, p, area) {
    const { room } = view;
    const baseline = Math.round(p.mapY + room.y0 * p.tileH);
    if (baseline <= 0) return;
    if (view.map.region === 'act-10') return approach(ctx, art.image, { baseline, room, p, area });
    if (view.map.region === 'beyond') return firstRoot(ctx, art.image, baseline, area);
    // Leave one letterbox bar above the ring when the director frames a last line.
    const height = Math.max(1, Math.round(Math.max(p.tileW * (area.width < 600 ? 3.75 : 2.23), area.height * .44 - p.tileW * 2.65)));
    const top = baseline - height;
    const middle = p.mapX + (room.x0 + room.x1 + 1) * p.tileW / 2;
    const focus = Math.round(area.width * .5 + (middle - area.width * .5) * .25);
    const span = Math.max(height * 2, focus, area.width - focus);
    const stage = { focus, span, top, height };
    if (art.image) drawHorizon(ctx, art.image, view.map.region, stage, area.moment);
    if (!art.detail || !area.moment) return;
    if (view.map.region === 'ocean-trench') memoryShoal(ctx, art.detail, stage, area.moment);
    else if (art.image) blackFire(ctx, art.detail, stage, area.moment);
}

// Veila points left of her speech bubble. The hoop is round in world space;
// pan the arcade with the camera and fit only the colonnades to the screen edges.
function approach(ctx, image, { baseline, room, p, area }) {
    if (!image) return;
    const { naturalWidth: width, naturalHeight: rows } = image;
    const middle = p.mapX + (room.gx + .5) * p.tileW;
    const lens = ctx.getTransform();
    const cropped = Math.max(0, -lens.e / lens.a);
    const focus = Math.round(.29 * area.width + (middle - area.width * .5) * .19 + cropped * .37);
    const height = Math.max(1, baseline - Math.floor(.86 * Math.max(0, -lens.f / lens.d)));
    const half = Math.round(height * .59);
    const left = Math.round(.184 * width), right = Math.round(.536 * width);
    const top = baseline - height;
    const rear = (sx, sw, dx, w) => {
        if (w <= 0) return;
        ctx.drawImage(image, sx, 0, sw, rows, dx, top, w, height);
    };
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    rear(0, left, 0, focus - half);
    rear(left, right - left, focus - half, 2 * half);
    rear(right, width - right, focus + half, area.width - focus - half);
    ctx.restore();
}

// The first encounter gives a distant glimpse. Only the completed chart brings the root into full view.
function rootVisibility(moment) {
    if (!moment || moment.end < 0) return 0;
    const open = moment.still ? 1 : move(share(moment.end, 340, 2090));
    if (moment.ancient === 'pinnacle_observer') return open;
    return moment.ancient === 'observer_boundary' ? open * .48 : 0;
}

function firstRoot(ctx, image, baseline, { width, moment }) {
    if (!image) return;
    const clear = rootVisibility(moment);
    const w = image.naturalWidth, h = image.naturalHeight / 2;
    const height = Math.max(baseline, Math.round(width * .18));
    const span = Math.max(width, height * 4);
    const x = Math.round(Math.min(0, Math.max(width - span, width / 2 - span * .528)));
    const top = baseline - height;
    if (clear < 1) ctx.drawImage(image, 0, 0, w, h, x, top, span, height);
    if (!clear) return;
    ctx.save();
    ctx.globalAlpha *= clear;
    ctx.drawImage(image, 0, h, w, h, x, top, span, height);
    if (moment.ancient === 'pinnacle_observer' && !moment.still) rootReflection(ctx, x + span * .528, top, height, moment.end);
    ctx.restore();
}

function rootReflection(ctx, x, y, h, age) {
    if (age < 1140 || age > 3010) return;
    const alpha = ctx.globalAlpha;
    ctx.fillStyle = '#fff7c4';
    for (let i = 0; i < 3; i++) {
        const t = share(age - 280 * i, 1140, 2450);
        const reach = Math.round(h * (.012 + .084 * t));
        ctx.globalAlpha = alpha * .8 * Math.sin(t * Math.PI);
        ctx.fillRect(Math.round(x) - reach, Math.round(y + h * (.885 + .10 * t)), 2 * reach, Math.max(1, Math.round(h / 130)));
    }
}

function drawHorizon(ctx, image, region, stage, moment) {
    const { focus, span, top, height } = stage;
    const { naturalWidth: width, naturalHeight } = image;
    const rows = region === 'underworld' ? naturalHeight : naturalHeight / 2;
    const wing = Math.round(width * .32), half = Math.round(height * .72);
    const rear = (sx, sw, dx, dw) => ctx.drawImage(image, sx, 0, sw, rows, dx, top, dw, height);
    rear(0, wing, focus - span, span - half);
    rear(wing, width - 2 * wing, focus - half, 2 * half);
    rear(width - wing, wing, focus + half, span - half);
    if (rows < naturalHeight) drawRelief(ctx, image, region, { ...stage, width, rows }, moment);
    if (top > 0) vaultShadow(ctx, image, region, stage);
}

// Cap the vault with its own masonry. Stretching the top pixel of the arch left vertical trails above it.
function vaultShadow(ctx, image, region, { top, height, span, focus }) {
    const x = focus - span, depth = Math.ceil(height * .16);
    ctx.fillStyle = '#121322';
    ctx.fillRect(x, 0, 2 * span, top);
    if (region === 'sky') {
        const unit = image.naturalWidth / 836;
        ctx.drawImage(image, 203 * unit, 169 * unit, 427 * unit, 29 * unit, x, top - depth, 2 * span, depth);
    }
    const haze = ctx.createLinearGradient(0, top - depth, 0, top + depth);
    haze.addColorStop(0, '#121322');
    haze.addColorStop(.48, 'rgba(18,19,34,.78)');
    haze.addColorStop(1, 'rgba(18,19,34,0)');
    ctx.fillStyle = haze;
    ctx.fillRect(x, top - depth, 2 * span, 2 * depth);
}

// Each strip has its own local coordinates. The lower strip holds the moving part and a clear margin.
function move(t) {
    return t * t * (3 - 2 * t);
}

function openSky(ctx, image, stage, moment) {
    const { focus, top, height, width, rows } = stage;
    const elapsed = moment?.end ?? -1;
    const open = moment?.still && elapsed >= 0 ? 1 : move(share(elapsed, 190, 1810));
    if (open >= 1) return;
    const h = height, source = Math.round(width * .121);
    const edge = Math.round(h * .455), cap = Math.round(h * .4);
    const offset = Math.round(open * (edge + 1));
    ctx.save();
    ctx.translate(focus, top);
    ctx.fillStyle = 'rgba(20,15,35,' + (.23 * (1 - open)) + ')';
    ctx.fillRect(-stage.span, 0, 2 * stage.span, h);
    // The doors slide behind the piers. No moving masonry and no light below the last stair.
    ctx.beginPath();
    ctx.ellipse(0, cap, edge, cap - h * .04, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(edge, h * .827);
    ctx.lineTo(-edge, h * .827);
    ctx.closePath();
    ctx.clip();
    const span = Math.round(h * .49), high = Math.ceil(rows * .827);
    ctx.drawImage(image, width / 2 - source, rows, source, high, -span - offset, 0, span, Math.ceil(h * .827));
    ctx.drawImage(image, width / 2, rows, source, high, offset, 0, span, Math.ceil(h * .827));
    ctx.restore();
}

const stars = Object.freeze([
    [-1.76,.62],[-1.34,.23],[-1.16,.49],[-.87,.33],[-.71,.66],[-.58,.22],
    [-.25,.35],[-.14,.61],[.05,.27],[.17,.64],[.29,.36],[.42,.72],
    [.6,.54],[.74,.26],[1.1,.47],[1.21,.31],[1.48,.6],[1.66,.37]
]);

function fallingStars(ctx, stage, moment, tilt) {
    const { focus, top, height: h } = stage;
    const dot = Math.max(1, Math.round(h / 119));
    for (let i = 0; i < stars.length; i++) {
        const [x, y] = stars[i], delay = i % 5 * .046;
        const t = move(share(tilt, delay, 1));
        const dx = Math.round(focus + h * (x + t * (.82 - x * .36)));
        const dy = Math.round(top + h * (y + t * .12 + Math.sin(t * Math.PI) * (i % 2 ? .1 : -.11)));
        const glow = moment.still ? 1 : .76 + .24 * Math.sin(moment.now / 600 + i * 5);
        ctx.fillStyle = 'rgba(221,212,255,' + glow + ')';
        ctx.fillRect(dx, dy, dot, dot);
        if (i % 4) continue;
        ctx.fillRect(dx - dot, dy, 3 * dot, dot);
        ctx.fillRect(dx, dy - 2 * dot, dot, 5 * dot);
    }
}

function moonWheel(ctx, image, stage, moment) {
    const { focus, top, height: h, width, rows } = stage;
    const half = moment?.half ?? -1;
    const tilt = moment?.still && half >= 0 ? 1 : move(share(half, 0, 1510));
    if (moment) fallingStars(ctx, stage, moment, tilt);
    ctx.save();
    ctx.translate(focus, Math.round(top + h * .45));
    ctx.rotate(tilt * .216);
    const reach = Math.round(h * 1.21), margin = Math.floor(width * .2);
    ctx.drawImage(image, margin, rows, width - margin * 2, rows, -reach, -Math.round(h * .45), reach * 2, h);
    ctx.restore();
}

function drawRelief(ctx, image, region, stage, moment) {
    if (region === 'sky') openSky(ctx, image, stage, moment);
    else if (region === 'cosmos') moonWheel(ctx, image, stage, moment);
}

// The two silhouettes cross at different depths. They never move into the combat plane.
function memoryShoal(ctx, sheet, { focus, top, height: h }, moment) {
    const calm = moment.still;
    const time = calm ? 0 : moment.now;
    const escape = calm ? 0 : move(share(moment.half, 0, 1800));
    const turn = (time % 15400) / 15400;
    const drift = calm ? .5 : (turn + escape * .35) % 1;
    const x = Math.round(focus + h * (1.63 - 4.14 * drift));
    const y = Math.round(top + h * (.50 + .08 * Math.cos(6.28 * turn) - escape * .12));
    const size = Math.round(h * .52);
    ctx.save();
    const alpha = ctx.globalAlpha;
    ctx.globalAlpha *= calm ? .49 : .64 * Math.sin(Math.PI * drift);
    ctx.drawImage(sheet, 192, 0, 192, 96, x, y, size * 2, size);
    if (moment.end >= 0) {
        const glide = calm ? .5 : move(share(moment.end, 100, 4100));
        const size = Math.round(h * .71);
        const rx = Math.round(focus + h * (-.38 - .7 * glide));
        const ry = Math.round(top + h * (.26 - glide * .22));
        ctx.globalAlpha = alpha * (calm ? .93 : .98 * share(moment.end, 150, 1250));
        ctx.drawImage(sheet, 0, 0, 192, 96, rx, ry, size * 2, size);
    }
    ctx.restore();
}

function blackFire(ctx, sheet, { focus, top, height: h }, moment) {
    if (moment.half < 0) return;
    const surge = moment.still ? 1 : move(share(moment.half, 0, 680));
    const time = moment.still ? 0 : moment.now;
    const ebb = 1 - .72 * move(share(moment.end, 130, 1740));
    const ledge = top + Math.round(h * .62);
    for (let i = 0; i < 5; i++) {
        const side = i % 2;
        const taper = Math.abs(i - 2);
        const height = ebb * surge * (.30 - .046 * taper);
        const rise = Math.round(h * height * (1 + .14 * Math.sin(time / 127 + i * 2.6)));
        const width = Math.round(h * .48);
        const x = focus + Math.round(h * .193 * (i - 2) - width / 2);
        if (rise) ctx.drawImage(sheet, side * 192, 96, 192, 96, x, ledge - rise, width, rise);
    }
}
