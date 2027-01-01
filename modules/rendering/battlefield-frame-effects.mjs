import { clampNumber } from '../common/numbers.mjs';
import { CombatAccents } from './combat-accents.mjs';
import { bodyCueFromFx, damageBodyY } from './battlefield-body.mjs';
import { combatScreenPoint } from './combat-effect-geometry.mjs';
import { hitShot, paintShotImpact } from './enemy-shot.mjs';
import { drawSkillReaction, drawEmberCell } from './skill-reactions.mjs';

/** Consume each existing effect once for sounds/numbers; paint it until its existing visual expiry. */
export class BattlefieldFrameEffects {
    constructor(deps, parts) {
        this.deps = deps; this.parts = parts;
        this.accents = new CombatAccents(deps);
        const { events, death, travel, telegraphs } = parts;
        this.painters = {
            playerSwing: (ctx, fx, t, v) => deps.tree.swing(ctx, fx, v.now, v.gridProj),
            playerMobility: (ctx, fx, t, v) => events.mobility(ctx, fx, t, v.gridProj),
            combatTravel: (ctx, fx, t, v) => travel.draw(ctx, fx, { now: v.now, projection: v.gridProj, playerPos: v.playerPos, enemyPosMap: v.enemyPosMap }),
            hit: (ctx, fx, t, v) => events.legacyHit(ctx, fx, t, v, parts.body),
            playerHit: (ctx, fx, t, v) => {
                events.meleeContact(ctx, fx, t, { hero: v.playerPos, source: v.enemyPosMap[fx.enemyId], tileW: v.gridProj.tileW, tileH: v.gridProj.tileH });
                this.shotContact(ctx, fx, v);
            },
            treeBreath: (ctx, fx, t, v) => events.breath(ctx, t, v.playerPos),
            oldStep: (ctx, fx, t, v) => events.footsteps(ctx, t, combatScreenPoint(v.gridProj, fx.cell, v.playerPos)),
            levelUp: (ctx, fx, t, v) => this.drawLevel(ctx, fx, t, v),
            objectReward: (ctx, fx, t, v) => deps.tree.feedback.object(ctx, fx, t, v.gridProj),
            phaseBreak: (ctx, fx, t, v) => this.phaseFlash(ctx,t,v),
            skillReaction: (ctx,fx,t,v) => drawSkillReaction(ctx,fx,t,v.gridProj,deps.tree.feedback.reduced()),
            emberCell: (ctx,fx,t,v) => drawEmberCell(ctx,fx,t,v.gridProj),
            ambushBlink: (ctx, fx, t, v) => deps.ambush.draw(ctx, fx, v.now, v.gridProj),
            enemySpawn: (ctx, fx, t, v) => events.spawn(ctx, fx, t, v.enemyPosMap[fx.enemyId]),
            enemyDeath: (ctx, fx, t, v) => {
                if (v.storyCue?.parley && v.storyCue.enemy.id === fx.enemyId) return;
                deps.director.silhouette(ctx, fx.enemyId,
                    target => death.draw(target, fx, t, { enemy: v.enemyPosMap[fx.enemyId], playerPos: v.playerPos, gridProj: v.gridProj, now: v.now }));
            },
            bossAreaImpact: (ctx, fx, t, v) => telegraphs.trap(ctx, fx, t, v.gridProj, false),
            trialTrapWarning: (ctx, fx, t, v) => telegraphs.trap(ctx, fx, t, v.gridProj, true),
            trialTrap: (ctx, fx, t, v) => telegraphs.trap(ctx, fx, t, v.gridProj, false),
            lootPickup: (ctx, fx, t, v) => events.pickup(ctx, fx, t, { from: v.enemyPosMap[fx.enemyId], to: v.playerPos, width: v.width, height: v.height }),
            lootCelebration: (ctx, fx, t, v) => events.celebrate(ctx, fx, t, v.enemyPosMap[fx.enemyId], v)
        };
    }

