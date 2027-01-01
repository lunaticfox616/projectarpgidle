import { nextGoalBuildTabAction } from './goal-actions.mjs';

export function cosmosJourney(env,g,alternate) {
    const d=env.deps, t=d._t;
    const open=d.contentProgression.canOpen('map-tab-cosmos',g) && d.isMapPrimaryContentUnlocked(g,'map-tab-cosmos');
    if (!open && g.season<24 && !alternate) return null;
    const row={
        id:'cosmos', track:'cosmos', type:'progression',
        categoryLabel: alternate ? t('{n}루프',{n:g.season}) : t('우주계'),
        title:alternate ? t('에니프론 돌파') : t('우주계 해금')
    };
    if (!open) return cosmosGate(env,g,row);
    return readyJourney(env,row,alternate);
}

function readyJourney(env,row,alternate) {
    const d=env.deps,t=d._t;
    const guide=d.getCosmosProgressGuide(true);
    row.stage=guide.stage+'-'+(guide.galaxy || 0);
    const title=alternate ? row.title : guide.title;
    if (guide.stage==='stabilize') {
        row.current=guide.current;
        row.target=guide.target;
        row.progressText=guide.title;
        const heading=alternate ? title : t('G{n} 은하 보스까지',{n:guide.galaxy});
        return nextGoalBuildTabAction(env,{...row,title:heading},t('우주계 열기'),'tab-map','map-tab-cosmos');
    } else if (alternate) {
        row.description=['key','capstone','season'].includes(guide.stage) ? t('이번 루프에 남서은하 보스 처치') : guide.title;
    } else row.description=t(guide.detail);
    return nextGoalBuildTabAction(env,{...row,title},t('우주계 열기'),'tab-map','map-tab-cosmos');
}

function cosmosGate(env,g,row) {
    const d=env.deps, t=d._t;
    const missing=d.getCosmosUnlockChecks(g).find(check=>!check[1]);
    if (!missing) return unlockAction(env,row,t('우주계 해금 조건 확인'));
    row.description=t(missing[0]);
    if (missing[2]==='map-tab-underworld') {
        const block=d.getUnderworldEntryBlock(g);
        if (block) return entryBlock(env,g,row,block);
        row.current=Math.max(1,Number(g.underworldProgress?.highestFloor)||1);
        row.target=30;
    }
    if (!d.contentProgression.canOpen(missing[2],g)) return unlockAction(env,row,row.description);
    return nextGoalBuildTabAction(env,row,t('지도 열기'),'tab-map',missing[2]);
}

function unlockAction(env,row,description) {
    row.description=description;
    return nextGoalBuildTabAction(env,row,env.deps._t('해금 확인'),'tab-unlocks');
}

export function entryBlock(env,g,row,block) {
    row.description=block.label;
    if (!block.route.startsWith('map-') || !env.deps.contentProgression.canOpen(block.route,g)) return unlockAction(env,row,block.label);
    return nextGoalBuildTabAction(env,row,env.deps._t('선행 지역 열기'),'tab-map',block.route);
}

export function pinnacleJourney(env,g) {
    if (g.season<31) return null;
    const d=env.deps, t=d._t;
    const done=new Set(g.clearedRootBosses);
    const zones=['pinnacle_underking','pinnacle_leviathan','pinnacle_sky','cosmos_astra','pinnacle_observer']
        .map(id=>d.SEASON_BOSS_ZONES.find(zone=>zone.id===id)).filter(zone=>zone && !done.has(zone.id));
    if (!zones.length) return null;
    const zone=zones.find(row=>d.getSeasonBossProgressGate(row,g).met) || zones[0];
    const gate=d.getSeasonBossProgressGate(zone,g);
    const row={ id:'pinnacle',track:'pinnacle',stage:zone.id,type:'progression',categoryLabel:t('수호자'),
        title:t('{name} 도전',{name:t(zone.name)}), description:gate.met?'':t(gate.label) };
    const route=gate.met ? 'map-explore-root-boss' : (zone.pinnacleTrack ? 'map-tab-'+zone.pinnacleTrack : 'map-tab-cosmos');
    if (route==='map-tab-underworld' && d.getUnderworldEntryBlock(g)) return entryBlock(env,g,row,d.getUnderworldEntryBlock(g));
    if (!d.contentProgression.canOpen(route,g)) return unlockAction(env,row,row.description);
    return nextGoalBuildTabAction(env,row,t('지도 열기'),'tab-map',route);
}
