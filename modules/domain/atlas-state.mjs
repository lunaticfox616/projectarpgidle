import { atlasCoreNormalizeTally } from './atlas-receipts.mjs';

export function atlasCoreDefaults(env) {
    return { version: 1, unlocked: false, sextant: false, completed: [], bonus: [], triad: [], passives: [], seeds: 0, selectedSeeds: null, stash: [], fragments: {}, loadout: [], nextUid: 1,
        run: null, lastResult: null, wheelHub: false, autoMap: false, autoGuardians: true, starterSeason: 0, epoch: { count: 0, essence: 0, perks: {} }, endgame: env.deps.atlasEndgame.defaults(),
        memory: { tickets: {}, best: {}, variants: {} }, leaves: env.deps.memoryLeaves.defaults(), board: env.deps.atlasBoard.defaults(), tally: atlasCoreNormalizeTally(null) };
}
