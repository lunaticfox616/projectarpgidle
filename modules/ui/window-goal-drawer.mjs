import { isDesktopWindowed, closeRailMiscPanel } from './window-queries.mjs';
import { saveLayoutState } from './window-layout-store.mjs';
import { openWindow } from './window-panels.mjs';
import { signalGoalCompletion } from './goal-feedback.mjs';
import { questRewardLine } from './npc-quest-view.mjs';
import { listenWindow } from './window-view-lifetime.mjs';

// Integer outlines sit inside the same wood frame as the other goal controls.
const pinGlyph = `<span class="goal-tool-face" aria-hidden="true"><svg viewBox="0 0 18 18" shape-rendering="crispEdges">
    <g class="goal-pin-free">
        <path fill="currentColor" d="M10 1h2v2h2v2h2v2h1v2h-3V8h-1v1h-1v1h-1v5H9v-2H7v-2H6v-1H4V8H2V6h6V5h1V4h1V3H9V1Z"/>
        <path fill="#fff1c6" d="M10 2h2v2h-2zM4 6h4v1H4zM9 5h1v1H9z"/>
        <path fill="#e6dab8" d="M6 10h2v2H6v1H5v1H4v1H3v1H1v-1h1v-1h1v-1h1v-1h1v-1h1Z"/>
    </g>
    <g class="goal-pin-set">
        <path fill="#b4742f" d="M4 1h10v3h-2v4h2v1h1v3H3V9h1V8h2V4H4z"/>
        <path fill="currentColor" d="M4 1h10v2H4zM6 4h5v4H6zM5 8h8v1h2v2H3V9h2Z"/>
        <path fill="#fff4bf" d="M4 1h8v1H4zM7 4h1v4H7zM5 9h7v1H5zM8 12h2v4H8z"/>
    </g>
</svg></span>`;
const foldGlyph = `<span class="goal-tool-face" aria-hidden="true"><svg viewBox="0 0 18 18" shape-rendering="crispEdges">
    <path fill="currentColor" d="M1 5h4v2h2v2h4V7h2V5h4v3h-2v2h-2v2h-2v2H7v-2H5v-2H3V8H1Z"/>
    <path fill="#fff1c6" d="M1 5h4v1H1zM13 5h4v1h-4zM7 9h4v1H7z"/>
</svg></span>`;

export function mountGoalDrawer(runtime, drawer) {
    let battlefield = isDesktopWindowed(runtime) ? runtime.deps.document.getElementById('battlefield-wrap') : null;
    if (!battlefield) {
        runtime.deps.document.body.appendChild(drawer);
        return;
    }
    battlefield.appendChild(drawer);
}

