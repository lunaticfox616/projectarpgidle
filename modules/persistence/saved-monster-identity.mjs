import { resolveLegacyChaosRuler } from '../common/chaos-ruler.mjs';
import { RETIRED_WISP_MONSTER_SKINS, retiredWispReplacement } from '../data/wisp-monster-visuals.mjs';

const migrateMonsterSkins = (merged, replacements) => {
    const skins = merged.unlockedMonsterSkins;
    if (skins && typeof skins === 'object') Object.entries(replacements).forEach(([old, next]) => {
        if (skins[old]) skins[next] = true;
        delete skins[old];
    });
    merged.selectedMonsterSkin = replacements[merged.selectedMonsterSkin] || merged.selectedMonsterSkin;
};

/** 2026-10-02: 목재 몬스터 넷(수액 응집체 · 뿌리 거미 · 수액 흡충 · 목각 인형)의 그림을 내렸다. 모은 외형은 가장 닮은
 * 새 몬스터로(data/bosses.js RETIRED_WOOD_MONSTER_SKINS), 싸우던 적은 그 지역의 새 외형 · 이름으로 바꾸고 공격 방식을
 * 다시 정하게 한다(그림을 따른다, js/combat-grid.js). 두 번 불러와도 같다. */
export function migrateRetiredWoodMonsters(deps, merged) {
    migrateMonsterSkins(merged, deps.RETIRED_WOOD_MONSTER_SKINS);
    const zone = Number.isInteger(merged.currentZoneId) && merged.currentZoneId < deps.ACT_ZONE_COUNT ? deps.MAP_ZONES[merged.currentZoneId] : null;
    const packs = Array.isArray(merged.actExploration?.packs) ? merged.actExploration.packs : [];
    [merged.enemies, ...packs.map(pack => pack?.waiting)].filter(Array.isArray).flat().forEach(enemy => {
        retireWoodMonsterVisual(deps, enemy, zone);
        resetRedrawnRealmAttack(deps, enemy);
    });
}

/** 2026-10-13: 새 그림이 없던 영역 몬스터 열하나를 지웠다(data/bosses.js RETIRED_REALM_MONSTERS). 모은 외형은 대신하는 몬스터의 것이 되고,
 * 싸우던 적은 그 몬스터의 외형과 이름으로 바뀌어 공격 방식을 다시 정한다(그림을 따른다). 두 번 불러와도 같다. */
export function migrateRetiredRealmMonsters(deps, merged) {
    migrateMonsterSkins(merged, deps.RETIRED_REALM_MONSTERS);
    const packs = Array.isArray(merged.actExploration?.packs) ? merged.actExploration.packs : [];
    [merged.enemies, ...packs.map(pack => pack?.waiting)].filter(Array.isArray).flat().forEach(((...args) => retireRealmMonsterVisual(deps, ...args)));
}

function savedExplorationMonsters(merged) {
    const run = merged.actExploration;
    const packs = [run?.packs, run?.home?.main?.packs].filter(Array.isArray).flat();
    const waiting = packs.flatMap(pack => [pack?.waiting, pack?.reserve, pack?.task?.reinforcements]);
    return [merged.enemies, ...waiting].filter(Array.isArray).flat();
}

/** 외형만 은퇴한 위습은 싸우던 적과 대기 중인 무리의 전투 상태를 유지한 채 이름과 그림을 바꾼다. */
export const migrateRetiredWispMonsters = merged => {
    migrateMonsterSkins(merged, RETIRED_WISP_MONSTER_SKINS);
    savedExplorationMonsters(merged).forEach(enemy => {
        if (!enemy) return;
        for (const key of ['spriteVariantId', 'monsterVisualId']) {
            const replacement = retiredWispReplacement(enemy[key]);
            if (!replacement) continue;
            enemy[key] = replacement.id;
            if (enemy.baseMonsterName === replacement.formerName) enemy.baseMonsterName = replacement.name;
            if (typeof enemy.name === 'string') enemy.name = enemy.name.replace(replacement.formerName, replacement.name);
        }
    });
};

const retiredForestLooks = Object.freeze({
    'forest-creeperling': 'act1-ant',
    'forest-alpha-creeper': 'act5-ant',
    'forest-fungified-corpse': 'act3-ant',
    'forest-necrofungus': 'act3-slime',
    'forest-necrothallus': 'deacon-act6-ranged',
    'forest-birch-guardian': 'act7-husk-stag',
    'forest-birch-crown': 'act10-graft-beast',
    'forest-birch-spirit': 'act9-chorus-bulbs',
    'forest-hickory-guardian': 'act7-husk-stag',
    'forest-hickory-crown': 'act10-graft-beast',
    'forest-hickory-spirit': 'act9-chorus-bulbs',
    'forest-oak-guardian': 'act7-husk-stag',
    'forest-oak-crown': 'act10-graft-beast',
    'forest-oak-spirit': 'act9-chorus-bulbs',
    'forest-pine-guardian': 'act7-husk-stag',
    'forest-pine-crown': 'act10-graft-beast',
    'forest-pine-spirit': 'act9-chorus-bulbs',
    'forest-willow-guardian': 'act7-husk-stag',
    'forest-willow-crown': 'act10-graft-beast',
    'forest-willow-spirit': 'act9-chorus-bulbs'
});

