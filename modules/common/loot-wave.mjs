// Only rewards rolled on the same clock tick share a wave. Allocation order stays untouched.
// Recompute the offsets at group boundaries, never once per rendered frame.
export class LootWave {
    constructor(now, timing, floor = []) {
        this.now = now;
        this.timing = timing;
        this.floor = floor;
        /** @type {Set<number> | undefined} */
        this.reserved = undefined;
        this.order = [];
        this.width = 1;
        this.best = -1;
    }

    groupSize(count) {
        return count < 5 ? 1 : count < 10 ? 2 : count < 16 ? 3 : Math.max(4, 2 ** Math.ceil(Math.log2(count / 12)));
    }

    add(row, priority) {
        const count = this.order.length + 1;
        const width = this.groupSize(count);
        const next = { row, priority };
        this.order.push(next);
        if (priority > (this.order[this.best]?.priority ?? 0)) {
            if (this.best >= 0) this.place(this.best);
            this.best = count - 1;
        }
        const regroup = this.width !== width;
        this.width = width;
        if (regroup) {
            for (let index = 0; index < count; index++) this.place(index);
        } else this.place(count - 1);
        // Reserve the last beat for one prize. Swap only the clocks, never the loot or the pickup order.
        if (width > 1 && this.best >= 0) this.finale();
        return next;
    }

    place(index) {
        const width = this.width;
        const step = width > 3 ? 102 : this.timing.gapMs;
        const offset = Math.floor(index / width) * step + (index % width) * (width > 3 ? 40 : 60) / width;
        this.stamp(this.order[index], offset);
    }

    stamp(entry, offset) {
        let at = this.now + offset;
        // Cell, currency and launch time form a save key. A second burst can overlap an earlier one.
        if (entry.row.currency) {
            this.reserved ??= new Set(this.floor.filter(row => row.currency && row.dropAt >= this.now).map(row => row.dropAt));
            if (entry.slot !== undefined) this.reserved.delete(entry.slot);
            while (this.reserved.has(at)) at++;
            this.reserved.add(at);
            entry.slot = at;
        }
        entry.row.dropAt = at;
        if (entry.event) entry.event.landAt = entry.row.dropAt + this.timing.flightMs + this.timing.flightSpreadMs;
    }

    finale() {
        const end = this.order.length - 1;
        const best = this.order[this.best];
        this.order[this.best] = this.order[end];
        this.place(this.best);
        this.order[end] = best;
        this.best = end;
        this.stamp(best, this.order[end - 1].row.dropAt - this.now + 134);
    }
}
