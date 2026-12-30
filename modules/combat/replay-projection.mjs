import { clearedSkyFloor, skyClimbLimit } from '../common/sky-tower.mjs';
import { optionalIncidents } from '../data/field-incidents.mjs';
import { repeatHunt, splitHunt, advanceHuntRoom } from './replay-hunt.mjs';
// Projection generates each reward afresh; only measured combat pace is carried forward.
const PACK_KINDS = ['boss', 'encounter', 'elite', 'ordinary'];
const NO_KILLS = Object.freeze({ full: 0, partial: 0, share: 0 });

export class ReplayProjection {
    constructor(owner, deps, rules) {
        this.owner = owner;
        this.deps = deps;
        this.rules = rules;
    }

    // 도전 구역에 들어가도 같은 본 지도를 측정한다. 이미 진행 중인 지도에서 시작한 정산도 동일하다.
    measuredRun(state) {
        const run = this.deps.actExplorationState.current(state);
        return run?.home?.main || run;
    }

    projectionZoneKey(state) {
        const zone = this.deps.getZone(state.currentZoneId);
        if (!zone) return String(state.currentZoneId);
        if (zone.type === 'atlasMap') {
            const map = state.atlas?.run?.map;
            if (!map) return 'atlas|closed';
            // 같은 등급이라도 씨앗, 위험 보정, 탐색 방식이 다르면 다시 잰다. 소수점 난수나 지침 UID로 쪼개지 않는다.
            const danger = Math.ceil((zone.mapHpMul * zone.mapDamageMul - 1) * 2);
            return JSON.stringify(['atlas', zone.atlasTier, state.atlas.run.appliedSeeds, map.tier, map.rarity, danger, zone.memoryTier,
                !!state.atlas.run.board, state.actExploration?.mode, state.settings.actExplorationMode]);
        }
        return `${zone.id}|${zone.name}|${zone.tier}|${zone.floor || 0}|${state.actExploration?.mode}`;
    }

    /** A fight or rule the projection does not model: an entry-ticket boss, the woodsman, a void rift, a hunt that stops at the map's end. */
    isProjectionHeldBack(state, handled) {
        const hunt = state.actExploration?.storyHunt;
        if (hunt?.remnant || (hunt && !hunt.paid && hunt !== handled)) return true;
        return this.requiresRealCombat(state);
    }

    requiresRealCombat(state) {
        if (this.needsExpeditionCombat(state)) return true;
        const rift = !!(state.voidRift && state.voidRift.active);
        return !!(state.inTicketBossFight || state.woodsmanBuildLock || rift || state.settings.mapCompleteAction === 'stop');
    }

    needsBellCombat(run,full) {
        return !!run.rooms && !run.source && !!run.objects?.entries.some(row =>
            row.kind === 'bell' && (row.chime || (row.phase === 'ready' && full)));
    }

    // Hand a newly discovered entrance back to movement, keeping already resolved kills.
    needsExpeditionCombat(state) {
        const run = state.actExploration;
        if (!run) return false;
        const full = run.mode === 'full' || (run.mode === 'manual' && state.settings.actExplorationMode === 'full');
        if (run.zoneId !== 'atlas_map') return this.needsBellCombat(run,full);
        if (run.source.pocket) return true;
        return full && state.atlas.run?.passages?.sites.some(site => !site.used);
    }

    isProjectionStopped(state) {
        return !!(this.rules.shouldStopBackgroundReplay(state) || state.backgroundStopReason);
    }

    isProjectionEligible(state, handled) {
        const zone = this.deps.getZone(state.currentZoneId);
        if (!zone || !this.deps.actExplorationState.current(state)) return false;
        if (!this.deps.rules.zoneTypes.includes(zone.type) && !this.repeatingFloor(state, zone)) return false;
        return !this.isProjectionHeldBack(state, handled) && !this.isProjectionStopped(state);
    }

