import { HIDDEN_BEE_SKIN_ID, HIDDEN_SLIME_SKIN_ID } from './hero-skin-ids.mjs';

export { HIDDEN_BEE_SKIN_ID, HIDDEN_SLIME_SKIN_ID };
export const HIDDEN_SLIME_SKIN_NAME = '히든 슬라임';
export const HIDDEN_BEE_SKIN_NAME = '호박벌';

const body = { w: 32, h: 32, ax: 15.5, ay: 31, frames: 9, dot: 2, grip: [3.5, -6.5] };
const clip = (name, ms, weaponBob) => ({ ...body, file: `${HIDDEN_SLIME_SKIN_ID}/16px/${name}.png`, ms, weaponBob });
const walk = clip('walk', 100, [0, -1, -2, -2, -2, -2, -1, 0, 1]);
export const HIDDEN_SLIME_CLIPS = Object.freeze({
    idle: clip('idle', 120, [0, -1, -1, -2, -2, -2, -1, 0, 1]),
    walk,
    run: { ...walk, ms: 72 },
    attack: { ...clip('attack', [85, 85, 85, 65, 65, 65, 80, 90, 90], [0, -1, -1, 0, 1, 1, 1, 1, 0]), hitFrame: 3 }
});

const beeFlight = Object.freeze({ file: `${HIDDEN_BEE_SKIN_ID}/16px/flight.png`, w: 32, h: 32, ax: 15.5, ay: 31,
    frames: 5, dot: 1.75, grip: [8.5, -9.5], weaponBob: [0, 0, 0, -1, -1] });
const beeClips = Object.freeze({
    idle: { ...beeFlight, ms: 120 },
    walk: { ...beeFlight, ms: 100 },
    run: { ...beeFlight, ms: 72 }
});

export const HERO_SKIN_ART = Object.freeze({
    [HIDDEN_SLIME_SKIN_ID]: { name: HIDDEN_SLIME_SKIN_NAME, clips: HIDDEN_SLIME_CLIPS },
    [HIDDEN_BEE_SKIN_ID]: { name: HIDDEN_BEE_SKIN_NAME, clips: beeClips }
});
