import { ActGround } from './act-ground.mjs';
import { CrossingCocoon } from './crossing-cocoon.mjs';
import { HeraldScar } from './act-scars.mjs';
import { CourierJar, drawJar } from './courier-jar.mjs';
import { drawShadow } from './chaos-shadow.mjs';
import { hasRivalPose, rivalFall } from './rival-parting.mjs';
import { isEncounterBoss, storyRevival } from '../common/boss-role.mjs';
import { share } from './entrance-timing.mjs';
import { ActPassages, cocoonLight } from './act-passages.mjs';
import { appendOfferings, drawOffering } from './ancient-offerings.mjs';
import { drawRemains } from './act-remains.mjs';
import { InscriptionProps, drawInscription } from './inscription-props.mjs';
import { HakenAscent } from './haken-ascent.mjs';
/** 장면 상태 그림(GPT가 만든 묶음, data/stage-story-art.js)을 옆에서 보는 무대에 그린다. 어디에 언제는 data/stage-view.js STAGE_STORY
 * (2026-10-18 사용자: GPT가 새로 뽑은 그림을 "일단 넣고 어느 장면에 넣었는지 보여줘").
 * - 구조물: 이야기 액트 보스 방의 바닥 뒤쪽 끝 가운데에 하나(액트 5 하켄의 뿌리 다리). 정한 보스가
 *   쓰러지면 다음 상태들을 그 프레임 시간대로 보여 주고 마지막 장에 멈춘다. 쓰러짐을 이 화면에서 처음 본 때부터 센다(불러온 판에서
 *   이미 쓰러져 있었으면 바로 마지막 장).
 * - 다시 일어나는 보스(STAGE_STORY_ART.revives, 액트 2 부제녀): 쓰러짐 그림이 끝나면 그 자리에서 일어나는 그림을 잇는다
 *   (js/canvas-battlefield.js drawBossDefeat가 부른다).
 * - 탐험 물체: 목재 상자, 봉인된 보물함, 알집을 액트 재질의 그림으로(js/canvas-stage-objects.js가 지역 그림보다 먼저 묻는다).
 * 그림은 받은 프레임 그대로 찍는다(늘이거나 기울이지 않는다). 그리기만 하고 전투와 길 찾기에는 닿지 않는다.
 */
class StageStory {
    constructor(deps) {
        this.deps = deps;
        this.WIDE = 64;
        this.DEEP = 32;
        this.APPEAR_MS = 300;
        this.sheets = new Map();
        this.art = this.sheet.bind(this);
        this.rims = new Map();
        this.fallen = new WeakMap();
        this.ascent = new HakenAscent(deps);
        this.passages = new ActPassages(deps, this.art);
        this.inscriptions = new InscriptionProps(deps);
        this.soil = new ActGround(this.art, deps.STAGE_BOSS_REVIVAL);
        this.herald = new HeraldScar();
        this.crossing = new CrossingCocoon();
        this.jar = new CourierJar(deps, this.art);
    }

    // 탐험 판 → Map(액트 → 정한 보스가 쓰러진 것을 본 때, 처음부터 쓰러져 있었으면 -Infinity)
    clipOf(id) { return Object.hasOwn(this.deps.STAGE_STORY_ART.clips, id) ? this.deps.STAGE_STORY_ART.clips[id] : null; }

    /** 그 묶음의 시트가 풀렸으면 Image, 아니면 null(처음 부를 때 불러 둔다). */
    sheet(file) {
        if (!this.sheets.has(file)) {
            const version = this.deps.STAGE_STORY_ART.version;
            this.sheets.set(file, this.deps.stageAssetRetry.image(`${this.deps.STAGE_STORY_ART.path}${file}.png?v=${version}`));
        }
        const image = this.sheets.get(file);
        return this.deps.stageAssetRetry.loaded(image) ? image : null;
    }

    /** order의 프레임을 ms[프레임] 동안씩 보여 주고 마지막에 멈출 때, elapsed ms 뒤의 프레임. */
    frameAfter(order, ms, elapsed) {
        let left = elapsed;
        for (let i = 0; i < order.length - 1; i++) {
            if (left < ms[order[i]]) return order[i];
            left -= ms[order[i]];
        }
        return order[order.length - 1];
    }

