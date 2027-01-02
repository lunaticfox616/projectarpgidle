/** 옆에서 보는 무대의 주인공 (data/stage-characters.js, data/stage-view.js; 2026-10-20 사용자가 모션 공방으로 만든 6직업 × 7무기 모션).
 * 동작마다 가로 한 줄 시트(칸 w × h, 칸 안의 발 기준점 ax, ay, 오른쪽을 보는 그림)를 쓰고 왼쪽은 좌우로 뒤집는다. 위아래(깊이)로 움직일 때는
 * 마지막에 보던 좌우를 그대로 본다. 공격 그림은 타격 프레임이 실제 타격 순간(swing.impactAt)에 오도록 준비 구간을 줄여 맞춘다
 * (attackPose). 피격은 그림 없이 붉은 외곽선과 밀림이다(규격의 hit).
 * 그림은 지금 쓰는 직업 × 무기 묶음만 들고 있는다. 그리기만 하고 전투 상태는 바꾸지 않는다.
 */
import { classicFrame } from './classic-equipment-art.mjs';
import { equipmentArt } from '../common/equipment-art.mjs';
import { heldShape, equippedArt, drawEquippedArt, drawEquippedGlow } from './held-equipment-art.mjs';
import { lowerSleeve, offerFrame, offerPalm } from './parting-hand.mjs';
import { MOBILE_HERO_ART_DOT, scaleForStageArt } from '../common/stage-art-scale.mjs';
import { drawStageCenser, stageCenserArt, stageCenserSprite, drawStageWeapon, drawStageWeaponGlow, stageWeaponHead, stageWeaponShape, stageWeaponSprite, stageWeaponSpriteFiles, stageWeaponSpriteSpec, STAGE_WEAPON_SPRITE_DIR } from './stage-weapon-art.mjs';
import { stageWeaponAppearance } from './stage-weapon-appearance.mjs';
import { stageBowStringPull, stageCenserFrame, stageOrbGlow, stageVolleyStringPull, stageWeaponAlternates, stageWeaponPose, stageWeaponTrail } from './stage-weapon-motion.mjs';
import { drawStageWeaponTrail, STAGE_SWEEP_SPRITE_FILE } from './stage-weapon-trail.mjs';
import { HERO_SKIN_ART } from '../data/stage-hero-skins.mjs';

const MOBILE_WEAPON_DOT = 4;
const DEFAULT_MOBILE_GRIP = [3.5, -3.5];
const MOBILE_CLIP_MS = { idle: 1000 / 7.5, walk: 100, run: 1000 / 14 };
// 여섯 직업의 몸체가 프레임마다 들리는 위치를 따라 쥔 무기도 최대 한 도트 올린다.
const MOBILE_WEAPON_BOB = { idle: [0, 0, -1, -1, -1, 0, 0, 0], walk: [0, 0, -1, -1, 0, 0, -1, -1] };
const mobileClip = (classId, motion) => ({
    file: `${classId}/16px/${motion}.png`, frames: 8, w: 16, h: 16,
    ax: 7.5, ay: 15, ms: MOBILE_CLIP_MS[motion], dot: MOBILE_HERO_ART_DOT,
    weaponBob: motion === 'idle' ? MOBILE_WEAPON_BOB.idle : MOBILE_WEAPON_BOB.walk
});

/** 외치기 직전 한 도트 물러섰다가 발동 순간 앞으로 힘을 준다. */
const shoutBodyShift = (attack, now) => {
    if (now < attack.start) return 0;
    const age = now - Math.max(attack.start + 1, attack.impactAt);
    if (age < 0) return age >= -150 ? -1 : 0;
    return age < 110 ? 1 : 0;
};

const mobileWeaponGrip = (figure, y, clip) => {
    const dot = figure.scale * clip.dot;
    const [x, offsetY] = clip.grip ?? DEFAULT_MOBILE_GRIP;
    return { x: figure.axis + x * dot, y: y + offsetY * dot, dot };
};

class StageActors {
    constructor(deps) {
        this.deps = deps;
        this.DEATH = 'unarmed/death.png';
        this.FALLBACK_HEADROOM = 110;
        this.SILHOUETTE_LIMIT = 48;
        this.images = new Map();
        this.lists = new WeakMap();
        this.silhouettes = new Map();
        this.headrooms = new Map();
        this.mobileSets = new WeakMap();
        this.kept = '';
        this.body = null;
        this.facingLeft = false;
        this.POSE_TRAIL_MS = 600;
        this.poseTrail = [];
        this.chain = { start: -1, index: -1 };
        this.weaponChain = null;
        this.volleyRenderFrame = null;
        this.hits = { at: -Infinity, chained: false };
        this.table = () => (typeof this.deps.STAGE_CHARACTERS === 'object' ? this.deps.STAGE_CHARACTERS : null);
        this.sheetUrl = file => this.table().path + file + (this.table().version ? `?v=${this.table().version}` : '');
        this.rise = null;
        this.riseClips = new Map();
        this.afterKickoff = (set, state) => (state.attack.kickoff && set.move
            ? { ...state, attack: { ...state.attack, start: state.attack.start + this.kickoffMs(state.attack) } } : state);
        this.kickoffMs = attack => Math.min(this.deps.STAGE_VIEW.kickoffMs, (attack.impactAt - attack.start) * 0.5);
        this.lastPose = () => this.body;
        this.facing = () => (this.facingLeft ? -1 : 1);
        this.setRise = value => { this.rise = value; };
        this.preloadRise = classId => {
            if (this.table() && classId) this.image(this.deps.mobileArt ? mobileClip(classId, 'idle').file : this.riseClip(classId).file);
        };
        this.down = () => !!this.rise;
    }

