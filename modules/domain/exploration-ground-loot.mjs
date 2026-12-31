import { LootWave } from '../common/loot-wave.mjs';
import { isSacredRelic } from '../data/sacred-relics.mjs';
import { craftBeamColors } from '../data/loot-beams.mjs';

const distance = (a, b) => Math.max(Math.abs(a.gx - b.gx), Math.abs(a.gy - b.gy));
const cellOf = row => `${row.gx},${row.gy}`;
const rows = run => run && Array.isArray(run.groundLoot) ? run.groundLoot : [];
const floor = run => Array.isArray(run.groundLoot) ? run.groundLoot : (run.groundLoot = []);
export const groundLootKind = row => row.kind || (typeof row.currency === 'string' ? 'currency' : 'equipment');
const ENCOUNTER_ZONES = ['colony_run', 'grand_breach_run'];
const encounterRecord = (state, zoneId) => zoneId === 'colony_run' ? state.colony : zoneId === 'grand_breach_run' ? state.voidRift?.grandRun : null;
const validEncounterCell = cell => Number.isSafeInteger(cell?.gx) && cell.gx >= 0 && Number.isSafeInteger(cell?.gy) && cell.gy >= 0;
const inventoryItem = row => row?.item && !['talisman','stump'].includes(row.kind);

// Old starter gems remain exact attack-rune rewards when a save is restored.
const retireStarterGemRow = row => !row || row.kind !== 'gem' ? row
    : { gx: row.gx, gy: row.gy, kind: 'rune', gem: { kind: 'attack', name: row.gem, awakened: false } };

/** Cells exactly reach steps away, in the original row-first order. */
function ringCells(cell, reach) {
    const out = [];
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === reach) out.push({ gx: cell.gx + dx, gy: cell.gy + dy });
    }
    return out;
}

function* nearbyCells(cell) {
    for (let reach=1;reach<=4;reach++) yield* ringCells(cell,reach);
}

function roomForDrop(map,cell,rooms) {
    if (map.owner) return rooms.roomAt(map,cell);
    return map.rooms?.find(room=>Math.abs(cell.gx-room.gx)<=room.radiusX && Math.abs(cell.gy-room.gy)<=room.radiusY);
}

function partOfBossFight(pack,cache) {
    if (cache.bellKeys) return cache.bellKeys.includes(pack.key);
    return pack.roomId===cache.roomId && (pack.key===cache.packKey || pack.stage!==null || pack.invader);
}

/** The held boss loot takes a drop only from an enemy whose pack is in that fight. Other rooms' drops and drops with no enemy stay on the floor. */
function heldByBossFight(run,source) {
    const cache=run.bossLoot, key=source?.explorationPack;
    const pack=cache && key ? run.packs.find(row=>row.key===key) : null;
    return !!pack && partOfBossFight(pack,cache);
}

function underDoorSeal(map, cell) {
    return map.doors.some(door => {
        const dx = Math.abs(cell.gx - door.cell.gx), dy = cell.gy - door.cell.gy;
        if (door.side === 'north') return dx <= 2 && dy <= 1;
        if (door.side === 'south') return dx <= 2 && dy >= -7;
        return dx <= 1 && dy >= -7 && dy <= 1;
    });
}

/** Save validation maps the rune validator's exception into the floor validator's boolean contract. */
function validRune(row, rewards) {
    if (row.item) return false;
    try { rewards.validateGem(row.gem); return true; }
    catch { return false; }
}

function validators(deps) {
    return {
        equipment: row => typeof row.highlight === 'boolean' && typeof row.guaranteed === 'boolean'
            && (row.filterOnPickup === undefined || typeof row.filterOnPickup === 'boolean')
            && (row.ignoreAutoSalvage === undefined || typeof row.ignoreAutoSalvage === 'boolean') && deps.loot.validEquipment(row.item),
        currency: row => (deps.loot.isCurrency(row.currency) || row.currency === 'condensedSkyPower')
            && Number.isSafeInteger(row.count) && row.count > 0 && !row.item,
        jewel: row => deps.loot.validJewel(row.item),
        core: row => deps.loot.validCore(row.item),
        talisman: row => !!deps.talismans.normalizeTalisman(row.item) && deps.loot.isCurrency(row.overflow),
        stump: row => deps.stumpBox.validDrop(row.item),
        leaf: row => deps.memoryLeaves.validId(row.leaf) && !row.item,
        yarn: row => deps.knitting.validId(row.yarn) && !row.item,
        rune: row => validRune(row, deps.gems)
    };
}