export function installGoalDrawer(runtime) {
    let existing = runtime.deps.document.getElementById('ui-goal-drawer');
    if (existing) {
        mountGoalDrawer(runtime, existing);
        return;
    }
    let drawer = runtime.deps.document.createElement('div');
    drawer.id = 'ui-goal-drawer';
    drawer.className = 'ui-goal-drawer';
    // 목표 데이터가 presentGoalDrawer로 전달되기 전에는 손잡이도 노출하지 않는다.
    drawer.style.display = 'none';
    drawer.innerHTML = '<div class="ui-goal-panel">'
        + '<div id="ui-goal-body">'
        + '<div class="ui-goal-head-row">'
        + '<div id="ui-goal-emblem" aria-hidden="true"></div>'
        + '<div class="goal-heading"><span id="ui-goal-badge" class="ui-goal-badge"></span>'
        + '<div id="ui-goal-title" class="ui-goal-title"></div></div>'
        + `<button type="button" id="ui-goal-choose" aria-expanded="false" aria-controls="ui-goal-menu">${runtime.deps._t('목표 선택')}</button>`
        + `<button type="button" id="ui-goal-pin">${pinGlyph}</button>`
        + '</div>'
        + '<div id="ui-goal-menu" hidden></div><div id="ui-goal-current">'
        + '<div class="goal-track"><div class="goal-track-data">'
        + '<div id="ui-goal-desc" class="ui-goal-desc"></div>'
        + '<div id="ui-goal-progress" class="ui-goal-progress"></div>'
        + '<div id="ui-goal-bar" class="ui-goal-bar"><span id="ui-goal-bar-fill" class="ui-goal-bar-fill"></span><span class="goal-sheen" aria-hidden="true"></span></div>'
        + '</div><button type="button" id="ui-goal-action" class="ui-goal-action"></button></div>'
        + '<div id="ui-goal-notices" class="ui-goal-notices"></div></div>'
        + '</div>'
        + `<button type="button" id="ui-goal-toggle" aria-expanded="false" aria-label="${runtime.deps._t('목표 열기/닫기')}" aria-controls="ui-goal-body">`
        + '<span id="ui-goal-handle-icon" class="ui-goal-handle-icon"></span>'
        + `<span id="ui-goal-handle-title" class="ui-goal-handle-title">${runtime.deps._t('목표')}</span>`
        + foldGlyph
        + '</button>'
        + '<div id="ui-goal-handle-bar" class="ui-goal-handle-bar"><span id="ui-goal-handle-fill" class="ui-goal-handle-fill"></span></div>'
        + '</div>';
    mountGoalDrawer(runtime, drawer);
    listenWindow(runtime, drawer.querySelector('#ui-goal-toggle'), 'click', () => toggleGoalDrawer(runtime));
    listenWindow(runtime, drawer.querySelector('#ui-goal-choose'), 'click', () => setGoalPicker(runtime,drawer.querySelector('#ui-goal-menu').hidden));
    listenWindow(runtime, drawer.querySelector('#ui-goal-menu'), 'click', event=>chooseGoal(runtime,event));
    listenWindow(runtime, drawer.querySelector('#ui-goal-pin'), 'click', runtime.handlers.toggleGoalPin);
    syncGoalPin(runtime);
    listenWindow(runtime, drawer.querySelector('#ui-goal-action'), 'click', runtime.handlers.openGoalDrawerTarget);
}

/** 휴대폰에서 다른 화면으로 옮기면 열린 서랍을 접는다(고정했으면 그대로) — 펼친 서랍이 탭을 바꿔도 화면 절반을 덮은 채
* 남았다(검토 2026-10-01). 전투 화면에서 다른 곳을 누르는 것으로는 닫지 않는다. */
export function collapseGoalDrawerUnlessPinned(runtime) {
    let drawer = runtime.deps.document.getElementById('ui-goal-drawer');
    if (!drawer || !drawer.classList.contains('expanded') || runtime.state.layoutState.goals.pinned) return;
    toggleGoalDrawer(runtime, false);
}

export function toggleGoalDrawer(runtime, force) {
    let drawer = runtime.deps.document.getElementById('ui-goal-drawer');
    if (!drawer) return;
    let expanded = force === undefined ? !drawer.classList.contains('expanded') : !!force;
    if (expanded) closeRailMiscPanel(runtime);
    else setGoalPicker(runtime,false);
    drawer.classList.toggle('expanded', expanded);
    let toggle = drawer.querySelector('#ui-goal-toggle');
    if (toggle) toggle.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    syncGoalAccessButtons(runtime, runtime.state.goalRuntime.currentGoal);
    runtime.state.layoutState.goals.expanded = expanded;
    saveLayoutState(runtime);
}

export function syncGoalAccessButtons(runtime, goal) {
    let drawer = runtime.deps.document.getElementById('ui-goal-drawer');
    let expanded = !!(drawer && drawer.classList.contains('expanded'));
    ['btn-combat-goal-toggle'].forEach(id => {
        let access = runtime.deps.document.getElementById(id);
        if (!access) return;
        access.hidden = !goal;
        access.setAttribute('aria-expanded', expanded ? 'true' : 'false');
        access.classList.toggle('mandatory', !!(goal && goal.mandatory));
        if (goal) access.style.setProperty('--goal-tone', goalTone(runtime, goal));
    });
}

