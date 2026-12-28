import { ancientArenaId, isProgressionBoss } from '../common/boss-role.mjs';
import { CHAOS_SHADOW } from '../data/clear-values.mjs';
import { chartBossRecorded } from '../common/atlas-journal.mjs';
import { createStageNpcs } from '../rendering/stage-npcs.mjs';
import { createStoryText } from '../rendering/story-text.mjs';
import { LIVE_MS, LINE, TONES } from '../rendering/story-presentation-values.mjs';
import { ease } from '../rendering/entrance-timing.mjs';

/** The story frame slides in over inMs with the first held line and out over outMs after the last (2026-11-19). */
const STORY_FRAME = Object.freeze({ inMs: 250, outMs: 300 });

/** Act title card over the upper battlefield, like an area name in an ARPG: entering (or loading into) a story act
 * shows "액트 N" and the act name. It waits while a story or tutorial popup is open, so it is not spent behind it.
 * Bosses keep the battlefield's own banner (drawBossAnnouncement).
 * On the room stage it also plays the story's lines (data/story-journal.js), one at a time after the card: the hero's
 * words and a boss's own words (“…”) in a speech bubble over the one speaking, so it is clear who talks; the guide of
 * the entry room, a side room's inscription and the narration of a boss fight (「…」) in a band where the card stands.
 * Acts and trials speak in their rooms, the endgame boss fights (STORY_ENDGAME_ENCOUNTERS) at the boss.
 * The NPC of an act's or a trial's entry room stands there when the stage has its picture (data/stage-view.js STAGE_NPC_ART)
 * and speaks in a bubble too (pressing it opens its window). While the entry room's greeting or a cleared map's ending waits
 * or plays, the game pauses as for a story popup (greeting, read by js/ui.js): the hero stands and listens instead of running
 * on, and an act's ending is told in its own boss room before the next act.
 * Read-only: it watches game state; nothing here touches combat state.
 */
class ActTitleCard {
    constructor(deps) {
        this.deps = deps;
        this.npcs = createStageNpcs(deps);
        this.text = createStoryText(deps);
        this.ACT = Object.freeze({ showMs: 3600, kickerColour: '#e0c27e', titleColour: '#e9e2cf' });

        this.LIVE_MS = LIVE_MS;
        this.LINE = LINE;
        this.CARRY = new Set(['defeat', 'farewell', 'class']);
        this.GREET = Object.freeze({ keys: new Set(['wake', 'spot', 'npc', 'reply']), maxMs: 32000 });
        this.TONES = TONES;

        this.zone = undefined;
        this.pending = null;
        this.card = null;
        this.frameAt = 0;
        this.line = null;
        this.watchedAt = 0;
        this.trackedAt = 0;
        this.place = null;
        this.watchedRun = null;
        this.covered = false;
        this.holding = false;
        this.framed = 0;
        this.framedAt = 0;
        this.greetSpent = 0;
        this.npcHead = null;
        this.woodsmanLine = null;
        this.queue = [];
        this.spoken = new Set();
        this.runs = new WeakMap();
        this.LOGGED = new Set(['hero', 'npc', 'boss']);
        this.storyAt = (key, lines) => (lines ? { place: key, ...lines } : null);
        this.guideHere = () => this.deps.actExplorationDoors.storyGuide(this.zone);
        this.hushed = () => typeof this.deps.openingJourney === 'object' && this.deps.openingJourney.hushes();
        this.rescuing = run => run.packs.some(pack => pack.rescue && pack.aliveIds.length > 0);
        this.inGuideRoom = run => { const map = this.deps.actExplorationDoors.stageMap(run), room = this.deps.actExplorationDoors.room(run); return !!map && !!room && room === this.deps.actExplorationDoors.guideRoom(run, map); };
        this.greets = row => !!row && this.GREET.keys.has(row.key) && row.zone === this.zone;
        this.ends = row => !!row && this.CARRY.has(row.key) && row.zone === this.zone;
        this.beforeFight = row => !!row?.prelude && row.zone === this.zone;
        this.NPC_MARK_MS = 1000;

        this.npcMark = { at: -Infinity, id: null, on: false };
        this.npcRows = () => (typeof this.deps.STORY_NPCS === 'object' ? Object.values(this.deps.STORY_NPCS) : []);

    }

    actOf(zoneId) {
        return Number.isInteger(zoneId) && zoneId >= 0 && zoneId < this.deps.STORY_ACTS.length ? this.deps.STORY_ACTS[zoneId] : null;
    }

    popupOpen() {
        const overlay = typeof this.deps.document === 'object' ? this.deps.document.getElementById('tutorial-overlay') : null;
        return !!overlay && overlay.classList.contains('active');
    }

    /** A window over the battlefield (story popup, act reward, dialog, selection window): a line waits behind it rather than
     * play unseen. */
    storyCovered() {
        return typeof this.deps.document === 'object' && !!this.deps.document.querySelector('.tutorial-overlay.active, dialog[open], .selection-overlay, #loop-cinematic:not([data-mode="auto"])');
    }

    watchZone(owner) {
        if (owner.currentZoneId === this.zone) return;
        // A greeting or battle cry left on screen belongs to the room we just left.
        if (this.line && !this.CARRY.has(this.line.key)) this.line = null;
        this.zone = owner.currentZoneId;
        const act = this.actOf(this.zone);
        this.card = null;
        // Act number and name only: the act's one-line subtitle repeats the goal panel (and ran under it on phones).
        this.pending = act ? { style: this.ACT, kicker: this.deps._t('액트 {displayAct}', { displayAct: act.displayAct }), title: this.deps._t(act.title) } : null;
    }

