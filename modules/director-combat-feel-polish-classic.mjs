(() => {
    'use strict';

    const w = window;
    const polish = w.__rigninPolish ||= {};
    if (polish.smoothCombatNow) return;
    const liveOwner = () => w.GameModules?.state?.game || w.game;
    const byId = id => document.getElementById(id);
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const cellOK = cell => Number.isFinite(cell?.gx) && Number.isFinite(cell?.gy);
    const pointOK = point => Number.isFinite(point?.x) && Number.isFinite(point?.y);

    // Keep the simulation clock intact. Only synchronous paint calls see interpolation.
    let clockOwner, rawClock, lastRawCombatMs, lastStepPerfMs, lastSmoothMs, clockPaused = false;
    function smoothCombatNow() {
        const reader = rawClock || w.getCombatTime;
        const raw = typeof reader === 'function' ? reader.call(w) : 0;
        const owner = liveOwner(), now = performance.now();
        if (!Number.isFinite(raw)) return lastSmoothMs ?? 0;
        if (clockOwner !== owner || lastSmoothMs == null || raw < lastSmoothMs - 250) {
            clockOwner = owner;
            lastSmoothMs = raw;
            lastRawCombatMs = undefined;
        }
        if (raw !== lastRawCombatMs) {
            lastRawCombatMs = raw;
            lastStepPerfMs = now;
        }
        if (document.hidden || w.__rigninForcedEquipTutorialActive || w.isForegroundGameplayPausedForBackground?.()) {
            clockPaused = true;
            return lastSmoothMs;
        }
        if (clockPaused) {
            lastStepPerfMs = now - clamp(lastSmoothMs - raw, 0, 115);
            clockPaused = false;
        }
        lastSmoothMs = Math.max(lastSmoothMs, raw + clamp(now - lastStepPerfMs, 0, 115));
        return lastSmoothMs;
    }
    polish.smoothCombatNow = smoothCombatNow;

    function withSmoothCombatClock(fn) {
        if (rawClock || typeof w.getCombatTime !== 'function') return fn();
        const original = w.getCombatTime;
        rawClock = original;
        try {
            w.getCombatTime = smoothCombatNow;
            return fn();
        } finally {
            w.getCombatTime = original;
            rawClock = null;
        }
    }

    function projectCell(projection, cell) {
        if (!projection || !cellOK(cell)) return null;
        for (const name of ['cellToScreen', 'cellCenter', 'toScreen']) {
            const convert = projection[name];
            if (typeof convert !== 'function') continue;
            const point = convert.length === 1
                ? convert.call(projection, cell)
                : convert.call(projection, cell.gx, cell.gy);
            if (pointOK(point)) return point;
        }
        const x = (projection.originX ?? projection.x0) + (cell.gx + 0.5) * projection.tileW;
        const y = (projection.originY ?? projection.y0) + (cell.gy + 0.5) * projection.tileH;
        return pointOK({ x, y }) ? { x, y } : null;
    }

    const mortarColors = { fire: '#ff6d3a', cold: '#a2ddff', light: '#ffe988', chaos: '#d598fc', blood: '#ff766c' };
    const lobbed = fx => fx.delivery === 'magicCell' || fx.delivery === 'lob' || fx.mortar === true || fx.arc === true;

    function mortarFlight(fx, projection) {
        let origin = [{ gx: fx.fromGx, gy: fx.fromGy }, fx.sourceCell, fx.from, fx.source, fx.casterCell, fx.origin].find(cellOK);
        if (!origin) {
            const id = fx.enemyId ?? fx.sourceId;
            if (id != null) origin = liveOwner()?.enemies?.find(enemy => enemy?.id === id);
        }
        const target = [fx.targetCell, fx.target, fx, fx.cell, fx.cells?.[0]].find(cellOK);
        const from = projectCell(projection, origin), to = projectCell(projection, target);
        const start = fx.createdAt ?? fx.castStartAt, end = fx.expiresAt ?? fx.at;
        if (!from || !to || !Number.isFinite(start) || !Number.isFinite(end) || !(projection.tileH > 0)) return null;
        const element = fx.groundElement || fx.element;
        const color = fx.color && w.CSS?.supports?.('color', fx.color) ? fx.color : mortarColors[element] || '#ff6d3a';
        return { from, to, start, end, color, tileH: projection.tileH };
    }

    function disc(ctx, x, y, radius, color) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
    }

    function paintMortar(ctx, { from, to, start, end, color, tileH }) {
        const progress = (smoothCombatNow() - start) / Math.max(1, end - start);
        if (progress < 0 || progress > 1.02) return;
        const t = clamp(progress, 0, 1), dx = to.x - from.x, dy = to.y - from.y;
        const apex = clamp(Math.hypot(dx, dy) * 0.34, tileH * 1.25, tileH * 2.55);
        const trailSpan = 0.14 + 0.05 * t;
        const arcPos = at => ({
            x: from.x + dx * at,
            y: from.y + dy * at - tileH * 0.45 * (1 - at) - Math.pow(Math.sin(at * Math.PI), 0.9) * apex
        });
        const head = arcPos(t), radius = clamp(tileH * 0.17, 3, 10);
        const shadowSize = radius * (1 - 0.55 * 4 * t * (1 - t));
        ctx.save();
        try {
            ctx.imageSmoothingEnabled = true;
            ctx.fillStyle = `rgba(12, 9, 8, ${0.35 + 0.32 * t})`;
            ctx.beginPath();
            ctx.ellipse(head.x, from.y + dy * t + tileH * 0.08, shadowSize * 1.7, shadowSize * 0.62, 0, 0, Math.PI * 2);
            ctx.fill();
            for (let i = 1; i <= 10; i++) {
                const weight = i / 10, bead = arcPos(Math.max(0, t - trailSpan * (1 - weight)));
                ctx.globalAlpha = weight * 0.54;
                disc(ctx, bead.x, bead.y, radius * (0.2 + weight * 0.65), color);
            }
            ctx.globalAlpha = 1;
            const glow = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, radius * 2.6);
            glow.addColorStop(0, '#fff4d6');
            glow.addColorStop(0.35, color);
            glow.addColorStop(1, 'transparent');
            disc(ctx, head.x, head.y, radius * 2.6, glow);
            disc(ctx, head.x, head.y, radius * 0.62, '#fff4d6');
            for (let i = 0; i < 3; i++) {
                const angle = t * 7 + i * Math.PI * 2 / 3;
                disc(ctx, head.x + Math.cos(angle) * radius * 1.35, head.y + Math.sin(angle) * radius, radius * 0.15, '#ffdfac');
            }
            if (t > 0.88) {
                const close = (t - 0.88) / 0.12;
                ctx.globalAlpha = close;
                ctx.strokeStyle = '#ffe4a0';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                const ring = tileH * (0.57 - close * 0.32);
                ctx.ellipse(to.x, to.y, ring, ring * 0.55, 0, 0, Math.PI * 2);
                ctx.stroke();
            }
        } finally {
            ctx.restore();
        }
        // The native foreground pass uses this rectangle to resolve late-flight occlusion.
        if (t >= 0.75) return { x: head.x - radius, y: head.y - radius, w: radius * 2, h: radius * 2 };
    }

    function installProjectiles() {
        // The native scheduler uses of(enemy) for the impact deadline and warning duration.
        const roles = w.MONSTER_COMBAT_ROLES;
        if (roles?.of && roles.profiles) {
            const tuned = new Map(Object.values(roles.profiles)
                .filter(role => role.delivery === 'magicCell' && role.flightMs >= 800)
                .map(role => [role, Object.freeze({ ...role, flightMs: 680 })]));
            w.MONSTER_COMBAT_ROLES = Object.freeze({ ...roles, of(enemy) {
                const role = roles.of(enemy);
                return tuned.get(role) || role;
            } });
        }
        const native = w.enemyProjectileSprites;
        if (!native) return;
        const sprites = { ...native };
        if (native.drawGround) sprites.drawGround = (...args) => withSmoothCombatClock(() => native.drawGround(...args));
        if (native.draw) sprites.draw = (ctx, projection, entries, ...rest) => {
            // The packaged renderer also draws individual travel sprites with precomputed visual-time progress.
            if (!Array.isArray(entries)) return withSmoothCombatClock(() => native.draw(ctx, projection, entries, ...rest));
            const flights = [], other = [];
            for (const fx of entries) {
                const flight = fx?.type === 'monsterAttackWarning' && lobbed(fx) && mortarFlight(fx, projection);
                if (flight) flights.push(flight);
                else other.push(fx);
            }
            const result = withSmoothCombatClock(() => native.draw(ctx, projection, other, ...rest));
            for (const flight of flights) paintMortar(ctx, flight);
            return result;
        };
        if (native.warningComet) sprites.warningComet = (ctx, attack, projection) => {
            const flight = attack && lobbed(attack) && mortarFlight(attack, projection);
            return flight ? paintMortar(ctx, flight) : withSmoothCombatClock(() => native.warningComet(ctx, attack, projection));
        };
        w.enemyProjectileSprites = sprites;
    }

    const distance = (a, b) => Math.max(Math.abs(a.gx - b.gx), Math.abs(a.gy - b.gy));

    function clampCellToVisibleViewport(owner, run, cell, { preferNearHero = false } = {}) {
        const hero = owner?.gridPlayer;
        if (!cellOK(hero) || !cellOK(cell) || !run) return cell;
        const bounds = byId('battlefield-canvas')?.getBoundingClientRect();
        const vw = bounds?.width || 0, vh = bounds?.height || 0;
        const projection = vw && vh ? w.getBattleGridProjection?.(vw, vh) : null;
        const visible = candidate => {
            const center = projectCell(projection, candidate);
            if (!center) return distance(candidate, hero) <= 2;
            const point = w.stageDirector?.project?.(center) || center;
            return point.x >= 44 && point.x <= vw - 44 && point.y >= 50 && point.y <= vh - 58;
        };
        const maps = w.actExplorationMap, map = maps?.forRun?.(run);
        const allowed = candidate => (!map || !maps.walkable || maps.walkable(map, candidate))
            && !(map?.rooms && w.actExplorationRooms?.doorAt?.(map, candidate));
        if ((!preferNearHero || distance(cell, hero) <= 2) && visible(cell) && allowed(cell)) return cell;
        const candidates = [];
        for (const radius of [1, 2, 0, 3]) {
            if (radius === 3 && preferNearHero) break;
            for (let dy = -radius; dy <= radius; dy++) {
                for (let dx = -radius; dx <= radius; dx++) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
                    const candidate = { gx: hero.gx + dx, gy: hero.gy + dy };
                    if (allowed(candidate) && visible(candidate)) candidates.push(candidate);
                }
            }
            if (radius !== 1 && candidates.length) break;
        }
        candidates.sort((a, b) => Math.hypot(a.gx - cell.gx, a.gy - cell.gy) - Math.hypot(b.gx - cell.gx, b.gy - cell.gy));
        return candidates[0] || { gx: hero.gx, gy: hero.gy };
    }
    polish.clampCellToVisibleViewport = clampCellToVisibleViewport;

    function checkRow(owner, run, row) {
        if (!row?.item || !cellOK(row)) return false;
        if (isHakenBeltItem(row.item)) return false;
        const starter = owner.starterWeaponTutorialPending != null && row.item.id === owner.starterWeaponTutorialPending;
        if (!starter && row.__viewportClamped) return false;
        const at = clampCellToVisibleViewport(owner, run, row, { preferNearHero: starter });
        const moved = at.gx !== row.gx || at.gy !== row.gy;
        if (moved) {
            row.gx = at.gx;
            row.gy = at.gy;
        }
        // A restored floor must be checked against the new viewport.
        if (!row.__viewportClamped) Object.defineProperty(row, '__viewportClamped', { value: true, configurable: true });
        return moved;
    }

    function invalidateLoot() {
        const visual = w.battleVisualState;
        if (visual) visual.lootEpoch = (visual.lootEpoch || 0) + 1;
    }

    function checkFloor() {
        const owner = liveOwner();
        if (!owner || owner.isBackgroundCalculation) return;
        const run = w.actExplorationState?.current?.(owner);
        if (!run?.groundLoot?.length) return;
        let moved = false;
        for (const row of run.groundLoot) {
            if (checkRow(owner, run, row)) moved = true;
        }
        if (moved) invalidateLoot();
    }

    function installLoot() {
        const state = w.actExplorationState, ground = state?.groundLoot;
        const place = ground?.place;
        if (typeof place !== 'function') return;
        function placeVisible(run, cell, item, options) {
            const owner = liveOwner();
            if (!owner || owner.isBackgroundCalculation || !item || isHakenBeltItem(item)) return place.apply(this, arguments);
            const at = clampCellToVisibleViewport(owner, run, cell, { preferNearHero: item.id != null && item.id === owner.starterWeaponTutorialPending });
            // Boss payout ownership is keyed by the dropping enemy's explorationPack.
            const source = at === cell ? cell : { ...cell, ...at };
            const result = place.call(this, run, source, item, options);
            const row = run?.groundLoot?.findLast(entry => entry.item === item);
            if (row && checkRow(owner, run, row)) invalidateLoot();
            return result;
        }
        const wrapped = { ...ground, place: placeVisible };
        const descriptor = Object.getOwnPropertyDescriptor(ground, 'place');
        if (descriptor?.writable) ground.place = placeVisible;
        else if (descriptor?.configurable) Object.defineProperty(ground, 'place', { configurable: true, enumerable: descriptor.enumerable, value: placeVisible });
        w.actExplorationState = Object.freeze({ ...state, groundLoot: wrapped });
    }

    const mapSizes = {
        dock: { w: 360, h: 162, pad: 16, cap: 82, least: 0 },
        mini: { w: 152, h: 152, pad: 18, cap: 30, least: 19 },
        mobile: { w: 100, h: 62, pad: 6, cap: 50, least: 31 },
        large: { w: 560, h: 400, pad: 40, cap: 92, least: 0 }
    };
    function canvasLogicalSize(canvas) {
        const dock = canvas.id === 'act-exploration-map-dock', large = canvas.id === 'act-exploration-map-large';
        const fallback = dock ? mapSizes.dock : large ? mapSizes.large
            : document.body.classList.contains('mobile-battle-tab') ? mapSizes.mobile : mapSizes.mini;
        const rect = canvas.getBoundingClientRect?.();
        const w = rect?.width >= 40 ? Math.round(rect.width) : fallback.w;
        const h = rect?.height >= (dock ? 1 : 40) ? Math.round(rect.height) : fallback.h;
        const pad = large ? 36 : dock ? Math.min(12, Math.floor(h / 6)) : fallback.pad;
        const cap = dock ? clamp(Math.round(Math.min(w, h) * 0.42), 52, 82) : fallback.cap;
        return { w, h, pad, cap, least: dock ? Math.min(32, Math.max(16, h * 0.65)) : fallback.least };
    }

    function roomView(canvas, rooms, run, map, hero) {
        const here = rooms.roomAt(map, hero), plan = map.plan;
        const center = plan.boxes[here?.index ?? map.entry?.index];
        if (!center) return null;
        const visits = new Set(run.visitedRooms);
        const visited = new Set(map.rooms.filter(room => visits.has(room.id)).map(room => room.index));
        const known = new Set(visited);
        for (const door of map.doors) if (visited.has(door.room)) known.add(door.to);
        const boxes = plan.boxes.filter(box => known.has(box.index));
        const bounds = boxes.length ? boxes : plan.boxes;
        const size = canvasLogicalSize(canvas);
        const pad = Math.min(size.pad, size.w / 4, size.h / 4);
        const x0 = Math.min(...bounds.map(box => box.x)) - plan.cell.w / 2;
        const y0 = Math.min(...bounds.map(box => box.y)) - plan.cell.h / 2;
        const width = Math.max(...bounds.map(box => box.x)) + plan.cell.w / 2 - x0;
        const height = Math.max(...bounds.map(box => box.y)) + plan.cell.h / 2 - y0;
        const scale = Math.max(size.least, Math.min(size.cap, (size.w - 2 * pad) / width, (size.h - 2 * pad) / height));
        const start = (span, room, at) => canvas.id === 'act-exploration-map-dock' ? room / 2 - at : span <= room - 2 * pad ? (room - span) / 2 : clamp(room / 2 - at, room - pad - span, pad);
        const left = start(width * scale, size.w, (center.x - x0) * scale);
        const top = start(height * scale, size.h, (center.y - y0) * scale);
        const point = index => {
            const box = plan.boxes[index];
            return { x: left + (box.x - x0) * scale, y: top + (box.y - y0) * scale };
        };
        return { here, known, visited, scale, size, point };
    }

    function roomRoute(map, view, end) {
        const start = view.here.index, adjacent = new Map();
        for (const { room, to } of map.doors) {
            if (!view.known.has(room) || !view.known.has(to)) continue;
            if (!adjacent.has(room)) adjacent.set(room, []);
            adjacent.get(room).push(to);
        }
        const parent = new Map([[start, null]]), queue = [start];
        for (let i = 0; i < queue.length && !parent.has(end); i++) {
            const room = queue[i], next = adjacent.get(room) || [];
            next.sort((a, b) => Number(view.visited.has(b)) - Number(view.visited.has(a)));
            for (const to of next) {
                if (parent.has(to)) continue;
                parent.set(to, room);
                queue.push(to);
            }
        }
        if (!parent.has(end)) return [];
        const path = [];
        for (let i = end; i != null; i = parent.get(i)) path.push(i);
        return path.reverse();
    }

    function pixelDiamond(ctx, x, y, radius, color, rim) {
        const r = Math.round(radius), cx = Math.round(x), cy = Math.round(y);
        for (let row = -r; row <= r; row++) {
            const reach = r - Math.abs(row);
            ctx.fillStyle = rim;
            ctx.fillRect(cx - reach, cy + row, 2 * reach + 1, 1);
            if (reach > 0) {
                ctx.fillStyle = color;
                ctx.fillRect(cx - reach + 1, cy + row, 2 * reach - 1, 1);
            }
        }
    }

    function chamberRect(box, room, view) {
        const { x, y } = view.point(box.index);
        let width, height;
        if (room.role === 'boss') {
            height = clamp(Math.round(view.scale * 0.66), 28, 46);
            // At 45 CSS pixels high on a 2x display the bronze crest is exactly 91 x 90.
            width = height * 91 / 90;
        } else if (room.role === 'elite') {
            width = height = clamp(Math.round(view.scale * 0.50), 22, 34);
        } else {
            width = clamp(Math.round(view.scale * 0.46), 20, 30);
            height = Math.round(width * 50 / 58);
        }
        return { x, y, width, height };
    }

    function readyImage(image) {
        return image?.complete && image.naturalWidth > 0;
    }

    function mapSprite(ctx, image, x, y, width, height, alpha, fallback) {
        ctx.save();
        ctx.globalAlpha = alpha;
        if (readyImage(image)) {
            ctx.drawImage(image, Math.round(x - width / 2), Math.round(y - height / 2), width, height);
        } else {
            pixelDiamond(ctx, x, y, Math.min(width, height) / 3, fallback, '#241810');
        }
        ctx.restore();
    }

    function paintCorridor(ctx, line, view, road) {
        const a = view.point(line.from), b = view.point(line.to);
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy);
        const visited = view.visited.has(line.from) && view.visited.has(line.to);
        const roadH = clamp(Math.round(view.scale * 0.28), 13, 22);
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dist, 0);
        ctx.lineWidth = roadH * 0.72;
        ctx.strokeStyle = 'rgba(7, 5, 4, 0.72)';
        ctx.stroke();
        if (line.gate) {
            ctx.lineWidth = roadH * 0.85;
            ctx.strokeStyle = 'rgba(216, 98, 56, 0.34)';
            ctx.stroke();
        }
        ctx.globalAlpha = line.gate ? (visited ? 0.96 : 0.76) : visited ? 1 : 0.44;
        if (readyImage(road)) {
            const trim = road.naturalWidth > 32 ? 8 : 0;
            const srcFullW = road.naturalWidth - trim * 2;
            const tileW = roadH * srcFullW / road.naturalHeight;
            for (let offset = 0; offset < dist; offset += tileW) {
                const seg = Math.min(tileW, dist - offset);
                ctx.drawImage(road, trim, 0, seg / tileW * srcFullW, road.naturalHeight,
                    Math.round(offset), Math.round(-roadH / 2), Math.ceil(seg), roadH);
            }
        } else {
            for (let offset = 0; offset < dist; offset += 4) {
                const y = (offset % 8 ? 1 : 0) - Math.round(roadH / 4), width = Math.min(4, dist - offset);
                ctx.fillStyle = '#1d120c';
                ctx.fillRect(offset, y - 1, width, Math.round(roadH / 2) + 2);
                ctx.fillStyle = visited ? '#785339' : '#4e3525';
                ctx.fillRect(offset, y, width, Math.round(roadH / 2));
            }
        }
        ctx.restore();
    }

    function paintChamber(ctx, box, room, view, alive, elitePack, degree, art) {
        const { x, y, width, height } = chamberRect(box, room, view);
        const visited = view.visited.has(box.index);
        if (room.role === 'boss') {
            if (visited) {
                const r = width * 0.68, aura = ctx.createRadialGradient(x, y, 0, x, y, r);
                aura.addColorStop(0, 'rgba(208, 82, 48, 0.42)');
                aura.addColorStop(1, 'rgba(144, 45, 25, 0)');
                disc(ctx, x, y, r, aura);
            }
            mapSprite(ctx, art.boss, x, y, width, height, visited ? 1 : 0.72, '#a64f38');
        } else if (room.role === 'elite') {
            disc(ctx, x, y, width * 0.52, 'rgba(19, 12, 8, 0.76)');
            mapSprite(ctx, art.elite, x, y, width, height, visited ? 1 : 0.62, '#b38d51');
            if (elitePack) pixelDiamond(ctx, x + width * 0.35, y - height * 0.35, 3, '#f2c45a', '#1b1108');
        } else {
            const fork = degree >= 3;
            const alpha = fork ? (visited ? 0.9 : 0.45) : !visited ? 0.46 : alive ? 1 : 0.86;
            mapSprite(ctx, art.room, x, y, width, height, alpha, '#805a3c');
            if (fork) {
                const size = clamp(Math.round(view.scale * 0.35), 17, 24);
                mapSprite(ctx, art.fork, x, y, size, size, visited ? 1 : 0.6, '#b38d51');
            } else if (!visited) {
                ctx.fillStyle = '#9b7f62';
                ctx.fillRect(Math.round(x - 1), Math.round(y - 1), 2.5, 2.5);
            }
            if (elitePack || (!fork && visited && alive)) {
                pixelDiamond(ctx, x, y, 2.6, elitePack ? '#f4c55a' : '#ebb95b', '#1a1009');
            }
        }
    }

    function paintCartographyBase(ctx, run, map, view, art) {
        const { w, h } = view.size;
        ctx.setTransform(ctx.canvas.width / w, 0, 0, ctx.canvas.height / h, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = '#140f0d';
        ctx.fillRect(0, 0, w, h);
        const light = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
        light.addColorStop(0, 'rgba(54, 37, 25, 0.30)');
        light.addColorStop(1, 'rgba(9, 6, 6, 0.50)');
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, w, h);
        const degree = new Map();
        for (const line of map.plan.lines) {
            if (!view.known.has(line.from) || !view.known.has(line.to)) continue;
            degree.set(line.from, (degree.get(line.from) || 0) + 1);
            degree.set(line.to, (degree.get(line.to) || 0) + 1);
            paintCorridor(ctx, line, view, art.road);
        }
        const activeRooms = new Set(), eliteRooms = new Set();
        for (const pack of run.packs || []) {
            if (!pack.aliveIds?.length) continue;
            activeRooms.add(pack.roomId);
            if (pack.eliteIds?.some(id => pack.aliveIds.includes(id))) eliteRooms.add(pack.roomId);
        }
        for (const box of map.plan.boxes) {
            if (!view.known.has(box.index)) continue;
            const room = map.rooms[box.index];
            paintChamber(ctx, box, room, view, activeRooms.has(room.id), eliteRooms.has(room.id), degree.get(box.index), art);
        }
    }

    function paintRoute(ctx, points, phase) {
        let next = phase % 9;
        for (let i = 1; i < points.length; i++) {
            const a = points[i - 1], b = points[i], dx = b.x - a.x, dy = b.y - a.y;
            const length = Math.hypot(dx, dy);
            for (; next < length; next += 9) {
                const x = Math.round(a.x + dx * next / length), y = Math.round(a.y + dy * next / length);
                ctx.fillStyle = '#140d09';
                ctx.fillRect(x - 2, y - 2, 5, 5);
                ctx.fillStyle = '#f5df96';
                ctx.fillRect(x - 1, y - 1, 3, 3);
            }
            next -= length;
        }
        const { x, y, radius } = points.at(-1);
        const count = Math.max(12, Math.round(radius * Math.PI / 3) * 2);
        for (let i = 0; i < count; i++) {
            const angle = i * 2 * Math.PI / count;
            ctx.fillStyle = i % 2 ? '#f5df96' : '#7ff0de';
            ctx.fillRect(Math.round(x + radius * Math.cos(angle)) - 1, Math.round(y + radius * Math.sin(angle)) - 1, 2, 2);
        }
    }

    function paintMapMarks(canvas, view, route, phase, art) {
        const markerRoom = view.here || view.fallbackHere;
        if (!markerRoom) return;
        const ctx = canvas.getContext('2d'), { x, y } = view.point(markerRoom.index);
        const marked = markerRoom.role === 'boss' || markerRoom.role === 'elite';
        const r = clamp(view.scale * (marked ? 0.34 : 0.23), 9, 21);
        ctx.save();
        ctx.setTransform(canvas.width / view.size.w, 0, 0, canvas.height / view.size.h, 0, 0);
        ctx.imageSmoothingEnabled = false;
        if (route.length) paintRoute(ctx, route, phase);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(6, 20, 18, 0.8)';
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.strokeStyle = '#7ff0de';
        ctx.lineWidth = 1.5;
        ctx.shadowColor = 'rgba(100, 235, 207, 0.45)';
        ctx.shadowBlur = 3;
        ctx.stroke();
        ctx.shadowBlur = 0;
        const ph = clamp(Math.round(view.scale * 0.28), 14, 21), pw = Math.round(ph * 10 / 14);
        mapSprite(ctx, art.player, x + (marked ? Math.round(r * 0.52) : 0),
            y + (marked ? Math.round(r * 0.36) : 0), pw, ph, 1, '#7ff0de');
        ctx.restore();
    }

    function installMap() {
        const native = w.actExplorationRoomsUi;
        if (typeof native?.draw !== 'function') return;
        const views = new Map();
        let art, artVersion = 0;
        function mapArt() {
            if (art) return art;
            art = {};
            const files = {
                road: 'celtic-map-borderless-road.png', room: 'minimap-pro-room.png',
                fork: 'celtic-map-fork.png', elite: 'celtic-map-elite.png',
                boss: 'celtic-map-boss.png', player: 'minimap-pro-player.png'
            };
            for (const [key, file] of Object.entries(files)) {
                const url = 'assets/ui/pixel/' + file + '?v=1';
                const cached = w.stageAssetRetry?.image?.(url);
                const image = art[key] = cached || new Image();
                image.addEventListener('load', () => {
                    artVersion++;
                    for (const [canvas, entry] of views) {
                        if (isCurrent(canvas, entry)) draw(canvas, entry.run, entry.map, entry.rev);
                        else forget(canvas);
                    }
                });
                if (!cached) image.src = url;
            }
            return art;
        }
        let frame = 0;
        const reduced = () => document.body.classList.contains('reduced-effects') || w.uiDisplay?.reducedEffects?.() || w.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const schedule = () => { if (!frame && !document.hidden && !document.body.classList.contains('startup-active')) frame = requestAnimationFrame(refresh); };
        const pixelRatio = () => clamp(Number(w.devicePixelRatio) || 2, 2, 3);
        const storyMap = map => map?.plan?.boxes?.length && !map.colonyDefense && !map.grandBreach;

        function present(canvas, entry, phase) {
            const ctx = canvas.getContext('2d');
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(entry.base, 0, 0);
            paintMapMarks(canvas, entry.view, entry.route, phase, art);
        }

        function forget(canvas) {
            observer?.unobserve(canvas);
            views.delete(canvas);
            if (canvas.dataset.mapArt === 'gothic-pixel') delete canvas.dataset.mapArt;
            return native.forgetMapBase?.(canvas);
        }

        function isCurrent(canvas, entry) {
            const owner = liveOwner();
            return canvas.isConnected && canvas.dataset.view === 'rooms' && owner === entry.owner &&
                (!w.actExplorationState?.current || w.actExplorationState.current(owner) === entry.run);
        }

        const observer = w.ResizeObserver && new w.ResizeObserver(changes => {
            for (const { target: canvas } of changes) {
                const entry = views.get(canvas);
                if (!entry) continue;
                if (!isCurrent(canvas, entry)) { forget(canvas); continue; }
                if (!canvas.getClientRects().length || canvas.width <= 1) continue;
                const { w, h } = canvasLogicalSize(canvas);
                if (w !== entry.view.size.w || h !== entry.view.size.h || entry.dpr !== pixelRatio()) {
                    draw(canvas, entry.run, entry.map, entry.rev);
                }
            }
        });

        function refresh(now) {
            frame = 0;
            for (const [canvas, entry] of views) {
                if (!isCurrent(canvas, entry) || canvas.width <= 1 || canvas.closest('[hidden]')) {
                    forget(canvas);
                    continue;
                }
                const here = w.actExplorationRooms.roomAt(entry.map, entry.owner.gridPlayer);
                if (here?.index !== entry.view.here?.index) draw(canvas, entry.run, entry.map, entry.rev);
                else if (entry.route.length) {
                    const still = reduced();
                    present(canvas, entry, still ? 0 : now / 55 % 9);
                    if (!still) schedule();
                }
            }
        }

        function draw(canvas, run, map, rev) {
            const rooms = w.actExplorationRooms, state = w.actExplorationState, owner = liveOwner();
            if (!canvas || !run || !map) return;
            if (!storyMap(map) || !rooms?.roomAt || !owner?.gridPlayer || !state) {
                if (views.has(canvas)) forget(canvas);
                return native.draw(canvas, run, map, rev);
            }
            const previous = views.get(canvas);
            if (!previous) native.forgetMapBase?.(canvas);
            canvas.dataset.mapArt = 'gothic-pixel';
            const view = roomView(canvas, rooms, run, map, owner.gridPlayer);
            if (!view) {
                forget(canvas);
                return native.draw(canvas, run, map, rev);
            }
            if (!view.here) {
                const door = rooms.doorAt?.(map, owner.gridPlayer), prev = previous?.view.here;
                view.fallbackHere = map.rooms[door?.room] || (map.rooms.includes(prev) ? prev : map.entry);
            }
            const cmd = state.markedDestination?.(run);
            const door = cmd && rooms.doorAt?.(map, cmd);
            const dest = door ? map.rooms[door.to] : cmd && rooms.roomAt(map, cmd);
            const route = dest && view.known.has(dest.index) && view.here && dest.index !== view.here.index
                ? roomRoute(map, view, dest.index).map(view.point) : [];
            if (route.length) {
                const { width, height } = chamberRect(map.plan.boxes[dest.index], dest, view);
                route.at(-1).radius = Math.max(width, height) / 2 + 2;
            }
            const images = mapArt();
            const base = previous?.base || document.createElement('canvas');
            const dpr = pixelRatio();
            const bw = Math.max(1, Math.round(view.size.w * dpr)), bh = Math.max(1, Math.round(view.size.h * dpr));
            for (const surface of [base, canvas]) {
                if (surface.width !== bw) surface.width = bw;
                if (surface.height !== bh) surface.height = bh;
            }
            // The runtime bumps rev when visits, packs or map state change. Moving a
            // destination alone only needs a new overlay over the cached room art.
            const sameBase = previous && rev != null && previous.rev === rev && previous.map === map && previous.run === run &&
                previous.artVersion === artVersion && previous.dpr === dpr && previous.view.size.w === view.size.w && previous.view.size.h === view.size.h &&
                previous.view.scale === view.scale && previous.view.size.pad === view.size.pad && previous.view.here?.index === view.here?.index;
            if (!sameBase) paintCartographyBase(base.getContext('2d'), run, map, view, images);
            if (canvas.dataset.view !== 'rooms') canvas.dataset.view = 'rooms';
            const entry = { owner, run, map, rev, view, route, base, dpr, artVersion };
            if (!views.size) document.addEventListener('visibilitychange', onVisibilityChange);
            views.set(canvas, entry);
            if (!previous) observer?.observe(canvas);
            const still = reduced();
            present(canvas, entry, still ? 0 : performance.now() / 55 % 9);
            if (route.length && !still) schedule();
        }

        function pick(event, run, map) {
            if (!storyMap(map)) return native.pick(event, run, map);
            const canvas = event.currentTarget, entry = views.get(canvas);
            const rooms = w.actExplorationRooms, owner = liveOwner();
            if (!run || !rooms?.roomAt || !owner?.gridPlayer || !w.actExplorationState) return native.pick(event, run, map);
            const view = entry?.map === map && entry.run === run ? entry.view : roomView(canvas, rooms, run, map, owner.gridPlayer);
            const rect = canvas.getBoundingClientRect();
            if (!view || !rect.width || !rect.height) return null;
            const px = (event.clientX - rect.left) / rect.width * view.size.w;
            const py = (event.clientY - rect.top) / rect.height * view.size.h;
            let nearest = null, best = Infinity;
            for (const box of map.plan.boxes) {
                if (!view.known.has(box.index)) continue;
                const room = map.rooms[box.index];
                const { x, y, width, height } = chamberRect(box, room, view);
                const dx = px - x, dy = py - y;
                if (Math.abs(dx) > width / 2 + 6 || Math.abs(dy) > height / 2 + 6) continue;
                const distance = dx * dx + dy * dy;
                if (distance < best) { best = distance; nearest = room; }
            }
            if (!nearest) return null;
            if (view.visited.has(nearest.index)) return { gx: nearest.gx, gy: nearest.gy };
            const doors = map.doors.filter(door => door.to === nearest.index && view.visited.has(door.room));
            const door = doors.find(door => door.room === view.here?.index) || doors[0];
            return door ? { gx: door.cell.gx, gy: door.cell.gy } : null;
        }

        function onVisibilityChange() {
            if (!document.hidden && views.size) schedule();
        }
        w.actExplorationRoomsUi = Object.freeze({ ...native, draw, pick, forgetMapBase: forget,
            dispose() {
                document.removeEventListener('visibilitychange', onVisibilityChange);
                for (const canvas of views.keys()) forget(canvas);
                observer?.disconnect();
                cancelAnimationFrame(frame);
                frame = 0;
                return native.dispose?.();
            }
        });
    }

    function installBattleCamera() {
        const origStageView = w.stageView;
        const origLayout = origStageView?.layout || origStageView;
        if (!origStageView || typeof origLayout?.portraitRoomTile !== 'function' || origStageView.__rigninWideCamera) return;

        const WIDE_PORTRAIT_CAMERA = Object.freeze({ zoom: 1.45, columns: 7.35, floorRows: 5 });
        function portraitRoomTile(tile, width, height, rows) {
            const baseTile = Number(tile) || 0;
            const rowCount = Math.min(Math.max(1, Number(rows) || WIDE_PORTRAIT_CAMERA.floorRows), WIDE_PORTRAIT_CAMERA.floorRows);
            const tallest = typeof origLayout.tallestTile === 'function'
                ? origLayout.tallestTile(width, height, rowCount)
                : Infinity;
            const limit = Math.floor(Math.min(width / WIDE_PORTRAIT_CAMERA.columns, tallest));
            const zoomed = Math.round(baseTile * WIDE_PORTRAIT_CAMERA.zoom);
            let chosen = Math.max(baseTile, Math.min(zoomed, limit));
            // Snap to a four-pixel step while preserving map coverage.
            const snapped = Math.floor(chosen / 4) * 4;
            if (snapped >= baseTile && chosen - snapped <= 3) chosen = snapped;
            return chosen;
        }

        const nextLayout = Object.freeze({ ...origLayout, portraitRoomTile });
        w.stageView = Object.freeze({ ...origStageView, portraitRoomTile, layout: nextLayout, __rigninWideCamera: true });

        const origDisplay = w.uiDisplay;
        if (!origDisplay || origDisplay.__rigninDesktopHiDpi || w.appPlatform?.android || w.appPlatform?.ios) return;

        function hostFrameScale() {
            try {
                const frame = w.frameElement;
                if (!frame || !w.innerWidth) return 1;
                const rect = frame.getBoundingClientRect();
                if (!rect.width) return 1;
                const ratio = rect.width / w.innerWidth;
                return Number.isFinite(ratio) && ratio > 0.25 && ratio < 4 ? ratio : 1;
            } catch {
                return 1;
            }
        }

        const wrappedDisplay = Object.freeze(Object.create(origDisplay, {
            __rigninDesktopHiDpi: { value: true, enumerable: false },
            battleRenderScale: {
                enumerable: true,
                get() {
                    const base = Number(origDisplay.battleRenderScale) || 1;
                    const dpr = Math.max(1, Number(w.devicePixelRatio) || 1);
                    const factor = Math.max(0.25, Number(origDisplay.factor) || 1);
                    const effective = dpr * factor * hostFrameScale();
                    const desktopScale = Math.max(1, effective / Math.max(1, Math.ceil(effective / 2 - 1e-6)));
                    return Math.max(base, desktopScale);
                }
            }
        }));
        w.uiDisplay = wrappedDisplay;
        if (typeof w.resizeBattlefieldCanvas === 'function') w.resizeBattlefieldCanvas();

        try {
            const frame = w.frameElement;
            const Observer = w.parent?.ResizeObserver || w.ResizeObserver;
            if (!frame || !Observer) return;
            let lastScale = wrappedDisplay.battleRenderScale;
            let pending = 0;
            function scheduleResize() {
                if (pending) return;
                pending = w.requestAnimationFrame(() => {
                    pending = 0;
                    const scale = wrappedDisplay.battleRenderScale;
                    if (scale === lastScale) return;
                    lastScale = scale;
                    if (typeof w.resizeBattlefieldCanvas === 'function') w.resizeBattlefieldCanvas();
                });
            }

            const sizeObserver = new Observer(scheduleResize);
            sizeObserver.observe(frame);
            // Director writes the transform inline. CSS transforms alone do not notify ResizeObserver.
            const styleObserver = new w.MutationObserver(scheduleResize);
            styleObserver.observe(frame, { attributes: true, attributeFilter: ['style'] });
            w.addEventListener('pagehide', event => {
                if (event.persisted) return;
                sizeObserver.disconnect();
                styleObserver.disconnect();
                w.cancelAnimationFrame(pending);
            });
        } catch {
            // Embedded hosts may restrict access to the parent frame.
        }
    }

    function installSeamlessRoomBounds() {
        // Alternate whole samples around the boundary. The target clips the last tile.
        function sideTiles(ctx, image, srcX, srcY, width, height, edge, end, top, left) {
            const step = left ? -width : width;
            for (let x = edge, flip = true; left ? x > end : x < end; x += step, flip = !flip) {
                ctx.save();
                ctx.translate(x + (left ? -width : 0) + (flip ? width : 0), top);
                if (flip) ctx.scale(-1, 1);
                ctx.drawImage(image, srcX, srcY, width, height, 0, 0, width, height);
                ctx.restore();
            }
        }

        function bottomTiles(ctx, band, width, height, bottom, end, srcY = 0) {
            for (let y = bottom, flip = true; y < end; y += height, flip = !flip) {
                ctx.save();
                ctx.translate(0, y + (flip ? height : 0));
                if (flip) ctx.scale(1, -1);
                ctx.drawImage(band, 0, srcY, width, height, 0, 0, width, height);
                ctx.restore();
            }
        }

        function featherSides(ctx, left, right, width, top, depth) {
            ctx.save();
            ctx.globalCompositeOperation = 'destination-out';
            const fade = ctx.createLinearGradient(0, top, 0, top + depth);
            fade.addColorStop(0, 'black');
            fade.addColorStop(1, 'transparent');
            ctx.fillStyle = fade;
            ctx.fillRect(0, top, left, depth);
            ctx.fillRect(right, top, width - right, depth);
            ctx.restore();
        }

        function exteriorClip(ctx, width, height, x, y, rw, rh) {
            ctx.beginPath();
            ctx.rect(0, 0, width, height);
            ctx.rect(x, y, rw, rh);
            ctx.clip('evenodd');
        }

        function perimeterDusk(ctx, width, height, left, top, right, bottom) {
            for (const [edge, end] of [[left, 0], [right, width]]) {
                if (end === 0 ? edge <= 0 : edge >= end) continue;
                const fade = ctx.createLinearGradient(edge, 0, edge + Math.sign(end - edge) * 140, 0);
                fade.addColorStop(0, 'rgba(18, 13, 10, 0.08)');
                fade.addColorStop(76 / 140, 'rgba(12, 9, 8, 0.30)');
                fade.addColorStop(1, 'rgba(10, 7, 6, 0.42)');
                ctx.fillStyle = fade;
                ctx.fillRect(Math.min(edge, end), top, Math.abs(end - edge), height - top);
            }
            if (bottom >= height) return;
            const fade = ctx.createLinearGradient(0, bottom, 0, bottom + 96);
            fade.addColorStop(0, 'rgba(16, 11, 9, 0.10)');
            fade.addColorStop(1, 'rgba(10, 8, 7, 0.38)');
            ctx.fillStyle = fade;
            ctx.fillRect(0, bottom, width, height - bottom);
        }

        function extendRoot(base, room, box) {
            const { width, height } = base;
            const x = Math.round((room.x0 - box.x) * 64), y = Math.round((room.y0 - box.y) * 32);
            const left = clamp(x, 0, width), top = clamp(y, 0, height);
            const right = clamp(x + Math.round((room.x1 - room.x0 + 1) * 64), 0, width);
            const bottom = clamp(y + Math.round((room.y1 - room.y0 + 1) * 32), 0, height);
            const rw = right - left, rh = bottom - top;
            if (rw < 32 || rh < 24) return base;

            const out = document.createElement('canvas');
            out.width = width;
            out.height = height;
            const ctx = out.getContext('2d');
            ctx.imageSmoothingEnabled = false;
            const insetX = Math.min(20, Math.floor(rw * 0.10));
            const sampleW = Math.min(192, rw - insetX * 2);
            sideTiles(ctx, base, left + insetX, top, sampleW, rh, left, 0, top, true);
            sideTiles(ctx, base, right - insetX - sampleW, top, sampleW, rh, right, width, top, false);
            if (bottom < height) {
                const insetTop = Math.min(18, Math.floor(rh * 0.12)), insetBot = Math.min(14, Math.floor(rh * 0.10));
                const sampleH = Math.min(96, rh - insetTop - insetBot), srcY = bottom - insetBot - sampleH;
                const band = document.createElement('canvas');
                band.width = width;
                band.height = sampleH;
                const strip = band.getContext('2d');
                strip.imageSmoothingEnabled = false;
                strip.drawImage(out, 0, srcY, width, sampleH, 0, 0, width, sampleH);
                strip.drawImage(base, left, srcY, rw, sampleH, left, 0, rw, sampleH);
                bottomTiles(ctx, band, width, sampleH, bottom, height);
            }
            featherSides(ctx, left, right, width, top, 20);
            ctx.save();
            exteriorClip(ctx, width, height, left, top, rw, rh);
            perimeterDusk(ctx, width, height, left, top, right, bottom);
            ctx.restore();
            ctx.drawImage(base, 0, 0);
            return out;
        }

        const scene = w.stageScene;
        if (scene?.paintRoom && !scene.__rigninSeamlessBounds) {
            const origPaintRoom = scene.paintRoom;
            function paintRoom(map, room, box) {
                const base = origPaintRoom(map, room, box);
                return scene.usesFiniteTerrain?.(map, 'scene') && base?.width > 0 && base.height > 0 && room && box
                    ? extendRoot(base, room, box) : base;
            }
            w.stageScene = Object.freeze({ ...scene, paintRoom, __rigninSeamlessBounds: true,
                preparation: Object.freeze({ ...scene.preparation, paintRoom }) });
        }

        // Grow scratch surfaces only as needed. All copying and tiling here uses device pixels.
        let floorScratch, sideScratch;
        function scratch(canvas, width, height) {
            canvas ||= document.createElement('canvas');
            if (canvas.width < width) canvas.width = width;
            if (canvas.height < height) canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, width, height);
            ctx.imageSmoothingEnabled = false;
            return canvas;
        }

        function excludeDoorPads(ctx, view, p, width, height) {
            for (const door of view.map.doors || []) {
                if (door.room !== view.room.index || !door.cells?.length || door.side === 'north') continue;
                const first = door.cells[0], last = door.cells.at(-1);
                const x = Math.round(p.mapX + first.gx * p.tileW), y = Math.round(p.mapY + first.gy * p.tileH);
                const right = Math.round(p.mapX + (last.gx + 1) * p.tileW);
                const bottom = Math.round(p.mapY + (last.gy + 1) * p.tileH);
                // Separate clips keep overlapping pads excluded as a union.
                exteriorClip(ctx, width, height, x, y, right - x, bottom - y);
            }
        }

        function extendRegion(ctx, view, p, area) {
            const { width, height } = area, room = view.room;
            const x = Math.round(p.mapX + room.x0 * p.tileW), y = Math.round(p.mapY + room.y0 * p.tileH);
            const rw = Math.round((room.x1 - room.x0 + 1) * p.tileW), rh = Math.round((room.y1 - room.y0 + 1) * p.tileH);
            const right = x + rw, bottom = y + rh;
            if (x <= 0 && right >= width && bottom >= height) return;
            const visL = Math.max(0, x), visR = Math.min(width, right);
            const visT = Math.max(0, y), visB = Math.min(height, bottom);
            if (visL >= visR || visT >= visB) return;

            const tr = ctx.getTransform(), sx = Math.abs(tr.a) || 1, sy = Math.abs(tr.d) || 1;
            const px = value => Math.round(tr.e + value * sx), py = value => Math.round(tr.f + value * sy);
            const origin = px(0), wide = px(width) - origin;
            const leftPx = px(visL) - origin, rightPx = px(visR) - origin;
            const fw = rightPx - leftPx, fh = py(visB) - py(visT);
            if (fw < 1 || fh < 1) return;
            floorScratch = scratch(floorScratch, fw, fh);
            floorScratch.getContext('2d').drawImage(ctx.canvas, px(visL), py(visT), fw, fh, 0, 0, fw, fh);

            sideScratch = scratch(sideScratch, wide, fh);
            const sides = sideScratch.getContext('2d');
            const inset = Math.min(Math.round(12 * sx), Math.floor(fw / 10));
            const sampleW = Math.max(1, Math.min(Math.round(144 * sx), fw - inset * 2));
            sideTiles(sides, floorScratch, inset, 0, sampleW, fh, leftPx, 0, 0, true);
            sideTiles(sides, floorScratch, fw - inset - sampleW, 0, sampleW, fh, rightPx, wide, 0, false);

            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, width, height);
            ctx.clip();
            exteriorClip(ctx, width, height, x, y, rw, rh);
            excludeDoorPads(ctx, view, p, width, height);
            ctx.imageSmoothingEnabled = false;
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, origin, py(visT));
            if (bottom < height) {
                const insetBot = Math.min(Math.round(10 * sy), Math.floor(fh / 10));
                const sampleH = Math.max(1, Math.min(Math.round(80 * sy), fh - insetBot));
                const srcY = fh - insetBot - sampleH;
                sides.drawImage(floorScratch, 0, srcY, fw, sampleH, leftPx, srcY, fw, sampleH);
                bottomTiles(ctx, sideScratch, wide, sampleH, fh, py(height) - py(visT), srcY);
            }
            featherSides(sides, leftPx, rightPx, wide, py(y) - py(visT), 12 * sy);
            if (leftPx > 0) ctx.drawImage(sideScratch, 0, 0, leftPx, fh, 0, 0, leftPx, fh);
            if (rightPx < wide) ctx.drawImage(sideScratch, rightPx, 0, wide - rightPx, fh, rightPx, 0, wide - rightPx, fh);
            ctx.restore();
            perimeterDusk(ctx, width, height, x, y, right, bottom);
            ctx.restore();
        }

        const region = w.stageRegion;
        if (region?.drawFar && !region.__rigninSeamlessBounds) {
            w.stageRegion = Object.freeze({ ...region, __rigninSeamlessBounds: true,
                drawFar(ctx, view, p, area, terrainZone) {
                    const result = region.drawFar(ctx, view, p, area, terrainZone);
                    if (view?.room && p && area && region.usesMobileTerrain?.(view.map)) extendRegion(ctx, view, p, area);
                    return result;
                }
            });
        }

        const roomsView = w.stageRoomsView;
        if (!roomsView?.focus || !roomsView.renderer?.focus || roomsView.__rigninSeamlessBounds) return;
        function tighten(result, owner, run, view) {
            if (!result || !owner || !(view?.columns > 0)) return result;
            const map = w.actExplorationDoors?.stageMap(run);
            if (!map || map.colonyDefense || map.grandBreach) return result;
            const room = w.actExplorationRooms?.roomAt(map, owner.gridPlayer);
            if (!room) return result;
            const minX = room.x0 - 0.55, maxX = room.x1 + 1.55;
            if (maxX - minX <= view.columns) return result;
            const gx = clamp(result.gx, minX + view.columns / 2, maxX - view.columns / 2);
            return gx === result.gx ? result : { ...result, gx };
        }
        w.stageRoomsView = Object.freeze({ ...roomsView, __rigninSeamlessBounds: true,
            focus(run, cell, view) {
                return tighten(roomsView.focus(run, cell, view), liveOwner(), run, view);
            },
            renderer: Object.freeze({ ...roomsView.renderer,
                focus(owner, run, cell, view) {
                    return tighten(roomsView.renderer.focus(owner, run, cell, view), owner, run, view);
                }
            })
        });
    }

    function wrap(name, decorate) {
        if (typeof w[name] === 'function') replaceBinding(w, name, decorate(w[name]));
    }

    // A frozen API can still have a replaceable binding on its host.
    function replaceBinding(host, key, value) {
        if (!host) return false;
        const descriptor = Object.getOwnPropertyDescriptor(host, key);
        try {
            if (!descriptor || descriptor.writable || descriptor.set) return Reflect.set(host, key, value);
            if (descriptor.configurable) {
                Object.defineProperty(host, key, { value, configurable: true, enumerable: descriptor.enumerable });
                return true;
            }
        } catch { /* Read-only native bindings keep their original implementation. */ }
        return false;
    }

    const crispTextFamily = "'Galmuri14', 'Galmuri11', sans-serif";
    const HAKEN_WATCH_DURATION_MS = 600_000;
    const HAKEN_BELT_NAME = '하켄의 허리띠';
    const hakenEffect = '1레벨당 기본 피해 +5 / 생명력 및 에너지 보호막 재생 불가 / 생명력 및 에너지 보호막 흡수 불가';
    const hakenMilestones = [
        [120_000, '크윽… 거기 서 있지만 말고, 좀 도와주게…!'],
        [300_000, '숨이… 점점 가빠지는군… 정말 보고만 있을 셈인가…'],
        [480_000, '더는… 버티기 힘들어… 다리에 힘이 풀려…'],
        [570_000, '…차가워지는군… 뿌리들이 나를 끌어내려…']
    ];
    const firstActLoop = owner => owner?.currentZoneId === 0 && (owner.season || 1) === 1;
    const isHakenHiddenDeadInCurrentRoom = owner => firstActLoop(owner) && owner.hakenHiddenDead === true;
    function isHakenBeltItem(item) {
        return !!item && (item.hakenBeltNoRecovery === true || item.uniqueEffectParams?.hakenNoRecovery === true || item.name === HAKEN_BELT_NAME);
    }
    const hasHakenBeltEquipped = owner => isHakenBeltItem(owner?.equipment?.['허리띠']);
    function createHakenBeltItem(owner) {
        const id = typeof w.nextItemId === 'function' ? w.nextItemId() :
            (owner.nextItemId = Math.max(Number(owner.nextItemId) || 1000, Math.floor(Date.now() % 900000000)) + 1);
        const base = w.BASE_ITEM_DB?.find?.(row => row.id === 'rope_belt');
        return {
            id, name: HAKEN_BELT_NAME, baseId: base?.id || 'rope_belt', baseName: base?.name || '로프 허리띠',
            slot: '허리띠', rarity: 'unique', reqTier: 1, itemTier: 1, hiddenTier: 1, reqLv: 1,
            reqStr: 0, reqDex: 0, reqInt: 0, quality: 0,
            baseStats: [{ id: 'flatHp', statName: '최대 생명력', val: 16, originalVal: null }], stats: [], uniqueStats: [],
            uniqueEffect: hakenEffect, uniqueEffectKey: 'flatDmgPerLevel', uniqueEffectParams: { perLevel: 5, hakenNoRecovery: true },
            flavor: '“구해줄 손이 닿지 않은 자리에는 낡은 허리띠만 남았다.”', hakenBeltNoRecovery: true,
            icon: 'assets/items/pixel-v1/base/base-rope_belt.png'
        };
    }

    function installHakenRecoveryRules() {
        function clearLeech(owner) {
            if (Array.isArray(owner.playerLeechInstances)) owner.playerLeechInstances.length = 0;
        }
        // Basic casts calculate a second stat snapshot directly through equipmentStatCalculator.
        for (const name of ['equipmentStatCalculator', 'getPlayerStats']) {
            wrap(name, original => function (includeBreakdowns, attributesOnly, ...rest) {
                const stats = original.call(this, includeBreakdowns, attributesOnly, ...rest);
                if (!stats || attributesOnly || !hasHakenBeltEquipped(liveOwner())) return stats;
                const result = { ...stats, regen: 0, energyShieldRegenRate: 0, leech: 0, spellLeech: 0, esLeech: 0,
                    uniqueInstantLeechPct: 0, uniqueChaosDamageInstantLeechPct: 0, uniqueEsRecoverOnCritPct: 0,
                    uniqueBlockRecoverEnergyShieldPct: 0, uniqueEnergyShieldBreakRecharge: null, uniqueLifeRecoupTakenDamage: null,
                    hakenBeltNoRecovery: true };
                if (stats.breakdowns) {
                    result.breakdowns = { ...stats.breakdowns };
                    for (const key of ['regen', 'leech']) {
                        const line = stats.breakdowns[key];
                        if (line && typeof line === 'object' && 'final' in line) {
                            result.breakdowns[key] = { ...line, final: '0% (하켄의 허리띠: 불가)' };
                        }
                    }
                }
                return result;
            });
        }
        wrap('recoverPlayerTick', original => function (stats) {
            const owner = liveOwner();
            advanceHakenWatch(owner);
            if (!hasHakenBeltEquipped(owner)) return original.apply(this, arguments);
            clearLeech(owner);
            owner.crusaderEsRegenUntil = 0;
            const maxHp = Math.max(1, Number(stats?.maxHp) || 1);
            const cap = typeof w.getPlayerEnergyShieldRecoveryCap === 'function' ? w.getPlayerEnergyShieldRecoveryCap(stats || {}) : stats?.energyShield;
            const esCap = Math.max(0, Math.floor(Number(cap) || 0));
            owner.playerHp = Number.isFinite(owner.playerHp) ? clamp(owner.playerHp, 0, maxHp) : maxHp;
            owner.playerEnergyShield = Number.isFinite(owner.playerEnergyShield) ? clamp(owner.playerEnergyShield, 0, esCap) : 0;
        });
        wrap('applyActRestRecovery', original => function (...args) {
            return hasHakenBeltEquipped(liveOwner()) ? 0 : original.apply(this, args);
        });
        function gateLeech(original, explicitOwner) {
            return function (...args) {
                const owner = explicitOwner ? args[0] : liveOwner();
                if (!hasHakenBeltEquipped(owner)) return original.apply(this, args);
                clearLeech(owner);
                return 0;
            };
        }
        for (const name of ['applyPlayerHitLeech', 'addPlayerLeechInstance', 'applyInstantPlayerLeech', 'tickPlayerLeech']) {
            wrap(name, original => gateLeech(original, false));
        }
        const combat = w.GameModules?.combat, resources = combat?.resources, player = resources?.player;
        if (player) {
            const overrides = {};
            for (const name of ['hit', 'store', 'instant', 'tick']) {
                if (typeof player[name] === 'function') overrides[name] = gateLeech(player[name], true);
            }
            const wrapped = { ...player, ...overrides };
            if (!replaceBinding(combat, 'resources', { ...resources, player: wrapped }) && !replaceBinding(resources, 'player', wrapped)) {
                for (const [name, fn] of Object.entries(overrides)) replaceBinding(player, name, fn);
            }
        }
        wrap('getUniqueEffectApplicationHint', original => function (item, ...rest) {
            return isHakenBeltItem(item) ? '장착 중 상시 적용 (레벨당 기본 피해 +5, 생명력/보호막 재생·흡수 불가)' :
                original.call(this, item, ...rest);
        });
    }

    let watchClock = null, hakenSpeech = null, hakenHead = null;
    function rescueContext(owner) {
        const run = w.actExplorationState?.current?.(owner);
        const room = run && w.actExplorationDoors?.room?.(run);
        const pack = room && run.packs?.find(p => p.rescue && p.roomId === room.id && Array.isArray(p.aliveIds) && p.aliveIds.length);
        return { run, room, pack };
    }
    function hakenCell(owner, room) {
        const target = owner.enemies?.find(e => cellOK(e?.rescue))?.rescue;
        const cell = target || w.actExplorationRooms?.npcPost?.(room);
        return cellOK(cell) ? { gx: cell.gx, gy: cell.gy } : { gx: 5, gy: 3 };
    }
    function hakenLine(owner, room, cell, text, death) {
        hakenSpeech = { owner, roomId: room.id, cell, text, death, start: performance.now(), duration: death ? 6000 : 4800 };
        w.addBattleFx?.('npcStruck', { ...cell, duration: death ? 900 : 320 });
    }
    function triggerHakenHiddenDeath(owner, run, room, rescuePack) {
        if (owner.hakenHiddenDead || owner.hakenBeltDropped) return false;
        const cell = hakenCell(owner, room), belt = createHakenBeltItem(owner);
        const options = { highlight: true, guaranteed: true, filterOnPickup: false, ignoreAutoSalvage: true };
        owner.hakenHiddenDead = owner.hakenBeltDropped = true;
        owner.hakenHiddenWatchMs = HAKEN_WATCH_DURATION_MS;
        owner.hakenDeathCell = cell;
        owner.hakenDeathRoomId = room.id;
        for (const enemies of [owner.enemies, rescuePack.waiting]) {
            for (const enemy of enemies || []) if (enemy?.rescue) delete enemy.rescue;
        }
        // The public facade binds the owner. Some rotations put the post on a door pad,
        // so restore the tile after native placement has recorded the drop and its animation.
        const ground = w.actExplorationState?.groundLoot;
        if (typeof ground?.place === 'function') {
            ground.place(run, cell, belt, options);
            const row = run.groundLoot?.find(entry => entry.item === belt);
            if (row) Object.assign(row, cell);
        } else (run.groundLoot ||= []).push({ ...cell, kind: 'equipment', item: belt, ...options });
        hakenHead = watchClock = null;
        invalidateLoot();
        hakenLine(owner, room, cell, '…결국, 끝까지 지켜보기만 했군…', true);
        w.addLog?.('하켄이 몬스터의 공격을 견디지 못하고 쓰러졌습니다… 고유 아이템 [하켄의 허리띠]가 바닥에 떨어졌습니다!', 'unique');
        (w.showGameToast || w.pushGameToast)?.('고유 아이템 [하켄의 허리띠] 드랍!', { tone: 'unique' });
        w.queueImportantSave?.();
        w.updateCombatUI?.(w.getPlayerStats?.(false));
        return true;
    }
    function advanceHakenWatch(owner, dtMs, fastForward = false) {
        if (!firstActLoop(owner) || owner.isBackgroundCalculation || owner.pendingLoopHeroSelection ||
            owner.hakenHiddenDead || owner.hakenBeltDropped || owner.loopStarterWeaponGranted || (!fastForward && document.hidden)) {
            watchClock = null;
            return;
        }
        const { run, room, pack } = rescueContext(owner);
        if (!pack || pack.hakenWatchInterrupted) { watchClock = null; return; }
        const enemies = owner.enemies || [];
        const rescuers = enemies.filter(e => e?.rescue && e.hp > 0);
        // A wounded monster loses its rescue flag on its next native strike. Remember intervention across ticks and saves.
        if (enemies.some(e => e && (e.rescue || pack.aliveIds.includes(e.id)) && e.hp < e.maxHp) ||
            (pack.hakenWatchPackSize || 0) > pack.aliveIds.length) pack.hakenWatchInterrupted = true;
        if (!rescuers.length || pack.hakenWatchInterrupted || !rescuers.every(e => e.hp >= e.maxHp)) {
            watchClock = null;
            return;
        }
        pack.hakenWatchPackSize = pack.aliveIds.length;
        const now = performance.now();
        const elapsed = watchClock?.owner === owner && watchClock.pack === pack ? now - watchClock.at : 0;
        watchClock = { owner, pack, at: now };
        const delta = fastForward ? Math.max(0, Number(dtMs) || 0) : clamp(elapsed, 0, 500);
        const previous = Math.max(0, Number(owner.hakenHiddenWatchMs) || 0);
        owner.hakenHiddenWatchMs = Math.min(HAKEN_WATCH_DURATION_MS, previous + delta);
        for (const [at, line] of hakenMilestones) {
            if (previous < at && owner.hakenHiddenWatchMs >= at) {
                w.addLog?.(line, 'story');
                hakenLine(owner, room, hakenCell(owner, room), line, false);
                w.queueImportantSave?.();
            }
        }
        if (owner.hakenHiddenWatchMs >= HAKEN_WATCH_DURATION_MS) triggerHakenHiddenDeath(owner, run, room, pack);
    }

    function drawHakenMemorial(ctx, point, elapsed) {
        ctx.save();
        try {
            ctx.translate(Math.round(point.x), Math.round(point.y));
            ctx.fillStyle = 'rgba(22, 15, 18, 0.82)';
            ctx.beginPath(); ctx.ellipse(0, 1, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#533538';
            ctx.beginPath(); ctx.moveTo(-14, 1); ctx.lineTo(-5, -5); ctx.lineTo(4, -3);
            ctx.lineTo(13, 2); ctx.lineTo(3, 4); ctx.lineTo(-3, 2); ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#9e5d49';
            ctx.fillRect(-3, -2, 3, 1);
            if (elapsed >= 0 && elapsed < 900) {
                const t = elapsed / 900;
                ctx.globalAlpha *= 1 - t;
                ctx.strokeStyle = '#d55a56';
                ctx.beginPath(); ctx.ellipse(0, 0, 5 + 28*t, 3 + 10*t, 0, 0, Math.PI * 2); ctx.stroke();
                for (let i = 0; i < 13; i++) {
                    const angle = i * 2.4;
                    ctx.fillStyle = i % 3 ? '#c97b6b' : '#c1aba0';
                    ctx.fillRect(Math.cos(angle) * (4 + t*25), Math.sin(angle) * t*9 - t*25, 2, 2);
                }
            }
        } finally { ctx.restore(); }
    }
    let lastDialogueBubble = null;
    function computeDialogueSafeTop(scene) {
        const h = Math.max(120, Number(scene?.height) || 360);
        let safeTop = Math.max(22, Math.ceil(h * 0.045) + 8);
        const lesson = document.querySelector('#battlefield-wrap > .opening-lesson');
        const canvas = byId('battlefield-canvas');
        if (lesson && !lesson.hidden && canvas) {
            const style = w.getComputedStyle(lesson);
            if (style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) > 0.05) {
                const bottomInCanvas = Math.ceil(lesson.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top) + 6;
                if (bottomInCanvas > safeTop && bottomInCanvas < h * 0.42) safeTop = bottomInCanvas;
            }
        }
        return Math.min(safeTop, Math.floor(h * 0.35));
    }
    function syncStorySpeakingAttr(speaking) {
        const wrap = byId('battlefield-wrap'), value = speaking ? '1' : '0';
        if (wrap && wrap.dataset.storySpeaking !== value) wrap.dataset.storySpeaking = value;
    }
    function dialogueScreen(scene, origScreen) {
        return {
            enter(target) {
                origScreen?.enter?.(target);
                const tr = target.getTransform?.();
                if (!tr) return;
                const rs = clamp(Number(scene.renderScale) || Number(target.canvas?.dataset?.renderScale) || 1, 1, 2);
                if (origScreen?.enter || (Math.abs(tr.b) < 0.001 && Math.abs(tr.c) < 0.001 &&
                    Math.abs(tr.a - rs) < 0.01 && Math.abs(tr.d - rs) < 0.01)) {
                    target.setTransform(rs, 0, 0, rs, Math.round(tr.e), Math.round(tr.f));
                } else if ((w.stageDirector?.camera?.()?.zoom || 1) > 1.0005) {
                    target.setTransform(rs, 0, 0, rs, 0, 0);
                }
            },
            project(point) {
                if (!point) return point;
                const p = origScreen?.project ? origScreen.project(point) : point;
                return { ...p, x: Math.round(p.x), y: Math.round(p.y) };
            }
        };
    }
    function drawStoryCard(card, ctx, scene) {
        if (!scene) return card.draw(ctx, scene);
        const ownFillRect = Object.getOwnPropertyDescriptor(ctx, 'fillRect');
        const origFillRect = ctx.fillRect;
        let bubbleShifted = false;
        try {
            ctx.fillRect = function (bx, by, bw, bh) {
                if (!bubbleShifted && typeof ctx.fillStyle === 'string' &&
                    ctx.fillStyle.replace(/\s+/g, '') === 'rgba(12,10,12,0.92)' &&
                    bw > 24 && bw < scene.width - 8 && bh >= 24 && bh < scene.height * 0.72) {
                    bubbleShifted = true;
                    // A line can start inside card.draw. Make room before measuring the lesson.
                    syncStorySpeakingAttr(true);
                    const safeTop = computeDialogueSafeTop(scene);
                    const maxY = Math.max(safeTop, scene.height - bh - 12);
                    const dy = Math.round(clamp(by, safeTop, maxY) - by);
                    if (dy) ctx.translate(0, dy);
                    lastDialogueBubble = { at: performance.now(), rawY: by, drawnY: by + dy, x: bx, w: bw, h: bh,
                        dy, safeTop, sceneWidth: scene.width, sceneHeight: scene.height };
                }
                return origFillRect.call(ctx, bx, by, bw, bh);
            };
            return card.draw(ctx, scene);
        } finally {
            if (ownFillRect) Object.defineProperty(ctx, 'fillRect', ownFillRect);
            else delete ctx.fillRect;
        }
    }
    function drawHakenBubble(ctx, scene, anchor, speech) {
        ctx.save();
        try {
            const point = scene.screen ? scene.screen.project(anchor) : anchor;
            scene.screen?.enter(ctx);
            const tr = ctx.getTransform?.();
            const rs = clamp(Number(scene.renderScale) || Number(ctx.canvas?.dataset?.renderScale) || 1, 1, 2);
            if (tr) ctx.setTransform(rs, 0, 0, rs, Math.round(tr.e), Math.round(tr.f));
            const safeTop = computeDialogueSafeTop(scene);
            ctx.font = '700 14px ' + crispTextFamily;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const maxWidth = Math.max(48, scene.width - 32), lines = [];
            let line = '';
            for (const word of speech.text.split(' ')) {
                const next = line ? line + ' ' + word : word;
                if (line && ctx.measureText(next).width > maxWidth - 16) { lines.push(line); line = word; }
                else line = next;
            }
            lines.push(line);
            const width = Math.ceil(Math.max(...lines.map(s => ctx.measureText(s).width))) + 16;
            const height = 10 + lines.length * 19;
            const x = Math.round(clamp(point.x - width / 2, 8, Math.max(8, scene.width - width - 8)));
            const bubbleTop = point.y - height - 8 - (speech.death ? 46 : 0);
            const y = Math.round(clamp(bubbleTop, safeTop, Math.max(safeTop, scene.height - height - 8)));
            lastDialogueBubble = { at: performance.now(), rawY: bubbleTop, drawnY: y, x, w: width, h: height,
                dy: y - bubbleTop, safeTop, sceneWidth: scene.width, sceneHeight: scene.height };
            ctx.fillStyle = 'rgba(12, 10, 12, 0.94)';
            ctx.strokeStyle = speech.death ? '#d95b5b' : '#e8b878';
            ctx.lineWidth = 1;
            ctx.beginPath(); ctx.roundRect(x + 0.5, y + 0.5, width, height, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#fff6e3';
            lines.forEach((s, i) => w.drawCrispCanvasText(ctx, s, x + width/2, y + 15 + i*19));
        } finally { ctx.restore(); }
    }
    function drawHakenScene(ctx, scene) {
        const owner = liveOwner(), dead = isHakenHiddenDeadInCurrentRoom(owner);
        const elapsed = hakenSpeech ? performance.now() - hakenSpeech.start : Infinity;
        if (hakenSpeech && elapsed >= hakenSpeech.duration) hakenSpeech = null;
        const speech = hakenSpeech?.owner === owner ? hakenSpeech : null;
        if ((!dead && !speech) || !firstActLoop(owner) || scene.observerScene) return;
        const run = w.actExplorationState?.current?.(owner);
        const room = run && w.actExplorationDoors?.room?.(run);
        if (!room || room.id !== (dead ? owner.hakenDeathRoomId : speech.roomId)) return;
        const cell = dead ? owner.hakenDeathCell : speech.cell;
        if (!cellOK(cell)) return;
        const center = w.getGridUnitCenter?.(cell);
        const point = projectCell(scene.projection || scene.gridProj, cellOK(center) ? center : cell);
        if (!point) return;
        if (dead) drawHakenMemorial(ctx, point, speech?.death ? elapsed : Infinity);
        if (speech) {
            const head = !dead && hakenHead?.owner === owner ? hakenHead : { x: point.x, y: point.y - (dead ? 12 : 44) };
            drawHakenBubble(ctx, scene, head, speech);
        }
    }
    function installHakenScenery() {
        const card = w.actTitleCard;
        if (!card?.scenery) return;
        const speaking = () => !!(card.speaking?.() || (hakenSpeech && performance.now() - hakenSpeech.start < hakenSpeech.duration));
        function removeHaken(owner, actors) {
            if (!isHakenHiddenDeadInCurrentRoom(owner)) return;
            for (let i = actors.length - 1; i >= 0; i--) if (actors[i]?.npc?.id === 'haken') actors.splice(i, 1);
        }
        const wrapDraw = source => function (ctx, actor, state) {
            const owner = liveOwner(), haken = actor?.npc?.id === 'haken';
            if (haken && isHakenHiddenDeadInCurrentRoom(owner)) return null;
            const head = source.drawNpc(ctx, actor, state);
            if (haken) hakenHead = { owner, x: actor.x, y: head?.y ?? actor.y - 44 };
            return head;
        };
        const scenery = Object.freeze({ ...card.scenery, drawNpc: wrapDraw(card.scenery), appendNpc(owner, actors, state) {
            const result = card.scenery.appendNpc(owner, actors, state);
            removeHaken(owner, actors);
            return result;
        } });
        replaceBinding(w, 'actTitleCard', Object.freeze({ ...card, scenery, drawNpc: wrapDraw(card),
            appendNpc(actors, state) {
                const result = card.appendNpc(actors, state);
                removeHaken(liveOwner(), actors);
                return result;
            },
            npcAt(point) {
                const npc = card.npcAt(point);
                return npc?.id === 'haken' && isHakenHiddenDeadInCurrentRoom(liveOwner()) ? null : npc;
            },
            draw(ctx, scene) {
                if (speaking()) syncStorySpeakingAttr(true);
                const origScreen = scene?.screen || null;
                const safeScene = scene ? { ...scene } : scene;
                if (safeScene) safeScene.screen = dialogueScreen(safeScene, origScreen);
                const result = drawStoryCard(card, ctx, safeScene);
                syncStorySpeakingAttr(speaking());
                if (safeScene) drawHakenScene(ctx, safeScene);
                return result;
            }
        }));
    }
    function installMonsterImpactFeel() {
        const impactReduced = () => !!w.uiDisplay?.reducedEffects?.();
        const seenImpactFx = new WeakSet();
        const hitStates = new Map(), deathStates = new Map();
        const hitSparks = [], deathBursts = [];
        let impactTransformDepth = 0, lastHitStopWallMs = 0;
        let lastAppliedHitTransform = null, lastAppliedDeathTransform = null;
        let lastProjection = null, impactOwner = liveOwner();

        function knockDirection(from, to) {
            if (pointOK(from) && pointOK(to)) {
                const dx = to.x - from.x, dy = to.y - from.y, length = Math.hypot(dx, dy);
                if (length > 0) return { dirX: dx / length, dirY: dy / length };
            }
            return { dirX: 1, dirY: 0 };
        }
        function microHitStop(visual, throttle, limit, ms) {
            const wall = performance.now(), remaining = Number(visual?.hitStopRemainingMs) || 0;
            if (!visual || wall - lastHitStopWallMs < throttle || remaining >= limit) return;
            visual.hitStopRemainingMs = Math.min(limit, Math.max(remaining, ms));
            lastHitStopWallMs = wall;
        }
        function addBurst(list, cap, burst, pos) {
            if (list.length >= cap) list.shift();
            // Store the feet in grid space too, so debris stays on its tile during a pan.
            const origin = lastProjection?.cellToScreen?.(0, 0);
            if (origin && lastProjection.tileW > 0 && lastProjection.tileH > 0) {
                burst.gx = (pos.x - origin.x) / lastProjection.tileW;
                burst.gy = (pos.y - origin.y) / lastProjection.tileH;
            }
            list.push(burst);
        }
        function registerHit(fx, visual, pos, seed, reduced) {
            const enemy = liveOwner()?.enemies?.find(e => e?.id === fx.enemyId) || pos?.enemy || visual?.enemyGhostPos?.[fx.enemyId]?.enemy;
            const isHeavy = fx.impactTier === 'heavy' || fx.impactTier === 'annihilate' || fx.slam === true;
            const isCrit = !!fx.crit, isBoss = !!enemy?.isBoss, isElite = !!enemy?.isElite;
            const direction = knockDirection(visual?.playerPos, pos);
            const amp = (isHeavy ? 1.48 : isCrit ? 1.32 : 1) * (isBoss ? 0.46 : isElite ? 0.76 : 1);
            hitStates.set(fx.enemyId, { ...direction, start: fx.start, duration: isHeavy ? 240 : isCrit ? 220 : 190,
                amp, isCrit, isHeavy, isBoss, isElite, color: fx.color || '#ffe8b2', seed: seed * 37 });
            if (reduced) return;
            if (pointOK(pos)) addBurst(hitSparks, 44, { ...direction, start: fx.start, duration: isHeavy ? 230 : isCrit ? 200 : 165,
                x: pos.x, y: pos.y, isCrit, isHeavy, isBoss, color: fx.color || '#ffe6a8',
                count: isHeavy ? 9 : isCrit ? 7 : 5, seed: seed * 71 }, pos);
            if (isCrit || isHeavy) microHitStop(visual, 175, 36, isHeavy ? 28 : 18);
        }
        function registerDeath(fx, visual, pos, seed, reduced) {
            const direction = knockDirection(visual?.playerPos, pos);
            const isBoss = !!(fx.boss || pos?.enemy?.isBoss), isElite = !!(fx.elite || pos?.enemy?.isElite);
            const color = fx.color || (isBoss ? '#e8b468' : isElite ? '#ffd97a' : '#d8cab4');
            deathStates.set(fx.enemyId, { ...direction, start: fx.start, duration: Math.max(400, Number(fx.duration) || 520),
                isBoss, isElite, color, seed: seed * 53, x: pos?.x, y: pos?.y, tile: lastProjection?.tileW });
            if (reduced) return;
            if (pointOK(pos)) addBurst(deathBursts, 22, { ...direction, start: fx.start, duration: isBoss ? 680 : isElite ? 520 : 440,
                x: pos.x, y: pos.y, isBoss, isElite, color, count: isBoss ? 22 : isElite ? 15 : 10, seed: seed * 97 }, pos);
            if (!isBoss) microHitStop(visual, 140, 34, isElite ? 28 : 18);
        }
        function pruneStates(states, now, tail) {
            for (const [id, st] of states) {
                if (now > st.start + st.duration + tail || now < st.start - 500) states.delete(id);
            }
        }
        function pruneBursts(bursts, now) {
            for (let i = bursts.length - 1; i >= 0; i--) {
                const age = now - bursts[i].start;
                if (age >= bursts[i].duration || age < -500) bursts.splice(i, 1);
            }
        }
        function syncMonsterImpacts() {
            const visual = w.battleVisualState, visualNow = Number(visual?.visualNow) || smoothCombatNow();
            const owner = liveOwner();
            if (owner !== impactOwner) {
                impactOwner = owner;
                hitStates.clear();
                deathStates.clear();
                hitSparks.length = deathBursts.length = 0;
                lastProjection = lastAppliedHitTransform = lastAppliedDeathTransform = null;
            }
            const reduced = impactReduced();
            const smooth = visual?.enemySmoothPos || {}, ghost = visual?.enemyGhostPos || {};
            if (Array.isArray(w.battleFx)) for (const fx of w.battleFx) {
                // A swing may queue the next impact up to 340 ms ahead of contact.
                if (!fx || typeof fx !== 'object' || seenImpactFx.has(fx) || fx.start > visualNow) continue;
                seenImpactFx.add(fx);
                if (!Number.isFinite(fx.start) || visualNow - fx.start > 650 || fx.enemyId == null) continue;
                const id = fx.enemyId, seed = Number(fx.id) || Number(id) || 1;
                if (fx.type === 'hit' && !fx.dot && fx.damage > 0) registerHit(fx, visual, smooth[id] || ghost[id], seed, reduced);
                else if (fx.type === 'enemyDeath') registerDeath(fx, visual, ghost[id] || smooth[id], seed, reduced);
            }
            pruneStates(hitStates, visualNow, 120);
            pruneStates(deathStates, visualNow, 300);
            pruneBursts(hitSparks, visualNow);
            pruneBursts(deathBursts, visualNow);
        }

        function computeHitTransform(enemyId, now, tile) {
            const st = hitStates.get(enemyId);
            if (!st || impactReduced()) return null;
            const age = now - st.start;
            if (age < 0 || age >= st.duration) return null;
            const u = age / st.duration, tileScale = clamp((Number(tile) || 52) / 52, 0.75, 1.4);
            const pushEnv = u < 0.14 ? 1 - Math.pow(1 - u / 0.14, 2) : Math.pow(1 - (u - 0.14) / 0.86, 2.2);
            const basePush = st.isHeavy ? 15 : st.isCrit ? 12 : 8.5;
            const pushPx = basePush * tileScale * (st.isBoss ? 0.42 : st.isElite ? 0.72 : 1) * pushEnv;
            const jitter = (st.isCrit || st.isHeavy) && age < 60 ? Math.sin(age * 0.42 + st.seed) * (st.isBoss ? 1 : 1.8) : 0;
            const dx = st.dirX * pushPx + jitter, dy = st.dirY * pushPx * 0.55;
            let scaleX = 1, scaleY = 1;
            if (u < 0.30) {
                const s = Math.sin(u / 0.30 * Math.PI);
                scaleX += 0.24 * st.amp * s;
                scaleY -= 0.23 * st.amp * s;
            } else if (u < 0.72) {
                const r = Math.sin((u - 0.30) / 0.42 * Math.PI);
                scaleX -= 0.08 * st.amp * r;
                scaleY += 0.09 * st.amp * r;
            }
            const skewX = u < 0.36 ? st.dirX * 0.14 * st.amp * Math.sin(u / 0.36 * Math.PI) : 0;
            const flashBoost = (st.isCrit || st.isHeavy) && age < 65 ? (1 - age / 65) * 0.85 : age < 45 ? (1 - age / 45) * 0.35 : 0;
            return { dx, dy, scaleX, scaleY, skewX, flashBoost, u, enemyId };
        }
        function computeDeathAfterimageTransform(enemyId, now, tile) {
            const st = deathStates.get(enemyId);
            if (!st || impactReduced()) return null;
            const age = now - st.start;
            if (age < 0 || age >= st.duration + 80) return null;
            const t = clamp(age / st.duration, 0, 1), tileScale = clamp((Number(tile) || 52) / 52, 0.75, 1.4);
            const shove = 1 - Math.pow(1 - clamp(t / 0.38, 0, 1), 3);
            const dist = (st.isBoss ? 10 : st.isElite ? 19 : 24) * tileScale * shove;
            const hop = t < 0.26 ? -Math.sin(t / 0.26 * Math.PI) * (st.isBoss ? 4 : st.isElite ? 7 : 10) * tileScale : 0;
            const dx = st.dirX * dist, dy = st.dirY * dist * 0.55 + hop;
            let scaleX = 1, scaleY = 1;
            if (t < 0.22) {
                const p = Math.sin(t / 0.22 * Math.PI) * (st.isBoss ? 0.14 : 0.24);
                scaleX += p;
                scaleY -= p;
            } else {
                const c = clamp((t - 0.22) / 0.78, 0, 1);
                scaleX += (st.isBoss ? 0.18 : 0.32) * c;
                scaleY -= (st.isBoss ? 0.26 : 0.50) * c;
            }
            const rot = st.dirX * (st.isBoss ? 0.08 : 0.20) * Math.pow(t, 0.7);
            return { dx, dy, scaleX, scaleY, rot, t, enemyId };
        }
        function computeAuthoredDeathStagger(enemy, pose) {
            const deathMs = Math.max(0, Number(pose?.deathMs) || 0);
            if (impactReduced() || deathMs >= 200) return null;
            const u = deathMs / 200, env = Math.sin(u * Math.PI), st = deathStates.get(enemy?.id);
            const dirX = st ? st.dirX : (pose?.facing === 'west' ? 1 : -1), dirY = st ? st.dirY : 0;
            const isBoss = !!(enemy?.isBoss || st?.isBoss), pushPx = (isBoss ? 8 : 11) * env;
            const squash = (isBoss ? 0.13 : 0.20) * env;
            return { dx: dirX * pushPx, dy: dirY * pushPx * 0.45, scaleX: 1 + squash, scaleY: 1 - squash,
                skewX: dirX * 0.09 * env, u, enemyId: enemy?.id };
        }

        function drawTransformed(ctx, p, tf, drawFn) {
            ctx.save();
            impactTransformDepth++;
            try {
                ctx.translate(p.x + tf.dx, p.y + tf.dy);
                if (tf.rot) ctx.rotate(tf.rot);
                ctx.transform(tf.scaleX, 0, tf.skewX || 0, tf.scaleY, 0, 0);
                ctx.translate(-p.x, -p.y);
                return drawFn(p);
            } finally {
                ctx.restore();
                impactTransformDepth--;
            }
        }
        function runWithMonsterImpact(ctx, enemy, p, drawFn) {
            if (impactTransformDepth || !enemy || !p || impactReduced()) return drawFn(p);
            const now = Number(p.now) || Number(w.battleVisualState?.visualNow) || smoothCombatNow();
            if (p.afterimage) {
                const tf = computeDeathAfterimageTransform(enemy.id, now, p.tile);
                if (!tf) return drawFn(p);
                lastAppliedDeathTransform = { ...tf, kind: 'afterimage', at: performance.now() };
                return drawTransformed(ctx, p, tf, drawFn);
            }
            const tf = computeHitTransform(enemy.id, now, p.tile);
            if (!tf) return drawFn(p);
            lastAppliedHitTransform = { ...tf, at: performance.now() };
            const next = tf.flashBoost > 0 ? { ...p, flash: Math.max(Number(p.flash) || 0, tf.flashBoost) } : p;
            return drawTransformed(ctx, next, tf, drawFn);
        }
        function runWithAuthoredStagger(ctx, enemy, p, drawFn) {
            if (impactTransformDepth || !enemy || !p) return drawFn(p);
            const tf = computeAuthoredDeathStagger(enemy, p);
            if (!tf) return drawFn(p);
            lastAppliedDeathTransform = { ...tf, kind: 'authored', at: performance.now() };
            return drawTransformed(ctx, p, tf, drawFn);
        }
        for (const name of ['wispActors', 'monsterActors', 'stageRoster']) {
            const orig = w[name];
            if (typeof orig?.draw !== 'function') continue;
            const api = { ...orig }, renderer = orig.renderer && { ...orig.renderer };
            for (const method of name === 'stageRoster' ? ['draw', 'drawDeath'] : ['draw']) {
                const run = method === 'drawDeath' ? runWithAuthoredStagger : runWithMonsterImpact;
                if (typeof orig[method] === 'function') api[method] = (ctx, enemy, p, ...rest) =>
                    run(ctx, enemy, p, next => orig[method](ctx, enemy, next, ...rest));
                if (typeof renderer?.[method] === 'function') renderer[method] = (owner, ctx, enemy, p, ...rest) =>
                    run(ctx, enemy, p, next => orig.renderer[method](owner, ctx, enemy, next, ...rest));
            }
            if (renderer) api.renderer = Object.freeze(renderer);
            replaceBinding(w, name, name === 'stageRoster' ? Object.freeze(api) : api);
        }
        wrap('drawEnemySprite', original => function (ctx, enemy, x, y, scale, flash, now, ...rest) {
            // The legacy afterimage caller ends at "now"; living poses also supply movement and facing.
            const afterimage = !rest.length && deathStates.has(enemy?.id);
            const p = { x, y, flash, now, afterimage, tile: lastProjection?.tileW };
            return runWithMonsterImpact(ctx, enemy, p, next => original.call(this, ctx, enemy, x, y, scale, next.flash, now, ...rest));
        });

        // Quantize both edges of each FX pixel in the backing store, including during camera zoom.
        function pixelBrush(ctx) {
            const tr = ctx.getTransform();
            const aligned = Math.abs(tr.b) < 0.001 && Math.abs(tr.c) < 0.001 && tr.a > 0 && tr.d > 0;
            if (!aligned) return (x, y, w, h) => ctx.fillRect(Math.round(x), Math.round(y), w, h);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            return (x, y, w, h) => {
                const left = Math.round(x * tr.a + tr.e), top = Math.round(y * tr.d + tr.f);
                ctx.fillRect(left, top, Math.max(1, Math.round((x + w) * tr.a + tr.e) - left),
                    Math.max(1, Math.round((y + h) * tr.d + tr.f) - top));
            };
        }
        function drawBursts(ctx, now, gridProj, hits, deaths) {
            if (!hitSparks.length && !deathBursts.length) return;
            ctx.save();
            try {
                const pixel = pixelBrush(ctx), alpha = ctx.globalAlpha;
                function paint(list, draw) {
                    for (const b of list) {
                        const t = (now - b.start) / b.duration;
                        if (t < 0 || t >= 1) continue;
                        const at = cellOK(b) && gridProj?.cellToScreen ? gridProj.cellToScreen(b.gx, b.gy) : b;
                        draw(ctx, pixel, b, t, at.x, at.y, alpha);
                    }
                }
                paint(hitSparks, hits);
                paint(deathBursts, deaths);
            } finally { ctx.restore(); }
        }
        function noise(seed, index) {
            const n = Math.sin(seed + index * 127.1) * 43758.5453;
            return n - Math.floor(n);
        }
        function skidDust(ctx, pixel, b, t, x, y, alpha) {
            ctx.globalAlpha = alpha * 0.65 * (1 - t);
            ctx.fillStyle = 'rgb(218, 200, 172)';
            for (let i = 0; i < (b.isCrit || b.isHeavy ? 4 : 3); i++) {
                const spread = (noise(b.seed, i) - 0.5) * 14;
                const drift = (6 + i * 3) * t, size = i % 2 ? 2 : 3;
                pixel(x + b.dirX * drift - b.dirY * spread, y + b.dirY * drift * 0.4 + b.dirX * spread * 0.4 -
                    Math.sin(Math.PI * t) * (2 + i), size, size);
            }
        }
        // Horizontal two-pixel steps connect adjacent samples of each side of the ellipse.
        function floorRing(pixel, x, y, rx) {
            const ry = rx * 0.34, bands = Math.max(2, Math.round(ry / 2));
            let previous = 0;
            for (let i = 0; i <= bands; i++) {
                const h = i / bands, half = Math.round(rx * Math.sqrt(h * (2 - h)));
                const span = half - previous + 2, top = y - (bands - i) * 2, bottom = y + (bands - i) * 2;
                pixel(x - half, top, span, 2);
                pixel(x + previous, top, span, 2);
                if (i < bands) {
                    pixel(x - half, bottom, span, 2);
                    pixel(x + previous, bottom, span, 2);
                }
                previous = half;
            }
        }
        function deathGround(ctx, pixel, b, t, x, y, alpha) {
            ctx.globalAlpha = alpha * 0.22 * (1 - t);
            ctx.fillStyle = '#21181c';
            const scorch = b.isBoss ? 18 : b.isElite ? 13 : 9;
            pixel(x - scorch, y - 2, scorch * 2, 4);
            pixel(x - scorch * 0.7, y - 4, scorch * 1.4, 8);
            if (t >= 0.65) return;
            const phase = t / 0.65, ease = 1 - (1 - phase) ** 2;
            const rx = 10 + ease * (b.isBoss ? 54 : b.isElite ? 38 : 26);
            ctx.globalAlpha = alpha * 0.86 * (1 - phase);
            ctx.fillStyle = b.color;
            floorRing(pixel, x, y, rx);
            ctx.globalAlpha *= 0.68;
            ctx.fillStyle = '#fff1ce';
            floorRing(pixel, x, y, rx - 4);
        }
        function strikeStar(ctx, pixel, x, y, side, radius, color) {
            const r = Math.max(2, Math.round(radius));
            ctx.fillStyle = color;
            pixel(x - r, y - 1, 2 * r + 1, 3);
            pixel(x - 1, y - r, 3, 2 * r + 1);
            for (let d = -r; d <= r; d += 2) pixel(x + side * d, y - d, 3, 2);
            ctx.fillStyle = '#fff9e6';
            pixel(x - Math.ceil(r / 2), y, r + 1, 1);
            pixel(x, y - Math.ceil(r / 2), 1, r + 1);
            pixel(x - 1, y - 1, 3, 3);
        }
        function hitForeground(ctx, pixel, b, t, x, y, alpha) {
            y -= 18;
            ctx.globalAlpha = alpha * (1 - t);
            if (t < 0.35) {
                const radius = (b.isHeavy ? 13 : b.isCrit ? 10 : 7) * (1 - t / 0.35);
                strikeStar(ctx, pixel, x, y, b.dirX < 0 ? -1 : 1, radius, b.color);
            }
            const heading = Math.atan2(b.dirY, b.dirX);
            for (let i = 0; i < b.count; i++) {
                const n = noise(b.seed, i), angle = heading + (i + n - b.count / 2) * 2.3 / b.count;
                const dist = (12 + n * 16 + (b.isHeavy ? 10 : 0)) * t;
                ctx.fillStyle = i % 3 ? b.color : '#fff9e6';
                const size = i % 3 ? 2 : 3;
                pixel(x + Math.cos(angle) * dist, y + Math.sin(angle) * dist - 9 * t + 13 * t * t, size, size);
            }
        }
        function deathForeground(ctx, pixel, b, t, x, y, alpha) {
            ctx.globalAlpha = alpha * Math.min(1, (1 - t) * 2);
            if (t < 0.24) strikeStar(ctx, pixel, x, y - 16, b.dirX < 0 ? -1 : 1,
                (b.isBoss ? 20 : b.isElite ? 16 : 13) * (1 - t / 0.24), b.color);
            const travel = b.isBoss ? 46 : b.isElite ? 36 : 28;
            for (let i = 0; i < b.count; i++) {
                const n = noise(b.seed, i), angle = (i + n) * Math.PI * 2 / b.count;
                const drift = travel * (0.5 + 0.5 * n) * (1 - (1 - t) ** 2);
                const dx = (Math.cos(angle) + b.dirX * 0.65) * drift;
                const floorY = y + (Math.sin(angle) + b.dirY * 0.65) * drift * 0.38;
                const flight = Math.min(1, t / 0.62), bounce = clamp((t - 0.62) / 0.30, 0, 1);
                const lift = 16 * (1 - flight) + 4 * flight * (1 - flight) * (12 + 22 * n) +
                    4 * bounce * (1 - bounce) * (3 + 5 * n);
                ctx.fillStyle = i % 3 === 0 ? '#fff5dc' : i % 3 === 1 ? b.color : '#2b2124';
                pixel(x + dx, floorY - lift, 2 + i % 3, i % 3 === 1 ? 3 : 2);
            }
        }
        function drawImpactGroundLayer(ctx, now, gridProj) {
            drawBursts(ctx, now, gridProj, skidDust, deathGround);
        }
        function drawImpactForegroundLayer(ctx, now, gridProj) {
            drawBursts(ctx, now, gridProj, hitForeground, deathForeground);
        }
        wrap('drawBattleGroundLayer', original => function (ctx, effects, view, ...rest) {
            const result = original.apply(this, arguments);
            lastProjection = view?.gridProj;
            if (ctx && !impactReduced()) drawImpactGroundLayer(ctx, Number(view?.now) || Number(w.battleVisualState?.visualNow) || smoothCombatNow(), lastProjection);
            return result;
        });
        wrap('drawSkillGemVfxLayer', original => function (ctx, now, gridProj, ...rest) {
            const result = original.apply(this, arguments);
            if (ctx && !impactReduced()) drawImpactForegroundLayer(ctx, Number(now) || Number(w.battleVisualState?.visualNow) || smoothCombatNow(), gridProj);
            return result;
        });
        w.__rigninImpactFeel = Object.freeze({
            getDialogueDebug: () => ({ lastBubble: lastDialogueBubble ? { ...lastDialogueBubble } : null,
                storySpeaking: byId('battlefield-wrap')?.dataset.storySpeaking || '0' }),
            getState: () => ({ activeHits: hitStates.size, activeDeaths: deathStates.size, hitSparkCount: hitSparks.length,
                deathBurstCount: deathBursts.length, lastHitTransform: lastAppliedHitTransform ? { ...lastAppliedHitTransform } : null,
                lastDeathTransform: lastAppliedDeathTransform ? { ...lastAppliedDeathTransform } : null }),
            inspectHitTransform: computeHitTransform,
            inspectDeathTransform: computeDeathAfterimageTransform,
            syncNow: syncMonsterImpacts
        });
        return syncMonsterImpacts;
    }

    function installHakenHiddenEasterEgg() {
        const db = w.UNIQUE_DB;
        if (Array.isArray(db) && !Object.isFrozen(db) && Object.isExtensible(db) &&
            Object.getOwnPropertyDescriptor(db, 'length').writable && !db.some(item => item?.name === HAKEN_BELT_NAME)) {
            db.push({ name: HAKEN_BELT_NAME, slots: ['허리띠'], reqTier: 1, stats: [], uniqueEffect: hakenEffect,
                uniqueEffectKey: 'flatDmgPerLevel', uniqueEffectParams: { perLevel: 5, hakenNoRecovery: true },
                dropOnly: { type: 'hiddenHaken' }, realmCodexOnly: true, syncEffectOnLoad: false });
        }
        wrap('strikeRescueTarget', original => function (enemy) {
            const owner = liveOwner();
            if (owner?.hakenHiddenDead) {
                if (enemy?.rescue) delete enemy.rescue;
                return false;
            }
            if (firstActLoop(owner) && !owner.loopStarterWeaponGranted && enemy?.rescue && enemy.hp >= enemy.maxHp && rescueContext(owner).pack) {
                enemy.rescue.patient = true;
            }
            return original.apply(this, arguments);
        });
        document.addEventListener('visibilitychange', () => { watchClock = null; });
        installHakenScenery();
        installHakenRecoveryRules();

    }

    installProjectiles();
    installLoot();
    installMap();
    installBattleCamera();
    installSeamlessRoomBounds();
    installHakenHiddenEasterEgg();
    const syncMonsterImpacts = installMonsterImpactFeel();
    wrap('renderBattlefield', original => function (...args) {
        smoothCombatNow();
        checkFloor();
        syncMonsterImpacts();
        return original.apply(this, args);
    });
    document.addEventListener('visibilitychange', smoothCombatNow);
})();
