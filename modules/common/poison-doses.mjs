/** Each dose is an ordinary saved ailment row with its own source and remaining seconds. */
export function addPoisonDose(rows, dose, cap) {
    let oldest = -1, count = 0;
    for (let i = 0; i < rows.length; i++) {
        const other = rows[i];
        if (other.type !== 'poison' || !(other.time > 0)) continue;
        if (dose.refreshGroup && other.refreshGroup === dose.refreshGroup) {
            other.time = dose.time;
            other.duration = dose.duration ?? dose.time;
            return;
        }
        if (oldest < 0 || other.time < rows[oldest].time) oldest = i;
        count++;
    }
    if (count >= cap) rows.splice(oldest, 1);
    rows.push(dose);
}

/** Keep fractional damage until the next tick, including the last partial interval. */
export function takeWholeDotDamage(row, amount) {
    const prior = row.dotRemainder;
    const accrued = Math.max(0, amount) + (Number.isFinite(prior) && prior > 0 && prior < 1 ? prior : 0);
    const whole = Math.floor(accrued + 1e-9);
    row.dotRemainder = Math.max(0, accrued - whole);
    return whole;
}