/** A floor equipment row's pickup options: the filter and auto-salvage it dropped under, and its guaranteed keep. */
export const equipmentPickupOptions = row => ({ ignoreFilter: !row.filterOnPickup, ignoreAutoSalvage: !!row.ignoreAutoSalvage, guaranteedKeep: row.guaranteed });

// Only gear and jewels compete for bag space. Keep the order of every other award and of equal ranks.
export function orderedFloorRows(batch, policy, state, preferred = null) {
    const usesBag = row => groundLootKind(row) === 'equipment' || row.kind === 'jewel';
    const bag = batch.filter(usesBag);
    if (bag.length < 2) return batch;
    const ranked = bag.map(row => ({ row, rank: row === preferred ? Infinity : policy.floorPriority(row, state) }));
    ranked.sort((a, b) => b.rank - a.rank);
    let index = 0;
    return batch.map(row => usesBag(row) ? ranked[index++].row : row);
}

/** Restore-only settlement uses the supplied state, never the live wallet or its UI. Gear and jewels take the live pickup's
 * filter, auto-salvage and bag rules for that state (deps.restoredPickup); a restore never puts gear on. */
function restoredRewards(deps) {
    return {
        equipment: (state, row) => {
            if (deps.restoredPickup.equipment(state, row.item, { ...equipmentPickupOptions(row), skipAutoEquip: true }) && state.noti) state.noti.items = true;
        },
        currency: (state, row) => {
            if (row.currency === 'condensedSkyPower') state.skyTower.condensedPower = (state.skyTower.condensedPower || 0) + row.count;
            else state.currencies[row.currency] = (state.currencies[row.currency] || 0) + row.count;
        },
        jewel: (state, row) => { deps.restoredPickup.jewel(state, row.item); },
        core: (state, row) => { deps.coreItems.keep(row.item, state); },
        talisman: (state, row) => { deps.talismans.receiveWild(state, { talisman: row.item, overflow: row.overflow }); },
        stump: (state, row) => { deps.stumpBox.receiveDrop(state, row.item); },
        leaf: (state, row) => { deps.memoryLeaves.receive(state, row.leaf); },
        yarn: (state, row) => { deps.knitting.receive(state, row.yarn); },
        rune: (state, row) => { deps.gems.grant(state, row.gem, 0); }
    };
}

/** Each floor row carries its launch time on the saved combat clock. Pre-clock saves are already landed.
 * Mutating methods receive their state explicitly. UI pickup/FX remain with the caller. */