function syncGoalPin(runtime) {
    const pin=runtime.deps.document.getElementById('ui-goal-pin');
    if (!pin) return;
    const pinned=runtime.state.layoutState.goals.pinned;
    const label=runtime.deps._t(pinned ? '목표 고정 해제' : '목표 고정');
    pin.setAttribute('aria-pressed',String(pinned));
    pin.setAttribute('aria-label',label);
    pin.dataset.tip=label;
}

export function toggleGoalPin(runtime) {
    runtime.state.layoutState.goals.pinned = !runtime.state.layoutState.goals.pinned;
    saveLayoutState(runtime);
    syncGoalPin(runtime);
    if (runtime.state.layoutState.goals.pinned && runtime.state.goalRuntime.collapseTimer) {
        (0, runtime.deps.clearTimeout)(runtime.state.goalRuntime.collapseTimer);
        runtime.state.goalRuntime.collapseTimer = null;
    }
    if (!runtime.state.layoutState.goals.pinned) scheduleGoalAutoCollapse(runtime);
}

export function isGoalAutoCollapseBlocked(runtime) {
    let goal = runtime.state.goalRuntime.currentGoal;
    return !goal || !!runtime.state.layoutState.goals.pinned;
}

export function isBlockingOverlayVisible(runtime) {
    return !!runtime.deps.document.querySelector('.tutorial-overlay.active:not(#tutorial-overlay), .background-combat-progress-overlay');
}

export function scheduleGoalAutoCollapse(runtime) {
    if (runtime.state.goalRuntime.collapseTimer) (0, runtime.deps.clearTimeout)(runtime.state.goalRuntime.collapseTimer);
    runtime.state.goalRuntime.collapseTimer = null;
    if (isGoalAutoCollapseBlocked(runtime)) return;
    const owner = runtime.deps.game;
    runtime.state.goalRuntime.collapseTimer = (0, runtime.deps.setTimeout)(() => {
        runtime.state.goalRuntime.collapseTimer = null;
        if (!runtime.active || owner !== runtime.deps.game) return;
        let drawer = runtime.deps.document.getElementById('ui-goal-drawer');
        if (!drawer || !drawer.classList.contains('expanded') || isGoalAutoCollapseBlocked(runtime)) return;
        // 사용자가 서랍을 보고 있는 동안에는 수납을 미룬다.
        if (drawer.matches(':hover') || drawer.contains(runtime.deps.document.activeElement)) {
            scheduleGoalAutoCollapse(runtime);
            return;
        }
        toggleGoalDrawer(runtime, false);
        }, runtime.state.GOAL_AUTO_COLLAPSE_MS);
}

export function openGoalTarget(runtime, target) {
    if (target?.switchTo) return pickTarget(runtime,target.switchTo);
    if (target?.requestId && target.stage!=='active') return openRequest(runtime,target);
    if (!target?.actionTabId) return;
    openTabTarget(runtime,target);
}

function openTabTarget(runtime,target) {
    // 데스크톱 창 모드에서는 탭 재클릭이 창 닫기로 동작하므로, 목표 바로가기는
    // 원본 탭 갱신 뒤 항상 창을 열고 포커스하는 단방향 동작으로 처리한다.
    if (isDesktopWindowed(runtime) && runtime.state.originalSwitchTab && runtime.state.WINDOW_DEFS[target.actionTabId]) {
        // 기록·보조장비처럼 병합 그룹의 런처인 탭은 안쪽 패널 선택까지 맞춰야
        // 누른 화면(저널)이 실제로 보인다. 아니면 마지막에 보던 패널(도감)이 열린다.
        let merged = typeof runtime.deps.getMergedTabGroup === 'function' ? (0, runtime.deps.getMergedTabGroup)(target.actionTabId) : null;
        if (merged && typeof runtime.deps.window.switchMergedTabSubtab === 'function') runtime.deps.window.switchMergedTabSubtab(merged[0], target.actionTabId, { keepWindowOpen: true });
        else runtime.state.originalSwitchTab(target.actionTabId);
        openWindow(runtime, target.actionTabId);
    } else if (typeof runtime.deps.window.switchTab === 'function') {
        runtime.deps.window.switchTab(target.actionTabId);
    } else {
        return;
    }
    openGoalSubtab(runtime, target);
}

