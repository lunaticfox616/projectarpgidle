import { woodsmanArena } from '../common/atlas-hunt.mjs';
import { woodEffectLayout, woodGroundRegions, woodTravels } from '../common/woodsman-effect-layout.mjs';

const CASKET_IMAGE = 'stump-hypercube-loop-v10.png?v=07f8ce21';
const CELL_SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Only a prop drawn in front of the hero can hide them. Use the projected
// torso, so walking behind cover and the box lifting off both fade smoothly.
function coverOpacity(pose, hero, height) {
    const dx = Math.abs(hero.x - pose.x) / pose.size;
    const dy = Math.abs(hero.y - height * .45 - (pose.y - pose.size * .43)) / pose.size;
    const edge = Math.max(dx, dy);
    return .34 + .66 * Math.min(1, Math.max(0, (edge - .33) / .22));
}

/** Read-only giant boss drawing. Fixed-canvas sheets work without video codecs/autoplay and follow combat time.
 * Three 7.9 MiB motion sheets plus only the current six 1.5 MiB FX sheets; released on leaving the encounter. */
class WoodsmanView {
    constructor(deps) {
        this.deps = deps;
        this.images = new Map();
        this.lastEnemy = null;
        this.farewell = null;
        this.openings = new WeakMap();
        this.frameArt = null;
        this.bodyRect = null;
        this.warmElement = null;
        this.floor = null;
        this.marks = null;
        this.active = enemy => this.deps.woodsmanBattle.owns(enemy)
            && this.bodyRect?.enemy === enemy && this.deps.performance.now() - this.bodyRect.at < 500;
        this.easeCube = value => { const t = Math.max(0, Math.min(1, value)); return t * t * (3 - 2 * t); };
        this.speechAnchor = enemy => this.active(enemy) ? { x: this.bodyRect.x + this.bodyRect.w / 2, y: this.bodyRect.y - this.bodyRect.h * .18 } : null;
    }

    viewTime(owner) { return owner.combatHalted || this.deps.isForegroundGameplayPausedForBackground() ? this.deps.getCombatTime() : this.deps.bossAttackView.now(); }

    image(file) {
        if (!this.images.has(file)) {
            this.images.set(file, this.deps.stageAssetRetry.image(this.deps.WOODSMAN_BATTLE.path + file));
        }
        const pic = this.images.get(file);
        return pic.complete && pic.naturalWidth ? pic : null;
    }

    /** Reserve the giant's head above the ledge while retaining the complete walkable floor below it. */
    fitTile(owner, map, width, height, normal) {
        if (!woodsmanArena(owner) || !map.rooms) return normal;
        const room = this.deps.actExplorationRooms.roomAt(map, owner.gridPlayer), region = this.deps.stageRegionFit.of(map.region);
        if (room?.role !== 'boss' || !region) return normal;
        const scale = this.deps.stageRegionFit.scale(region, map.frame.columns, map.frame.rows);
        const rise = 372 * scale / 64, rows = room.y1 - room.y0 + 1;
        const top = Math.min(80, height * .18);
        const available = height * this.deps.stageView.roomFloorShare(width, height) - top;
        return Math.max(1, Math.min(normal, Math.floor(available / (rows * this.deps.STAGE_VIEW.depth + rise))));
    }

    currentEnemy(owner) {
        const enemy = woodsmanArena(owner)
            ? owner.enemies.find(row => row.hp > 0 && this.deps.woodsmanBattle.owns(row)) || this.deps.woodsmanBattle.introduction()?.enemy : null;
        if (!enemy && this.lastEnemy) { this.images.clear(); this.bodyRect = null; this.warmElement = null; this.floor = null; this.marks = null; }
        this.lastEnemy = enemy || null;
        return enemy;
    }

    warm(enemy, cast) {
        const element = cast?.element || enemy.ele;
        if (this.warmElement === element) return;
        this.warmElement = element;
        this.farewell ??= this.deps.stageAssetRetry.image(this.deps.WOODSMAN_BATTLE.path + 'parting.png');
        this.boardFrame();
        // All three recur within one rotation. Evicting between warning/recovery repeatedly decoded the same large PNG.
        const keep = new Set(['idle.png', 'cast.png', 'command.png', 'weapon.png',
            CASKET_IMAGE, 'stump-cosmic-flow-v10.png']);
        for (const row of this.deps.WOODSMAN_BATTLE.patterns) keep.add('fx/' + row.id + '-' + element + '.png');
        for (const key of this.images.keys()) if (!keep.has(key)) this.images.delete(key);
        for (const key of keep) this.image(key);
    }

