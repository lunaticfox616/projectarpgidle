import { listenView } from './view-events.mjs';
import { acceptsHeroChoice } from './hero-selection-session.mjs';
import { HERO_SKIN_UNLOCKS } from '../data/hero-skin-unlocks.mjs';

export function installHeroSelectionEvents(runtime) {
    const { deps } = runtime, overlay = deps.document.getElementById('loop-hero-select-overlay');
    if (overlay) {
        listenView(runtime, overlay, 'click', event => clickChoice(runtime, event));
        listenView(runtime, overlay, 'mouseover', event => tooltipChoice(runtime, event));
        listenView(runtime, overlay, 'mousemove', event => tooltipChoice(runtime, event));
        listenView(runtime, overlay, 'mouseout', event => {
            const card = event.target.closest('[data-class-id]');
            if (card && !card.contains(event.relatedTarget)) deps.hideInfoTooltip();
        });
    }
    const appearanceControls = [['sel-active-hero', 'onHeroSelectionChanged'], ['sel-hero-appearance-mode', 'onHeroAppearanceModeChanged']];
    for (const [id, handler] of appearanceControls) {
        const select = deps.document.getElementById(id);
        if (select) listenView(runtime, select, 'change', () => runtime.handlers[handler]());
    }
    for (const id of Object.keys(HERO_SKIN_UNLOCKS)) {
        const toggle = deps.document.getElementById(`chk-${id}`);
        if (toggle) listenView(runtime, toggle, 'change', () => runtime.handlers.onHeroSkinChanged(id));
    }
    listenView(runtime, deps.window, 'project-idle:loop-hero-selection-requested', event => requestSelection(runtime, event));
    listenView(runtime, deps.window, 'project-idle:loop-hero-selection-completed', event => completeSelection(runtime, event));
}

function clickChoice(runtime, event) {
    if (!acceptsHeroChoice(runtime)) return;
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { handlers, deps } = runtime;
    if (button.dataset.classId) {
        deps.hideInfoTooltip();
        handlers.pressLoopHeroChoice(button.dataset.classId, button.dataset.experienced === 'true');
    } else if (button.dataset.basicElement) handlers.chooseLoopBasicSkill(button.dataset.basicElement);
    else if (button.id === 'loop-hero-select-start') handlers.chooseLoopHero(button.value);
}

function tooltipChoice(runtime, event) {
    if (!acceptsHeroChoice(runtime)) return;
    const card = event.target.closest('[data-class-id]');
    if (card) runtime.handlers.showHeroChoiceTooltip(event, card.dataset.classId, card.dataset.experienced === 'true');
}

/** The class window waits under another full screen; the loop cinematic opens it itself at its class step
 * (modules/ui/loop-cinematic-flow.mjs enterClass). */
function selectionBlocked({ deps, handlers }) {
    return handlers.isLoopHeroSelectOpen() || deps.isStartupOverlayOpen() || deps.isLoadingOverlayOpen() || deps.isDeathOverlayOpen()
        || !!deps.loopCinematic?.holdsHeroSelection();
}

function requestSelection(runtime, event) {
    const detail = event?.detail;
    if (!detail || typeof detail.select !== 'function' || selectionBlocked(runtime)) return;
    detail.handled = runtime.handlers.openLoopHeroSelection(detail.select, detail.options || {});
}

function completeSelection({ deps }, event) {
    const detail = event?.detail;
    if (!detail) return;
    // The new loop also changes the advance button and unlocks outside the combat HUD.
    deps.updateStaticUI();
    if (detail.changed) deps.addLog(deps._t('루프 전환 직업: {label}', { label: deps.rules.definition(detail.classId).label }), 'season-up', { noToast: true });
    // Manual choices rejoin the hero at the well. An unattended loop leaves the current tab alone.
    const settings = deps.game.settings;
    if (!settings.autoLoop || settings.autoLoopClass !== 'keep') deps.switchTab('tab-battle');
}
