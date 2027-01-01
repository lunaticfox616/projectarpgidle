import { nextGoalComputeNextGoal } from './goal-selection.mjs';

export function nextGoalRunGoalSystemRefresh(env) {
    if (typeof env.deps.presentGoalDrawer === 'function') env.deps.presentGoalDrawer(nextGoalComputeNextGoal(env));
}

// updateStaticUI 등에서 호출하는 진입점. 짧은 시간 안의 연속 호출은 한 번으로 묶는다.
export function nextGoalRequestGoalSystemRefresh(env) {
    if (env.goalRefreshTimer) return;
    env.goalRefreshTimer = env.deps.setTimeout(() => {
        env.goalRefreshTimer = null;
        nextGoalRunGoalSystemRefresh(env);
    }, env.GOAL_REFRESH_DEBOUNCE_MS);
}
