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

function fanIndex(text, index, list, now) {
    let near = 0;
    for (let i = 0; i < index; i++) {
        const peer = list[i];
        if (text.start - peer.start > 280 || now >= peer.start + peer.duration) continue;
        const dx = text.x - peer.x, dy = text.y - peer.y;
        if (dx * dx + dy * dy <= 34 * 34) near++;
    }
    return near % 5;
}

function placement(text, index, best, bounds) {
    const dx = text.x - (bounds?.hero?.x ?? best?.x ?? text.x);
    return Math.abs(dx) > 12 ? Math.sign(dx) : index % 2 ? -1 : 1;
}

const cluster = (text, best, count) => direct(text) && text !== best && (count >= 3 || !!best);

export function prepareDamageMotion(list, states, now, bounds) {
    const { best, count } = priority(list, states, now);
    for (let index = 0; index < list.length; index++) {
        const text = list[index];
        if (text.start > now) continue;
        const prior = states.get(text);
        if (prior && prior.hits === text.hitCount) continue;
        const focus = best === text;
        const group = cluster(text, best, count);
        const side = placement(text, index, best, bounds);
        const fan = prior?.fan ?? fanIndex(text, index, list, now);
        states.set(text, { focus, group, side, fan, life: lifetime(text, focus, group),
            hits: text.hitCount, lane: prior?.lane });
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

function verticalTravel(row, progress, travel, lift) {
    if (row.focus) return 17 * travel + 8 * lift;
    if (row.group) return 27 * travel - 11 * progress ** 3;
    return row.direct ? 19 * travel + 10 * lift : 21 * lift;
}

function trajectory(row, progress, kick) {
    const { text, state, focus, group, crit, finish } = row;
    if (text.finishAt || row.reduced) return;
    const lift = 1 - (1 - progress) ** 2;
    const travel = 1 - (1 - unit((row.now - text.start) / Math.min(315, state.life * .55))) ** 3;
    const spread = focus ? 3 : group ? 30 : 11;
    if (row.direct) row.x += state.side * spread * lift + (crit ? 5 * travel : 0);
    const rise = verticalTravel(row, progress, travel, lift);
    row.y += (finish ? -5 : crit ? 5 : 0) * kick - rise;
}

const fanX = [0, -11, 11, -19, 19];
const fanY = [0, -10, -6, -16, -12];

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
    const { focus, group, fan } = state;
    const hit = direct(text), crit = hit && text.crit, finish = hit && text.overkill;
    const age = Math.max(0, now - stamp(text));
    const kick = reduced ? 0 : (1 - unit(age / (focus ? 154 : 106))) ** 3;
    const scale = 1 + emphasis(focus, crit, hit) * kick;
    const size = labelSize(text, state);
    const row = { text, state, focus, group, crit, finish, direct: hit, cue: text.miss || text.bodyCue,
        age, now, reduced, scale, alpha, size: compact(small, size),
        x: text.x + (focus ? 0 : fanX[fan]), y: text.y + (focus ? 0 : fanY[fan]) };
    trajectory(row, unit((now - text.start) / Math.min(text.duration, state.life)), kick);
    return row;
}