    // 창공 등반을 소진하면 설정을 바꾸지 않아도 현재 층에서 사냥이 반복된다.
    repeatingFloor(state, zone) {
        if (zone.type === 'skyTower' && clearedSkyFloor(state.skyTower) >= skyClimbLimit(state.season)) return state.settings.mapCompleteAction !== 'stop';
        return state.settings.mapCompleteAction === 'repeatZone'
            && ['labyrinth', 'chaosRealm', 'underworld', 'skyTower'].includes(zone.type) && zone.floor >= 1;
    }

    // ------------------------------------------------------------------ measuring the real part
    projectionPackKind(pack) {
        if (pack.stage !== null && pack.stage !== undefined) return 'boss';
        if (pack.encounter) return 'encounter';
        return pack.eliteIds.length ? 'elite' : 'ordinary';
    }

    /** The living members of a pack, still waiting in their room or already in the fight. */
    projectionPackMembers(pack, state) {
        return pack.aliveIds.map(id => pack.waiting.find(enemy => enemy.id === id) || state.enemies.find(enemy => enemy.id === id))
            .filter(Boolean);
    }

    openProjectionCycle(run, state, atMs) {
        const packs = run.packs.filter(pack => !pack.objectId).map(pack => ({ pack, kind: this.projectionPackKind(pack),
            size: pack.aliveIds.length, hp: this.projectionPackMembers(pack, state).reduce((sum, enemy) => sum + (enemy.maxHp || 0), 0) }));
        return { key: this.projectionZoneKey(state), run, packs, startMs: atMs, deaths: state.loopDeaths || 0 };
    }

    countProjectionObjects(run) {
        const use = {};
        for (const row of (run.objects && run.objects.entries) || []) {
            const count = use[row.kind] || (use[row.kind] = { seen: 0, used: 0 });
            count.seen++;
            if (row.phase === 'spent') count.used++;
        }
        return use;
    }

    closeProjectionCycle(log, state, atMs) {
        const cycle = log.open;
        log.open = null;
        if (!cycle) return;
        const packs = cycle.packs.map(row => ({ kind: row.kind, size: row.size, hp: row.hp,
            killed: Math.max(0, row.size - row.pack.aliveIds.length) }));
        const closed = { key: cycle.key, ms: atMs - cycle.startMs, packs, objects: this.countProjectionObjects(cycle.run),
            deaths: Math.max(0, (state.loopDeaths || 0) - cycle.deaths), level: state.level || 1 };
        if (log.projectedMs > 0) this.noteProjectionSteadiness(log, closed);
        log.closed.push(closed);
        log.sinceMeasureMs = 0;
    }

    /** Life killed in one measured cycle, the pace measure next to its time. */
    cycleKilledHp(cycle) {
        return cycle.packs.reduce((sum, row) => sum + row.hp * row.killed / Math.max(1, row.size), 0);
    }

    /** A real map measured after the projection began, against the calibration it refines: inside the calibration's own spread
     * on both time and life killed, the hero is steady and is measured less often (isProjectionRemeasureDue); outside, every
     * remeasure rule applies again at once. Session state only (the projection log is never saved). */
    noteProjectionSteadiness(log, cycle) {
        const calibration = log.cache.get(cycle.key), rules = this.deps.rules;
        if (!calibration || !(cycle.ms > 0)) return;
        const inside = (value, mean, spread) => Math.abs(value - mean) <= Math.max(rules.steadyBandSpreads * spread, rules.steadyBandFloor * mean);
        const steady = inside(cycle.ms, calibration.cycleMs, calibration.cycleMsSpread)
            && inside(this.cycleKilledHp(cycle), calibration.killedHp, calibration.killedHpSpread);
        log.steady = steady ? Math.min(rules.steadyStreakCap, log.steady + 1) : 0;
    }

