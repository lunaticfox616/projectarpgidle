import { chartWoodsman, woodsmanArena, empoweredAtlasBoss } from '../common/atlas-hunt.mjs';
import { woodsmanPhaseElement, woodsmanLifeLeft } from './woodsman-phases.mjs';
import { phaseTurn } from './boss-strikes.mjs';

export function woodOwns(env, enemy) { return !!chartWoodsman(enemy) && woodsmanArena(env.owner); }

export function woodPhase(env, enemy) { return env.deps.getWoodsmanPhaseProgress(enemy); }

export function woodElement(env, enemy) { return woodsmanPhaseElement(env.deps.WOODSMAN_BATTLE.elements, woodPhase(env, enemy)); }

/** The boss remains owned by pack.waiting until this combat-clock introduction ends.
     * Views may show the body and its existing story line; target selection/HP HUD only see active enemies. */
    export function woodIntroduction(env) {
        if (!woodsmanArena(env.owner)) return null;
        const run = env.deps.actExplorationState.current(env.owner), entrance = env.deps.actExplorationState.entrance(run);
        if (!entrance) return null;
        const enemy = run.packs.find(pack => pack.key === entrance.key)?.waiting.find(row => row.atlasPhase === 0 && chartWoodsman(row));
        return enemy ? { enemy, elapsedMs: Math.max(0, run.motionTimeMs - entrance.at) } : null;
    }

function woodPatternTurn(enemy, row) {
    if (!enemy.atlasPhase || row.id === 'stump' || row.id.startsWith('cover-')) return;
    return phaseTurn(enemy);
}

export function woodPreview(env, enemy) {
        const n = Math.max(0, Math.floor(enemy.patternAttackCount || 0));
        const area = enemy.patternArea?.woodsman, kept = area?.attackNumber === n + 1 ? area : null;
        const row = woodInstallationDue(enemy, kept) ? env.deps.WOODSMAN_BATTLE.stumpPattern : woodChoosePattern(env, enemy, n, kept);
        const cover = row.id.startsWith('cover-');
        return { mode: 'woodsman', patternMode: 'woodsman', attackNumber: n + 1,
            phaseTurn: woodPatternTurn(enemy, row),
            label: env.deps._t(row.name), isSpecial: true, damageMul: cover ? 1.7 : 1.15, telegraphKind: 'woodsman',
            warningMs: cover ? 2600 : env.deps.WOODSMAN_BATTLE.motions[row.motion].release,
            attackElement: kept?.element || woodElement(env, enemy), woodsmanType: row.id, motion: row.motion, recoveryMs: 900 };
    }

export function woodInstallationDue(enemy, kept) {
        if (kept) return kept.type === 'stump';
        return !enemy.woodsmanStumpsPlaced && (enemy.woodsmanStumpsDue || woodsmanLifeLeft(enemy) <= .6);
    }

// Keep all six casts, interleaving cover when the box has landed.
const woodOrders = [null, [6, 2, 4, 0, 5, 7, 1, 3], [7, 5, 1, 6, 4, 2, 3, 0]];
// Cover casts keep priority on odd turns once the box lands.
const seededOrders = [[0, 6, 3, 2, 7, 1, 4, 5], [6, 2, 7, 0, 5, 6, 1, 3], [7, 5, 6, 1, 7, 4, 6, 0]];

export function woodChoosePattern(env, enemy, n, kept) {
        const { patterns, combinations, coverPatterns } = env.deps.WOODSMAN_BATTLE;
        if (kept) return [...patterns, ...combinations, ...coverPatterns].find(row => row.id === kept.type);
        const grounded = enemy.woodsmanStumps?.some(row => row.phase === 'idle');
        if (grounded && n % 2) return coverPatterns[Math.floor(n / 2) % 3];
        const order = (empoweredAtlasBoss(env.owner) ? seededOrders : woodOrders)[enemy.atlasPhase];
        if (!order) return patterns[n % patterns.length];
        const index = order[enemy.atlasPhase ? phaseTurn(enemy) : n % order.length];
        return patterns[index] || combinations[index - patterns.length];
    }

export function woodCurrent(env, enemy) {
        if (!woodOwns(env, enemy) || enemy.hp <= 0) return null;
        if (enemy.patternTelegraphKey && enemy.patternArea?.woodsman) return enemy.patternArea.woodsman;
        const live = env.deps.bossMoves.live(env.deps.getCombatTime()).find(row => row.source === enemy && row.move.kind === 'woodsman' && !row.move.cutAt);
        return live ? { ...live.move.cast, releasedAt: live.move.releasedAt, nextStage: live.move.next } : null;
    }
