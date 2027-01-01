// Per-combat references never go to the save or a gear snapshot. Only active actors can replay;
// a replacement boss (even with the same numeric ID) starts with a fresh four seconds.
const recordMs = 4000;

function memory(owner, kind) {
    if (owner.sacredBattle?.kind !== kind) {
        const value = { kind, records: new WeakMap() };
        Object.defineProperty(owner, 'sacredBattle', { value, configurable:true });
    }
    return owner.sacredBattle;
}

function lampRoom(env) {
    const owner = env.owner, state = memory(owner, 'funeralLamp');
    const run = env.deps.actExplorationState.current(owner);
    const room = run && env.deps.actExplorationDoors.room(run);
    const key = room?.id ?? owner.encounterIndex;
    if (!state.seen || state.run !== run || state.key !== key || state.zone !== owner.currentZoneId) {
        Object.assign(state, { run, key, zone:owner.currentZoneId, seen:new WeakSet(), flame:null });
    }
    return state;
}

export function lightFuneralLamp(env, enemy, payload) {
    const state = lampRoom(env);
    state.seen.add(enemy);
    if (state.flame?.ailmentDotScore >= payload.ailmentDotScore) return;
    // Copy the initial duration before a tick, reapplication or another effect can spend the row.
    state.flame = { ...payload };
}

function* lightNewEnemies(env) {
    const { seen, flame } = lampRoom(env);
    for (const enemy of env.owner.enemies) {
        if (!enemy || !(enemy.hp > 0) || seen.has(enemy)) continue;
        seen.add(enemy);
        if (!flame || !(env.deps.loopMutation.takenMul(enemy, 'fire') > 0)) continue;
        if (inheritFlame(enemy, flame) && !env.owner.isBackgroundCalculation)
            yield {kind:'addBattleFx',args:['relicPulse',{relic:'funeralLamp',enemyId:enemy.id,duration:380}]};
    }
}

function inheritFlame(enemy, flame) {
    const ailments = enemy.ailments ??= [];
    const old = ailments.find(row => row.type === 'ignite' && row.time > 0);
    if (!old) ailments.push({ ...flame });
    else if ((old.ailmentDotScore ?? old.sourceHitDamage) < flame.ailmentDotScore)
        ailments[ailments.indexOf(old)] = { ...flame };
    else return false;
    return true;
}

export function recordObserverStrike(c, h) {
    const enemy = h.targetEnemy;
    if (!enemy.isBoss || !(enemy.hp > 0 && h.dealtToEnemy > 0)) return;
    const now = c.deps.getCombatTime(), { records } = memory(c.owner, 'veilaEye');
    let record = records.get(enemy);
    if (!record || record.phase !== enemy.atlasPhase || now < record.start) {
        record = { start:now, phase:enemy.atlasPhase, next:now + recordMs, index:0, strikes:[] };
        records.set(enemy, record);
    }
    const offset = now - record.start;
    if (offset >= recordMs) return;
    record.strikes.push({ offset, amount:h.dealtToEnemy, element:h.hitElement });
}

function replayStrike(env, enemy, row) {
    if (!(env.deps.loopMutation.takenMul(enemy, row.element) > 0)) return;
    // Reapply settled damage at the resource boundary. No second cast, ailment, leech or recording.
    const damage = env.deps.applyDamageToEnemyResource(enemy, row.amount, '베일라가 감은 눈', row.element);
    if (damage > 0 && !env.owner.isBackgroundCalculation) {
        return { kind:'addBattleFx', args:['hit', { enemyId:enemy.id, color:env.deps.getElementColor(row.element),
            damage, element:row.element, duration:190, noLine:true, relic:'veilaEye' }] };
    }
}

function* replayObserver(env, enemy, stats, record, now) {
    // A skipped clock interval (no live simulation) must not deliver many cycles in one frame.
    if (now >= record.next + recordMs) {
        record.next += Math.floor((now - record.next) / recordMs) * recordMs;
        record.index = 0;
    }
    while (enemy.hp > 0 && now >= record.next + record.strikes[record.index].offset) {
        const cue = replayStrike(env, enemy, record.strikes[record.index++]);
        if (record.index === record.strikes.length) {
            record.index = 0;
            record.next += recordMs;
        }
        if (cue) yield cue;
        if (enemy.hp <= 0) env.deps.handleEnemyDeath(enemy, stats);
    }
}

export function* tickSacredBattle(env, stats) {
    const owner = env.owner, kind = stats.sacredRelic;
    if (owner.sacredBattle && owner.sacredBattle.kind !== kind) delete owner.sacredBattle;
    if (kind === 'funeralLamp') return yield* lightNewEnemies(env);
    if (kind !== 'veilaEye' || !owner.sacredBattle) return;
    yield* tickObserverRecords(env, stats);
}

function* tickObserverRecords(env, stats) {
    const owner = env.owner;
    const now = env.deps.getCombatTime();
    for (const enemy of owner.enemies) {
        if (!enemy?.isBoss || !(enemy.hp > 0)) continue;
        const record = owner.sacredBattle.records.get(enemy);
        if (record && record.phase === enemy.atlasPhase && record.next <= now)
            yield* replayObserver(env, enemy, stats, record, now);
    }
}