    track(owner, now) {
        this.watchZone(owner);
        if (this.card && now - this.card.startAt >= this.card.style.showMs) this.card = null;
        if (!this.card && this.pending && !this.popupOpen()) { this.card = { ...this.pending, startAt: now }; this.pending = null; this.deps.stageDirector.arrival(); }
        this.trackStoryLine(owner, now);
    }

    dropStoryLines(drop) {
        for (let i = this.queue.length - 1; i >= 0; i--) if (drop(this.queue[i])) this.queue.splice(i, 1);
    }

    /** Reading time advances only while the battlefield is uncovered. */
    trackReadingTime(now) {
        const waited = now - (this.trackedAt || now);
        this.trackedAt = now;
        const wasCovered = this.covered;
        this.covered = (this.line || this.queue.length) ? this.storyCovered() : false;
        // Both the current line and queued lines keep their unread time, including the frame that closes the window.
        if (this.covered || wasCovered) {
            if (this.line) this.line.startAt += waited;
            this.queue.forEach(entry => { entry.at += waited; });
        }
    }

    releaseSilence(owner, now) {
        if (this.line?.silent && now >= this.line.startAt) {
            this.line.silent = false;
            this.logStoryLine(owner, this.line);
        }
    }

    trackStoryLine(owner, now) {
        this.trackReadingTime(now);
        if (this.covered) return;
        this.leaveInscription(owner);
        this.releaseSilence(owner, now);
        this.sceneSound(now);
        if (this.line && now - this.line.startAt >= this.line.showMs) this.line = null;
        // Greetings and endings keep their place in the reading queue: the hero stands for them.
        this.dropStoryLines(entry => !this.CARRY.has(entry.key) && (entry.zone !== this.zone || (now - entry.at > this.LINE.staleMs && !this.GREET.keys.has(entry.key))));
        if (this.line || this.card || this.pending || !this.queue.length) return;
        this.beginLine(owner, now, this.queue.shift());
    }

    // Both the courtyard pulse and the trial cues wait while a menu interrupts the line.
    sceneSound(now) {
        const line = this.line;
        if (!line || line.heard || !line.sound) return;
        const age = now - line.startAt - line.sound.at;
        if (age < 0) return;
        line.heard = true;
        if (age <= 420) this.deps.playUiFeedbackSound(line.sound.id, line.sound.speed);
    }

    hearsHeartbeat(row) {
        const order = this.runs.get(this.watchedRun)?.act?.order;
        const heartbeat = order === 2 && ['npc', 'half'].includes(row.key);
        return row.revive || heartbeat;
    }

    soundFor(row) {
        if (this.hearsHeartbeat(row)) {
            return { id: 'sapBeat', at: this.deps.STAGE_BOSS_REVIVAL.beatMs, speed: 1 };
        }
        if (row.key !== 'defeat') return null;
        const act = this.runs.get(this.watchedRun)?.act?.order;
        if (act === 4) return { id: 'sapBeat', at: this.deps.STAGE_BOSS_REVIVAL.beatMs, speed: .72 };
        if (act === 10) return { id: 'woodBreak', at: 385, speed: .74 };
        if (row.zone === 'trial_4') return { id: 'inventoryMetal', at: 750, speed: .73 };
        if (row.zone === 'trial_5') return { id: 'trialThaw', at: 430, speed: 1 };
        return null;
    }

    leaveInscription(owner) {
        if (this.line?.key !== 'stele' && this.queue[0]?.key !== 'stele') return;
        const run = this.deps.actExplorationState.current(owner), doors = this.deps.actExplorationDoors;
        if (run && run === this.watchedRun && doors.inscriptionHere(run, doors.room(run))) return;
        if (this.line?.key === 'stele') this.line = null;
        this.dropStoryLines(entry => entry.key === 'stele');
    }

    beginLine(owner, now, row) {
        const lead = row.key === 'farewell' ? 620 : row.leadMs || 0;
        const silent = lead > 0;
        this.line = { ...row, silent, sound: this.soundFor(row), startAt: now + lead };
        if (!silent) this.logStoryLine(owner, this.line);
    }

    /** The line now on screen also goes to the combat log, short (2026-10-15 사용자: "전투로그에 캐릭터, 등장인물, 보스 대사 (마법사 :
     * 대사) 이렇게 간결하게", 설정 '대사 표시' showStoryLog): the hero by its class name, an NPC by its name after the title. */
    logStoryLine(owner, row) {
        if (!this.LOGGED.has(row.who) || owner.settings.showStoryLog === false) return;
        const speaker = row.speaker.split(' (')[0].split(', ').pop(), words = row.text.replace(/^“|”$/g, '');
        this.deps.addLog(`<b class="log-speaker" style="color:${row.colour}">${this.deps.escapeHTML(speaker)}</b> : ${this.deps.escapeHTML(words)}`, 'story-line', { noToast: true });
    }

    /** Queues a line once per loop and place (the act, trial or endgame boss whose story it is). row: key (wake, npc, stele,
     * intro, half, defeat, class, elite), who (hero, boss, npc, stele, narration), speaker, text, tone, and for a boss its id. */
    queueStoryLine(owner, row, now) {
        const id = `${owner.season || 1}:${this.place}:${row.key}`;
        if (!row.text || this.spoken.has(id)) return;
        this.spoken.add(id);
        const translated = this.deps._t(row.text), speaker = row.speaker ? this.deps._t(row.speaker) : row.speaker;
        // The object name is already above its inscription. Keep the closing attribution in the journal.
        const text = row.who === 'stele' ? translated.replace(/ ?[(（][^()（）]*[)）]([”」])$/u, '$1') : translated;
        const showMs = Math.min(this.LINE.maxMs, this.LINE.baseMs + [...text].length * this.LINE.perCharMs);
        this.queue.push({ ...row, text, speaker, zone: this.zone, colour: this.TONES[row.tone] || this.TONES.gold, at: now, showMs });
    }

