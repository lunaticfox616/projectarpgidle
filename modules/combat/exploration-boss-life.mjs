import { bossLifeRule } from '../data/boss-life.mjs';
import { isProgressionBoss } from '../common/boss-role.mjs';
import { startBossLife } from '../domain/boss-life.mjs';
import { atlasLifeName } from '../domain/atlas-endgame-boss-stage.mjs';

function savedChartId(state) {
    const chart = state.atlas?.run;
    return chart?.board ? null : chart?.map?.node;
}

function legacyFight(state, run) {
    if (run.status !== 'active' || !(run.bossStages > 1) || run.source?.pocket) return;
    const id = run.zoneId === 'atlas_map' ? savedChartId(state) : run.zoneId;
    const rule = bossLifeRule(id);
    if (rule && rule.cuts.length + 1 === run.bossStages) return id;
}

function joinRewards(body, pack, later) {
    const parts = later.flatMap(p => p.waiting[0].cerberusRewards || []);
    if (!parts.length) return;
    for (const part of parts) part.explorationPack = pack.key;
    body.cerberusRewards = (body.cerberusRewards || []).concat(parts);
}

// Older saves may be paused mid-echo. Restore the label without replaying the phase or rolling its stats.
export function restoreAtlasLifeName(deps, state, run) {
    if (run.zoneId !== 'atlas_map' || run.source?.pocket) return;
    const id = savedChartId(state);
    if (!bossLifeRule(id)) return;
    const row = deps.atlasEndgame.def(id);
    if (!row) return;
    const restore = enemy => {
        if (enemy.bossLifeId !== id || !isProgressionBoss(enemy)) return;
        enemy.name = atlasLifeName(row);
        if (enemy.bossVariant) deps.bossVariants.dress(enemy);
    };
    state.enemies.forEach(restore);
    for (const pack of run.packs) if (pack.stage !== null) pack.waiting.forEach(restore);
}

// A legacy run can be waiting for the next entrance or already fighting it.
// Keep the surviving pack key so pending attacks, summons and loot retain their owner.
export function mergeBossLives(state, run) {
    const id = legacyFight(state, run);
    if (!id) return;
    const stages = run.packs.filter(p => p.stage !== null).sort((a,b) => a.stage - b.stage);
    const pack = stages.find(p => p.aliveIds.length);
    if (!pack) return;
    const body = pack.waiting.concat(state.enemies).find(e =>
        e.explorationPack === pack.key && e.hp > 0 && isProgressionBoss(e));
    if (!body || body.bossLifeId) return;
    const later = stages.slice(pack.stage + 1);
    if (later.some(p => p.waiting.length !== 1 || !isProgressionBoss(p.waiting[0]))) return;
    if (id === 's6_beast_cerberus') joinRewards(body, pack, later);
    startBossLife(body, id, pack.stage);
    if (run.bossLoot && stages.some(p => p.key === run.bossLoot.packKey)) run.bossLoot.packKey = pack.key;
    pack.stage = 0;
    run.packs = run.packs.filter(p => p.stage === null || p === pack);
    run.bossStages = 1;
}