    sum(list, from = 0, to = list.length) {
        let total = 0;
        for (let i = from; i < to; i++) total += list[i];
        return total;
    }

    frameAt(ms, elapsed, loop) {
        const total = this.sum(ms);
        let t = loop ? ((elapsed % total) + total) % total : Math.max(0, Math.min(total - 0.001, elapsed));
        for (let i = 0; i < ms.length; i++) {
            if (t < ms[i]) return i;
            t -= ms[i];
        }
        return ms.length - 1;
    }

    /**
     * Attack clip for one swing. Frames before the authored hit frame are compressed into the combat
     * windup (start → impactAt); the recoil after the hit plays at a gentler speed (clip.steady: at the clip's own speed, for frames
     * that still fire after the hit, the bow volley). Channels hold the hit.
     * @returns {?{frame:number, end:number}}
     */
    attackPose(clip, swing, now) {
        const hit = Math.max(1, Math.min(clip.frames - 1, clip.hitFrame || 1));
        const pre = this.sum(clip.ms, 0, hit), post = this.sum(clip.ms, hit);
        const windup = Math.max(1, swing.impactAt - swing.start);
        const speed = windup / pre, recover = clip.steady ? 1 : Math.max(0.55, Math.min(1, speed));
        const hold = Math.max(0, (swing.channelUntil || 0) - (swing.start + windup));
        const elapsed = now - swing.start, end = swing.start + windup + hold + post * recover;
        if (elapsed < 0 || now >= end) return null;
        if (elapsed >= windup && elapsed < windup + hold) return { frame: hit, end };
        const local = elapsed < windup ? elapsed / speed : pre + (elapsed - windup - hold) / recover;
        return { frame: this.frameAt(clip.ms, local, false), end };
    }

    setOf(classId, stance) {
        const data = this.table(), entry = data && data.classes[classId];
        const set = entry?.weapons[stance] || null;
        if (!set || !this.deps.mobileArt) return set;
        if (!this.mobileSets.has(set)) this.mobileSets.set(set, {
            ...set, idle: mobileClip(classId, 'idle'), walk: mobileClip(classId, 'walk'), run: mobileClip(classId, 'run')
        });
        return this.mobileSets.get(set);
    }

    /** 그 룬을 그 직업이 그 자세로 쓸 때의 동작(스킬룬 전달본의 동작 표, data/stage-skill-vfx.js motions): 'slam', 'flurry', 'cast2',
     * 'throw' 같은 동작 이름. 표에 없으면 null(그 자세의 기본 휘두름을 쓴다). */
    motionFor(skillName, classId, stance) {
        const own = this.deps.STAGE_VIEW.runeStanceMotions[skillName]?.[stance];
        if (own) return own;
        const gem = typeof this.deps.stageSkillKit === 'object' && typeof this.deps.STAGE_SKILL_VFX === 'object' ? this.deps.stageSkillKit.gemOf(skillName) : null;
        const row = gem && this.deps.STAGE_SKILL_VFX.motions[gem.id];
        return (row && row[classId] && row[classId][stance]) || null;
    }

    /** 그 직업과 자세의 그 동작(data/stage-characters.js의 칸, 장, 시간, lift). 없으면 null. */
    clipOf(classId, stance, motion) {
        const set = this.setOf(classId, stance);
        return (set && motion && set[motion]) || null;
    }

    /** 그 시트(js/canvas-stage-pictures.js의 그림 한 장): 메인 스레드 밖에서 미리 풀어 두므로 그 동작을 처음 그릴 때 멈추지 않는다.
     * ready가 참이면 source를 그릴 수 있다. 지금 직업과 자세의 시트만 열어 두고 나머지는 닫는다(retain). */
    image(file) {
        let img = this.images.get(file);
        if (!img) {
            img = this.deps.stagePictures.openPicture(this.sheetUrl(file));
            this.images.set(file, img);
        }
        return img;
    }

    /** Lets go of every sheet outside the set in use (and the class's shared death sheet). */
    retain(classId, stance) {
        const prefix = `${classId}/${stance}/`, death = `${classId}/${this.DEATH}`;
        if (this.kept === prefix) return;
        this.kept = prefix;
        this.weaponChain = null;
        for (const [file, img] of this.images) {
            if (file.startsWith(prefix) || file.startsWith(`${classId}/16px/`) || file.startsWith(STAGE_WEAPON_SPRITE_DIR) || file === death) continue;
            this.deps.stagePictures.closePicture(img);
            this.images.delete(file);
        }
        this.silhouettes.clear();
    }

    /** 16px판은 대기 그림이 먼저 오면 그릴 수 있다. 전투 시트는 타이밍과 이펙트 좌표만 읽는다. */
    isReady(classId, stance) {
        const set = this.setOf(classId, stance);
        if (!set) return false;
        this.weaponPicture(stance);
        this.retain(classId, stance);
        if (this.deps.mobileArt) {
            this.image(set.walk.file);
            this.image(set.run.file);
            if (stageWeaponAlternates(stance)) this.image(STAGE_SWEEP_SPRITE_FILE);
            return this.image(set.idle.file).ready;
        }
        Object.values(set).forEach(clip => this.image(clip.file));
        return [set.idle, set.walk, set.attack || set.throw].every(clip => clip && this.image(clip.file).ready);
    }

    /** The stance a class shows for the weapon it wears: its category through SKILL_RUNE_STANCE_BY_CATEGORY (data/skills.js, the same
     * table the rune weapon rules read), no weapon is bare hands. mode: a stance id forces that stance (test panel). */
    stanceFor(item, mode) {
        if (this.deps.STAGE_VIEW.stances.includes(mode)) return mode;
        const category = this.deps.getWeaponCategoryId(item);
        return (category && this.deps.SKILL_RUNE_STANCE_BY_CATEGORY[category]) || 'unarmed';
    }

