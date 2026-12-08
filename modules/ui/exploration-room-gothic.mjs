const ART = 'assets/ui/pixel/';
const MAP_ART = {
    room: 'celtic-map-elite.png', boss: 'celtic-map-boss.png', junction: 'celtic-map-fork.png',
    horizontal: 'celtic-map-rail-horizontal.png', vertical: 'celtic-map-rail-vertical.png',
    player: 'minimap-pro-player.png'
};
const MAP_CANVASES = ['act-exploration-map', 'act-exploration-map-dock'];
const BARK_ART = 'celtic-map-borderless-road.png';
const CHAMBER_ROWS = [[-2, 3], [-3, 4], [-4, 4], [-4, 4], [-3, 4], [-2, 3]];
const INK = {
    back: '#110d0b', rim: '#090706', trail: '#9f7c59', trailDim: '#664d38', gate: '#c79750',
    chamber: '#8e6a4d', chamberEdge: '#c1a27a', boss: '#e2b45e', cyan: '#84ebd8', cyanEdge: '#102825'
};

export const usesBarkRoutes = (runtime, canvas) => (
    (canvas.id === 'act-exploration-map-dock' || canvas.id === 'act-exploration-map-large')
        && runtime.deps.document.defaultView?.matchMedia('(orientation: portrait)').matches
);

export function usesGothicMinimap(runtime, canvas, map, bark = false) {
    const body = runtime.deps.document.body;
    return runtime.deps.gothicMinimap && map.stage && map.plan && !map.colonyDefense && !map.grandBreach
        && (bark || MAP_CANVASES.includes(canvas.id))
        && body.classList.contains('mobile-battle-tab');
}

/** Redraw a visible map as its independent textures arrive, even while the hero is idle. */
export function gothicMinimapArt(runtime, bark) {
    if (!runtime.state.gothicArt) {
        runtime.state.gothicArt = { version: 0 };
        for (const [kind, file] of Object.entries(MAP_ART)) loadArt(runtime, kind, file);
    }
    if (bark && !runtime.state.gothicArt.bark) loadArt(runtime, 'bark', BARK_ART);
    return runtime.state.gothicArt;
}

const loadArt = (runtime, kind, file) => {
    const assets = runtime.deps.stageAssetRetry, art = runtime.state.gothicArt;
    if (!assets) return;
    const picture = assets.image(`${ART}${file}?v=1`, () => runtime.state.gothicArt === art);
    art[kind] = picture;
    picture.addEventListener('load', () => {
        if (runtime.state.gothicArt !== art) return;
        art.version++;
        const current = runtime.deps.actExplorationState.current(runtime.deps.game);
        for (const [canvas, { run, map, rev }] of runtime.state.gothicViews) {
            if (run === current && canvas.isConnected && !canvas.closest('[hidden]')) runtime.handlers.draw(canvas, run, map, rev);
        }
    });
};

function loaded(pic) { return pic?.complete && pic.naturalWidth > 0; }

function revealedRoutes(map, seen) {
    const lines = map.plan.lines.filter(line => seen.known.has(line.from) && seen.known.has(line.to));
    const forks = new Map();
    for (const { from, to } of lines) {
        forks.set(from, (forks.get(from) || 0) + 1);
        forks.set(to, (forks.get(to) || 0) + 1);
    }
    return { lines, forks };
}

/** A corridor runs straight between the existing room points. */
function routeOf(line, view) {
    const [from, to] = line.points;
    const start = { x: view.x(from[0]), y: view.y(from[1]) }, end = { x: view.x(to[0]), y: view.y(to[1]) };
    const dx = end.x - start.x, dy = end.y - start.y, distance = Math.hypot(dx, dy) || 1;
    const normal = { x: -dy / distance, y: dx / distance };
    return { normal, start, end, halfWidth: Math.max(1.8, view.scale * .078) };
}

function routePath(ctx, { normal, start, end, halfWidth }) {
    const edge = (point, distance) => [point.x + normal.x * distance, point.y + normal.y * distance];
    const corners = [edge(start, halfWidth), edge(end, halfWidth), edge(end, -halfWidth), edge(start, -halfWidth)];
    ctx.beginPath();
    ctx.moveTo(...corners[0]);
    for (const corner of corners.slice(1)) ctx.lineTo(...corner);
    ctx.closePath();
    return { xs: corners.map(([x]) => x), ys: corners.map(([, y]) => y) };
}

/** Keep a whole dot along the centre, even where a diagonal crosses a pixel corner. */


/** Sample the straight contour into whole map pixels while rebuilding the cached base. */




