import { createBossRevive } from './rendering/boss-revive.mjs';

const native = createBossRevive({
    get STAGE_BOSS_REVIVAL() { return STAGE_BOSS_REVIVAL; }
});
const bossRevive = Object.freeze({
    draw: native.draw,
    underfoot: native.underfoot
});
safeExposeGlobals({ bossRevive });