    readProjectionPackModel(cycles) {
        const model = {};
        for (const kind of PACK_KINDS) {
            const rows = cycles.flatMap(cycle => cycle.packs.filter(row => row.kind === kind && row.size > 0));
            if (!rows.length) continue;
            const partial = rows.filter(row => row.killed > 0 && row.killed < row.size);
            model[kind] = { full: rows.filter(row => row.killed >= row.size).length / rows.length, partial: partial.length / rows.length,
                share: partial.length ? partial.reduce((sum, row) => sum + row.killed / row.size, 0) / partial.length : 0 };
        }
        // Content rooms are route targets like elite packs (atlas measurement: 38 of 38 cleared).
        model.encounter = model.encounter || model.elite || model.ordinary || NO_KILLS;
        return model;
    }

    /** Two maps cannot measure a rare kind, so each follows its offline rule: supply chests open only by hand (never
     * offline), pots and crates share one measured break rate, and a sealed chest or an ambush on the route uses its own rate
     * once enough were seen, else how much of the map the route covers (the ordinary packs' full-kill rate). */
    readProjectionObjectRates(cycles, packs) {
        const total = kinds => cycles.reduce((sum, cycle) => kinds.reduce((acc, kind) => {
            const use = cycle.objects[kind];
            return use ? { seen: acc.seen + use.seen, used: acc.used + use.used } : acc;
        }, sum), { seen: 0, used: 0 });
        const props = total(['pot', 'crate']), coverage = (packs.ordinary || NO_KILLS).full;
        const route = kind => { const seen = total([kind]); return seen.seen >= this.deps.rules.objectSampleMin ? seen.used / seen.seen : coverage; };
        const breakRate = props.seen ? props.used / props.seen : 0;
        const full=this.owner.game.settings.actExplorationMode==='full';
        const optional=Object.fromEntries(optionalIncidents.map(key=>[key,full ? route(key) : 0]));
        return { chest: 0, ...optional, pot: breakRate, crate: breakRate, sealed: route('sealed'), ambush: route('ambush') };
    }

    /** Newest first: every cycle at the hero's newest level, and older ones only while too few or too short were measured. A hero
     * that grows (the first hour of a loop levels every minute) is projected at its newest pace, a steady one on every cycle. */
    selectCalibrationCycles(cycles, requireClears) {
        const picked = [], newest = cycles.length ? cycles[cycles.length - 1].level : 0;
        let measuredMs = 0;
        for (let index = cycles.length - 1; index >= 0; index--) {
            // 같은 층의 실패 전 표본은 버리고, 이후 연속 완주한 판만 다시 쓴다.
            if (requireClears && !this.clearedFloor(cycles[index])) break;
            const enough = picked.length >= this.deps.rules.minCycles && measuredMs >= this.deps.rules.minMeasuredMs;
            if (enough && cycles[index].level < newest) break;
            picked.push(cycles[index]);
            measuredMs += cycles[index].ms;
        }
        return { cycles: picked, measuredMs, level: newest };
    }

    clearedFloor(cycle) {
        const bosses = cycle.packs.filter(row => row.kind === 'boss' && row.size > 0);
        return !cycle.deaths && bosses.length > 0 && bosses.every(row => row.killed === row.size);
    }

    /** Mean map time and life killed per map. A cycle from an older level counts half as much per level behind the newest: a
     * growing hero's newest maps are its pace (the first hour of a loop: map time 140 s at level 8, 58 s at level 15), older
     * ones only fill the minimum. A steady hero's cycles share one level and count evenly. */
    readProjectionPace(cycles, level) {
        const rows = cycles.map(cycle => ({ weight: 0.5 ** Math.max(0, level - cycle.level), ms: cycle.ms, hp: this.cycleKilledHp(cycle) }));
        const total = rows.reduce((sum, row) => sum + row.weight, 0);
        const mean = field => rows.reduce((sum, row) => sum + row.weight * row[field], 0) / total;
        const spread = (field, at) => Math.sqrt(rows.reduce((sum, row) => sum + row.weight * (row[field] - at) ** 2, 0) / total);
        const cycleMs = mean('ms'), killedHp = mean('hp');
        // The same weights measure the spread the steadiness band reads (noteProjectionSteadiness).
        return { cycleMs, killedHp, cycleMsSpread: spread('ms', cycleMs), killedHpSpread: spread('hp', killedHp) };
    }

