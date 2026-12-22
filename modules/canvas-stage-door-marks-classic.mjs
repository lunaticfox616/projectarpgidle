import { createStageDoorMarks } from './rendering/stage-door-marks.mjs';
import { stageArtMode } from './common/stage-art-scale.mjs';

const native = createStageDoorMarks({
    mobileActArt: stageArtMode(window.location, window.URLSearchParams, window.document?.documentElement?.dataset?.stageArt) === 'mobile-pixellab',
    get actExplorationState() { return actExplorationState; },
    get actExplorationDoors() { return actExplorationDoors; },
    get actExplorationMap() { return actExplorationMap; },
    get STAGE_REGIONS() { return STAGE_REGIONS; },
    get ATLAS() { return ATLAS; },
    get stageAssetRetry() { return stageAssetRetry; },
    get STAGE_ROOMS() { return STAGE_ROOMS; },
    get document() { return document; },
    get performance() { return performance; },
    get stageOcean() { return typeof stageOcean === 'undefined' ? undefined : stageOcean.lighting; },
    get i18n() { return i18n; },
    get drawCrispCanvasText() { return drawCrispCanvasText; },
    get messageFrames() { return typeof messageFrames === 'undefined' ? undefined : messageFrames; },
    viewportSize: () => window.GameModules.battlefieldPresentation?.viewport.size()
});
const stageDoorMarks = Object.freeze({
    floorPassages: native.floorPassages,
    drawPassage: (ctx, run, row, p, region) => native.drawPassage(ctx, run, row, { p, region }),
    drawPassageGuides: ctx => native.drawPassageGuides(game, ctx),
    begin: native.begin,
    targetAt: (point) => native.targetAt(game, point),
    blockedPassageAt: (point) => native.blockedPassageAt(game, point),
    arrows: (ctx, box, door, look) => native.arrows(game, ctx, box, door, look),
    edges: (ctx, p, rows, width) => native.edges(game, ctx, p, rows, width),
    underFrame: native.underFrame,
    seal: Object.freeze({
        ready: () => native.seal.ready(game),
        note: native.seal.note,
        body: native.seal.body,
        draw: (ctx, run, row, at) => native.seal.draw(game, ctx, run, row, at)
    })
});
safeExposeGlobals({ stageDoorMarks });
