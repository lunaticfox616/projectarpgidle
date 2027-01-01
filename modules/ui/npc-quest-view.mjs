import { questList, questStage, decideQuest } from '../domain/npc-quests.mjs';

export function npcErrands(deps,id) {
    return questList(deps.game,deps.contentProgression,id);
}

export function questTag(t,stage) {
    switch(stage) {
        case 'report': return t('보고 가능');
        case 'active': return t('진행 중');
        case 'paid': return t('완료');
        default: return t('새 의뢰');
    }
}

// Keep a single, short stat line. The dialog still explains conditions and effective dates.
export function questRewardLine(deps,key) {
    const text=deps.escapeHTML(deps._t(key));
    const highlighted=text.replace(/\+\d+(?:%p?|칸)?|\d+%\s*→\s*\d+%/g,value=>`<b>${value}</b>`);
    return `<span class="quest-benefit">${highlighted}</span>`;
}

export function npcQuestLinks(runtime,npc) {
    const deps=runtime.deps;
    return npcErrands(deps,npc.id).map(({q,stage})=>
        `<li><button type="button" class="${stage==='paid'?'is-heard':'is-new'}" data-request="${q.id}"><span>${deps.escapeHTML(deps._t(q.title))}${questRewardLine(deps,q.rewardBrief || q.reward)}</span><em>${questTag(deps._t,stage)}</em></button></li>`).join('');
}

function questAction(t,stage) {
    if (stage==='paid') return '';
    if (stage==='offer') return ['accept',t('의뢰 수락')];
    return stage==='report' ? ['claim',t('보상 받기')] : ['track',t('목표 추적')];
}

function questLine(row) {
    const {q,stage,next}=row;
    if(stage==='paid') return q.thanks;
    if(stage==='report') return q.report;
    if(stage==='active') return q.line;
    return next ? q.line : q.known;
}

export function questDialog(runtime,view) {
    const d=runtime.deps, t=d._t;
    const row=questStage(d.game,d.contentProgression,view.quest,view.npc.id);
    if (!row) return '';
    const {q,stage,done}=row, action=questAction(t,stage);
    const safe=text=>d.escapeHTML(t(text));
    const steps=q.steps.map(([,label],i)=>`<li class="${done[i]?'met':''}">${safe(label)}${done[i]?`<small>${stage==='offer'?t('기록 보유'):t('달성')}</small>`:''}</li>`).join('');
    const blocked=d.game.woodsmanBuildLock || d.game.isBackgroundCalculation;
    const button=action ? `<button type="button" data-decide="${action[0]}" ${blocked?'disabled':''}>${action[1]}</button>` : '';
    return `<section class="npc-dialog-speech" aria-live="polite"><h3>${safe(q.title)}</h3><p>“${safe(questLine(row))}”</p></section>
        <section class="npc-dialog-talk npc-commission"><h4>${questTag(t,stage)}</h4><ul>${steps}</ul>
        <h4>${stage==='paid'?t('받은 보상'):t('영구 보상')}</h4><p>${safe(q.reward)}</p>
        ${blocked&&action?`<small>${t('전투 잠금 또는 정산이 끝난 후 진행할 수 있어요.')}</small>`:''}</section>
        <footer class="npc-dialog-foot npc-commission-actions">${button}<button type="button" data-talk-back>${t('다른 이야기')}</button></footer>`;
}

export function questDialogAction(runtime,view,control) {
    const d=runtime.deps, owner=d.game;
    if (control.hasAttribute('data-talk-back')) {
        view.quest=null;
        return true;
    }
    const id=control.dataset.request || view.quest;
    if (!id || !questStage(owner,d.contentProgression,id,view.npc.id)) return false;
    if (control.dataset.request) { view.quest=id; return true; }
    const kind=control.dataset.decide;
    if (!decideQuest(owner,d.contentProgression,{id,npc:view.npc.id,kind})) return true;
    if (kind==='claim') d.playerStatCache.invalidate();
    d.saveGame();
    d.updateStaticUI();
    d.runGoalSystemRefresh();
    if (kind!=='claim') runtime.state.npcDialog.close();
    return true;
}
