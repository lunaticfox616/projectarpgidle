// Only a fresh, repeatedly cleared hunting map can be split. A special room
// still runs the normal combat clock, including casts, countdowns and deaths.
function pending(hunt) {
    return hunt && !hunt.paid && !hunt.active && !hunt.remnant && ['sap', 'birth'].includes(hunt.kind);
}

export function repeatHunt(run) {
    if (!run?.rooms || run.destination || run.source?.pocket || run.zoneId === 'atlas_map') return null;
    return pending(run.storyHunt) ? run.storyHunt : null;
}

// Follow the same room tour as automatic movement, including the rooms
// crossed en route to an elite. The boss door stays last.
function tour(deps, run, map) {
    const full = deps.actExplorationProgress.runMode(run) === 'full';
    const targets = run.packs.filter(p => !p.objectId && p.stage === null && p.aliveIds.length &&
        (full || (p.eliteIds.length && !p.roomId.startsWith('bonus-'))));
    const rest = new Set(targets.map(p => map.rooms.findIndex(r => r.id === p.roomId)));
    const end = map.rooms.findIndex(r => r.role === 'boss');
    const here = deps.actExplorationDoors.room(run)?.index;
    if (end < 0 || rest.has(-1) || map.rooms[here]?.role !== 'entry') return null;
    return walkTour(deps.actExplorationRooms, map, here, end, rest);
}

function walkTour(rooms, map, here, end, rest) {
    const route = new Map();
    for (let i = 0; here !== end && i < map.rooms.length ** 2; i++) {
        rest.delete(here);
        const next = rest.size ? rooms.tourNext(map, here, [...rest], end) : end;
        const door = map.hops[here][next];
        if (!door || (door.to === end && rest.size)) return null;
        here = door.to;
        const id = map.rooms[here].id;
        if (!route.has(id)) route.set(id, door);
    }
    return here === end ? route : null;
}

export function splitHunt(deps, replay, calibration, plan, run) {
    if (calibration.deathRate || calibration.packs.boss?.full !== 1 || !plan.bossDown) return null;
    if (replay.elapsedMs - replay.processedMs < calibration.cycleMs * deps.rules.timeScale[1]) return null;
    const map = deps.actExplorationDoors.stageMap(run);
    const route = map && tour(deps, run, map);
    if (!route || !calibration.killedHp) return null;
    const hunt = run.storyHunt;
    const record = run.packs.find(p => p.key === hunt.record)?.roomId;
    const rooms = [...route.keys()];
    const at = rooms.indexOf(hunt.room);
    // Outside the route the pack stays alive and earns nothing. The recording
    // room matters only when visited before the birth encounter.
    const fights = rooms.filter((id, i) => i === at || (i < at && id === record));
    return { run, route, fights, hunt, plan, calibration, hp: 0, started: replay.processedMs, room: null, duration: replay.elapsedMs };
}

export function advanceHuntRoom(split, replay, state, deps) {
    const { run, room, calibration } = split;
    if (state.actExploration !== run || run.status !== 'active') return 'stop';
    if (replay.processedMs - split.started >= calibration.cycleMs * deps.rules.timeScale[1]) return 'stop';
    if (deps.actExplorationDoors.room(run)?.id !== room) return 'stop';
    if (run.packs.some(p => p.roomId === room && p.aliveIds.length) || deps.actExplorationDoors.fightingHere(run)) return 'fight';
    if (room === split.hunt.room && !split.hunt.paid) return 'stop';
    return 'resume';
}