const paintRoadStrip = (ctx, brush, { source, sourceSpan }, { axis, edge, span, crossSpan }) => {
    const { image, horizontal, rotateBark } = brush;
    if (horizontal) {
        ctx.drawImage(image, source, 0, sourceSpan, image.naturalHeight, axis, edge, span, crossSpan);
    } else if (rotateBark) {
        ctx.save();
        ctx.transform(0, 1, -1, 0, edge + crossSpan, axis);
        ctx.drawImage(image, source, 0, sourceSpan, image.naturalHeight, 0, 0, span, crossSpan);
        ctx.restore();
    } else {
        ctx.drawImage(image, 0, source, image.naturalWidth, sourceSpan, edge, axis, crossSpan, span);
    }
};

const railBrush = (art, bark, normal) => {
    const horizontal = Math.abs(normal.y) >= Math.abs(normal.x);
    const image = bark || (horizontal ? art.horizontal : art.vertical);
    if (!loaded(image)) return null;
    const [along, across] = horizontal ? ['x', 'y'] : ['y', 'x'];
    const nativeLength = horizontal || bark ? image.naturalWidth : image.naturalHeight;
    return { image, horizontal, along, across, nativeLength, rotateBark: !!bark };
};

/** Sample the supplied wood along the corridor and clip it to the straight edges. */
function paintRail(ctx, art, { start, end, normal, halfWidth }, dot, { alpha, bark }) {
    const brush = railBrush(art, bark, normal);
    if (!brush) return;
    const { along, across, nativeLength } = brush;
    const delta = end[along] - start[along], distance = Math.abs(delta);
    if (distance < 1) return;
    const halfAcross = halfWidth / Math.abs(normal[across]);
    ctx.save();
    ctx.clip();
    ctx.globalAlpha *= alpha;
    for (let offset = 0; offset < distance; offset += dot) {
        const span = Math.min(dot, distance - offset);
        const forward = delta > 0 ? offset : distance - offset - span;
        const source = forward / distance * nativeLength, sourceSpan = span / distance * nativeLength;
        const axis = Math.floor(Math.min(start[along], end[along]) + forward);
        const t = (offset + span / 2) / distance;
        const middle = start[across] + (end[across] - start[across]) * t;
        const edge = Math.floor(middle - halfAcross), crossSpan = Math.max(dot, Math.ceil(middle + halfAcross) - edge);
        paintRoadStrip(ctx, brush, { source, sourceSpan }, { axis, edge, span, crossSpan });
    }
    ctx.restore();
}

function drawRoutes(ctx, map, view, seen, art) {
    const { lines, forks } = revealedRoutes(map, seen), dot = 2, routes = lines.map((body) => ({ ...body, profile: routeOf(body, view) })), bark = loaded(art.bark) ? art.bark : null;
    ctx.save(), ctx.lineCap = "round", ctx.lineJoin = "round";
    for (const { profile } of routes) {
        ctx.beginPath(), ctx.moveTo(profile.start.x, profile.start.y), ctx.lineTo(profile.end.x, profile.end.y), ctx.strokeStyle = INK.rim, ctx.lineWidth = profile.halfWidth * 2 + 2.8, ctx.stroke();
    }
    for (const { profile } of routes) {
        ctx.beginPath(), ctx.moveTo(profile.start.x, profile.start.y), ctx.lineTo(profile.end.x, profile.end.y), ctx.strokeStyle = "#3a2a1d", ctx.lineWidth = profile.halfWidth * 2 + 1.1, ctx.stroke();
    }
    for (const { profile, from, to, gate } of routes) {
        const walked = seen.visited.has(from) && seen.visited.has(to);
        routePath(ctx, profile), ctx.fillStyle = gate ? INK.gate : walked ? INK.trail : INK.trailDim, ctx.fill(), paintRail(ctx, art, profile, dot, { bark, alpha: gate ? 0.36 : walked ? 0.56 : 0.36 });
    }
    ctx.restore();
    return forks;
}

function fillDot(ctx, x, y, r, colour) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = colour; ctx.fill();
}

function drawTile(ctx, image, { x, y }, w, h) {
    ctx.drawImage(image, Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h));
}

function drawChamberFallback(ctx, { x, y }, size) {
    const dot = Math.max(1, Math.round(size / 8));
    const left = Math.round(x), top = Math.round(y - CHAMBER_ROWS.length * dot / 2);
    ctx.fillStyle = INK.chamber;
    for (const [row, [start, end]] of CHAMBER_ROWS.entries()) {
        ctx.fillRect(left + start * dot, top + row * dot, (end - start) * dot, dot);
    }
    ctx.fillStyle = INK.chamberEdge;
    ctx.fillRect(left - dot, top, 3 * dot, dot);
    ctx.fillRect(left - 3 * dot, top + dot, dot, dot);
}