    /** Pace only: never a reward. Null until the zone has enough whole cycles, and enough time in them. */
    readProjectionCalibration(log, key, requireClears) {
        const { cycles, measuredMs, level } = this.selectCalibrationCycles(log.closed.filter(cycle => cycle.key === key && cycle.ms > 0), requireClears);
        if (cycles.length < this.deps.rules.minCycles || measuredMs < this.deps.rules.minMeasuredMs) return null;
        const packs = this.readProjectionPackModel(cycles);
        return { key, level, ...this.readProjectionPace(cycles, level), packs, objects: this.readProjectionObjectRates(cycles, packs),
            deathRate: Math.min(1, cycles.reduce((sum, cycle) => sum + cycle.deaths, 0) / cycles.length) };
    }

    /** Every whole cycle of the zone so far, so a cycle measured again during the projection refines the pace. */
    readyProjectionCalibration(log, state, realMs) {
        if (realMs < this.deps.rules.minRealMs || !this.isProjectionEligible(state, repeatHunt(state.actExploration))) return null;
        const zone = this.deps.getZone(state.currentZoneId), key = this.projectionZoneKey(state);
        const repeat = this.repeatingFloor(state, zone);
        const calibration = this.readProjectionCalibration(log, key, repeat);
        if (!calibration || (zone.type === 'atlasMap' && !calibration.packs.boss?.full)) {
            log.cache.delete(key);
            log.steady = 0;
            return null;
        }
        log.cache.set(key, calibration);
        return calibration;
    }

    /** advanceCombatReplay calls this after every real tick. A run that was not there before closes the last cycle and opens a
     * new one; returns true when the projection takes over at this map's start, so the real slice stops exactly here. A cycle
     * due to be measured is measured first: taking over here would hand it straight back (no progress, 0.1 s per round trip). */
    observeReplayCycle(replay, state) {
        const log = replay.projection, run = log ? this.measuredRun(state) : null;
        if (this.observeHunt(replay, state)) return true;
        if (!this.startsMeasurement(run, log, state)) return false;
        if (!this.loadoutChanged(log, state)) this.closeProjectionCycle(log, state, replay.processedMs);
        log.run = run;
        log.open = this.openProjectionCycle(run, state, replay.processedMs);
        const calibration = this.readyProjectionCalibration(log, state, replay.processedMs - log.projectedMs);
        log.active = calibration && !this.isProjectionRemeasureDue(replay, calibration, state) ? calibration : null;
        log.fresh = !!log.active;
        return !!log.active;
    }

    // Compare the worn gear and selected attacks at map boundaries. Experience
    // and bag contents are not changes of loadout. Never carry a mixed sample.
    loadoutChanged(log, state) {
        const { equipment, activeSkill, mobilitySkill, equippedSupports, equippedSummonSkills, skillAutoRules } = state;
        const key = this.deps.getPersistentBuildSignature({ equipment, activeSkill, mobilitySkill, equippedSupports,
            equippedSummonSkills, skillAutoRules, skills: [state.equippedBasicSkill, state.basicSkillElement] });
        if (key === log.loadout) return false;
        log.loadout = key;
        log.closed.length = 0;
        log.cache.clear();
        log.steady = 0;
        return true;
    }

    startsMeasurement(run, log, state) {
        return run && !run.arrival && run !== log.run && !state.actExploration?.source?.pocket;
    }

    observeHunt(replay, state) {
        const log = replay.projection;
        if (!log?.split) return false;
        const action = advanceHuntRoom(log.split, replay, state, this.deps);
        if (action === 'stop') log.split = null;
        if (action !== 'resume') return false;
        log.active = log.split.calibration;
        log.fresh = true;
        return true;
    }

