import { gothicPixelRoster } from './rendering/gothic-pixel-roster.mjs';
import { createStageRoster } from './rendering/stage-roster.mjs';
import { stageArtMode } from './common/stage-art-scale.mjs';

const hasStoryMonsterArt = stageArtMode(window.location, window.URLSearchParams, window.document?.documentElement?.dataset?.stageArt) === 'mobile-pixellab';
const roster = hasStoryMonsterArt ? gothicPixelRoster(MONSTER_STAGE_ROSTER) : MONSTER_STAGE_ROSTER;
const native = createStageRoster({
    useObjectMonsterArt: () => hasStoryMonsterArt,
    useStoryMonsterArt(owner, enemy) {
        if (!hasStoryMonsterArt || !owner) return false;
        if (enemy.chaosActRuler === true) return true;
        const run = actExplorationState.current(owner), act = Number(run?.act);
        return !run?.source && act >= 1 && act <= 10;
    },
    get outlinePalette() { return BATTLE_SPRITE_OUTLINES; },
    get MONSTER_STAGE_ROSTER() { return roster; },
    get stagePictures() { return stagePictures; },
    get performance() { return performance; },
    get OUTSIDE_CHAOS_ZONE_ID() { return OUTSIDE_CHAOS_ZONE_ID; },
    get WOODSMAN_BATTLE() { return WOODSMAN_BATTLE; },
    get monsterMotion() { return monsterActors.motion; },
    get getCombatTime() { return getCombatTime; },
    get heroStepBlocked() { return getHeroStepBlockedCells; },
    get gridCellKey() { return gridCellKey; },
    pendingAttacks: () => window.GameModules.state.combat.pendingEnemyCombatAttacks,
    get bossMoves() { return bossMoves; },
    get bossAttackView() { return bossAttackView; },
    get stageStride() { return stageStride; },
    get uiDisplay() { return uiDisplay; },
    get stageNewRunes() { return stageNewRunes; },
    get BEYOND_BOUNDARY_UNLOCK_BOSS_ID() { return BEYOND_BOUNDARY_UNLOCK_BOSS_ID; },
    get document() { return document; },
    get stageActors() { return stageActors; },
    get getBossDrawScale() { return getBossDrawScale; },
    get getStageLookScale() { return getStageLookScale; },
    get STAGE_INKED_LOOKS() { return STAGE_INKED_LOOKS; },
    get stageRings() { return stageRings; },
    get combatIncidents() { return typeof combatIncidents === 'undefined' ? undefined : combatIncidents; },
    get noteEnemyDrawnHeight() { return noteEnemyDrawnHeight; },
    get stageView() { return stageView; },
    get stageDots() { return stageDots; },
    get i18n() { return i18n; }
});
const stageRoster = Object.freeze({
    draw: (ctx, enemy, p) => native.draw((typeof game === 'undefined' ? undefined : game), ctx, enemy, p),
    drawDeath: (ctx, enemy, p) => native.drawDeath((typeof game === 'undefined' ? undefined : game), ctx, enemy, p),
    drawClip: (ctx, enemy, p, art) => native.drawClip((typeof game === 'undefined' ? undefined : game), ctx, enemy, p, art),
    looks: native.looks,
    keepFor: (enemies) => native.keepFor((typeof game === 'undefined' ? undefined : game), enemies),
    placementOf: native.placementOf,
    headOrigin: native.headOrigin,
    chorusMouth: native.chorusMouth,
    bodySize: (enemy, tile) => native.bodySize((typeof game === 'undefined' ? undefined : game), enemy, tile),
    actorFor: enemy => native.actorFor((typeof game === 'undefined' ? undefined : game), enemy),
    renderer: Object.freeze({ draw: native.draw, drawClip: native.drawClip }),
    preparation: Object.freeze({ keepFor: native.keepFor })
});
safeExposeGlobals({ stageRoster });
