const statValue = (key, value) => ['locked', 'exp', 'xp', 'uniqueBaseLegacy'].includes(key) ? undefined : value;
// Native JSON catches in-place writes too. Only refilter the fields which actually changed.
function replaySignature(state, inputs, lastInputs) {
    // Equipment requirements alternate the original and the disabled-slot view.
    const key = state.equipment || state;
    let previous = lastInputs.get(key);
    if (!previous) lastInputs.set(key, previous = []);
    const values = inputs.map((input, i) => {
        if (input == null || typeof input !== 'object') return JSON.stringify(input) ?? 'null';
        const raw = JSON.stringify(input);
        if (previous[i]?.raw !== raw) previous[i] = { raw, value: JSON.stringify(input, statValue) };
        return previous[i].value;
    });
    return '[' + values.join(',') + ']';
}

/** One runtime owns its settlement memos and synchronous foreground evaluation scope. */
export function createBuildMemo(fields, parts) {
    const background = new WeakMap();
    const lastInputs = new WeakMap();
    let pass = null;
    const values = (byEquipment, state) => {
        const key = state.equipment || state;
        let memo = byEquipment.get(key);
        if (!memo) byEquipment.set(key, memo = new Map());
        return memo;
    };
    const foreground = state => !pass || pass.owner !== state || !state.equipment ? null : values(pass.byEquipment, state);
    const withinPass = (state, draw) => {
        if (pass) return draw();
        pass = { owner: state, byEquipment: new WeakMap() };
        try { return draw(); } finally { pass = null; }
    };
    const signature = (state, includeInventory = false) => {
        const inputs = fields.filter(key => includeInventory || key !== 'inventory').map(key => state[key]);
        Object.entries(parts).forEach(([key, names]) => inputs.push(names.map(name => state[key]?.[name])));
        if (state.isBackgroundCalculation && !includeInventory) return replaySignature(state, inputs, lastInputs);
        return JSON.stringify(inputs, statValue);
    };
    const read = state => {
        if (!state.isBackgroundCalculation) return foreground(state);
        // The active equipment mask changes within an evaluation. Keep each view under the same build revision.
        const revision = [state.loopKills, state.loopDeaths, state.level, state.season, state.maxZoneId,
            state.currentZoneId, state.passives, state.actRewardBonuses?.length, state.journalBonuses?.length];
        let memo = background.get(state);
        if (!memo || revision.some((value, index) => value !== memo.revision[index])) {
            memo = { revision, byEquipment: new WeakMap() };
            background.set(state, memo);
        }
        return values(memo.byEquipment, state);
    };
    return Object.freeze({ withinPass, signature, read, clear: state => background.delete(state) });
}
