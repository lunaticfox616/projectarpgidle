import { createExplorationRoomsView } from './ui/exploration-rooms-view.mjs';
import { stageArtMode } from './common/stage-art-scale.mjs';
const actExplorationRoomsUi = createExplorationRoomsView({
    gothicMinimap: stageArtMode(window.location, window.URLSearchParams, window.document?.documentElement?.dataset?.stageArt) === 'mobile-pixellab',
    get stageAssetRetry() { return window.stageAssetRetry; },
    get actExplorationRooms() { return actExplorationRooms; },
    get game() { return window.GameModules.state.game; },
    get actExplorationState() { return actExplorationState; },
    get actExplorationMap() { return actExplorationMap; },
    get document() { return document; }
});
safeExposeGlobals({ actExplorationRoomsUi });
