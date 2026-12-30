import { listenView, releaseViewEvents } from './view-events.mjs';
import { syncBodyMarks } from '../browser/body-marks.mjs';

const STORAGE_KEY = 'project-idle-portrait-hud-v1';
const DEFAULTS = Object.freeze({
    rows: Object.freeze(['zone', 'status', 'feed', 'actions']),
    hud: Object.freeze(['map', 'runes']),
    profile: Object.freeze(['portrait', 'identity', 'gauge-stack']),
    gauges: Object.freeze(['life', 'experience']),
    numbersLeft: false
});
const TARGETS = Object.freeze({
    zone: '.combat-zone-row', status: '.player-hud', feed: '.combat-feed', actions: '.combat-zone-actions',
    map: '#act-exploration-panel', runes: '.player-hud-skill-rack',
    portrait: '.mobile-hero-portrait', identity: '.player-hud-identity-row', 'gauge-stack': '.player-health-frame',
    life: '.combat-hp-bar', experience: '.combat-exp-bar'
});
const HUD_COLUMNS = Object.freeze({ map: 'var(--battle-layout-map-track, 68px)', runes: 'minmax(0, 1fr)' });
const PORTRAIT_QUERY = '(max-width: 1080px) and (orientation: portrait)';
const DRAG_DISTANCE = 7;
const isDefault = (group, order) => DEFAULTS[group].every((id, index) => id === order[index]);
const validOrder = (order, fallback) => Array.isArray(order) && order.length === fallback.length && fallback.every(id => order.includes(id));

/** 세로 전투 HUD의 실제 배치를 보며 편집하고, 확정한 순서만 이 브라우저에 저장한다. */
export class PortraitHudLayout {
    constructor(deps) {
        this.deps = deps;
        this.listeners = [];
        this.dialog = deps.document.getElementById('battle-hud-layout-dialog');
        const battle = deps.document.getElementById('battle-column');
        if (!this.dialog || !battle) return;
        this.panel = battle.querySelector('.combat-panel');
        this.hud = battle.querySelector('.player-hud-shell');
        this.profile = battle.querySelector('.mobile-battle-vitals');
        this.gauges = battle.querySelector('.player-health-frame');
        this.targets = new Map(Object.entries(TARGETS).map(([id, selector]) => [id, battle.querySelector(selector)]));
        this.handles = [...this.dialog.querySelectorAll('[data-battle-layout-item]')];
        this.modes = [...this.dialog.querySelectorAll('[data-battle-layout-mode]')];
        this.details = this.dialog.querySelector('[data-battle-layout-details]');
        this.numbers = this.dialog.querySelector('[data-battle-layout-action="numbers-side"]');
        this.feedback = this.dialog.querySelector('[data-battle-layout-feedback]');
        this.saved = this.read();
        this.apply(this.saved);
        this.bind();
    }

    read() {
        try {
            const value = JSON.parse(this.deps.window.localStorage.getItem(STORAGE_KEY)) ?? {};
            const hud = Array.isArray(value.hud) ? value.hud.filter(id => id !== 'effects') : null;
            return {
                rows: validOrder(value.rows, DEFAULTS.rows) ? value.rows : DEFAULTS.rows,
                hud: validOrder(hud, DEFAULTS.hud) ? hud : DEFAULTS.hud,
                profile: validOrder(value.profile, DEFAULTS.profile) ? value.profile : DEFAULTS.profile,
                gauges: validOrder(value.gauges, DEFAULTS.gauges) ? value.gauges : DEFAULTS.gauges,
                numbersLeft: value.numbersLeft === true
            };
        } catch {
            return DEFAULTS;
        }
    }

    apply(layout) {
        this.applyRowsAndHud(layout);
        this.applyPlayerDetails(layout);
    }

    applyRowsAndHud(layout) {
        const { rows, hud } = layout;
        const rowsStyle = this.panel.style;
        const preset = isDefault('rows', rows);
        this.panel.toggleAttribute('data-custom-rows', !preset);
        if (preset) {
            rowsStyle.removeProperty('--battle-layout-areas');
            rowsStyle.removeProperty('--battle-layout-tracks');
        } else {
            rowsStyle.setProperty('--battle-layout-areas', ['field', ...rows].map(id => '"' + id + '"').join(' '));
            rowsStyle.setProperty('--battle-layout-tracks', ['minmax(0, var(--battle-field-share, 40%))', ...rows.map(id => id === 'feed' ? 'var(--battle-feed-track)' : 'max-content')].join(' '));
        }
        const customHud = !isDefault('hud', hud);
        this.hud.toggleAttribute('data-custom-hud-layout', customHud);
        if (!customHud) return;
        this.hud.style.setProperty('--battle-layout-columns', hud.map(id => HUD_COLUMNS[id]).join(' '));
        hud.forEach((id, index) => this.targets.get(id).style.setProperty('--battle-layout-column', String(index + 1)));
    }