    motionFrame(owner, enemy, cast) {
        this.warm(enemy, cast);
        const sheet = cast && this.image(cast.motion + '.png');
        return { source: sheet || this.image('idle.png'), frame: sheet
            ? this.poseAt(cast, this.viewTime(owner)) : 0 };
    }

    poseAt(cast, now) {
        const motion = this.deps.WOODSMAN_BATTLE.motions[cast.motion];
        let elapsed = cast.releasedAt == null ? Math.min(motion.release - 1, now - cast.startedAt)
            : motion.release + now - cast.releasedAt;
        for (let i = 0; i < motion.durations.length; i++) {
            if (elapsed < motion.durations[i]) return i;
            elapsed -= motion.durations[i];
        }
        return motion.durations.length - 1;
    }

    drawWoodsmanBody(owner, ctx, view, p, picture) {
        const enemy = this.currentEnemy(owner);
        if (!enemy) return this.layDownAxe(ctx, view, p, picture);
        if (this.deps.actExplorationRooms.roomAt(view.map, enemy) !== view.room && view.map.rooms.length > 1) return;
        const cast = this.deps.woodsmanBattle.current(enemy);
        const { source, frame } = this.motionFrame(owner, enemy, cast);
        if (!source) return;
        const ground = p.mapY + view.room.y0 * p.tileH, scale = picture.w / 1672;
        const veil = this.deps.bossEntranceView.stageLook(enemy, this.deps.performance.now());
        this.paintGiant(ctx, picture, ground, { source, frame, alpha: veil ? veil.alpha : 1 });
        this.bodyRect = { enemy, at: this.deps.performance.now(), x: picture.x + 588 * scale, y: ground - 260 * scale,
            w: 496 * scale, h: 260 * scale };
    }

    // The farewell is scenery only. Clear the hit box and attack sheets on death as usual.
    layDownAxe(ctx, view, p, picture) {
        if (!this.farewell) return;
        const moment = picture.moment;
        if (moment?.ancient !== 'woodsman' || !Number.isFinite(moment.end)) {
            this.farewell = null;
            return;
        }
        if (moment.end < 0 || !this.farewell.naturalWidth || view.room.role !== 'boss') return;
        const { end, duration, still } = moment;
        const frame = still ? 3 : Number(end >= 280) + Number(end >= 490) + Number(end >= 1170);
        const alpha = duration ? this.easeCube((duration - end) / 570) : 1;
        this.paintGiant(ctx, picture, p.mapY + view.room.y0 * p.tileH, { source: this.farewell, frame, alpha });
    }

    paintGiant(ctx, picture, ground, { source, frame, alpha }) {
        const scale = picture.w / 1672;
        ctx.save();
        ctx.beginPath(); ctx.rect(picture.x, picture.y, picture.w, ground - picture.y + 2); ctx.clip();
        ctx.globalAlpha *= alpha;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(source, frame % 8 * 480, Math.floor(frame / 8) * 270, 480, 270,
            Math.round(picture.x + 452 * scale), Math.round(ground - 372 * scale), Math.round(768 * scale), Math.round(432 * scale));
        ctx.restore();
    }

    hitAt(owner, point) {
        const rect = this.bodyRect;
        if (!rect || !point || !this.active(rect.enemy) || !owner.enemies.includes(rect.enemy) || rect.enemy.hp <= 0) return null;
        return point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h ? rect.enemy : null;
    }

    fieldSpace(p, box) {
        const a = p.cellToScreen(box.x0, box.y0), b = p.cellToScreen(box.x1, box.y1);
        const sx = (b.x - a.x) / 1232, sy = (b.y - a.y) / 360;
        return { sx, sy, x: a.x - 220 * sx, y: a.y - 500 * sy + (p.actorGroundOffsetY || 0) };
    }

    floorCells(enemy) {
        const map = this.deps.getCombatGridSize(), box = this.deps.woodsmanBattle.bounds(enemy);
        if (this.floor?.map !== map) this.floor = { map, box, cells: this.deps.woodsmanBattle.cellsIn(box) };
        return this.floor;
    }

