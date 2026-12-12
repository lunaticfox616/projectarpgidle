import { prepareStaticUi, syncStaticProgress, syncStaticLoopControls, renderStaticPassiveTree } from './static-frame-progress.mjs';
import { startStaticTiming, reportStaticTiming } from './static-frame-timing.mjs';
import { syncStaticTabHeader, getStaticRenderContext, syncStaticTradeButton } from './static-frame-tabs.mjs';
import { renderStaticCharacter, renderStaticTraits, renderStaticKnowledge, finishStaticPanels } from './static-frame-panels.mjs';
import { renderStaticEquipment } from './static-equipment-panel.mjs';
import { renderStaticCrafting } from './static-craft-panel.mjs';
import { renderStaticMaps } from './static-map-panels.mjs';
import { renderStaticSeason } from './static-season-panel.mjs';
import { renderStaticJournal } from './static-journal-panel.mjs';

/** One screen refresh. The stat read and the drawing each run inside one equipment evaluation scope (the scope of a combat tick,
* combatEquipmentStats.withinTick): outside it every stat read took the 21 KB build signature again, about a hundred times a refresh,
* and the basic-skill calculation that swaps the active skill threw the kept evaluation away both ways (2026-12-11,
* docs/player-stats-pipeline.md).
* 보조 젬 정리(normalizeSupportLoadout)는 빌드를 고치므로 두 범위 사이에 둔다: 고쳤으면 그리는 범위가 새로 평가한다. */
export function performUpdateStaticUI(runtime) {
    const deps = runtime.deps, withinEvaluation = deps.combatEquipmentStats.withinTick;
    prepareStaticUi(runtime);
    const timing = startStaticTiming(runtime);
    syncStaticProgress(runtime);
    const read = withinEvaluation(() => (0, deps.getUiPlayerStats)());
    const repaired = (0, deps.normalizeSupportLoadout)(true, read.__uiFallbackStats ? null : read);
    withinEvaluation(() => renderStaticFrame(runtime, timing, repaired ? (0, deps.getUiPlayerStats)() : read));
}

function renderStaticFrame(runtime, timing, pStats) {
    const mark = timing.mark;
    mark('stats');
    runtime.deps.uiStats.store(pStats);
    (0, runtime.deps.updateCombatUI)(pStats);
    mark('combatUI');
    syncStaticLoopControls(runtime);
    renderStaticPassiveTree(runtime);
    mark('tree');
    syncStaticTabHeader(runtime);
    const context = getStaticRenderContext(runtime);
    if (!context) return;
    context.pStats = pStats;
    renderStaticCharacter(runtime, context);
    renderStaticEquipment(runtime, context);
    renderStaticCrafting(runtime, context.itemsTabActive);
    syncStaticTradeButton(runtime);
    mark('midRender');
    (0, runtime.deps.renderVisibleManagementPanels)(context.renderingTabIds);
    mark('market');
    const mapTabActive = renderStaticMaps(runtime);
    mark('mapPanels');
    if (mapTabActive) runtime.deps.explorationAtlasUi.render();
    if (context.isTabRendering('tab-season')) renderStaticSeason(runtime);
    if (context.isTabRendering('tab-traits')) renderStaticTraits(runtime);
    mark('progressionTabs');
    renderStaticKnowledge(runtime, context);
    mark('codex+skills');
    renderStaticJournal(runtime, context.isTabRendering('tab-journal') ? runtime.deps.document.getElementById('ui-journal-list') : null);
    mark('journal');
    finishStaticPanels(runtime, context);
    mark('end');
    reportStaticTiming(runtime, timing);
}