/** The screen inside the opened window: a story act on the world map (actionMapAct, js/goal-system.js), else the sub-tab. */
export function openGoalSubtab(runtime, target) {
    if (Number.isInteger(target.actionMapAct) && runtime.deps.window.explorationAtlasUi) { runtime.deps.window.explorationAtlasUi.openAct(target.actionMapAct); return; }
    const subtab = target.actionSubtabId;
    if (!subtab) return;
    if (subtab.startsWith('map-explore-')) {
        callGlobalIfPresent(runtime, 'switchMapSubtab', 'map-tab-zones');
        callGlobalIfPresent(runtime, 'switchMapExploreSubtab', subtab);
        if (target.atlasView) runtime.deps.window.atlasUi.setView(target.atlasView);
        return;
    }
    const row = runtime.state.GOAL_SUBTAB_SWITCHES.find(([prefix]) => subtab.startsWith(prefix));
    if (row) callGlobalIfPresent(runtime, row[1], subtab);
}

export function callGlobalIfPresent(runtime, name, arg) {
    if (typeof runtime.deps.window[name] === 'function') runtime.deps.window[name](arg);
}

export function openGoalDrawerTarget(runtime) {
    // 목표 버튼은 관련 화면을 열기만 한다. 재화 소비/입장/실행은 하지 않는다.
    openGoalTarget(runtime, runtime.state.goalRuntime.currentGoal);
}

export function openGoalNoticeTarget(runtime, index) {
    let goal = runtime.state.goalRuntime.currentGoal;
    let notices = goal && Array.isArray(goal.notices) ? goal.notices : [];
    let notice = notices[Math.max(0, Math.floor(Number(index) || 0))];
    if (notice && typeof notice === 'object') openGoalTarget(runtime, notice);
}

export function escapeGoalText(runtime, value) {
    return (0, runtime.deps.escapeHTML)((0, runtime.deps.stripDecorativeEmoji)(value));
}

/** 같은 알림이면 다시 그리지 않는다 — 1~10초마다 같은 두 단추를 새로 만들었다(검토 4차). */
export function setGoalNoticesHtml(runtime, notices, html) {
    if (notices.__goalHtml !== html) { notices.innerHTML = html; notices.__goalHtml = html; }
    notices.style.display = html ? '' : 'none';
}

export function setGoalDrawerText(runtime, id, text) {
    let el = runtime.deps.document.getElementById(id);
    if (!el) return;
    let cleanText = (0, runtime.deps.stripDecorativeEmoji)(text);
    if (el.textContent !== cleanText) el.textContent = cleanText;
    el.style.display = cleanText ? '' : 'none';
}

export function getGoalProgressPct(runtime, goal) {
    if (Number.isFinite(goal.progressPct)) return Math.max(0, Math.min(100, Math.round(goal.progressPct)));
    if (Number.isFinite(goal.current) && Number.isFinite(goal.target) && goal.target > 0) {
        return Math.max(0, Math.min(100, Math.round((goal.current / goal.target) * 100)));
    }
    return null;
}

export function setGoalDrawerBar(runtime, barId, fillId, pct) {
    let bar = runtime.deps.document.getElementById(barId);
    let fill = runtime.deps.document.getElementById(fillId);
    if (!bar || !fill) return;
    bar.style.display = pct === null ? 'none' : '';
    if (pct !== null) fill.style.width = `${pct}%`;
}