    /** art = { image, clip, index }의 한 장을 at = { x, y 발 자리(화면 px), dot 배율 }에 찍는다. */
    blit(ctx, art, at) {
        const { image, clip, index } = art;
        this.deps.stageDots.blit(ctx, image, { x: index * clip.w, y: 0, w: clip.w, h: clip.h },
            { x: Math.round(at.x - clip.feet[0] * at.dot), y: Math.round(at.y - clip.feet[1] * at.dot), scale: at.dot }, true);
    }

    /** 그 보스(보스 무리의 stage)가 쓰러진 것을 처음 본 때: 아직이면 null. */
    fallenAt(run, act, stage) {
        if (!this.fallen.has(run)) this.fallen.set(run, new Map());
        const seen = this.fallen.get(run), pack = run.packs.find(row => row.stage === stage);
        const down = !!pack && pack.aliveIds.length === 0 && !pack.waiting.length;
        if (!seen.has(act)) seen.set(act, down ? -Infinity : null);
        if (down && seen.get(act) === null) seen.set(act, this.deps.performance.now());
        return seen.get(act);
    }

    /** 지금 보여 줄 { index, alpha }, 숨어 있으면 null. */
    pieceFrame(run, act, rule, clip) {
        if (!Number.isInteger(rule.after)) return { index: 0, alpha: 1 };
        const at = this.fallenAt(run, act, rule.after);
        if (at === null) return rule.hidden ? null : { index: 0, alpha: 1 };
        const elapsed = this.deps.performance.now() - at, order = [...Array(clip.frames).keys()].slice(rule.hidden ? 0 : 1);
        return { index: this.frameAfter(order, clip.ms, elapsed), alpha: rule.hidden ? Math.min(1, elapsed / this.APPEAR_MS) : 1 };
    }

    ground(ctx, run, p, moment) {
        if (run.source) return;
        const room = this.deps.actExplorationDoors.room(run);
        if (room?.role !== 'boss') return;
        if (run.act === 4) this.jar.drain(ctx, run, p, moment);
        this.soil.draw(ctx, run, p, moment);
        if (run.act === 7) this.herald.draw(ctx, this.art, p, run, moment);
        if (run.act === 9) this.crossing.observe(run, moment);
        if (run.act === 10) this.passages.observe(run, moment);
    }

    /** 방문한 곁방의 기록물과 보스 방의 구조물을 발 자리의 깊이 순으로 그린다. */
    append(owner, actors, state) {
        const run = this.deps.actExplorationState.current(owner);
        const room = this.deps.actExplorationDoors.room(run);
        if (room?.role === 'optional') return this.inscriptions.append(run, room, actors, state);
        if (room?.role !== 'boss') return;
        this.bossRemnant(owner, run, room, actors, state);
        const rule = !run.source && this.deps.STAGE_STORY.pieces[run.act];
        if (rule?.ascent) return this.ascent.append(run, room, actors, state, this.fallenAt(run, run.act, rule.after));
        if (!run.source) this.passages.append(run, room, actors, state);
        else appendOfferings(this.deps, owner, room, actors, state);
        if (hasRivalPose(owner.currentZoneId)) this.rivalSheet();
        this.appendFarewell(run, actors, state);
        this.appendPiece(run, room, actors, state, rule);
    }

    bossRemnant(owner, run, room, actors, state) {
        if (run.act === 3) this.soil.feed(run, state);
        if (run.act === 4 && !run.source) {
            if (!this.jar.append(owner, run, room, actors, state)) this.inscriptions.append(run, room, actors, state);
        } else if (run.status === 'cleared') this.inscriptions.append(run, room, actors, state);
    }

    rivalSheet() {
        return this.sheet(this.deps.stageActors.mobileArt ? 'fallen-fruit-16' : 'fallen-fruit');
    }

    appendFarewell(run, actors, state) {
        const cue = state.storyCue;
        // Leave the normal death animation intact when the last shot belongs to a prop.
        if (cue?.trial || ['apex_archbishop', 'apex_devourer', 'woodsman'].includes(cue?.ancient)) return;
        if (cue?.shadow) {
            actors.push({ kind: 'scenery', id: -3012, y: state.playerPos.y - .05, storyPiece: { shadow: cue } });
            return;
        }
        if (cue && cue.run === run && run.status === 'cleared') {
            const { x, y } = state.gridProj.cellToScreen(cue.gx, cue.gy);
            const foot = y + state.gridProj.actorGroundOffsetY;
            actors.push({ kind: 'scenery', id: -3011, y: foot - .02, storyPiece: { farewell: cue, x, y: foot } });
        }
    }