    /** A boss line in “…” is the boss speaking; in 「…」 it is narration of the fight. */
    queueBossLine(owner, key, seen, text, { now, revive = null, caption = null, prelude = false }) {
        const who = text && text.startsWith('“') ? 'boss' : 'narration';
        this.queueStoryLine(owner, { key, who, speaker: seen.name, text, tone: 'crimson', bossId: seen.id, revive, caption, prelude }, now);
    }

    /** The map's story and the place its lines count under: an act's or a trial's by zone, an endgame boss fight's by zone id
     * (atlas maps share one zone: an apex boss's map names it in atlasStages, js/atlas-endgame.js zoneExtras). */
    storyEncounter(zoneId, owner) {
        const act = this.actOf(zoneId);
        if (act) return this.storyAt(zoneId, this.deps.STORY_ACT_ENCOUNTERS[act.order]);
        if (typeof zoneId !== 'string') return this.shadowEncounter(zoneId, owner);
        if (this.deps.STORY_TRIAL_ENCOUNTERS[zoneId]) return this.storyAt(zoneId, this.deps.STORY_TRIAL_ENCOUNTERS[zoneId]);
        const here = zoneId === this.deps.ATLAS.zoneId ? this.deps.getZone(zoneId) : null;
        if (here?.boardBoss) return this.storyAt('atlas-board-gate', { boss: this.deps.ATLAS_BOARD.text.boss, oneBoss: true });
        const key = this.bossStoryKey(here, zoneId, owner);
        // oneBoss: the stages of an endgame fight are bodies of one boss, so its intro greets the first body.
        return key && this.deps.STORY_ENDGAME_ENCOUNTERS[key] ? this.storyAt(key, { boss: this.deps.STORY_ENDGAME_ENCOUNTERS[key], oneBoss: true }) : null;
    }

    shadowEncounter(zoneId, owner) {
        if (owner.woodsmanSimulatorSeenLoop || !Number.isInteger(zoneId)) return null;
        const zone = this.deps.getZone(zoneId);
        if (zone?.type !== 'abyss' || zone.depth !== CHAOS_SHADOW.depth) return null;
        return this.storyAt(CHAOS_SHADOW.key, { boss: CHAOS_SHADOW, shadow: true });
    }

    bossStoryKey(here, zoneId, owner) {
        if (!here) return zoneId === 'pinnacle_observer' ? 'observer_boundary' : zoneId;
        const key = here.atlasStages;
        if (key !== 'pinnacle_observer') return key;
        const missing = this.deps.ATLAS.lore.bosses.some(row => row.id !== key && !chartBossRecorded(row.id, owner.atlas.endgame.kills, owner.journalEntries));
        return missing ? 'observer_unfinished' : key;
    }

    runWatch(run, owner) {
        if (!this.runs.has(run)) {
            const act = this.actOf(this.zone);
            // The kill awards the journal entry before the next frame sees the cleared run.
            const firstClear = act && (owner.season || 1) === 1 && !owner.journalEntries.includes('act_' + act.order);
            const story = this.storyEncounter(this.zone, owner);
            const ancient = this.ancientArena(story);
            const trial = this.deps.STORY_TRIAL_ENCOUNTERS[this.zone] ? this.zone : null;
            const rival = this.rivalFor(story);
            const outside = story?.place === 'outside_chaos_woodsman', shadow = !!story?.shadow;
            const staged = [act, ancient, trial, rival, outside, shadow].some(Boolean);
            this.runs.set(run, { story, act, ancient, trial, rival, outside, shadow, firstClear, staged, seen: new Map(), left: undefined });
        }
        return this.runs.get(run);
    }

    rivalFor(story) {
        return story?.oneBoss && this.deps.getZone(this.zone)?.rivalBlade ? this.zone : null;
    }

    ancientArena(story) {
        if (!story) return null;
        if (this.zone === 'pinnacle_observer') return story.place;
        if (this.zone !== this.deps.ATLAS.zoneId) return null;
        if (['woodsman', 'pinnacle_observer', 'observer_unfinished'].includes(story.place)) return story.place;
        return ancientArenaId(this.deps.ATLAS, story.place);
    }

    /** A fight that sends the hero on in the tick its boss falls (a season boss leaves no cleared map on screen): its fall
     * is told once the next map is up. */
    watchPassedRun(owner, run, now) {
        const passed = this.watchedRun && this.watchedRun !== run ? this.runs.get(this.watchedRun) : null;
        if (passed && passed.story && passed.story.boss && this.watchedRun.status === 'cleared') this.storyBossDown(owner, passed, now);
        this.watchedRun = run;
    }

    storyClassLore(owner) {
        return this.deps.STORY_CLASS_ORIGINS[owner.selectedClassId] || null;
    }

    ascentWatch() {
        const watch = this.watchedRun && this.runs.get(this.watchedRun);
        return watch?.story?.boss?.ascent ? watch : null;
    }

    watchDue(owner, run, now) {
        if (run !== this.watchedRun || now - this.watchedAt >= this.LINE.watchMs) return true;
        const watch = this.ascentWatch();
        if (watch && run.status === 'cleared') return !watch.endingSeen;
        return watch && !watch.seen.size && owner.enemies.some(isProgressionBoss);
    }

    /** The room-stage story of the map, looked at a few times a second. Not while the class is being chosen (the game waits
     * then): the hero's lines would be taken in the default class's words. */
    watchStory(owner, now) {
        const run = this.deps.actExplorationState.current(owner);
        // A new map is looked at at once: its greeting holds the hero before the first step.
        if (!this.watchDue(owner, run, now)) return;
        this.watchedAt = now;
        if (!owner.heroSelectionInitialized || this.deps.isLoopHeroSelectOpen()) return;
        this.watchPassedRun(owner, run, now);
        const watch = run ? this.runWatch(run, owner) : null;
        if (!watch?.story) return;
        this.place = watch.story.place;
        if (this.deps.actExplorationDoors.stageMap(run)) {
            this.watchStoryRooms(owner, run, watch.story, now);
            this.watchStoryGate(owner, run, watch, now);
        }
        this.watchStoryBoss(owner, run, watch, now);
    }