    // ------------------------------------------------------------------ projecting one map
    /** The next map at once: travel time is in the measured cycle. A completion has already set out: it is on its way
     * (moveTimer) with the next map laid out for arrival (or none outside a mapped zone), and that map is the one entered.
     * Setting out again would build a second map and throw the first away. A death sets out too, but its departure is stamped
     * before the projected clock moves on (the exploration motion clock, the arrival grace), so the map it laid out was entered a
     * whole map's time late and the real maps measured from there ran shorter with fewer kills (the legal build that falls on
     * every map, 2026-11-19). After a death (fell) the hero therefore sets out again as before, and the defeat's own departure
     * lays no map out (backgroundDefeatLaysNoMap): this departure builds the one map entered. With the random stream aligned the
     * state after it equals the two-map version's. */
    beginProjectedEncounter(fell) {
        const run = this.deps.actExplorationState.current(this.owner.game);
        if (fell || !(this.owner.game.moveTimer > 0) || (run && !run.arrival)) this.deps.startMoving(false);
        this.owner.game.moveTimer = 0;
        this.deps.startEncounterRun();
    }

    /** Whether the hero falls in this map, else whether it reaches the boss before the time runs out (share < 1: the last map). */
    planProjectedCycle(calibration, share) {
        const dies = Math.random() < calibration.deathRate * share;
        return { dies, bossDown: !dies && Math.random() < share, share };
    }

    chooseProjectedMembers(pack, calibration, plan) {
        const members = this.projectionPackMembers(pack, this.owner.game), kind = this.projectionPackKind(pack);
        if (kind === 'boss') return plan.bossDown ? members : [];
        // The boss rises only after every elite of the map has fallen (actExplorationState bossReady).
        if (plan.bossDown && pack.eliteIds.length) return members;
        const model = calibration.packs[kind] || NO_KILLS, roll = Math.random();
        if (roll < model.full * plan.share) return members;
        if (roll >= (model.full + model.partial) * plan.share) return [];
        return members.filter(() => Math.random() < model.share);
    }

    /** The real kill path on a board of one: rewards roll fresh, corpse effects find nobody else, the pack and map update. */
    killProjectedEnemy(pack, enemy, pStats) {
        if (pack) pack.waiting = pack.waiting.filter(row => row !== enemy);
        const board = this.owner.game.enemies.filter(row => row !== enemy);
        enemy.hp = 0;
        this.owner.game.enemies = [enemy];
        this.deps.handleEnemyDeath(enemy, pStats);
        this.owner.game.enemies = board.concat(this.owner.game.enemies);
        return enemy.maxHp || 0;
    }

    isProjectionInterrupted(handled) {
        return this.isProjectionHeldBack(this.owner.game, handled) || this.isProjectionStopped(this.owner.game);
    }

    killProjectedPacks(run, calibration, plan, pStats) {
        const stage = pack => (pack.stage === null || pack.stage === undefined ? -1 : pack.stage);
        let hp = 0;
        const packs = run.packs.filter(row => !row.objectId && (!plan.rooms || plan.rooms.has(row.roomId)));
        for (const pack of packs.sort((a, b) => stage(a) - stage(b))) {
            const members = plan.rooms ? this.projectionPackMembers(pack, this.owner.game) : this.chooseProjectedMembers(pack, calibration, plan);
            for (const enemy of members) {
                hp += this.killProjectedEnemy(pack, enemy, pStats);
                if (this.isProjectionInterrupted(plan.hunt)) return { hp, interrupted: true };
            }
        }
        return { hp, interrupted: false };
    }

    settleProjectedObjects(run, calibration, plan, pStats) {
        for (const row of (run.objects && run.objects.entries) || []) {
            if (row.phase !== 'ready' || Math.random() >= (calibration.objects[row.kind] || 0) * plan.share) continue;
            this.deps.actExplorationProgress.objects.settleProjected(run, row, enemy => this.killProjectedEnemy(null, enemy, pStats));
            if (this.isProjectionInterrupted(plan.hunt)) return true;
        }
        return false;
    }

