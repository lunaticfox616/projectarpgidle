import { fieldAttire, fieldSize } from './field-flourish.mjs';
import { drawSiphon } from './act-ground.mjs';
import { shelter } from './crossing-cocoon.mjs';
import { wearJar } from './courier-jar.mjs';
import { paintRival } from './rival-parting.mjs';
import { chartWoodsman, woodsmanArena } from '../common/atlas-hunt.mjs';
import { stageCache } from './stage-cache.mjs';
import { getEnemyOutlineStyle } from './enemy-outline.mjs';
import { stageActorCastActing, drawActorCastAccent, chorusBloomOrigin, castRimOf, drawCastGround } from './actor-cast-acting.mjs';
import { STORY_16_MONSTER_BODY, STORY_16_CHORUS_BUD } from './act-mobile-monster-art.mjs';
import { PRO_16_MONSTER_BODY, PRO_16_CHORUS_BUD } from './pro-16-monster-art.mjs';
import { OBJECT_MONSTER_ART, OBJECT_MONSTER_BODY, OBJECT_MONSTER_ELITE_VARIANTS, OBJECT_MONSTER_GOLD_SLIME,
    objectMonsterFrame, objectMonsterLift } from './object-monster-art.mjs';
import { OBJECT_MONSTER_ANIMATION, objectMonsterCastFrame, objectMonsterTimings } from './object-monster-animation.mjs';
import { createMobileBossLook } from './mobile-boss-look.mjs';
import { MOBILE_HIVE_BOSS_ART } from './mobile-boss-art.mjs';
import { MOBILE_MONSTER_ART_DOT } from '../common/stage-art-scale.mjs';
import { isBellVisitor } from '../common/boss-role.mjs';

/** 옆에서 보는 무대의 몬스터 새 그림 (data/monster-stage-roster.js, docs/stage-view-20261011.md).
 * 몬스터마다 걷기와 공격 두 장을 쓴다. 공격은 앞서와 같은 규칙으로 타격 프레임을 때린 순간에 맞춘다(js/canvas-monster-actors.js).
 * 걸을 때는 걷기 그림을 돌린다. 프레임은 그림마다 정해진 대로 걸어온 거리(js/canvas-stage-stride.js: 걸음이 빠르면 빨리 돈다)나
 * 시간(영상에서 뽑은 그림: 만든 빠르기 그대로)으로 고른다. 떠서 움직이는 몬스터(날기, 떠다니기, 헤엄)는 걷기 그림(날갯짓)을 늘 돌린다.
 * 그림이 한 장뿐인 몬스터(외형만 고른 것: 액트 보스 여럿)는 그 한 장으로 서고 걷고 때린다. 코드로 기울이고 내밀어 걷고 때리는
 * 척하던 것은 뺐다(2026-10-14 사용자: "임시로 넣은 걷기, 공격 모션도 너무 구려서 사용 안하는게 나을 것 같아"). 때리는 순간은 공격 예고와
 * 타격 이펙트가 알린다. 떠 있는 한 장짜리는 제자리에서 몇 도트 오르내린다.
 * 서 있을 때는 서 있는 그림에 숨을 쉬듯 윗몸만 한 도트 오르내린다.
 * 보스 입장(js/canvas-boss-entrance.js) 동안에는 검은 형체에 속성 색 테만 두른 모습으로 그린다(p.shade, p.rim).
 * 쓰러짐 그림이 있는 스토리 보스는 쓰러질 때 그 그림을 끝까지 그리고 마지막 장에 멈춘다(drawDeath, 2026-10-17 장면 상태 그림).
 * 특수 공격 그림이 있는 보스(시간의 균열 지배자)는 특수 패턴의 예고와 공격에 그 그림을 쓴다(monsterActors.attackFrame).
 * 그림은 지금 지도의 무리와 화면에 나와 있는 몬스터 것만 들고 있는다(keepFor). 시트는 메인 스레드 밖에서 미리 풀어 둔 것이라
 * (js/canvas-stage-pictures.js) 몬스터가 처음 화면에 나올 때 그림을 푸느라 멈추지 않는다. 그리기만 하고 전투 상태는 바꾸지 않는다.
 */
const OBSERVER_IDLE_MS = [720, 440, 460, 570, 460, 540];
const OBSERVER_CAST = Object.freeze({ attackMs: [75, 95, 95, 90, 85, 170, 90, 80, 75, 75, 80], impactFrame: 5 });
const FIRST_ACT_BODY = Object.freeze({
    'act1-slime': [28, 13, 26, 22, 24],
    'act1-worm': [28, 14, 20, 20, 11],
    'act1-ant': [28, 14, 25, 24, 23]
});
const WISP_BODY = [24, 12, 23, 16, 19];
const ROOT_BODY = [24, 11, 22, 17, 17];
const WISP_VISUAL = /^wisp-(?:b0[1-6]|h0[1-7]|s0[1-5])$/;
const ROOT_WEAPON_VISUAL = /^root-(?:greatsword|scimitar|shortbow|orb|flask|censer)$/;
// Authored front/rear/upper mouth pixels in the 233x146 attack sheet; feet are (129,143).
const CERBERUS_MOUTHS = [
    [[204,73],[108,61],[184,22]], [[210,93],[110,70],[187,64]], [[181,121],[104,87],[219,111]],
    [[208,89],[112,66],[205,54]], [[210,79],[112,62],[207,53]], [[204,75],[110,62],[184,24]]
];

const repeatedFrameTimes = (count, ms) => Object.freeze(Array(count).fill(ms));

