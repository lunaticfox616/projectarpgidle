// A single record is the old save shape and remains the mask's single stolen trait.
// The belt owns independently expiring records. ExpiresAt is on the combat clock (ms).
export function liveStolenTraits(owner, now) {
    const value = owner.uniqueEliteTraitBuff;
    if (!value) return null;
    if (!Array.isArray(value)) return value.trait && value.expiresAt > now ? [value] : null;
    if (!owner.equipment?.['허리띠']?.uniqueEffectParams?.collect) return null;
    const live = value.filter(row => row?.trait && Number.isFinite(row.expiresAt) && row.expiresAt > now);
    return live.length ? live : null;
}
