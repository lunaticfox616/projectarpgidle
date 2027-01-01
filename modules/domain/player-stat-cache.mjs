// Cached stat cores belong to explicit state objects; foreground/build-event and settlement keys remain separate.
class PlayerStatCache {
    constructor(config, deps) {
        this.deps = deps;
        this.CONTEXT_NAMES = Object.keys(config.contextFields);
        this.selfCheckAnswers = config.selfCheckAnswers;
        this.kept = new WeakMap(); this.signed = new WeakMap(); this.settlementStates = new WeakSet();
        this.health = { answers: 0, misses: 0, bypassed: 0, checks: 0, repairs: 0, lastRepair: [] };
        this.eventDepth = 0; this.generation = 0; this.viewRevision = 0; this.closeCheckPending = false;
        this.verifier = null; this.observer = null; this.disabled = false; this.warned = false;
    }
    usable(state) {
        return !this.disabled && this.eventDepth === 0 && (this.settlementStates.has(state) || !state.isBackgroundCalculation);
    }

    zonePrint(state) {
        // For numeric acts and chaos depths only the exploration seed varies at
        // a fixed id. It is excluded from the stat context on every map.
        if (Number.isFinite(state.currentZoneId) && this.settlementStates.has(state)) return state.currentZoneId;
        return JSON.stringify(this.deps.zone(state.currentZoneId) || null, (key, value) => (key === 'exploration' ? undefined : value));
    }

    fieldValues(state) {
        // Only the level of the weapon actually wielded changes combat stats (masteryLines).
        return this.CONTEXT_NAMES.map(name => name === 'weaponMastery' && this.settlementStates.has(state)
            ? this.deps.mastery(state) : state[name]);
    }

    context(includeBreakdowns, memo, status, state) {
        return { includeBreakdowns: !!includeBreakdowns, memo, status, generation: this.generation, activeSkill: state.activeSkill,
            zone: this.zonePrint(state), fields: JSON.stringify(this.fieldValues(state)) };
    }

    sameContext(a, b) {
        return Object.keys(a).every(key => a[key] === b[key]);
    }

    calculate(includeBreakdowns, tick, state) {
        if (!this.observer) return this.deps.calculate(state, includeBreakdowns, tick);
        this.observer.calculating(true);
        try { return this.deps.calculate(state, includeBreakdowns, tick); } finally { this.observer.calculating(false); }
    }

    /** The kept answers of one state: the main ones under '', a view's (readView) under its name. */
    slotsOf(state, view = '') {
        let views = this.kept.get(state);
        if (!views) this.kept.set(state, views = new Map());
        let slots = views.get(view);
        if (!slots) views.set(view, slots = [null, null]);
        return slots;
    }

    // Buff stacks often cycle back to a recent value. Retain at most eight combat
    // answers for ONE validated build and zone, only on the detached away state.
    // Never reuse across contexts, or skip a conditional reader on a cache hit.
    findRecent(entry, tick) {
        if (this.deps.tick.matches(tick, entry.reads)) return entry;
        return entry.recent?.find(row => this.deps.tick.matches(tick, row.reads));
    }

    remember(state, entry, previous) {
        if (!previous || !this.settlementStates.has(state)) return entry;
        const { core, reads, answers, recent } = previous;
        entry.recent = [{ core, reads, answers }, ...(recent || []).slice(0, 6)];
        return entry;
    }

    /** A fresh calculation, kept under its context for the next call. includeBreakdowns goes on as the caller gave it. */
    recalculate(slots, includeBreakdowns, current, tick, state) {
        this.health.misses++;
        tick.restart();
        const core = this.calculate(includeBreakdowns, tick, state);
        slots[includeBreakdowns ? 1 : 0] = { context: current, core, reads: tick.reads(), answers: 0 };
        return this.deps.finish(core, includeBreakdowns);
    }

    read(includeBreakdowns, memo, status, state, signature) {
        const tick = this.deps.tick.create(state);
        if (!this.usable(state)) {
            if (!this.disabled && this.settlementStates.has(state)) return this.readSigned(includeBreakdowns, tick, state, null, signature);
            this.health.bypassed++;
            return this.deps.finish(this.calculate(includeBreakdowns, tick, state), includeBreakdowns);
        }
        const slots = this.slotsOf(state), slot = includeBreakdowns ? 1 : 0, current = this.context(includeBreakdowns, memo, status, state);
        const entry = slots[slot];
        if (entry && this.sameContext(entry.context, current) && this.deps.tick.matches(tick, entry.reads)) return this.answer(entry, includeBreakdowns, state);
        if (this.settlementStates.has(state)) return this.readSigned(includeBreakdowns, tick, state, current, signature);
        return this.recalculate(slots, includeBreakdowns, current, tick, state);
    }

    /**
     * The calculation of a state whose caller swapped part of the build in for this one call (the basic attack beside the main
     * skill), kept apart from the main answers under the name of the swap. The caller makes the swap from the build alone and
     * names everything it chose, so one view of one build is one calculation; `status` is the evaluation of that build, and the
     * rest of the context and the fight inputs are checked like a main answer's. The state arrives with the swap made and is
     * calculated as it stands (no equipment mask), as the direct calculation this replaces. Adopted settlement states have the same scoped build
     * and tick checks. During a kill or a map transition we still calculate from scratch.
     */
    readView(view, includeBreakdowns, memo, status, state) {
        const tick = this.deps.tick.create(state);
        if (!this.usable(state)) {
            this.health.bypassed++;
            return this.deps.finish(this.calculate(includeBreakdowns, tick, state), includeBreakdowns);
        }
        const slots = this.slotsOf(state, view), current = this.context(includeBreakdowns, memo, status, state);
        // The scoped evaluation is the unswapped build. A new kill clears its memo, but
        // evaluateBuild returns the same object only for an identical persistent signature
        // and the same worn items. Keep checking the view, zone, mastery and combat reads.
        if (status?.signature && this.settlementStates.has(state)) {
            current.memo = status;
            current.generation = this.viewRevision;
        }
        const slot = includeBreakdowns ? 1 : 0, entry = slots[slot];
        const same = entry && this.sameContext(entry.context, current);
        const hit = same && this.findRecent(entry, tick);
        if (hit) return this.answer(hit, includeBreakdowns, state);
        const result = this.recalculate(slots, includeBreakdowns, current, tick, state);
        if (same) this.remember(state, slots[slot], entry);
        return result;
    }

