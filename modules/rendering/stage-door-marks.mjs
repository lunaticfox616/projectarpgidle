import { stageFloorBounds } from './stage-floor-bounds.mjs';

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
const PASSAGE_GUIDE_ARROWS = { west: '←', east: '→', north: '↑', south: '↓' };

/** 방 입구의 봉인과 열린 문의 방향 표시. 모바일 액트는 북쪽 문턱의 두 절단면만 켈트 반원으로 잇는다. 원본 화면은 앞뒤 문에 정면,
 * 좌우 문에 옆에서 본 9프레임 시트(STAGE_ROOMS.rootSeal)를 쓴다. 뒤쪽과 앞쪽 표시는 문 칸의 바닥에 선다. 좌우는 화면
 * 가장자리 조명에 묻히지 않게 조명 뒤에 그린다. 저장·잠금·통행 규칙은 바꾸지 않고 그림과 연출 시각만 관리한다.
 */
class StageDoorMarks {
    constructor(deps) {
        this.deps = deps, this.ARROW = Object.freeze({ east: [1, 0], west: [-1, 0], north: [0, -1], south: [0, 1] }), this.INK = Object.freeze({ open: "#f3e5b4", gate: "#ff7a66", shade: "#1b171c" }), this.seals = /* @__PURE__ */ new WeakMap(), this.opened = /* @__PURE__ */ new WeakMap(), this.sheets = /* @__PURE__ */ new Map(), this.passageTrees = /* @__PURE__ */ new Map(), this.runestones = /* @__PURE__ */ new Map(), this.passageGuides = /* @__PURE__ */ new Map(), this.openLabels = [], this._guideSig = "", this.sheetRegion = "", this.fades = /* @__PURE__ */ new WeakMap(), this.FADE = Object.freeze({ alpha: 0.3, ms: 120, enter: 0.2, leave: 0.12 }), this.marks = [], this.bodies = [], this.begin = () => {
            this.marks = [], this.bodies = [], this.passageGuides.clear(), this.openLabels = [];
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

    passageVisibility(ctx, box, locked, gate = false) {
        const cuts = this.passageCuts(ctx, box), cut = Math.max(...cuts), guided = cut >= 0.16;
        return guided && !locked && this.notePassageGuide(["west", "east", "north", "south"][cuts.indexOf(cut)], { cut, locked: false, gate: !!gate }), { visible: cut < 1, clipped: cut > 0, guided };
    }

    notePassageGuide(direction, guide) {
        const current = this.passageGuides.get(direction);
        if (!current || guide.cut < current.cut) this.passageGuides.set(direction, guide);
    }

    drawPassage(owner, ctx, run, row, { p, region }) {
        if (Object.hasOwn(ARCH_FEET, region)) return this.drawActPassage(owner, ctx, { run, row, p, region });
        const { door } = row, at = p.cellToScreen(door.cell.gx, door.cell.gy), size = p.tileW * 0.8, box = { x: at.x, y: at.y - p.tileW * 0.62, w: size, h: size }, now = this.deps.performance.now(), entry = this.sealEntry(run, row, now), locked = entry?.locked ?? row.locked, { visible, clipped } = this.passageVisibility(ctx, box, locked, !!door.gate);
        if (!row.locked) {
            const threshold = { ...at, w: p.tileW * 0.9, h: p.tileH * 0.96 };
            Math.max(...this.passageCuts(ctx, threshold)) < 1 && this.registerPassageTarget(door, threshold);
        }
        if (!visible) return;
        const progress = entry ? passageOpenness(entry, now) : +!locked;
        this.drawPassageTree(ctx, box, progress * progress * (3 - 2 * progress)), row.locked || this.markOpenPassage(owner, ctx, door, box, clipped);
    }

    drawActPassage(owner, ctx, { run, row, p, region }) {
        const stone = row.door.side === 'north' ? this.runestoneImage(region) : null;
        if (stone) return this.drawRunestone(owner, ctx, { run, row, p, stone, feet: ARCH_FEET[region] });
        this.drawGroundPassage(owner, ctx, row, p);
    }

    /** 앞쪽과 옆쪽에서는 문턱 자체가 터치 대상이다. 상태는 바닥 가까이에 한 줄로 보인다. */
    drawGroundPassage(owner, ctx, row, p) {
        const pad = stageFloorBounds.passageThreshold(p, row.door), { visible, guided } = this.passageVisibility(ctx, pad, row.locked, !!row.door?.gate);
        visible && (this.registerPassageTarget(row.door, pad, true), guided || this.markActPassageLabel(owner, ctx, row, pad, true));
    }

    drawRunestone(owner, ctx, { run, row, p, stone, feet }) {
        const { door } = row, arch = stageFloorBounds.passageArch(p, door, stone, feet), { box, threshold } = arch, { visible, guided } = this.passageVisibility(ctx, box, row.locked, !!door.gate);
        if (!row.locked && Math.max(...this.passageCuts(ctx, threshold)) < 1 && this.registerPassageTarget(door, threshold), !visible) return;
        const now = this.deps.performance.now(), entry = this.sealEntry(run, row, now), open = entry ? passageOpenness(entry, now) : +!row.locked;
        this.registerPassageTarget(door, box, true), this.paintRunestone(ctx, arch, stone, open), guided || this.markActPassageLabel(owner, ctx, row, box);
    }

    paintRunestone(ctx, { box: { x, y, w, h } }, stone, open) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha *= .84 + open * .16;
        ctx.drawImage(stone, x - w / 2, y - h / 2, w, h);
        ctx.restore();
    }

    markActPassageLabel(owner, ctx, { door, locked }, { x, y, h }, ground = false) {
        if (locked) return;
        const label = this.doorLabel(owner, door) || "열림", text = this.deps.i18n.t(label);
        ctx.save(), ctx.font = this.LABEL_FONT;
        const at = { x, y: ground ? y : y - h / 2 - 8, w: ctx.measureText(text).width + 4, h: 14 };
        Math.max(...this.passageCuts(ctx, at)) > 0 && (at.y = ground ? y - h / 2 + 8 : y + h / 2 + 8), Math.max(...this.passageCuts(ctx, at)) <= 0 && this.pushOpenLabel(ctx, text, at.x, at.y, !!door.gate), ctx.restore();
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

    markOpenPassage(owner, ctx, door, box, clipped) {
        if (this.registerPassageTarget(door, box), clipped) return;
        const label = this.doorLabel(owner, door) || this.deps.i18n.t("열림");
        if (!label) return;
        const { x, y, h } = box;
        this.pushOpenLabel(ctx, label, x, y - h / 2 - 10, !!door.gate);
    }

    /** 가장자리가 숨어 있을 때만 화면에 고정된 방향과 잠금 안내를 표시한다. */
    hasGuideRect(rect) { return rect && rect.width > 0 && rect.height > 0; }

    collectGuideLabels(items, vp) {
        for (const [dir, inf] of this.passageGuides) {
            if (!inf || inf.locked) continue;
            const st = this.deps.i18n.t("열림"), ar = PASSAGE_GUIDE_ARROWS[dir];
            items.push({ kind: "edge", direction: dir, caption: dir === "east" ? `${st} ${ar}` : `${ar} ${st}`, gate: !!inf.gate });
        }
        if (vp?.width && vp.height) for (const lb of this.openLabels) {
            const x = Math.round(Math.max(30, Math.min(vp.width - 30, lb.x)) / 2) * 2, y = Math.round(Math.max(14, Math.min(vp.height - 14, lb.y)) / 2) * 2;
            items.push({ kind: "door", x, y, caption: lb.text, gate: !!lb.gate });
        }
    }

    drawPassageGuides(ctx) {
        const h = this.ensureGuideHost();
        if (!h) return;
        const cv = ctx?.canvas, rc = cv && typeof cv.getBoundingClientRect == "function" ? cv.getBoundingClientRect() : null, vp = this.deps.viewportSize(), items = [];
        this.collectGuideLabels(items, vp);
        if (!items.length || !this.hasGuideRect(rc)) {
            this._guideSig !== "" && (this._guideSig = "", h.innerHTML = "", h.hidden = true);
            return;
        }
        const bSig = `${Math.round(rc.left)},${Math.round(rc.top)},${Math.round(rc.width)},${Math.round(rc.height)}`, sig = bSig + "#" + items.map((it) => it.kind === "edge" ? `e:${it.direction}:${it.gate ? 1 : 0}:${it.caption}` : `d:${it.x}:${it.y}:${it.gate ? 1 : 0}:${it.caption}`).join("|");
        if (sig === this._guideSig) return;
        this._guideSig = sig, h.hidden = false, h.style.left = `${Math.round(rc.left)}px`, h.style.top = `${Math.round(rc.top)}px`, h.style.width = `${Math.round(rc.width)}px`, h.style.height = `${Math.round(rc.height)}px`;
        const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        h.innerHTML = items.map((it) => `<span class="stage-passage-pill is-${it.kind}${it.direction ? " is-dir-" + it.direction : ""}${it.gate ? " is-gate" : ""}"${it.kind === "door" ? ` style="left:${it.x}px;top:${it.y}px"` : ""}>${esc(it.caption)}</span>`).join("");
    }

    drawPassageGuide(ctx, direction, locked, viewport) {
        const state = this.deps.i18n.t(locked ? '잠김' : '열림'), arrow = PASSAGE_GUIDE_ARROWS[direction];
        const caption = direction === 'east' ? `${state} ${arrow}` : `${arrow} ${state}`;
        const width = Math.ceil(ctx.measureText(caption).width) + 14, height = 22;
        const left = { west: 6, east: viewport.width - width - 6 }[direction] ?? (viewport.width - width) / 2;
        const top = direction === 'south' ? viewport.height - height - 6 : 6;
        const colour = locked ? '#fac394' : '#c9f2cc';
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#242026ed';
        ctx.fillRect(left, top, width, height);
        ctx.lineWidth = 1;
        ctx.strokeStyle = colour;
        ctx.strokeRect(left + .5, top + .5, width - 1, height - 1);
        this.markLabel(ctx, caption, { x: left + width / 2, y: top + height / 2 }, colour);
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

    /** 문 자리의 빛: 바닥에 깔리면 납작한 타원, 좌우 문에 세우면 세로로 긴 타원. */
    glow(ctx, box, colour, upright) {
        const light = ctx.createRadialGradient(box.cx, box.cy, 0, box.cx, box.cy, box.w * .75);
        light.addColorStop(0, colour + (upright ? '80' : '66'));
        light.addColorStop(1, colour + '00');
        ctx.save();
        ctx.translate(box.cx, box.cy); ctx.scale(upright ? .8 : 1, upright ? 1.25 : .5); ctx.translate(-box.cx, -box.cy);
        ctx.fillStyle = light;
        ctx.fillRect(box.cx - box.w, box.cy - box.w, box.w * 2, box.w * 2);
        ctx.restore();
    }

    /** 도트 갈매기 표시 하나(dx, dy 쪽을 가리킨다): 어두운 그림자 위에 size 굵기로 찍는다. squash = 깊이 쪽 길이를 누르는 비율. */
    chevron(ctx, mark) {
        const { dx, dy, size, squash } = mark;
        for (const [shade, colour] of [[mark.dot, this.INK.shade], [0, mark.colour]]) {
            ctx.fillStyle = colour;
            for (let step = 0; step < 4; step++) {
                const along = dx ? [-dx * step * size, 0] : [0, -dy * step * size * squash], across = dx ? [0, step * size * squash] : [step * size, 0];
                for (const side of [-1, 1]) {
                    ctx.fillRect(Math.round(mark.x + along[0] + across[0] * side), Math.round(mark.y + along[1] + across[1] * side + shade), size, size);
                }
            }
        }
    }

    /** 문 표시 위의 글(2026-10-16 사용자 "첫 시작 - 오른쪽 방 이동하는 위치(문) 좀 더 직관적으로"): 보스 방 문은 '보스 방', 아직 가 보지 않은
     * 방으로 가는 문은 '다음 방', 가 본 방으로 가는 문은 글이 없다. NPC 이름과 같은 글꼴로 화살표 위에 선다. */
    doorLabel(owner, door) {
        if (door.gate) return '보스 방';
        const run = this.deps.actExplorationState.current(owner);
        const map = run && this.deps.actExplorationDoors.stageMap(run);
        if (!map) return '';
        const to = map.rooms[door.to];
        if (to.host) return this.deps.i18n.t(this.deps.ATLAS.encounters[to.id.slice(6)].name);
        if (map.rooms[door.room].host) return this.deps.i18n.t('돌아가기');
        return run.visitedRooms.includes(to.id) ? '' : '다음 방';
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

    /**
     * @param {{cx:number, cy:number, w:number}} box where the mark sits and how wide its light spreads
     * @param {{side:string, gate?:boolean, to?:number}} door the side it leads out by; the boss gate is red; to = the room it leads to
     * @param {{dot:number, thick?:number, upright?:boolean, side?:string}} look one dot on screen, stroke width, upright mark, optional screen-edge direction
     */
    arrows(owner, ctx, box, door, look) {
        const half = Math.max(22, box.w * .55), top = Math.max(24, box.w * .8 + 10);
        this.marks.push({ door, box: { x: box.cx - half, y: box.cy - top, w: half * 2, h: top + 20 } });
        const [dx, dy] = this.ARROW[look.side || door.side], phase = this.deps.performance.now() / 240, colour = door.gate ? this.INK.gate : this.INK.open;
        const size = Math.max(2, Math.round(look.dot * (look.thick || 2))), squash = look.upright ? 1 : .5, gap = size * 3.5, dim = look.upright ? .55 : .3;
        ctx.save();
        // 밝은 바닥(심해 얕은 암초의 흰 모래)에서는 빛무리가 묻혀 어둡게 깐다
        this.glow(ctx, box, typeof this.deps.stageOcean === 'object' && this.deps.stageOcean.brightFloor() ? this.INK.shade : colour, !!look.upright);
        for (let i = 0; i < 3; i++) {
            const reach = (i - 1) * gap;
            ctx.globalAlpha = dim + (1 - dim) * Math.max(0, Math.sin(phase - i * .9));
            this.chevron(ctx, { x: box.cx + dx * reach - size / 2, y: box.cy + dy * reach * squash - size / 2, dx, dy, dot: Math.max(1, Math.round(look.dot)), size, squash, colour });
        }
        const label = this.doorLabel(owner, door);
        if (label) this.markLabel(ctx, label, { x: box.cx, y: box.cy - box.w * 0.8 }, colour);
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

    ensureGuideHost() {
        const doc = this.deps.document;
        if (!doc || !doc.body) return null;
        let h = doc.getElementById("stage-passage-guides");
        return h ? h.parentElement !== doc.body && doc.body.appendChild(h) : (h = doc.createElement("div"), h.id = "stage-passage-guides", h.className = "stage-passage-guides", h.setAttribute("aria-hidden", "true"), doc.body.appendChild(h)), h;
    }

    pushOpenLabel(ctx, text, x, y, gate = false) {
        const vp = this.deps.viewportSize();
        if (!vp?.width || !vp.height || !ctx.canvas?.width || !ctx.canvas.height) return;
        const { a, b, c, d, e, f } = ctx.getTransform(), sx = (a * x + c * y + e) / (ctx.canvas.width / vp.width), sy = (b * x + d * y + f) / (ctx.canvas.height / vp.height);
        Number.isFinite(sx) && Number.isFinite(sy) && this.openLabels.push({ text, x: sx, y: sy, gate: !!gate });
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
