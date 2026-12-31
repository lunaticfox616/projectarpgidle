import { groundLootKind, equipmentPickupOptions, orderedFloorRows } from './exploration-ground-loot.mjs';

/** Deliver already rolled rewards. No DOM, logging, FX or event dispatch; callers consume notices in order.
 * The inventory/currency ports still belong to their existing owners. A caller must use the same active state as those ports.
 * Floor clocks remain in the existing exploration owner, never in a second instance here. */
class LootDelivery {
    constructor(deps) { this.deps = deps; }
    floorFor(state, enemy) {
        const run = this.deps.exploration.current(state);
        return run && !run.arrival && !run.completionApplied && run.status !== 'failed' && !state.isBackgroundCalculation
            && this.deps.hasGridCell(enemy) ? run : null;
    }
    /** Hold encounter payouts, except uniques/guaranteed drops which must survive a failed run. */
    holdEquipment(state, enemy, item, options, { highlight, guaranteed }) {
        if (guaranteed || item.rarity === 'unique') return false;
        return this.deps.floor.reserve({ gx: enemy.gx, gy: enemy.gy, item, highlight: !!highlight, guaranteed,
            filterOnPickup: !options?.ignoreFilter, ignoreAutoSalvage: !!options?.ignoreAutoSalvage }, state, enemy);
    }
    keepEquipment(state, enemy, item, options) {
        this.deps.normalizeItem(item);
        const highlight = this.deps.policy.highlight(item, state);
        const guaranteed = this.deps.isGuaranteedEquipmentPickup(item, options);
        // Gear the pickup filter turns away never reaches the floor or the boss hold (2026-11-25 사용자: 필터에 걸리면 줍거나 보이지 않게).
        // It takes the bag path below, which logs the filter miss.
        const floorable = this.deps.previewEquipmentPickup(item, options) !== 'filtered';
        if (floorable && this.holdEquipment(state, enemy, item, options, { highlight, guaranteed })) return { status: 'floor' };
        const run = floorable && this.floorFor(state, enemy);
        if (run) {
            const held = this.deps.floor.place(run, enemy, item, { highlight: !!highlight, guaranteed,
                filterOnPickup: !options?.ignoreFilter, ignoreAutoSalvage: !!options?.ignoreAutoSalvage });
            return { status: 'floor', celebrate: !held, highlight };
        }
        if (!this.deps.addItemToInventory(item, options)) return { status: null };
        return { status: 'kept', receipt: { item, itemKind: 'equipment', highlight } };
    }
    placeItem(state, enemy, kind, { item, overflow }) {
        if (this.deps.floor.reserve({ gx: enemy.gx, gy: enemy.gy, kind, item, overflow }, state, enemy)) return true;
        const run = this.floorFor(state, enemy);
        if (!run) return false;
        this.deps.floor.placeItem(run, enemy, kind, item, overflow);
        return true;
    }
    placeRune(state, enemy, gem) {
        if (this.deps.floor.reserve({ gx: enemy.gx, gy: enemy.gy, kind: 'rune', gem }, state, enemy)) return true;
        const run = this.floorFor(state, enemy);
        if (!run) return false;
        this.deps.floor.placeRune(run, enemy, gem);
        return true;
    }
    keepCurrency(state, enemy, key, amount) {
        const award = this.deps.resolveCurrencyAward(key, amount, 'drop');
        if (award.refused || award.gain <= 0) return { gain: 0, floor: false };
        if (this.deps.floor.reserve({ gx: enemy.gx, gy: enemy.gy, currency: award.key, count: award.gain }, state, enemy))
            return { gain: award.gain, floor: true };
        const run = this.floorFor(state, enemy);
        if (run) {
            this.deps.floor.placeCurrency(run, enemy, award.key, award.gain);
            return { gain: award.gain, floor: true };
        }
        this.deps.commitCurrencyGain(award.key, award.gain);
        return { gain: award.gain, floor: false, receipt: { currency: award.key, count: award.gain } };
    }
    awardCurrency(state, key, amount, source = 'reward') {
        const award = this.deps.resolveCurrencyAward(key, amount, source);
        if (award.refused || award.gain <= 0) return 0;
        if (!this.deps.floor.reserve({ gx: state.gridPlayer.gx, gy: state.gridPlayer.gy, currency: award.key, count: award.gain }, state))
            this.deps.commitCurrencyGain(award.key, award.gain);
        return award.gain;
    }
    /** Held and lying runes affect the next roll without granting skills before pickup. */
    reservedRuneState(state) {
        const held = this.deps.floor.encounterOwner(state)?.pendingLoot || [];
        const lying = this.deps.exploration.current(state)?.groundLoot || [];
        const waiting = [...held, ...lying].filter(row => row.kind === 'rune');
        if (!waiting.length) return state;
        const owner = { ...state, skills: [...state.skills], supports: [...state.supports],
            gemData: { ...state.gemData }, supportGemData: { ...state.supportGemData } };
        for (const row of waiting) Object.assign(owner, this.deps.gems.prepare(owner, [row.gem]));
        return owner;
    }
    receiveStump(state, row) {
        const { item, compost } = this.deps.stumpBox.receiveDrop(state, row.item);
        if (state.noti) state.noti.stump = true;
        return { ripened: compost ? compost.ripened : [], drop: item, compost };
    }
    receiveRune(state, row) {
        this.deps.gems.grant(state, row.gem, row.gem.kind === 'support' ? this.deps.gems.resonanceCap(state, this.deps.getPlayerStats()) : 0);
        this.deps.statCache.invalidate();
        return { kind: row.gem.kind, gem: row.gem, deferred: true };
    }
    receiveYarn(state, id) {
        const result = this.deps.knitting.receive(state, id);
        if (!result) return null;
        this.deps.receipts.yarn(state, id);
        return result;
    }
    rollYarn(state, enemy, zone) {
        const id = this.deps.knitting.rollKill(state, zone, enemy);
        if (!id) return null;
        this.deps.knitting.markDrop(state, id);
        const home = this.deps.knitting.row(id).homes.some(key => this.deps.knitting.zoneKeys(zone).includes(key));
        return this.deps.floor.dropThread(state, enemy, id, home) ? null : id;
    }
    /** Resume only after presenting each notice: listeners may update state before the next reward. */
    *collect(state, rows, preferred = null) {
        const currencies = rows.filter(row => groundLootKind(row) === 'currency');
        currencies.forEach(row => this.deps.commitCurrencyGain(row.currency, row.count));
        const result = { items: [], fresh: [], targets: new Map(), collected: [...currencies], salvaged: [],
            currencies: currencies.map(row => ({ key: row.currency, count: row.count })) };
        const batch = orderedFloorRows(rows, this.deps.policy, state, preferred);
        // Capture length before dispatch. A listener may append rows during pickup.
        const length = batch.length;
        for (let index = 0; index < length; index++) {
            const row = batch[index];
            if (!row || groundLootKind(row) === 'currency') continue;
            const accepted = groundLootKind(row) === 'equipment'
                ? this.collectEquipment(state, row, result) : yield* this.receiveRow(state, row, result);
            if (accepted) result.collected.push(row);
        }
        if (result.collected.length || result.salvaged.length) yield { event: 'floor-loot-collected', detail: result };
        return result.items.length + currencies.length;
    }

