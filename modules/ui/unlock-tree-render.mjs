import { beyondUnlockPreview } from '../common/unlock-preview.mjs';
import { readyRows, view_parentsOpen, unseenIds, stateOf, headHtml, canvasHtml, overviewHtml, nowEntry, nowLeft } from './unlock-tree-markup.mjs';
import { goalHtml, detailHtml } from './unlock-tree-detail.mjs';
import { listenView } from './view-events.mjs';
import { syncUnlockOwner, releaseUnlockPanel, beginUnlockGesture } from './unlock-tree-lifetime.mjs';

export function settleSelection(runtime) {
    if (runtime.state.selectionLoop !== runtime.deps.game.season || !runtime.state.unlockBoard.has(runtime.state.view_selectedId)) {
        const ready = readyRows(runtime);
        const current = runtime.state.unlockBoard.rows.find(def => def.id === runtime.state.view_selectedId);
        runtime.state.view_selectedId = (ready.find(def => !def.rail) || ready[0] || current || runtime.state.unlockBoard.rows.find(def => def.id === 'passiveTree')).id;
        runtime.state.selectionLoop = runtime.deps.game.season;
    }
    return runtime.deps.CONTENT_UNLOCK_CATALOG.find(def => def.id === runtime.state.view_selectedId);
}

export function readMarks(runtime) {
    const owned = new Set(runtime.state.unlockBoard.rows.filter(def => runtime.deps.contentProgression.isUnlocked(def.id)).map(def => def.id));
    const open = new Set(runtime.state.unlockBoard.rows.filter(def => view_parentsOpen(runtime, def)).map(def => def.id));
    const marks = { lit: new Set(), fresh: new Set(), unseen: unseenIds(runtime) };
    if (runtime.state.view_shownOwned) {
        owned.forEach(id => { if (!runtime.state.view_shownOwned.has(id)) marks.lit.add(id); });
        open.forEach(id => { if (!runtime.state.view_shownOpenParents.has(id) && !owned.has(id)) marks.fresh.add(id); });
    }
    runtime.state.view_shownOwned = owned;
    runtime.state.view_shownOpenParents = open;
    return marks;
}

export function readPlans(runtime, id) {
    const goalId = runtime.deps.game.contentProgression.plannedUnlockId;
    const goalDef = runtime.state.boardById.get(goalId);
    const goal = goalDef && runtime.state.unlockBoard.has(goalId) ? runtime.deps.window.GameModules.unlockPlan.read(goalId) : null;
    runtime.state.view_plannedPath = new Set(goal?.valid ? goal.ids : []);
    return { plan: runtime.deps.window.GameModules.unlockPlan.read(id), goal };
}

function verticalPanel(runtime, root) {
    const film = root.closest('.loop-cine');
    if (film && film.clientHeight <= 540) return true;
    return root.clientWidth <= 720 || (runtime.deps.window.innerWidth <= 720 && runtime.deps.document.body.classList.contains('mobile-primary-navigation'));
}

// The timeline is a preview, not an entitlement check. Previously owned unlocks stay active.
function limitPreview(runtime) {
    const { boardRows } = runtime.state;
    const season = runtime.deps.game.season;
    if (runtime.state.previewLoop === season) return;
    const visible = runtime.deps.CONTENT_UNLOCK_CATALOG.filter(def =>
        def.minLoop > 1 && !beyondUnlockPreview(def.minLoop, season));
    boardRows.splice(0, boardRows.length, ...visible);
    runtime.state.previewLoop = season;
    runtime.state.boardBase = null;
    runtime.state.view_shownKey = '';
}

export function render(runtime) {
    syncUnlockOwner(runtime);
    const root = runtime.deps.document.getElementById('content-unlock-panel');
    if (!root || !runtime.deps.game.contentProgression) return;
    bindPanel(runtime, root);
    if (!root.clientWidth) return;
    limitPreview(runtime);
    const vertical = verticalPanel(runtime, root);
    const selected = settleSelection(runtime), { plan, goal } = readPlans(runtime, selected.id);
    const states = runtime.state.unlockBoard.rows.map(def => stateOf(runtime, def)).join();
    const key = JSON.stringify([runtime.deps.i18n.language, runtime.deps.game.season, runtime.deps.game.pendingLoopHeroSelection, runtime.deps.contentProgression.balance(), states, runtime.state.view_selectedId, plan, goal, (runtime.deps.game.seenUnlocks || []).length, root.clientHeight, root.clientWidth, vertical]);
    if (runtime.state.view_shownKey === key && root.childNodes.length) return;
    runtime.state.view_shownKey = key;
    const previous = root.querySelector('.unlocks-scroll') || { scrollLeft: 0, scrollTop: 0 };
    const { scrollLeft, scrollTop } = previous;
    (0, runtime.deps.captureUiDisclosureState)(root);
    root.classList.toggle('is-vertical', vertical);
    root.innerHTML = panelHtml(runtime, vertical, goal, selected, plan);
    (0, runtime.deps.restoreUiDisclosureState)(root);
    fillBoard(runtime, root, scrollLeft, scrollTop);
}