export function renderGoalDrawerContent(runtime, goal) {
    let hasProgress = Number.isFinite(goal.current) && Number.isFinite(goal.target);
    let pct = getGoalProgressPct(runtime, goal);
    // 제목과 이동 버튼은 수치가 갱신되어도 유지한다.
    renderGoalBadge(runtime, goal);
    setGoalDrawerText(runtime, 'ui-goal-title', goal.title);
    setGoalDrawerText(runtime, 'ui-goal-desc', goal.description);
    setGoalDrawerBar(runtime, 'ui-goal-bar', 'ui-goal-bar-fill', pct);
    let progressText = Object.prototype.hasOwnProperty.call(goal, 'progressText')
        ? goal.progressText
        : (hasProgress ? (0, runtime.deps._t)('현재 {current} / {target}', { current: goal.current, target: goal.target }) : '');
    setGoalDrawerText(runtime, 'ui-goal-progress', progressText);
    const usable = goal.actionLabel && (goal.actionTabId || goal.requestId);
    setGoalDrawerText(runtime,'ui-goal-action',usable ? goal.actionLabel : '');
    renderGoalNotices(runtime, goal);
    setGoalDrawerBar(runtime, 'ui-goal-handle-bar', 'ui-goal-handle-fill', pct);
    let drawer = runtime.deps.document.getElementById('ui-goal-drawer');
    if (drawer) {
        drawer.classList.toggle('ui-goal-mandatory', !!goal.mandatory);
        drawer.style.setProperty('--goal-tone', goalTone(runtime, goal));
    }
    syncGoalAccessButtons(runtime, goal);
}

function emblem(runtime,row) {
    if (row.npc && runtime.deps.STORY_NPCS[row.npc]) {
        const src=runtime.deps.STAGE_NPC_ART.path+row.npc+'-portrait.webp';
        return `<img alt="" decoding="async" src="${runtime.deps.escapeHTML(src)}">`;
    }
    const marks={'loop-requirement':'loop','first-weapon-equip':'equipment','story-progress':'battle',
        'endless-chaos-record':'loop',pinnacle:'battle',unlock:'passive',cosmos:'explore'};
    return `<i class="goal-mark goal-mark-${marks[row.track] || 'map'}"></i>`;
}

function renderGoalBadge(runtime, goal) {
    const doc=runtime.deps.document;
    const mark=doc.getElementById('ui-goal-emblem');
    const html=emblem(runtime,goal);
    if (mark.__mark!==html) {
        mark.innerHTML=html;
        mark.__mark=html;
    }
    setGoalDrawerText(runtime,'ui-goal-badge',goal.categoryLabel || '');
}

function setGoalPicker(runtime,open) {
    const root=runtime.deps.document.getElementById('ui-goal-body');
    const picker=root.querySelector('#ui-goal-menu');
    if (picker.hidden===!open) return;
    picker.hidden=!open;
    if (open) {
        const goal=runtime.state.goalRuntime.currentGoal;
        renderGoalPicker(runtime,goal);
        showGoalPage(picker,goal.type==='commission'?'quests':'journey');
    }
    root.querySelector('#ui-goal-current').hidden=open;
    const button=root.querySelector('#ui-goal-choose');
    button.textContent=open ? runtime.deps._t('돌아가기') : runtime.deps._t('목표 선택');
    button.setAttribute('aria-expanded',String(open));
    root.scrollTop=0;
}

function pickTarget(runtime,key) {
    const d=runtime.deps;
    const goal=runtime.state.goalRuntime.currentGoal;
    if (!goal || !d.game?.npcQuests || (key && !goal.options.some(row=>row.track===key))) return;
    d.game.npcQuests.tracked=key;
    d.game.npcQuests.resume='';
    setGoalPicker(runtime,false);
    d.runGoalSystemRefresh();
}

function openRequest(runtime,target) {
    const d=runtime.deps;
    const npc=d.STORY_NPCS[target.npc], met=d.game.npcMet?.[target.npc];
    if (!npc || !met) return;
    d.contentUnlockUi.openNpc({id:target.npc,name:npc.name,title:npc.title,tone:met.tone,line:''},'talk',target.requestId);
}

