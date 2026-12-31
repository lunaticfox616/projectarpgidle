import { JAR_IMPACT_MS } from './courier-jar.mjs';
import { clampNumber } from '../common/numbers.mjs';
import { elementContact, requiemContact } from './element-contact.mjs';
import { drawRemains } from './defeat-pixels.mjs';
import { drawBossVictoryCaption } from './boss-victory-caption.mjs';
import { isEncounterBoss } from '../common/boss-role.mjs';
import { castSound, swingDelay } from './skill-sound-cues.mjs';

const FIELD_SOUNDS = { sealed:'seal', nest:'hatch', ambush:'ambush', mirror:'mirror', forge:'forgeWake' };

// Authored pixel trajectories. The same launch vectors are reused for every corpse.
const SHARDS = [[-31,21], [21,34], [-15,43], [38,18], [-44,10], [8,42], [-25,29], [30,26], [-8,36], [43,12]];
const SHARDS_PER_FRAME = 48;

/** Render-local cache and read-only scene ports; no combat rules or saved state. */
class CombatFeedbackRenderer {
    constructor(deps) {
        this.deps = deps;
        this.active = true;
        for (const name of ["advanceClock","begin","observe","hitSound","weaponSound","areaSound","physicalSound","fireSound","coldSound","lightSound","chaosSound","skillSound","swingSound","eventSound","deathNotice","contactStyle","contact","chips","death","object","screen"]) this[name] = this[name].bind(this);
        this.epoch = -1;
        this.sceneState = null;
        this.lastNow = 0;
        this.notice = null;
        this.bursts = new Set();
        this.contacts = 0; this.requiems = 0;
        this.fragments = 0;
        this.shardsLeft = SHARDS_PER_FRAME;
        this.reduced = () => this.deps.reducedEffects();
        this.elementSounds = {fire: this.fireSound, cold: this.coldSound, light: this.lightSound, chaos: this.chaosSound};
        this.flaskGlass = name => this.deps.SKILL_RUNE_FAMILY[name] === 'flask' && name !== '빈 플라스크';
        this.eventCues = {
        hit: this.hitSound,
        bellToll: fx => this.deps.playUiFeedbackSound(fx.fieldSound || 'bellToll'),
        playerMobility: fx => {
            if (!castSound(fx.skillName, this.deps.SKILL_DB[fx.skillName])) this.deps.playUiFeedbackSound('dash');
        },
        statusText: fx => { if (fx.blocked) this.deps.playUiFeedbackSound('guard'); },
        phaseBreak: () => this.deps.playUiFeedbackSound('phaseBreak'),
        playerSwing: this.swingSound,
        playerHit: fx => { if (fx.damage > 0) this.deps.playUiFeedbackSound(fx.deflected ? 'guard' : 'playerHurt'); },
        enemySpawn: fx => { if (fx.boss && !fx.encounterBoss) this.deps.playUiFeedbackSound('bossEntrance'); },
        objectReward: fx => {
            if (!fx.silent) this.deps.playUiFeedbackSound(({pot:'potBreak',crate:'woodBreak',chest:'chestOpen',sealed:'chestOpen'})[fx.objectKind] || 'fieldReward');
        },
        levelUp: () => this.deps.playUiFeedbackSound('levelUp'),
        lootBurst: () => this.deps.playUiFeedbackSound('lootBurst'),
        fishCatch: fx => { if (!fx.background) this.deps.playUiFeedbackSound('fishCatch'); },
        bossEntrance: fx => {
            if (!fx.phaseChange && !fx.enemies?.every(isEncounterBoss)) this.deps.playUiFeedbackSound('bossEntrance');
        },
        observerCollapse: () => this.deps.playUiFeedbackSound('riftOpen'),
        playerReturnDepart: () => this.deps.playUiFeedbackSound('returnWarp')
    };
        this.onObject = event => this.objectReward(event.detail);
        this.onAlert = event => this.explorationAlert(event.detail);
        deps.events.addEventListener('project-idle:exploration-object', this.onObject);
        deps.events.addEventListener('project-idle:exploration-alert', this.onAlert);
    }

