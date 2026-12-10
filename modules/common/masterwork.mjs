/** Only a newly rolled or explicitly nominated numeric line can receive one golden finish. */
export const masterwork = {
    eligible(stat) {
        return !!stat && stat.val > 0 && !stat.fixedValue && !stat.isMasterwork
            && !(stat.extraStats?.length) && !['fossilGemPulse','fossilSupportLink'].includes(stat.id);
    },
    roll(stat, random = Math.random) {
        if (!this.eligible(stat) || random() >= .05) return stat;
        const factor = (115 + Math.floor(random() * 11)) / 100;
        const val = Number((stat.val * factor).toFixed(3));
        return { ...stat, val, valMax: Math.max(stat.valMax ?? stat.val, val), isMasterwork: true };
    }
};