    appendPiece(run, room, actors, state, rule) {
        const clip = rule ? this.clipOf(rule.clip) : null;
        if (!clip) return;
        const shown = this.pieceFrame(run, run.act, rule, clip), p = state.gridProj;
        if (!shown) return;
        const depth = this.deps.stageActors.mobileArt ? rule.narrowDepth ?? rule.depth : rule.depth;
        const dot = p.tileW / this.WIDE, x = p.mapX + (room.x0 + room.x1 + 1) / 2 * this.WIDE * dot, y = p.mapY + (room.y0 * this.DEEP + depth) * dot;
        const home = { x, y, scale: rule.scale, alpha: 1 };
        const lift = run.act === 9 ? this.crossing.pose(run, state, actors, {
            ...home, image: this.sheet(rule.clip), h: this.deps.stageActors.scaleFor(p.tileW) * rule.scale * clip.h,
            anchor: clip.feet[1] / clip.h - .5
        }) : home;
        if (lift.alpha) actors.push({ kind: 'scenery', id: -3000 - run.act, y: lift.depth ?? lift.y,
            storyPiece: { clip: rule.clip, scale: lift.scale, index: shown.index, light: lift.light, alpha: shown.alpha * lift.alpha },
            point: { x: lift.x, y: lift.y } });
    }

    draw(owner, ctx, actor, state) {
        if (actor.storyPiece.jar) return drawJar(ctx, this.sheet('sap-jar'), actor.storyPiece.jar);
        if (actor.storyPiece.shadow) return drawShadow(ctx, this.sheet('black-fire'), actor.storyPiece.shadow, state);
        if (actor.storyPiece.offering) {
            const file = this.deps.stageActors.mobileArt ? 'ancient-offerings-16' : 'ancient-offerings';
            return drawOffering(ctx, this.sheet(file), actor.storyPiece.offering);
        }
        if (actor.storyPiece.inscription !== undefined) return drawInscription(ctx, this.sheet('inscriptions'), actor.storyPiece, state.gridProj.tileW);
        if (actor.storyPiece.passage) return this.passages.draw(ctx, actor.storyPiece);
        if (actor.storyPiece.farewell) return this.drawFarewell(owner, ctx, actor.storyPiece, state);
        if (actor.storyPiece.ascent) return this.ascent.draw(owner, ctx, actor.storyPiece, state);
        this.drawClip(ctx, actor, state.gridProj.tileW);
    }

    drawClip(ctx, actor, tile) {
        const piece = actor.storyPiece, sourceClip = this.clipOf(piece.clip), image = this.sheet(piece.clip);
        if (!sourceClip || !image) return;
        const clip = image.naturalHeight === sourceClip.h ? sourceClip : { ...sourceClip, h: image.naturalHeight };
        ctx.save();
        ctx.globalAlpha *= piece.alpha;
        const dot = this.deps.stageActors.scaleFor(tile) * piece.scale;
        this.blit(ctx, { image, clip, index: piece.index }, { x: actor.point.x, y: actor.point.y, dot });
        if (piece.light) cocoonLight(ctx, actor.point.x, actor.point.y - clip.feet[1] * dot * .49, clip.w * dot * .64, piece.light);
        ctx.restore();
    }

    holdsFarewell(id, now) {
        return (this.portrait?.id === id && this.portrait.now === now) || this.ascent.holdsFarewell(id, now);
    }

    // Hold the authored poses through the exchange. A skipped fight can still have two lines before the fall.
    poseTime(cue, rise) {
        if (!cue.ended || !['defeat', 'class'].includes(cue.key)) return 0;
        const age = cue.key === 'defeat' ? cue.age : Infinity;
        if (rise && age >= 1050) return rise.start + Math.min(rise.total - rise.start, age - 1050);
        // The gardener stays on one knee until he finishes addressing Bern.
        if (cue.run.act === 6 && cue.key === 'defeat') return Math.min(460, age * .48) + Math.max(0, age - cue.duration + 630);
        return Math.min(1200, age * .55);
    }

