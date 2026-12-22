import { stageFloorBounds } from './stage-floor-bounds.mjs';
import { paintGlow } from './fx-particles.mjs';

const PASSAGE_FADE_MS = 400;
// 원화 아래쪽 발의 안쪽 끝 좌표. 두 절단면은 이 사이에 들어간다.
const ARCH_FEET = Object.freeze({
    'act-01': [14, 46],
    'act-02': [14, 50],
    'act-03': [15, 50],
    'act-04': [12, 46],
    'act-05': [17, 47],
    'act-06': [13, 50],
    'act-07': [14, 44],
    'act-08': [18, 46],
    'act-09': [14, 46],
    'act-10': [17, 47],
});
const passageOpenness = (entry, now) => Math.max(0, Math.min(1, entry.from + (now - entry.at) / PASSAGE_FADE_MS * (entry.locked ? -1 : 1)));
/** 방 입구의 봉인과 열린 문의 방향 표시. 모바일 액트는 북쪽 문턱의 두 절단면만 켈트 반원으로 잇는다. 원본 화면은 앞뒤 문에 정면,
 * 좌우 문에 옆에서 본 9프레임 시트(STAGE_ROOMS.rootSeal)를 쓴다. 뒤쪽과 앞쪽 표시는 문 칸의 바닥에 선다. 좌우는 화면
 * 가장자리 조명에 묻히지 않게 조명 뒤에 그린다. 저장·잠금·통행 규칙은 바꾸지 않고 그림과 연출 시각만 관리한다.
 */
