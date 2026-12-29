/** The live screen can be put to sleep several times by the OS during one hunt.
 * Only the foreground spans count in full. Never trust a duration longer than its save interval. */
export function visibleRestMs(rest, start, now) {
    if (!rest || !start || now <= start) return 0;
    const current = rest.visibleSince ? Math.max(0, now - rest.visibleSince) : 0;
    return Math.min(now - start, rest.visibleMs + current);
}

export function savedRestMs(meta, now) {
    const ms = meta.visibleRestMs;
    if (!Number.isSafeInteger(ms) || ms <= 0 || !Number.isSafeInteger(meta.lastModifiedAt)) return 0;
    return ms <= Math.min(now, meta.lastModifiedAt) - meta.playedUntil ? ms : 0;
}
