import { STAGE_SKILL_PACK_ATLAS } from '../data/stage-skill-pack-atlas.mjs';

const atlasPath = 'assets/stage-vfx/pack-atlas.png';
const ids = new Set([2, 28, 48, 51, 97, 98]);
const unit = value => Math.max(0, Math.min(1, value));

/** 2026-12-05 전달본의 여덟 연출. 전투 사건을 읽고 무대의 기존 이펙트 층에만 그린다. */
export class StageSkillPackEffects {
    constructor(deps) {
        this.deps = deps;
        this.preview = null;
        this.picture = null;
        this.claimed = new WeakMap();
        this.shieldToken = null;
        this.scene = null;
        this.events = {
            2: this.slam, 28: this.gravity, 48: this.frost, 51: this.judgment,
            97: event => event.soulPhase === 'shield' && this.shield(event)
        };
    }

    enabled() { return this.preview?.enabled ?? this.deps.packDefault(); }

    open() {
        if (!this.picture) this.picture = this.deps.stageAssetRetry.image(atlasPath, () => false);
        return this.picture;
    }

    ready() { return this.enabled() && this.deps.stageAssetRetry.loaded(this.open()); }

    warm(gemIds) { if (this.enabled() && gemIds.some(id => ids.has(id))) this.open(); }

    async configurePreview(enabled) {
        this.preview = { enabled, draws: 0, clips: new Set() };
        this.claimed = new WeakMap();
        this.shieldToken = null;
        this.lastDust = -Infinity;
        if (enabled) await this.open().decode();
    }

    previewStats() {
        const preview = this.preview;
        return { effectVersion: preview?.enabled ? 'pack' : 'original', packDraws: preview?.draws || 0, packClips: [...(preview?.clips || [])] };
    }

    draw(ctx, trace, key, { age, duration, dot }, options) {
        if (trace !== this.preview || !this.enabled() || age < 0 || age >= duration) return;
        const { anchor, frames } = STAGE_SKILL_PACK_ATLAS[key];
        const style = { scale: 1, flat: 1, alpha: 1, face: 1, expand: 0, loopMs: 0, ...options };
        const { scale, flat, alpha, face, expand, loopMs } = style;
        const progress = age / duration, position = loopMs ? (age % loopMs) / loopMs : progress;
        const [x, y, w, h] = frames[Math.floor(position * frames.length)];
        const size = dot * scale * (1 + expand * progress), depth = size * flat;
        const fade = Math.min(1, (age + 15) / 65, (duration - age) / 95);
        const strength = options.opacity ? options.opacity(age) : alpha * fade;
        if (strength <= 0) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha *= strength;
        if (face < 0) ctx.scale(-1, 1);
        ctx.drawImage(this.picture, x, y, w, h, Math.round(-anchor[0] * size), Math.round(-anchor[1] * depth),
            Math.max(1, Math.round(w * size)), Math.max(1, Math.round(h * depth)));
        ctx.restore();
        if (trace) { trace.draws++; trace.clips.add(key); }
    }

    paint(key, cell, at, duration, options = {}) {
        if (!cell || !Number.isFinite(cell.gx) || !Number.isFinite(cell.gy)) return false;
        const vfx = this.deps.stageSkillVfx, delay = at - vfx.now();
        if (delay <= -duration) return false;
        const trace = this.preview, point = this.deps.stageSkillKit.at(cell, options.dx || 0, options.dy || 0);
        return !!vfx.paint(point, { life: duration, delay, layer: options.layer || 'ground', follow: options.follow },
            (ctx, age, dot) => this.draw(ctx, trace, key, { age, duration, dot }, options));
    }