    applyPlayerDetails(layout) {
        const customProfile = !isDefault('profile', layout.profile);
        this.profile.toggleAttribute('data-custom-profile-layout', customProfile);
        if (customProfile) layout.profile.forEach((id, slot) => this.targets.get(id).style.setProperty('--battle-layout-profile-order', String(slot)));
        const { numbersLeft, gauges } = layout;
        const editingGauges = this.dialog.open && this.mode === 'gauges';
        this.gauges.toggleAttribute('data-custom-gauges-layout', editingGauges || numbersLeft || !isDefault('gauges', gauges));
        this.numbers.setAttribute('aria-pressed', String(numbersLeft));
        const style = this.gauges.style;
        style.setProperty('--battle-layout-gauge-columns', numbersLeft ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr) auto');
        style.setProperty('--battle-layout-bar-column', numbersLeft ? '2' : '1');
        style.setProperty('--battle-layout-text-column', numbersLeft ? '1' : '2');
        style.setProperty('--battle-layout-text-align', numbersLeft ? 'start' : 'end');
        style.setProperty('--battle-layout-life-row', String(gauges.indexOf('life') + 1));
        style.setProperty('--battle-layout-exp-row', String(gauges.indexOf('experience') + 1));
    }

    bind() {
        const on = (type, handler) => listenView(this, this.dialog, type, handler.bind(this));
        on('click', this.click);
        on('keydown', this.key);
        on('pointerdown', this.pointerDown);
        on('pointermove', this.pointerMove);
        on('pointerup', this.pointerUp);
        on('pointercancel', this.cancelPointer);
        on('lostpointercapture', this.cancelPointer);
        on('cancel', this.cancel);
        on('close', this.closed);
        listenView(this, this.deps.window, 'resize', () => this.syncHandles());
    }

    open() {
        if (!this.dialog || this.dialog.open || !this.deps.uiDisplay.matches(PORTRAIT_QUERY)) return;
        this.draft = this.saved;
        this.feedback.hidden = true;
        this.deps.switchTab('tab-battle');
        this.dialog.showModal();
        this.selectMode('rows');
        this.observer = new this.deps.window.ResizeObserver(() => this.syncHandles());
        for (const target of this.targets.values()) this.observer.observe(target);
        this.observer.observe(this.dialog);
    }

    selectMode(mode) {
        this.mode = mode;
        this.dialog.dataset.battleLayoutView = mode;
        syncBodyMarks(this.deps.document); // 게이지 보기의 줄 높이(css/themes/portrait-hud-editor.css)가 아래에서 재는 자리를 바꾼다
        const playerDetails = mode === 'profile' || mode === 'gauges';
        this.details.hidden = !playerDetails;
        this.select(null);
        this.modes.forEach(button => {
            const active = button.hasAttribute('data-battle-layout-profile') ? playerDetails : button.dataset.battleLayoutMode === mode;
            button.setAttribute('aria-pressed', String(active));
        });
        this.applyPlayerDetails(this.draft);
        this.syncHandles();
    }

    syncHandles() {
        if (!this.dialog.open) return;
        const bounds = this.dialog.getBoundingClientRect();
        const scale = bounds.width / this.dialog.clientWidth;
        const visibleIds = DEFAULTS[this.mode];
        for (const handle of this.handles) {
            const id = handle.dataset.battleLayoutItem;
            const rect = visibleIds.includes(id) ? this.targetBounds(id) : null;
            handle.hidden = !(rect && rect.width > 0 && rect.height > 0);
            if (handle.hidden) continue;
            this.positionHandle(handle, rect, bounds, scale);
        }
    }

    targetBounds(id) {
        if (this.mode !== 'gauges') return this.targets.get(id).getBoundingClientRect();
        const stack = this.gauges.getBoundingClientRect();
        const bar = this.targets.get('life').getBoundingClientRect();
        const height = stack.height / 2;
        const top = stack.top + height * this.draft.gauges.indexOf(id);
        return { left: bar.left, top, width: bar.width, height };
    }

    positionHandle(handle, rect, bounds, scale) {
        handle.style.left = (rect.left - bounds.left) / scale + 'px';
        handle.style.top = (rect.top - bounds.top) / scale + 'px';
        handle.style.width = rect.width / scale + 'px';
        handle.style.height = rect.height / scale + 'px';
    }

    select(handle) {
        this.selected?.setAttribute('aria-pressed', 'false');
        this.selected = handle;
        this.selected?.setAttribute('aria-pressed', 'true');
    }

