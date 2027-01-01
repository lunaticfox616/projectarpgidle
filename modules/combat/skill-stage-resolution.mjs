import { tickPickWhirlSpinTargets, tickPickWaveFrontTargets, tickGetPendingSkillImpactTargets } from './skill-contact-targets.mjs';

export function tickProcessPendingSkillStageHits(env) {
    if (env.runtime.pendingSkillStageHits.length <= 0) return;
    let now = env.deps.getCombatTime();
    let ready = [];
    let next = [];
    env.runtime.pendingSkillStageHits.forEach(row => {
        if (!row || row.at > now) next.push(row);
        else ready.push(row);
    });
    env.runtime.pendingSkillStageHits = next;
    ready.sort((a, b) => a.at - b.at).forEach(row => {
        if (row && row.contactState) row.contactState.resolved = true;
        if (!row || row.zoneId !== env.owner.currentZoneId || !row.pStats) return;
        let targets = row.whirl ? tickPickWhirlSpinTargets(env, row) : (row.wave ? tickPickWaveFrontTargets(env, row) : tickGetPendingSkillImpactTargets(env, row));
        env.deps.actExplorationProgress.objects.stage(row);
        env.deps.supports.repeatReleased(row); // 이중 발동, 이중 시전의 두 번째 발동 연출(맞을 적이 없어도)
        if (targets.length <= 0) return;
        env.deps.performPlayerAttack(row.pStats, {
            ...(row.options || {}),
            targetEntries: targets.map(entry => ({ enemyId: entry.enemy.id, mult: entry.mult }))
        });
    });
}