    watchStoryRooms(owner, run, story, now) {
        const room = this.deps.actExplorationDoors.room(run), stele = story.stele;
        if (room && room.role === 'entry') this.watchWake(owner, now);
        if (room && this.inGuideRoom(run)) this.watchEntryRoom(owner, story, now, run);
        if (stele && !stele.afterClear && this.deps.actExplorationDoors.inscriptionHere(run, room)) {
            this.queueStoryLine(owner, { key: 'stele', who: 'stele', speaker: stele.title, text: stele.bark, tone: 'cyan' }, now);
        }
    }

    /** The first return has its own conversation. Later trips alternate class and place lines. */
    npcLine(owner, npc) {
        const loop = owner.season;
        if (!loop || loop === 1) return this.firstMeetingLine(owner, npc);
        if (loop === 2 && npc.firstReturn) return npc.firstReturn;
        const byClass = npc.classBarks?.[owner.selectedClassId];
        if (byClass && loop % 2 === 0) return byClass;
        return npc.loopBark || byClass || npc.bark;
    }

    firstMeetingLine(owner, npc) {
        const late = owner.hakenBeltDropped || owner.hakenHiddenDead;
        return late && npc.lateRescue ? npc.lateRescue : npc.bark;
    }

    /** From loop 2 the hero wakes alone. Only the selected class speaks in the empty well. */
    queueHeroMuse(owner, story, lore, now) {
        if (!lore || !story.npc || this.guideHere()) return;
        const text = story.npc.classBarks?.[owner.selectedClassId];
        this.queueStoryLine(owner, { key: 'npc', who: 'hero', speaker: lore.label, text, tone: 'gold' }, now);
    }

    firstAct(owner) { return this.actOf(this.zone)?.order === 1 && (owner.season || 1) === 1; }

    /** Loop 1's act 1: the hero's first words on getting up in the entry room (wakeLine). */
    watchWake(owner, now) {
        const lore = this.storyClassLore(owner);
        if (!this.hushed() && this.firstAct(owner) && lore) this.queueStoryLine(owner, { key: 'wake', who: 'hero', speaker: lore.label, text: lore.wakeLine, tone: 'gold' }, now);
    }

    /** The hero speaks first at the rescue, then again on recognizing Haken in the forest. */
    queueSpotLine(owner, lore, run, now, npc) {
        if (!lore) return;
        const text = owner.season === 2 ? npc?.firstReturnCall?.[owner.selectedClassId]
            : this.firstAct(owner) && this.rescuing(run) && lore.spotLine;
        if (text) this.queueStoryLine(owner, { key: 'spot', who: 'hero', speaker: lore.label, text, tone: 'gold' }, now);
    }

    /** The guide's room (guideRoom): the guide speaks and, after its first-meeting line (loop 1), the hero answers in its class's
     * words (classReplies are written to that line; from loop 2 the guide speaks other lines, 2026-10-15). While monsters strike
     * the guide (rescue) only the hero speaks: the guide's turn comes once they fall. */
    watchEntryRoom(owner, story, now, run) {
        if (this.hushed()) return;
        const lore = this.storyClassLore(owner), npc = this.guideHere();
        this.queueSpotLine(owner, lore, run, now, npc);
        this.queueHeroMuse(owner, story, lore, now);
        if (!npc || this.rescuing(run)) return;
        this.countNpcMeeting(owner, run);
        this.queueStoryLine(owner, { key: 'npc', who: 'npc', speaker: npc.name, text: this.npcLine(owner, npc), tone: npc.tone }, now);
        const reply = lore && (owner.season || 1) === 1 ? (npc.classReplies || {})[owner.selectedClassId] : null;
        if (reply) this.queueStoryLine(owner, { key: 'reply', who: 'hero', speaker: lore.label, text: reply, tone: 'gold' }, now);
    }

    /** The first look at the guide standing free in its room is one meeting (js/npc-shop.js meet: the NPC tab and the stock of its
     * shop), once per map run. The NPC tab shows from the first meeting on, with a dot while the NPC has an unlock to buy now. */
    countNpcMeeting(owner, run) {
        const watch = this.runs.get(run), npc = watch ? this.runNpc(owner, watch) : null;
        if (!npc || watch.met) return;
        // The actor may have been cached before the player intervened.
        if (this.firstAct(owner)) npc.line = this.firstMeetingLine(owner, watch.story.npc);
        watch.met = true;
        const tabShown = !!owner.unlocks.npcs;
        const tradeShown = this.deps.contentProgression.opening.canOpen(owner, 'tab-trade');
        this.deps.npcShop.meet(npc, this.zone);
        this.deps.contentProgression.opening.sync(owner);
        const tradeOpen = this.deps.contentProgression.opening.canOpen(owner, 'tab-trade');
        // 해금할 것이 있거나 진열대가 새로 놓였으면(만날 때마다 새로 놓인다, 1회차 첫 만남의 하켄만 닫혀 있다) NPC 탭에 점을 켠다.
        if (tradeOpen && this.deps.npcShop.stock(npc.id)) owner.noti.npcs = true;
        if (!tabShown || tradeShown !== tradeOpen) this.deps.updateTabUnlockButtons();
    }