function panelHtml(runtime, vertical, goal, selected, plan) {
    const mode = vertical ? ' is-vertical' : '';
    const before = vertical ? 'is-top' : 'is-left', after = vertical ? 'is-bottom' : 'is-right';
    return `${headHtml(runtime, vertical)}${goalHtml(runtime, goal)}<div class="unlocks-view${mode}"><div class="unlocks-scroll"><div class="unlocks-canvas${mode}"></div></div>${vertical ? '<div class="unlock-over-slot"></div>' : ''}
            <div class="unlock-fade ${before}"></div><div class="unlock-fade ${after}"></div><div class="unlock-corner">${(0, runtime.deps._t)('루프')}</div>
            <button type="button" class="unlock-edge ${before}" data-unlock-edge="-1"></button><button type="button" class="unlock-edge ${after}" data-unlock-edge="1"></button>
            <button type="button" class="unlock-to-now" data-unlock-now="1">${(0, runtime.deps._t)('지금으로')}</button></div><aside class="unlock-detail" aria-label="${(0, runtime.deps._t)('고른 해금')}">${detailHtml(runtime, selected, plan)}</aside>`;
}

export function fillBoard(runtime, root, keep, keepTop) {
    runtime.state.stopGesture?.();
    const view = root.querySelector('.unlocks-view'), height = view.clientHeight;
    if (!height) return; // 창이 닫혀 있다: 열려서 크기가 생기면 다시 그린다(bindPanel).
    const previous = runtime.state.view_layoutNow;
    const vertical = root.classList.contains('is-vertical'), width = root.querySelector('.unlocks-scroll').clientWidth;
    const L = runtime.state.view_layoutNow = runtime.state.unlockBoard.layout(height, vertical ? width : 0), marks = readMarks(runtime);
    const canvas = root.querySelector('.unlocks-canvas'), scroller = root.querySelector('.unlocks-scroll');
    L.readySpots = readyRows(runtime).map(def => L.pos.get(def.id));
    canvas.style.width = `${L.board.width}px`;
    canvas.style.height = `${L.fullHeight}px`;   // 창이 낮으면 판이 더 높다: 끌어서 위아래로 본다(startPan)
    canvas.innerHTML = canvasHtml(runtime, L, marks, L.fullHeight);
    root.querySelector('.unlock-over-slot').innerHTML = overviewHtml(runtime, L);
    restoreCamera(runtime, scroller, Boolean(previous?.isVertical) !== vertical, keep, keepTop);
    syncOverlays(runtime, root);
    if (runtime.state.view_revealId) scrollToNode(runtime, root, runtime.state.view_revealId);
    runtime.state.view_revealId = '';
}

function restoreCamera(runtime, scroller, rotated, keep, keepTop) {
    const reset = runtime.state.view_centerNow || runtime.state.view_shownSeason !== runtime.deps.game.season || rotated;
    const camera = reset ? currentCamera(runtime, scroller) : { left: keep, top: keepTop };
    scroller.scrollLeft = camera.left;
    scroller.scrollTop = camera.top ?? (rotated ? 0 : keepTop);
    if (scroller.clientWidth) { runtime.state.view_centerNow = false; runtime.state.view_shownSeason = runtime.deps.game.season; }
}

function currentCamera(runtime, scroller) {
    const L = runtime.state.view_layoutNow;
    if (!L.isVertical) return { left: nowLeft(runtime, scroller) };
    const now = nowEntry(runtime, L.board);
    const nodes = [...L.pos.values()].filter(at => at.loop === now.loop);
    const primary = nodes.find(at => !at.step) || nodes[0];
    const height = scroller.clientHeight;
    // Leave the whole card on screen above the lower fade even on a short phone.
    const offset = Math.min(height * .73, Math.max(height / 2, height - L.cardH / 2 - 16));
    return { left: primary ? primary.cx - (scroller.clientWidth + L.ruler) / 2 : 0,
        top: (primary ? primary.y : now.top + now.h / 2) - offset };
}

function viewportAxis(L, scroller) {
    return L.isVertical
        ? { start: scroller.scrollTop, size: scroller.clientHeight, total: L.fullHeight, first: 'top', last: 'bottom' }
        : { start: scroller.scrollLeft, size: scroller.clientWidth, total: L.board.width, first: 'left', last: 'right' };
}

