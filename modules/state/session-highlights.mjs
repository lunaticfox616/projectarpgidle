const weights = {thread:10,gear:20,gold:30,overdrive:40};
/** Display receipts only. Coalesce identical finds and keep the three most valuable entries. */
export const highlights = {
    gear(state,item) {
        if (item.rarity === 'unique' || (item.rarity === 'rare' && item.itemTier >= 15)) this.record(state,'gear',item.name,item.rarity === 'unique' ? 9 : 5);
    },
    craft(state,item,before) {
        if (item.stats.some(row=>row.isMasterwork && !before.includes(row))) this.record(state,'gold',item.name);
    },
    record(state,kind,name,grade=0) {
        if (!Object.hasOwn(weights,kind) || typeof name !== 'string' || !name) return;
        const rows = state.sessionHighlights ??= [];
        const score = weights[kind] + Math.min(9,Math.max(0,grade));
        const previous = rows.find(row=>row.kind===kind && row.name===name);
        if (previous) previous.score=Math.max(previous.score,score);
        else rows.push({kind,name,score});
        rows.sort((a,b)=>b.score-a.score);
        if (rows.length>3) rows.length=3;
    },
    restore(raw) {
        if (!Array.isArray(raw)) return [];
        return raw.slice(0,3).filter(row=>row && Object.hasOwn(weights,row.kind) && typeof row.name==='string'
            && row.name.length>0 && row.name.length<=120 && Number.isFinite(row.score))
            .map(({kind,name,score})=>({kind,name,score:Math.min(weights[kind]+9,Math.max(weights[kind],score))}));
    }
};
