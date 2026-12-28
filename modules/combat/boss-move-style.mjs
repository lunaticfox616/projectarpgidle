import { BOSS_MOVE_STYLE_BY_VISUAL, BOSS_MOVE_INTRO, FAMILIES, BOSS_MOVE_NAMES, BOSS_MOVE_RULES } from './boss-move-values.mjs';
import { BOSS_ATTACK_IMPACT_DELAY_MS } from './core-values.mjs';
import { observerImpactMs } from './boss-move-geometry.mjs';
import { signatureFirstHit } from './atlas-signature.mjs';
import { isActStoryBoss } from '../common/boss-role.mjs';

// Opening pools keep the three-card rest rule. Later loops keep their rolled attack family.
// A borrowed act sprite (map captain, bell, twin) must never inherit an act's choreography.
const actMoves = [
    { names:['진흙 내려찍기','파고드는 뿌리','썩은 갈기의 파동'], shapes:['impact','lane','pulse'], beat:'out' },
    { names:['네 갈래 수액관','수액 분출','황금 수액관'], shapes:['wave','beam','pulse'], beat:'in' },
    { names:['메마른 날갯짓','접히는 날개','갈라진 잎맥'], shapes:['fan','ring','lane'], beat:'wings' },
    { names:['마지막 운반','갈림길','항아리 강타'], shapes:['lane','wave','impact'], beat:'road' },
    { names:['지주근의 가시','돋아나는 가시','가시 십자'], shapes:['pulse','lane','wave'], beat:'out' },
    { names:['전정 가위','가지치기','닫히는 날'], shapes:['wave','fan','pulse'], beat:'shears' },
    { names:['줄기의 울림','갈라진 줄기','껍질 관통'], shapes:['pulse','wave','lane'], beat:'road' },
    { names:['장막을 가르는 빛','장막의 뒷면','세 폭의 장막'], shapes:['beam','ring','fan'], beat:'veil' },
    { names:['감싸는 가지','고치의 맥박','모여드는 가지'], shapes:['pulse','ring','wave'], beat:'in' },
    { names:['차륜의 두 손','손끝의 빛','갈라지는 차륜'], shapes:['pulse','fan','wave'], beat:'hands' }
];
const severed = { names:['파열된 관','역류','끊어진 수액관'], shapes:['wave','lane','pulse'], beat:'out' };

function actMove(env, enemy) {
    if (!isActStoryBoss(env.owner, enemy)) return null;
    if (enemy.bossAssetKey === 'bossAct4_2') return severed;
    return actMoves[env.owner.actExploration.act - 1];
}

function introShapes(env, enemy) {
    return actMove(env,enemy)?.shapes || BOSS_MOVE_INTRO[moveStyleOf(env, enemy)] || BOSS_MOVE_INTRO.none;
}

/** The boss's effect row (data/boss-fx.js): the look it shows on the stage (js/canvas-stage-roster.js actorFor), else its asset. */
    export function moveBossFxOf(env, enemy) {
        if (typeof env.deps.BOSS_FX !== 'object' || !enemy) return null;
        const roster = typeof env.deps.MONSTER_STAGE_ROSTER === 'object' ? env.deps.MONSTER_STAGE_ROSTER : null;
        const look = enemy.spriteVariantId || enemy.monsterVisualId;
        const id = (roster && roster.wears[look]) || look;
        return env.deps.BOSS_FX.actors[id] ? { id, row: env.deps.BOSS_FX.actors[id] }
            : (env.deps.BOSS_FX.actors[enemy.bossAssetKey] ? { id: enemy.bossAssetKey, row: env.deps.BOSS_FX.actors[enemy.bossAssetKey] } : null);
    }

export function moveStyleOf(env, enemy) {
        const visual = enemy?.monsterVisualId;
        return Object.hasOwn(BOSS_MOVE_STYLE_BY_VISUAL, visual)
            ? BOSS_MOVE_STYLE_BY_VISUAL[visual] : moveBossFxOf(env, enemy)?.row.kind ?? null;
    }

/** The first loops' special number n (1, 2, ...) of this boss: { label, telegraphKind }. */
    export function moveIntroSpecial(env, enemy, n) {
        const shapes = introShapes(env,enemy);
        const shape = shapes[(n - 1) % shapes.length];
        return moveShapeLook(env,enemy,shape);
    }

/** How many special shapes this boss takes turns with (BOSS_MOVE_INTRO by its fighting style). */
    export function moveIntroCount(env, enemy) { return introShapes(env,enemy).length; }

export function moveFamilyShapes(env, enemy, family) {
        const shapes = introShapes(env,enemy);
        const allowed = FAMILIES[family], matched = shapes.filter(shape => allowed.includes(shape));
        return matched.length ? matched : allowed;
    }

export function moveShapeLook(env, enemy, shape) {
    const act = actMove(env, enemy);
    const name = act?.names[act.shapes.indexOf(shape)];
    const label = name ? env.deps._t(name) : moveSpecialName(shape, moveStyleOf(env, enemy));
    return { label, telegraphKind: shape, actBeat: act?.beat };
}

export function moveSpecialName(shape, style) {
        const names = BOSS_MOVE_NAMES[shape];
        return typeof names === 'string' ? names : names[style] || names.other;
    }

export function moveMoveKind(area, telegraph, style) {
        if (telegraph === 'grind') return 'grind';
        if (area.kind === 'fan') return ['melee', 'ground'].includes(style) ? 'chain' : 'volley';
        if (area.kind === 'line') return telegraph === 'beam' ? 'beam' : 'chain';
        return area.kind === 'blast' ? moveBlastMove(area, style) : null;
    }

/** First impact after release, for a cast bar that ends at the actual hit rather than a fixed half second. */
    export function moveFirstImpactMs(env, state, enemy) {
        const area = state.area || enemy.patternArea;
        if (area?.ancient) return area.ancient.stages[0].ms;
        if (area?.woodsman) return area.woodsman.stages[0].ms;
        if (!area) return BOSS_ATTACK_IMPACT_DELAY_MS;
        if (area.observerMove) return observerImpactMs(area);
        if (state.signature) return signatureFirstHit(state.signature);
        const kind = moveMoveKind(area, state.telegraphKind, moveStyleOf(env, enemy));
        return kind ? BOSS_MOVE_RULES[kind].firstMs : BOSS_ATTACK_IMPACT_DELAY_MS;
    }

export function moveBlastMove(area, style) {
        if (area.shape === 'cross') return 'cross';
        if (area.shape === 'diamond' && area.radius >= 2) return 'rings';
        return area.radius >= 1 && (style !== 'melee' || area.actStages?.length) ? 'scatter' : null;
    }