function offscreenReady(runtime, axis, direction) {
    const spots = runtime.state.view_layoutNow.readySpots;
    if (direction < 0) return spots.filter(at => at[axis.first] < axis.start).sort((a, b) => b[axis.first] - a[axis.first]);
    return spots.filter(at => at[axis.last] > axis.start + axis.size).sort((a, b) => a[axis.last] - b[axis.last]);
}

function paintEdge(runtime, root, axis, direction, label) {
    const side = direction < 0 ? axis.first : axis.last;
    const count = offscreenReady(runtime, axis, direction).length;
    const badge = root.querySelector('.unlock-edge.is-' + side);
    badge.textContent = runtime.deps._t(label, { count });
    badge.classList.toggle('is-on', count > 0);
    const more = direction < 0 ? axis.start > 2 : axis.start + axis.size < axis.total - 2;
    root.querySelector('.unlock-fade.is-' + side).classList.toggle('is-on', more);
}

export function syncOverlays(runtime, root) {
    const scroller = root.querySelector('.unlocks-scroll'), win = root.querySelector('.unlock-over-win'), L = runtime.state.view_layoutNow;
    if (!scroller || !win || !L) return;
    win.style.left = `${scroller.scrollLeft / L.board.width * 100}%`;
    win.style.width = `${Math.min(100, scroller.clientWidth / L.board.width * 100)}%`;
    if (L.isVertical) {
        win.style.top = `${scroller.scrollTop / L.fullHeight * 100}%`;
        win.style.height = `${scroller.clientHeight / L.fullHeight * 100}%`;
    }
    const axis = viewportAxis(L, scroller);
    paintEdge(runtime, root, axis, -1, L.isVertical ? '▲ 가능 {count}' : '◀ 가능 {count}');
    paintEdge(runtime, root, axis, 1, L.isVertical ? '▼ 가능 {count}' : '가능 {count} ▶');
    root.querySelectorAll('.unlock-rail').forEach(el => el.classList.toggle('is-stuck', Number(el.dataset.cardEnd) < scroller.scrollLeft));
}

export function scrollToNode(runtime, root, id) {
    const scroller = root.querySelector('.unlocks-scroll'), at = runtime.state.view_layoutNow?.pos.get(id);
    if (at && scroller) scroller.scrollTo({ left: at.cx - (scroller.clientWidth + (runtime.state.view_layoutNow.ruler || 0)) / 2, top: at.y - scroller.clientHeight / 2, behavior: 'smooth' });
}

export function select(runtime, id) {
    syncUnlockOwner(runtime);
    if (!runtime.state.unlockBoard.has(id)) return;
    runtime.state.view_selectedId = id;
    if (!Array.isArray(runtime.deps.game.seenUnlocks)) runtime.deps.game.seenUnlocks = [];
    if (!runtime.deps.game.seenUnlocks.includes(id)) runtime.deps.game.seenUnlocks.push(id);
    runtime.state.view_revealId = id;
    render(runtime);
}

export function jumpOffscreen(runtime, root, direction) {
    const axis = viewportAxis(runtime.state.view_layoutNow, root.querySelector('.unlocks-scroll'));
    const nearest = offscreenReady(runtime, axis, direction)[0];
    if (!nearest) return;
    if (nearest.def.id === runtime.state.view_selectedId) scrollToNode(runtime, root, nearest.def.id);
    else select(runtime, nearest.def.id);
}

export function cycleReady(runtime) {
    const L = runtime.state.view_layoutNow;
    const order = def => L.isVertical ? -L.pos.get(def.id).y : L.pos.get(def.id).left;
    const list = readyRows(runtime).sort((a, b) => order(a) - order(b));
    if (!list.length) return;
    runtime.state.view_jump = (runtime.state.view_jump + 1) % list.length;
    select(runtime, list[runtime.state.view_jump].id);
}

export function pin(runtime, id) {
    const target = runtime.deps.game.contentProgression.plannedUnlockId === id ? '' : id;
    if (target && !runtime.state.unlockBoard.has(target)) return;
    const keepFocus = runtime.deps.document.activeElement?.matches?.('[data-unlock-goal], [data-unlock-goal-clear]');
    if (!runtime.deps.contentProgression.planTarget(target)) return;
    runtime.state.view_revealId = target;
    render(runtime);
    if (keepFocus) runtime.deps.document.querySelector('#content-unlock-panel .unlock-pin')?.focus({ preventScroll: true });
    (0, runtime.deps.saveGame)({ skipCloudSync: false });
}

