export function getEnemyOutlineStyle(enemy, palette) {
    // 보스 변이체(js/boss-variants.js)는 그 변이의 색 테.
    if (enemy.isBoss) return enemy.variantOutline ? { ...palette.boss, color: enemy.variantOutline } : palette.boss;
    if (enemy.huntTraits) {
        const color = huntOutline(enemy);
        if (color) return { ...palette.elite, color };
    }
    // 잿불 터 무리(data/atlas.js encounters outline): 일반 몬스터의 테를 잿불 색으로. 정예는 특성 색을 지킨다.
    if (!enemy.isElite) return enemy.encounterOutline ? { ...palette.enemy, color: enemy.encounterOutline } : palette.enemy;
    const color = enemy.traitOutlineColor || (enemy.trait && enemy.trait.outlineColor) || palette.elite.color;
    return { ...palette.elite, color };
}

function huntOutline(enemy) {
    const traits = enemy.huntTraits;
    if (enemy.energyShield > 0 && traits.includes('ward')) return '#55bbff';
    if (enemy.hp <= enemy.maxHp / 2 && traits.includes('frenzy')) return '#ff6745';
    if (traits.includes('fleet')) return '#66ecd3';
    if (traits.includes('renewal')) return '#a8df71';
    if (traits.includes('colossus')) return '#e59c55';
}
