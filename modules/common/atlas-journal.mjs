// An era reset clears combat counters and offerings. A chapter earned on the chart survives it.
export function chartBossRecorded(id, kills, entries) {
    return (Number.isSafeInteger(kills?.[id]) && kills[id] > 0)
        || (Array.isArray(entries) && entries.includes('atlas_chapter_' + id));
}

export function pendingChartBosses(bosses, owner) {
    return bosses.filter(row => !chartBossRecorded(row.id, owner.atlas.endgame.kills, owner.journalEntries));
}

export function chartChapters(bosses, kills, entries) {
    const pages = bosses.filter(({ id }) => chartBossRecorded(id, kills, entries))
        .map(({ id }) => 'atlas_chapter_' + id);
    if (pages.length && pages.length === bosses.length) pages.push('atlas_chapter_ending');
    return pages;
}