    /** Resume on the same timebase addBattleFx uses after a >250ms render gap.
         * Only the presentation clock changes; combat/rewards continue on combatTimeMs. */
    advanceClock(wallNow, cinematic = false) {
        const state = this.deps.battleVisualState, elapsed = wallNow - state.lastWallNow;
        const rawDeltaMs = state.lastWallNow > 0 ? clampNumber(elapsed, 0, 50) : 16;
        const continuous = Number.isFinite(state.visualNow) && state.visualNow > 0 && elapsed < 250;
        if (!continuous) { state.visualNow = wallNow; state.hitStopRemainingMs = 0; }
        state.lastWallNow = wallNow;
        if (cinematic) return { now: state.visualNow, rawDeltaMs, deltaMs: 0 };
        const remaining = Math.max(0, Number(state.hitStopRemainingMs) || 0);
        const frozen = Math.min(rawDeltaMs, remaining);
        state.hitStopRemainingMs = Math.max(0, remaining - frozen);
        // The stage director's slow motion (2026-11-19) scales what the hit stop left; 1 when no shot asks for it.
        const deltaMs = (rawDeltaMs - frozen) * clampNumber(Number(this.deps.timeScale(wallNow)), 0, 1);
        state.visualNow += deltaMs;
        return { now: state.visualNow, rawDeltaMs, deltaMs };
    }

    begin(now) {
        if (this.sceneState !== this.deps.battleVisualState || this.epoch !== this.deps.battleVisualState.lootEpoch || now < this.lastNow) {
            this.sceneState = this.deps.battleVisualState;
            this.epoch = this.deps.battleVisualState.lootEpoch;
            this.notice = null;
        }
        this.bursts.clear();
        this.lastNow = now; this.contacts = 0; this.requiems = 0; this.fragments = 0; this.shardsLeft = SHARDS_PER_FRAME;
        if (this.notice && now >= this.notice.start + this.notice.duration) this.notice = null;
    }

    /** Called only when the shared renderer consumes an unprocessed event. */
    observe(fx, now) {
        if (!this.active || now - fx.start > 500 || this.deps.background() || this.deps.hidden()) return;
        this.deps.stageSkillRules.repeat(fx, now); // 이중 발동, 이중 시전의 두 번째 발동 연출(js/canvas-stage-skill-rules.js)
        this.eventSound(fx, now);
        if (fx.type === 'enemyDeath') this.deathNotice(fx, now);
    }

    hitSound(fx) {
        if (fx.dot || !(fx.damage > 0)) return;
        if (fx.requiem) return this.deps.playUiFeedbackSound('bellToll', 1.12);
        const skill = this.deps.SKILL_DB[fx.skillName];
        if (castSound(fx.skillName, skill)) {
            if (fx.crit && !fx.stageIndex && !fx.repeatIndex) this.deps.playUiFeedbackSound('hitCritical');
            return;
        }
        if (this.dotOnSwing(skill)) return;
        this.deps.playUiFeedbackSound(fx.crit ? 'hitCritical' : this.skillSound(fx));
    }

    dotOnSwing(skill) {
        return !skill?.nativeCastId && skill?.tags?.includes('dot');
    }

    weaponSound(fx, tags) {
        if (tags.includes('potion')) return 'hitFlask';
        if (tags.includes('shield')) return 'hitShield';
        if (tags.includes('dagger') || fx.skillName === '기습 공격') return 'hitThrust';
        if (fx.projectile || tags.includes('projectile')) return 'hitProjectile';
        return null;
    }

    areaSound(fx, skill, tags) {
        if (fx.slam || tags.includes('slam')) return 'hitSlam';
        if (skill.targetMode === 'whirl' || tags.includes('channeling')) return 'hitWhirl';
        if (tags.includes('aoe')) return 'hitSlam';
        return null;
    }