function drawChamber(ctx, art, point, size, visited) {
    ctx.save();
    ctx.globalAlpha = visited ? 1 : .67;
    if (loaded(art.room)) {
        const { naturalWidth, naturalHeight } = art.room;
        const fit = size / Math.max(naturalWidth, naturalHeight);
        drawTile(ctx, art.room, point, naturalWidth * fit, naturalHeight * fit);
    } else drawChamberFallback(ctx, point, size);
    ctx.restore();
}

function drawBoss(ctx, art, point, size, visited) {
    const { x, y } = point;
    ctx.save();
    ctx.globalAlpha = visited ? 1 : .78;
    if (loaded(art.boss)) drawTile(ctx, art.boss, point, size, size);
    else {
        const d = size / 6;
        ctx.beginPath(); ctx.moveTo(x, y - d * 3); ctx.lineTo(x + d, y - d);
        ctx.lineTo(x + d * 2.5, y - d * 2); ctx.lineTo(x + d * 2, y + d);
        ctx.lineTo(x, y + d * 3); ctx.lineTo(x - d * 2, y + d);
        ctx.lineTo(x - d * 2.5, y - d * 2); ctx.lineTo(x - d, y - d); ctx.closePath();
        ctx.fillStyle = INK.boss; ctx.fill();
    }
    ctx.restore();
}

export function drawGothicRoomMap(ctx, map, view, seen, art) {
    ctx.save(), ctx.imageSmoothingEnabled = true, ctx.imageSmoothingQuality = "high", ctx.fillStyle = INK.back, ctx.fillRect(0, 0, view.size.w, view.size.h);
    const linked = drawRoutes(ctx, map, view, seen, art);
    for (const box of map.plan.boxes) {
        if (!seen.known.has(box.index)) continue;
        const { role } = map.rooms[box.index], x = view.x(box.x), y = view.y(box.y), visited = seen.visited.has(box.index);
        if (role === "elite") drawChamber(ctx, art, { x, y }, Math.max(7, view.scale * 0.55), visited);
        else if (role === "boss") drawBoss(ctx, art, { x, y }, Math.max(9, view.scale * 0.71), visited);
        else if (linked.get(box.index) >= 3 && loaded(art.junction)) {
            const size = Math.max(7, view.scale * 0.42);
            drawTile(ctx, art.junction, { x, y }, size, size);
        } else linked.has(box.index) || fillDot(ctx, x, y, Math.max(1, view.scale * 0.085), visited ? INK.trail : INK.trailDim);
    }
    ctx.restore();
}

function drawPositionRing(ctx, { x, y }, scale, marked, command) {
    const rad = Math.max(4.5, scale * (marked ? 0.46 : 0.24)) + (command ? 2.2 : 0);
    ctx.save(), ctx.lineCap = "round", ctx.strokeStyle = "rgba(8,6,5,0.85)", ctx.lineWidth = command ? 3.2 : 2.4, ctx.setLineDash(command ? [3.5, 2.5] : []), ctx.beginPath(), ctx.arc(x, y, rad, 0, Math.PI * 2), ctx.stroke(), ctx.strokeStyle = INK.cyan, ctx.lineWidth = command ? 1.6 : 1.2, ctx.beginPath(), ctx.arc(x, y, rad, 0, Math.PI * 2), ctx.stroke(), ctx.restore();
}

function drawPlayerDot(ctx, point, scale, art, marked) {
    const offset = marked ? Math.max(3, scale * .3) : 0;
    const x = point.x + offset, y = point.y + offset;
    if (loaded(art.player)) {
        const height = Math.max(16, scale * .3), width = height * art.player.naturalWidth / art.player.naturalHeight;
        drawTile(ctx, art.player, { x, y }, width, height);
        return;
    }
    const size = Math.max(4, scale * .26);
    fillDot(ctx, x, y, size * .55, INK.cyanEdge);
    fillDot(ctx, x, y, size * .37, INK.cyan);
}

export function drawGothicPosition(ctx, map, view, room, { art, command = false }) {
    if (!room) return;
    const box = map.plan.boxes[room.index], point = { x: view.x(box.x), y: view.y(box.y) }, marked = room.role === "elite" || room.role === "boss";
    ctx.save(), ctx.imageSmoothingEnabled = true, ctx.imageSmoothingQuality = "high", (marked || command) && drawPositionRing(ctx, point, view.scale, marked, command), command || drawPlayerDot(ctx, point, view.scale, art, marked), ctx.restore();
}