    /** The run whose entry room greets the hero now: an active map with the hero in its entry room and no move command given
     * meanwhile (a command waives the greeting for the run). */
    greetingRun(owner) {
        const run = this.deps.actExplorationState.current(owner), watch = run ? this.runs.get(run) : null;
        if (!watch || run.status !== 'active' || watch.waived) return null;
        if (run.destination) { watch.waived = true; return null; }
        return this.inGuideRoom(run) ? run : null;
    }

    /** A cleared map still on screen (its boss fell, the departure waits) with no move command given. */
    endingRun(owner) {
        const run = this.deps.actExplorationState.current(owner);
        return run && run.status === 'cleared' && !run.destination ? run : null;
    }

    /** Whether the game holds for the story this frame: the entry room's greeting, or a cleared map's ending (the boss's fall and
     * the hero's words for it, 2026-10-15: they spilled into the next act's entry and kept the hero standing there for ~20 s),
     * waits or plays, and the hold has lasted less than GREET.maxMs of battlefield time. Behind a window (time not counted) it holds
     * only when windows pause the game: a game set to run behind windows walks on, and the lines play where the hero is once the
     * window closes. waited: ms since the last frame. */
    hasEndingLine() {
        return this.ends(this.line) || this.queue.some(this.ends);
    }

    waitsForLine(owner) {
        const greeting = (this.greets(this.line) || this.queue.some(this.greets)) && !!this.greetingRun(owner);
        return greeting || this.beforeFight(this.line) || this.queue.some(this.beforeFight)
            || (this.hasEndingLine() && !!this.endingRun(owner));
    }

    holdsGreeting(owner, waited) {
        if (!this.waitsForLine(owner)) { this.greetSpent = 0; return false; }
        if (this.covered) return !!owner.settings.pauseGameOnOverlay && this.greetSpent < this.GREET.maxMs;
        this.greetSpent += waited;
        return this.greetSpent < this.GREET.maxMs;
    }

    /** The colour the NPC speaks in (its tone in the act and trial lines). */
    npcTone(name) {
        const lines = [...Object.values(this.deps.STORY_ACT_ENCOUNTERS), ...Object.values(this.deps.STORY_TRIAL_ENCOUNTERS)].find(row => row.npc && row.npc.name === name);
        return lines ? lines.npc.tone : 'gold';
    }

    /** The run's NPC, found once: { id, name, title, tone, line } or null. */
    runNpc(owner, watch) {
        if (watch.npc !== undefined) return watch.npc;
        const said = this.guideHere(), row = said ? this.npcRows().find(npc => npc.name === said.name) : null;
        watch.npc = row ? { id: row.id, name: row.name, title: row.title, tone: this.npcTone(row.name), line: this.npcLine(owner, said) } : null;
        return watch.npc;
    }

    /** Adds the NPC to the battlefield's actors while the hero is in the entry room (js/canvas-act-exploration.js appendScenery),
     * so it stands in depth with the hero and the monsters. It stands on the entry room's post (js/act-exploration-rooms.js npcPost:
     * the back row, two cells from where the hero starts), where act 1's first monsters strike it from two cells away. Nobody
     * stands on its cell (js/act-exploration-doors.js guideCells). */
    appendNpc(owner, actors, state) {
        const run = this.deps.actExplorationState.current(owner), watch = run ? this.runs.get(run) : null;
        const npc = watch ? this.runNpc(owner, watch) : null, map = npc ? this.deps.actExplorationDoors.stageMap(run) : null;
        if (!map || !this.inGuideRoom(run)) return;
        watch.npcCell = watch.npcCell || this.deps.actExplorationRooms.npcPost(this.deps.actExplorationDoors.guideRoom(run, map));
        const point = state.gridProj.cellToScreen(watch.npcCell.gx, watch.npcCell.gy);
        actors.push({ kind: 'scenery', id: -3, x: point.x, y: point.y + state.gridProj.actorGroundOffsetY, npc, talkable: !this.rescuing(run) });
    }

    /** The idle frame shown now: the art's own frame times, looping. */

    /** Whether the NPC has an unlock to offer now, asked once a second. */
    npcOffers(npc, now) {
        if (this.npcMark.id !== npc.id || now - this.npcMark.at > this.NPC_MARK_MS) this.npcMark = { at: now, id: npc.id, kind: this.deps.contentUnlockUi.npcNews(npc) };
        return this.npcMark.kind;
    }

    /** The mark over the name in a dark square: three pale dots for a keyword not yet heard (js/content-progression-ui.js npcNews). */

    /** 1 just after a strike on the NPC, fading to 0 over the fx's duration; 0 when none is recent. */

    /** 그림 뒤에 깔리는 테: 한 색으로 칠한 그 프레임을 위아래 좌우로 한 도트씩 옮겨 찍는다. at = 그림을 찍는 자리와 배율. */

    /** The NPC facing the hero, its name over it in its colour (and the offer mark); remembers where it stands for a press. */

    /** The NPC drawn under a battlefield point (canvas CSS px) in the last frame, or null. */

    /** The hero's line when the last elite sealing the boss gate falls. */
    watchStoryGate(owner, run, watch, now) {
        const left = this.deps.actExplorationState.remainingElites(run), before = watch.left, lore = this.storyClassLore(owner);
        watch.left = left;
        if (before > 0 && left === 0 && lore && this.firstGateOfLoop(owner)) this.queueStoryLine(owner, { key: 'elite', who: 'hero', speaker: lore.label, text: lore.eliteLine, tone: 'gold' }, now);
    }

    /** The hero's gate line once a loop (2026-10-15: one sentence for every class, said in all ten acts, became noise; the opened gate
     * shows itself on the stage). */
    firstGateOfLoop(owner) {
        const id = `${owner.season || 1}:gate`;
        if (this.spoken.has(id)) return false;
        this.spoken.add(id);
        return true;
    }

