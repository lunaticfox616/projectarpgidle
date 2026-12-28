import { createStageStory } from './rendering/stage-story.mjs';

const native = createStageStory({
    get bossScale() { return BOSS_DRAW_SCALE; },
    get STAGE_BOSS_REVIVAL() { return STAGE_BOSS_REVIVAL; },
    get STAGE_STORY_ART() { return STAGE_STORY_ART; },
    get stageAssetRetry() { return stageAssetRetry; },
    get stageDots() { return stageDots; },
    get performance() { return performance; },
    get actExplorationState() { return actExplorationState; },
    get actExplorationDoors() { return actExplorationDoors; },
    get STAGE_STORY() { return STAGE_STORY; },
    get JOURNAL_DB() { return JOURNAL_DB; },
    get stageActors() { return stageActors; },
    get stageRoster() { return stageRoster.renderer; },
    get uiDisplay() { return uiDisplay; },
    get document() { return document; }
});
const stageStory = Object.freeze({
    append: (actors, state) => native.append(game, actors, state),
    draw: (ctx, actor, state) => native.draw(game, ctx, actor, state),
    revive: native.revive,
    holdsFarewell: native.holdsFarewell,
    drawRevive: (ctx, enemy, p, rise) => native.drawRevive(game, ctx, enemy, p, rise),
    drawObject: (ctx, look, at) => native.drawObject(game, ctx, look, at),
    outlineObject: (ctx, look, at, colour) => native.outlineObject(game, ctx, look, at, colour),
    objectTop: (look, at) => native.objectTop(game, look, at),
    objects: Object.freeze({ drawObject: native.drawObject, outlineObject: native.outlineObject, objectTop: native.objectTop }),
    scenery: Object.freeze({ ground: native.ground, append: native.append, draw: native.draw })
});
safeExposeGlobals({ stageStory });