    // The second heartbeat is at the same instant as the resurrection in act 2.
    // Reuse this sheet's actual kneeling frames. The second attempt never reaches standing.
    lastBreath(owner, cue, pose) {
        if (cue.reduced || !cue.ended || cue.enemy.bossAssetKey !== 'bossAct4_2') return;
        if (cue.key === 'class') pose.glaze = { color: '#24172a', alpha: .39 };
        if (cue.key !== 'defeat') return;
        const death = this.deps.stageRoster.actorFor(owner, cue.enemy)?.death;
        if (!death) return;
        const t = cue.age - this.deps.STAGE_BOSS_REVIVAL.beatMs;
        const lift = share(t, -60, 330) * (1 - share(t, 558, 785));
        const moving = death.ms.slice(0, -1).reduce((sum, ms) => sum + ms, 0);
        pose.deathMs = moving * (share(cue.age, 0, 740) - lift * .53);
        const heat = share(t, -190, 54) * (1 - share(t, 85, 565));
        if (heat > 0) pose.glaze = { color: '#ffdb83', alpha: heat * .5 };
        if (t > 560) pose.glaze = { color: '#24172a', alpha: share(t, 560, 1010) * .39 };
    }

    partingPose(cue, pose, width) {
        if (cue.rival) { pose.parting = { step: 0 }; return; }
        if (!cue.ancient && !cue.aside) return;
        const step = cue.aside ? share(cue.age, 85, 810) : 0;
        pose.parting = { step: cue.reduced && step ? 1 : step };
        if (!step) return;
        const right = pose.facing === 'west', space = (right ? width - pose.x : pose.x) - 1.6 * pose.tile;
        const distance = Math.max(0, Math.min(space, pose.tile * 1.36));
        const t = pose.parting.step;
        pose.x += (right ? 1 : -1) * Math.round(distance * t * t * (3 - 2 * t));
    }

    drawFarewell(owner, ctx, { farewell: cue, x, y }, state) {
        // Atlas enemies can borrow the deacon's base sprite without inheriting her resurrection.
        const { enemy } = cue, rise = storyRevival(owner, enemy, this.deps.STAGE_STORY_ART.revives);
        const pose = { x, y, tile: state.gridProj.tileW, now: state.now, facing: x > state.playerPos.x ? 'west' : 'east',
            spawnScale: this.deps.bossScale, deathMs: this.poseTime(cue, rise) };
        ctx.save();
        if (cue.run.act === 4 && !cue.run.source) this.lastBreath(owner, cue, pose);
        this.partingPose(cue, pose, state.gridProj.width);
        if (cue.last) ctx.globalAlpha *= Math.max(0, Math.min(1, (cue.duration - cue.age) / 550));
        if (cue.run.act !== 1) drawRemains(ctx, cue, pose);
        if (this.drawParting(owner, ctx, cue, pose, rise)) {
            this.portrait = { id: enemy.id, now: state.now };
            if (cue.run.act === 1) drawRemains(ctx, cue, pose);
        }
        ctx.restore();
    }

    drawParting(owner, ctx, cue, pose, rise) {
        const { enemy } = cue, roster = this.deps.stageRoster;
        if (cue.rival) {
            const clip = rivalFall(cue, this.rivalSheet(), this.deps.stageActors.mobileArt);
            if (clip) return roster.drawClip(owner, ctx, enemy, pose, clip);
        }
        if (rise && pose.deathMs >= rise.start && this.drawRevive(owner, ctx, enemy, pose, rise)) return true;
        return roster.drawDeath(owner, ctx, enemy, pose) || roster.draw(owner, ctx, enemy, pose);
    }

    /** 그 보스의 일어남 { clip, start, fadeFrom, total }(ms, 쓰러짐 효과 기준), 없으면 null. */
    revive(enemy) {
        if (enemy?.chaosActRuler || isEncounterBoss(enemy)) return null;
        const key = enemy && enemy.bossAssetKey;
        return key && Object.hasOwn(this.deps.STAGE_STORY_ART.revives, key) ? this.deps.STAGE_STORY_ART.revives[key] : null;
    }