    msOf(clip) {
        let list = this.lists.get(clip);
        if (!list) {
            list = Array.isArray(clip.ms) ? clip.ms : Array(clip.frames).fill(clip.ms);
            this.lists.set(clip, list);
        }
        return list;
    }

    hasMotion(clip) {
        return !!clip && (this.deps.mobileArt || this.image(clip.file).ready);
    }

    /** Clip ids of one kind in order: 'attack' → attack, attack2, attack3 … */
    variants(set, base) {
        return Object.keys(set).filter(id => id.replace(/\d+$/, '') === base && this.hasMotion(set[id]))
            .sort((a, b) => (Number(a.slice(base.length)) || 1) - (Number(b.slice(base.length)) || 1));
    }

    /** The clips a swing without its own motion may play: spells cast, a thrown flask throws, the rest attack (a flask has no attack:
     * it throws). A quick windup keeps to the short clips. */
    swingPool(set, state) {
        const kind = state.spell ? 'cast' : (state.throwsWeapon ? 'throw' : 'attack');
        const pool = [kind, 'attack', 'throw'].map(base => this.variants(set, base)).find(list => list.length) || [];
        const quick = state.attack.impactAt - state.attack.start < this.deps.STAGE_VIEW.shortWindupMs;
        const short = pool.filter(id => set[id].frames <= this.deps.STAGE_VIEW.shortClipFrames);
        return quick && short.length ? short : pool;
    }

    /** Each new swing takes the next clip of the pool (공격 → 공격2 → …), so a row of attacks reads as a combo. After a pause
     * (STAGE_VIEW.comboResetMs) the combo starts again from its first swing, which begins from the ready pose. */
    swingClip(set, state) {
        if (state.attack.start !== this.chain.start) {
            const paused = !(state.attack.start - this.chain.start < this.deps.STAGE_VIEW.comboResetMs);
            this.chain = { start: state.attack.start, index: paused ? 0 : this.chain.index + 1 };
        }
        const own = this.ownMotion(set, state);
        if (own) return own;
        const pool = this.swingPool(set, state);
        return pool.length ? pool[this.chain.index % pool.length] : null;
    }

    /** 그 룬에 정해진 동작(state.motion, motionFor): 그 시트가 와 있을 때. */
    ownMotion(set, state) {
        return state.motion && this.hasMotion(set[state.motion]) ? state.motion : null;
    }

    riseClip(classId) {
        if (!this.riseClips.has(classId)) {
            const { w, h, ax, ay } = this.setOf(classId, 'unarmed').death;
            this.riseClips.set(classId, Object.freeze({ file: `${classId}/${this.deps.STAGE_HERO_RISE.file}`, frames: this.deps.STAGE_HERO_RISE.ms.length, ms: this.deps.STAGE_HERO_RISE.ms, w, h, ax, ay }));
        }
        return this.riseClips.get(classId);
    }

    risePose(classId, now) {
        if (!this.rise) return null;
        const clip = this.riseClip(classId);
        if (!this.hasMotion(clip)) return null;
        return { clip, frame: this.rise.start === null ? 0 : this.frameAt(clip.ms, Math.max(0, now - this.rise.start), false) };
    }

    downPose(classId, state) {
        if (!Number.isFinite(state.downProgress)) return null;
        const clip = this.setOf(classId, 'unarmed').death;
        if (!this.hasMotion(clip)) return null;
        return { clip, frame: Math.min(clip.frames - 1, Math.floor(state.downProgress * clip.frames)) };
    }

    swingPose(set, state, now) {
        if (!state.attack || state.moving) return null;
        return this.kickoffPose(set, state, now) || this.strikePose(set, this.afterKickoff(set, state), now);
    }

    /** 휘두름의 칸과 장. 활 연타사격(연발 사격의 나눠 쏘기, 2026-10-20 v42)은 첫 사격을 발사 순간에 맞추고 나머지 사격은 그림의 시간대로
     * (js/combat-grid.js volley와 같은 때), 다른 동작은 마지막 타격 장을 타격 순간에 맞춘다. */
    strikePose(set, state, now) {
        const id = this.swingClip(set, state);
        if (!id) return null;
        const clip = set[id], volley = id === 'volley' && !!clip.hit, hit = this.strikeFrame(clip, state.attack, volley);
        const pose = this.attackPose({ frames: clip.frames, ms: this.msOf(clip), hitFrame: hit, steady: volley }, state.attack, now);
        return pose ? { clip, frame: pose.frame } : null;
    }

    /** 타격 순간에 올 장: 그 시전이 정한 장(파문심판은 향로가 바닥에 닿는 장), 아니면 동작의 마지막 타격 장(연타사격은 첫 장), 그것도 없으면 끝 장. */
    strikeFrame(clip, attack, volley) {
        if (Number.isInteger(attack.contactFrame)) return attack.contactFrame;
        return clip.hit ? clip.hit[volley ? 0 : clip.hit.length - 1] : clip.frames - 1;
    }

    kickoffPose(set, state, now) {
        const clip = state.attack.kickoff ? set.move : null;
        if (!this.hasMotion(clip) || now - state.attack.start >= this.kickoffMs(state.attack)) return null;
        const lead = this.kickoffMs(state.attack), push = clip.hit ? clip.hit[0] : clip.frames - 1;
        const pose = this.attackPose({ frames: clip.frames, ms: this.msOf(clip), hitFrame: push }, { start: state.attack.start, impactAt: state.attack.start + lead * 0.8 }, now);
        return pose ? { clip, frame: pose.frame } : null;
    }

    movePose(set, state, now) {
        if (!state.moving) return null;
        const rules = this.table().move, rate = Math.max(rules.rateMin, Math.min(rules.rateMax, Number(state.moveRate) || 1));
        const clip = this.walkClip(set, state.running);
        return { clip, frame: this.frameAt(this.msOf(clip), now * rate, true) };
    }