    /** The boss of the last stage (act 4 fights two): the one the half and fall lines speak of, and an act's intro. */
    finalStoryPack(run) {
        return run.packs.reduce((last, pack) => pack.stage !== null && (!last || pack.stage > last.stage) ? pack : last, null);
    }

    finalStoryBoss(owner, run) {
        const last = this.finalStoryPack(run);
        return last ? owner.enemies.find(enemy => isProgressionBoss(enemy) && last.aliveIds.includes(enemy.id)) || null : null;
    }

    // A high-damage hit can resolve between two frames. Remember only the final
    // entrance the player saw, without starting the intro or pausing combat early.
    watchEntrance(run, watch) {
        const entrance = this.deps.actExplorationState.entrance(run);
        if (!entrance || watch.entrant) return;
        const last = this.finalStoryPack(run);
        if (last?.key === entrance.key) watch.entrant = last.waiting.find(isProgressionBoss);
    }

    /** ...and where it stands now (its middle cell, where a revival is drawn when it falls). */
    sighted(watch, boss, now) {
        if (watch.staged) watch.entrant = boss;
        if (!watch.seen.has(boss.id)) watch.seen.set(boss.id, { at: now, id: boss.id, name: this.deps.getEnemyDisplayName(boss) });
        const middle = this.deps.hasGridCell(boss) ? this.deps.getGridUnitCenter(boss) : null;
        return Object.assign(watch.seen.get(boss.id), middle ? { gx: middle.gx, gy: middle.gy } : {});
    }

    watchStoryBoss(owner, run, watch, now) {
        const lines = watch.story.boss;
        if (!lines) return;
        if (run.status === 'cleared') { this.storyBossDown(owner, watch, now); return; }
        const boss = watch.story.oneBoss ? owner.enemies.find(isProgressionBoss) : this.finalStoryBoss(owner, run);
        if (!boss) return this.watchEntrance(run, watch);
        const seen = this.sighted(watch, boss, now);
        if (lines.ascent) return this.watchAscent(owner, boss, seen, lines, now);
        watch.enteredAt ??= seen.at;
        if (now - watch.enteredAt >= this.LINE.introDelayMs) this.watchFight(owner, run, watch, boss, now);
    }

    watchFight(owner, run, watch, boss, now) {
        const seen = watch.seen.get(boss.id), lines = watch.story.boss;
        if (!this.deps.woodsmanBattle.owns(boss)) this.queueBossLine(owner, 'intro', seen, lines.intro, { now });
        if (this.pastMidpoint(owner, run, watch.story, boss)) {
            watch.halfAt ??= now;
            this.queueBossLine(owner, 'half', seen, lines.half, { now });
        }
    }

    // Only the first sight of a fresh fight holds combat. A save in mid-fight resumes at the thorns.
    watchAscent(owner, boss, seen, lines, now) {
        if (seen.at === now && boss.hp === boss.maxHp) {
            this.card = null;
            this.queueBossLine(owner, 'ascent', seen, lines.ascent, { now, prelude: true });
            this.queueBossLine(owner, 'intro', seen, lines.intro, { now, prelude: true });
        }
        if (boss.hp <= boss.maxHp * this.LINE.halfAt) this.queueBossLine(owner, 'half', seen, lines.half, { now });
    }

    // The chart counts its forms from zero. Act 4 instead has two different characters.
    pastMidpoint(owner, run, story, boss) {
        if (story.oneBoss && !boss.bossLifeId && boss.atlasPhaseCount > 1) {
            return boss.atlasPhase + 1 - boss.hp / boss.maxHp >= boss.atlasPhaseCount / 2;
        }
        if (story.oneBoss && boss !== this.finalStoryBoss(owner, run)) return false;
        return boss.hp <= boss.maxHp * this.LINE.halfAt;
    }

    /** Only a witnessed fight gets an ending. Loading an already cleared map must not replay it. */
    storyBossDown(owner, watch, now) {
        if (watch.entrant && !watch.seen.has(watch.entrant.id)) this.sighted(watch, watch.entrant, now);
        const seen = [...watch.seen.values()].pop(), act = watch.act;
        if (!seen || watch.endingSeen) return;
        watch.endingSeen = true;
        this.place = watch.story.place;
        this.endBattleLines(owner, watch, seen, now);
        if (watch.shadow) return this.queueStoryLine(owner, { key: 'defeat', who: 'narration', text: CHAOS_SHADOW.defeat, leadMs: CHAOS_SHADOW.leadMs }, now);
        const revive = this.revivalSpot(act, seen);
        this.queueBossLine(owner, 'defeat', seen, watch.story.boss.defeat, { now, revive, caption: watch.story.boss.caption });
        if (watch.story.boss.farewell) this.queueBossLine(owner, 'farewell', seen, watch.story.boss.farewell, { now });
        if (act) this.queueActReply(owner, watch, now);
    }

    queueActReply(owner, watch, now) {
        const lore = this.storyClassLore(owner);
        if (!lore) return;
        const loop = owner.season || 1, act = watch.act.order;
        // First sight of the healing, Bern's succession and the hand. The supply line and the veil can still be encountered again.
        if (!watch.firstClear && [2, 6, 10].includes(act)) return;
        const reply = watch.story.boss.returnReply;
        const text = loop > 1 && reply ? loop === 2 && reply[owner.selectedClassId] : lore.bossLines[act];
        if (text) this.queueStoryLine(owner, { key: 'class', who: 'hero', speaker: lore.label, text, tone: 'violet' }, now);
    }

    revivalSpot(act, seen) {
        if (!act || !this.deps.STAGE_BOSS_REVIVAL.bosses.includes(act.bossId) || !Number.isFinite(seen.gx)) return null;
        return { gx: seen.gx, gy: seen.gy, name: seen.name };
    }

