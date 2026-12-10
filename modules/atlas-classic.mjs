import { createAtlas } from './domain/atlas.mjs';
import { overdriveGap } from './common/atlas-overdrive.mjs';

const rules = createAtlas({
    get ATLAS() { return ATLAS; },
    get atlasEpoch() { return atlasEpoch; },
    get atlasEndgame() { return atlasEndgame; },
    get memoryLeaves() { return memoryLeaves; },
    get atlasBoard() { return atlasBoard; },
    get atlasPassives() { return atlasPassives; },
    get hasCurrentLoopChaos20Clear() { return hasCurrentLoopChaos20Clear; },
    get _t() { return _t; },
    get atlasMaps() { return atlasMaps; },
    get lootOmens() { return lootOmens; },
    get stumpBox() { return stumpBox; },
    get STUMP_BOX_COLORS() { return STUMP_BOX_COLORS; },
    get atlasEncounters() { return atlasEncounters; },
    get memoryDungeon() { return typeof memoryDungeon === 'undefined' ? undefined : memoryDungeon; },
    get ATLAS_ENDGAME() { return ATLAS_ENDGAME; },
    get contentProgression() { return contentProgression; },
    get actExplorationMap() { return actExplorationMap; },
    get actExplorationDoors() { return actExplorationDoors; },
    get getAbyssZoneTier() { return getAbyssZoneTier; },
    get ATLAS_BOARD() { return ATLAS_BOARD; },
    get actExplorationState() { return actExplorationState; },
    get combatLootReceipts() { return combatLootReceipts; },
    get knitting() { return knitting; },
    get ORB_DB() { return ORB_DB; },
    get ATLAS_BOSS_BODIES() { return ATLAS_BOSS_BODIES; }
});
function dangerPreview(state,map,id) {
    if (!map || map.memory || rules.node(id)?.kind !== 'map') return 0;
    const fight=rules.gameTier(state,rules.node(id));
    if (fight<4) return 0;
    const stats=getPlayerStats();
    let lo=0, hi=fight;
    while (lo<hi) {
        const mid=Math.ceil((lo+hi)/2);
        const estimate=estimateMapZonePowerRequirements(rules.preview(state,map,id,mid));
        if (estimate && getMapPowerReadiness(stats,estimate).meetsRecommendation) lo=mid;
        else hi=mid-1;
    }
    return overdriveGap(fight,lo);
}
const atlas = Object.freeze({
    ...rules,
    dangerPreview,
    begin(state,uid,returnZoneId,...entry) {
        const [,nodeId] = entry;
        const map=state.atlas.stash.find(row=>row.uid===uid);
        const id=nodeId ?? (map && rules.mapDestination(state,map)?.id);
        const risk=dangerPreview(state,map,id);
        const reason=rules.begin(state,uid,returnZoneId,...entry);
        if (!reason && risk) state.atlas.run.overdrive=risk;
        return reason;
    },
    fragmentOpen: (fragment, loop) => rules.fragmentOpen(fragment, loop, game)
});
safeExposeGlobals({ atlas });
