import { createGoalSystem } from './ui/goal-system.mjs';

const rules = createGoalSystem({
    get game() { return typeof game === 'undefined' ? undefined : game; },
    get isTabSurfaceAvailable() { return typeof isTabSurfaceAvailable === 'undefined' ? undefined : isTabSurfaceAvailable; },
    get TAB_UNLOCK_GATES() { return typeof TAB_UNLOCK_GATES === 'undefined' ? undefined : TAB_UNLOCK_GATES; },
    get getSeasonBossProgressGate() { return getSeasonBossProgressGate; },
    get SEASON_BOSS_ZONES() { return SEASON_BOSS_ZONES; },
    get CONTENT_UNLOCK_CATALOG() { return CONTENT_UNLOCK_CATALOG; },
    get unlockPlan() { return window.GameModules.unlockPlan; },
    get isMapPrimaryContentUnlocked() { return isMapPrimaryContentUnlocked; },
    get getMapPrimaryContentEntryCondition() { return getMapPrimaryContentEntryCondition; },
    get getCosmosProgressGuide() { return getCosmosProgressGuide; },
    get getCosmosUnlockChecks() { return getCosmosUnlockChecks; },
    get getUnderworldEntryBlock() { return getUnderworldEntryBlock; },
    get hasLoopGateCosmosPath() { return hasLoopGateCosmosPath; },
    get STORY_NPCS() { return STORY_NPCS; },
    get console() { return console; },
    get getNextMajorContentUnlock() { return typeof getNextMajorContentUnlock === 'undefined' ? undefined : getNextMajorContentUnlock; },
    get _t() { return _t; },
    get presentGoalDrawer() { return typeof presentGoalDrawer === 'undefined' ? undefined : presentGoalDrawer; },
    get setTimeout() { return setTimeout.bind(globalThis); },
    get clearTimeout() { return clearTimeout.bind(globalThis); },
    get getAvailableActRewardZoneIds() { return getAvailableActRewardZoneIds; },
    get LAST_STORY_ZONE_ID() { return typeof LAST_STORY_ZONE_ID === 'undefined' ? undefined : LAST_STORY_ZONE_ID; },
    get getZone() { return typeof getZone === 'undefined' ? undefined : getZone; },
    get getStoryActByZoneId() { return typeof getStoryActByZoneId === 'undefined' ? undefined : getStoryActByZoneId; },
    get getSeasonAbyssDepthCap() { return typeof getSeasonAbyssDepthCap === 'undefined' ? undefined : getSeasonAbyssDepthCap; },
    get getHighestUnlockedEndlessChaosDepth() { return typeof getHighestUnlockedEndlessChaosDepth === 'undefined' ? undefined : getHighestUnlockedEndlessChaosDepth; },
    get contentProgression() { return contentProgression; },
    get getAvailableLoopAdvancePaths() { return typeof getAvailableLoopAdvancePaths === 'undefined' ? undefined : getAvailableLoopAdvancePaths; },
});
const { requestGoalSystemRefresh, runGoalSystemRefresh } = rules;
safeExposeGlobals({ requestGoalSystemRefresh, runGoalSystemRefresh });
