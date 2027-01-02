import { clampNumber } from '../common/numbers.mjs';
import { formatDamageNumberForDisplay } from '../common/damage-number-format.mjs';
import { damagePalette, paintDamageLabel } from './damage-text-style.mjs';
import { damageMotion, prepareDamageMotion } from './damage-text-motion.mjs';

const font = '"Galmuri11", "Galmuri14", sans-serif';
const tagFont = '700 11px ' + font;
const layer = row => row.focus ? 4 : row.finish ? 3 : row.crit ? 2 : row.text.dot ? 0 : 1;

function viewport(ctx, bounds) {
    const { a, d, e, f } = ctx.getTransform();
    return {
        left: (bounds?.left ?? -e / a) + 3, right: (bounds?.right ?? (ctx.canvas.width - e) / a) - 3,
        top: (bounds?.top ?? -f / d) + 3, bottom: (bounds?.bottom ?? (ctx.canvas.height - f) / d) - 3
    };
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
        this.frontHits = new Map();
        this.frontTicks = new Map();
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

    placeRows(ctx, view, frame) {
        const rows = [], format = this.deps.damageNumberFormat;
        for (const text of this.runtime.scene.damageTexts) {
            const row = damageMotion(text, this.motion.get(text), frame);
            if (!row) continue;
            this.measure(ctx, row, format);
            if (fit(row, view)) rows.push(row);
        }
        return rows.sort((a,b) => layer(a) - layer(b) || b.age - a.age);
    }

    // Let labels overlap without fighting for space. A covered number fades in
    // place rather than moving the next hit or popping back into view.
    softenOverlaps(rows, now) {
        this.frontHits.clear();
        this.frontTicks.clear();
        for (let i = rows.length - 1; i >= 0; --i) {
            const row = rows[i], id = row.text.enemyId;
            if (id == null || row.cue) continue;
            const front = row.text.dot ? this.frontTicks : this.frontHits;
            const other = front.get(id);
            if (!other) front.set(id, row);
            else if (Math.abs(other.y - row.y) < other.size) row.state.coveredAt ??= now;
            if (row.state.coveredAt != null) row.alpha *= Math.max(0, 1 - (now - row.state.coveredAt) / 115);
        }
    }

    render(ctx, now, bounds = null) {
        const scene = this.runtime.scene, list = scene.damageTexts;
        if (!list.length) return;
        const view = viewport(ctx, bounds);
        const frame = { now, wallNow: scene.lastWallNow, reduced: bounds?.reduced || this.deps.reducedEffects(),
            small: view.right - view.left <= 334 };
        this.palette ??= damagePalette(this.deps.damageElementColor);
        prepareDamageMotion(list, this.motion, now);
        ctx.save();
        try {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            const rows = this.placeRows(ctx, view, frame);
            this.softenOverlaps(rows, now);
            for (const row of rows) if (row.alpha > 0) paintDamageLabel(ctx, row, this.palette);
        } finally {
            ctx.restore();
        }
    }
}