    /** 쓰러짐 효과가 rise.start를 지난 뒤: 일어나는 그림을 보스 자리에 그린다(p는 js/canvas-stage-roster.js drawDeath와 같다). 그림이
     * 아직 풀리지 않았으면 false: 부른 쪽이 쓰러짐의 마지막 장을 그대로 그린다. */
    drawRevive(owner, ctx, enemy, p, rise) {
        const actor = this.deps.stageRoster.actorFor(owner, enemy);
        if (actor?.mobileBoss && actor.death) {
            // The pixel deaconess has her own kneeling frames. Stand her back up in the same robes.
            const frame = Math.max(0, 1 - (p.deathMs - rise.start - 270) / 850);
            const movingMs = actor.death.ms.slice(0, -1).reduce((total, ms) => total + ms, 0);
            return this.deps.stageRoster.drawDeath(owner, ctx, enemy, { ...p, deathMs: movingMs * Math.min(1, frame) });
        }
        const clip = this.clipOf(rise.clip), image = this.sheet(rise.clip);
        if (!clip || !image) return false;
        const order = [...Array(clip.frames).keys()];
        return this.deps.stageRoster.drawClip(owner, ctx, enemy, p, { source: image, clip, index: this.frameAfter(order, clip.ms, p.deathMs - rise.start) });
    }

    /** 그 물체 그림 이름의 { id, clip, image, index, scale }, 장면 상태 그림이 없는 물체면 null. */
    objectArt(owner, look) {
        const rule = Object.hasOwn(this.deps.STAGE_STORY.objects.names, look.name) ? this.deps.STAGE_STORY.objects.names[look.name] : null;
        if (!rule) return null;
        const run = this.deps.actExplorationState.current(owner), act = run && run.act;
        const id = `${rule[0]}-${this.deps.STAGE_STORY.objects.themes[act] || 'root'}`, clip = this.clipOf(id), image = clip ? this.sheet(id) : null;
        return image ? { id, clip, image, index: rule[1], scale: this.deps.STAGE_STORY.objects.scale } : null;
    }

    /** @param {{name:string}} look @param {{x:number,y:number,dot:number}} at 발 자리와 도트 하나의 크기 @returns {boolean} 그렸는지 */
    drawObject(owner, ctx, look, at) {
        const art = this.objectArt(owner, look);
        if (!art) return false;
        this.blit(ctx, art, { x: at.x, y: at.y, dot: at.dot * art.scale });
        return true;
    }

    silhouette(art, colour) {
        const key = `${art.id}|${art.index}|${colour}`;
        if (this.rims.has(key)) return this.rims.get(key);
        const canvas = this.deps.document.createElement('canvas'), c = canvas.getContext('2d');
        canvas.width = art.clip.w;
        canvas.height = art.clip.h;
        c.drawImage(art.image, art.index * art.clip.w, 0, art.clip.w, art.clip.h, 0, 0, art.clip.w, art.clip.h);
        c.globalCompositeOperation = 'source-in';
        c.fillStyle = colour;
        c.fillRect(0, 0, art.clip.w, art.clip.h);
        this.rims.set(key, canvas);
        return canvas;
    }

    /** 누를 수 있는 물체의 밝은 테(그림 둘레에 한 도트). 장면 상태 그림이 없는 물체면 false. */
    outlineObject(owner, ctx, look, at, colour) {
        const art = this.objectArt(owner, look);
        if (!art) return false;
        const rim = { image: this.silhouette(art, colour), clip: art.clip, index: 0 }, dot = at.dot * art.scale;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.blit(ctx, rim, { x: at.x + dx * at.dot, y: at.y + dy * at.dot, dot });
        return true;
    }

    /** 그 물체 그림의 맨 위(화면 px), 장면 상태 그림이 없는 물체면 null. */
    objectTop(owner, look, at) {
        const art = this.objectArt(owner, look);
        return art ? at.y - art.clip.feet[1] * at.dot * art.scale : null;
    }
}

export function createStageStory(deps) {
    const instance = new StageStory(deps);
    return Object.freeze({ ground: instance.ground.bind(instance), append: instance.append.bind(instance), draw: instance.draw.bind(instance), holdsFarewell: instance.holdsFarewell.bind(instance), revive: instance.revive.bind(instance), drawRevive: instance.drawRevive.bind(instance), drawObject: instance.drawObject.bind(instance), outlineObject: instance.outlineObject.bind(instance), objectTop: instance.objectTop.bind(instance) });
}
