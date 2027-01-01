// Ordered combat stages. c is cast-local; h is contact-local; dependencies are explicit at the classic boundary.

export function finishAttackRecovery(c) {
    c.instantLeechRecovered = c.deps.applyPlayerHitLeech(c.pStats, c.totalLeechableDamage, c.totalChaosDamage);
    recoverAttackCriticalShield(c);
    c.firstResolvedSkillHit = !c.isStageReplay || Number(c.options.stageIndex) === 0;
    if (c.firstResolvedSkillHit && c.isCrit && c.hitSummary.totalDamage > 0) c.deps.advanceEnergyShieldRechargeOnCrit(c.pStats, c.deps.getCombatTime());
    if (c.owner.isBackgroundCalculation) return;
    c.hitLog = c.deps.getPlayerHitCombatLog(c.hitSummary, { skillName: c.skillName, swingElement: c.swingElement, isCrit: c.isCrit, isDotSkill: c.isDotSkill, targets: c.targets, pStats: c.pStats, instantLeechRecovered: c.instantLeechRecovered });
}

function recoverAttackCriticalShield(c) {
    const {uniqueEsRecoverOnCritPct,energyShield}=c.pStats;
    if (!c.isStageReplay && c.isCrit && uniqueEsRecoverOnCritPct > 0 && energyShield > 0) {
        const recover = Math.max(1, Math.floor(energyShield * (uniqueEsRecoverOnCritPct / 100)));
        const previous=c.owner.playerEnergyShield || 0;
        c.owner.playerEnergyShield = Math.min(c.deps.getPlayerEnergyShieldRecoveryCap(c.pStats), Math.max(0, previous + recover));
        if (c.owner.playerEnergyShield>previous && !c.owner.isBackgroundCalculation)
            c.deps.addBattleFx('relicPulse',{relic:'twilight',duration:270});
    }
}