/** An active fight from the retired pack resumes with the former fallback actor. */
export function migrateRetiredForestMonsters(deps, merged) {
    migrateMonsterSkins(merged, retiredForestLooks);
    savedExplorationMonsters(merged).forEach(enemy => {
        const formerLook = enemy?.spriteVariantId;
        if (!Object.hasOwn(retiredForestLooks, formerLook)) return;
        const look = deps.ACT_MONSTER_VISUAL_BY_ID[retiredForestLooks[formerLook]];
        const priorName = enemy.baseMonsterName;
        enemy.name = priorName && typeof enemy.name === 'string' && enemy.name.includes(priorName)
            ? enemy.name.replace(priorName, look.name) : look.name;
        Object.assign(enemy, { spriteVariantId: look.id, baseMonsterName: look.name });
        if (enemy.attackKind && enemy.attackKind !== look.attack) {
            ['attackKind', 'attackRange', 'attackDelivery', 'projectileToEdge', 'attackCastMs', 'attackLabel'].forEach(key => delete enemy[key]);
        }
    });
}

export function retireRealmMonsterVisual(deps, enemy) {
    const next = enemy && deps.RETIRED_REALM_MONSTERS[enemy.monsterVisualId], def = next ? (0, deps.getRealmMonsterVisualDefinitionById)(next) : null;
    if (!def) return;
    if (enemy.baseMonsterName && typeof enemy.name === 'string') enemy.name = enemy.name.replace(enemy.baseMonsterName, def.name);
    Object.assign(enemy, { monsterVisualId: def.id, baseMonsterName: def.name });
    ['attackKind', 'attackRange', 'attackDelivery', 'projectileToEdge', 'attackCastMs', 'attackLabel'].forEach(key => delete enemy[key]);
}

/** Realm sets fight as drawn since 2026-10-03: a realm enemy saved with the old per-visual roll picks its attack again. */
export function resetRedrawnRealmAttack(deps, enemy) {
    const kind = enemy && enemy.monsterVisualId ? (0, deps.getMonsterVisualAttackKind)(enemy.monsterVisualId) : null;
    if (!kind || !enemy.attackKind || enemy.isBoss || enemy.attackKind === kind) return;
    ['attackKind', 'attackRange', 'attackDelivery', 'projectileToEdge', 'attackCastMs', 'attackLabel'].forEach(key => delete enemy[key]);
}

export function retireWoodMonsterVisual(deps, enemy, zone) {
    if (!enemy || !/^(woodSlime|rootSpider|sapLeech|woodPuppet)-\d+$/.test(enemy.spriteVariantId || '')) return;
    const pool = (0, deps.getActMonsterPool)(zone), def = deps.ACT_MONSTER_VISUAL_BY_ID[pool[Math.abs(Math.floor(Number(enemy.variantSeed) || 0)) % pool.length]];
    if (enemy.baseMonsterName && typeof enemy.name === 'string') enemy.name = enemy.name.replace(enemy.baseMonsterName, def.name);
    Object.assign(enemy, { spriteVariantId: def.id, baseMonsterName: def.name });
    ['attackKind', 'attackRange', 'attackDelivery', 'projectileToEdge', 'attackCastMs', 'attackLabel'].forEach(key => delete enemy[key]);
}

export function restoreSavedBossPicture(deps, record, state) {
    if (!record.isBoss || record.roomInvader || record.uninvited) return;
    const zoneId = state.currentZoneId;
    if (Number.isInteger(zoneId) && zoneId >= deps.ABYSS_START_ZONE_ID) restoreLegacyChaosRuler(deps, record);
    if (zoneId === deps.LABYRINTH_ZONE_ID) {
        record.monsterVisualId = (0, deps.getLabyrinthZoneNow)(state.labyrinthFloor).bossVisualId;
        (0, deps.assignEnemyGridCombatProfile)(record);
        return;
    }
    const visual = deps.bossLooks.get(zoneId);
    if (visual && record.monsterVisualId !== visual) {
        record.monsterVisualId = visual;
        record.spriteVariantId = null;
    }
    if (/^bossAct10_[1345]$/.test(record.bossAssetKey)) record.bossAssetKey = deps.ACT_BOSS_ASSET_KEYS[9];
}

/** Saved rulers keep their position, stats, and variant. Their old costume selects its Act's canonical boss. */
function restoreLegacyChaosRuler(deps, record) {
    const name = /^👿 혼돈 (?:심화 )?\d+ 지배자(.*)$/.exec(record.name);
    if (!name) return;
    const ruler = resolveLegacyChaosRuler(deps, record);
    record.name = `👿 ${ruler.name}${name[1]}`;
    record.bossAssetKey = ruler.assetKey;
    record.chaosActRuler = true;
    if (!record.bossVariant) record.bossVisualTint = null;
    record.monsterVisualId = null;
    record.spriteVariantId = null;
    deps.assignEnemyGridCombatProfile(record);
}
