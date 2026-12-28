/** Only for a fresh hero or a pending loop choice, never for a mid-run appearance or class change. */
export function initializeHeroVitals(owner, stats, hpCap) {
    owner.playerHp = hpCap;
    owner.playerEnergyShield = stats.energyShield;
}