class ExplorationGroundLoot {
    constructor(deps) {
        this.deps = deps;
        this.waves = new WeakMap();
        this.origins = new WeakMap();
        this.validKind = validators(deps);
        this.settleRow = restoredRewards(deps);
    }
    prizeRank(row, state) {
        if (isSacredRelic(row.item)) return 5;
        const kind = groundLootKind(row);
        if ((kind === 'equipment' || kind === 'jewel') && this.deps.policy.targetTone(row.item, state)) return 4;
        if (this.hasThreadBeam(row)) return 2;
        const moments = this.deps.moments;
        const tier = row.currency ? moments.ofCurrency(row.currency) : moments.ofItem(row.item, kind);
        return Math.max(moments.rank(tier), Object.hasOwn(craftBeamColors, row.currency) ? 2 : 0);
    }
    schedule(state, run, row, origin) {
        const now = this.deps.now();
        if (state.isBackgroundCalculation) { row.dropAt = now; return; }
        if (validEncounterCell(origin)) this.origins.set(row, {gx:origin.gx, gy:origin.gy});
        let wave = this.waves.get(run);
        if (wave?.now !== now) {
            wave = new LootWave(now, this.deps.timing, rows(run));
            this.waves.set(run, wave);
        }
        const entry = wave.add(row, this.prizeRank(row, state));
        if (row.kind === 'yarn') entry.event = this.threadDropEvent(state,run,row);
    }
    landed(row, now) { return row.dropAt===undefined || now-row.dropAt>=this.deps.timing.readyMs; }
    touchedDown(row, now) { return row.dropAt===undefined || now-row.dropAt>=this.deps.timing.flightMs+this.deps.timing.flightSpreadMs; }
    clearOfDoors(run, cell) {
        const { maps, rooms, doors } = this.deps;
        const map = doors.stageMap(run), room = map ? rooms.roomAt(map, cell) : null;
        if (!room || !underDoorSeal(map, cell)) return cell;
        const free = next => rooms.roomAt(map, next) === room && maps.walkable(map, next) && !underDoorSeal(map, next);
        for (let reach = 1; reach <= 4; reach++) {
            const found = ringCells(cell, reach).find(free);
            if (found) return found;
        }
        return cell;
    }
    /** @returns {boolean} whether the boss fight holds the row instead of the floor. source: the dropping enemy, if any. */
    lay(state, run, row, source) {
        this.recordDrop(state, row);
        return this.storeRow(run,row,source,state);
    }
    /** A drop enters the map's receipt when it is produced, held or not: every held row is paid at the release or the departure. */
    recordDrop(state, row) {
        if (row.currency) this.deps.receipts.currency(state, row.currency, row.count);
        else this.deps.receipts.floorRow(state, row);
    }
    storeRow(run,row,source,state) {
        if (heldByBossFight(run,source)) { run.bossLoot.pendingLoot.push(row); return true; }
        Object.assign(row,this.clearOfDoors(run,row));
        this.schedule(state,run,row,source?.lootOrigin || source);
        if (row.currency) this.addCurrencyLot(run,row);
        else floor(run).push(row);
        return false;
    }
    /** Foreground drops in arenas without an exploration map use the same floor and pickup clock. */
    viewFloor(state) {
        const run = this.deps.exploration.current(state);
        if (run && !run.arrival && !run.completionApplied && run.status !== 'failed') return run;
        const field = state.knitting?.fieldDrops;
        return field && field.zoneId === state.currentZoneId ? field : run;
    }
    dropCollectible(state, source, reward) {
        const cell = validEncounterCell(source) ? source : (state.gridPlayer ?? this.deps.playerSpawn);
        const row = {...reward, gx:cell.gx, gy:cell.gy};
        if (this.reserve(state,row,source)) return true;
        if (state.isBackgroundCalculation) return false;
        const active = this.deps.exploration.current(state);
        if (active && !active.arrival && !active.completionApplied && active.status !== 'failed') {
            this.lay(state,active,row,source);
            return true;
        }
        this.placeOnField(state,row);
        return true;
    }
    placeOnField(state,row) {
        const field = state.knitting.fieldDrops ??= {zoneId:state.currentZoneId,groundLoot:[]};
        this.anchorField(state,field);
        this.schedule(state,field,row,row);
        field.groundLoot.push(row);
    }
    anchorField(state,field) {
        if (field.zoneId === state.currentZoneId) return;
        const at = state.gridPlayer ?? this.deps.playerSpawn;
        for (const row of field.groundLoot) Object.assign(row,{gx:at.gx,gy:at.gy});
        field.zoneId = state.currentZoneId;
        if (field.lootEvents) field.lootEvents.length = 0;
    }
    advanceField(state) {
        const field = state.knitting.fieldDrops;
        if (!validEncounterCell(state.gridPlayer)) return [];
        if (!this.waves.has(field)) this.restoreClock(field,this.deps.now());
        this.anchorField(state,field);
        const active = this.viewFloor(state);
        if (active && active !== field && !active.arrival && !active.completionApplied && active.status !== 'failed') {
            for (const row of field.groundLoot) this.lay(state,active,{...row,gx:state.gridPlayer.gx,gy:state.gridPlayer.gy});
            delete state.knitting.fieldDrops;
            return [];
        }
        const taken = this.takeNear(field,state.gridPlayer,this.deps.now(),0);
        if (!field.groundLoot.length) delete state.knitting.fieldDrops;
        return taken;
    }
    hasThreadBeam(row) {
        return row.kind === 'yarn' && (!!row.home || this.deps.knitting.row(row.yarn)?.grade >= 4);
    }
    threadDropEvent(state,run,row) {
        const thread = this.deps.knitting.row(row.yarn);
        if (!thread) return;
        const lying = floor(run).filter(other => other.yarn === row.yarn).length;
        if (!run.lootEvents) Object.defineProperty(run,'lootEvents',{value:[], configurable:true});
        if (run.lootEvents.length >= 24) run.lootEvents.shift();
        const event={kind:'thread',landAt:row.dropAt+this.deps.timing.flightMs+this.deps.timing.flightSpreadMs,threadId:row.yarn,tier:thread.grade,beam:this.hasThreadBeam(row),
            gx:row.gx,gy:row.gy,isSetCompleting:(state.knitting.counts[row.yarn] || 0) + lying + 1 === thread.set};
        run.lootEvents.push(event);
        return event;
    }
    addCurrencyLot(run,row) {
        const target=floor(run),now=this.deps.now();
        const same=target.filter(other=>other.currency===row.currency && other.gx===row.gx && other.gy===row.gy);
        const batch=same.find(other=>other.dropAt===row.dropAt);
        if (batch) {batch.count+=row.count;return;}
        // Keep a landed pile collectible while a later delivery to its tile is still in flight.
        const [settled,...rest]=same.filter(other=>this.landed(other,now));
        for (const earlier of rest) {settled.count+=earlier.count;target.splice(target.indexOf(earlier),1);}
        target.push(row);
    }
    /** cell: the dropping enemy (or a plain cell). The place methods report whether the boss fight held the row. */
    place(state, run, cell, item, { highlight = false, guaranteed = false, filterOnPickup=false, ignoreAutoSalvage=false } = {}) {
        return this.lay(state, run, { gx: cell.gx, gy: cell.gy, item, highlight: !!highlight, guaranteed: !!guaranteed,filterOnPickup,ignoreAutoSalvage }, cell);
    }
    placeItem(state, run, cell, kind, { item, overflow }) {
        return this.lay(state, run, kind === 'talisman' ? { gx: cell.gx, gy: cell.gy, kind, item, overflow } : { gx: cell.gx, gy: cell.gy, kind, item }, cell);
    }
    placeLeaf(state, run, cell, leaf) { return this.lay(state, run, { gx: cell.gx, gy: cell.gy, kind: 'leaf', leaf }, cell); }
    placeYarn(state, run, cell, yarn, home=false) { return this.lay(state, run, { gx: cell.gx, gy: cell.gy, kind: 'yarn', yarn, home }, cell); }
    placeRune(state, run, cell, gem) { return this.lay(state, run, { gx: cell.gx, gy: cell.gy, kind: 'rune', gem }, cell); }
    placeCurrency(state, run, at, currency, count) {
        return this.lay(state, run, {gx:at.gx,gy:at.gy,currency,count}, at);
    }
    take(run, test) {
        const taken = rows(run).filter(test);
        if (taken.length) {
            const removed = new Set(taken);
            run.groundLoot = rows(run).filter(row => !removed.has(row));
            if (!run.groundLoot.length) this.waves.delete(run);
        }
        return taken;
    }
    takeNear(run, cell, now, range) {
        return this.take(run, row => distance(row, cell) <= range && this.landed(row, now));
    }
    takeAt(run, cell) {
        const now=this.deps.now();
        return this.take(run, row => row.gx === cell.gx && row.gy === cell.gy && this.touchedDown(row,now));
    }
    takeAll(run) { return this.take(run, () => true); }
    nearest(run, from, now) {
        const busy = new Set(now === undefined ? [] : rows(run).filter(row => !this.landed(row, now)).map(cellOf));
        let best = null;
        for (const row of rows(run)) {
            if (busy.has(cellOf(row))) continue;
            if (!best || distance(row, from) < distance(best, from)) best = row;
        }
        return best;
    }
    falling(run, now) { return rows(run).some(row => !this.landed(row, now)); }
    inAir(run, now) { return rows(run).filter(row => row.dropAt <= now && !this.touchedDown(row, now)); }
    piles(run, now) {
        const byCell = new Map();
        for (const row of rows(run)) {
            if (now !== undefined && !this.touchedDown(row, now)) continue;
            const key = cellOf(row);
            if (!byCell.has(key)) byCell.set(key, { gx: row.gx, gy: row.gy, rows: [] });
            byCell.get(key).rows.push(row);
        }
        return [...byCell.values()];
    }
    encounterOwner(state, zoneId = state.currentZoneId) {
        const owner = encounterRecord(state, zoneId);
        if (owner?.inRun) return owner;
        const run=state.actExploration;
        return run?.zoneId===zoneId ? run.bossLoot || null : null;
    }
    /** The record that holds this payout, or null. An encounter owner holds every payout; the boss fight only its own drops. */
    holderOf(state, source) {
        const owner = this.encounterOwner(state), run = state.actExploration;
        return owner && owner===run?.bossLoot && !heldByBossFight(run,source) ? null : owner;
    }
    /** source: the dropping enemy, if any. */
    reserve(state, row, source) {
        const owner = this.holderOf(state, source);
        if (!owner) return false;
        const held = row && groundLootKind(row) === 'equipment' ? { highlight: false, guaranteed: false, ...row } : row;
        if (!this.validPendingRow(held)) throw Error('잘못된 원정 보류 전리품');
        if (owner===state.actExploration?.bossLoot) this.recordDrop(state, held);
        if (!Array.isArray(owner.pendingLoot)) owner.pendingLoot = [];
        owner.pendingLoot.push({ ...held });
        return true;
    }
    encounterDropCells(state, run, cell, limit=Infinity) {
        if (!Number.isInteger(cell?.gx) || !Number.isInteger(cell?.gy)) return [];
        const { maps, rooms } = this.deps, map = maps.forRun(run);
        if (!map) return [];
        const room = roomForDrop(map,cell,rooms);
        const reachable = next => maps.walkable(map, next, true) && (!room || roomForDrop(map,next,rooms) === room)
            && (!state.gridPlayer || distance(next, state.gridPlayer) > 0) && (!map.doors || !underDoorSeal(map, next))
            && (!state.gridPlayer || maps.route(map, state.gridPlayer, next).length > 0);
        const cells=[];
        for (const next of nearbyCells(cell)) {
            if (!reachable(next)) continue;
            cells.push(next);
            if (cells.length>=limit) break;
        }
        return cells;
    }
    /** Loot already on the floor stays there; only the fight's own drops are held from here on. */
    beginBoss(run,pack,joining) {
        if (run.bossLoot || !pack) return;
        if (joining && !joining.some(enemy=>enemy.isBoss)) return;
        run.bossLoot={roomId:pack.roomId,packKey:pack.key,pendingLoot:[]};
    }
    finishBoss(state,run,cell) {
        const cache=run.bossLoot;
        if (!cache || run.packs.some(pack=>pack.aliveIds.length && partOfBossFight(pack,cache))) return;
        delete run.bossLoot;
        if (!cache.pendingLoot.length) return;
        const cells=state.isBackgroundCalculation ? [] : this.encounterDropCells(state,run,cell,Math.min(cache.pendingLoot.length,8));
        if (!cells.length) cells.push(this.clearOfDoors(run,state.gridPlayer));
        cache.pendingLoot.forEach((row,i)=>this.storeRow(run,{...row,...cells[i%cells.length]},cell,state));
    }
    /** Empty the buffer first. The returned rows need immediate live pickup, or burst requests only a visual.
     * The caller must finish that work before the next settlement; the domain never calls UI or replays rewards. */
    releaseEncounter(state, owner, cell) {
        const pending = Array.isArray(owner?.pendingLoot) ? owner.pendingLoot : [];
        const result = { count: 0, collect: [], burst: false };
        if (!owner) return result;
        owner.pendingLoot = [];
        if (!pending.length) return result;
        const zoneId = ENCOUNTER_ZONES.find(id => encounterRecord(state, id) === owner);
        if (zoneId !== state.currentZoneId) return result;
        const run = this.deps.exploration.current(state), cells = this.releaseCells(state, zoneId, run, cell);
        if (!cells.length) result.collect = this.carryCollectibles(state,pending,cell);
        else { this.layEncounterRows(state, run, pending, cells, cell); result.burst = true; }
        result.count = pending.length;
        return result;
    }
    carryCollectibles(state,pending,cell) {
        if (state.isBackgroundCalculation) return pending;
        const collect = [], at = validEncounterCell(cell) ? cell : (state.gridPlayer ?? this.deps.playerSpawn);
        for (const row of pending) {
            if (row.kind === 'yarn' || row.kind === 'leaf') this.placeOnField(state,{...row,gx:at.gx,gy:at.gy});
            else collect.push(row);
        }
        return collect;
    }
    releaseCells(state, zoneId, run, cell) {
        if (state.isBackgroundCalculation || run?.zoneId !== zoneId) return [];
        const at = validEncounterCell(cell) ? cell : (state.gridPlayer ?? this.deps.playerSpawn);
        const cells = this.encounterDropCells(state,run,at);
        return cells.length ? cells : [this.clearOfDoors(run,state.gridPlayer ?? at)];
    }
    layEncounterRows(state, run, pending, cells, origin) {
        pending.forEach((row, index) => {
            const at = cells[index % cells.length];
            this.lay(state, run, { ...row, ...at }, {lootOrigin:origin});
        });
    }
    dropEncounterBuffer(state, zoneId) {
        const owner = encounterRecord(state, zoneId);
        if (owner) { owner.pendingLoot = []; owner.lootPending = false; owner.bossLootCell = null; }
    }
    /** Live rewards return to the normal pickup boundary; restored states use restore-only storage rules. */
    discardEncounter(state, zoneId, live) {
        this.dropEncounterBuffer(state, zoneId);
        const run = state.actExploration;
        if (run?.zoneId !== zoneId) return [];
        const won = this.takeOnExit(run);
        if (live) return this.carryCollectibles(state,won,state.gridPlayer);
        this.restoreBatch(state, won);
        return [];
    }
    /** Consume fully. A stale live encounter's earned floor must settle before the next owner's validation. */
    *normalizeEncounter(state, live) {
        const activeFloor = state.actExploration?.zoneId === state.currentZoneId ? rows(state.actExploration) : [];
        const protectedRows=state.actExploration?.bossLoot?.pendingLoot || [];
        const ids = new Set([...activeFloor,...protectedRows].filter(inventoryItem).map(row=>row.item.id).filter(Number.isSafeInteger));
        for (const zoneId of ENCOUNTER_ZONES) {
            const owner = encounterRecord(state, zoneId);
            if (!owner) continue;
            if (!owner.inRun || state.currentZoneId !== zoneId) { yield this.discardEncounter(state, zoneId, live); continue; }
            this.normalizePendingLoot(owner, ids);
        }
    }
    normalizePendingLoot(owner, ids) {
        if (owner.pendingLoot === undefined) owner.pendingLoot = [];
        if (!Array.isArray(owner.pendingLoot)) throw Error('잘못된 원정 보류 전리품');
        owner.pendingLoot = owner.pendingLoot.map(retireStarterGemRow);
        for (const row of owner.pendingLoot) {
            if (!this.validPendingRow(row)) throw Error('잘못된 원정 보류 전리품');
            const id = inventoryItem(row) ? row.item.id : null;
            if (Number.isSafeInteger(id) && ids.has(id)) throw Error('중복된 원정 보류 아이템');
            if (Number.isSafeInteger(id)) ids.add(id);
        }
        owner.lootPending = !!owner.lootPending;
        owner.bossLootCell = validEncounterCell(owner.bossLootCell) ? owner.bossLootCell : null;
    }
    reservedItems(state) {
        const held = ENCOUNTER_ZONES.flatMap(id => encounterRecord(state, id)?.pendingLoot || []);
        const boss=state.actExploration?.bossLoot?.pendingLoot || [];
        return [...rows(state.actExploration), ...boss, ...held].filter(inventoryItem).map(row => row.item);
    }
    restoreBatch(state, batch) {
        for (const row of orderedFloorRows(batch, this.deps.policy, state)) this.settleRow[groundLootKind(row)](state, row);
    }
    settleOnLoad(state, run) {
        if (ENCOUNTER_ZONES.includes(run.zoneId)) this.dropEncounterBuffer(state, run.zoneId);
        this.restoreBatch(state, this.takeOnExit(run));
    }
    leaveFloor(state,run) {
        return this.carryCollectibles(state,this.takeOnExit(run),state.gridPlayer);
    }
    takeOnExit(run) {
        const all=rows(run).concat(run.bossLoot?.pendingLoot || []);
        delete run.bossLoot;
        run.groundLoot = [];
        this.waves.delete(run);
        return all;
    }
    validate(run,clock) {
        if (run.groundLoot === undefined) run.groundLoot = [];
        if (!Array.isArray(run.groundLoot)) throw Error('잘못된 탐험 바닥 아이템 저장');
        run.groundLoot = run.groundLoot.map(retireStarterGemRow);
        const map = this.deps.maps.forRun(run), ids = new Set();
        for (const row of run.groundLoot) {
            if (!this.validRow(map, row)) throw Error('잘못된 탐험 바닥 아이템 저장');
            if (['talisman', 'stump', 'leaf', 'yarn', 'rune'].includes(groundLootKind(row))) continue;
            const key = row.item ? `item:${row.item.id}` : `currency:${row.gx},${row.gy},${row.currency},${row.dropAt??''}`;
            if (ids.has(key)) throw Error('중복된 탐험 바닥 아이템 저장');
            ids.add(key);
        }
        this.restoreClock(run,clock);
        if (run.bossLoot) this.validateBoss(run,ids);
    }
    restoreClock(run,clock) {
        if (!Number.isFinite(clock)) return;
        for (const row of run.groundLoot) {
            if (row.dropAt===undefined) continue;
            if (!Number.isFinite(row.dropAt) || row.dropAt>clock+this.deps.timing.queueCapMs) delete row.dropAt;
        }
        this.waves.set(run,new LootWave(clock,this.deps.timing,run.groundLoot));
    }
    validateBoss(run,ids) {
        const cache=run.bossLoot;
        if (!run.packs.some(p=>partOfBossFight(p,cache)) || !Array.isArray(cache.pendingLoot))
            throw Error('잘못된 보스 전리품 저장');
        for (const row of cache.pendingLoot) {
            if (!this.validPendingRow(row)) throw Error('잘못된 보스 전리품');
            const key=inventoryItem(row) ? 'item:'+row.item.id : null;
            if (key && ids.has(key)) throw Error('중복된 보스 전리품');
            if (key) ids.add(key);
        }
    }
    validPendingRow(row) {
        const check = row && this.validKind[groundLootKind(row)];
        return !!check && check(row);
    }
    validRow(map, row) {
        if (!row || !Number.isInteger(row.gx) || !Number.isInteger(row.gy) || !this.deps.maps.walkable(map, row, true)) return false;
        const check = this.validKind[groundLootKind(row)];
        return !!check && check(row);
    }
}

export const createExplorationGroundLoot = deps => new ExplorationGroundLoot(deps);
