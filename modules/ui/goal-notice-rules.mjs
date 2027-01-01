import { nextGoalBuildTabAction } from './goal-actions.mjs';
import { npcErrands, questTag } from './npc-quest-view.mjs';
import { entryBlock } from './goal-progress.mjs';

function liveGauge(g,step) {
    switch(step) {
        case 'ocean_500': return [Math.floor(g.ocean.depthM),500,'수심 {current} / {target}m'];
        case 'labyrinth_10': return [Math.max(0,(g.labyrinthUnlockedMaxFloor||1)-1),10,'미궁 {current} / {target}층'];
        case 'colony_wave_10': return [g.colony.highestWave,10,'공세 {current} / {target}'];
        case 'deepStone': return [Math.max(0,(g.underworldProgress?.highestFloor||1)-1),10,'지하계 {current} / {target}층'];
        default: return null;
    }
}

function activeObjective(env,g,goal,row) {
    const d=env.deps,t=d._t;
    const [step,label,route]=row.next;
    goal.description=t(label);
    const gauge=liveGauge(g,step);
    if (gauge && gauge[0]<gauge[1]) {
        goal.current=gauge[0];
        goal.target=gauge[1];
        goal.progressText=t(gauge[2],goal);
    } else if (row.q.steps.length>1) {
        goal.current=row.count;
        goal.target=row.q.steps.length;
    }
    return objectiveRoute(env,g,goal,row.q,[step,route]);
}

function objectiveRoute(env,g,goal,q,[step,route]) {
    const d=env.deps,t=d._t;
    if (step==='sky_tower_10') {
        const label=d.getMapPrimaryContentEntryCondition(route,g);
        if (label) return entryBlock(env,g,goal,{label,route:'map-explore-chaos'});
    }
    if (step==='deepStone' && d.getUnderworldEntryBlock(g)) return entryBlock(env,g,goal,d.getUnderworldEntryBlock(g));
    if (!canVisit(d,g,route)) return nextGoalBuildTabAction(env,goal,t('해금 확인'),'tab-unlocks');
    if (q.id==='rings') goal.atlasView='board';
    if (q.id==='flame') goal.atlasView='late';
    return nextGoalBuildTabAction(env,goal,step==='ocean_500'?t('심해 열기'):t('지도 열기'),'tab-map',route);
}

function canVisit(d,g,route) {
    return d.contentProgression.canOpen(route,g) && (!route.startsWith('map-tab-') || d.isMapPrimaryContentUnlocked(g,route));
}

function offerArea(d,row) {
    if (!row.next) return d._t('기록 보유');
    if (row.q.id==='weight') return d._t('창공과 지하계');
    if (row.q.id==='flame') return d._t('고대 존재');
    const def=d.CONTENT_UNLOCK_CATALOG.find(entry=>entry.id===row.q.requires);
    return def ? d._t(def.name) : '';
}

function commission(env,g,row) {
    const d=env.deps, t=d._t, {q,stage}=row;
    const name=t(d.STORY_NPCS[q.npc].name).split(/[ ,]+/).pop();
    const goal={ id:'quest-'+q.id, track:'quest-'+q.id, stage, type:'commission', title:t(q.title),
        categoryLabel:t('{name}의 의뢰',{name}), npc:q.npc, requestId:q.id,
        status:questTag(t,stage), reward:t(q.reward), rewardBrief:q.rewardBrief || q.reward, contact:name };
    if (stage==='active') return activeObjective(env,g,goal,row);
    if (stage==='offer') goal.area=offerArea(d,row);
    goal.actionLabel=t('대화하기');
    if (stage==='report') {
        goal.progressPct=100;
        goal.progressText=t('목표 달성');
        goal.description=goal.reward;
        goal.actionLabel=t('{name}에게 보고',{name});
    }
    return goal;
}

export function commissions(env,g) {
    return npcErrands(env.deps,'').filter(row=>!row.q.hidden || row.stage!=='offer').map(row=>commission(env,g,row));
}

export function goalNotices(selected,rows) {
    if (selected.type==='blocking') return [];
    const notices=[];
    const loop=rows.find(r=>r.track==='loop-requirement');
    if (loop && loop.id!==selected.id) notices.push({...loop,text:loop.title, switchTo:loop.track});
    else if (loop && rows.some(r=>r.alternate)) {
        const alt=rows.find(r=>r.alternate);
        notices.push({...alt,text:alt.title,switchTo:alt.track});
    }
    const requests=rows.filter(row=>row.requestId && row.id!==selected.id);
    const npc=requests.find(row=>row.stage==='report') || requests.find(row=>row.stage==='offer');
    if (npc) notices.push({...npc,text:npc.contact});
    if (!notices.length) {
        const reward=rows.find(r=>r.type==='claim' && selected.id!==r.id);
        if (reward) notices.push({...reward,text:reward.title});
    }
    return notices;
}
