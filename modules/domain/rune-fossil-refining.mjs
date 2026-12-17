

export function* runeFlowPrepareFossilRefinement(env, owner) {
    if (!env.deps.contentProgression.isUnlocked('fossil', owner)) return { refused: true, value: yield { kind: 'runeLog', args: [env.deps._t('화석 제작을 먼저 해금하세요.'), 'attack-monster'] } };
    const have = Math.max(0, Math.floor(owner.currencies.fossil));
    if (have <= 0) return { refused: true, value: yield { kind: 'runeLog', args: [env.deps._t('미궁 화석이 부족합니다.'), 'attack-monster'] } };
    return { refused: false, have };
}

export function* runeFlowCompleteFossilRefinement(env, owner, raw, have) {
    if (raw === null) return;
    const count = Number(raw);
    if (!Number.isSafeInteger(count) || count <= 0 || count > have) return (yield { kind: 'runeLog', args: [env.deps._t('정제 개수가 올바르지 않습니다.'), 'attack-monster'] });
    if (!env.deps.contentProgression.isUnlocked('fossil', owner) || owner.currencies.fossil < count) return (yield { kind: 'runeLog', args: [env.deps._t('진행도 또는 보유 화석이 변경되었습니다. 정제를 다시 선택하세요.'), 'attack-monster'] });
    let underworldOnlyFossils = new Set(['fossilBulwark', 'fossilWedge', 'fossilOld', 'fossilRift']);
    let refinablePool = env.deps.FOSSIL_DB.filter(fossil => !fossil.ancientPrimalOnly && !underworldOnlyFossils.has(fossil.key));
    let gained = {};
    for (let i = 0; i < count; i++) {
        owner.currencies.fossil--;
        let randomFossil = env.deps.rndChoice(refinablePool);
        owner.currencies[randomFossil.key] = (owner.currencies[randomFossil.key] || 0) + 1;
        gained[randomFossil.name] = (gained[randomFossil.name] || 0) + 1;
    }
    let summary = Object.keys(gained).map(name => env.deps._t('[{name}] {gained}개', { name, gained: gained[name] })).join(', ');
    (yield { kind: 'runeLog', args: [env.deps._t('🪨 기본 화석 {count}개를 정제해 {summary}를 획득했습니다.', { count, summary }), 'loot-magic'] });
    (yield { kind: 'runeRefresh', args: [] });
}

export function runeFlowGetFossilSurplusRefiningCost(env, fossilKey) {
    let cost = Number(env.FOSSIL_SURPLUS_REFINING_COSTS[fossilKey]);
    return Number.isFinite(cost) && cost > 0 ? Math.floor(cost) : null;
}

export function* runeFlowRefineFossilSurplus(env, owner, fossilKey, count = 1) {
    const unit = runeFlowGetFossilSurplusRefiningCost(env, fossilKey);
    const cost = unit * count;
    if (!unit || !Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(cost)) return false;
    if (!env.deps.contentProgression.isUnlocked('fossilRestore', owner)) return (yield { kind: 'runeLog', args: [env.deps._t('잉여 화석 정제는 화석 복원을 해금해야 쓸 수 있습니다.'), 'attack-monster'] });
    if ((owner.currencies[fossilKey] || 0) < cost) return (yield { kind: 'runeLog', args: [env.deps._t('잉여 화석 정제에는 같은 화석 {cost}개가 필요합니다.', { cost }), 'attack-monster'] });
    owner.currencies[fossilKey] -= cost;
    env.deps.awardCurrency('fossilPrimal', count);
    const sourceName = env.deps._t(env.deps.ORB_DB[fossilKey].name);
    yield { kind: 'runeLog', args: [env.deps._t('🪨 {sourceName} {cost}개를 압축해 원시 화석 {count}개를 만들었습니다.', { sourceName, cost, count }), 'loot-magic'] };
    (yield { kind: 'runeRefresh', args: [] });
    return true;
}

function restoreSource(deps,owner,kind,count) {
    if (!['normal','ancient'].includes(kind) || !Number.isSafeInteger(count) || count < 1) return null;
    const key = kind === 'ancient' ? 'fossilAncientPrimal' : 'fossilPrimal';
    const name = deps._t(deps.ORB_DB[key].name);
    if (!deps.contentProgression.isUnlocked('fossilRestore', owner)) return { error: deps._t('{fossil} 복원은 화석 복원을 해금해야 쓸 수 있습니다.', { fossil: name }) };
    if ((owner.currencies[key] || 0) < count) return { error: deps._t('{name}이 부족합니다.', { name }) };
    return { key, name };
}

export function* runeFlowRestorePrimalFossil(env, owner, kind = 'normal', count = 1) {
    const source = restoreSource(env.deps, owner, kind, count);
    if (!source) return false;
    if (source.error) return yield { kind: 'runeLog', args: [source.error, 'attack-monster'] };
    const { key, name } = source;
    const isAncient = kind === 'ancient';
    const { gains, bonus } = rollRestoration(env.deps, isAncient, count);
    owner.currencies[key] -= count;
    const lines = [];
    for (const [id, amount] of gains) {
        env.deps.awardCurrency(id, amount);
        lines.push(env.deps._t(env.deps.ORB_DB[id].name) + ' +' + amount);
    }
    if (bonus) lines.push(env.deps._t('대성공 {count}회', { count: bonus }));
    const message = env.deps._t('🪨 {name} 복원 완료! [{rewardLines}]', { name: name + ' ×' + count, rewardLines: lines.join(' / ') });
    yield { kind: 'runeLog', args: [message, isAncient ? 'loot-unique' : 'loot-magic'] };
    yield { kind: 'runeRefresh', args: [] };
    return true;
}

// Keep the random draws in the same order as separate restorations. Commit once per currency.
function rollRestoration(deps, ancient, count) {
    const pool = deps.FOSSIL_DB.filter(row => !row.ancientPrimalOnly && !['fossilAbyssal','fossilOld','fossilRift'].includes(row.key));
    const gains = new Map();
    const grant = (key, n = 1) => gains.set(key, (gains.get(key) || 0) + n);
    grant('fossil', ancient ? 2 * count : count);
    if (ancient) grant('fossilPrimordial', count);
    let bonus = 0;
    for (let i = 0; i < count; i++) {
        grant(deps.rndChoice(pool).key);
        if (ancient && deps.runeRandom() < 0.35) grant('fossilAbyssal');
        rollCurrency(grant, ancient, deps.runeRandom());
        if (deps.runeRandom() < (ancient ? 0.16 : 0.07)) bonus++;
    }
    if (bonus) grant(ancient ? 'goldenRule' : 'sapBud', bonus);
    return { gains, bonus };
}

function rollCurrency(grant, ancient, roll) {
    if (ancient) {
        if (roll < 0.08) return grant('goldenRule');
        if (roll < 0.30) return grant('sapBud');
        return grant('formlessDew', 2);
    }
    if (roll < 0.04) return grant('sapBud');
    if (roll < 0.24) return grant('formlessDew');
    return grant('magicBud', 2);
}
