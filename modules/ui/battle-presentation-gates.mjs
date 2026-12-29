import { createSelectorAbsence } from '../browser/selector-absence.mjs';

const PAUSE_OVERLAYS = [
    '.tutorial-overlay.active:not(#tutorial-overlay):not(#death-overlay)',
    '#act-exploration-dialog[open]', '#beehive-choice-overlay', '.selection-overlay',
    '#mobile-craft-currency-overlay', '#craft-item-picker-overlay'
];
/** The ones picked by class. The browser finds an id at once, but tests every element of the page for these, and the gate asks every frame. */
const CLASS_PICKED = Object.freeze(PAUSE_OVERLAYS.filter(selector => selector.startsWith('.')));

/** Remembers that no class-picked pause overlay is in the page until one could be (modules/browser/selector-absence.mjs). */
export function createPauseOverlayWatch(deps) { return createSelectorAbsence(deps, CLASS_PICKED); }

/** Browser/overlay facts only. The application still decides whether to advance combat. */
export function battlePresentationSuspended(deps) {
    return deps.document.hidden || deps.background.appInactive || deps.background.rest?.waiting || deps.background.processing
        || deps.startupOpen() || deps.loadingOpen();
}

function overlayOpen(deps, selector) {
    const element = deps.document.querySelector(selector);
    if (!element) return false;
    if (element.classList && element.classList.contains('active')) return true;
    const style = typeof deps.window.getComputedStyle === 'function' ? deps.window.getComputedStyle(element) : null;
    return !style || (style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) > 0);
}

/** @param watch createPauseOverlayWatch(deps): an overlay it knows is absent is not looked for */
export function pauseSettingOverlayOpen(deps, watch) {
    return PAUSE_OVERLAYS.some(selector => !(CLASS_PICKED.includes(selector) && watch.absent(selector)) && overlayOpen(deps, selector));
}

export function tutorialPausingCombat(deps) {
    if (deps.openingJourney.equipmentPrompt()) return true;
    if (!deps.tutorialActions.openingGuide && !deps.game.settings?.pauseGameOnOverlay) return false;
    return (deps.tutorialOpen() && deps.tutorialActions.requiresAttention(deps.activeTutorial)) || deps.tutorialActions.holdsQueue();
}