function chooseGoal(runtime,event) {
    const section=event.target.closest('[data-goal-page]');
    if (section) {
        showGoalPage(section.parentElement.parentElement,section.dataset.goalPage);
        return;
    }
    const button=event.target.closest('button[data-goal-key]');
    if (!button) return;
    const key=button.dataset.goalKey;
    const row=runtime.state.goalRuntime.currentGoal?.options.find(option=>option.track===key);
    if (row?.requestId) openRequest(runtime,row);
    else pickTarget(runtime,key);
}

function questEntry(runtime,row,label,progress) {
    const clean=value=>escapeGoalText(runtime,value);
    const tag=label ? `<strong>${clean(label)}</strong>` : `<span class="goal-area">${clean(row.area || progress)}</span>`;
    return `<span class="goal-entry"><span class="goal-quest-line"><small>${clean(row.contact)}</small>
        <span>${clean(row.title)}</span>${tag}</span>${questRewardLine(runtime.deps,row.rewardBrief)}</span>`;
}

function goalOption(runtime,row,selected) {
    const clean=value=>escapeGoalText(runtime,value);
    const detail=row.alternate ? runtime.deps._t('우주계') : row.categoryLabel;
    const label=selected ? runtime.deps._t('추적 중') : '';
    const progress=Number.isFinite(row.current) && Number.isFinite(row.target) ? `${row.current} / ${row.target}` : '';
    const meter=progress ? `<small>${progress}</small>` : '';
    const entry=row.requestId ? questEntry(runtime,row,label,progress) :
        `<span class="goal-entry"><small>${clean(detail)}</small>${clean(row.title)}</span>${label ? `<strong>${clean(label)}</strong>` : meter}`;
    return `<button type="button" data-goal-key="${clean(row.track)}" style="--row-tone:${goalTone(runtime,row)}" aria-current="${selected}" class="goal-choice">
        <span class="goal-token" aria-hidden="true">${emblem(runtime,row)}</span>
        ${entry}</button>`;
}

function showGoalPage(menu,page) {
    if (!menu.querySelector('[data-goal-list="journey"] button')) page='quests';
    menu.dataset.page=page;
    for (const btn of menu.querySelectorAll('[data-goal-page]')) btn.setAttribute('aria-pressed',String(btn.dataset.goalPage===page));
    for (const panel of menu.querySelectorAll('[data-goal-list]')) panel.hidden=panel.dataset.goalList!==page;
    menu.scrollTop=0;
}

function renderGoalPicker(runtime,goal) {
    const d=runtime.deps, t=d._t;
    const menu=d.document.getElementById('ui-goal-menu');
    const rows=goal.options||[];
    const group=(label,items)=> items.length ? `<h4 style="--row-tone:${goalTone(runtime,items[0])}">${label}</h4>`+items.map(row=>goalOption(runtime,row,goal.id===row.id && row.stage!=='offer')).join('') : '';
    const paid=rows.filter(row=>row.stage==='paid');
    const auto=goal.manual ? `<button type="button" class="goal-auto" data-goal-key="">${t('자동 안내로 돌아가기')}</button>` : '';
    const paths=rows.filter(row=>!row.requestId).map(row=>goalOption(runtime,row,goal.id===row.id)).join('');
    const report=group(t('보고 가능'),rows.filter(row=>row.stage==='report'));
    const active=group(t('진행 중인 의뢰'),rows.filter(row=>row.stage==='active'));
    const fresh=group(t('새 의뢰'),rows.filter(row=>row.stage==='offer'));
    const archive=paid.length ? `<details><summary>${t('받은 보상')}</summary>${paid.map(row=>goalOption(runtime,row,false)).join('')}</details>` : '';
    const quests=report+active+fresh+archive;
    const count=rows.filter(row=>row.requestId && (report ? row.stage==='report' : row.stage!=='paid')).length;
    const header=quests && (paths || auto) ? `<div class="goal-pages"><button type="button" data-goal-page="journey">${t('여정')}</button>
        <button type="button" data-goal-page="quests">${report?t('의뢰 보고'):t('의뢰')}${count ? ` <b>${count}</b>` : ''}</button></div>` : '';
    const html=header+`<div data-goal-list="journey">${auto+paths}</div><div data-goal-list="quests">${quests}</div>`;
    refreshMenu(menu,html,quests,archive);
}

