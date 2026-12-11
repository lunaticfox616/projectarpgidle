import { BODY_MARKS, syncBodyMarks } from './body-marks.mjs';

/** 묻는 선택자들이 읽는 속성. */
const WATCHED_ATTRIBUTES = Object.freeze(['class', 'hidden', 'open', 'data-battle-layout-view']);
/** 표시들이 지켜보라고 적은 요소를 한데 모은 선택자. */
const WATCHED = [...new Set(BODY_MARKS.flatMap(mark => mark[2].split(', ')))].join(', ');

/** @param {Node} node */
function holdsWatched(node) {
    if (node.nodeType !== 1) return false;
    const element = /** @type {Element} */ (node);
    return element.matches(WATCHED) || element.querySelector(WATCHED) !== null;
}

/** @param {MutationRecord} record */
function concernsMarks(record) {
    if (record.type === 'attributes') return /** @type {Element} */ (record.target).matches(WATCHED);
    return [...record.addedNodes, ...record.removedNodes].some(holdsWatched);
}

/** 문서를 지켜보다가 표시가 달라질 수 있는 변화가 생기면 다음 그리기 전에 맞춘다. 문서 하나에 하나, start() 전에는 아무것도 듣지 않는다. */
class BodyMarks {
    /** @param {{ window: Window & typeof globalThis, document: Document }} environment */
    constructor({ window, document }) {
        this.window = window;
        this.document = document;
        /** @type {MutationObserver | null} */
        this.observer = null;
        this.disposed = false;
        this.sync = this.sync.bind(this);
        this.changed = this.changed.bind(this);
        this.toggled = this.toggled.bind(this);
    }
    start() {
        if (this.observer || this.disposed) return;
        this.observer = new this.window.MutationObserver(this.changed);
        this.observer.observe(this.document.body, { subtree: true, childList: true, attributes: true, attributeFilter: [...WATCHED_ATTRIBUTES] });
        // 팝오버는 열고 닫아도 속성이 바뀌지 않는다. beforetoggle은 상태가 바뀌기 직전에 오므로 지금 하던 일이 끝난 뒤에 묻는다.
        this.document.addEventListener('beforetoggle', this.toggled, true);
        this.document.addEventListener('toggle', this.toggled, true);
        this.sync();
    }
    sync() {
        if (!this.disposed) syncBodyMarks(this.document);
    }
    /** @param {MutationRecord[]} records */
    changed(records) {
        if (records.some(concernsMarks)) this.sync();
    }
    /** @param {Event} event */
    toggled(event) {
        if (/** @type {Element} */ (event.target).matches(WATCHED)) this.window.queueMicrotask(this.sync);
    }
    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.observer?.disconnect();
        this.observer = null;
        this.document.removeEventListener('beforetoggle', this.toggled, true);
        this.document.removeEventListener('toggle', this.toggled, true);
    }
}

/** @param {{ window: Window & typeof globalThis, document: Document }} environment */
export function createBodyMarks(environment) {
    const service = new BodyMarks(environment);
    return Object.freeze({ start: () => service.start(), dispose: () => service.dispose() });
}
