import { nextGoalGoalGame, nextGoalIsTabActionAvailable } from './goal-actions.mjs';
import { cosmosJourney, pinnacleJourney } from './goal-progress.mjs';
import { commissions, goalNotices } from './goal-notice-rules.mjs';

function journeys(env,g) {
    const rows=[];
    for (const rule of env.GOAL_RULES) {
        if (!rule.matches(env,g)) continue;
        const goal=rule.build(env,g);
        if (goal?.title && !redundant(rows,goal)) rows.push({...goal,track:rule.id});
    }
    addRealms(env,g,rows);
    return rows;
}

function redundant(rows,goal) {
    if (goal.type!=='record') return false;
    return rows.some(row=>row.track==='loop-requirement' && row.target>=goal.target);
}

function addRealms(env,g,rows) {
    const alternate=env.deps.hasLoopGateCosmosPath(g.season) && rows.some(row=>row.id.startsWith('loop-chaos-'));
    const cosmos=cosmosJourney(env,g,alternate);
    if (cosmos) rows.push({...cosmos,alternate});
    const pinnacle=pinnacleJourney(env,g);
    if (pinnacle) rows.push(pinnacle);
    const unlock=plannedUnlock(env,g) || nextGoalGetMajorUnlockGoal(env,g);
    if (unlock && !(cosmos && unlock.id==='cosmos')) {
        rows.push({...nextGoalBuildMajorUnlockFallback(env,unlock),track:'unlock',unlockCount:g.contentProgression?.unlocked?.length});
    }
    return rows;
}

export function nextGoalComputeNextGoal(env) {
    const g=nextGoalGoalGame(env);
    if (!g || !g.npcQuests) return null;
    const options=journeys(env,g);
    const requests=commissions(env,g);
    const chosen=options.find(row=>row.track===g.npcQuests.tracked)
        || requests.find(row=>row.track===g.npcQuests.tracked && ['report','active'].includes(row.stage));
    return select(options,requests,chosen,g.season);
}

function select(options,requests,chosen,season) {
    const main=options.find(row=>row.type!=='record') || options[0];
    const selected=main?.type==='blocking' || main?.id==='first-weapon-equip' ? main : chosen || main || requests.find(r=>r.stage!=='paid');
    if (!selected) return null;
    options.push(...requests);
    return {...selected, season, options, notices:goalNotices(selected,options), manual:!!chosen};
}

function plannedUnlock(env,g) {
    const id=g.contentProgression?.plannedUnlockId;
    if (!id || !nextGoalIsTabActionAvailable(env,'tab-unlocks')) return null;
    const d=env.deps;
    const def=d.CONTENT_UNLOCK_CATALOG.find(row=>row.id===id);
    if (!def || def.minLoop>g.season+5) return null;
    const plan=d.unlockPlan.read(id,g);
    if (!plan.valid) return null;
    return {id,title:d._t(def.name),actionTabId:'tab-unlocks',actionLabel:d._t('해금 열기'),
        description:plan.complete ? d._t('해금 완료') : d._t('선행 포함 {n}점 필요 / 보유 {m}점',{n:plan.totalCost,m:plan.balance})};
}

function nextGoalGetMajorUnlockGoal(env, g) {
    if (typeof env.deps.getNextMajorContentUnlock !== 'function') return null;
    let unlock = env.deps.getNextMajorContentUnlock(g);
    if (!unlock || !unlock.id || !unlock.title) return null;
    if (unlock.actionTabId && !nextGoalIsTabActionAvailable(env, unlock.actionTabId)) {
        delete unlock.actionLabel;
        delete unlock.actionTabId;
        delete unlock.actionSubtabId;
    }
    return unlock;
}

function nextGoalBuildMajorUnlockFallback(env, unlock) {
    return {
        id: `major-unlock-${unlock.id}`,
        stage: `${unlock.completed || 0}-${unlock.total || 0}`,
        type: 'progression',
        categoryLabel: env.deps._t('해금'),
        title: unlock.title,
        description: unlock.description || '',
        requirements: unlock.requirements || [],
        actionLabel: unlock.actionLabel,
        actionTabId: unlock.actionTabId,
        actionSubtabId: unlock.actionSubtabId,
        actionMapAct: unlock.actionMapAct
    };
}
