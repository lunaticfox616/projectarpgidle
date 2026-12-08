import { HIDDEN_BEE_SKIN_ID, HIDDEN_SLIME_SKIN_ID } from './hero-skin-ids.mjs';

export const HERO_SKIN_UNLOCKS = Object.freeze({
    [HIDDEN_SLIME_SKIN_ID]: 'hiddenSlimeUnlocked',
    [HIDDEN_BEE_SKIN_ID]: 'hiddenBeeUnlocked'
});

export const isHeroSkinUnlocked = (owner, id) => typeof id === 'string' &&
    Object.hasOwn(HERO_SKIN_UNLOCKS, id) && owner?.[HERO_SKIN_UNLOCKS[id]] === true;
