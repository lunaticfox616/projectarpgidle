import { STUMP_BOX_INTRO, STUMP_GRAFT_INTRO } from '../data/stump-notices.mjs';

export function noticeRecordText(value, limit) { return typeof value === 'string' ? value.slice(0, limit) : ''; }

export function noticeRecordKeyOf(value) { return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,119}$/.test(value) ? value : null; }

export function noticeRecordRouteOf(value) { return typeof value === 'string' && /^(tab-|item-tab-|skill-tab-|map-tab-|map-explore-)[a-z0-9-]{1,70}$/.test(value) ? value : null; }

export function noticeRecordTimeOf(env, value) { return Number.isFinite(value) && value >= 0 ? Math.min(env.deps.tutorialNow(), Math.floor(value)) : 0; }

export function noticeRecordStatusOf(env, value) { return noticeRecordTimeOf(env, value.readAt) > 0 ? 'read' : (env.STATES.has(value.status) ? value.status : 'unread'); }

export function noticeRecordCanonicalKey(env, key) { return Object.hasOwn(env.deps.TUTORIAL_SEEN_ALIASES, key) ? env.deps.TUTORIAL_SEEN_ALIASES[key] : key; }

export function noticeRecordAliasesOf(env, key) { return [key, ...Object.keys(env.deps.TUTORIAL_SEEN_ALIASES).filter(alias => env.deps.TUTORIAL_SEEN_ALIASES[alias] === key)]; }

export function noticeRecordUpdatedAt(row) { return Math.max(row.queuedAt, row.displayedAt, row.readAt); }

export function noticeRecordPreferredRecord(prior, next) {
    if (prior && !!prior.readAt !== !!next.readAt) return prior.readAt ? prior : next;
    if (!prior || noticeRecordUpdatedAt(next) > noticeRecordUpdatedAt(prior)) return next;
    if (noticeRecordUpdatedAt(next) === noticeRecordUpdatedAt(prior) && next.status === 'read') return next;
    return prior;
}

export function noticeRecordSubtabOf(value) {
    const route = noticeRecordRouteOf(value.subtabId);
    if (!route) return null;
    const prefix = { 'tab-items': 'item-tab-', 'tab-skills': 'skill-tab-', 'tab-map': 'map-' }[value.tabId];
    return prefix && route.startsWith(prefix) ? route : null;
}

function noticeMessage(env, key, tabId, body) {
    if (key === 'unlock_stump_graft') {
        return { tabId: 'tab-stump', body: STUMP_GRAFT_INTRO, bodyParams: { pct: env.deps.STUMP_BOX_GRAFT.pctPerRank } };
    }
    // Older floor-five records pointed at Loop Passives, still locked on the first descent.
    return { tabId: key === 'woodsman_simulator_loop' ? null : noticeRecordRouteOf(tabId), body };
}

export function noticeRecordRecordOf(env, value) {
    if (!value || typeof value !== 'object' || !noticeRecordKeyOf(value.key)) return null;
    const title = noticeRecordText(value.title, 180), body = noticeRecordText(value.body, 5000);
    if (!title || !body) return null;
    const key = noticeRecordCanonicalKey(env, value.key);
    const message = noticeMessage(env, key, value.tabId, body);
    return { key, title, ...message, status: noticeRecordStatusOf(env, value),
        queuedAt: noticeRecordTimeOf(env, value.queuedAt), displayedAt: noticeRecordTimeOf(env, value.displayedAt), readAt: noticeRecordTimeOf(env, value.readAt),
        subtabId: noticeRecordSubtabOf(value), contentId: noticeRecordKeyOf(value.contentId),
        openLabel: noticeRecordText(value.openLabel, 100), atlasView: ['maps', 'passives', 'epoch', 'late', 'memory', 'board'].includes(value.atlasView) ? value.atlasView : null,
        quote: value.quote && typeof value.quote === 'object'
            ? { speaker: noticeRecordText(value.quote.speaker, 80), quote: noticeRecordText(value.quote.quote, 1000) } : null };
}

export function noticeRecordLegacySeen(env, state, key) {
    return noticeRecordAliasesOf(env, noticeRecordCanonicalKey(env, key)).some(alias => state.seenTutorials.includes(alias));
}

export function noticeRecordRetain(env, records) {
    if (records.length <= env.LIMIT) return records;
    const waiting = records.filter(row => row.status === 'pending' || row.status === 'displayed');
    const archive = records.filter(row => row.status !== 'pending' && row.status !== 'displayed');
    return [...archive.slice(-Math.max(0, env.LIMIT - waiting.length)), ...waiting].slice(-env.LIMIT);
}