    walkClip(set, running) {
        if (!this.deps.mobileArt) return set.walk;
        if (running && this.image(set.run.file).ready) return set.run;
        return this.image(set.walk.file).ready ? set.walk : set.idle;
    }

    pickPose(set, state, now) {
        return this.downPose(state.classId, state) || this.swingPose(set, state, now) || this.movePose(set, state, now)
            || { clip: set.idle, frame: this.frameAt(this.msOf(set.idle), now, true) };
    }

    /** The look of a hit at `now`: the outline colour, how far back the figure sits, and whether its frame holds.
     * A hit within comboMs of the one before keeps the dark outline on instead of flashing again. null: nothing to show. */
    hitLook(state, now) {
        const rules = this.table().hit, at = state.hurtAt;
        if (!Number.isFinite(at)) return null;
        if (at !== this.hits.at) this.hits = { at, chained: at - this.hits.at < rules.comboMs };
        let age = now - at;
        if (age < 0) return null;
        if (this.hits.chained) return age < rules.comboMs ? { outline: rules.steps[1].outline, back: 0, hold: false } : null;
        for (const step of rules.steps) {
            if (age < step.ms) return step;
            age -= step.ms;
        }
        return null;
    }

    /** One frame of a clip's sheet painted one colour (the hit outline), most recent SILHOUETTE_LIMIT kept. */
    silhouette(img, clip, frame, colour) {
        const key = `${img.url}|${frame}|${colour}`;
        let canvas = this.silhouettes.get(key);
        if (canvas) return canvas;
        canvas = this.deps.document.createElement('canvas');
        canvas.width = clip.w;
        canvas.height = clip.h;
        const c = canvas.getContext('2d');
        c.drawImage(img.source, frame * clip.w, 0, clip.w, clip.h, 0, 0, clip.w, clip.h);
        c.globalCompositeOperation = 'source-in';
        c.fillStyle = colour;
        c.fillRect(0, 0, clip.w, clip.h);
        this.silhouettes.set(key, canvas);
        if (this.silhouettes.size > this.SILHOUETTE_LIMIT) this.silhouettes.delete(this.silhouettes.keys().next().value);
        return canvas;
    }

    /** Dots from the feet line to the top of the head in the standing frame, measured once per set. */
    headroom(clip) {
        const img = this.image(clip.file);
        if (this.headrooms.has(img.url)) return this.headrooms.get(img.url);
        if (!img.ready) return this.FALLBACK_HEADROOM;
        const canvas = this.deps.document.createElement('canvas');
        canvas.width = clip.w;
        canvas.height = clip.h;
        const c = canvas.getContext('2d', { willReadFrequently: true });
        c.drawImage(img.source, 0, 0, clip.w, clip.h, 0, 0, clip.w, clip.h);
        const alpha = c.getImageData(0, 0, clip.w, clip.h).data;
        let first = 3;
        while (first < alpha.length && alpha[first] < 128) first += 4;
        const top = first < alpha.length ? Math.floor((first - 3) / 4 / clip.w) : clip.ay - this.FALLBACK_HEADROOM;
        this.headrooms.set(img.url, clip.ay - top);
        return this.headrooms.get(img.url);
    }

    heightOfStanding(clip, scale) {
        return this.headroom(clip) * scale * (clip.dot || 1);
    }

    /** Screen px per art px for a cell width. Any scale: js/canvas-stage-dots.js keeps the dots even where a dot is not a whole
     * number of canvas pixels. */
    scaleFor(tile) {
        return scaleForStageArt(tile, this.deps.STAGE_VIEW.heroTile);
    }

    /** Left and right follow the pose; up and down keep the side the figure faced last. */
    turn(direction) {
        if (direction === 'west') this.facingLeft = true;
        else if (direction === 'east') this.facingLeft = false;
        return this.facingLeft;
    }

    /** 발밑 그림자: 도트로 찍는 납작한 타원(js/canvas-stage-rings.js). */
    drawShadow(ctx, x, y, scale, alpha) {
        this.deps.stageRings.shadow(ctx, { x, y, dot: scale }, 15, alpha * 1.5);
    }

    /** One cell of a clip (frame index along its strip; a silhouette canvas is frame 0) with its top-left corner at dest. */
    blit(ctx, source, clip, frame, dest) {
        this.deps.stageDots.blit(ctx, source, { x: frame * clip.w, y: 0, w: clip.w, h: clip.h }, { x: Math.round(dest.x), y: Math.round(dest.y), scale: dest.scale });
    }

