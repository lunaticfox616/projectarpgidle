const FIELD_BEE_IDS = ['hive-worker', 'hive-drone'];
const FIELD_BEE_CHANCE = 0.08;

function canUseFieldBee(enemy, deps) {
    const look = deps.ACT_MONSTER_VISUAL_BY_ID[enemy.spriteVariantId];
    return look?.attack === 'melee' && !deps.getRootMonsterWeapon(enemy) && enemy.attackKind === 'melee'
        && !enemy.isElite && !enemy.isBoss && !enemy.monsterVisualSetId;
}

/** 액트 2~10의 보통 무리마다 한 번만 굴린다. 기존 사건과 같은 방식으로 첫 적 번호를 써서 난수열을 바꾸지 않는다. */
export function dressFieldBee(zone, key, enemies, deps) {
    if (zone.type !== 'act' || zone.id < 1 || zone.id > 9 || !enemies.length) return;
    const roll = (deps.hashSeed(`field-bee:${zone.id}:${key}:${enemies[0].id}`) % 10000) / 10000;
    if (roll >= FIELD_BEE_CHANCE) return;
    const enemy = enemies.find(candidate => canUseFieldBee(candidate, deps));
    if (!enemy) return;
    const bee = deps.getRealmMonsterVisualDefinitionById(FIELD_BEE_IDS[Number(roll >= FIELD_BEE_CHANCE / 2)]);
    Object.assign(enemy, { spriteVariantId: bee.id, baseMonsterName: bee.name, name: bee.name });
    deps.assignEnemyGridCombatProfile(enemy);
}