/** Save boundary: discard invalid rows/fields, bound text and count, collapse duplicate keys. */
export function noticeRecordNormalize(env, state) {
    const rows = Array.isArray(state.tutorialHistory) ? state.tutorialHistory.slice(-env.LIMIT * 4) : [];
    const records = new Map();
    for (const value of rows) {
        const row = noticeRecordRecordOf(env, value);
        // The obsolete loop-5 hint is independent of the real unlock_content_jewel notice.
        if (!row || row.key === 'unlock_jewel') continue;
        records.set(row.key, noticeRecordPreferredRecord(records.get(row.key), row));
    }
    state.tutorialHistory = noticeRecordRetain(env, [...records.values()]);
    restoreStumpIntro(env, state);
    const starter = state.tutorialHistory.find(row => row.key === 'tutorial_starter_gem_equip');
    // The legacy unfinished-equip migration clears delivery flags, but cannot undo a durable acknowledgement.
    if (starter && starter.status !== 'pending' && !noticeRecordLegacySeen(env, state, starter.key)) state.seenTutorials.push(starter.key);
    return state.tutorialHistory;
}

/** Older saves queued the entire unlock list before the planting lesson. Keep the rewards and archive only that list. */
function restoreStumpIntro(env, state) {
    const waiting = state.tutorialHistory.filter(row => row.status === 'pending' || row.status === 'displayed');
    const intro = waiting.find(row => row.key === 'unlock_stump_box');
    if (!intro) return;
    intro.body = STUMP_BOX_INTRO;
    for (const row of waiting) {
        if (env.deps.STUMP_BOX_UNLOCKS.some(reward => row.key === `unlock_stump_${reward.id}`)) {
            noticeRecordTransition(env, state, row.key, 'unread');
        }
    }
}

export function noticeRecordBindQueue(env, state) {
    if (env.owner === state) return;
    env.owner = state;
    env.deps.tutorialQueue.length = 0;
    env.deps.tutorialQueue.push(...state.tutorialHistory.filter(row => row.status === 'pending' || row.status === 'displayed'));
    env.revision++;
}

export function noticeRecordSync(env, state) {
    noticeRecordBindQueue(env, state);
    for (const row of state.tutorialHistory) {
        // Intro/journal replacements explicitly consume pending cards without showing a second story.
        if (noticeRecordConsumedStory(env, state, row)) { row.status = 'read'; env.revision++; }
    }
    const retained = new Set(state.tutorialHistory.map(row => row.key));
    for (let i = env.deps.tutorialQueue.length - 1; i >= 0; i--) {
        const row = env.deps.tutorialQueue[i];
        if (!retained.has(row.key) || row.status === 'read' || row.status === 'unread') env.deps.tutorialQueue.splice(i, 1);
    }
}

export function noticeRecordConsumedStory(env, state, row) {
    const replaced = row.key.startsWith('story_') || row.key === 'tutorial_battle_basics';
    return replaced && row.status === 'pending' && noticeRecordLegacySeen(env, state, row.key);
}

export function noticeRecordEnqueue(env, state, notice) {
    noticeRecordSync(env, state);
    if (state.tutorialHistory.some(row => row.key === noticeRecordCanonicalKey(env, notice.key)) || noticeRecordLegacySeen(env, state, notice.key)) return;
    const row = noticeRecordRecordOf(env, { ...notice, status: 'pending', queuedAt: env.deps.tutorialNow() });
    if (!row) return;
    state.tutorialHistory.push(row);
    state.tutorialHistory = noticeRecordRetain(env, state.tutorialHistory);
    env.deps.tutorialQueue.push(row);
    noticeRecordSync(env, state);
    env.revision++;
}

export function noticeRecordTransition(env, state, key, status) {
    const row = state.tutorialHistory.find(record => record.key === noticeRecordCanonicalKey(env, key));
    if (!row || !env.STATES.has(status) || row.status === status) return;
    row.status = status;
    if (status === 'displayed') row.displayedAt = env.deps.tutorialNow();
    if (status === 'read') row.readAt = env.deps.tutorialNow();
    // Legacy flags mean delivered; the archive's read state requires explicit acknowledgement.
    if (status !== 'pending') {
        for (const alias of noticeRecordAliasesOf(env, row.key)) if (!state.seenTutorials.includes(alias)) state.seenTutorials.push(alias);
    }
    env.revision++;
}

/** Mark an inline lesson as delivered without placing it in the foreground modal queue. */
export function noticeRecordArchivePending(env, state, key) {
    const row = state.tutorialHistory.find(record => record.key === noticeRecordCanonicalKey(env, key));
    if (row?.status !== 'pending') return;
    noticeRecordTransition(env, state, key, 'unread');
    noticeRecordSync(env, state);
}
