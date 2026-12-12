/** 열려 있으면 전투를 멈추는 창(설정 pauseGameOnOverlay). id로 찾는 것은 브라우저가 색인에서 바로 찾는다.
 * marker가 있는 둘은 클래스로만 찾을 수 있어 없을 때마다 문서 전체를 훑는다: marker는 그 "없음"을 바꿀 수 있는 요소의 클래스다. */
const PAUSE_OVERLAYS = Object.freeze([
    { selector: '.tutorial-overlay.active:not(#tutorial-overlay):not(#death-overlay)', marker: 'tutorial-overlay' },
    { selector: '#act-exploration-dialog[open]' }, { selector: '#beehive-choice-overlay' },
    { selector: '.selection-overlay', marker: 'selection-overlay' },
    { selector: '#mobile-craft-currency-overlay' }, { selector: '#craft-item-picker-overlay' }
]);
/** 위 선택자의 답은 요소가 문서에 들어오는 것과 class·id 속성에만 달려 있다. */
const WATCHED = Object.freeze({ subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'id'] });

/** Browser/overlay facts only. The application still decides whether to advance combat. */
export function battlePresentationSuspended(deps) {
    return deps.document.hidden || deps.background.appInactive || deps.background.processing
        || deps.startupOpen() || deps.loadingOpen();
}

/**
 * 멈추는 창을 문서에서 찾는다. 답은 매번 document.querySelector와 같다.
 * 문서 전체를 훑는 선택자는 "없음"을 기억해 두고, marker 클래스를 단 요소가 문서에 들어오거나 그 요소의 class·id가 바뀔 때만 다시 훑는다
 * (2026-12-12 측정, 전투 중 장비 창을 연 PC 화면의 노드 4,600개: 장마다 두 번 훑는 데 초당 6~13ms, 고친 뒤 듣는 비용까지 1ms 남짓).
 * 변화는 MutationObserver로 듣고, 찾기 직전에 아직 배달되지 않은 기록까지 받아(takeRecords) 같은 작업 안에서 연 창도 바로 보인다.
 * 듣지 못하는 곳(MutationObserver가 없는 검사 환경, dispose 뒤)에서는 기억하지 않고 매번 훑는다.
 */
export class PauseOverlayLookup {
    constructor(deps) {
        this.deps = deps; this.active = true; this.observer = null;
        /** @type {Set<{selector: string, marker?: string}>} 문서에 없다고 확인한 뒤 그 답을 바꿀 변화가 없었던 창 */
        this.absent = new Set();
        this.note = this.note.bind(this);
    }

    /** 기억을 믿어도 되는가: 변화를 듣고 있고 지금까지의 변화를 모두 반영했다. */
    listening() {
        if (!this.observer) this.listen();
        if (this.observer) this.note(this.observer.takeRecords());
        return !!this.observer;
    }

    listen() {
        const Observer = this.active ? this.deps.window.MutationObserver : null;
        if (typeof Observer !== 'function') return;
        this.observer = new Observer(this.note);
        this.observer.observe(this.deps.document, WATCHED);
    }

    note(records) {
        for (const record of records) {
            if (!this.absent.size) return;
            const inserted = record.type === 'childList';
            for (const node of inserted ? record.addedNodes : [record.target]) if (node.nodeType === 1) this.forget(node, inserted);
        }
    }

    /** element(inserted면 그 아래까지)에 marker가 있는 창은 다시 찾아야 한다. */
    forget(element, inserted) {
        for (const overlay of this.absent) {
            const holds = element.classList.contains(overlay.marker)
                || (inserted && !!element.firstElementChild && !!element.querySelector('.' + overlay.marker));
            if (holds) this.absent.delete(overlay);
        }
    }

    find(overlay) {
        if (!overlay.marker || !this.listening()) return this.deps.document.querySelector(overlay.selector);
        if (this.absent.has(overlay)) return null;
        const element = this.deps.document.querySelector(overlay.selector);
        if (!element) this.absent.add(overlay);
        return element;
    }

    /** 찾은 창이 실제로 보이는가: active 클래스가 있거나, 스타일로 감춰 두지 않았다. */
    shown(element) {
        if (element.classList && element.classList.contains('active')) return true;
        const style = typeof this.deps.window.getComputedStyle === 'function' ? this.deps.window.getComputedStyle(element) : null;
        return !style || (style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) > 0);
    }

    anyOpen() {
        return PAUSE_OVERLAYS.some(overlay => { const element = this.find(overlay); return !!element && this.shown(element); });
    }

    dispose() {
        this.active = false;
        if (this.observer) this.observer.disconnect();
        this.observer = null;
        this.absent.clear();
    }
}

export function tutorialPausingCombat(deps) {
    if (!(deps.game.settings && deps.game.settings.pauseGameOnOverlay)) return false;
    return (deps.tutorialOpen() && deps.tutorialActions.requiresAttention(deps.activeTutorial)) || deps.tutorialActions.holdsQueue();
}
