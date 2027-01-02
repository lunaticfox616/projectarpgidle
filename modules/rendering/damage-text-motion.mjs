import { clampNumber } from '../common/numbers.mjs';

const direct = t => !t.enemyHit && !t.bodyCue && !t.miss && !t.dot;
const heavy = t => t.impactTier === 'heavy' || t.impactTier === 'annihilate';
const stamp = t => t.readabilityUpdatedAt ?? t.start;
const unit = n => clampNumber(n, 0, 1);

const liveHit = (text, prior, now) => direct(text) && now >= text.start &&
    now < text.start + text.duration && (!prior || now - stamp(text) < prior.life);
const holdsFocus = (text, prior, now) => prior?.focus && prior.replaced == null &&
    now - stamp(text) < prior.life - 165;
const contender = (text, prior, best) => (!prior || prior.hits !== text.hitCount) &&
    (text.overkill || text.crit || heavy(text)) &&
    (!best || text.value > best.value || (text.value === best.value && text.overkill));

// At most one fresh hit gets the full emphasis. A larger amount can replace it,
// but a rapid succession of equal crits cannot start a new pulse every frame.
function priority(list, states, now) {
    let leader, best, count = 0;
    for (const text of list) {
        const prior = states.get(text);
        if (!liveHit(text, prior, now)) continue;
        count++;
        if (holdsFocus(text, prior, now)) leader = text;
        if (contender(text, prior, best)) best = text;
    }
    if (leader && (!best || leader.value >= best.value)) best = leader;
    if (leader && best !== leader) states.get(leader).replaced = now;
    return { best, count };
}

function lifetime(text, focus, group) {
    if (focus) return text.overkill ? 1070 : 895;
    if (text.dot) return 500;
    if (text.miss || text.bodyCue) return 660;
    if (text.enemyHit) return 755;
    return group ? 580 : 690;
}

const cluster = (text, best, count) => direct(text) && text !== best && (count >= 3 || !!best);

export function prepareDamageMotion(list, states, now) {
    const { best, count } = priority(list, states, now);
    for (const text of list) {
        if (text.start > now) continue;
        const prior = states.get(text);
        if (prior && prior.hits === text.hitCount) continue;
        const focus = best === text;
        const group = cluster(text, best, count);
        states.set(text, { focus, group, life: lifetime(text, focus, group), hits: text.hitCount });
    }
}

function labelSize(text, state) {
    if (state.focus) return text.overkill ? 26 : text.crit ? 22 : 19;
    if (state.group) return text.crit ? 16 : 15;
    if (direct(text)) return text.crit ? 19 : heavy(text) ? 18 : 15;
    return text.dot ? 12 : 14;
}

function opacity(text, state) {
    if (state.group) return .94;
    if (text.dot) return .78;
    if (text.enemyHit) return .9;
    return direct(text) ? 1 : .88;
}

// A sum has one origin and one rise, regardless of later hits or nearby labels.
function offsetY(text, age, reduced) {
    const start = text.dot ? 15 : 0;
    if (reduced || text.finishAt) return start;
    const distance = text.dot ? 10 : text.enemyHit ? 16 : 23;
    const travel = unit(age / (text.dot ? 460 : 600));
    return start - distance * (1 - (1 - travel) ** 2);
}

function visibility(text, state, now, wallNow) {
    if (!state || now < text.start || !Number.isFinite(text.x) || !Number.isFinite(text.y)) return 0;
    const end = Math.min(text.start + text.duration, stamp(text) + state.life, (state.replaced ?? Infinity) + 165);
    if (!(now < end)) return 0;
    const fade = unit((end - now) / Math.min(220, state.life * .32));
    return opacity(text, state) * fade * (text.finishAt ? unit((text.finishAt - wallNow) / 170) : 1);
}

const emphasis = (focus, crit, hit) => focus ? .31 : crit ? .17 : hit ? .13 : .04;
const compact = (small, size) => small && size >= 20 ? size - 2 : size;

export function damageMotion(text, state, frame) {
    const { now, wallNow, reduced, small } = frame;
    const alpha = visibility(text, state, now, wallNow);
    if (!alpha) return null;
    const { focus, group } = state;
    const hit = direct(text), crit = hit && text.crit, finish = hit && text.overkill;
    const age = Math.max(0, now - stamp(text));
    const kick = reduced || text.dot ? 0 : (1 - unit((now - text.start) / (focus ? 154 : 106))) ** 3;
    const scale = 1 + emphasis(focus, crit, hit) * kick;
    const size = labelSize(text, state);
    return { text, state, focus, group, crit, finish, direct: hit, cue: text.miss || text.bodyCue,
        age, now, reduced, scale, alpha, size: compact(small, size),
        x: text.x, y: Math.round(text.y + offsetY(text, now - text.start, reduced)) };
}
