/** Body state classes: what the style sheets used to ask with `body:has(...)`.
 *
 * Why (measured 2026-12-11, equipment window over a fight, 4,700 elements): with body as the subject of :has(), every inserted node and every
 * class or hidden change anywhere made the style engine look at body again and walk the page for the rules that hang off it. One item tooltip
 * write cost 3.3ms of style recalculation; with the states as plain classes it costs 0.1ms.
 *
 * Each class in STATES stands for one former :has() argument, written next to it. The page stays the only source of truth: nothing but this
 * file sets these classes, and no window has to report that it opened or closed (a dialog closed with Esc, an overlay removed by an inline
 * handler and a popover all reach here on their own). One observer tells this file when to look again; the looks are lookups by id, except
 * the three searches in `found`, which walk the document and are redone only after a change that can move them.
 *
 * In css/ a state is written `body:is(.state-x, <the former argument>)`. body never matches the second half: it is there to keep the weight
 * (specificity) the :has() form had, so no rule changed rank when the selectors were rewritten. A new rule can use `body.state-x` alone.
 * `npm run check:css` refuses a new `body:has(`, a `.state-x` that STATES does not hold and a row of STATES that no rule reads.
 *
 * The classes follow a change at the end of the script that made it (a microtask), before the page is drawn again. A script that reads layout
 * in the same breath as its own change still sees the old classes: measure after a frame instead. */

const PAGE_TABS = Object.freeze(['tab-items', 'tab-settings', 'tab-season', 'tab-char', 'tab-trade', 'tab-journal', 'tab-map', 'tab-stump']);
const LOOP_OVERLAYS = Object.freeze(['loop-ready-overlay', 'loop-decision-overlay', 'loop-hero-select-overlay', 'loop-cinematic', 'reward-overlay', 'patch-notes-overlay']);
const FLOATING_PIP = '.mobile-battle-dock[style*="display: grid"]:not(.is-tree-docked, .is-workshop-docked, .is-map-docked)';
const MAJOR_TARGET = '#ui-enemy-list:not([hidden]) .enemy-card.targeted:is(.enemy-elite, .enemy-boss)';

/** @typedef {(page: BodyState) => boolean} StateTest */
/** The element with this id exists and matches. @returns {StateTest} */
const at = (id, selector) => page => page.document.getElementById(id)?.matches(selector) === true;
/** Something under the element with this id matches (a selector is still read from the document's root). @returns {StateTest} */
const under = (id, selector) => page => !!page.document.getElementById(id)?.querySelector(selector);
/** @returns {StateTest} */
const exists = id => page => page.document.getElementById(id) !== null;
/** @returns {StateTest} */
const any = (...tests) => page => tests.some(test => test(page));

const active = id => at(id, '.active');
const tabChar = active('tab-char');
const passiveDetail = at('passive-mobile-detail', ':not([hidden])');
// A browser without popovers never opens this one; asking it for :popover-open would throw.
const itemInspector = page => { const panel = page.document.getElementById('ui-equipment-inventory-inspector'); return !!panel && typeof panel.showPopover === 'function' && panel.matches(':popover-open'); };
const bottomSheet = any(tabChar, passiveDetail, itemInspector, under('tab-traits', '#tab-traits.active .ascend-detail:not(.is-empty)'));
const modal = page => page.found.modal;
const picker = page => page.found.picker;
const overlay = page => page.found.overlay;
// The away windows carry their id and the class of the same name together (modules/ui/away-settlement-view.mjs).
const awayResult = exists('background-combat-result-overlay');

/** [class on body, test]. The comment is the former :has() argument, kept word for word in css/ beside the class.
 * @type {ReadonlyArray<[string, StateTest]>} */
const STATES = Object.freeze([
    ['state-tab-battle', active('tab-battle')], // #tab-battle.active
    ['state-tab-char', tabChar], // #tab-char.active
    ['state-tab-items', active('tab-items')], // #tab-items.active
    // #tab-items.active, #tab-skills.active:not(.merged-subtab-pane), #tab-settings.active, #tab-season.active, #tab-char.active, #tab-trade.active, #tab-journal.active, #tab-map.active, #tab-stump.active
    ['state-page-tab', any(...PAGE_TABS.map(active), at('tab-skills', '.active:not(.merged-subtab-pane)'))],
    // #tab-char.active, #passive-mobile-detail:not([hidden]), #ui-equipment-inventory-inspector:popover-open, #tab-traits.active .ascend-detail:not(.is-empty)
    ['state-bottom-sheet', bottomSheet],
    ['state-bottom-cover', any(bottomSheet, picker)], // the four above, .selection-overlay
    ['state-passive-detail', passiveDetail], // #passive-mobile-detail:not([hidden])
    ['state-picker', picker], // .selection-overlay
    ['state-floating-pip', at('mobile-battle-pip', FLOATING_PIP)], // #mobile-battle-pip.mobile-battle-dock[style*="display: grid"]:not(.is-tree-docked, .is-workshop-docked, .is-map-docked)
    ['state-folded-pip', at('mobile-battle-pip', `.is-collapsed${FLOATING_PIP}`)], // the same, .is-collapsed
    ['state-tutorial', active('tutorial-overlay')], // #tutorial-overlay.active
    ['state-story-scene', at('tutorial-overlay', '.is-story-scene.active')], // #tutorial-overlay.is-story-scene.active
    ['state-overlay', overlay], // .tutorial-overlay.active
    // :is(#loop-ready-overlay, #loop-decision-overlay, #loop-hero-select-overlay, #loop-cinematic, #reward-overlay, #patch-notes-overlay).active
    ['state-loop-overlay', any(...LOOP_OVERLAYS.map(active))],
    ['state-modal', modal], // dialog:modal
    // dialog:modal, #loop-hero-select-overlay.active, .tutorial-overlay.active, .background-combat-progress-overlay, .background-combat-result-overlay, .selection-overlay.active
    ['state-stage-cover', any(modal, overlay, active('loop-hero-select-overlay'), exists('background-combat-progress-overlay'), awayResult, page => page.found.activePicker)],
    ['state-replay-cover', any(modal, exists('gem-slot-dialog'), exists('gem-engrave-slot-overlay'))], // #gem-slot-dialog, #gem-engrave-slot-overlay, dialog:modal
    // .tutorial-action-card:not([hidden]): the one card of modules/ui/tutorial-coach-card.mjs
    ['state-action-card', at('tutorial-action-card', '.tutorial-action-card:not([hidden])')],
    ['state-away-result', awayResult], // #background-combat-result-overlay
    ['state-major-target', under('ui-enemy-list', MAJOR_TARGET)], // #ui-enemy-list:not([hidden]) .enemy-card.targeted:is(.enemy-elite, .enemy-boss)
    ['state-rail-panel', at('ui-rail-misc-panel', ':not([hidden])')], // #ui-rail-misc-panel:not([hidden])
    ['state-gauge-editor', at('battle-hud-layout-dialog', '[open][data-battle-layout-view="gauges"]')], // #battle-hud-layout-dialog[open][data-battle-layout-view="gauges"]
    ['state-map-dock', at('mobile-combat-map-dock', '#tab-battle.active #mobile-combat-map-dock:not([hidden])')] // #tab-battle.active #mobile-combat-map-dock:not([hidden])
]);

