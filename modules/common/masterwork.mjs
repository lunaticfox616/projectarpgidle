/** Only a newly rolled or explicitly nominated numeric line can receive one golden finish. */
export const masterwork = {
    eligible(stat) {
        return !!stat && stat.val > 0 && !stat.fixedValue && !stat.isMasterwork
            && !(stat.extraStats?.length) && !['fossilGemPulse','fossilSupportLink'].includes(stat.id);
    },
    roll(stat, random = Math.random) {
        if (!this.eligible(stat) || random() >= .05) return stat;
        // A high-tier golden line uses the same quality roll. No extra RNG step in a saved craft.
        const quality=random();
        if (stat.tier>=10 && Number.isFinite(stat.valMax) && stat.valMax>=stat.val && quality>=.95) {
            const val=Number((stat.valMax*1.3).toFixed(3));
            return {...stat,val,valMax:val,isMasterwork:true,isStarlit:true};
        }
        const factor=(115+Math.floor(quality*11))/100;
        const val=Number((stat.val*factor).toFixed(3));
        return {...stat,val,valMax:Math.max(stat.valMax ?? stat.val,val),isMasterwork:true};
    }
};