    /** 시전 오라(js/canvas-stage-skill-sigil.js): 주문을 쓰는 예비 동작 동안 몸의 테두리에 속성 색이 돈다. 바깥 두 도트는 옅게, 안쪽 한 도트는 또렷하게.
     * 사역룬 가호가 걸리는 순간에도 같은 테두리가 돈다(js/canvas-stage-blessing.js). */
    drawAura(ctx, img, pose, dest) {
        const colour = (typeof this.deps.stageSkillSigil === 'object' ? this.deps.stageSkillSigil.aura() : null) || (typeof this.deps.stageBlessing === 'object' ? this.deps.stageBlessing.aura() : null) || (typeof this.deps.stageSkillPolish === 'object' ? this.deps.stageSkillPolish.forgeAura() : null);
        if (!colour) return;
        const rim = this.silhouette(img, pose.clip, pose.frame, colour), alpha = ctx.globalAlpha;
        ctx.globalAlpha = alpha * 0.45;
        for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, 2], [-2, 2], [2, -2]]) this.blit(ctx, rim, pose.clip, 0, { ...dest, x: dest.x + dx * dest.scale, y: dest.y + dy * dest.scale });
        ctx.globalAlpha = alpha;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.blit(ctx, rim, pose.clip, 0, { ...dest, x: dest.x + dx * dest.scale, y: dest.y + dy * dest.scale });
    }

    drawOutline(ctx, img, pose, dest, look) {
        if (!look || !look.outline) return;
        const rim = this.silhouette(img, pose.clip, pose.frame, look.outline), step = this.table().hit.outlinePx * dest.scale;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.blit(ctx, rim, pose.clip, 0, { ...dest, x: dest.x + dx * step, y: dest.y + dy * step });
    }

    /** The frame a hit holds for its first moment: the pose drawn last frame. */
    heldPose(look, state) {
        if (!look?.hold || !this.body) return null;
        if (this.deps.mobileArt && (this.body.classId !== state.classId || this.body.stance !== state.stance)) return null;
        return this.body.pose;
    }

    /** Which way the figure looks this frame: where it walks, else where it swings, else where it faced. */
    poseDirection(state) {
        if (state.moving) return state.moveDirection;
        return (state.attack && state.attack.direction) || state.facing;
    }

    /** Where the figure lands: its scale, the side it faces and the mirror axis. A hit sets it back a little, away from where it faces. */
    placeFigure(x, y, state, look) {
        const scale = this.scaleFor(state.tile), left = this.turn(this.poseDirection(state));
        const axis = x + (look ? look.back * scale * (left ? 1 : -1) : 0);
        return { scale, left, axis, alpha: Math.max(0, Math.min(1, state.alpha ?? 1)) };
    }

    /** The top-left corner of a clip's cell on screen: its feet anchor (ax, ay) on the figure's axis and feet line. */
    cellCorner(clip, axis, y, scale) {
        scale *= clip.dot || 1;
        return { x: axis - (clip.ax + 0.5) * scale, y: y - clip.ay * scale, scale };
    }

    // The classic sheet reads the inventory art; the 16px actor holds a separate sprite.
    weaponPicture(stance) {
        const item = this.deps.equippedWeapon;
        const url = item && this.stanceFor(item) === stance
            ? equipmentArt(this.deps.equipmentGrid, item, this.deps.getWeaponBaseId(item)) : '';
        if (url === this.equippedUrl) return;
        this.equippedUrl = url;
        if (this.deps.mobileArt) {
            this.heldArt = url ? equippedArt(this.deps.document, url, stance) : null;
            return;
        }
        if (this.equippedPicture) this.deps.stagePictures.closePicture(this.equippedPicture);
        this.equippedPicture = url ? this.deps.stagePictures.openPicture(url) : null;
    }

    equippedShape(appearance) {
        return heldShape(appearance.stance,this.equippedUrl,stageWeaponShape(appearance));
    }

    mobileWeaponSprite(appearance, shape, attack, now) {
        const spec = stageWeaponSpriteSpec(appearance);
        if (!spec) return null;
        const stillFile = STAGE_WEAPON_SPRITE_DIR + spec.file;
        if (shape === 'orb' && !this.images.has(stillFile)) {
            for (const file of stageWeaponSpriteFiles(appearance)) this.image(STAGE_WEAPON_SPRITE_DIR + file);
        }
        const still = stageWeaponSprite(this.deps.document, this.image(stillFile), spec);
        if (shape !== 'orb' || !attack) return still;
        const elapsed = now - Math.max(attack.start + 1, attack.impactAt);
        const frame = stageWeaponSpriteSpec(appearance, elapsed);
        if (frame === spec) return still;
        return stageWeaponSprite(this.deps.document, this.image(STAGE_WEAPON_SPRITE_DIR + frame.file), frame) || still;
    }

    mobileCenser(art, attack, now) {
        if (!art) return null;
        const idle = this.image(STAGE_WEAPON_SPRITE_DIR + art.idle);
        const swing = this.image(STAGE_WEAPON_SPRITE_DIR + art.attack);
        const { clip, frame } = stageCenserFrame(attack, now, art);
        return stageCenserSprite(clip === 'idle' ? idle : swing, art, clip, frame);
    }

    mobileWeaponArtwork(appearance, shape, art, attack, now) {
        const icon = this.heldArt;
        if (icon) return { icon, file:icon.url, sprite:icon };
        const censer = this.mobileCenser(art, attack, now);
        const sprite = censer ? null : this.mobileWeaponSprite(appearance, shape, attack, now);
        return { censer, sprite, file: (censer ?? sprite)?.file ?? null };
    }

    /** 함성의 타이밍은 몸과 룬에만 전달한다. 무기는 대기 자세로 돌아온다. */
    mobileWeaponAction(state, now, shape, baseKey) {
        if (state.motion === 'shout') {
            this.weaponChain = null;
            return { attack: null, view: {} };
        }
        return { attack: state.attack, view: this.mobileWeaponView(state, now, shape, baseKey) };
    }

    /** 이어지는 휘두름만 직전 타격 자세를 준비 자세로 쓴다. 시뮬레이터는 탐색 가능한 타임라인을 넘긴다. */
    mobileWeaponView(state, now, shape, baseKey) {
        if (!stageWeaponAlternates(state.stance, shape)) return {};
        const fixedSlam = state.motion === 'slam';
        if (state.spell || fixedSlam) {
            this.weaponChain = null;
            return { fixedSlam };
        }
        if (Number.isInteger(state.weaponStrikeIndex)) return {
            strikeIndex: state.weaponStrikeIndex, followThrough: state.weaponFollowThrough, holdFinish: state.weaponHoldFinish
        };
        const key = `${state.stance}/${baseKey ?? ''}`;
        const hold = state.weaponCombat && !state.moving;
        return this.nextWeaponView(key, state.attack, now, hold);
    }

    nextWeaponView(key, attack, now, hold) {
        const previous = this.weaponChain?.key === key ? this.weaponChain : null;
        if (previous && !hold) previous.linked = false;
        if (!attack || now < attack.start) return this.weaponGapView(previous, now, hold);
        const current = previous?.start === attack.start ? previous : this.beginWeaponStrike(key, attack, hold, previous);
        return { strikeIndex: current.index, followThrough: current.linked && current.followThrough, holdFinish: current.linked };
    }

    weaponGapView(previous, now, hold) {
        if (hold && previous?.linked && now >= previous.impactAt) return { strikeIndex: previous.index, holdFinish: true };
        return {};
    }

    beginWeaponStrike(key, attack, hold, previous) {
        const followThrough = !!(hold && previous?.linked && attack.start >= previous.impactAt);
        this.weaponChain = {
            key, index: followThrough ? 1 - previous.index : 0, start: attack.start,
            impactAt: Math.max(attack.start + 1, attack.impactAt), linked: hold, followThrough
        };
        return this.weaponChain;
    }

    mobileWeaponStringPull({ volleyLaunches, shape, sprite, attack, now }) {
        if (volleyLaunches && sprite?.bowstring) return this.volleyStringPull(volleyLaunches, now);
        this.volleyRenderFrame = null;
        return (shape === 'bow' || sprite?.string) && !sprite?.bowstring?.preserveOutline ? stageBowStringPull(attack, now) : 0;
    }

    volleyStringPull(launches, now) {
        // Tint and occlusion may draw the figure again at the same visual time.
        if (this.volleyRenderFrame?.now !== now) this.volleyRenderFrame = { now, before: this.body?.now };
        return stageVolleyStringPull(launches, now, this.volleyRenderFrame.before);
    }

    mobileWeaponPose({ figure, y, stance, bodyPose, shaftEnd }, attack, now, shape, view) {
        // Keep the hand and body at their original scale. Both bottle shapes orbit this grip.
        const dot = figure.scale * MOBILE_WEAPON_DOT * (stance === 'flask' ? 0.5 : 1);
        const grip = mobileWeaponGrip(figure, y, bodyPose.clip);
        const bob = bodyPose.clip.weaponBob[bodyPose.frame] * grip.dot;
        const groundY = shaftEnd === undefined ? undefined : (y - grip.y - bob) / dot - shaftEnd;
        const motion = stageWeaponPose(stance, attack, now, shape, { ...view, facingLeft: figure.left, groundY });
        if (!motion) return null;
        // A suspended censer hangs below the grip, then swings out towards the target.
        if (this.heldArt?.chain) motion.angle = -Math.PI - motion.angle;
        const anchorY = motion.carried || groundY !== undefined ? grip.y + bob : grip.y;
        return { pose: { ...motion, x: grip.x + motion.x * dot, y: anchorY + motion.y * dot }, grip, dot };
    }

    mobileWeaponTrail({ stance, y, grip, dot }, attack, now, shape, view) {
        const trail = stageWeaponTrail(stance, attack, now, shape, view);
        if (!trail) return null;
        return { ...trail, x: grip.x + trail.x * dot, y: trail.shape === 'plant' ? y : grip.y + trail.y * dot };
    }

    canHoldWeapon(state) {
        return this.deps.mobileArt && state.stance !== 'unarmed' && !this.rise && !Number.isFinite(state.downProgress);
    }

    /** 손은 발 기준 16px 좌표에 둔다. 무기 앞뒤 순서는 몸의 좌우 반전과 함께 적용된다. */
    mobileWeapon(figure, y, state, now, bodyPose) {
        if (!this.canHoldWeapon(state)) {
            this.weaponChain = null;
            return null;
        }
        const item = this.deps.equippedWeapon;
        const appearance = stageWeaponAppearance(item, state.stance, this.deps.getWeaponBaseId(item));
        const shape = this.equippedShape(appearance);
        const art = stageCenserArt(appearance);
        const shaftEnd = art?.shaftEnd === undefined ? undefined : this.heldArt?.shaftEnd ?? art.shaftEnd;
        const stance = state.stance;
        const motionShape = shaftEnd === undefined ? shape : 'censerPlant';
        const { attack, view } = this.mobileWeaponAction(state, now, motionShape, appearance.baseKey);
        const position = this.mobileWeaponPose({ figure, y, stance, bodyPose, shaftEnd }, attack, now, motionShape, view);
        if (!position) return null;
        const { pose, grip, dot } = position;
        const artwork = this.mobileWeaponArtwork(appearance, shape, art, attack, now);
        const glow = shape === 'orb' ? stageOrbGlow(attack, now) : 0;
        const stringPull = this.mobileWeaponStringPull({ volleyLaunches: state.volleyLaunches, shape, sprite: artwork.sprite, attack, now });
        const trail = state.heldWeaponTrail === false ? null : this.mobileWeaponTrail({ stance, y, grip, dot }, attack, now, motionShape, view);
        return { appearance, pose: { ...pose, glow, stringPull }, dot, ...artwork, trail };
    }

    mobileBodyPose(set, pose, state, now) {
        if (!this.deps.mobileArt) return pose;
        if (state.motion === 'shout' && state.attack && !state.moving && !this.rise && !Number.isFinite(state.downProgress)) {
            return { clip: set.idle, frame: 0, shift: shoutBodyShift(state.attack, now) };
        }
        return pose.clip.dot ? pose : { clip: set.idle, frame: 0 };
    }

    skinBodyPose(pose, state, now) {
        if (!this.deps.mobileArt || !Object.hasOwn(HERO_SKIN_ART, state.skinId)) return pose;
        const { clips } = HERO_SKIN_ART[state.skinId];
        const { idle } = clips;
        if (!this.image(idle.file).ready) return pose;
        const next = this.skinFrame(clips, state, now);
        const body = this.image(next.clip.file).ready ? next : { clip: idle, frame: 0 };
        return { ...pose, ...body, standingClip: idle, skinId: state.skinId };
    }

    skinFrame(clips, state, now) {
        const { idle, walk, run, attack } = clips;
        if (this.rise || Number.isFinite(state.downProgress)) return { clip: idle, frame: 0 };
        if (state.moving) {
            const clip = state.running ? run : walk;
            return { clip, frame: this.frameAt(this.msOf(clip), now * (state.moveRate || 1), true) };
        }
        const strike = attack && state.attack && state.motion !== 'shout'
            ? this.attackPose({ ...attack, ms: this.msOf(attack) }, state.attack, now) : null;
        return strike ? { clip: attack, frame: strike.frame } : { clip: idle, frame: this.frameAt(this.msOf(idle), now, true) };
    }

    /** 16px 쓰러짐과 기상은 대기 몸체를 발 기준으로 눕히고 일으킨다. */
    mobileBodyTilt(pose, state) {
        if (!this.deps.mobileArt) return 0;
        if (Number.isFinite(state.downProgress)) return Math.min(1, state.downProgress * 4) * Math.PI / 2;
        if (this.rise && !pose.clip.dot) return (1 - pose.frame / Math.max(1, pose.clip.frames - 1)) * Math.PI / 2;
        return 0;
    }

    drawWeaponTrail(ctx, { trail, dot }) {
        const sheet = trail.shape === 'sweep' ? this.image(STAGE_SWEEP_SPRITE_FILE) : null;
        drawStageWeaponTrail(ctx, trail, dot, sheet);
    }

    drawHeldWeapon(ctx, weapon) {
        if (weapon.icon) drawEquippedArt(ctx, weapon);
        else if (weapon.censer) drawStageCenser(ctx, weapon.pose, weapon.dot, weapon.censer);
        else drawStageWeapon(ctx, weapon.appearance, weapon.pose, weapon.dot, weapon.sprite);
    }

    partingPose(set, state) {
        const since = state.reachMs;
        if (since === undefined || this.rise || Number.isFinite(state.downProgress)) return;
        if (this.deps.mobileArt) {
            const handStep = since < 1260 ? 0 : since < 1470 ? 1 : since < 1720 ? 2 : 3;
            return { clip: set.idle, frame: 0, handStep, sleeve: state.classId };
        }
        const clip = this.setOf(state.classId, 'unarmed').raise;
        if (!this.hasMotion(clip)) return;
        return { clip, frame: offerFrame(state.classId, since), sleeve: state.classId, palm: since >= 1720 };
    }

    partingSheet(pose) {
        const sheet = this.image(pose.clip.file);
        if (!pose.palm || !sheet.ready) return sheet;
        if (this.openHand?.sleeve !== pose.sleeve) this.openHand = lowerSleeve(this.deps.document, sheet.source, pose);
        pose.clip = { ...pose.clip, w: this.openHand.source.width, frames: 1 };
        pose.frame = 0;
        return this.openHand;
    }

    drawFigureLayers(ctx, view) {
        const { bodyPose, sheet, tilt, figure, y, look, weapon } = view;
        ctx.save();
        if (figure.left) { ctx.translate(figure.axis * 2, 0); ctx.scale(-1, 1); }
        ctx.globalAlpha = figure.alpha;
        if (weapon?.trail) this.drawWeaponTrail(ctx, weapon);
        if (weapon?.pose.glow) this.weaponLight(ctx,weapon);
        if (tilt) { ctx.translate(figure.axis, y); ctx.rotate(-tilt); ctx.translate(-figure.axis, -y); }
        const bodyX = figure.axis + (bodyPose.shift || 0) * (bodyPose.clip.dot || MOBILE_HERO_ART_DOT) * figure.scale;
        this.drawBody(ctx, sheet, { pose: bodyPose, look, dest: this.cellCorner(bodyPose.clip, bodyX, y, figure.scale) });
        offerPalm(ctx, figure, y, bodyPose);
        if (weapon) this.drawHeldWeapon(ctx, weapon);
        ctx.restore();
    }

    weaponLight(ctx, weapon) {
        if (weapon.icon) drawEquippedGlow(ctx,weapon);
        else drawStageWeaponGlow(ctx,weapon.pose,weapon.dot,weapon.sprite);
    }

    weaponHead(weapon, figure, y) {
        if (!weapon) return null;
        const dot = weapon.dot * (weapon.icon?.scale ?? weapon.censer?.scale ?? 1);
        const head = stageWeaponHead(weapon.appearance, weapon.pose, dot, weapon.icon ?? weapon.censer ?? weapon.sprite);
        return head && {
            x: (head.x - figure.axis) * (figure.left ? -1 : 1) / figure.scale,
            y: (head.y - y) / figure.scale, rear: weapon.pose.behind
        };
    }

    /** 몸: 시전 오라나 맞았을 때의 테, 그 위에 그 동작의 칸. 시트가 아직 오지 않은 동작은 그 프레임을 건너뛴다. */
    drawBody(ctx, sheet, o) {
        if (!sheet.ready) return;
        if (!o.look || !o.look.outline) this.drawAura(ctx, sheet, o.pose, o.dest);
        this.drawOutline(ctx, sheet, o.pose, o.dest, o.look);
        const frame = this.deps.mobileArt ? null : classicFrame(this.deps.document, this.equippedPicture, sheet, o.pose);
        this.blit(ctx, frame || sheet.source, o.pose.clip, frame ? 0 : o.pose.frame, o.dest);
    }

    /**
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} x feet x (CSS px)
     * @param {number} y feet y (CSS px)
     * @param {{classId:string, skinId?:string, stance:string, tile:number, facing:string, moving?:boolean, moveRate?:number, moveDirection?:string,
     *   attack?:?object, spell?:boolean, throwsWeapon?:boolean, motion?:?string, hurtAt?:?number, downProgress?:?number,
     *   alpha?:number, reachMs?:number, running?:boolean, weaponCombat?:boolean, weaponStrikeIndex?:number,
     *   weaponFollowThrough?:boolean, weaponHoldFinish?:boolean, volleyLaunches?:?import('./stage-weapon-motion.mjs').VolleyLaunches}} state (motion: 그 룬의 동작 이름, motionFor)
     * @param {number} now visual clock
     * @returns {boolean} false when the set is not ready (the caller falls back to the other sprite sets)
     */
    drawStageHero(ctx, x, y, state, now) {
        const set = this.setOf(state.classId, state.stance);
        if (!set || !this.isReady(state.classId, state.stance)) return false;
        const look = this.hitLook(state, now), pose = this.risePose(state.classId, now) || this.heldPose(look, state) || this.pickPose(set, state, now);
        const figure = this.placeFigure(x, y, state, look);
        const offer = this.partingPose(set, state);
        const bodyPose = this.skinBodyPose(offer || this.mobileBodyPose(set, pose, state, now), state, now);
        const weapon = offer ? null : this.mobileWeapon(figure, y, state, now, bodyPose);
        const sheet = this.partingSheet(bodyPose), tilt = this.mobileBodyTilt(pose, state);
        ctx.save();
        this.drawShadow(ctx, x, y, figure.scale, 0.28 * figure.alpha);
        this.drawFigureLayers(ctx, { bodyPose, sheet, tilt, figure, y, look, weapon });
        ctx.restore();
        this.body = { now, pose, bodyPose, sheet, left: figure.left, classId: state.classId, stance: state.stance, skinId: bodyPose.skinId,
            headY: y - this.heightOfStanding(bodyPose.standingClip ?? set.idle, figure.scale) * Math.cos(tilt),
            weaponHead: this.weaponHead(weapon, figure, y), weaponFile: weapon?.file ?? null };
        this.keepPose(this.body);
        return true;
    }

    /** 그린 자세를 자취에 남기고 오래된 것을 걷는다. 시계가 되돌아가면(다른 판) 자취를 비운다. */
    keepPose(drawn) {
        const last = this.poseTrail[this.poseTrail.length - 1];
        if (last && (drawn.now < last.now || (this.deps.mobileArt && (drawn.classId !== last.classId || drawn.skinId !== last.skinId)))) this.poseTrail.length = 0;
        this.poseTrail.push(drawn);
        while (drawn.now - this.poseTrail[0].now > this.POSE_TRAIL_MS) this.poseTrail.shift();
    }

    /** agoMs 전에 그린 자세: 그때나 그 바로 앞에 그린 것, 자취가 그보다 짧으면 가장 오래된 것. */
    poseAgo(agoMs) {
        const at = this.body.now - agoMs;
        let found = this.poseTrail[0] || this.body;
        for (const drawn of this.poseTrail) {
            if (drawn.now > at) break;
            found = drawn;
        }
        return found;
    }

    /** CSS y of the top of the head drawn this frame (overhead bars sit above it), or null when the stage hero was not drawn. */
    headY(now) { return this.body && this.body.now === now ? this.body.headY : null; }

    /** 지난 프레임에 그린 자세를 한 색으로(전도성 난격이 떠난 자리의 잔상, js/canvas-stage-skill-casts.js). 아직 그린 적이 없으면 null.
     * agoMs를 주면 그만큼 앞에 그린 자세(0.6초까지, 이중 발동의 잔상이 앞 발동의 타격 자세를 쓴다: js/canvas-stage-skill-rules.js).
     * 돌려준 함수(ctx, dot, alpha)는 붓의 원점에 발을 두고 그때 보던 쪽을 보며 빛을 더해 그린다. */
    afterimage(colour, agoMs = 0) {
        const drawn = this.body && this.poseAgo(agoMs);
        if (!drawn || !drawn.sheet || !drawn.sheet.ready) return null;
        const { clip, frame } = drawn.bodyPose, rim = this.silhouette(drawn.sheet, clip, frame, colour), left = drawn.left;
        return (ctx, dot, alpha) => {
            ctx.save();
            if (left) ctx.scale(-1, 1);
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha *= Math.max(0, alpha);
            this.blit(ctx, rim, clip, 0, this.cellCorner(clip, 0, 0, dot));
            ctx.restore();
        };
    }
}

export function createStageActors(deps) {
    const instance = new StageActors(deps);
    // One independent pose trail per vignette. Never borrow the current hero's weapon or active combo.
    const samplePlayer = image => {
        const stagePictures = {
            openPicture(src) {
                const source = image(src);
                return { source, get ready() { return source.naturalWidth > 0; } };
            },
            closePicture() { /* Grid owns the shared HTML images. */ }
        };
        const player = new StageActors(Object.create(deps, {
            stagePictures:{value:stagePictures}, equippedWeapon:{value:null}, getWeaponBaseId:{value:()=>''}
        }));
        return player.drawStageHero.bind(player);
    };
    return { mobileArt: !!deps.mobileArt, samplePlayer, drawPlayer: instance.drawStageHero.bind(instance), headY: instance.headY.bind(instance), afterimage: instance.afterimage.bind(instance), pose: instance.lastPose, isReady: instance.isReady.bind(instance), stanceFor: instance.stanceFor.bind(instance), motionFor: instance.motionFor.bind(instance), clipOf: instance.clipOf.bind(instance), scaleFor: instance.scaleFor.bind(instance), facing: instance.facing, setRise: instance.setRise, preloadRise: instance.preloadRise, down: instance.down };
}
