import { createStageIncidents } from './rendering/stage-incidents.mjs';

const native = createStageIncidents({
    get ACT_EXPLORATION_INCIDENTS() { return ACT_EXPLORATION_INCIDENTS; },
    reduced: () => uiDisplay.reducedEffects(),
    room: (run, id) => actExplorationMap.forRun(run).rooms.find(room => room.id === id),
    owner: () => game, clock: () => getCombatTime(), sprite: () => new Image(), translate: name => _t(name),
    get battleFx() { return battleFx; }
});
const stageIncidents = Object.freeze({
    ground: native.ground
});
safeExposeGlobals({ stageIncidents });