    endBattleLines(owner, watch, seen, now) {
        if (watch.firstClear && [6, 10].includes(watch.act.order)) {
            // Bern's succession and the last branch need the preceding lines. The queue deduplicates lines already heard.
            for (const key of ['intro', 'half']) this.queueBossLine(owner, key, seen, watch.story.boss[key], { now });
            return;
        }
        const past = entry => entry && watch.seen.has(entry.bossId) && ['ascent', 'intro', 'half'].includes(entry.key);
        this.dropStoryLines(past);
        if (past(this.line)) this.line = null;
    }

    /** Uses the encounter's waiting clock, not a second timer. Pausing also pauses the spoken introduction.
     * The existing line renderer/log are reused; half-health and defeat lines keep their ordinary queue. */
    drawWoodsmanIntroduction(owner, ctx, scene) {
        const intro = this.deps.woodsmanBattle.introduction();
        if (!intro) { this.woodsmanLine = null; return false; }
        const age = intro.elapsedMs - this.deps.WOODSMAN_BATTLE.intro.revealMs;
        if (age < 0 || this.storyCovered()) return true;
        if (this.woodsmanLine?.woodsman !== intro.enemy || this.woodsmanLine.locale !== this.deps.i18n.locale) {
            this.woodsmanLine = { woodsman: intro.enemy, locale: this.deps.i18n.locale, who: 'boss', colour: this.TONES.crimson,
                speaker: this.deps.getEnemyDisplayName(intro.enemy), text: this.deps._t(this.deps.STORY_ENDGAME_ENCOUNTERS.woodsman.intro),
                showMs: this.deps.WOODSMAN_BATTLE.intro.speechMs };
            this.logStoryLine(owner, this.woodsmanLine);
        }
        this.woodsmanLine.startAt = scene.now - age;
        this.text.drawStoryLine({ line:this.woodsmanLine, npcHead:this.npcHead }, ctx, scene);
        return true;
    }

    /** Called once per battlefield frame, after the life bars and the damage numbers. scene: the battlefield's frame scene
     * (width, height, now, light = the hero's place, layout = the drawn enemies). */
    draw(owner, ctx, scene) {
        const waited = scene.now - (this.trackedAt || scene.now);
        this.frameAt = this.deps.Date.now();
        const unlooked = !this.line && !this.queue.length;
        this.track(owner, scene.now);
        this.watchStory(owner, scene.now);
        // A first line queued after track still needs the current window state for the greeting hold and the next frame.
        if (unlooked && (this.line || this.queue.length)) this.covered = this.storyCovered();
        this.holding = this.holdsGreeting(owner, waited);
        this.directStory(scene);
        if (!scene.observerScene && !this.drawWoodsmanIntroduction(owner, ctx, scene)) this.drawQueuedStory(ctx, scene);
        this.npcHead = null; // the guide's head is placed again by the next frame's actor layer, if it stands there
        return this.storyVictory();
    }

    storyVictory() {
        return this.endingPending() || this.line?.key === 'defeat' || this.queue.some(row => row.key === 'defeat');
    }

    /** The stage camera frames whoever speaks a line the hero stands for (2026-11-19); a line said during a fight gets nothing. */
    directStory(scene) {
        const line = this.holding && !this.card ? this.line : null;
        this.deps.stageDirector.speak(line ? this.storySpeaker(line, scene) : null);
    }

    partingFocus(cue, scene) {
        const actor = scene.projection.cellToScreen(cue.gx, cue.gy);
        // The tower opens above Elaha and the silver wheel turns above Arianrhod. Keep the skyline in the shot.
        const y = actor.y - scene.tileW * .5;
        const point = { x: (scene.light.x + actor.x) / 2, y: cue.ancient ? Math.min(y, scene.height / 3) : y };
        return { speaker: `parting${cue.enemy.id}`, who: 'plain', focus: { point } };
    }

    /** { speaker (who the camera is on), who ('plain' for narration, stele and guide lines: a lighter zoom on the hero), focus }. */
    storySpeaker(line, scene) {
        const hero = { hero: true };
        if (line.who === 'hero') return { speaker: 'hero', who: 'speaker', focus: hero };
        const cue = scene.storyCue;
        if (cue?.ended && line.who !== 'stele') return this.partingFocus(cue, scene);
        if (line.who === 'npc' && this.npcHead) return { speaker: 'npc', who: 'speaker', focus: { point: this.npcHead } };
        if (line.who !== 'boss') return { speaker: 'plain', who: 'plain', focus: hero };
        const row = (scene.layout || []).find(entry => entry.enemy && entry.enemy.id === line.bossId);
        return { speaker: `boss${line.bossId}`, who: 'speaker', focus: { enemy: row ? row.enemy : null, enemyId: line.bossId, fallback: hero } };
    }

    drawNpc(ctx, actor, state) {
        if(!this.npcs.ready(actor.npc.id))return;
        const speaking = this.line?.who === 'npc' || this.line?.key === 'reply';
        const marked = actor.talkable && !speaking ? this.npcOffers(actor.npc, state.now) : '';
        if (speaking && this.line.sound?.id === 'sapBeat') {
            const age = this.trackedAt - this.line.startAt;
            this.deps.bossRevive.underfoot(ctx, actor, state, { age, showMs: this.line.showMs }, this.deps.uiDisplay.reducedEffects());
        }
        this.npcHead=this.npcs.draw(ctx,actor,state,marked);
    }

    /** While the hero stands for a spoken line (holdsGreeting), thin bars and a soft shade frame the stage; a line said during a
     * fight holds nobody and gets none. */
    drawStoryFrame(ctx, scene) {
        const step = Math.max(0, scene.now - (this.framedAt || scene.now));
        this.framedAt = scene.now;
        const wanted = this.holding && !!this.line && !this.card && this.text.rich();
        this.framed = wanted ? Math.min(1, this.framed + step / STORY_FRAME.inMs) : Math.max(0, this.framed - step / STORY_FRAME.outMs);
        this.text.onScreen(ctx, scene, () => this.text.drawStoryFrame(ctx, scene, ease(this.framed)));
    }