/** Every attribute a test reads. style is read on the small battle screen alone (FLOATING_PIP). */
const WATCHED = Object.freeze({ subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'style', 'data-battle-layout-view'] });

class BodyState {
    constructor({ window, document }) {
        this.window = window; this.document = document;
        this.started = false; this.disposed = false; this.observer = null;
        /** What the searches of the whole document last found: an open modal dialog, a picker, a picker with .active, an open shared overlay. */
        this.found = { modal: false, picker: false, activePicker: false, overlay: false };
        /** The searches a change has made out of date. */
        this.stale = { modal: true, picker: true, overlay: true };
        for (const name of ['begin', 'read', 'later', 'sync']) this[name] = this[name].bind(this);
    }

    start() {
        if (this.started || this.disposed) return;
        this.started = true;
        if (this.document.readyState === 'loading') this.document.addEventListener('DOMContentLoaded', this.begin, { once: true });
        else this.begin();
    }

    begin() {
        // The Node smokes run the game without a page to draw (scripts/lib/game-runtime.js has no observer): no class is kept there.
        if (this.disposed || typeof this.window.MutationObserver !== 'function') return;
        this.observer = new this.window.MutationObserver(this.read);
        this.observer.observe(this.document.body, WATCHED);
        // A popover opens and closes without an attribute changing. beforetoggle comes before the change, so the look waits for the
        // script that asked; toggle comes after it, for a change no script of ours asked for.
        this.document.addEventListener('beforetoggle', this.later, true);
        this.document.addEventListener('toggle', this.sync, true);
        this.sync();
    }

    later() { this.window.queueMicrotask(this.sync); }

    /** @param {MutationRecord[]} records */
    read(records) {
        let moved = false;
        for (const record of records) moved = this.note(record) || moved;
        if (moved) this.sync();
    }

    /** Marks the searches this change can have moved. @returns {boolean} whether any state can have moved */
    note(record) {
        const { target } = record, { stale } = this;
        if (record.type === 'childList') {
            // Pickers are children of body (modules/browser/selection-dialog.mjs) and so are the shared overlays. A dialog can sit anywhere:
            // while one is open as a modal, any removal may have taken it along.
            if (target === this.document.body) stale.picker = stale.overlay = stale.modal = true;
            else if (this.found.modal) stale.modal = true;
            return true;
        }
        if (record.attributeName === 'style') return target.id === 'mobile-battle-pip';
        if (record.attributeName === 'open') stale.modal = true;
        if (record.attributeName !== 'class') return true;
        if (target === this.document.body) return false; // no test reads body: these are this file's own writes and the layout classes
        if (target.classList.contains('tutorial-overlay')) stale.overlay = true;
        if (target.classList.contains('selection-overlay')) stale.picker = true;
        return true;
    }

    search() {
        const { document, stale, found } = this;
        if (stale.modal) found.modal = document.querySelector('dialog:modal') !== null;
        if (stale.overlay) found.overlay = document.querySelector('.tutorial-overlay.active') !== null;
        if (stale.picker) {
            found.picker = document.querySelector('.selection-overlay') !== null;
            found.activePicker = found.picker && document.querySelector('.selection-overlay.active') !== null;
        }
        stale.modal = stale.overlay = stale.picker = false;
    }

    /** Looks at the page and sets each class to what it finds. */
    sync() {
        if (!this.observer || this.disposed) return;
        this.search();
        const classes = this.document.body.classList;
        for (const [name, holds] of STATES) classes.toggle(name, holds(this));
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.document.removeEventListener('DOMContentLoaded', this.begin);
        if (!this.observer) return;
        this.document.removeEventListener('beforetoggle', this.later, true);
        this.document.removeEventListener('toggle', this.sync, true);
        this.observer.disconnect();
        this.observer = null;
        this.document.body.classList.remove(...STATES.map(([name]) => name));
    }
}

/** @returns {{start(): void, dispose(): void}} */
export function createBodyState(environment) {
    const state = new BodyState(environment);
    return Object.freeze({ start: () => state.start(), dispose: () => state.dispose() });
}