    cellPath(p, cells, inset = 1) {
        const path = new this.deps.Path2D(), scale = this.deps.uiDisplay.battleRenderScale;
        const snap = v => Math.round(v * scale) / scale;
        for (const cell of cells) {
            const c = p.cellToScreen(cell.gx, cell.gy);
            const x = snap(c.x - p.tileW / 2 + inset), y = snap(c.y - p.tileH / 2 + (p.actorGroundOffsetY || 0) + inset);
            const right = snap(c.x + p.tileW / 2 - inset), bottom = snap(c.y + p.tileH / 2 + (p.actorGroundOffsetY || 0) - inset);
            path.rect(x, y, right - x, bottom - y);
        }
        return path;
    }

    markedCells(cast) {
        const tick = this.deps.getCombatTime(), release = cast.releasedAt ?? cast.startedAt + cast.warningMs;
        if (this.marks?.stages === cast.stages && this.marks.tick === tick && this.marks.release === release && this.marks.next === cast.nextStage) return this.marks;
        this.marks = { stages: cast.stages, tick, release, next:cast.nextStage, ...this.gatherMarks(cast, tick) };
        return this.marks;
    }

    protectedCells(cast, key) {
        const cells = [...this.deps.woodsmanStumps.patternCells(), ...(cast.excluded || []), ...(cast.cover?.cells || [])];
        return new Map(cells.map(cell => [key(cell), cell]));
    }

    gatherMarks(cast, tick) {
        const key = c => this.deps.gridCellKey(c.gx, c.gy);
        const protectedCells = this.protectedCells(cast, key);
        const landing = cast.type === 'stump' ? this.deps.woodsmanBattle.warningCells(cast, tick, cast.releasedAt) : [];
        const soon = new Map(landing.filter(cell => !protectedCells.has(key(cell))).map(cell => [key(cell), cell]));
        return { soon: this.markedRegion(soon), protectedCells: [...protectedCells.values()] };
    }

    markedRegion(marked) {
        const cells = [...marked.values()], edges = [];
        for (const { gx, gy } of cells) {
            for (const [dx, dy] of CELL_SIDES) {
                if (!marked.has(this.deps.gridCellKey(gx + dx, gy + dy))) edges.push({ gx, gy, dx, dy });
            }
        }
        return { cells, edges };
    }

    drawCells(ctx, p, { cells, edges }) {
        if (!cells.length) return;
        ctx.fillStyle = 'rgba(210,109,38,.22)';
        ctx.fill(this.cellPath(p, cells, 0));
        // Adjoining danger cells share a contour. The ordinary floor grid still shows individual steps.
        const w = p.tileW / 2, h = p.tileH / 2, ground = p.actorGroundOffsetY || 0;
        ctx.beginPath();
        for (const { gx, gy, dx, dy } of edges) {
            const c = p.cellToScreen(gx, gy), x = c.x + dx * (w - .5), y = c.y + ground + dy * (h - .5);
            ctx.moveTo(x - dy * w, y - dx * h);
            ctx.lineTo(x + dy * w, y + dx * h);
        }
        ctx.strokeStyle = 'rgba(243,204,141,.8)';
        ctx.lineWidth = 1;
        ctx.stroke();
    }

    drawFloor(ctx, p, enemy) {
        const cells = this.floorCells(enemy).cells, path = this.cellPath(p, cells, 0);
        ctx.strokeStyle = 'rgba(207,211,210,.25)'; ctx.lineWidth = 1; ctx.stroke(path);
    }

    drawWoodsmanEffect(ctx, event, age, element, space) {
        const art = this.image('fx/' + event.fx + '-' + element + '.png');
        if (!art) return;
        const { frame, anchor, mirrored, stamps } = woodEffectLayout(event, age, space.sy / space.sx);
        const scale = this.deps.uiDisplay.battleRenderScale, snap = v => Math.round(v * scale) / scale;
        for (const box of stamps) {
            ctx.save();
            if (box.left !== undefined) {
                ctx.beginPath();
                ctx.rect(space.x + box.left * space.sx, 0, (box.right - box.left) * space.sx, ctx.canvas.height);
                ctx.clip();
            }
            const x = space.x + box.x * space.sx, y = space.y + box.y * space.sy;
            const w = box.w * space.sx, h = box.h * space.sy;
            if (mirrored) { ctx.translate(x * 2, 0); ctx.scale(-1, 1); }
            ctx.drawImage(art, frame % 3 * 256, Math.floor(frame / 3) * 256, 256, 256,
                snap(x - w * anchor[0]), snap(y - h * anchor[1]), snap(w), snap(h));
            ctx.restore();
        }
    }