    /** The hero falls (the real defeat rule: experience, atlas portal, act retreat) or, with the boss down, the real completion. */
    finishProjectedCycle(plan, pStats) {
        if (plan.dies) {
            this.owner.game.playerHp = 0;
            // The departure the defeat makes lays no map out: beginProjectedEncounter departs again and builds the one entered.
            this.owner.game.backgroundDefeatLaysNoMap = true;
            try { this.deps.handlePlayerDefeat(this.deps.getZone(this.owner.game.currentZoneId), pStats, null, { fatalElement: 'other', noToast: true }); }
            finally { delete this.owner.game.backgroundDefeatLaysNoMap; }
        } else if (this.deps.actExplorationProgress.canFinish()) this.deps.playerStatCache.during(this.deps.finishEncounterRun);
    }

    /** A map takes the measured cycle time, stretched or shortened by how much life fell in it against the measured mean. A map
     * the hero falls in keeps the whole time: it fought until it fell (shortened, a dying build ran 9% more maps than real). */
    projectedCycleMs(replay, calibration, plan, outcome) {
        const [low, high] = this.deps.rules.timeScale, expected = plan.dies ? 0 : calibration.killedHp * plan.share;
        const scale = expected > 0 ? Math.min(high, Math.max(outcome.interrupted ? 0 : low, outcome.hp / expected)) : 1;
        const spent = plan.started === undefined ? 0 : replay.processedMs - plan.started;
        return Math.min(replay.elapsedMs - replay.processedMs, Math.max(0, Math.round(calibration.cycleMs * plan.share * scale / 100) * 100 - spent));
    }

    advanceProjectedClock(replay, ms) {
        if (!(ms > 0)) return;
        this.owner.game.combatTimeMs = this.deps.getCombatTime() + ms;
        const loop = this.owner.game.records && this.owner.game.records.currentLoop;
        // Records count only gaps of 5 s or less (js/records.js tickRecordActiveTime), so the projected time is added here.
        if (loop) Object.assign(loop, { activeMs: Math.max(0, Math.floor(loop.activeMs || 0)) + ms, lastTickAt: this.owner.game.combatTimeMs });
        replay.simulatedNow = this.owner.game.combatTimeMs;
        replay.processedMs += ms;
        replay.projection.projectedMs += ms;
        replay.projection.lastProjectionMs = replay.processedMs;
        replay.projection.sinceMeasureMs += ms;
    }

    /** Another real cycle is due after a level-up since the newest measured cycle ended (until realHoldMs of real combat: the
     * first hour of a loop levels every few minutes and gets faster with each, a late hero levels every few hours), or every
     * remeasureEveryMs of projection while realBudgetMs lasts. A steady hero (log.steady remeasured maps in a row inside the
     * calibration's spread) waits 2^steady times as long for the periodic one, and a level-up that comes later than
     * remeasureEveryMs of projection after the last measure waits until it is 2^steady levels above the calibration: a hero
     * that gains at least 5% in levels soon after a measure is followed even inside the steady band. */
    isProjectionRemeasureDue(replay, calibration, state) {
        const log = replay.projection, rules = this.deps.rules, realMs = replay.processedMs - log.projectedMs, stretch = 2 ** log.steady;
        const levelsUp = (state.level || 1) - calibration.level;
        const growing = log.sinceMeasureMs < rules.remeasureEveryMs && levelsUp * 20 >= calibration.level;
        if (levelsUp > 0 && (levelsUp >= stretch || growing)) return realMs < rules.realHoldMs;
        return log.sinceMeasureMs >= rules.remeasureEveryMs * stretch && realMs < rules.realBudgetMs;
    }