    settlementContext(includeBreakdowns, state, current) {
        // A normal cache miss already took these snapshots for this same read.
        const fields = current?.fields ?? JSON.stringify(this.fieldValues(state));
        return '[' + !!includeBreakdowns + ',' + fields + ']' + (current?.zone ?? this.zonePrint(state));
    }

    sameSettlement(entry, settlement, state, fresh) {
        return entry && entry.settlement === settlement && entry.signature === (fresh ?? this.deps.signature(state));
    }

    readSigned(includeBreakdowns, tick, state, current, fresh) {
        let slots = this.signed.get(state);
        if (!slots) this.signed.set(state, slots = [null, null]);
        const slot = includeBreakdowns ? 1 : 0, settlement = this.settlementContext(includeBreakdowns, state, current), entry = slots[slot];
        const same = this.sameSettlement(entry, settlement, state, fresh);
        const hit = same && this.findRecent(entry, tick);
        if (hit) {
            const stats = this.answer(hit, includeBreakdowns, state);
            if (current) this.slotsOf(state)[slot] = { context: current, core: hit.core, reads: hit.reads, answers: 0 };
            return stats;
        }
        if (current) this.health.misses++; else this.health.bypassed++;
        tick.restart();
        const core = this.calculate(includeBreakdowns, tick, state), reads = tick.reads();
        if (current) this.slotsOf(state)[slot] = { context: current, core, reads, answers: 0 };
        // Keep the last full evaluation across kill boundaries, including the first normal read.
        const signature = this.deps.signature(state);
        slots[slot] = this.remember(state, { settlement, signature, core, reads, answers: 0 }, same && entry.signature === signature && entry);
        return this.deps.finish(core, includeBreakdowns);
    }

    answer(entry, includeBreakdowns, state) {
        this.health.answers++;
        if (++entry.answers % this.selfCheckAnswers === 0) this.selfCheck(entry, includeBreakdowns, state);
        const stats = this.deps.finish(entry.core, includeBreakdowns);
        if (this.verifier) this.verifier(stats, entry, () => this.deps.finish(this.calculate(includeBreakdowns, this.deps.tick.create(state), state), includeBreakdowns));
        return stats;
    }

    changedKeys(before, after) {
        return Object.keys({ ...before, ...after }).filter(key => JSON.stringify(before[key]) !== JSON.stringify(after[key])).slice(0, 8);
    }

    selfCheck(entry, includeBreakdowns, state) {
        this.health.checks++;
        const tick = this.deps.tick.create(state), fresh = this.calculate(includeBreakdowns, tick, state);
        if (JSON.stringify(fresh.stats) === JSON.stringify(entry.core.stats)) return;
        this.health.repairs++;
        this.health.lastRepair = this.changedKeys(entry.core.stats, fresh.stats);
        entry.core = fresh;
        entry.reads = tick.reads();
        if (this.warned) return;
        this.warned = true;
        this.deps.warn('[player stat cache] kept stats went stale and were recalculated (an input changed without notice, see js/player-stat-cache.js):',
            this.health.lastRepair.join(', '));
    }

    adopt(state) { this.settlementStates.add(state); }

    beginEvent() {
        this.eventDepth++;
        if (this.closeCheckPending) return;
        this.closeCheckPending = true;
        this.deps.defer(() => this.closeAbandonedEvents());
    }

    endEvent() {
        this.eventDepth = Math.max(0, this.eventDepth - 1);
        this.generation++;
    }

    closeAbandonedEvents() {
        this.closeCheckPending = false;
        if (this.eventDepth === 0) return;
        this.eventDepth = 0;
        this.invalidate();
        this.deps.warn('[player stat cache] a kill or map completion ended by an error; kept stat calculations resume');
    }

    during(work) {
        this.beginEvent();
        try { return work(); } finally { this.endEvent(); }
    }

    invalidate() { this.generation++; this.viewRevision++; }

    verify(callback) { this.verifier = typeof callback === 'function' ? callback : null; }

    observe(next) { this.observer = next || null; }

    setDisabled(flag) { this.disabled = !!flag; }

    report() { return { ...this.health, lastRepair: [...this.health.lastRepair] }; }
}
export function createPlayerStatCache(config, deps) {
    const runtime = new PlayerStatCache(config, deps);
    return Object.freeze({
        read: runtime.read.bind(runtime),
        readView: runtime.readView.bind(runtime),
        adopt: runtime.adopt.bind(runtime),
        beginEvent: runtime.beginEvent.bind(runtime),
        endEvent: runtime.endEvent.bind(runtime),
        during: runtime.during.bind(runtime),
        invalidate: runtime.invalidate.bind(runtime),
        verify: runtime.verify.bind(runtime),
        observe: runtime.observe.bind(runtime),
        setDisabled: runtime.setDisabled.bind(runtime),
        report: runtime.report.bind(runtime)
    });
}