    /** The hit of an always-hit shot lands with the damage: the spark and spray at the hero's body (js/rendering/enemy-shot.mjs). */
    phaseFlash(ctx,t,view) {
        if (this.deps.tree.feedback.reduced()) return;
        ctx.save();
        ctx.globalAlpha *= .16*(1-t)*(1-t);
        ctx.fillStyle='#ffcf6b';
        ctx.fillRect(0,0,view.width,view.height);
        ctx.restore();
    }
    shotContact(ctx, fx, view) {
        const shot = hitShot(this.deps.effects(), fx), hero = view.playerPos;
        if (!shot?.screenShot || !hero) return;
        const { from, to } = shot.screenShot, length = Math.hypot(to.x - from.x, to.y - from.y) || 1, { tileW, tileH } = view.gridProj;
        paintShotImpact(ctx, { at: { x: hero.x, y: hero.y - tileH * 1.45 }, dir: { x: (to.x - from.x) / length, y: (to.y - from.y) / length },
            age: view.now - fx.start, element: shot.element, p: Math.max(1, Math.round(tileH / 13)), tileW, tileH,
            reduced: this.deps.tree.feedback.reduced(), scale: shot.screenShotScale ? 1.5 : 1, key: fx.id, deflected: fx.deflected });
    }

    autoSwing(player, view) {
        const latest = player.swings.latest, visual = this.deps.visual();
        if (latest && latest.id !== visual.lastAutoSwingId && view.now >= (visual.lastAutoSkillAt || 0)) {
            this.deps.playSkill(latest.skillName || '기본 공격');
            visual.lastAutoSwingId = latest.id;
            const interval = Math.min(600, Math.max(120, (1 / Math.max(.1, player.stats.aspd)) * 100));
            visual.lastAutoSkillAt = view.now + interval;
        }
        if (latest && latest.projectile && !latest.combatTravel) {
            this.parts.queue.launch(latest, { targetEntries: player.targets, playerPos: view.playerPos,
                enemyPosMap: view.enemyPosMap, viewportScale: Math.min(view.width / 960, view.height / 540) });
        }
    }

    enemyPosition(fx, view) {
        return view.enemyPosMap[fx.enemyId] || this.deps.visual().enemyGhostPos[fx.enemyId];
    }

    hit(fx, view) {
        const { timing, body, queue, layer } = this.parts;
        timing.hitStop(fx);
        const enemy = this.enemyPosition(fx, view) || { x: view.width * .72, y: view.height * .58 };
        if (typeof fx.damage === 'number') this.deps.damageText.fromHit(fx, enemy.x, damageBodyY(enemy.y, body.enemyHeight(enemy)), view.now, view.compactDamageLabels);
        if (!fx.dot && fx.skillName) {
            queue.hit({ ...fx, combatFx: fx, footprint: this.deps.projectFootprint(fx.attackFootprint, view.gridProj, fx.sourceCell) }, {
                enemyPos: enemy, playerPos: combatScreenPoint(view.gridProj, fx.sourceCell, view.playerPos),
                enemyPosMap: view.enemyPosMap, now: view.now, viewportScale: Math.min(view.width / 960, view.height / 540)
            });
            layer.noteGround(this.deps.visual().skillEffects || [], view.gridProj);
        }
        this.hitParticles(fx, enemy, view);
    }

    hitParticles(fx, enemy, view) {
        if (fx.dot || this.deps.atlas[fx.skillName] || typeof this.deps.spawnAttack !== 'function') return;
        const options = this.parts.timing.spawnOptions(fx, enemy.enemy, view.currentSkillVisual, Math.min(view.width / 960, view.height / 540));
        if (options) this.deps.spawnAttack(fx.element || 'phys', enemy.x, enemy.y - 6, options);
    }

    status(fx, view) {
        const enemy = fx.enemyId ? this.enemyPosition(fx, view) : null, anchor = enemy || view.playerPos;
        const height = enemy ? this.parts.body.enemyHeight(enemy) : this.parts.body.heroHeight(view.playerPos, view.now);
        this.deps.damageText(bodyCueFromFx(fx, anchor, height, view.now));
    }

    observe(fx, view) {
        const { timing, hits, body } = this.parts;
        this.accents.observe(fx,view);
        this.deps.tree.feedback.observe(fx, view.now);
        if (fx.type === 'hit') this.hit(fx, view);
        else if (fx.type === 'playerHit') {
            timing.hitStop(fx);
            if (typeof fx.damage === 'number') hits.heroText(fx, view.playerPos, view.now, view.compactDamageLabels);
        } else if (fx.type === 'summonHit') {
            if (typeof fx.damage === 'number') hits.summonText(fx, view.gridProj, view.playerPos, view.now);
        } else if (fx.type === 'enemyEvade') {
            const enemy = this.enemyPosition(fx, view) || { x: view.width * .72, y: view.height * .58 };
            this.deps.damageText(bodyCueFromFx(fx, enemy, body.enemyHeight(enemy), view.now));
        } else if (fx.type === 'statusText') this.status(fx, view);
        else if (fx.type === 'enemyDeath') this.deathSound(fx, view.now);
    }