    physicalSound(fx, skill, tags) {
        const weapon = this.weaponSound(fx, tags), area = this.areaSound(fx, skill, tags);
        if (weapon) return weapon;
        if (area) return area;
        if (skill.targetMode === 'cleave') return 'hitSlash';
        if (this.deps.getEquippedWeaponStance() === 'unarmed') return 'hitUnarmed'; // 맨손 주먹 소리(2026-11-04 사용자 소리)
        return 'hitPhysical';
    }

    fireSound(fx, skill, tags) {
        if (tags.includes('channeling') || tags.includes('dot') || tags.includes('debuff') || skill.nativeCastId === 55) return 'hitFireBreath';
        if (tags.includes('melee') && !tags.includes('slam') && !fx.slam) return 'hitFireBlade';
        return 'hitFireBurst';
    }

    coldSound(fx, skill, tags) {
        if (tags.includes('potion')) return 'hitColdBurst';
        if (fx.projectile || fx.pierce || tags.includes('projectile') || tags.includes('summon') || skill.targetMode === 'pierce') return 'hitColdPierce';
        return 'hitColdBurst';
    }

    lightSound(fx, skill, tags) {
        if (tags.includes('channeling')) return 'hitLightBeam';
        if (tags.includes('aoe') || tags.includes('potion') || fx.slam || skill.targetMode === 'cleave') return 'hitLightBurst';
        return 'hitLightArc';
    }

    chaosSound(fx, skill, tags) {
        if (tags.includes('potion') || (fx.skillName || '').includes('독')) return 'hitVenom';
        return tags.includes('melee') ? 'hitChaosCut' : 'hitChaosPulse';
    }

    skillSound(fx) {
        const cue = castSound(fx.skillName, this.deps.SKILL_DB[fx.skillName]);
        if (cue) return cue;
        if (this.flaskGlass(fx.skillName)) return 'hitFlaskGlass';
        const skill = this.deps.SKILL_DB[fx.skillName] || {}, tags = skill.tags || [];
        // Cast-time element wins: staged/prismatic skills may differ from their base definition.
        const element = fx.element || skill.ele || 'phys';
        return (this.elementSounds[element] || this.physicalSound)(fx, skill, tags);
    }

    swingSound(fx, now) {
        const skill = this.deps.SKILL_DB[fx.skillName];
        if (skill?.nativeCastId) return;
        const cue = castSound(fx.skillName, skill);
        if (cue) this.deps.playUiFeedbackSound(cue, 1, swingDelay(cue, fx, now));
        else if (this.dotOnSwing(skill)) this.deps.playUiFeedbackSound(this.skillSound(fx));
    }

    eventSound(fx, now) {
        this.eventCues[fx.type]?.(fx, now);
    }

    deathNotice(fx, now) {
        if (fx.carrier) {
            this.deps.playUiFeedbackSound('potBreak', .88, this.reduced() ? 0 : Math.max(0, JAR_IMPACT_MS - (now - fx.start)));
            return;
        }
        if (!fx.boss || fx.encounterBoss || fx.revives) return;
        const name = this.deps._t(this.deps.stripDecorativeEmoji(fx.name || ''));
        this.notice = { text: name ? this.deps._t('{name} 처치', { name }) : this.deps._t('보스 처치'), start: now, duration: 1850 };
    }

    contactStyle(fx) {
        const heavy = ['heavy','annihilate'].includes(fx.impactTier);
        const mild = this.deps.hitEmphasis() === 'mild' || this.reduced();
        const length = heavy ? 14 : fx.crit ? 11 : 7;
        return { length: length * (mild ? .6 : 1), alpha: mild ? .55 : .9,
            count: mild ? 2 : 3 + Number(Boolean(heavy || fx.crit)), color: fx.crit ? '#ffe49b' : '#f6ebd0' };
    }

    fineContact() {
        return this.bursts.size >= 3 || this.reduced() || this.deps.hitEmphasis() === 'mild';
    }

    burstElement(fx) {
        if (this.fineContact()) return null;
        const skill = this.deps.SKILL_DB[fx.skillName];
        if (!fx.crit && !fx.splitImpact && !skill?.mainCooldownMs && fx.impactTier !== 'annihilate') return null;
        return fx.element || skill?.ele || 'phys';
    }

