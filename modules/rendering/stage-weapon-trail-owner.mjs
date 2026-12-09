/** Starter melee swings follow the equipped weapon. Named rune swings belong to the skill renderer. */
export const usesHeldWeaponTrail = (name, skill) => !name || name === '기본 공격'
    || skill?.basicSkill?.family === 'greatsword' || skill?.basicSkill?.family === 'censer';