    deathSound(fx, now) {
        if (fx.boss) this.deps.damageText.finishBoss(fx.enemyId, fx);
        if (!fx.escaped && now - fx.start < 500 && typeof this.deps.playFeedback === 'function') {
            this.deps.playFeedback(fx.boss && !fx.encounterBoss ? 'killBoss' : (fx.elite || fx.encounterBoss ? 'killElite' : 'kill'));
        }
    }

    consume(effects, view) {
        this.accents.begin(view);
        const processed = this.deps.visual().processedFxIds;
        effects.forEach(fx => {
            if (processed.has(fx.id) || view.now < fx.start) return;
            this.observe(fx, view);
            if (fx.type === 'threadLanding' && !view.closeUp && !this.deps.tree.feedback.reduced()) this.parts.timing.hitStop(fx);
            processed.add(fx.id);
        });
        this.deps.cleanupVisual(view.now);
    }

    afterimages(ctx, view) {
        const pending = new Set();
        for (const fx of this.deps.effects()) {
            if (!fx || fx.type !== 'hit' || view.now >= fx.start || view.enemyPosMap[fx.enemyId] || pending.has(fx.enemyId)) continue;
            const ghost = this.deps.visual().enemyGhostPos[fx.enemyId];
            if (!ghost || !ghost.enemy) continue;
            pending.add(fx.enemyId);
            this.drawAfterimage(ctx, ghost, view);
        }
    }

    drawAfterimage(ctx, ghost, view) {
        const scale = (ghost.enemy.isBoss ? 3.65 : (ghost.enemy.isElite ? 2.2 : 1.95)) * view.gridUnitScale;
        this.parts.enemies.afterimage(ctx, ghost.enemy, { x: ghost.x, y: ghost.y, scale,
            gridProj: view.gridProj, now: view.now, facing: this.parts.facing.direction(ghost, view.playerPos) });
    }

    retainGhost(fx, view) {
        const ghost = (fx.enemyId && !view.enemyPosMap[fx.enemyId]) ? this.deps.visual().enemyGhostPos[fx.enemyId] : null;
        if (!ghost || view.enemyPosMap[fx.enemyId]) return;
        view.enemyPosMap[fx.enemyId] = { enemy: ghost.enemy || { id: fx.enemyId, hp: 0, maxHp: 1 }, x: ghost.x, y: ghost.y, actualAim: ghost.actualAim };
    }

    // A fast kill can grant several levels in one tick. Preserve just the final number for the next open frame.
    // The original event has already played its sound and changed the HUD. Never enqueue a second effect.
    drawLevel(ctx, fx, t, view) {
        const scene = this.deps.visual();
        if (view.jarDrop || view.storyCue?.run.status === 'cleared') {
            if (scene.pendingLevel?.fx.id !== fx.id) scene.pendingLevel = { fx, start: null };
            return;
        }
        if (scene.pendingLevel?.fx.id === fx.id) return;
        scene.pendingLevel = null;
        this.parts.events.levelUp(ctx, fx, t, view.playerPos, view.now);
    }

    releaseLevel(ctx, view) {
        const scene = this.deps.visual(), pending = scene.pendingLevel;
        if (!pending || scene.storyVictory || view.storyCue || view.jarDrop) return;
        pending.start ??= view.now;
        const t = (view.now - pending.start) / pending.fx.duration;
        if (t >= 1) { scene.pendingLevel = null; return; }
        this.parts.events.levelUp(ctx, pending.fx, t, view.playerPos, view.now);
    }

    draw(ctx, view) {
        this.releaseLevel(ctx, view);
        const effects = this.deps.effects().filter(fx => !this.parts.travel.isGround(fx) && !fx.loot && !fx.groundLoot);
        for (const fx of effects) {
            if (view.now < fx.start) continue;
            const t = clampNumber((view.now - fx.start) / fx.duration, 0, 1);
            this.deps.bossAttacks.drawHeadRelease(ctx, fx, view.now);
            this.deps.bossMoves.drawWoodsmanFx(ctx, fx, view.now, view.gridProj);
            this.retainGhost(fx, view);
            const paint = this.painters[fx.type];
            if (paint) paint(ctx, fx, t, view);
        }
        this.accents.draw(ctx,view);
    }
}