export function markPath(runtime, root, id) {
    root.querySelectorAll('.is-path').forEach(el => el.classList.remove('is-path'));
    if (!id) return;
    const path = new Set(), waiting = [id];
    while (waiting.length) {
        const step = waiting.pop();
        path.add(step);
        waiting.push(...runtime.deps.contentProgression.parents(runtime.deps.CONTENT_UNLOCK_CATALOG.find(def => def.id === step)));
    }
    root.querySelectorAll('.unlocks-canvas [data-unlock-select]').forEach(el => { if (path.has(el.dataset.unlockSelect)) el.classList.add('is-path'); });
    root.querySelectorAll('polyline[data-to]').forEach(el => {
        if (!path.has(el.dataset.to) || !path.has(el.dataset.from)) return;
        el.classList.add('is-path');
        el.parentNode.appendChild(el);
    });
}

export function handleClick(runtime, event) {
    const control = event.target.closest?.('#content-unlock-panel button');
    if (!control) return;
    if (syncUnlockOwner(runtime)) { render(runtime); return; }
    const root = runtime.deps.document.getElementById('content-unlock-panel'), data = control.dataset;
    if (data.unlockGoal) { pin(runtime, data.unlockGoal); return; }
    if (data.unlockGoalClear) { pin(runtime, runtime.deps.game.contentProgression.plannedUnlockId); return; }
    if (data.unlockSelect) { select(runtime, data.unlockSelect); return; }
    if (data.unlockNext) { cycleReady(runtime); return; }
    if (data.unlockEdge) { jumpOffscreen(runtime, root, Number(data.unlockEdge)); return; }
    if (data.unlockNow) { const scroller = root.querySelector('.unlocks-scroll'); scroller.scrollTo({ ...currentCamera(runtime, scroller), behavior: 'smooth' }); }
}

export function startPan(runtime, event, root) {
    if (event.pointerType !== 'mouse' || event.target.closest('button')) return;
    const scroller = root.querySelector('.unlocks-scroll'), scale = runtime.deps.uiDisplay.factor || 1, from = { x: event.clientX, y: event.clientY, left: scroller.scrollLeft, top: scroller.scrollTop };
    const pan = move => {
        scroller.scrollLeft = from.left - (move.clientX - from.x) / scale;
        scroller.scrollTop = from.top - (move.clientY - from.y) / scale;
    };
    beginUnlockGesture(runtime, event, scroller, pan);
    scroller.classList.add('is-panning');
}

export function startOverview(runtime, event, root) {
    const box = root.querySelector('.unlock-over'), scroller = root.querySelector('.unlocks-scroll');
    const go = move => {
        const rect = box.getBoundingClientRect();
        if (runtime.state.view_layoutNow.isVertical) {
            scroller.scrollTop = (move.clientY - rect.top) / rect.height * runtime.state.view_layoutNow.fullHeight - scroller.clientHeight / 2;
        }
        scroller.scrollLeft = (move.clientX - rect.left) / rect.width * runtime.state.view_layoutNow.board.width - scroller.clientWidth / 2;
    };
    go(event);
    beginUnlockGesture(runtime, event, scroller, go);
}

export function onPointerDown(runtime, event, root) {
    if (syncUnlockOwner(runtime)) { render(runtime); return; }
    if (event.button) return;
    if (event.target.closest?.('.unlock-over')) { startOverview(runtime, event, root); return; }
    if (event.target.closest?.('.unlocks-scroll')) startPan(runtime, event, root);
}

export function onWheel(runtime, event, root) {
    if (runtime.state.view_layoutNow?.isVertical || !event.target.closest?.('.unlocks-view')) return;
    event.preventDefault();
    root.querySelector('.unlocks-scroll').scrollLeft += event.deltaY || event.deltaX;
}

export function bindPanel(runtime, root) {
    if (runtime.state.panel === root) return;
    releaseUnlockPanel(runtime);
    runtime.state.panel = root;
    listenView(runtime, root, 'pointerover', event => {
        const node = event.target.closest?.('.unlocks-canvas [data-unlock-select]');
        markPath(runtime, root, node ? node.dataset.unlockSelect : '');
    });
    listenView(runtime, root, 'pointerleave', () => markPath(runtime, root, ''));
    listenView(runtime, root, 'pointerdown', event => runtime.handlers.onPointerDown(event, root));
    listenView(runtime, root, 'wheel', event => onWheel(runtime, event, root), { passive: false });
    listenView(runtime, root, 'scroll', () => syncOverlays(runtime, root), true);
    runtime.state.observer = new runtime.deps.ResizeObserver(() => {
        if (!runtime.active || runtime.state.panel !== root) return;
        if (root.clientWidth) runtime.handlers.render();
        else {
            runtime.state.view_centerNow = true;
            runtime.state.view_shownKey = '';
        }
    });
    runtime.state.observer.observe(root);
}