    // Interpolate between combat steps. On the impact tick use the same pose and position as the hit test.
    castElapsed(cast, now) {
        const next = cast.nextStage || 0, previous = cast.stages[next - 1];
        const elapsed = previous ? previous.ms + Math.max(0, now - previous.resolvedAt) : now - cast.releasedAt;
        return next < cast.stages.length ? Math.min(elapsed, cast.stages[next].ms - .01) : elapsed;
    }

    drawWoodsmanField(owner, ctx, projection) {
        const enemy = this.currentEnemy(owner), cast = enemy && this.deps.woodsmanBattle.current(enemy);
        if (!enemy || !projection) return;
        ctx.save();
        this.drawFloor(ctx, projection, enemy);
        if (cast) {
            if (cast.cover) {
                const path = this.cellPath(projection, cast.cover.cells, 1);
                ctx.fillStyle = 'rgba(103,211,170,.18)'; ctx.fill(path);
                ctx.strokeStyle = '#a2e6c3'; ctx.lineWidth = 1.5; ctx.stroke(path);
            }
            this.paintField(ctx, projection, cast, this.viewTime(owner));
        }
        for (const row of this.deps.woodsmanStumps.rows()) if (row.target) {
            const cells = this.deps.getGridFootprintCells(row.target.gx, row.target.gy, row.footprint);
            const path = this.cellPath(projection, cells, 3);
            ctx.fillStyle = 'rgba(229,114,57,.22)'; ctx.fill(path);
            ctx.strokeStyle = '#ffbd75'; ctx.lineWidth = 2; ctx.stroke(path);
        }
        ctx.restore();
    }

    foreground(owner, ctx, projection) {
        if (!projection) return;
        const enemy = this.currentEnemy(owner);
        if (!enemy) return;
        ctx.save();
        for (const row of this.deps.woodsmanStumps.rows()) this.drawCubeFlow(owner, ctx, projection, row);
        ctx.restore();
    }

    boardFrame() {
        this.frameArt ??= this.deps.stageAssetRetry.image('assets/ui/grove/stump-gems/dark/normal.png');
        return this.frameArt.complete && this.frameArt.naturalWidth ? this.frameArt : null;
    }

    // This seal belongs to the first opening, not to each landing after a harvest.
    openingAge(row, now, start) {
        if (!this.openings.has(row)) {
            this.openings.set(row, start);
            if (!row.lastSpawnAt && now - start < 600 && !this.deps.isForegroundGameplayPausedForBackground()) {
                this.deps.playUiFeedbackSound('stumpFrameSwitch');
            }
        }
        return now - this.openings.get(row);
    }

