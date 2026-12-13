/** Only the Echo dummy has a damage breakdown. Never count excess damage or shield absorption. */
export function addEchoDamage(rows, name, amount) {
    if (!Number.isFinite(amount) || amount <= 0 || typeof name !== 'string' || !name || name.length > 80) return;
    const match = rows.find(row => row[0] === name);
    if (match) match[1] += amount;
    else if (rows.length < 32) rows.push([name, amount]);
}

export function restoreEchoSources(raw) {
    const out = [];
    if (Array.isArray(raw)) {
        for (const pair of raw.slice(0, 32)) {
            if (Array.isArray(pair)) addEchoDamage(out, pair[0], pair[1]);
        }
    }
    return out;
}
