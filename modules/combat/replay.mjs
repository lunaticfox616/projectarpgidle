import { ReplayRules } from './replay-rules.mjs';
import { ReplayProjection } from './replay-projection.mjs';
import { COMBAT_STEP_MS } from '../common/combat-clock.mjs';
import { createSeededRng, withRandomSource } from '../common/numbers.mjs';

const REPLAY_SLICE_MS = 12;

function combatSeed(seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Expected a uint32 combat seed');
    return seed;
}

function checkReplayCancelled(options) {
    if (!options.isCancelled?.()) return;
    const error=new Error('정산 작업이 종료되었습니다.');
    error.name='AbortError';
    throw error;
}

/** Orchestrates real/projected slices. Browser callbacks run only after committed state is restored. */
export class CombatReplay {
    constructor(owner, deps) {
        this.owner = owner;
        this.deps = deps;
        this.rules = new ReplayRules(deps);
        this.projection = new ReplayProjection(owner, deps, this.rules);
    }

    /** Snapshot plus stream key for an automatic fight. No rewards are committed.
     * Preserve references inside the runtime (several hits can share one cast). */
    capture(elapsedMs, seed) {
        if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0) throw new RangeError('Invalid combat duration');
        return {
            elapsedMs, seed: combatSeed(seed), startNowMs: this.deps.getCombatTime(),
            snapshot: this.rules.cloneBackgroundCombatState(this.owner.game),
            initialRuntime: this.deps.structuredClone(this.deps.captureCombatRuntime())
        };
    }

    // Runs the real combat rules. No reward extrapolation and no process-wide clock replacement.
    // A slice borrows the current state owner synchronously; callbacks always see committed state.
    // The settlement path may project the rest of a long absence from measured pace (replay-projection.mjs).
    /** @param {number} elapsedMs @param {typeof defaultGame} snapshot @param {number} [startNowMs]
     * @param {{seed?:number, initialRuntime?:object}} [inputs] Explicit replay only. Never read from a save. */
    createCombatReplay(elapsedMs, snapshot, startNowMs, inputs = {}) {
        if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new RangeError('Replay duration must be finite and non-negative');
        let state = this.rules.cloneBackgroundCombatState(snapshot);
        state.isBackgroundCalculation = true;
        if (inputs.seed !== undefined) state.isSeededReplay = true;
        this.deps.playerStatCache.adopt(state);
        state.backgroundKillMix = { normal: 0, elite: 0, boss: 0 };
        state.backgroundStoryHunts={sap:0,birth:0,sky:0,unique:0};
        state.backgroundStopReason = null;
        return {
            game: state, elapsedMs: Math.floor(elapsedMs / COMBAT_STEP_MS) * COMBAT_STEP_MS, processedMs: 0,
            random: inputs.seed === undefined ? null : createSeededRng(combatSeed(inputs.seed)),
            skippedMs: 0, accelerationTier: 0,
            simulatedNow: state.combatTimeMs || startNowMs || (inputs.seed === undefined ? Date.now() : 1),
            metrics: this.rules.createBackgroundCombatMetrics(state),
            // structuredClone keeps the stage rows of one cast sharing their wave/whirl state (one hit per monster).
            runtime: this.deps.structuredClone(inputs.initialRuntime ?? this.deps.captureCombatRuntime())
        };
    }

    // Both measured and projected slices use the same stream and runtime. Restore the
    // live game before the caller can render, save, interrupt or run another replay.
    withReplay(replay, work) {
        const committed = this.owner.game, runtime = this.deps.captureCombatRuntime();
        try {
            this.owner.game = replay.game;
            this.deps.restoreCombatRuntime(replay.runtime);
            const pending = replay.random ? withRandomSource(replay.random, work) : work();
            replay.game = this.owner.game;
            replay.runtime = this.deps.captureCombatRuntime();
            return pending;
        } finally {
            this.owner.game = committed;
            this.deps.restoreCombatRuntime(runtime);
        }
    }

    /** A zero budget steps exactly once, independent of frame time. */
    advanceCombatReplay(replay, budgetMs) {
        return this.withReplay(replay, () => this.runTicks(replay, budgetMs));
    }

    runTicks(replay, budgetMs) {
        const started = this.deps.performance.now();
        do {
            if (replay.processedMs >= replay.elapsedMs || this.rules.shouldStopBackgroundReplay(this.owner.game)) break;
            replay.simulatedNow += COMBAT_STEP_MS;
            const killsBefore = this.owner.game.loopKills;
            // One build validation per tick, as the foreground tick does (js/main.js): the build signature was 13% of a settlement.
            this.deps.combatEquipmentStats.withinTick(() => this.deps.coreLoop(replay.simulatedNow));
            if (this.owner.game.loopKills !== killsBefore) this.deps.clearBackgroundBuildMemo(this.owner.game);
            replay.processedMs += COMBAT_STEP_MS;
            this.rules.updateBackgroundCombatMetrics(replay.metrics, this.owner.game, replay.processedMs);
            if (this.projection.observeReplayCycle(replay, this.owner.game)) break;
            if (this.owner.game.backgroundStopReason) break;
        } while (this.deps.performance.now() - started < budgetMs);
        return replay.processedMs < replay.elapsedMs && !this.rules.shouldStopBackgroundReplay(this.owner.game)
            && !this.owner.game.backgroundStopReason;
    }

    /**
 * @typedef {{elapsedMs:number, snapshot:typeof defaultGame, startNowMs?:number, seed?:number, initialRuntime?:object, project?:boolean, visibleRestMs?:number,
 * isPaused?:()=>boolean, isCancelled?:()=>boolean, getElapsedMs?:()=>number, getControl?:()=>({tier:number,finish:boolean}),
 * onProgress?:(doneMs:number,totalMs:number,skippedMs:number,phase:string,projectedMs:number)=>void}} CombatReplayOptions
 * snapshot must already have passed save migration. Durations are effective combat milliseconds.
 * project: measure the pace with real combat, then project the rest (replay-projection.mjs). The settlement uses it.
 * getElapsedMs: read when the page comes back from a pause: the whole duration to settle by now. The replay goes on where it
 * stopped and takes the new time away too (it used to give up and replay the whole time away from the start on the return).
 */
    /** @param {CombatReplayOptions} options Synchronous replay for diagnostics. Does not commit or persist. */
    simulateBackgroundCombat(options) {
        let replay = this.createCombatReplay(options.elapsedMs, options.snapshot, options.startNowMs, options);
        let pending;
        do { pending = this.advanceCombatReplay(replay, 50); } while (pending);
        return this.rules.finishCombatReplay(replay);
    }

    /** Waits while the page is away (no CPU while the app is inactive), then grows the replay to the duration due by now. */
    async waitCombatReplayPause(replay, options, durationMs) {
        if (!options.isPaused?.()) return durationMs;
        while (options.isPaused()) {
            checkReplayCancelled(options);
            await this.deps.scheduler.delay(250);
        }
        checkReplayCancelled(options);
        const dueMs = Math.max(durationMs, options.getElapsedMs ? options.getElapsedMs() : durationMs);
        // Whole 100 ms ticks, floored as createCombatReplay floors the first duration (the rest is not time given up).
        const extraSteps = Math.floor(dueMs / COMBAT_STEP_MS) - Math.floor(durationMs / COMBAT_STEP_MS);
        this.rules.extendCombatReplay(replay, extraSteps * COMBAT_STEP_MS);
        return dueMs;
    }

    /** @param {CombatReplayOptions} options Progress callbacks run outside the replay state and may throw. */
    async simulateBackgroundCombatChunked(options) {
        checkReplayCancelled(options);
        let replay = this.createCombatReplay(options.elapsedMs, options.snapshot, options.startNowMs, options);
        if (options.project) this.projection.attachReplayProjection(replay, options.visibleRestMs);
        let pending, durationMs = options.elapsedMs;
        do {
            durationMs = await this.waitCombatReplayPause(replay, options, durationMs);
            checkReplayCancelled(options);
            this.rules.applyCombatReplayControl(replay, options.getControl?.());
            pending = this.advanceProjectedReplay(replay, REPLAY_SLICE_MS);
            if (options.onProgress) options.onProgress(replay.processedMs + replay.skippedMs,
                replay.elapsedMs + replay.skippedMs, replay.skippedMs, this.projection.getReplayProjectionPhase(replay),
                replay.projection?.projectedMs ?? 0);
            if (pending) await this.deps.scheduler.yieldWork();
        } while (pending);
        return this.rules.finishCombatReplay(replay);
    }

    /** One slice: projected maps while a measured zone holds, else real combat (which keeps measuring). */
    advanceProjectedReplay(replay, budgetMs) {
        if (replay.projection?.active) {
            return this.withReplay(replay, () => this.projection.projectReplaySlice(replay, budgetMs));
        }
        if (replay.projection) this.projection.limitLongRealCombat(replay);
        return this.advanceCombatReplay(replay, budgetMs);
    }
}