    skipContact(fx, age) {
        if (fx.requiem) return age < 0 || age >= 260 || this.requiems >= 2;
        return fx.dot || !(fx.damage > 0) || age < 0 || age >= 225 || this.contacts >= 8 || this.bursts.has(fx.enemyId);
    }

    requiem(ctx, age, target) {
        this.requiems++;
        ctx.save();
        ctx.translate(Math.round(target.x), Math.round(target.y));
        requiemContact(ctx, age, this.reduced() || this.deps.hitEmphasis() === 'mild');
        ctx.restore();
    }

    /** Tight, directional pixel marks, drawn after native skill art too. */
    contact(ctx, fx, age, positions) {
        if (this.skipContact(fx, age)) return;
        const target = positions.target;
        if (fx.requiem) return this.requiem(ctx, age, target);
        const element = this.burstElement(fx);
        if (!element && age >= 150) return;
        this.contacts++;
        const direction = Math.atan2(target.y - positions.player.y, target.x - positions.player.x);
        ctx.save();
        ctx.translate(Math.round(target.x), Math.round(target.y));
        if (element) {
            this.bursts.add(fx.enemyId);
            elementContact(ctx, element, age, direction, {
                strong: fx.crit || fx.splitImpact === 'main-heavy',
                height: target.height, colors: this.deps.impactColors
            });
            ctx.restore();
            return;
        }
        this.contactMarks(ctx,fx,age,direction);
        ctx.restore();
    }

    contactMarks(ctx,fx,age,direction) {
        const t = age / 150, style = this.contactStyle(fx), length = style.length;
        ctx.globalAlpha = (1 - t) * style.alpha;
        ctx.fillStyle = style.color;
        const count = style.count;
        for (let i = 0; i < count; i++) {
            const angle = direction + (i - (count - 1) / 2) * .95;
            const spread = this.reduced() ? 3 : 3 + t * length;
            const x = Math.round(Math.cos(angle) * spread), y = Math.round(Math.sin(angle) * spread);
            ctx.fillRect(x, y, 2 + Math.round(Math.abs(Math.cos(angle)) * length * (1 - t)), 2);
        }
    }

    /** Ballistic chips, at most 10 bundles/frame, replacing circular death rays. */
    chips(ctx, point, t, spec) {
        if (this.reduced() || this.fragments >= 10 || t <= 0 || t >= 1) return;
        this.fragments++;
        ctx.save();
        const count = this.chipCount(spec), spread = count * 4;
        for (let i = 0; i < count; i++) {
            const angle = spec.seed * .71 + i * 2.399;
            const x = point.x + Math.cos(angle) * spread * t;
            const y = point.y - 5 - Math.sin(t * Math.PI) * (12 + i % 3 * 7) + Math.sin(angle) * spread * t * .35;
            ctx.globalAlpha = (1 - t) * .85;
            ctx.fillStyle = i % 3 ? spec.color : spec.light;
            ctx.fillRect(Math.round(x), Math.round(y), spec.wood ? 5 : 3, spec.wood ? 2 : 3);
        }
        ctx.restore();
    }

    chipCount(spec) { return spec.count || (spec.large ? 10 : 6); }

    death(ctx, fx, t, point) {
        if (fx.escaped || this.reduced() || !this.shardsLeft || t >= 1) return;
        const count = Math.min(this.shardsLeft, fx.boss ? 10 : fx.elite ? 8 : 6);
        this.shardsLeft -= count;
        if (fx.defeatStyle) return drawRemains(ctx,fx,t,point,{path:SHARDS,start:Math.abs(fx.enemyId || 0)%SHARDS.length,count});
        this.drawShards(ctx,fx,t,point,count);
    }

