import { clampNumber } from '../common/numbers.mjs';
import { formatDamageNumberForDisplay } from '../common/damage-number-format.mjs';
import { damagePalette, paintDamageLabel } from './damage-text-style.mjs';
import { damageMotion, prepareDamageMotion } from './damage-text-motion.mjs';

const font = '"Galmuri11", "Galmuri14", sans-serif';
const tagFont = '700 11px ' + font;
const slots = [[0,0], [0,-1], [0,1], [-1,0], [1,0], [0,-2], [0,2], [-1,-1], [1,-1], [-1,1], [1,1], [0,-3], [0,3]];
const layer = row => row.focus ? 4 : row.finish ? 3 : row.crit ? 2 : row.text.dot ? 0 : 1;

function viewport(ctx, bounds) {
    const { a, d, e, f } = ctx.getTransform();
    return {
        left: (bounds?.left ?? -e / a) + 3, right: (bounds?.right ?? (ctx.canvas.width - e) / a) - 3,
        top: (bounds?.top ?? -f / d) + 3, bottom: (bounds?.bottom ?? (ctx.canvas.height - f) / d) - 3
    };
}

function penalty(left, top, width, height, occupied) {
    let loss = 0;
    for (const box of occupied) {
        const cross = Math.min(left + width, box.r) - Math.max(left, box.l);
        if (cross <= 0) continue;
        const depth = Math.min(top + height, box.b) - Math.max(top, box.t);
        loss += Math.max(0, depth) * box.weight * Math.min(cross, 20);
    }
    return loss;
}

const fits = (view, left, top, width, height) => top >= view.top && top + height <= view.bottom &&
    left >= view.left && left + width <= view.right;
const unrelated = (box, x, width) => box.weight < .14 || x + width - 4 <= box.l || x - 4 >= box.r;

// Search only on first appearance or when a new leading hit would obscure the digits.
function chooseLane(row, width, height, occupied, view) {
    const current = row.state.lane;
    if (row.focus && !occupied.length) return { dx: 0, dy: 0 };
    if (current && !coversLeader(row, width, height, occupied[0])) return current;
    let best = Infinity, lane = { dx: 0, dy: 0 };
    for (const [across, down] of slots) {
        const dx = across * width, dy = down * (height + 3);
        const left = row.x - 4 + dx, top = row.y + dy - height + 4;
        if (!fits(view, left, top, width, height)) continue;
        const loss = Math.abs(dy) + Math.abs(dx) * .91 + penalty(left, top, width, height, occupied);
        if (loss < best) { lane = { dx, dy }; best = loss; }
        if (loss === 0) break;
    }
    return lane;
}

function coversLeader(row, width, height, leader) {
    if (row.focus || !leader?.focus) return false;
    const left = row.x + row.state.lane.dx, bottom = row.y + row.state.lane.dy;
    return left + width - 8 > leader.l && left < leader.r && bottom > leader.t && bottom - height + 8 < leader.b;
}

function seat(row, occupied, view) {
    const width = Math.ceil(row.contentWidth * row.scale) + 8;
    const height = Math.ceil(row.size * row.scale) + 5;
    const lane = chooseLane(row, width, height, occupied, view);
    row.state.lane = lane;
    row.x = clampNumber(row.x + lane.dx, view.left + 4, view.right - width + 4);
    let y = row.y + lane.dy;
    for (const box of occupied) {
        if (unrelated(box, row.x, width)) continue;
        const gap = box.b - (y + 4);
        if (gap < 0 && gap > -height) y = box.b + height - 4;
        else if (gap >= 0 && y + 4 > box.t) y = box.t - 4;
    }
    y = clampNumber(y, view.top + height - 4, view.bottom - 4);
    if (Math.abs(y - row.y - lane.dy) <= height) lane.dy = y - row.y;
    row.y = clampNumber(Math.round(row.y + lane.dy), view.top + height - 4, view.bottom - 4);
    const box = { l: row.x - 4, r: row.x + width - 4, t: row.y - height + 4, b: row.y + 4,
        focus: row.focus, weight: row.focus ? 4 : row.alpha };
    if (row.focus) occupied.unshift(box);
    else occupied.push(box);
}

