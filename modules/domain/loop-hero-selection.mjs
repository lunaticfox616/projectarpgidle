import { initializeHeroVitals } from './hero-vitals.mjs';

export function* loopFlowApplyLoopHeroSelection(env, owner, classId, previousClassId) {
    if (!owner.pendingLoopHeroSelection || owner.selectedClassId !== classId) return;
    // A new class, its starting rune and passive refunds can all change the caps since settlement.
    const stats = env.deps.getPlayerStats();
    initializeHeroVitals(owner, stats, env.deps.getPlayerHpCap(stats));
    owner.pendingLoopHeroSelection = false;
    env.deps.startMoving(false);
    (yield { kind: 'loopSave', args: [{ skipCloudSync: true }] });
    (yield { kind: 'loopCloudSave', args: ['루프 직업 선택 완료'] });
    (yield { kind: 'loopEvent', args: ['loop-hero-selection-completed', {
        classId,
        changed: classId !== previousClassId
    }] });
}

export function* loopFlowRequestLoopHeroSelection(owner, options = {}) {
    let previousClassId = owner.selectedClassId || 'archer';
    return yield { kind: 'loopHeroRequest', args: [previousClassId, options] };
}
