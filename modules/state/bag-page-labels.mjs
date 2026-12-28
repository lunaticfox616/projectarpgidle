const pageColors = ['gold', 'green', 'blue', 'purple', 'red'];

/** Only page presentation is saved. Item identity and physical coordinates never depend on it. */
export function bagPageLabels(input, maxPages) {
    if (!Array.isArray(input)) return [];
    return input.slice(0, maxPages).map(entry => {
        if (!entry || typeof entry !== 'object') return null;
        const name = typeof entry.name === 'string'
            ? Array.from(entry.name.replace(/[\p{Cc}\p{Cf}<>]/gu, '').trim()).slice(0, 8).join('') : '';
        const color = pageColors.includes(entry.color) ? entry.color : 'gold';
        return name || color !== 'gold' ? { name, color } : null;
    });
}