    /** 영혼이 돌아오는 프레임부터 그린다. 표시가 유지되는 시간은 실제 보호막의 소진과 만료를 따른다. */
    shield(event) {
        const state = this.deps.soulShieldState();
        if (!state) return false;
        const vfx = this.deps.stageSkillVfx, kit = this.deps.stageSkillKit, trace = this.preview;
        const token = {}, follow = kit.heroDrawn, life = Math.max(300, state.until - event.at + 120);
        const delay = event.at - vfx.now();
        const row = vfx.paint(kit.at(follow(), 0, -32), { layer: 'top', follow, life, delay }, (ctx, age, dot) => {
            if (this.shieldToken !== token) return;
            const current = this.deps.soulShieldState();
            if (!current) return;
            const remain = unit((current.until - current.now) / 440);
            if (age < 365) {
                this.draw(ctx, trace, 'shieldStart', { age, duration: 365, dot },
                    { scale: 1.96, opacity: time => unit((time + 25) / 120) * 0.86 * remain });
            } else {
                this.draw(ctx, trace, 'shieldEdge', { age, duration: life, dot }, { scale: 1.96, loopMs: 800, opacity: () => 0.88 * remain });
            }
        });
        this.shieldToken = row ? token : null;
        return !!row;
    }

    gravity(event, cell) {
        if (event.kind !== 'stage') return false;
        if (!event.stageIndex) return this.paint('gravityCrack', cell, event.at, 410, { scale: 2.65, flat: 0.73, dy: 9, alpha: 0.73, expand: 0.12 });
        const crack = this.paint('gravityCrack', cell, event.at, 615, { scale: 3.25, flat: 0.84, dy: 15, alpha: 1, expand: 0.24 });
        const rubble = this.paint('gravityRubble', cell, event.at + 18, 385, { scale: 2.25, dy: 7, alpha: 0.98 });
        return crack || rubble;
    }

    frost(event, cell) {
        if (event.supercooledPhase !== 'wave') return false;
        const gap = event.ringInterval || 260;
        let played = false;
        for (let ring = 1; ring <= 3; ring++) {
            if (this.paint('frostRing', cell, event.at + (ring - 1) * gap, Math.min(405, gap + 65),
                { scale: (ring + 0.28) * 1.6, flat: 0.88, alpha: 0.69 - (ring - 1) * 0.09, expand: 0.22 })) played = true;
        }
        return played;
    }

    slam(event, cell) {
        return event.kind === 'stage' && this.paint('heavyDust', cell, event.at, event.stageIndex ? 315 : 435,
            { scale: event.stageIndex ? 1.95 : 2.65, flat: 0.73, dy: 8, alpha: event.stageIndex ? 0.72 : 1 });
    }

    judgment(event) {
        if (event.judgmentPhase !== 'cross') return false;
        let played = false;
        (event.judgmentCells || []).slice(0, 9).forEach((strike, index) => {
            const delay = index * Math.round(45 / (event.judgmentRate || 1));
            if (this.paint('sparkGround', strike, event.at + delay + 16, 270, { scale: index ? 1.5 : 1.8, flat: 0.82,
                dx: index % 2 ? 8 : -8, dy: 6, face: index % 2 ? -1 : 1, alpha: index ? 0.72 : 0.9 })) played = true;
        });
        return played;
    }

    eventAt(id, event) {
        const cell = event.footprint?.center || event.landingCell || event.targetCells?.[0];
        return this.events[id]?.call(this, event, cell) === true;
    }

    claim(gem, event, now) {
        if (!ids.has(gem.id) || gem.id === 98 || !this.enabled() || now < event.at) return false;
        const scene = this.deps.packScene();
        if (scene !== this.scene) {
            this.scene = scene;
            this.shieldToken = null;
        }
        if (!this.claimed.has(event)) this.claimed.set(event, this.ready() && this.eventAt(gem.id, event));
        return this.claimed.get(event) === true;
    }

    kiMuzzle(point, face) {
        return this.ready() && this.paint('kiRing', point, this.deps.stageSkillVfx.now(), 265, {
            layer: 'top', dx: point.dx, dy: point.dy, face, scale: 1.55, flat: 1.46, alpha: 0.92, expand: 0.26
        });
    }
}