    /** One projected map. Returns 'start' when real combat takes this map from its start (a new zone, a rule it does not model,
     * a cycle due to be measured), 'middle' when it stops inside it (a void rift opened), else ''. */
    projectReplayCycle(replay, calibration, fresh) {
        if (!fresh) this.beginProjectedEncounter(replay.projection.fell);
        const split = replay.projection.split;
        if (split) return this.projectHunt(replay, split);
        if (!fresh && this.loadoutChanged(replay.projection, this.owner.game)) return 'start';
        const hunt = repeatHunt(this.owner.game.actExploration);
        if (!this.isProjectionEligible(this.owner.game, hunt) || this.projectionZoneKey(this.owner.game) !== calibration.key) return 'start';
        if (this.isProjectionRemeasureDue(replay, calibration, this.owner.game)) return 'start';
        const plan = this.planProjectedCycle(calibration, Math.min(1, (replay.elapsedMs - replay.processedMs) / calibration.cycleMs));
        replay.projection.fell = plan.dies;
        if (!hunt) return this.projectMap(replay, calibration, plan);
        const route = splitHunt(this.deps, replay, calibration, plan, this.owner.game.actExploration);
        return route ? this.projectHunt(replay, route) : 'middle';
    }

    projectHunt(replay, split) {
        const { run, route, calibration, hunt, started } = split;
        replay.projection.split = null;
        if (!this.isProjectionEligible(this.owner.game, hunt) || this.owner.game.actExploration !== run || replay.elapsedMs < split.duration) return 'middle';
        const room = split.fights.shift();
        const ids = [...route.keys()];
        const rooms = new Set(room ? ids.slice(0, ids.indexOf(room)) : ids);
        const plan = { ...split.plan, rooms, hunt, started, hp: split.hp };
        if (!room) return this.projectMap(replay, calibration, plan);
        const outcome = this.killProjectedPacks(run, calibration, plan, this.deps.getPlayerStats());
        split.hp += outcome.hp;
        this.advanceProjectedClock(replay, this.projectedCycleMs(replay, calibration, plan, { hp: split.hp, interrupted: true }));
        this.deps.clearBackgroundBuildMemo(this.owner.game);
        this.rules.updateBackgroundCombatMetrics(replay.metrics, this.owner.game, replay.processedMs);
        if (outcome.interrupted || replay.processedMs >= replay.elapsedMs) return 'middle';
        const packs = run.packs.filter(p => p.roomId === room && !p.objectId);
        const enemies = packs.flatMap(p => this.projectionPackMembers(p, this.owner.game));
        split.hp += enemies.reduce((sum, e) => sum + e.maxHp, 0);
        split.room = room;
        if (this.deps.actExplorationDoors.startAtRoom(run, route.get(room))) replay.projection.split = split;
        return 'middle';
    }

    projectMap(replay, calibration, plan) {
        const pStats = this.deps.getPlayerStats(), run = this.deps.actExplorationState.current(this.owner.game);
        const outcome = this.killProjectedPacks(run, calibration, plan, pStats);
        outcome.hp += plan.hp || 0;
        if (!outcome.interrupted) outcome.interrupted = this.settleProjectedObjects(run, calibration, plan, pStats);
        if (!outcome.interrupted) this.finishProjectedCycle(plan, pStats);
        this.advanceProjectedClock(replay, this.projectedCycleMs(replay, calibration, plan, outcome));
        this.deps.clearBackgroundBuildMemo(this.owner.game);
        this.rules.updateBackgroundCombatMetrics(replay.metrics, this.owner.game, replay.processedMs);
        return outcome.interrupted && !this.isProjectionStopped(this.owner.game) ? 'middle' : '';
    }

    /** Real combat goes on from here. A map the projection had not touched yet is measured; one it was inside is not. */
    handBackProjection(log, where) {
        log.active = null;
        log.open = null;
        log.run = where === 'start' ? null : this.measuredRun(this.owner.game);
    }