function fit(row, view) {
    const pad = row.finish ? 9 : 5;
    const width = row.contentWidth + 2 * pad, height = row.size * 1.25 + 2 * pad;
    row.scale = Math.min(row.scale, (view.right - view.left) / width, (view.bottom - view.top) / height);
    if (!(row.scale > 0)) return false;
    const half = width * row.scale / 2;
    row.x = clampNumber(row.x, view.left + half, view.right - half) - row.contentWidth * row.scale / 2;
    row.y = clampNumber(row.y, view.top + (row.size + pad) * row.scale, view.bottom - (row.size * .25 + pad) * row.scale);
    if (Math.abs(1 - row.scale) < .02) row.x = Math.round(row.x);
    return true;
}

export class DamageTextRenderer {
    constructor(deps, runtime) {
        this.deps = deps;
        this.runtime = runtime;
        this.palette = null;
        this.motion = new WeakMap();
        this.sizes = new Map();
        this.fonts = deps.document?.fonts;
        this.onFontsLoaded = () => this.sizes.clear();
        this.fonts?.addEventListener?.('loadingdone', this.onFontsLoaded);
    }

    dispose() {
        this.fonts?.removeEventListener?.('loadingdone', this.onFontsLoaded);
        this.sizes.clear();
    }

    label(text, format) {
        if (text.miss || text.bodyCue) return this.deps.translate(String(text.value));
        const cached = text.labelCache;
        if (cached && cached.value === text.value && cached.format === format) return cached.label;
        const sign = text.enemyHit && !text.deflected ? '-' : '';
        const label = sign + formatDamageNumberForDisplay(text.value, format);
        text.labelCache = { value: text.value, format, label };
        return label;
    }

    width(ctx, face, label) {
        const key = face + '|' + label;
        if (!this.sizes.has(key)) {
            ctx.font = face;
            const m = ctx.measureText(label);
            const width = Math.max(m.width, m.actualBoundingBoxRight || 0) + Math.max(0, m.actualBoundingBoxLeft || 0);
            if (this.sizes.size >= 512) this.sizes.clear();
            this.sizes.set(key, Math.ceil(width));
        }
        return this.sizes.get(key);
    }

    measure(ctx, row, format) {
        const { text } = row;
        row.font = '700 ' + row.size + 'px ' + font;
        row.label = this.label(text, format);
        row.width = this.width(ctx, row.font, row.label);
        row.tagFont = tagFont;
        row.contentWidth = row.width;
        if (!row.cue && text.hitCount > 1) {
            const count = Math.floor(text.hitCount);
            row.count = text.dot ? this.deps.translate('{count}회', { count }) : this.deps.translate('{floor}타', { floor: count });
            row.contentWidth += 5 + this.width(ctx, tagFont, row.count);
        }
    }

    placeRows(ctx, view, frame, protectedBoxes) {
        const rows = [], format = this.deps.damageNumberFormat;
        for (const text of this.runtime.scene.damageTexts) {
            const row = damageMotion(text, this.motion.get(text), frame);
            if (!row) continue;
            this.measure(ctx, row, format);
            if (fit(row, view)) rows.push(row);
        }
        const occupied = protectedBoxes.map(({x, y, w, h}) => ({l: x, r: x + w, t: y, b: y + h, weight: 1}));
        rows.sort((a,b) => Number(b.focus) - Number(a.focus));
        for (const row of rows) seat(row, occupied, view);
        return rows.sort((a,b) => layer(a) - layer(b) || b.age - a.age);
    }

    render(ctx, now, protectedBoxes = [], bounds = null) {
        const scene = this.runtime.scene, list = scene.damageTexts;
        if (!list.length) return;
        const view = viewport(ctx, bounds);
        const frame = { now, wallNow: scene.lastWallNow, reduced: bounds?.reduced || this.deps.reducedEffects(),
            small: view.right - view.left <= 334 };
        this.palette ??= damagePalette(this.deps.damageElementColor);
        prepareDamageMotion(list, this.motion, now, bounds);
        ctx.save();
        try {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            const rows = this.placeRows(ctx, view, frame, protectedBoxes);
            for (const row of rows) paintDamageLabel(ctx, row, this.palette);
        } finally {
            ctx.restore();
        }
    }
}