    collectEquipment(state, row, result) {
        const { item } = row;
        const key = this.deps.getUniqueCodexKeyByItem(item);
        // Pickup registers the codex synchronously. The next copy sees the result of this attempt.
        const undiscovered = key && !state.uniqueCodex?.[key];
        // Registering a hunted unique removes the target. Capture its mark before committing.
        const target = item.rarity === 'unique' && this.deps.policy.targetTone(item, state);
        const outcome = { salvaged: false };
        if (!this.deps.addItemToInventory(item, equipmentPickupOptions(row), outcome)) {
            if (outcome.salvaged) result.salvaged.push(row);
            return false;
        }
        if (target) result.targets.set(item.id, target);
        result.items.push(item);
        if (undiscovered && state.uniqueCodex?.[key]) result.fresh.push(item.id);
        return true;
    }
    *receiveRow(state, row, result) {
        const kind = groundLootKind(row);
        if (kind === 'core') {
            if (!this.deps.coreItems.keep(row.item, state)) return false;
            yield { event: 'core-item-received', detail: row.item };
        } else if (kind === 'talisman') {
            yield { action: 'talisman', detail: this.deps.talismans.receiveWild(state, { talisman: row.item, overflow: row.overflow }) };
        } else if (kind === 'leaf') {
            // Atlas still owns leaf acquisition and its notification; do not duplicate that implementation here.
            yield { action: 'leaf', detail: row.leaf };
        } else return yield* this.receiveNamedRow(state, row, kind, result);
        return true;
    }
    *receiveNamedRow(state, row, kind, result) {
        if (kind === 'jewel') {
            const detail = this.deps.receiveJewelDrop(row.item);
            if (!detail.stored && !detail.inventoryFull && detail.shardGain !== undefined) result.salvaged.push(row);
            yield { event: 'jewel-drop-received', detail };
            return detail.stored;
        }
        else if (kind === 'stump') yield { event: 'stump-box-changed', detail: this.receiveStump(state, row) };
        else if (kind === 'rune') yield { event: 'gem-loot-received', detail: this.receiveRune(state, row) };
        else if (kind === 'yarn') yield { action: 'yarn', detail: row.yarn };
        else return false;
        return true;
    }
}

export const createLootDelivery = deps => new LootDelivery(deps);