    drawShards(ctx,fx,t,point,count) {
        const offset = Math.abs(fx.enemyId || 0) % SHARDS.length;
        const reach = t * (2 - t), fall = 44 * t * t;
        const y = point.y - (fx.boss ? 31 : fx.elite ? 23 : 15);
        ctx.save();
        ctx.globalAlpha *= Math.min(1,(1-t)*2.4);
        const tone = fx.color || '#b2aaa0';
        for (let i = 0; i < count; i++) {
            const [vx, lift] = SHARDS[(offset+i) % SHARDS.length];
            const x = Math.round(point.x + vx * reach);
            const sy = Math.round(y - lift * reach + fall);
            ctx.fillStyle = i % 3 ? tone : '#e8d9b2';
            ctx.fillRect(x, sy, i % 2 ? 4 : 3, 2);
            if (i % 2 === 0) ctx.fillRect(x + (vx < 0 ? 2 : -1), sy + 2, 2, 2);
        }
        ctx.restore();
    }

    object(ctx, fx, t, projection) {
        const point = projection.cellToScreen(fx.cell.gx, fx.cell.gy);
        point.y += projection.actorGroundOffsetY || 0;
        const prop = fx.objectKind === 'pot' || fx.objectKind === 'crate';
        this.chips(ctx, point, t, { large: !prop, seed: fx.cell.gx * 13 + fx.cell.gy,
            wood: fx.objectKind === 'crate', color: prop ? '#b08c72' : '#d6af58', light: prop ? '#ddc4a1' : '#fff0b3' });
        if (prop) return;
        // A short, crisp fan from the open lid; never an opaque pillar over the hero.
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * 1.6) * .7;
        ctx.fillStyle = fx.grade === 'gold' ? '#ffe0a0' : '#d8bf83';
        const rise = this.reduced() ? 8 : 8 + Math.sin(t * Math.PI) * 22;
        for (let i = -1; i <= 1; i++) ctx.fillRect(Math.round(point.x + i * 7), Math.round(point.y - 14 - rise), 2, rise);
        ctx.restore();
    }

    screen(ctx, area) {
        if (!this.notice) return;
        const t = (area.now - this.notice.start) / this.notice.duration;
        const alpha = Math.min(1, t * 10, (1 - t) * 5);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        drawBossVictoryCaption(ctx, area, this.notice.text, [], `'Galmuri14', ${this.deps.battlePixelFont()}`);
        ctx.restore();
    }

    objectReward(detail) {
        if (!this.active || this.deps.background()) return;
        if (detail.kind === 'spawn') return this.objectSpawn(detail);
        if (detail.kind !== 'reward' || !detail.cell) return;
        this.deps.addBattleFx('objectReward', { cell: detail.cell, objectKind: detail.objectKind, grade: detail.grade, duration: 460 });
    }

    objectSpawn(detail) {
        if (detail.objectKind === 'bell') {
            this.deps.addBattleFx('bellToll',{duration:180,fieldSound:detail.breach ? 'bellBreach' : 'fieldBell'});
            if (detail.breach && detail.cell) this.deps.addBattleFx('objectReward',{cell:detail.cell,objectKind:'crate',duration:460,silent:true});
            return;
        }
        if (detail.wave === 1 && FIELD_SOUNDS[detail.objectKind]) {
            this.deps.playUiFeedbackSound(FIELD_SOUNDS[detail.objectKind]);
        }
    }

    explorationAlert(detail) {
        const ids = detail && detail.enemyIds;
        if (!this.active || !ids || !ids.length || this.deps.background()) return;
        const rule = this.deps.ACT_EXPLORATION_ALERT;
        for (const enemyId of ids) this.deps.addBattleFx('statusText', { enemyId, text: '!', color: rule.outline, duration: rule.markMs });
    }

    dispose() {
        this.active = false;
        this.deps.events.removeEventListener('project-idle:exploration-object', this.onObject);
        this.deps.events.removeEventListener('project-idle:exploration-alert', this.onAlert);
        this.notice = this.sceneState = null;
    }

    api() { return { begin: this.begin, observe: this.observe, contact: this.contact, death: this.death, object: this.object, screen: this.screen, reduced: this.reduced, advanceClock: this.advanceClock, skillSound: this.skillSound, dispose: () => this.dispose() }; }
}

export function createCombatFeedbackRenderer(deps) {
    return new CombatFeedbackRenderer(deps).api();
}
