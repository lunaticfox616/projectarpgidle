import { atlasExpeditions, expeditionSignatures } from '../data/atlas-expeditions.mjs';
import { atlasSessionNotify } from './atlas-run-events.mjs';
import { passageCell } from './atlas-passage-cells.mjs';
import { hashSeed } from '../common/numbers.mjs';

// Resolve once at discovery, without consuming any combat or loot rolls.
function passageGuests(env,owner,type) {
    const {ATLAS,atlasEncounters}=env.deps, chart=owner.atlas.run;
    const open=id=>Object.hasOwn(expeditionSignatures,id) && atlasEncounters.isOpen(id,owner.season,owner);
    const forced=[...new Set(chart.fragments.map(id=>ATLAS.fragments.find(f=>f.id===id)?.encounter).filter(open))];
    if (type==='convergence') {
        return chart.map.tier===10 && chart.map.rarity==='rare' && forced.length>=2 ? {crown:forced.slice(0,2)} : {};
    }
    if (!Object.hasOwn(expeditionSignatures,type)) return {};
    const graft=graftedRoot(chart,type,forced,open);
    return graft ? {graft} : {};
}

function graftedRoot(chart,type,forced,open) {
    const partner=forced.includes(type) && forced.find(id=>id!==type);
    if (partner) return partner;
    const seed=hashSeed('graft/'+chart.map.uid+'/'+type)>>>0;
    if (seed%100 >= (chart.overdrive ? 24 : 12)+(chart.stars?.twinRoots ? 24 : 0)) return;
    const pool=Object.keys(expeditionSignatures).filter(id=>id!==type && open(id));
    if (pool.length) return pool[Math.floor(seed/100)%pool.length];
}

// One discovery roll during combat in each ordinary hunting room. Preserve the
// per-map odds as the number of eligible rooms varies. An inscription guarantees a discovery.
function pickExpedition(env, owner, zone, count) {
    const {atlasEncounters: rules, ATLAS} = env.deps, run = owner.atlas.run;
    const found = new Set(run.passages.sites.filter(site => site.type !== 'convergence').map(site => site.type));
    const eligible = type => Object.hasOwn(atlasExpeditions, type) && !found.has(type) && rules.isOpen(type, owner.season, owner);
    const forced = run.fragments.map(id => ATLAS.fragments.find(row => row.id === id)?.encounter).filter(eligible);
    if (forced.length) return forced[Math.floor(Math.random() * forced.length)];
    if (found.size + run.encounters.filter(type => !ATLAS.encounters[type].late).length >= rules.roomLimit(run.bonus, owner.season)) return null;
    const candidates = Object.keys(atlasExpeditions).filter(eligible).filter(type => {
        const chance = Math.min(1, rules.chance(type, zone.atlasRegion) / 100);
        return Math.random() < 1 - (1 - chance) ** (1 / count);
    });
    return candidates[Math.floor(Math.random() * candidates.length)];
}

function huntingPack(run,enemy,ledger) {
    if (!ledger || !run?.rooms || enemy.critter || !enemy.explorationPack) return null;
    const pack = run.packs.find(row => row.key === enemy.explorationPack);
    return pack && !pack.objectId && !ledger.tried.includes(pack.roomId) ? pack : null;
}

// Choose the moment only after hunting starts. Saving between kills keeps the count.
function discoveryDue(ledger,pack) {
    const counts = ledger.countdowns ||= {};
    const host = pack.roomId;
    const left = counts[host] ?? Math.floor(Math.random()*Math.min(3,pack.aliveIds.length));
    if (left > 0 && pack.aliveIds.length > 1) {counts[host]=left-1;return false;}
    delete counts[host];
    ledger.tried.push(host);
    return true;
}