    // Match the front aperture in the authored 256px sheet. Both shutters use
    // its own wood grain. The hinge medallion is the player's actual tree crest.
    boxSeal(ctx, art, pose, age) {
        if (age < 0 || age >= 1640) return;
        const board = this.boardFrame();
        if (!board) return;
        const reduced = this.deps.uiDisplay.reducedEffects();
        const open = this.easeCube((age - 850) / 790);
        const span = reduced ? 48 : 48 * (1 - open);
        ctx.save();
        ctx.translate(Math.round(pose.x - pose.size / 2), Math.round(pose.y - pose.size * .93));
        ctx.scale(pose.size / 256, pose.size / 256);
        ctx.globalAlpha *= 1 - open;
        ctx.drawImage(art, 210, 135, 27, 66, 62, 130, span, 80);
        ctx.drawImage(art, 210, 135, 27, 66, 158 - span, 130, span, 80);
        ctx.translate(110, 170);
        if (!reduced) ctx.rotate(open * Math.PI / 2);
        const r = reduced ? 48 : 48 * (1 - open * .8);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, 2 * Math.PI);
        ctx.clip();
        ctx.drawImage(board, 212, 8, 88, 88, -r, -r, 2*r, 2*r);
        if (!reduced) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha *= .53 * Math.sin(Math.PI * age / 1640);
            ctx.drawImage(board, 212, 8, 88, 88, -r, -r, 2*r, 2*r);
        }
        ctx.restore();
    }

    paintField(ctx, projection, cast, now) {
        const cells = this.markedCells(cast);
        if (cast.type === 'stump') {
            this.drawCells(ctx, projection, cells.soon);
            return;
        }
        const released = cast.releasedAt != null, elapsed = released ? this.castElapsed(cast, now) : 0;
        const space = this.fieldSpace(projection, cast.box);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        this.clipProtected(ctx, projection, cells.protectedCells);
        ctx.save();
        this.clipFloor(ctx, projection, cast.box);
        this.drawPatternGround(ctx, cast, space, elapsed, released);
        ctx.restore();
        if (released) for (const event of cast.events) {
            const age = elapsed - event.at;
            if (age >= 0 && age < event.duration) this.drawWoodsmanEffect(ctx, event, age, cast.element, space);
        }
        ctx.restore();
    }

    clipProtected(ctx, projection, protectedCells) {
        if (protectedCells.length) {
            const mask = this.cellPath(projection, protectedCells, 0);
            mask.rect(-10000, -10000, 20000, 20000);
            ctx.clip(mask, 'evenodd');
        }
    }

    clipFloor(ctx, p, box) {
        const a = p.cellToScreen(box.x0, box.y0), b = p.cellToScreen(box.x1, box.y1);
        ctx.beginPath();
        ctx.rect(a.x - p.tileW / 2, a.y - p.tileH / 2 + (p.actorGroundOffsetY || 0),
            b.x - a.x + p.tileW, b.y - a.y + p.tileH);
        ctx.clip();
    }

    drawPatternGround(ctx, cast, space, elapsed, released) {
        for (const event of cast.events) {
            const age = elapsed - event.at;
            const moving = woodTravels(event), strikeAt = moving ? 120 : 160;
            const end = moving ? event.duration : 370;
            if (age < -440 || age >= end) continue;
            const regions = woodGroundRegions(event, moving ? Math.max(strikeAt, age) : strikeAt, space.sy / space.sx);
            const hot = released && age >= strikeAt;
            ctx.globalAlpha = hot && !moving ? 1 - (age - strikeAt) / (end - strikeAt) : 1;
            this.drawGroundRegions(ctx, space, regions, hot);
        }
    }

    drawGroundRegions(ctx, space, regions, hot) {
        ctx.save();
        ctx.translate(space.x, space.y);
        ctx.scale(space.sx, space.sy);
        ctx.beginPath();
        for (const r of regions) this.traceGround(ctx, r);
        ctx.restore();
        ctx.fillStyle = hot ? 'rgba(230,91,56,.37)' : 'rgba(117,61,24,.34)';
        ctx.fill('evenodd');
        ctx.strokeStyle = 'rgba(76,35,25,.55)'; ctx.lineWidth = 3;
        ctx.stroke();
        ctx.strokeStyle = hot ? '#ffd29c' : 'rgba(239,184,115,.86)'; ctx.lineWidth = hot ? 1.65 : 1.2;
        ctx.stroke();
    }

    traceGround(ctx, r) {
        if (r.kind === 'band') {
            ctx.rect(r.left, r.y - r.halfDepth, r.right - r.left, r.halfDepth * 2);
            return;
        }
        if (r.kind === 'ring') {
            for (const radius of [r.radius + r.width, r.radius - r.width]) {
                ctx.moveTo(r.x + radius, r.y);
                ctx.ellipse(r.x, r.y, radius, radius * r.depth, 0, 0, 2 * Math.PI);
            }
            return;
        }
        ctx.moveTo(r.x + Math.cos(r.angle) * r.rx, r.y + Math.sin(r.angle) * r.rx);
        ctx.ellipse(r.x, r.y, r.rx, r.ry, r.angle, 0, 2 * Math.PI);
    }

    cubePose(row, p, now) {
        const center = cell => p.cellToScreen(cell.gx + (row.footprint.columns - 1) / 2, cell.gy + row.footprint.rows - 1);
        const start = center(row), end = row.target ? center(row.target) : start;
        const elapsed = Math.max(0, now - row.phaseAt), rule = this.deps.WOODSMAN_BATTLE.stumps;
        const progress = Math.min(1, elapsed / rule.moveMs);
        const travel = row.phase === 'moving' ? this.easeCube(progress / rule.travelShare) : 0;
        let lift = row.phase === 'idle' ? Math.max(0, 1 - (now - row.plantedAt) / 240) : 1.4;
        if (row.phase === 'rising') lift *= this.easeCube(elapsed / rule.riseMs);
        // Finish horizontal travel first, then accelerate straight down at the final x/y ground anchor.
        if (row.phase === 'moving') lift *= 1 - Math.max(0, (progress - rule.travelShare) / (1 - rule.travelShare)) ** 2;
        const ground = start.y + (end.y - start.y) * travel + (p.actorGroundOffsetY || 0);
        return { x: start.x + (end.x - start.x) * travel, y: ground - lift * p.tileW, ground,
            size: p.tileW * (row.footprint.columns + .5) };
    }

    cubeStamp(ctx, art, frame, pose, scale = 1) {
        const size = pose.size * scale;
        ctx.drawImage(art, frame % 3 * 256, Math.floor(frame / 3) * 256, 256, 256,
            Math.round(pose.x - size / 2), Math.round(pose.y - pose.size * .93 - (size - pose.size) / 2),
            Math.round(size), Math.round(size));
    }

    drawCubeFlow(owner, ctx, p, row) {
        const now = this.viewTime(owner), pose = this.cubePose(row, p, now), art = this.image('stump-cosmic-flow-v10.png');
        const spawnAge = now - row.lastSpawnAt, active = row.phase !== 'idle';
        const burst = row.lastSpawnAt > 0 && spawnAge < 900;
        const frame = Math.floor(Math.max(0, now - row.plantedAt) / 160) % 6;
        ctx.save(); ctx.imageSmoothingEnabled = false;
        if (art && !(row.suppressedUntil > now)) {
            ctx.globalAlpha = active ? .7 : burst ? .7 : .24;
            // Authored plume travels away from each aperture. Origins, scale and phase stay steady (no rocking halo).
            this.drawCubePlume(ctx, art, frame, pose, false);
            this.drawCubePlume(ctx, art, (frame + 2) % 6, pose, true);
        }
        ctx.globalAlpha = 1;
        if (row.phase === 'absorbing') this.drawAbsorbed(ctx, p, row, pose, now);
        ctx.restore();
    }

    drawCubePlume(ctx, art, frame, pose, side) {
        const size = Math.round(pose.size * (side ? .62 : .78));
        ctx.save();
        ctx.translate(Math.round(pose.x + pose.size * (side ? .33 : .1)), Math.round(pose.y - pose.size * (side ? .43 : .79)));
        if (side) ctx.rotate(Math.PI / 3);
        ctx.drawImage(art, frame % 3 * 256, Math.floor(frame / 3) * 256, 256, 256,
            -Math.round(size / 2), -Math.round(size * .88), size, size);
        ctx.restore();
    }

    drawAbsorbed(ctx, p, row, pose, now) {
        const t = Math.min(1, Math.max(0, (now - row.phaseAt) / this.deps.WOODSMAN_BATTLE.stumps.absorbMs));
        const progress = this.easeCube(t), size = 1 - progress * .9;
        for (const [index, echo] of row.echoes.entries()) {
            const from = p.cellToScreen(echo.gx, echo.gy);
            const x = from.x + (pose.x - from.x) * progress + Math.sin(t * Math.PI) * (index % 2 ? 1 : -1) * p.tileW * .5;
            const y = from.y + (p.actorGroundOffsetY || 0) + (pose.y - pose.size * .42 - from.y) * progress;
            ctx.save(); ctx.globalAlpha = 1 - progress * progress;
            ctx.translate(Math.round(x), Math.round(y)); ctx.scale(size, size);
            this.deps.stageRoster.draw(ctx, echo, { x: 0, y: 0, tile: p.tileW, now, facing: 'east', spawnScale: 1, moving: false, flash: 0 });
            ctx.restore();
        }
    }

    stumps(owner, actors, projection) {
        const closureView = this;
        for (const row of this.deps.woodsmanStumps.rows()) {
            const now = this.viewTime(owner), pose = this.cubePose(row, projection, now);
            const age = this.openingAge(row, now, row.plantedAt);
            actors.push({ kind: 'woodsmanStump', id: -2000 - actors.length, y: pose.ground, draw(ctx, hero, height) {
                const art = closureView.image(CASKET_IMAGE); if (!art) return;
                const frame = Math.floor(Math.max(0, now - row.plantedAt) / 180) % 6;
                ctx.save(); ctx.imageSmoothingEnabled = false;
                ctx.globalAlpha = Math.min(1, Math.max(0, now - row.plantedAt) / 90) * coverOpacity(pose, hero, height);
                closureView.cubeStamp(ctx, art, frame, pose);
                closureView.boxSeal(ctx, art, pose, age);
                ctx.restore();
            } });
        }
    }
}

export function createWoodsmanView(deps) {
    const instance = new WoodsmanView(deps);
    return Object.freeze({ active: instance.active, fitTile: instance.fitTile.bind(instance), body: instance.drawWoodsmanBody.bind(instance), field: instance.drawWoodsmanField.bind(instance), foreground: instance.foreground.bind(instance), stumps: instance.stumps.bind(instance), poseAt: instance.poseAt.bind(instance), hitAt: instance.hitAt.bind(instance), speechAnchor: instance.speechAnchor });
}