function refreshMenu(menu,html,quests,archive) {
    if (menu.__goalHtml!==html) {
        const keep=menu.querySelector('details')?.open;
        const offset=menu.scrollTop;
        const focus=menu.ownerDocument.activeElement;
        const key=menu.contains(focus) && focus.dataset.goalKey;
        menu.innerHTML=html;
        menu.__goalHtml=html;
        showGoalPage(menu,quests && menu.dataset.page==='quests'?'quests':'journey');
        if (keep && archive) menu.querySelector('details').open=true;
        menu.scrollTop=offset;
        if (key) [...menu.querySelectorAll('[data-goal-key]')].find(b=>b.dataset.goalKey===key)?.focus({preventScroll:true});
    }
}

function renderGoalNotices(runtime, goal) {
    const notices = runtime.deps.document.getElementById('ui-goal-notices');
    if (!notices) return;
    const t=runtime.deps._t;
    setGoalNoticesHtml(runtime, notices, (goal.notices||[]).map((row,index)=>{
        const label=row.status || (row.track==='loop-requirement' ? t('다음 루프') : row.switchTo ? t('다른 경로') : t('보상'));
        const token=row.npc ? `<span class="goal-token" aria-hidden="true">${emblem(runtime,row)}</span>` : '';
        const contact=row.npc ? `<span class="goal-contact">${escapeGoalText(runtime,row.contact)}</span>` : '';
        return `<button type="button" class="ui-goal-notice-action" style="--row-tone:${goalTone(runtime,row)}" onclick="openGoalNoticeTarget(${index})">${token}<span class="goal-entry"><small>${escapeGoalText(runtime,label)}${contact}</small>${escapeGoalText(runtime,row.npc ? row.title : row.text)}</span></button>`;
    }).join(''));
}

/**
* 목표 안내 서랍의 단일 진입점. 목표 선정 로직(후속 PR)이 결과를 전달하는 마운트 지점이다.
* @param {?{id: string, title: string, description?: string, current?: number, target?: number,
*           actionLabel?: string, actionTabId?: string, mandatory?: boolean, stage?: string,
*           notices?: Array<string|{text: string, actionTabId?: string, actionSubtabId?: string}>}} goal null/불완전 값이면 서랍 전체를 숨긴다.
*/
export function presentGoalDrawer(runtime, goal) {
    let drawer = runtime.deps.document.getElementById('ui-goal-drawer');
    if (!drawer) return;
    if (!goal || typeof goal !== 'object' || !goal.id || !goal.title) {
        runtime.state.goalRuntime.currentGoal = null;
        runtime.state.goalRuntime.signature = '';
        drawer.style.display = 'none';
        syncGoalAccessButtons(runtime, null);
        return;
    }
    refreshGoalView(runtime,drawer,goal);
    // 진행 숫자 변화가 아니라 목표 자체(id)/단계(stage)/필수 여부가 바뀔 때만 자동으로 펼친다.
    markGoalAutoExpand(runtime, goal);
    if (!runtime.state.goalRuntime.pendingAutoExpand) return;
    // 선택 모달 등 차단형 오버레이가 같은 내용을 안내 중이면 펼침을 보류했다가,
    // 오버레이가 닫힌 뒤의 다음 갱신에서 실행한다.
    if (isBlockingOverlayVisible(runtime)) return;
    runtime.state.goalRuntime.pendingAutoExpand = false;
    // 휴대폰에서는 새 목표마다 하단 시트가 화면 대부분을 가리지 않도록 손잡이만 갱신한다.
    // 사용자가 손잡이를 누른 경우에만 상세 목표를 펼친다.
    if (!isDesktopWindowed(runtime)) return;
    toggleGoalDrawer(runtime, true);
    flashImportantGoal(runtime, drawer, goal);
    scheduleGoalAutoCollapse(runtime);
}