class StageRoster {
    constructor(deps) {
        this.deps = deps;
        this.chorusSockets = new WeakMap();
        this.KEEP = 20;
        this.TINT_PIXELS = 1024 * 1024;
        this.BREATH_MS = 1700;
        this.HANG_DOTS = 4;
        this.HANG_MS = 2300;
        this.FLASH = '#fff4df';
        this.SHADE = '#0b090c';
        this.INK = '#120c0e';
        this.PAD = 2;
        this.RIM = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1]]);
        this.RIM_NONE = Object.freeze([0, 0]);
        this.RIM_OUTER = Object.freeze([[2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [1, -1], [-1, 1], [-1, -1]]);
        this.HALO_INK = Object.freeze([[3, 0], [-3, 0], [0, 3], [0, -3], [2, 2], [2, -2], [-2, 2], [-2, -2]]);
        this.AIRBORNE = Object.freeze(['fly', 'float', 'swim']);
        this.OBSERVER_FORMS = 'pinnacle_observer-forms-v3.png';
        this.OBSERVER_FORM_COLS = 3;
        this.OBSERVER_IDLE_MS = OBSERVER_IDLE_MS;
        this.OBSERVER_CAST = OBSERVER_CAST;
        this.sheets = new Map();
        this.objectLooks = new Map();
        this.mobileLooks = new WeakMap();
        this.mobileBossLooks = new WeakMap();
        this.haken = null;
        this.mapLooks = new Set();
        this.sweepAt = 0;
        this.scales = new Map();
        this.placements = new Map();
        this.FRAME_PIXELS = 2 * 1024 * 1024;
        this.shrink = canvas => { canvas.width = canvas.height = 1; };
        this.tints = stageCache.stageCacheOf({ pixels: this.TINT_PIXELS, entries: 256, hotMs: stageCache.HOT_MS }, this.shrink);
        this.frames = stageCache.stageCacheOf({ pixels: this.FRAME_PIXELS, entries: 160, hotMs: stageCache.HOT_MS }, pose => this.shrink(pose.canvas));
        this.tick = 0;
        this.work = null;
        this.tintWork = null;
        this.table = () => (typeof this.deps.MONSTER_STAGE_ROSTER === 'object' ? this.deps.MONSTER_STAGE_ROSTER : null);
        this.frac = value => value - Math.floor(value);
        this.sum = list => list.reduce((total, value) => total + value, 0);
        this.seedOf = enemy => Math.abs(enemy.id || 0);
        this.load = (file, version = this.table().version, path = this.table().path) => this.deps.stagePictures.openPicture(`${path}${file}?v=${version}`);
        this.idlePair = entry => !this.mapLooks.has(entry[0]) && this.tick - entry[1].at > stageCache.HOT_MS;
        this.readySheet = sheet => !sheet || sheet.ready;
        this.rest = actor => ({ clip: actor.objectBody ? 'still' : actor.attackMs ? 'attack' : 'walk', index: 0 });
        this.hangs = actor => actor.still && this.AIRBORNE.includes(actor.gait);
        this.hangLift = (enemy, p) => Math.round(this.HANG_DOTS * (0.5 + 0.5 * Math.sin((p.now + this.seedOf(enemy) * 211) * 2 * Math.PI / this.HANG_MS)));
        this.inkedLook = actor => actor.dotScale !== undefined || this.deps.STAGE_INKED_LOOKS.includes(actor.id);
        this.lookOf = (enemy, p, actor) => ({ outline: p.rim || getEnemyOutlineStyle(enemy, this.deps.outlinePalette), flash: p.flash, shade: p.shade || 0,
            glaze: this.glazeOf(enemy, actor) });
        this.looks = () => (this.table() ? Object.values(this.table().actors).map(actor => [actor.id, actor.name]).sort((a, b) => a[1].localeCompare(b[1], this.deps.i18n.locale)) : []);
        this.CERBERUS_MOUTHS = CERBERUS_MOUTHS;
    }

    settings(owner) { return (typeof owner === 'object' && owner.settings) || {}; }

    glazeOf(enemy, actor) {
        const runeGlaze = this.deps.stageNewRunes.glazeOf(enemy);
        if (runeGlaze) return runeGlaze;
        if (enemy.critter === 'gold' && actor.sourceId === OBJECT_MONSTER_GOLD_SLIME) return null;
        return this.deps.combatIncidents?.glazeOf(enemy) ?? null;
    }

    /** The roster actor an enemy shows: the look picked in the test panel, its own look (or the look it wears for now,
     * data wears), or (a story boss) its asset key. */
    actorFor(owner, enemy) {
        const data = this.table();
        if (!data) return null;
        const look = enemy.spriteVariantId || enemy.monsterVisualId;
        const override = data.actors[this.settings(owner).stageMonsterLook];
        if (override) return override;
        const actor = data.actors[data.wears[look] || look] || data.actors[enemy.bossAssetKey];
        return this.activeLook(owner, enemy, actor, look);
    }

    activeLook(owner, enemy, actor, look) {
        if (!actor) return null;
        if (actor.id === 'bossAct5') return this.haken ??= this.hakenLook(actor);
        if (enemy.isBoss) {
            return this.useMobileBossArt(owner, enemy, actor.id) ? this.mobileBossActor(actor) : actor;
        }
        if (this.hasObjectArt(enemy,look)) return this.objectActor(actor, look, enemy);
        return this.deps.useStoryMonsterArt?.(owner, enemy) ? this.mobileActor(actor) : actor;
    }

    // Both stage styles share the druid from the opening. Keep the combat clock and reach
    // from the generated roster, with new anchors for the staff and the fallen body.
    hakenLook(actor) {
        const frame = { w: 200, h: 156, feet: [96, 150] };
        return { ...actor, ...frame, sheetPath: 'assets/stage-story/', version: 'haken-1',
            height: 137, width: 85, gait: 'legs', still: true, walkMs: [880], walkCols: 1,
            death: { ...frame, cols: 4, ms: [120, 370, 440, 520] } };
    }

    hasObjectArt(enemy,look) {
        if(!Object.hasOwn(OBJECT_MONSTER_BODY,look))return false;
        if(this.deps.useObjectMonsterArt?.())return true;
        // The classic aliases give shield knights, archers and wardens the same deacon.
        return look.startsWith('wood-') && enemy.explorationPack?.startsWith('object-');
    }

    useMobileBossArt(owner, enemy, actorId) {
        return this.deps.useStoryMonsterArt?.(owner, enemy) ||
            (this.deps.useObjectMonsterArt?.() && Object.hasOwn(MOBILE_HIVE_BOSS_ART, actorId));
    }

    mobileBossActor(actor) {
        if (!this.mobileBossLooks.has(actor)) this.mobileBossLooks.set(actor, createMobileBossLook(actor, this.lookScale(actor)));
        return this.mobileBossLooks.get(actor);
    }

    objectActor(actor, baseLook, enemy) {
        const eliteLook = enemy.isElite ? OBJECT_MONSTER_ELITE_VARIANTS[baseLook] : null;
        const look = baseLook === 'act1-slime' && enemy.critter ? OBJECT_MONSTER_GOLD_SLIME : (eliteLook ?? baseLook);
        if (this.objectLooks.has(look)) return this.objectLooks.get(look);
        const [width, height] = OBJECT_MONSTER_BODY[look];
        const frame = objectMonsterFrame(look);
        const objectClips = OBJECT_MONSTER_ANIMATION[look] ?? {};
        const object = { ...actor, ...frame, ...objectMonsterTimings(actor, objectClips, frame), id: `object-32-${look}`, sourceId: look,
            objectBody: true, objectClips, width, height,
            sheetPath: OBJECT_MONSTER_ART.path, version: objectClips.version ?? OBJECT_MONSTER_ART.version };
        if(!this.deps.useObjectMonsterArt?.())object.dotScale=actor.height*this.lookScale(actor)/height;
        this.objectLooks.set(look, object);
        return object;
    }

    mobileActor(actor) {
        if (this.mobileLooks.has(actor)) return this.mobileLooks.get(actor);
        const body = PRO_16_MONSTER_BODY[actor.id];
        const mobile = body ? this.proMobileActor(actor, body) : this.previousMobileActor(actor);
        this.mobileLooks.set(actor, mobile);
        return mobile;
    }

    previousMobileActor(actor) {
        const { id } = actor;
        const storyBody = STORY_16_MONSTER_BODY[id];
        const nativeBody = storyBody || FIRST_ACT_BODY[id] ||
            (WISP_VISUAL.test(id) ? WISP_BODY : null) || (ROOT_WEAPON_VISUAL.test(id) ? ROOT_BODY : null);
        if (!nativeBody) return actor;
        const [size, x, y, width, height] = nativeBody;
        const artId = storyBody ? `story-16-${id}` : `act1-16-${id.replace(/^act1-/, '')}`;
        return { ...actor, id: artId, sourceId: id, w: size, h: size, feet: [x, y], width, height,
            dotScale: MOBILE_MONSTER_ART_DOT, version: storyBody ? 'pixellab-story-1' : 'pixellab-act1-1' };
    }

    /** @param {readonly [number, number, number, number, number]} body */
    proMobileActor(actor, body) {
        const [size, x, y, width, height] = body;
        const walkMs = actor.walkMs.length === 6 ? actor.walkMs : repeatedFrameTimes(6, this.sum(actor.walkMs) / 6);
        const { attackMs, impactFrame } = actor;
        const strikeMs = this.proAttackTimes(attackMs, impactFrame);
        return { ...actor, id: 'forest-pro-' + actor.id, sourceId: actor.id, w: size, h: size, feet: [x, y],
            width, height, dotScale: MOBILE_MONSTER_ART_DOT, version: 'pixellab-forest-pro-2', walkMs, walkCols: 6,
            attackMs: strikeMs, attackCols: 6, impactFrame: 3 };
    }

    proAttackTimes(durations, impactFrame) {
        if (durations.length === 6 && impactFrame === 3) return durations;
        const windUp = this.sum(durations.slice(0, impactFrame));
        const recover = this.sum(durations.slice(impactFrame + 1));
        return [...repeatedFrameTimes(3, windUp / 3), durations[impactFrame], ...repeatedFrameTimes(2, recover / 2)];
    }

    letGo(id, pair) {
        if (pair.mobilePictures) {
            for (const picture of pair.mobilePictures) this.deps.stagePictures.closePicture(picture);
            this.sheets.delete(id);
            return;
        }
        this.deps.stagePictures.closePicture(pair.walk);
        if (pair.idle) this.deps.stagePictures.closePicture(pair.idle);
        if (pair.hit) this.deps.stagePictures.closePicture(pair.hit);
        if (pair.attack) this.deps.stagePictures.closePicture(pair.attack);
        if (pair.special) this.deps.stagePictures.closePicture(pair.special);
        if (pair.death) this.deps.stagePictures.closePicture(pair.death);
        if (pair.forms) this.deps.stagePictures.closePicture(pair.forms);
        this.sheets.delete(id);
    }

    /** Past KEEP sheets, lets go of the idle ones, longest ago first. Sheets on screen stay whatever their number: dropping one
     * meant fetching and decoding it again on the next frame. Their painted frames and composed poses stay in their own caches
     * (the pictures are the same when the sheet comes back) until those need the room. */
    trim() {
        if (this.sheets.size <= this.KEEP) return;
        const idle = [...this.sheets].filter(this.idlePair).sort((a, b) => a[1].at - b[1].at);
        for (const [id, pair] of idle.slice(0, this.sheets.size - this.KEEP)) this.letGo(id, pair);
    }

    /** 지도가 바뀔 때 부른다(js/canvas-stage-warmup.js). enemies: 그 지도에 서 있는 몬스터 모두. 그 외형의 그림을 미리 불러 풀어
     * 둔다(화면에 나올 때 기다리지 않게). 지난 지도의 그림은 방금까지 그려졌으므로 조금 뒤에 놓는다(sweepLooks). 지도에 나중에
     * 나타나는 몬스터(파도, 덧무리)의 그림은 처음 그려질 때 불러오고, KEEP장을 넘으면 오래 안 그린 것부터 놓는다(trim). */
    keepFor(owner, enemies) {
        const data = this.table();
        if (!data) return;
        this.tick = this.deps.performance.now();
        const looks = new Map();
        for (const enemy of enemies) {
            const actor = this.actorFor(owner, enemy);
            if (actor) looks.set(actor.id, actor);
        }
        if (woodsmanArena(owner) && enemies.some(chartWoodsman)) {
            for (const { look } of this.deps.WOODSMAN_BATTLE.stumps.summons) looks.set(look, data.actors[look]);
        }
        this.mapLooks = new Set(looks.keys());
        this.sweepAt = this.tick + stageCache.HOT_MS * 2;
        for (const actor of looks.values()) this.pairOf(actor);
    }

    /** keepFor가 건 때가 됐다: 이 지도의 무리가 아닌 그림 가운데 한동안 그려지지 않은 것을 놓는다. */
    sweepLooks() {
        this.sweepAt = 0;
        for (const entry of [...this.sheets]) if (this.idlePair(entry)) this.letGo(entry[0], entry[1]);
    }

    /** { walk, attack, special, death } once the sheets decode (attack and special are null for an actor without that art), 'loading' meanwhile,
     * also while a sheet that failed to arrive waits to be fetched again (js/canvas-stage-pictures.js; until 2026-11-11 a failed file drew the
     * older art for the whole visit). The defeat sheet is not waited for: a deploy
     * without it draws the old death (drawDeath reads its own readiness). */
    pairOf(actor) {
        let pair = this.sheets.get(actor.id);
        if (!pair) {
            // 쓴 때를 적고 나서 묶음을 줄인다: 0으로 넣고 줄이면 방금 넣은 묶음이 가장 오래된 것으로 뽑혀 바로 버려졌고, 그림을 비운
            // 묶음은 '불러오지 못함'으로 읽혀 그 몬스터가 예전 그림으로 그려졌다(2026-10-13: 한 번의 플레이에서 열다섯 번째 모습부터 모두).
            pair = this.openPair(actor);
            this.sheets.set(actor.id, pair);
            this.trim();
        }
        pair.at = this.tick;
        if (actor.mobileBoss) return pair.idle.ready ? pair : 'loading';
        if (actor.objectBody) return pair.still.ready ? pair : 'loading';
        return pair.walk.ready && this.readySheet(pair.attack) && this.readySheet(pair.special) ? pair : 'loading';
    }

    /** Starts decoding the actor's sheets; the ones it has no art for are null. */
    openPair(actor) {
        if (actor.mobileBoss) return this.openMobileBossPair(actor);
        if (actor.objectBody) return this.openObjectPair(actor);
        const sheet = (has, clip) => (has ? this.load(actor.id + '-' + clip + '.png', actor.version, actor.sheetPath) : null);
        const forms = actor.id === 'pinnacle_observer' ? this.load(this.OBSERVER_FORMS, actor.version, actor.sheetPath) : null;
        const formActor = forms ? { ...actor, w: 216, feet: [111, 167] } : null;
        return { walk: sheet(true, 'walk'), attack: sheet(actor.attackMs, 'attack'), special: sheet(actor.special, 'special'),
            idle: sheet(actor.idleMs, 'idle'), hit: sheet(actor.hitCols, 'hit'),
            death: sheet(actor.death, 'death'), forms, formActor, at: this.tick };
    }

    openObjectPair(actor) {
        const sheet = suffix => this.load(`${actor.sourceId}${suffix}.png`, actor.version, actor.sheetPath);
        const still = sheet('');
        const idle = actor.objectClips.idle ? sheet('-idle') : null;
        const walk = actor.objectClips.walkUsesIdle ? idle : (actor.objectClips.walk ? sheet('-walk') : null);
        const attack = actor.objectClips.attack ? sheet('-attack') : null;
        const death = actor.objectClips.death ? sheet('-death') : null;
        return { still, idle, walk, attack, death, mobilePictures: [still, idle, walk === idle ? null : walk, attack, death].filter(Boolean), at: this.tick };
    }

    openMobileBossPair(actor) {
        const pictures = new Map();
        const clips = Object.entries(actor.mobileBoss.clips).map(([key, { file }]) => {
            if (!pictures.has(file)) pictures.set(file, this.load(file, actor.version, ''));
            return [key, pictures.get(file)];
        });
        return { ...Object.fromEntries(clips), mobilePictures: [...pictures.values()], at: this.tick };
    }

    /** The walk clip's frame: by the clock for clips made to play at their own pace and for monsters that fly, else by the
     * dots walked (a loop per stride). */
    walkFrame(enemy, actor, p) {
        if (this.AIRBORNE.includes(actor.gait) || actor.pace === 'time') return this.deps.monsterMotion.frameAt(actor.walkMs, (p.now + this.seedOf(enemy) * 137) % this.sum(actor.walkMs));
        return Math.floor(this.frac(this.deps.stageStride.walked(enemy, p.now) / actor.stride) * actor.walkMs.length);
    }

    /** The strike or its wind-up from the attack sheet (a boss's special from its special sheet). A monster without attack art
     * keeps its standing picture. */
    striking(enemy, actor, p) {
        const strike = actor.attackMs ? this.deps.monsterMotion.attackFrame(enemy, actor, p.now, p.moving) : null;
        return strike ? { clip: strike.clip, index: strike.index, hop: strike.bob, strikeFrame: strike.strikeFrame } : null;
    }

    /** { clip, index, hop, breath }: the strike, else hanging in the air or flying on, else the walk clip, else standing with a
     * breath. */
    poseOf(enemy, actor, p, pair) {
        if (actor.mobileBoss) return this.mobileBossPose(enemy, actor, p, pair);
        const strike = this.striking(enemy, actor, p), lift = this.hangs(actor) ? this.hangLift(enemy, p) : 0;
        if (strike) return lift ? { ...strike, hop: (strike.hop || 0) + lift } : strike;
        if (pair?.hit?.ready && p.flash) return { clip: 'hit', index: 0 };
        return this.passivePose(enemy, actor, p, pair, lift);
    }

    passivePose(enemy, actor, p, pair, lift) {
        if (this.hangs(actor)) return { ...this.rest(actor), hop: lift };
        const idle = pair?.idle?.ready;
        if (p.moving || (!idle && this.AIRBORNE.includes(actor.gait))) return { clip: 'walk', index: this.walkFrame(enemy, actor, p) };
        if (idle) {
            if (!actor.objectBody && this.deps.uiDisplay.reducedEffects()) return { clip: 'idle', index: 0 };
            const phase = (p.now + this.seedOf(enemy) * 137) % this.sum(actor.idleMs);
            return { clip: 'idle', index: this.deps.monsterMotion.frameAt(actor.idleMs, phase) };
        }
        return { ...this.rest(actor), breath: this.frac((p.now + this.seedOf(enemy) * 211) / this.BREATH_MS) < 0.45 };
    }

    mobileBossPose(enemy, actor, p, pair) {
        return this.striking(enemy, actor, p) || (p.moving
            ? { clip: 'walk', index: this.walkFrame(enemy, actor, p) }
            : this.mobileBossIdlePose(enemy, actor, p, pair));
    }

    mobileBossIdlePose(enemy, actor, p, pair) {
        const clock = p.now + this.seedOf(enemy) * 137, baseMs = this.sum(actor.idleMs);
        const other = pair.idleAlternate?.ready ? actor.mobileBoss.clips.idleAlternate.ms : [];
        const phase = clock % (baseMs + this.sum(other));
        if (phase < baseMs) return { clip: 'idle', index: this.deps.monsterMotion.frameAt(actor.idleMs, phase) };
        return { clip: 'idleAlternate', index: this.deps.monsterMotion.frameAt(other, phase - baseMs) };
    }

    /** Veila's cast takes its wind-up and release from the same clock as the normal attack clips. */
    observerPose(owner, enemy, actor, p) {
        if (p.afterimage) return enemy.hp <= enemy.maxHp / 2 ? { clip: 'forms', index: 1 } : this.poseOf(enemy, actor, p);
        if (!owner.enemies.includes(enemy)) return { clip: 'forms', index: 0 };
        if (Number.isInteger(p.openingFrame)) return { clip: 'forms', index: p.openingFrame };
        if (!p.awakened) return this.observerCombatPose(enemy, actor, p);
        const strike = this.deps.monsterMotion.attackFrame(enemy, this.OBSERVER_CAST, p.now, p.moving);
        if (this.deps.uiDisplay.reducedEffects()) {
            return { clip: 'forms', index: strike?.index === this.OBSERVER_CAST.impactFrame ? 2 : 1 };
        }
        return { clip: 'forms', index: strike ? this.OBSERVER_FORM_COLS + strike.index : 1, hop: this.hangLift(enemy, p) };
    }

    observerCombatPose(enemy, actor, p) {
        const strike = this.striking(enemy, actor, p);
        if (strike) return { ...strike, hop: 0 };
        if (this.deps.uiDisplay.reducedEffects()) return this.rest(actor);
        const elapsed = (p.now + this.seedOf(enemy) * 137) % this.sum(this.OBSERVER_IDLE_MS);
        return { clip: 'walk', index: this.deps.monsterMotion.frameAt(this.OBSERVER_IDLE_MS, elapsed) };
    }

    visiblePose(owner, enemy, actor, p, pair) {
        const held = this.deps.stageNewRunes.heldAt(enemy);
        const time = held === null ? p : { ...p, now: held, moving: false };
        if (!pair.forms?.ready || enemy.monsterVisualId !== 'pinnacle_observer' || owner.currentZoneId !== this.deps.BEYOND_BOUNDARY_UNLOCK_BOSS_ID) {
            return this.poseOf(enemy, actor, time, pair);
        }
        return this.observerPose(owner, enemy, actor, time);
    }

    /** The working surface (the art's own dots, one dot = one px), cleared for a picture of this size. */
    surface(width, height) {
        if (!this.work) this.work = this.deps.document.createElement('canvas');
        if (this.work.width < width) this.work.width = width;
        if (this.work.height < height) this.work.height = height;
        const ctx = this.work.getContext('2d');
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, width, height);
        return ctx;
    }

    /** One frame painted one colour (the rim, the flash of a hit): the frame's own cell only, kept in a cache capped by area.
     * A whole painted sheet per colour used to be kept with every pair (50 MB after eight regions). When everything kept is
     * on screen the frame is painted on a scratch surface and not kept. The frame sits at the canvas's top left. */
    tintedFrame(pair, actor, pose, colour) {
        const key = `${actor.id}|${pose.clip}|${pose.index}|${colour}`, kept = this.tints.cachedValue(key, this.tick);
        if (kept) return kept;
        const pixels = actor.w * actor.h, keeping = this.tints.cacheRoomFor(pixels, this.tick);
        const canvas = keeping ? this.deps.document.createElement('canvas') : (this.tintWork || (this.tintWork = this.deps.document.createElement('canvas')));
        canvas.width = actor.w;    // 크기를 넣으면 비워진다
        canvas.height = actor.h;
        const ctx = canvas.getContext('2d'), cell = this.cellOf(actor, pose);
        ctx.drawImage(pair[pose.clip].source, cell.x, cell.y, actor.w, actor.h, 0, 0, actor.w, actor.h);
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, actor.w, actor.h);
        if (keeping) this.tints.cacheKeep(key, canvas, pixels, this.tick);
        return canvas;
    }

    /** The frame's rows in bands [from, until, dx, dy]: the whole frame, or (a breath) the upper body a dot lower. */
    bands(actor, pose) {
        if (!pose.breath) return [[0, actor.h, 0, 0]];
        const cut = Math.max(1, actor.feet[1] - Math.round(actor.height * 0.55));
        return [[0, cut, 0, 1], [cut, actor.h, 0, 0]];
    }

    /** Stamps the bands of one frame from `image` (a sheet, or a one-colour copy of the frame: then frame.x and y are 0), moved
     * by `shift` dots. */
    stamp(ctx, image, frame, shift) {
        for (const [from, until, dx, dy] of frame.rows) {
            ctx.drawImage(image, frame.x, frame.y + from, frame.w, until - from, frame.pad + dx + shift[0], frame.pad + from + dy + shift[1], frame.w, until - from);
        }
    }

    /** Where a clip's frame sits in its sheet (a grid, `cols` to a row). */
    cellOf(actor, pose) {
        if (pose.clip === 'still') return { x: 0, y: 0 };
        const cols = actor.mobileBoss ? actor.mobileBoss.clips[pose.clip].cols : this.legacyCols(actor, pose.clip);
        return { x: (pose.index % cols) * actor.w, y: Math.floor(pose.index / cols) * actor.h };
    }

    legacyCols(actor, clip) {
        if (clip === 'death') return actor.death.cols;
        return clip === 'forms' ? this.OBSERVER_FORM_COLS
            : clip === 'attack' ? actor.attackCols
                : clip === 'special' ? actor.special.cols
                    : clip === 'idle' ? actor.idleCols
                        : clip === 'hit' ? actor.hitCols : actor.walkCols;
    }

    /** The pose on the working surface: the rim (the silhouette a dot out on four sides; a look without its own dark line gets a
     * black line there and the rim a dot further out), the frame, over it the dark of a figure not yet shown (look.shade) and the
     * pale flash of a hit. Returns the size drawn and the room left around the cell (dots). */
    compose(pair, actor, pose, look) {
        const pad = this.PAD, width = actor.w + pad * 2, height = actor.h + pad * 2, ctx = this.surface(width, height);
        const frame = { ...this.cellOf(actor, pose), w: actor.w, pad, rows: this.bands(actor, pose) };
        const own = { ...frame, x: 0, y: 0 }; // 한 가지 색 프레임은 제 칸만 담은 그림이다
        const inked = this.inkedLook(actor);
        if (look.outline) {
            const rim = this.tintedFrame(pair, actor, pose, look.outline.color);
            ctx.globalAlpha = look.outline.alpha;
            for (const shift of inked ? this.RIM : this.RIM_OUTER) this.stamp(ctx, rim, own, shift);
            ctx.globalAlpha = 1;
        }
        if (!inked) {
            const line = this.tintedFrame(pair, actor, pose, this.INK);
            for (const shift of this.RIM) this.stamp(ctx, line, own, shift);
        }
        this.stamp(ctx, pair[pose.clip].source, frame, this.RIM_NONE);
        if (look.glaze) {
            ctx.globalAlpha = look.glaze.alpha;
            this.stamp(ctx, this.tintedFrame(pair, actor, pose, look.glaze.color), own, this.RIM_NONE);
            ctx.globalAlpha = 1;
        }
        if (look.shade > 0) {
            ctx.globalAlpha = Math.min(1, look.shade);
            this.stamp(ctx, this.tintedFrame(pair, actor, pose, this.SHADE), own, this.RIM_NONE);
        }
        if (look.flash > 0) {
            ctx.globalAlpha = Math.min(1, Number(look.flash));
            this.stamp(ctx, this.tintedFrame(pair, actor, pose, this.FLASH), own, this.RIM_NONE);
        }
        return { width, height, pad, canvas: ctx.canvas, fixed: false };
    }

    /** Only discrete poses recur exactly. Partial hit flashes and the dark figure of an entrance (its rim grows frame by frame)
     * keep the live working surface (''). The rim is told by its colour and strength (all compose reads of it). */
    frameKey(actor, pose, look) {
        const flash = look.flash > 0 ? Math.min(1, Number(look.flash)) : 0;
        if (look.shade > 0 || (flash > 0 && flash < 1)) return '';
        const rim = look.outline ? look.outline.color + '@' + look.outline.alpha : '', glaze = look.glaze ? look.glaze.color + '@' + look.glaze.alpha : '';
        return `${actor.id}|${pose.clip}|${pose.index}|${pose.breath ? 1 : 0}|${rim}|${flash}|${glaze}`;
    }

    /** Keep an immutable copy, never cache the shared mutable work canvas. Position, mirroring, alpha and scaling remain live.
     * When every kept pose is on screen the new one is drawn from the work canvas and not kept. */
    picture(pair, actor, pose, look) {
        const key = this.frameKey(actor, pose, look);
        if (!key) return this.compose(pair, actor, pose, look);
        const kept = this.frames.cachedValue(key, this.tick);
        if (kept) return kept;
        const size = this.compose(pair, actor, pose, look), pixels = size.width * size.height;
        if (!this.frames.cacheRoomFor(pixels, this.tick)) return size;
        const canvas = this.deps.document.createElement('canvas');
        canvas.width = size.width; canvas.height = size.height;
        canvas.getContext('2d').drawImage(size.canvas, 0, 0, size.width, size.height, 0, 0, size.width, size.height);
        const result = { ...size, canvas, fixed: true };
        this.frames.cacheKeep(key, result, pixels, this.tick);
        return result;
    }

    /** Keep body bounds, health bars and every pose at the same field size. */
    bodyDot(enemy, actor, tile) {
        const size=isBellVisitor(enemy) ? .8 : fieldSize(enemy);
        return this.deps.stageActors.scaleFor(tile) * this.lookScale(actor) * size;
    }

    /** The roster already includes boss enlargement. Keep only the entrance animation. */
    dotFor(enemy, actor, p) {
        return this.bodyDot(enemy, actor, p.tile) * (p.spawnScale || 1) / this.deps.getBossDrawScale(enemy);
    }

    /** 그 외형을 그리는 배율(data/stage-view.js STAGE_MONSTER_SCALE, js/combat-grid.js getStageLookScale). 표에 없으면 1. */
    lookScale(actor) {
        if (actor.dotScale !== undefined) return actor.dotScale;
        if (!this.scales.has(actor.id)) this.scales.set(actor.id, this.deps.getStageLookScale(actor.id));
        return this.scales.get(actor.id);
    }

    /** Stable body dimensions in screen pixels, excluding weapons, hopping and entrance scaling. */
    bodySize(owner, enemy, tile) {
        const actor = this.actorFor(owner, enemy);
        if (!actor) return null;
        const dot = this.bodyDot(enemy, actor, tile);
        return { halfW: actor.width * dot / 2, h: actor.height * dot };
    }

    shadow(ctx, actor, p, dot, hop) {
        const air = this.AIRBORNE.includes(actor.gait), rx = Math.round(actor.width * (air ? 0.26 : 0.38)) - Math.min(6, hop || 0);
        this.deps.stageRings.shadow(ctx, { x: p.x, y: p.y, dot }, Math.max(6, rx), air ? 0.2 : 0.34);
    }

    /** Draws a roster monster with its feet on (p.x, p.y). p as in monsterActors.draw, plus (a boss entrance) p.shade: how dark
     * the figure is (0 to 1) and p.rim: { color, alpha } its rim meanwhile. False → not in the roster, the stage is off, or its
     * pictures are missing here. */
    draw(owner, ctx, enemy, p) {
        this.tick = this.deps.performance.now();
        if (this.sweepAt && this.tick > this.sweepAt) this.sweepLooks();
        const actor = this.actorFor(owner, enemy), pair = actor ? this.pairOf(actor) : null;
        if (!pair) return false;
        const dot = this.dotFor(enemy, actor, p);
        if (pair === 'loading') { this.shadow(ctx, actor, p, dot, 0); return true; }
        if (p.parting && !actor.mobileBoss) return this.partingPose(ctx, enemy, actor, p, pair);
        const visible = this.visiblePose(owner, enemy, actor, p, pair);
        const acting = stageActorCastActing(this.deps,enemy,actor);
        const pose = this.counterPose(enemy,pair) || this.shownPose(enemy, actor, p, pair, { visible, acting });
        this.drawRosterPose(ctx,enemy,actor,{p,pair,pose,dot,acting});
        return true;
    }

    // The parley uses the same sheet and feet, without an attack, target outline or cast light.
    partingPose(ctx, enemy, actor, p, pair) {
        const step = p.parting.step;
        const walk = step > 0 && step < 1;
        const clip = walk || !pair.idle?.ready ? 'walk' : 'idle';
        if (!pair[clip]?.ready) return false;
        const index = walk ? Math.floor((1 - step) * actor.walkMs.length) : this.passivePose(enemy, actor, p, pair, 0).index;
        this.blitClip(ctx, enemy, actor, p, { source: pair[clip].source, index,
            clip: { w: actor.w, h: actor.h, feet: actor.feet, cols: this.legacyCols(actor, clip) } });
        return true;
    }

    // Use the authored flinch during the opening, keeping the same ground anchor and hit cells.
    counterPose(enemy,pair) {
        if (!enemy.counterUntil || !pair.hit?.ready || this.deps.uiDisplay.reducedEffects()) return;
        const now=this.deps.bossAttackView.now();
        if (now>=enemy.counterUntil) return;
        const entry=this.deps.bossMoves.live(now).find(row=>row.source===enemy && row.move.answer?.success);
        if (entry && now-entry.move.answer.at<450) return {clip:'hit',index:0};
    }

    shownPose(enemy, actor, p, pair, { visible, acting }) {
        const pose = acting?.frame === undefined ? visible : this.castPose(actor, visible, acting.frame);
        return actor.mobileBoss && !pair[pose.clip]?.ready ? this.mobileBossIdlePose(enemy, actor, p, pair) : pose;
    }

    castPose(actor, visible, frame) {
        if (actor.objectClips?.attack) return { ...visible, clip: 'attack', index: objectMonsterCastFrame(frame, actor) };
        if (!actor.mobileBoss || !actor.special) return { ...visible, clip: 'attack', index: frame };
        const { impactFrame, frames, motionKey } = actor.special;
        const indices = [0, Math.floor(impactFrame / 2), impactFrame - 1, impactFrame, Math.min(impactFrame + 1, frames - 1), frames - 1];
        return { ...visible, clip: motionKey, index: indices[frame], strikeFrame: impactFrame };
    }

    paintedPose(actor, pair, pose) {
        if (!actor.objectBody || pose.clip === 'still') return pose;
        const picture = pair[pose.clip];
        if (picture?.ready && picture.width === actor.w * this.legacyCols(actor, pose.clip) && picture.height === actor.h) return pose;
        return { ...pose, clip: 'still', index: 0 };
    }

    reflectedPose(ctx,size,clip,{left,top,dot}) {
        if(this.deps.uiDisplay.reducedEffects())return;
        const offset=Math.max(2,Math.round(size.width*dot*.07));
        ctx.save();
        ctx.globalAlpha*=.24;
        this.deps.stageDots.blit(ctx,size.canvas,clip,{x:left-offset,y:top,scale:dot},size.fixed);
        ctx.restore();
    }

    propsInFront(ctx, actor, pose, at, repaint) {
        if (at.p.siphon) drawSiphon(ctx, actor, pose, at);
        if (at.p.cradle) shelter(ctx, actor, pose, at, repaint);
    }

    actorLift(actor, pose, painted) {
        const lift = actor.objectBody ? objectMonsterLift(actor.gait, pose.clip, pose.index, painted.clip !== 'still') : 0;
        return (pose.hop || 0) + lift;
    }

    drawRosterPose(ctx,enemy,actor,{p,pair,pose,dot,acting}) {
        const painted = this.paintedPose(actor, pair, pose);
        const hop = this.actorLift(actor, pose, painted);
        const art = pose.clip === 'forms' ? pair.formActor : actor;
        const size = this.picture(pair, art, painted, this.lookOf(enemy, p, art));
        this.shadow(ctx, actor, p, dot, hop);
        drawCastGround(ctx, acting, p, p.projection);
        this.deps.noteEnemyDrawnHeight(enemy, actor.height * dot);   // 뛰는 높이는 넣지 않는다: 체력 막대가 걸음마다 따라 튄다
        const west = !actor.frontFacing && this.deps.stageView.facing(enemy, p.facing) === 'west';
        const effects = this.effectScales(enemy, actor, p, dot);
        this.notePlacement(enemy, actor, p, { dot: effects.dot, west, hop, frame: pose.index, clip: pose.clip, strikeFrame: pose.strikeFrame });
        ctx.save();
        if (west) { ctx.translate(p.x * 2, 0); ctx.scale(-1, 1); }
        const position = this.castPosition(p, effects.cast, acting);
        if (p.cargo) wearJar(ctx, p.cargo, actor, pose, { dot, position, hop, west, p });
        const left = this.deps.monsterMotion.snap(position.x - (size.pad + art.feet[0]) * dot);
        const top = this.deps.monsterMotion.snap(position.y - (size.pad + art.feet[1] + hop) * dot);
        const rim = castRimOf(acting);
        if (rim) this.castHalo(ctx, { pair, art, pose: painted, rim }, { x: left + size.pad * dot, y: top + size.pad * dot, dot, p: p.projection });
        const clip={ x: 0, y: 0, w: size.width, h: size.height };
        if(enemy.fieldForm==='reflection')this.reflectedPose(ctx,size,clip,{left,top,dot});
        const at = { x: left, y: top, scale: dot };
        this.deps.stageDots.blit(ctx, size.canvas, clip, at, size.fixed);
        if (!enemy.isBoss) fieldAttire(ctx,enemy,{x:position.x,y:position.y-hop*dot},actor.height*dot,dot);
        if (enemy.isBoss) this.propsInFront(ctx, actor, pose, { dot, position, hop, west, p },
            () => this.deps.stageDots.blit(ctx, size.canvas, clip, at, size.fixed));
        if (acting) this.castAccent(ctx, {acting,actor,enemy,west}, {x:position.x,y:position.y-hop*dot,axis:p.x,dot:effects.dot,projection:p.projection});
        ctx.restore();
    }

    effectScales(enemy, actor, p, dot) {
        if (!actor.mobileBoss) return { dot, cast: dot / (actor.dotScale ?? 1) };
        const legacy = this.dotFor(enemy, actor.mobileBoss.legacy, p);
        return { dot: legacy, cast: legacy };
    }

    /** A casting actor's rim in screen dots (its art may be drawn below one pixel a dot): a lilac band inside a dark one. */
    castHalo(ctx, { pair, art, pose, rim }, at) {
        const px = Math.max(1, Math.round((at.p?.tileH || 26) / 26)), from = { x: 0, y: 0, w: art.w, h: art.h };
        ctx.save();
        ctx.globalAlpha *= rim.alpha;
        for (const [colour, rings] of [[rim.ink, this.HALO_INK], [rim.color, this.RIM_OUTER]]) {
            const tint = this.tintedFrame(pair, art, pose, colour);
            const fixed = tint !== this.tintWork; // a kept tint never changes, so its enlarged copy is reused
            for (const [dx, dy] of rings) this.deps.stageDots.blit(ctx, tint, from, { x: at.x + dx * px, y: at.y + dy * px, scale: at.dot }, fixed);
        }
        ctx.restore();
    }

    castAccent(ctx, {acting,actor,enemy,west}, position) {
        if ((actor.sourceId ?? actor.id) === 'act9-chorus-bulbs') {
            const bud = actor.objectBody ? OBJECT_MONSTER_ART.chorusBud : actor.id === 'forest-pro-act9-chorus-bulbs' ? PRO_16_CHORUS_BUD
                : actor.dotScale === undefined ? undefined : STORY_16_CHORUS_BUD;
            const at = chorusBloomOrigin(position, position.dot, bud);
            this.chorusSockets.set(enemy, {x:west?position.axis*2-at.x:at.x,y:at.y,projection:position.projection});
            position = { ...position, bud };
        }
        drawActorCastAccent(ctx,acting,position,position.dot,this.deps.uiDisplay.reducedEffects());
    }

    chorusMouth(enemy, projection) {
        const mouth = this.chorusSockets.get(enemy);
        return mouth?.projection === projection ? mouth : null;
    }

    castPosition(p,dot,acting) {
        if (!acting || this.deps.uiDisplay.reducedEffects()) return p;
        return { x:p.x+Math.round(acting.dx*dot), y:p.y+Math.round(acting.dy*dot) };
    }

    /** 보스는 쓰러진 뒤 흐른 시간, 일반 몬스터는 쓰러짐 연출의 진행률로 프레임을 고른다.
     * 발과 그림자를 같은 자리에 두고, 시트를 아직 쓸 수 없으면 기존 사라짐 연출로 돌아간다. */
    drawDeath(owner, ctx, enemy, p) {
        this.tick = this.deps.performance.now();
        const actor = this.actorFor(owner, enemy);
        if (!actor?.death) return false;
        const pair = this.pairOf(actor);
        if (pair === 'loading' || !pair.death?.ready) return false;
        const death = actor.death, sheet = pair.death;
        const elapsed = enemy.isBoss ? Math.max(0, p.deathMs) : (p.deathProgress ?? 0) * this.sum(death.ms);
        const index = this.deps.monsterMotion.frameAt(death.ms, elapsed);
        const glaze = p.glaze || (actor.objectBody && this.glazeOf(enemy, actor));
        this.blitClip(ctx, enemy, actor, p, { source: sheet.source, clip: death, index, glaze });
        return true;
    }

    /** 보스가 서 있던 자리에 쓰러짐처럼 그리는 다른 그림의 한 장(다시 일어나는 보스, js/canvas-stage-story.js). art = { source 그림,
     * clip 칸 w, h, 발 자리 feet, 한 줄의 칸 수 cols(없으면 frames), index 프레임 }. 무대가 꺼졌거나 그 보스의 무대 외형이 없으면 false. */
    drawClip(owner, ctx, enemy, p, art) {
        this.tick = this.deps.performance.now();
        const actor = this.actorFor(owner, enemy);
        if (!actor) return false;
        this.blitClip(ctx, enemy, actor.mobileBoss?.legacy ?? actor, p, art);
        return true;
    }

    /** 그림 한 장(art, drawClip과 같다)을 그 보스의 배율, 그림자, 바라보는 쪽으로 발 자리에 찍는다(테두리와 흰빛은 두르지 않는다). */
    blitClip(ctx, enemy, actor, p, art) {
        const { source, clip, index, glaze } = art, dot = this.dotFor(enemy, actor, p), cols = clip.cols || clip.frames;
        const from = { x: (index % cols) * clip.w, y: Math.floor(index / cols) * clip.h, w: clip.w, h: clip.h };
        const at = { x: this.deps.monsterMotion.snap(p.x - clip.feet[0] * dot), y: this.deps.monsterMotion.snap(p.y - clip.feet[1] * dot), scale: dot };
        this.shadow(ctx, actor, p, dot, 0);
        ctx.save();
        if (!actor.frontFacing && this.deps.stageView.facing(enemy, p.facing) === 'west') { ctx.translate(p.x * 2, 0); ctx.scale(-1, 1); }
        if (art.rival) paintRival(ctx, this.deps.stageDots, art, from, at);
        else this.deps.stageDots.blit(ctx, source, from, at, true);
        if (glaze) {
            const tint = this.tintedFrame({ death: { source } }, { ...actor, ...clip }, { clip: 'death', index }, glaze.color);
            ctx.globalAlpha *= glaze.alpha;
            this.deps.stageDots.blit(ctx, tint, { ...from, x: 0, y: 0 }, at, true);
        }
        ctx.restore();
    }

    notePlacement(enemy, actor, p, pose) {
        if (!enemy.isBoss) return;
        const strikeFrame = actor.mobileBoss?.legacy.impactFrame ?? pose.strikeFrame ?? actor.impactFrame;
        this.placements.set(enemy.id, { x: p.x, y: p.y, ...pose, actor: actor.sourceId ?? actor.id, strikeFrame, at: this.tick });
        // 쓰러진 보스의 자리는 지운다(2026-10-26: 한 판에 만난 보스마다 하나씩 남았다). placementOf는 1초 안의 자리만 돌려준다.
        if (this.placements.size > 8) for (const [id, placed] of this.placements) if (this.tick - placed.at > 1000) this.placements.delete(id);
    }

    /** Where a boss was last drawn (this second): { x, y (feet), dot, west, strikeFrame }, or null. */
    placementOf(id) {
        const placed = this.placements.get(id);
        return placed && this.deps.performance.now() - placed.at < 1000 ? placed : null;
    }

    /** Visual origin only: it never creates another enemy, hitbox or target. */
    headOrigin(id, head, fallback) {
        const placed = Number.isInteger(head) && this.placementOf(id);
        if (!placed || placed.actor !== 's6_beast_cerberus' || head < 0 || head > 2) return fallback;
        const frame = placed.clip === 'attack' ? placed.frame : placed.strikeFrame;
        const [x, y] = this.CERBERUS_MOUTHS[frame][head];
        return { x: placed.x + (placed.west ? -1 : 1) * (x - 129) * placed.dot,
            y: placed.y + (y - 143) * placed.dot, dot: placed.dot, west: placed.west };
    }
}

export function createStageRoster(deps) {
    const instance = new StageRoster(deps);
    return Object.freeze({ draw: instance.draw.bind(instance), drawDeath: instance.drawDeath.bind(instance), drawClip: instance.drawClip.bind(instance), looks: instance.looks, keepFor: instance.keepFor.bind(instance), placementOf: instance.placementOf.bind(instance), headOrigin: instance.headOrigin.bind(instance), chorusMouth: instance.chorusMouth.bind(instance), bodySize: instance.bodySize.bind(instance), actorFor: instance.actorFor.bind(instance) });
}
