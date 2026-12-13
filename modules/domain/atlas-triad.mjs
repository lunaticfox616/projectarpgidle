import { atlasCorePortalCap } from './atlas-bonuses.mjs';
import { atlasCoreChartRun } from './atlas-graph.mjs';

export const triadTrials = Object.freeze({
    solar: { name:'태양', rule:'희귀 지침으로 열고 포털 손실 없이 완료', passed:(run, cap) => run.map.rarity === 'rare' && run.portals === cap },
    lunar: { name:'달', rule:'형체 없는 이슬로 열고 각인 없이 완료', passed:run => run.dew && run.fragments.length === 0 },
    interior: { name:'세계수', rule:'각인 두 개 이상으로 열고 네 방 이상 전멸', passed:run => run.fragments.length >= 2 && run.cleared.length >= 4 }
});

export function restoreTriad(raw) {
    const sides = Array.isArray(raw) ? [...new Set(raw.filter(key => typeof key === 'string' && Object.hasOwn(triadTrials,key)))] : [];
    return sides;
}

export function triadGoal(node, threshold) {
    if (node?.kind !== 'map' || node.tier < threshold) return null;
    return triadTrials[node.side] || null;
}

/** Only a completed ordinary map can advance the circuit. The last mark
 * pays immediately via the existing seeded gear boxes and unlocks the optional finale. */
export function settleTriad(env, state, run, boxes) {
    if (!atlasCoreChartRun(env,run)) return 0;
    // A victorious return cannot also mark the first star of the next circuit.
    if (run.passages?.sites.some(site => site.type === 'convergence' && site.used)) return 0;
    const node = env.BY_ID.get(run.map.node), goal = triadGoal(node,env.deps.ATLAS.highTier);
    const sides = state.atlas.triad ??= [];
    if (!goal || sides.includes(node.side) || !goal.passed(run,atlasCorePortalCap(env,run.dew,run.stars))) return 0;
    sides.push(node.side);
    const step = sides.length;
    if (step === 3) {
        boxes.count += 2;
        boxes.fine += 2;
    }
    return step;
}
