/**
 * "문서에 이 선택자에 맞는 요소가 없다"는 답을 기억한다. 매 장면 묻는 코드가 그때마다 문서의 모든 요소를 대 보지 않게 한다.
 * 맞는 요소가 생길 수 있는 변화(요소가 들어옴, 아래 속성이 바뀜)가 있으면 기억을 버리고 다시 묻는다. 요소가 있는 동안은 기억하지
 * 않는다: 있다는 답을 받은 쪽이 그 요소를 직접 읽는다.
 *
 * 선택자는 요소 자신의 태그, id, 클래스, open 속성만 읽어야 한다. 조상이나 형제를 보는 결합자와, 기록 없이 바뀌는 상태
 * (:modal, :popover-open, :hover)는 놓친다.
 *
 * 2026-12-12 측정(전투 중 장비창, 요소 4,800개, 헤드리스 Chromium, 같은 장면에서 나란히): 클래스로 고르는 선택자 둘을 장면마다
 * querySelector로 물으면 초당 5.7~8.2ms, 이 기억으로 물으면 0.5~1.1ms(변화 기록을 보는 몫 포함)였고 답은 매 장면 같았다.
 * 살아 있는 목록(getElementsByClassName)은 문서가 바뀔 때마다 다시 훑어 툴팁을 훑는 동안 9.1ms였다.
 */

/** 답을 바꿀 수 있는 속성. */
const WATCHED_ATTRIBUTES = Object.freeze(['class', 'id', 'open']);

class SelectorAbsence {
    /**
     * @param {{ window: Window & typeof globalThis, document: Document }} environment 처음 물을 때 읽는다
     * @param {ReadonlyArray<string>} selectors
     */
    constructor(environment, selectors) {
        this.environment = environment;
        this.selectors = selectors;
        this.any = selectors.join(', ');
        /** @type {Set<string>} 없다고 확인한 선택자 */
        this.missing = new Set();
        /** @type {MutationObserver | null} */
        this.observer = null;
        this.disposed = false;
        this.note = this.note.bind(this);
    }

    /** @param {MutationRecord} record */
    concerns(record) {
        if (record.type === 'attributes') return /** @type {Element} */ (record.target).matches(this.any);
        for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            const element = /** @type {Element} */ (node);
            if (element.matches(this.any) || element.querySelector(this.any) !== null) return true;
        }
        return false;
    }

    /** @param {MutationRecord[]} records */
    note(records) {
        if (this.missing.size > 0 && records.some(record => this.concerns(record))) this.missing.clear();
    }

    /** 아직 전해지지 않은 변화까지 본다: 요소를 넣은 바로 그 자리에서 물어도 답이 맞다. */
    listen() {
        if (this.observer) {
            this.note(this.observer.takeRecords());
            return;
        }
        const { window, document } = this.environment;
        this.observer = new window.MutationObserver(this.note);
        this.observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: [...WATCHED_ATTRIBUTES] });
    }

    /** @param {string} selector 만들 때 준 선택자 가운데 하나 */
    absent(selector) {
        if (!this.selectors.includes(selector)) throw new Error(`selector-absence: not a watched selector: ${selector}`);
        if (this.disposed) return this.environment.document.querySelector(selector) === null;
        this.listen();
        if (this.missing.has(selector)) return true;
        const none = this.environment.document.querySelector(selector) === null;
        if (none) this.missing.add(selector);
        return none;
    }

    dispose() {
        this.disposed = true;
        this.observer?.disconnect();
        this.observer = null;
        this.missing.clear();
    }
}

/**
 * @param {{ window: Window & typeof globalThis, document: Document }} environment
 * @param {ReadonlyArray<string>} selectors
 */
export function createSelectorAbsence(environment, selectors) {
    const service = new SelectorAbsence(environment, selectors);
    return Object.freeze({ absent: (/** @type {string} */ selector) => service.absent(selector), dispose: () => service.dispose() });
}