    drawQueuedStory(ctx, scene) {
        this.drawStoryFrame(ctx, scene);
        if (this.card) this.text.onScreen(ctx, scene, () => this.text.drawTitleCard(this.card, ctx, scene.width, scene.height, scene.now));
        else if (this.line) this.text.drawStoryLine({ line:this.line, npcHead:this.npcHead }, ctx, scene);
    }

    showStoryActor(run, watch) {
        if (!watch?.staged || !watch.entrant) return false;
        if (run.status !== 'cleared') return !!watch.story.boss.ascent && watch.seen.size > 0;
        return !watch.endingSeen || this.hasEndingLine();
    }

    hasMovingScenery(watch) {
        return watch.ancient || watch.trial || watch.rival === 'rival_backedge' || [1, 2, 3, 4, 7, 8, 9, 10].includes(watch.act?.order);
    }

    // The moving scenery uses the same reading clock as the line, including time spent under a menu.
    // A map loaded after the kill shows the opened gate without replaying its movement.
    sceneryMoment(run) {
        const watch = this.runs.get(run);
        if (!watch || !this.hasMovingScenery(watch)) return null;
        const elapsed = (key, fallback) => {
            const atBoss = row => row?.key === key && row.bossId === watch.entrant?.id;
            if (atBoss(this.line)) return this.trackedAt - this.line.startAt;
            return this.queue.some(atBoss) ? 0 : fallback;
        };
        const half = watch.halfAt == null ? -1 : this.trackedAt - watch.halfAt;
        const end = run.status !== 'cleared' ? -1 : this.defeatTime(watch);
        return { now: this.trackedAt, still: this.deps.uiDisplay.reducedEffects(),
            ancient: watch.ancient, trial: watch.trial, rival: watch.rival, position: watch.seen.get(watch.entrant?.id),
            duration: this.line?.key === 'defeat' ? this.line.showMs : null,
            intro: elapsed('intro', watch.enteredAt == null ? -1 : this.trackedAt - watch.enteredAt - this.LINE.introDelayMs),
            half: elapsed('half', half), end: elapsed('defeat', end) };
    }

    defeatTime(watch) {
        return watch.endingSeen || !watch.entrant ? Infinity : 0;
    }

    // Actors are drawn before the story poll. Keep the entrance cell even for a lethal first hit.
    storyCue() {
        const run = this.watchedRun, watch = this.runs.get(run);
        if (!this.showStoryActor(run, watch)) return null;
        const enemy = watch.entrant, seen = watch.seen.get(enemy.id);
        const pos = seen ?? (this.deps.hasGridCell(enemy) ? this.deps.getGridUnitCenter(enemy) : null);
        if (!Number.isFinite(pos?.gx) || !Number.isFinite(pos.gy)) return null;
        return this.actorBeat(run, watch, pos);
    }

    actorBeat(run, watch, pos) {
        const enemy = watch.entrant, row = this.line || this.queue[0];
        const aside = watch.outside || ['pinnacle_sky', 'pinnacle_observer', 'observer_boundary', 'observer_unfinished'].includes(watch.ancient);
        const parley = aside || watch.ancient === 'woodsman' || !!watch.rival;
        return { run, enemy, trial: watch.trial, ancient: watch.ancient, rival: watch.rival, shadow: watch.shadow, aside, parley,
            gx: pos.gx, gy: pos.gy, key: row?.key, age: this.trackedAt - (row?.startAt ?? this.trackedAt),
            last: watch.endingSeen && !this.queue.some(this.ends), ended: watch.endingSeen,
            duration: row?.showMs, reduced: this.deps.uiDisplay.reducedEffects() };
    }

    // Cover the tick between the kill and the next story poll as well. A hidden tab never blocks a reward.
    endingPending() {
        const run = this.watchedRun;
        if (run?.status !== 'cleared' || this.deps.Date.now() - this.frameAt >= this.LIVE_MS) return false;
        const watch = this.runs.get(run);
        if (!watch?.staged || !(watch.seen.size || watch.entrant)) return false;
        return !watch.endingSeen || (this.holding && this.hasEndingLine());
    }

    /** Include the frame between a cinematic closing and the first queued line starting. A dormant stage never holds cards back. */
    busy() { return !!(this.card || this.pending || this.queue.length) && this.deps.Date.now() - this.frameAt < this.LIVE_MS; }

    /** The opening owns the hero from class selection until waking up, even before the first canvas frame.
     * An ordinary greeting only pauses combat while it is actually on screen. */
    greeting() {
        return this.hushed() || (this.holding && this.deps.Date.now() - this.frameAt < this.LIVE_MS);
    }

    /** True while a story line's bubble is on screen (the first start's lesson line steps aside for it, js/opening-journey-ui.js). */
    speaking() { return !!(this.line || this.woodsmanLine) && this.deps.Date.now() - this.frameAt < this.LIVE_MS; }
}

export function createActTitleCard(deps) {
    const instance = new ActTitleCard(deps);
    return Object.freeze({ draw: instance.draw.bind(instance), busy: instance.busy.bind(instance), greeting: instance.greeting.bind(instance), speaking: instance.speaking.bind(instance), storyCue: instance.storyCue.bind(instance), sceneryMoment: instance.sceneryMoment.bind(instance), endingPending: instance.endingPending.bind(instance), appendNpc: instance.appendNpc.bind(instance), drawNpc: instance.drawNpc.bind(instance), npcAt: instance.npcs.npcAt, hover: instance.npcs.hover });
}