    swap(source, target) {
        const order = [...this.draft[this.mode]];
        const a = order.indexOf(source.dataset.battleLayoutItem), b = order.indexOf(target.dataset.battleLayoutItem);
        [order[a], order[b]] = [order[b], order[a]];
        this.draft = { ...this.draft, [this.mode]: order };
        this.apply(this.draft);
        this.syncHandles();
    }

    click(event) {
        const mode = event.target.closest('[data-battle-layout-mode]');
        if (mode) { this.selectMode(mode.dataset.battleLayoutMode); return; }
        const action = event.target.closest('[data-battle-layout-action]')?.dataset.battleLayoutAction;
        if (action) { this.command(action); return; }
        const handle = event.target.closest('[data-battle-layout-item]');
        if (!handle || (this.ignoreClick && event.detail > 0)) return;
        if (this.selected && this.selected !== handle) {
            this.swap(this.selected, handle);
            this.select(null);
        } else this.select(this.selected ? null : handle);
    }

    command(action) {
        if (action === 'numbers-side') {
            this.draft = { ...this.draft, numbersLeft: !this.draft.numbersLeft };
            this.applyPlayerDetails(this.draft);
            this.syncHandles();
        }
        if (action === 'reset') {
            this.draft = DEFAULTS;
            this.select(null);
            this.apply(this.draft);
            this.syncHandles();
        }
        if (action === 'cancel') this.dialog.close();
        if (action === 'save') this.save();
    }

    key(event) {
        const handle = event.target.closest('[data-battle-layout-item]');
        const horizontal = this.mode === 'hud' || this.mode === 'profile';
        const steps = horizontal ? { ArrowLeft: -1, ArrowRight: 1 } : { ArrowUp: -1, ArrowDown: 1 };
        if (!handle || !Object.hasOwn(steps, event.key)) return;
        event.preventDefault();
        const handles = this.draft[this.mode]
            .map(id => this.handles.find(item => item.dataset.battleLayoutItem === id))
            .filter(item => !item.hidden);
        const next = handles[handles.indexOf(handle) + steps[event.key]];
        if (next) this.swap(handle, next);
    }

    pointerDown(event) {
        const handle = event.target.closest('[data-battle-layout-item]');
        if (!handle || this.gesture || !event.isPrimary || event.button !== 0) return;
        this.ignoreClick = false;
        this.gesture = { pointer: event.pointerId, handle, x: event.clientX, y: event.clientY, moved: false, over: null };
        handle.setPointerCapture(event.pointerId);
    }

    pointerMove(event) {
        const gesture = this.gesture;
        if (!gesture || gesture.pointer !== event.pointerId) return;
        if (!gesture.moved) {
            if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < DRAG_DISTANCE) return;
            gesture.moved = true;
            this.select(null);
            gesture.handle.classList.add('is-dragging');
        }
        const hit = this.deps.document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-battle-layout-item]');
        this.highlightDrop(gesture, hit === gesture.handle ? null : hit);
    }

    highlightDrop(gesture, hit) {
        if ((hit ?? null) === gesture.over) return;
        gesture.over?.classList.remove('is-drop-target');
        gesture.over = hit ?? null;
        gesture.over?.classList.add('is-drop-target');
    }

    pointerUp(event) {
        const gesture = this.gesture;
        if (!gesture || gesture.pointer !== event.pointerId) return;
        this.pointerMove(event);
        if (gesture.over) this.swap(gesture.handle, gesture.over);
        this.ignoreClick = gesture.moved;
        this.clearGesture();
    }

    cancelPointer(event) {
        if (this.gesture?.pointer === event.pointerId) this.clearGesture();
    }

    clearGesture() {
        const gesture = this.gesture;
        if (!gesture) return;
        this.gesture = null;
        gesture.handle.classList.remove('is-dragging');
        gesture.over?.classList.remove('is-drop-target');
        if (gesture.handle.hasPointerCapture(gesture.pointer)) gesture.handle.releasePointerCapture(gesture.pointer);
    }

    save() {
        try {
            this.deps.window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.draft));
        } catch {
            this.feedback.textContent = this.deps._t('이 기기에 전투 UI 배치를 저장할 수 없습니다.');
            this.feedback.hidden = false;
            return;
        }
        this.saved = this.draft;
        this.dialog.close();
    }

    cancel(event) {
        event.preventDefault();
        this.dialog.close();
    }

    closed() {
        if (this.dialog.open) return;
        this.observer?.disconnect();
        this.clearGesture();
        this.select(null);
        this.ignoreClick = false;
        this.apply(this.saved);
        this.draft = null;
        const menu = this.deps.document.getElementById('btn-tab-settings');
        menu?.focus({ preventScroll: true });
    }

    dispose() {
        if (this.dialog?.open) {
            this.dialog.close();
            this.closed();
        }
        releaseViewEvents(this);
    }
}