export function* discoverPassage(env, owner, zone, enemy) {
    const ledger = owner.atlas.run?.passages, run = owner.actExploration;
    const pack = huntingPack(run,enemy,ledger);
    if (!pack) return;
    const rooms = env.deps.atlasEncounters.hostRooms(env.deps.actExplorationMap.forRun(run));
    const room = rooms.find(row => row.id === pack.roomId);
    if (!room || !discoveryDue(ledger,pack)) return;
    const ordinary = pickExpedition(env, owner, zone, rooms.length);
    if (judgmentDue(owner, zone, env.deps.ATLAS.highTier)) {
        yield* openPassage(env, owner, room, enemy, 'convergence');
    }
    if (ordinary) yield* openPassage(env, owner, room, enemy, ordinary);
}

function judgmentDue(owner,zone,tier) {
    const run = owner.atlas.run;
    return owner.atlas.triad?.length === 3 && zone.atlasKind === 'map' && run.map.tier >= tier &&
        !run.board && !run.map.memory && !run.passages.sites.some(site => site.type === 'convergence');
}

function* openPassage(env,owner,room,enemy,type) {
    const run = owner.actExploration, chart = owner.atlas.run;
    const hero = owner.gridPlayer, dx = Math.sign(hero.gx-enemy.gx) || 1;
    const blocked = new Set(env.deps.actExplorationState.objects.solidCells(run));
    const same = chart.passages.sites.filter(site => site.host === room.id);
    for (const site of same) blocked.add(site.gx+','+site.gy);
    const near = {gx:hero.gx+(same.length ? -2 : 2)*dx,gy:hero.gy+(same.length ? 1 : -1)};
    const cell = passageCell(room,blocked,near);
    if (!cell) return;
    chart.passages.sites.push({ type, host: room.id, ...cell, used:false, openedAt:run.motionTimeMs, ...passageGuests(env,owner,type) });
    if (type !== 'convergence') chart.golden.push(...env.deps.atlasEncounters.golden([type], chart.bonus, chart.map.uid));
    yield* atlasSessionNotify(env, {kind:'passage', type});
    yield {kind:'atlasSessionEffectQueueImportantSave', args:[220]};
}

function availableSite(owner,type) {
    const run=owner.actExploration;
    if (owner.currentZoneId !== 'atlas_map' || run?.status !== 'active' || run.arrival || owner.moveTimer > 0) return null;
    if (run.source.pocket || !owner.atlas.run?.passages) return null;
    return owner.atlas.run.passages.sites.find(row => row.type === type && !row.used);
}

export function* atlasSessionEnterPassage(env, owner, type) {
    if (type === 'convergence' && owner.atlas.triad?.length !== 3) return false;
    const main = owner.actExploration, site = availableSite(owner,type);
    if (!site) return false;
    const {gx, gy} = owner.gridPlayer;
    if (gx !== site.gx || gy !== site.gy) return false;
    const home = { main, gx, gy, progress: owner.runProgress, kills: owner.killsInZone };
    env.deps.actExplorationState.retireCombat(owner);
    main.destination = null;
    main.motion = null;
    site.used = true;
    yield {kind:'atlasSessionEffectStartExpedition', args:[owner,site,home]};
    owner.actExploration.home = home;
    yield* atlasSessionNotify(env, {kind:'expedition', type});
    yield {kind:'atlasSessionEffectQueueImportantSave', args:[100]};
    return true;
}

/** Back from an expedition (cleared, a defeat or a portal). The expedition's floor and held boss loot are paid as at any map's
 * departure (filters, auto-salvage, bag capacity), before the main map takes its place. */
export function restoreMainMap(env, owner) {
    const home = owner.actExploration?.home;
    if (!home) return false;
    env.deps.actExplorationProgress.depart(owner);
    owner.actExploration = home.main;
    owner.actExploration.motionTimeMs = 0;
    owner.actExploration.mode = owner.settings.autoMove === false ? 'manual' : owner.settings.actExplorationMode;
    Object.assign(owner.gridPlayer, {gx:home.gx, gy:home.gy});
    owner.enemies = [];
    owner.runProgress = home.progress;
    owner.killsInZone = home.kills;
    return true;
}
