const weights = {overdrive:0,gear:10,thread:20,gold:30,discovery:40,challenge:45,complete:50,target:60,starlit:70};
function sameFind(row, kind, name) {
    if (kind === 'overdrive') return row.kind === kind;
    if (row.name !== name) return false;
    if (kind === 'thread' || kind === 'complete') return row.kind === 'thread' || row.kind === 'complete';
    return row.kind === kind || (kind !== 'gold' && ['gear','discovery','target'].includes(row.kind));
}
/** Display receipts only. Coalesce identical finds and keep the three most valuable entries. */
export const highlights = {
    gear(state,item,first) {
        if (first) return this.record(state,'discovery',item.name);
        if (item.rarity === 'unique' || (item.rarity === 'rare' && item.itemTier >= 15)) this.record(state,'gear',item.name,item.rarity === 'unique' ? 9 : 5);
    },
    craft(state,item,before) {
        const gold=item.stats.find(row=>row.isMasterwork && !before.includes(row));
        if (gold) this.record(state,gold.isStarlit?'starlit':'gold',item.name);
    },
    record(state,kind,name,grade=0) {
        if (!Object.hasOwn(weights,kind) || typeof name !== 'string' || !name) return;
        const rows = state.sessionHighlights ??= [];
        const score = weights[kind] + Math.min(9,Math.max(0,grade));
        const index = rows.findIndex(row => sameFind(row,kind,name));
        if (index < 0) rows.push({kind,name,score});
        else if (score > rows[index].score) rows[index] = {kind,name,score};
        else return;
        rows.sort((a,b)=>b.score-a.score);
        if (rows.length>3) rows.length=3;
    },
    restore(raw) {
        if (!Array.isArray(raw)) return [];
        const state = { sessionHighlights: [] };
        for (const row of raw.slice(0,3)) {
            if (typeof row?.kind !== 'string' || typeof row.name !== 'string' || row.name.length > 120 || !Number.isFinite(row.score)) continue;
            this.record(state,row.kind,row.name,Math.max(0,Math.floor(row.score)) % 10);
        }
        return state.sessionHighlights;
    }
};