    /** Projected maps for one slice, on the replay's own state like advanceCombatReplay. */
    projectReplaySlice(replay, budgetMs) {
        const committed = this.owner.game, committedRuntime = this.deps.captureCombatRuntime(), log = replay.projection, started = this.deps.performance.now();
        try {
            this.owner.game = replay.game;
            this.deps.restoreCombatRuntime(replay.runtime);
            this.owner.game.backgroundProjecting = true;
            let handBack = '';
            while (!handBack && replay.processedMs < replay.elapsedMs && !this.isProjectionStopped(this.owner.game)) {
                // One projected map is one tick for build validation (a level-up or a new item inside it still re-validates).
                handBack = this.deps.combatEquipmentStats.withinTick(() => this.projectReplayCycle(replay, log.active, log.fresh));
                log.fresh = false;
                if (this.deps.performance.now() - started >= budgetMs) break;
            }
            if (handBack) this.handBackProjection(log, handBack);
            delete this.owner.game.backgroundProjecting;
            replay.game = this.owner.game;
            replay.runtime = this.deps.captureCombatRuntime();
        } finally {
            this.owner.game = committed;
            this.deps.restoreCombatRuntime(committedRuntime);
        }
        return replay.processedMs < replay.elapsedMs && !this.isProjectionStopped(replay.game);
    }

    // ------------------------------------------------------------------ settlement entry points (js/combat-replay.js)
    /** The settlement path (js/ui.js) projects; the diagnostic simulateBackgroundCombat stays fully real. The map running when
     * the player left is never measured: it may be a boss about to fall. */
    attachReplayProjection(replay, visibleRestMs = 0) {
        replay.projection = { run: this.measuredRun(replay.game), open: null, closed: [], cache: new Map(),
            visibleRestMs: Math.min(visibleRestMs, replay.elapsedMs),
            active: null, fresh: false, projectedMs: 0, lastProjectionMs: 0, sinceMeasureMs: 0, steady: 0, held: false, cutMs: 0 };
        return replay;
    }

    /** Real combat the projection never took over: a push through zones it clears at once repeats the zone it is in after
     * realHoldMs (the settlement restores the player's own setting), so that zone is measured and projected; anything still
     * real for a continuous realCapMs (a zone type it does not model, a map that never ends) stops there and the result says so. */
    limitLongRealCombat(replay) {
        const log = replay.projection, realMs = replay.processedMs - log.projectedMs, settings = replay.game.settings;
        // Foreground sleep earns full time even on maps that cannot be projected. Only
        // the remaining offline portion may trigger the automatic hold or cutoff.
        if (replay.processedMs < log.visibleRestMs + this.deps.rules.realHoldMs) return;
        if (realMs >= this.deps.rules.realHoldMs && !log.held && !['repeatZone', 'stop'].includes(settings.mapCompleteAction) && this.isHoldUseful(replay.game)) {
            settings.mapCompleteAction = 'repeatZone';
            log.held = true;
        }
        // 해금 사건이나 재측정으로 간헐적으로 돌아온 실제 전투는 이전 표본 시간과 누적해서 자르지 않는다.
        if (replay.processedMs - Math.max(log.lastProjectionMs, log.visibleRestMs) < this.deps.rules.realCapMs) return;
        log.cutMs += replay.elapsedMs - replay.processedMs;
        replay.skippedMs += replay.elapsedMs - replay.processedMs;
        replay.elapsedMs = replay.processedMs;
    }

    /** The hold only helps in a zone the projection models (or before any zone): automatic floor climbs must not be converted to repeat farming. */
    isHoldUseful(state) {
        const type = (this.deps.getZone(state.currentZoneId) || {}).type;
        return !type || this.deps.rules.zoneTypes.includes(type);
    }

    /** For the progress card: 'measure' before the first projected map, 'project' while projecting, '' otherwise. */
    getReplayProjectionPhase(replay) {
        const log = replay.projection;
        if (!log) return '';
        if (log.active) return 'project';
        return log.projectedMs > 0 ? '' : 'measure';
    }
}