class StageDoorMarks {
    constructor(deps) {
        this.deps = deps;
        this.ARROW = { east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] };
        this.INK = { open: '#ffda85', gate: '#ff795e', back: '#dcb987', shade: '#22141b' };
        this.seals = new WeakMap();
        this.opened = new WeakMap();
        this.sheets = new Map();
        this.passageTrees = new Map();
        this.runestones = new Map();
        this.passageGuides = [];
        this.pointers = new Map();
        this.sheetRegion = '';
        this.fades = new WeakMap();
        this.FADE = { alpha: .3, ms: 120, enter: .2, leave: .12 };
        this.marks = [];
        this.bodies = [];
        this.begin = () => {
            this.marks.length = this.bodies.length = this.passageGuides.length = 0;
        }, this.noteBody = (x) => {
            x.h > 0 && x.halfW > 0 && this.bodies.push(x);
        }, this.sheetOf = (x) => x === "west" || x === "east" ? "side" : "front", this.shadedSeals = /* @__PURE__ */ new Map(), this.LABEL_FONT = `12px ${this.deps.i18n.fontFamily("'Galmuri11'")}`, this.shownUntil = (x, limit) => typeof this.deps.messageFrames == "object" ? this.deps.messageFrames.coveredFrom(x, limit) : limit, this.beyond = (x, limit, p) => x < Math.round(p.tileW * 0.5) || x > limit - Math.round(p.tileW * 0.5);
    }

    markedPassage(owner, point) {
        if (!point) return null;
        const run = this.deps.actExplorationState.current(owner), doors = run ? this.deps.actExplorationDoors.doorsHere(run) : [];
        const hit = this.marks.findLast(({ box }) => point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h);
        return hit ? doors.find(row => row.door === hit.door && (!row.locked || hit.blocksWhenLocked)) : null;
    }

    targetAt(owner, point) {
        const row = this.markedPassage(owner, point);
        return row && !row.locked ? row.door.cell : null;
    }

    blockedPassageAt(owner, point) {
        return this.markedPassage(owner, point)?.locked === true;
    }

    /** Match the actual room backdrop (atlas and content maps also carry region). */
    sealRegion(owner) {
        const run = this.deps.actExplorationState.current(owner), map = run && this.deps.actExplorationMap.forRun(run);
        return map && this.deps.STAGE_REGIONS.regions[map.region] ? map.region : 'root';
    }

    syncSealRegion(owner) {
        const region = this.sealRegion(owner);
        if (region !== this.sheetRegion) {
            this.sheets.clear(); this.shadedSeals.clear(); this.sheetRegion = region;
        }
    }

    /** 원본 봉인 시트의 그림. */
    sheetImage(kind) {
        if (!this.sheets.has(kind)) {
            const { regionPath, version } = this.deps.STAGE_ROOMS.rootSeal;
            this.sheets.set(kind, this.deps.stageAssetRetry.image(`${regionPath}${this.sheetRegion}-${kind}.png?v=${version}`));
        }
        const image = this.sheets.get(kind);
        return this.deps.stageAssetRetry.loaded(image) ? image : null;
    }

    passageImage(state) {
        if (!this.passageTrees.has(state)) {
            const { regionPath, version } = this.deps.STAGE_ROOMS.rootSeal;
            this.passageTrees.set(state, this.deps.stageAssetRetry.image(`${regionPath}pro/passage-tree-${state}.png?v=${version}-passage-tree-pro1`));
        }
        const image = this.passageTrees.get(state);
        return this.deps.stageAssetRetry.loaded(image) ? image : null;
    }

    runestoneImage(region) {
        if (!Object.hasOwn(ARCH_FEET, region)) return null;
        if (!this.runestones.has(region)) {
            const { regionPath, version } = this.deps.STAGE_ROOMS.rootSeal;
            this.runestones.set(region, this.deps.stageAssetRetry.image(`${regionPath}pro/${region}-runestone.png?v=${version}-arch-pro1`));
        }
        const image = this.runestones.get(region);
        return this.deps.stageAssetRetry.loaded(image) ? image : null;
    }

    sealReady(owner) {
        if (this.deps.mobileActArt) {
            const region = this.sealRegion(owner);
            if (Object.hasOwn(ARCH_FEET, region)) return !!this.runestoneImage(region);
            const locked = this.passageImage('locked'), open = this.passageImage('open');
            return !!locked && !!open;
        }
        this.syncSealRegion(owner);
        const front = this.sheetImage('front'), side = this.sheetImage('side');
        return !!front && !!side;
    }

    // Current region only; at most six shaded sheets, cleared on region changes.
    shadedSeal(kind, image, shade, frameWidth) {
        const key = kind + '|' + shade;
        if (!this.shadedSeals.has(key)) {
            const canvas = this.deps.document.createElement('canvas'), c = canvas.getContext('2d');
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            c.drawImage(image, 0, 0);
            c.globalCompositeOperation = 'source-atop';
            if (shade) {
                c.fillStyle = shade;
                c.fillRect(0, 0, canvas.width, canvas.height);
            }
            // Only the closed first frame recedes. Opening/open pixels retain their existing ocean treatment.
            c.fillStyle = 'rgba(24,17,12,0.30)';
            c.fillRect(0, 0, frameWidth, canvas.height);
            this.shadedSeals.set(key, canvas);
        }
        return this.shadedSeals.get(key);
    }

    sealRoom(run, id) {
        let room = this.seals.get(run);
        if (!room || room.id !== id) {
            room = { id, doors: new Map() };
            this.seals.set(run, room);
        }
        return room;
    }

    /** 봉인이 닫힌 모습인가: 잠긴 문. 다만 방에 막 들어선 유예로만 잠긴 문(row.arrival)은 한 번이라도 열린 채로 봤으면 접힌 채로 둔다
     * (2026-10-17 사용자 "입장 유예 동안에도 이미 연 문은 봉인을 접힌 모습으로": 방에 들어설 때마다 닫혔다 다시 열렸다). */
    sealShut(run, row) {
        if (!this.opened.has(run)) this.opened.set(run, new Set());
        const seen = this.opened.get(run);
        if (!row.locked) seen.add(row.door.id);
        return row.locked && !(row.arrival && seen.has(row.door.id));
    }

    /** 화면 밖의 문도 관찰하고, 처음 보이는 문은 현재 잠금 상태에서 시작한다. */
    sealEntry(run, row, now) {
        if (!run) return null;
        const shut = this.sealShut(run, row), room = this.sealRoom(run, row.door.room);
        let entry = room.doors.get(row.door.id);
        if (!entry) {
            entry = { locked: shut, at: -Infinity, from: shut ? 0 : 1 };
            room.doors.set(row.door.id, entry);
        } else if (entry.locked !== shut) {
            entry.from = passageOpenness(entry, now);
            entry.at = now;
            entry.locked = shut;
        }
        return entry;
    }

    sealFrame(row, entry, now) {
        const last = this.deps.STAGE_ROOMS.rootSeal.ends.length;
        if (!entry) return row.locked ? 0 : last;
        if (entry.locked) return 0;
        const frame = this.deps.STAGE_ROOMS.rootSeal.ends.findIndex(end => now - entry.at < end);
        return frame < 0 ? last : frame;
    }

    noteSeal(run, row, now = this.deps.performance.now()) {
        return this.sealFrame(row, this.sealEntry(run, row, now), now);
    }

    /** Share of an already drawn body covered by this seal's occupied rectangle, in battlefield CSS pixels. */
    coveredShare(body, at, spec, frame) {
        const width = Math.min(body.x + body.halfW, at.x + spec.half * at.dot) - Math.max(body.x - body.halfW, at.x - spec.half * at.dot);
        const bottom = at.y + (spec.height - spec.anchorY) * at.dot;
        const height = Math.min(body.y, bottom) - Math.max(body.y - body.h, at.y - spec.heights[frame] * at.dot);
        return Math.max(0, width) * Math.max(0, height) / (2 * body.halfW * body.h);
    }

    /** Fade the whole seal rather than cutting holes through its art. Hysteresis prevents idle edge flicker. */
    sealAlpha(door, at, spec, frame, now) {
        const state = this.fades.get(door) || { alpha: 1, at: now, hidden: false };
        const threshold = state.hidden ? this.FADE.leave : this.FADE.enter;
        state.hidden = this.bodies.some(body => this.coveredShare(body, at, spec, frame) >= threshold);
        const target = state.hidden ? this.FADE.alpha : 1, step = Math.max(0, now - state.at) / this.FADE.ms * (1 - this.FADE.alpha);
        state.alpha = state.alpha < target ? Math.min(target, state.alpha + step) : Math.max(target, state.alpha - step);
        state.at = now;
        this.fades.set(door, state);
        return state.alpha;
    }

    /** 실제 화면 좌표에서 상자의 각 변이 얼마나 잘리는지 잰다. */
    passageCuts(ctx, { x, y, w, h }) {
        const { a, b, c, d, e, f } = ctx.getTransform(), { width, height } = ctx.canvas;
        const cx = a * x + c * y + e, cy = b * x + d * y + f;
        const rx = (Math.abs(a) * w + Math.abs(c) * h) / 2, ry = (Math.abs(b) * w + Math.abs(d) * h) / 2;
        return [(rx - cx) / (rx * 2), (cx + rx - width) / (rx * 2), (ry - cy) / (ry * 2), (cy + ry - height) / (ry * 2)];
    }

    // The cue follows the opening between the feet, even on an asymmetric arch.
    // Keep the large stone/tree and the threshold itself selectable as before.
    drawPassage(ctx, run, row, { p, region }) {
        const { door } = row;
        const act = Object.hasOwn(ARCH_FEET, region);
        const pad = act ? stageFloorBounds.passageThreshold(p, door) : this.treeThreshold(p, door);
        if (!row.locked) this.passageGuides.push({door, pad, tile:p.tileW});
        if ((act || !row.locked) && Math.max(...this.passageCuts(ctx, pad)) < 1)
            this.registerPassageTarget(door, pad, row.locked);
        if (act && door.side !== 'north') return;
        const now = this.deps.performance.now();
        const open = passageOpenness(this.sealEntry(run, row, now), now);
        if (act) return this.drawRunestone(ctx, row, p, region, open);
        this.treeEntrance(ctx, row, pad, p, open);
    }

    treeEntrance(ctx, {door, locked}, pad, p, open) {
        const size = p.tileW * .8;
        const box = { x:pad.x, y:pad.y-p.tileW*.62, w:size, h:size };
        if (Math.max(...this.passageCuts(ctx, box)) >= 1) return;
        this.drawPassageTree(ctx, box, open * open * (3 - 2 * open));
        if (!locked) this.registerPassageTarget(door, box);
    }

    treeThreshold(p, door) {
        const { x, y } = p.cellToScreen(door.cell.gx, door.cell.gy);
        return { x, y, w: p.tileW * .9, h: p.tileH * .96 };
    }

    drawRunestone(ctx, row, p, region, open) {
        const stone = this.runestoneImage(region);
        if (!stone) return;
        const arch = stageFloorBounds.passageArch(p, row.door, stone, ARCH_FEET[region]);
        if (Math.max(...this.passageCuts(ctx, arch.box)) >= 1) return;
        this.registerPassageTarget(row.door, arch.box, true);
        this.paintRunestone(ctx, arch, stone, open);
    }
    paintRunestone(ctx, { box: { x, y, w, h } }, stone, open) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha *= .84 + open * .16;
        ctx.drawImage(stone, x - w / 2, y - h / 2, w, h);
        ctx.restore();
    }

    drawPassageTree(ctx, { x, y, w, h }, open) {
        const alpha = ctx.globalAlpha, left = x - w / 2, top = y - h / 2;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (open < 1) {
            const locked = this.passageImage('locked');
            ctx.globalAlpha = alpha * (1 - open);
            if (locked) ctx.drawImage(locked, left, top, w, h);
        }
        if (open > 0) {
            const ready = this.passageImage('open');
            ctx.globalAlpha = alpha * open;
            if (ready) ctx.drawImage(ready, left, top, w, h);
        }
        ctx.restore();
    }

    registerPassageTarget(door, { x, y, w, h }, blocksWhenLocked = false) {
        const minHalf = blocksWhenLocked ? 0 : 22;
        const halfW = Math.max(minHalf, w / 2), halfH = Math.max(minHalf, h / 2);
        this.marks.push({ door, blocksWhenLocked, box: { x: x - halfW, y: y - halfH, w: halfW * 2, h: halfH * 2 } });
    }

    // Draw after stage lighting, in the same projection used for pointer input.
    drawPassageGuides(owner, ctx) {
        for (const {door, pad, tile} of this.passageGuides) {
            this.arrows(owner, ctx, {cx:pad.x, cy:pad.y, w:tile}, door, {dot:tile/64});
        }
    }
    drawSheetSeal(ctx, { kind, image, spec, frame }, at) {
        const shade = typeof this.deps.stageOcean === 'object' ? this.deps.stageOcean.shade() : null;
        const gate = shade || frame === 0 ? this.shadedSeal(kind, image, shade, spec.width) : image;
        ctx.drawImage(gate, frame * spec.width, 0, spec.width, spec.height, at.x, at.y, spec.width * at.dot, spec.height * at.dot);
    }

    /** 발 자리를 기준으로 그린다. 서쪽 문은 문틀과 봉인을 함께 뒤집는다. */
    drawSeal(owner, ctx, run, row, at) {
        if (this.deps.mobileActArt) return false;
        const now = this.deps.performance.now(), entry = this.sealEntry(run, row, now);
        this.syncSealRegion(owner);
        const kind = this.sheetOf(row.door.side), image = this.sheetImage(kind);
        if (!image) return false;
        const spec = this.deps.STAGE_ROOMS.rootSeal[kind], frame = this.sealFrame(row, entry, now);
        const origin = { x: Math.round(at.x - spec.width / 2 * at.dot), y: Math.round(at.y - spec.anchorY * at.dot), dot: at.dot };
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha *= this.sealAlpha(row.door, at, spec, frame, now);
        if (row.door.side === 'west') { ctx.translate(Math.round(at.x) * 2, 0); ctx.scale(-1, 1); }
        this.drawSheetSeal(ctx, { kind, image, spec, frame }, origin);
        ctx.restore();
        return true;
    }

    /** Only named destinations need text. A single chevron leads back, a pair leads on. */
    route(owner, door) {
        if (door.gate) return { tone:'gate', label:this.deps.i18n.t('보스 방') };
        const run = this.deps.actExplorationState.current(owner);
        const map = run && this.deps.actExplorationDoors.stageMap(run);
        const to = map?.rooms[door.to];
        if (to?.host) return { tone:'open', label:this.deps.i18n.t(this.deps.ATLAS.encounters[to.id.slice(6)].name) };
        if (map?.rooms[door.room].host) return { tone:'back', label:this.deps.i18n.t('돌아가기') };
        return { tone:to && run.visitedRooms.includes(to.id) ? 'back' : 'open' };
    }

    // Pixel bevel in the stage palette. Cache just three right-facing silhouettes.
    pointer(tone) {
        if (this.pointers.has(tone)) return this.pointers.get(tone);
        const tile = this.deps.document.createElement('canvas');
        const back = tone === 'back';
        tile.width = back ? 14 : 24;
        tile.height = 20;
        const g = tile.getContext('2d');
        for (const edge of [1, 0]) {
            this.chevron(g, 1, tone, edge);
            if (!back) this.chevron(g, 11, tone, edge);
        }
        this.pointers.set(tone, tile);
        return tile;
    }

    chevron(g, start, tone, edge) {
        const shade = tone === 'gate' ? '#bc372f' : '#ae7134';
        for (let y = 0; y < 9; y++) {
            const depth = 4 - Math.abs(y - 4);
            const x = start + Math.max(0, depth * 2 - 2);
            const w = Math.min(6, 2 + depth * 2);
            g.fillStyle = edge ? this.INK.shade : this.INK[tone];
            g.fillRect(x-edge, 1+y*2-edge, w+2*edge, 2+2*edge);
            if (edge) continue;
            g.fillStyle = y <= 4 ? '#fff2c1' : shade;
            g.fillRect(x+w-2, 1+y*2, 2, 2);
        }
    }

    // Keep the actual height of side doors and the lateral position of front/back doors.
    guidePosition(box, side) {
        const { width, height } = this.deps.viewportSize();
        const y = Math.max(22, Math.min(height-22, box.cy));
        const limit = this.shownUntil(y, width);
        const x = Math.max(22, Math.min(limit-22, box.cx));
        if (box.cx < 0 || box.cx > limit) side = box.cx < 0 ? 'west' : 'east';
        else if (box.cy < 0 || box.cy > height) side = box.cy < 0 ? 'north' : 'south';
        return {x:Math.round(x), y:Math.round(y), limit, side};
    }
    markLabel(ctx, label, at, colour) {
        ctx.globalAlpha = 1;
        ctx.font = this.LABEL_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(8,6,4,0.9)';
        ctx.fillStyle = colour;
        this.deps.drawCrispCanvasText(ctx, label, at.x, at.y, 'strokeText');
        this.deps.drawCrispCanvasText(ctx, label, at.x, at.y);
    }

    arrows(owner, ctx, box, door, look) {
        const direction = look.side || door.side;
        // The tall classic arch can frame the cue above an approaching hero.
        // Both the cue and the floor at the foot of the arch remain clickable.
        if (!this.deps.mobileActArt && direction === 'north') {
            this.registerPassageTarget(door, {x:box.cx, y:box.cy, w:box.w, h:box.w});
            box = {...box, cy:box.cy - box.w};
        }
        const {x,y,side,limit} = this.guidePosition(box, direction);
        const {tone,label} = this.route(owner, door);
        const [dx,dy] = this.ARROW[side], colour = this.INK[tone];
        const icon = this.pointer(tone);
        const size = Math.max(44, box.w);
        this.registerPassageTarget(door, {x,y,w:size,h:size});
        ctx.save();
        ctx.translate(x,y);
        ctx.transform(dx,dy,-dy,dx,0,0);
        const bright = this.deps.stageOcean?.brightFloor();
        paintGlow(ctx, {x:0, y:0, rx:26, ry:19, colour:bright ? this.INK.shade : colour,
            mode:'source-over', alpha:bright ? .65 : tone === 'back' ? .2 : .44});
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(icon, -icon.width/2, -icon.height/2);
        ctx.restore();
        if (label) this.destinationLabel(ctx, label, colour, {x,y,limit});
    }

    destinationLabel(ctx, label, colour, {x,y,limit}) {
        ctx.save();
        ctx.font = this.LABEL_FONT;
        const half = ctx.measureText(label).width/2 + 5;
        const cx = Math.round(Math.max(half,Math.min(limit-half,x)));
        this.markLabel(ctx, label, { x:cx, y:y<34?y+22:y-22 }, colour);
        ctx.restore();
    }
    /** 열린 문이 화면 옆으로 벗어나 있으면 그쪽 화면 가장자리에 같은 표시를 세운다. 방이 화면보다 넓어(휴대폰은 여덟 칸만 보인다)
     * 싸움이 끝난 뒤 어느 쪽으로 나가는지 보이지 않았다(2026-10-13 무대를 직접 돌려 본 결과). 문의 높이에 세우므로 뒤쪽, 옆, 앞쪽 문이
     * 서로 다른 높이에 선다. @param rows actExplorationDoors.doorsHere의 줄들 @param width 전장의 가로(CSS px) */
    edgeMarks(owner, ctx, p, rows, width) {
        const inset = Math.round(p.tileW * 0.5), dot = p.tileW / 64;
        if (!(width > 0)) return;   // 전장의 크기를 아직 모른다
        for (const row of rows) {
            const at = row.locked ? null : p.cellToScreen(row.door.cell.gx, row.door.cell.gy);
            if (!at) continue;
            // 오른쪽은 전투 기록이나 채팅 창이 가리는 데까지만 보인다: 창 밑에 깔린 문도 창 왼쪽에 표시를 세운다
            const limit = this.shownUntil(at.y, width);
            if (!this.beyond(at.x, limit, p)) continue;
            const side = at.x < inset ? 'west' : 'east';
            this.arrows(owner, ctx, { cx: side === 'west' ? inset : limit - inset, cy: at.y, w: p.tileW * 0.7 }, row.door, { dot, thick: 3, upright: true, side });
        }
    }

    /** Whether an open door's own mark is replaced by edgeMarks, at either screen edge or before the log/chat window.
     * Excluding the left edge here drew its clipped label as well as the replacement (2026-10-22, 844×390). */
    underFrame(p, row) {
        const viewport = this.deps.viewportSize();
        const width = typeof viewport === 'object' && viewport ? viewport.width : 0;
        const at = width > 0 && !row.locked ? p.cellToScreen(row.door.cell.gx, row.door.cell.gy) : null;
        return !!at && this.beyond(at.x, this.shownUntil(at.y, width), p);
    }

}

export function createStageDoorMarks(deps) {
    const instance = new StageDoorMarks(deps);
    return Object.freeze({
        floorPassages: !!deps.mobileActArt, drawPassage: instance.drawPassage.bind(instance), drawPassageGuides: instance.drawPassageGuides.bind(instance),
        begin: instance.begin, targetAt: instance.targetAt.bind(instance), blockedPassageAt: instance.blockedPassageAt.bind(instance), arrows: instance.arrows.bind(instance),
        edges: instance.edgeMarks.bind(instance), underFrame: instance.underFrame.bind(instance),
        seal: Object.freeze({ ready: instance.sealReady.bind(instance), note: instance.noteSeal.bind(instance), body: instance.noteBody, draw: instance.drawSeal.bind(instance) })
    });
}
