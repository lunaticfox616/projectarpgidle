import { restoreMainMap } from './atlas-passages.mjs';
import { atlasSessionClearRoom } from './atlas-run-drops.mjs';
import { atlasSessionNotify } from './atlas-run-events.mjs';
import { highlights } from '../state/session-highlights.mjs';

function recordExpedition(owner,zone) {
    if (zone.pocket==='convergence') owner.atlas.triad=[];
    if (zone.crown || zone.bloom) highlights.record(owner,'challenge',zone.name);
}

/** A cleared expedition gets the same settlement whether the hero waits or leaves through a portal (or falls to a lingering hit).
 * restoreMainMap pays the expedition's floor and held boss loot either way. */
export function* atlasSessionFinishExpedition(env, owner, zone, leaving = false) {
    const expedition = owner.actExploration, room = zone?.pocket;
    if (!room || !expedition?.home || expedition.status !== 'cleared') return;
    const maps = [], pack = expedition.packs.find(row => row.stage === 0);
    const source = {encounter:room, encounterRoll:pack?.encounterRoll};
    const rewards = yield {kind:'atlasSessionEffectCaptureAtlasCompletion', args:[owner, atlasSessionClearRoom(env, owner, zone, source, maps)]};
    recordExpedition(owner,zone);
    restoreMainMap(env, owner);
    if (!leaving) yield {kind:'atlasSessionEffectResumeExpedition', args:[]};
    yield* atlasSessionNotify(env, {kind:'drops', room, maps, rewards, fragments:[], golden:env.deps.atlasEncounters.isGolden(zone,room)});
    yield {kind:'atlasSessionEffectQueueImportantSave', args:[100]};
}
