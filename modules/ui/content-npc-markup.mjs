import { npcQuestLinks, questDialog } from './npc-quest-view.mjs';

export function view_personal(runtime, text) { return String(text || '').split(/[\s,]+/).pop(); }

export function view_npcHeardKey(runtime, npc, topic) { return `${npc.id}:${topic}`; }

export function npcNews(runtime, npc) {
    if (pastHakenTalk(runtime, npc)) return 'memory';
    if (!runtime.deps.game.contentProgression) return '';
    return npcTopics(runtime, npc).open.some(row => !npcHeard(runtime, npc, row.topic)) ? 'talk' : '';
}

export function npcModeBody(runtime, view) {
    if (view.quest) return questDialog(runtime, view) || npcTalkBody(runtime, view);
    if (view.mode === 'shop') return runtime.deps.npcShopUi.body(view.npc);
    return view.mode === 'exchange' ? runtime.deps.orgaExchangeUi.body() : npcTalkBody(runtime, view);
}

export function npcTalkBody(runtime, view) {
    const npc = view.npc, { open } = npcTopics(runtime, npc), topic = open.find(row => row.topic === view.topic) || null;
    const archived = pastHakenTalk(runtime, npc);
    const heading = archived ? runtime.deps._t('지난 대화') : runtime.deps._t('이야기');
    const keys = open.map(row => {
        const heard = npcHeard(runtime, npc, row.topic);
        return `<li><button type="button" class="${heard ? 'is-heard' : 'is-new'}" data-npc-topic="${(0, runtime.deps.escapeHTML)(row.topic)}" aria-pressed="${row === topic}">
                <span>${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(row.label || row.topic))}</span>${heard || archived ? '' : (0, runtime.deps._t)('<em>새 이야기</em>')}</button></li>`;
    }).join('');
    return `<section class="npc-dialog-speech" aria-live="polite">${topic ? `<h3>${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(topic.label || topic.topic))}</h3>` : ''}
            <p>${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(topic ? topic.line : npcGreeting(runtime, npc)))}</p></section>
            <nav class="npc-dialog-talk" aria-label="${archived ? heading : runtime.deps._t('이야깃거리')}"><h4>${heading}</h4><ul class="npc-dialog-topics">${archived ? '' : npcQuestLinks(runtime,npc)}${keys}</ul></nav>
            ${npcFoot(runtime, view)}`;
}

export function npcFoot(runtime, view) {
    if (!runtime.deps.contentProgression.opening.canOpen(runtime.deps.game, 'tab-trade')) return '';
    const doors = runtime.deps.npcShopUi.door(view.npc) + runtime.deps.orgaExchangeUi.door(view.npc);
    return doors ? `<footer class="npc-dialog-foot">${doors}</footer>` : '';
}

export function npcTopics(runtime, npc) {
    const rows = (runtime.deps.STORY_NPCS[npc.id] || {}).dialogues || [], act = npcReachedAct(runtime), loop = runtime.deps.game.season || 1;
    return { open: rows.filter(row => {
        if (row.reqAct > act || row.reqLoop > loop) return false;
        if (row.reqJournal && !runtime.deps.game.journalEntries.includes(row.reqJournal)) return false;
        return !row.requires || row.requires.every(id => runtime.deps.contentProgression.isUnlocked(id));
    }) };
}

export function npcReachedAct(runtime) {
    if ((runtime.deps.game.season || 1) > 1) return runtime.deps.STORY_ACTS.length;
    const zone = Math.max(Number(runtime.deps.game.maxZoneId) || 0, Number.isInteger(runtime.deps.game.currentZoneId) ? runtime.deps.game.currentZoneId : 0);
    return runtime.deps.STORY_ACTS.filter((act, index) => index <= zone).reduce((top, act) => Math.max(top, act.order), 1);
}

// Field encounters have their own scene. The roster keeps the last farewell until the next meeting.
function pastHakenTalk(runtime, npc) {
    if (npc.id !== 'haken' || npc.line) return false;
    const { game } = runtime.deps;
    return game.maxZoneId >= 5 || game.npcMet.haken?.loop < game.season;
}

export function npcGreeting(runtime, npc) {
    if (npc.line) return npc.line;
    // The roster has no scene. A later act's entrance line can describe a fight already over.
    const { game, STORY_NPCS, STORY_ACT_ENCOUNTERS } = runtime.deps;
    if (pastHakenTalk(runtime, npc)) {
        return STORY_ACT_ENCOUNTERS[5].boss.farewell;
    }
    const lines = STORY_NPCS[npc.id];
    return (game.season > 1 ? lines?.returnGreeting : lines?.greeting) || npc.title;
}

export function npcHeard(runtime, npc, topic) {
    return runtime.deps.game.npcHeard.includes(view_npcHeardKey(runtime, npc, topic));
}