function refreshGoalView(runtime,drawer,goal) {
    const previous=runtime.state.goalRuntime.currentGoal;
    syncPickerTarget(runtime,goal);
    // 클릭 시에는 최신 입장 경로를 쓴다. 바뀐 내용만 그리고 자동 펼침 보류는 계속 확인한다.
    runtime.state.goalRuntime.currentGoal = goal;
    drawer.style.display = '';
    if (!sameGoalView(previous,goal)) renderGoalDrawerContent(runtime, goal);
    if (!drawer.querySelector('#ui-goal-menu').hidden && !sameOptions(previous,goal)) renderGoalPicker(runtime,goal);
    signalGoalCompletion(runtime,drawer,previous,goal);
}

const displayFields=['id','track','stage','title','categoryLabel','description','progressText','progressPct',
    'current','target','actionLabel','actionTabId','mandatory','npc','requestId'];
const noticeFields=['track','stage','text','title','contact','status','npc','switchTo'];
const optionFields=['id','track','stage','title','categoryLabel','contact','npc','rewardBrief','current','target','alternate','area'];

function sameRows(a=[],b=[],keys) {
    return a.length===b.length && a.every((row,i)=>keys.every(key=>row[key]===b[i][key]));
}

function sameGoalView(before,after) {
    return before && displayFields.every(key=>before[key]===after[key])
        && sameRows(before.notices,after.notices,noticeFields);
}

function sameOptions(before,after) {
    return before && before.id===after.id && before.manual===after.manual && sameRows(before.options,after.options,optionFields);
}

function syncPickerTarget(runtime,goal) {
    const current=runtime.state.goalRuntime.currentGoal;
    if (current?.track!==goal.track || (current?.stage==='offer' && goal.stage!=='offer')) setGoalPicker(runtime,false);
}

function markGoalAutoExpand(runtime, goal) {
    const signature = [goal.id, goal.stage || '', goal.mandatory ? 1 : 0].join('|');
    if (signature !== runtime.state.goalRuntime.signature) {
        runtime.state.goalRuntime.signature = signature;
        runtime.state.goalRuntime.pendingAutoExpand = true;
    }
}

/** 반드시 할 목표가 새로 펼쳐지면 판이 두 번 반짝인다(css/themes/pixel.css .ui-goal-flash). 이어서 오면 처음부터 다시 반짝인다. */
export function flashImportantGoal(runtime, drawer, goal) {
    if (!goal.mandatory) return;
    (0, runtime.deps.clearTimeout)(runtime.state.goalRuntime.flashTimer);
    drawer.classList.remove('ui-goal-flash');
    void drawer.offsetWidth;
    drawer.classList.add('ui-goal-flash');
    const owner = runtime.deps.game;
    runtime.state.goalRuntime.flashTimer = (0, runtime.deps.setTimeout)(() => {
        runtime.state.goalRuntime.flashTimer = null;
        if (runtime.active && owner === runtime.deps.game && drawer.isConnected) drawer.classList.remove('ui-goal-flash');
        }, runtime.state.GOAL_FLASH_MS);
}

export function installSettingsReset(runtime) {
    let host = runtime.deps.document.getElementById('settings-window-actions');
    if (!host || runtime.deps.document.getElementById('btn-reset-window-layout')) return;
    let button = runtime.deps.document.createElement('button');
    button.id = 'btn-reset-window-layout';
    button.className = 'cfg-btn cfg-btn--neutral';
    button.type = 'button';
    button.textContent = (0, runtime.deps._t)('UI 배치 초기화');
    listenWindow(runtime, button, 'click', runtime.handlers.resetWindowLayout);
    host.appendChild(button);
}

export function goalTone(runtime, goal) {
    const tones=runtime.state.GOAL_TONES;
    if (goal.requestId) return tones[goal.stage] || tones.commission;
    return tones[goal.track] || (goal.mandatory ? '#f0a04a' : '#d9b066');
}
