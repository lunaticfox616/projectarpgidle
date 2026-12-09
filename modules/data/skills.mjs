// 투사체 '추가 발사'(장비/패시브/유니크/부적으로 얻는 보너스 샷)의 기본 피해 비율(%).
// 과거에는 보너스 샷이 100% 피해로 반복되어 추가 발사 +5 = DPS ×6이라는 천장 뚫는 곱연산이 됐다.
// 이제 보너스 샷은 기본적으로 기본 타격의 이 비율만큼만 피해를 준다(추가 발사 +5 = ×3.0).
// 스킬이 extraProjectileDamagePct를 직접 정의하면(예: 연발 사격 45) 그 값이 우선한다.
const PROJECTILE_BONUS_SHOT_DAMAGE_PCT = 40;

// 투사체의 기본/변경 발사 방식. 실제 판정과 툴팁이 함께 소비하는 단일 정의다.
const PROJECTILE_PATTERN_MODE_DB = Object.freeze({
    pierce: { label: '직선 관통' },
    chain: { label: '연쇄 투척' },
    fan: { label: '부채꼴 연사' },
    delayedBlast: { label: '관통 후 지연 폭발' },
    lob: { label: '곡사 투척' },
    // spreadDeg: 가운데 투사체는 대상을 겨누고 양옆은 45도(2026-10-07). 예전에는 8방향으로만 쏘아 가로세로와 대각선 밖의 대상을
    // 가운데 투사체도 빗나갔다(연발 사격과 같은 문제). 폭은 예전 8방향과 같다.
    split: { label: '삼갈래 분산', kind: 'fan', rays: 3, spreadDeg: 45, targetMode: 'spread', minTargets: 3, damageMultiplier: 0.72, extraProjectileDamagePct: 45 },
    focus: { label: '단일 집속', kind: 'line', targetMode: 'single', targetLimit: 1, damageMultiplier: 1.55, extraProjectileDamagePct: 40 },
    return: { label: '귀환 궤도', kind: 'line', targetMode: 'pierce', damageMultiplier: 0.9, combatPattern: { kind: 'boomerang', returnDelayMs: 160 } }
});

/** Basic projectile travel is straight. Optional projectilePattern.trajectory='stages'
 * preserves each hit stage's source/target route for custom bouncing or branching skills.
 * Chain, fan, return and authored combatPattern.stages retain separate routes automatically.
 * This changes presentation only; combatPattern owns hit geometry, timing and damage.
 * An authored combatPattern owns a fixed cast aim and ordered phases (milliseconds).
 * Each stage defines label, delayMs, damagePct and optional grid overrides, element or skipGridControl.
 * Grid overrides are merged with SKILL_GRID_DB before calculating BOTH collision and visual footprints.
 * Phases replay once; each phase's damagePct is a percentage of the existing base hit coefficient.
 * Every rune carries one or two attribute tags (strength, dexterity, intelligence) that strGemLevel, dexGemLevel and intGemLevel
 * raise (js/skills.js GEM_LEVEL_TAG_RULES; 2026-10-28 사용자). A rune only one weapon uses (SKILL_RUNE_FAMILY greatsword, bow, sword,
 * orb, censer, flask) takes the attributes of the class that starts with that weapon (대검 힘, 활 민첩, 한손검 힘+민첩, 오브 지능,
 * 향로 힘+지능, 플라스크 민첩+지능). Others: potions 민첩+지능, spells and summons 지능, projectile attacks 민첩, other attacks 힘
 * with 민첩 added for cold, chaos or dagger and 지능 for lightning.
 */
const SKILL_DB = {
    '기본 공격': { isGem: false, levelable: true, baseDmg: 1.0, baseSpd: 1.0, dmgScale: 0.05, spdScale: 0.01, leech: 0, crit: 0, ele: 'phys', targetMode: 'single', targets: 1, desc: '가장 가까운 적 하나를 가격합니다. 레벨업당 피해 배율 +5%, 공격 속도 +1%가 적용됩니다.', tags: ['attack', 'melee', 'physical'] },
    '이중 베기': { isGem: true, baseDmg: 0.6, baseSpd: 1.0, leech: 0, crit: 0, dmgScale: 0.03, spdScale: 0.02, ele: 'phys', multiHit: 2, repeatHitDamagePct: 100, targetMode: 'cleave', targets: 2, desc: 'X자로 엇갈리게 두 번 벱니다. 두 번 모두 같은 피해를 줍니다.', tags: ['attack', 'melee', 'physical', 'strength'] },
    '강타': { isGem: true, mainCooldownMs: 5800, baseDmg: 7.5, baseSpd: 0.5, leech: 0, crit: 5, dmgScale: 0.16, spdScale: 0, ele: 'phys', targetMode: 'single', targets: 1, aftershockDamagePct: 38, aftershockDelayMs: 420, desc: '총 피해의 62%를 본 타격으로 주고, 0.42초 후 나머지 38%를 여진으로 가합니다.', tags: ['attack', 'melee', 'physical', 'slam', 'strength'] },
    '흡혈 관통': { isGem: true, baseDmg: 1.0, baseSpd: 1.0, leech: 0.5, instantLeech: true, crit: 5, dmgScale: 0.05, spdScale: 0.01, ele: 'phys', targetMode: 'pierce', targets: 3, desc: '피의 바늘이 앞 2칸을 꿰뚫어 적 셋을 찌릅니다. 이 룬으로 준 피해의 흡혈은 즉시 회복됩니다.', tags: ['attack', 'melee', 'physical', 'strength'] },
    '기습 공격': { isGem: true, baseDmg: 1.35, baseSpd: 0.9, leech: 0, crit: 15, dmgScale: 0.05, spdScale: 0.01, ele: 'phys', fullLifeDamageMorePct: 35, targetMode: 'single', targets: 1, desc: '생명력이 가득 찬 적에게 35% 증폭된 피해를 주는 선제 처형기입니다.', tags: ['attack', 'melee', 'physical', 'strength'] },
    '회오리': { isGem: true, mainCooldownMs: 3500, baseDmg: 0.83, baseSpd: 1.65, leech: 0, crit: 0, dmgScale: 0.018, spdScale: 0.04, ele: 'phys', crowdDamageMorePerEnemyPct: 4, crowdDamageMoreCapPct: 28, targetMode: 'whirl', openingStrikePct: 225, targets: 8, desc: '이동 중에도 0.08초마다 주변의 다른 적을 하나씩 벱니다. 첫 대상에게는 2.25배의 피해를 줍니다. 주변 적 한 마리당 피해가 4%씩, 최대 28% 증폭됩니다.', tags: ['attack', 'melee', 'physical', 'aoe', 'strength'] },
    '번개 타격': { isGem: true, mainCooldownMs: 3800, baseDmg: 2.48, baseSpd: 1.15, leech: 0, crit: 5, dmgScale: 0.052, spdScale: 0.03, ele: 'light', chainStepDamagePct: -12, ailmentChanceBonus: { shock: 25 }, targetMode: 'chain', targets: 3, desc: '첫 대상을 강하게 타격한 뒤 연쇄됩니다. 도약마다 피해가 12% 감소하고 감전 확률이 25% 증가합니다.', tags: ['attack', 'melee', 'elemental', 'lightning', 'chain', 'strength', 'intelligence'] },
    '얼음 창': { isGem: true, baseDmg: 1.7, baseSpd: 0.75, leech: 0, crit: 8, critScale: 0.5, dmgScale: 0.1, spdScale: 0, ele: 'cold', projectileTravelTimeMultiplier: 0.28, projectilePattern: { mode: 'pierce', kind: 'line' }, targetMode: 'pierce', targets: 2, desc: '매우 빠른 빙창이 적 둘을 꿰뚫습니다. 추가 치명타는 룬 레벨에 따라 성장합니다.', tags: ['attack', 'projectile', 'elemental', 'cold', 'dexterity'] },
    '화염 참격': { isGem: true, baseDmg: 1.16, baseSpd: 1.05, leech: 0, crit: 5, dmgScale: 0.065, spdScale: 0.02, ele: 'fire', targetMode: 'cleave', targets: 2, ailmentChanceBonus: { ignite: 25 }, activeAilmentDamageMore: { type: 'ignite', pct: 15 }, desc: '점화 확률 +25%. 점화 중인 적에게 주는 적중 피해가 15% 증폭됩니다.', tags: ['attack', 'melee', 'elemental', 'fire', 'strength'] },
    '독창 투척': { isGem: true, baseDmg: 0.92, baseSpd: 1.15, leech: 0, crit: 8, dmgScale: 0.045, spdScale: 0.03, ele: 'chaos', projectilePattern: { mode: 'chain', kind: 'chain' }, targetMode: 'chain', targets: 2, ailmentChanceBonus: { poison: 30 }, ailmentSpreadOnHit: { type: 'poison', chance: 0.65, targets: 1 }, desc: '중독 확률 +30%. 중독된 적을 적중하면 65% 확률로 다른 적 하나에게 중독을 전파합니다.', tags: ['attack', 'projectile', 'chaos', 'dexterity'] },
    '번개 창': { isGem: true, baseDmg: 1.4, baseSpd: 0.95, leech: 0, crit: 10, dmgScale: 0.08, spdScale: 0.02, ele: 'light', projectilePattern: { mode: 'pierce', kind: 'line' }, distanceDamageMorePerCellPct: 6, distanceDamageMoreCapPct: 30, ailmentChanceBonus: { shock: 20 }, targetMode: 'pierce', targets: 3, desc: '거리가 한 칸 멀어질 때마다 피해가 6%씩 최대 30% 증폭되는 관통 번개 창입니다.', tags: ['attack', 'projectile', 'elemental', 'lightning', 'dexterity'] },
    '관통 사격': { isGem: true, baseDmg: 1.25, baseSpd: 1.08, leech: 0, crit: 7, dmgScale: 0.07, spdScale: 0.03, ele: 'phys', projectilePattern: { mode: 'pierce', kind: 'line' }, targetMode: 'pierce', targets: 4, pierceOverkillCarry: true, desc: '각 원본 타겟의 처치 후 남은 피해가 다른 적에게 이어지고, 전달 피해가 다시 초과되면 연속 관통합니다. 전이될 때마다 전달 피해가 80%로 감쇄합니다.', tags: ['attack', 'projectile', 'physical', 'dexterity'] },
    '공허 가르기': { isGem: true, mainCooldownMs: 6100, baseDmg: 2.85, baseSpd: 0.62, leech: 0, crit: 6, dmgScale: 0.062, spdScale: 0.01, ele: 'chaos', ailmentChanceBonus: { poison: 25 }, targetMode: 'cleave', targets: 3, pullTowardImpactCells: 2, combatPattern: { kind: 'authored', stages: [{ label: '공허 가르기', delayMs: 0, damagePct: 100, skipGridControl: true }, { label: '틈 닫힘', delayMs: 560, damagePct: 50, grid: { kind: 'blast', radius: 2, shape: 'circle' } }] }, desc: '허공을 3칸 길이로 갈라 공허 틈을 엽니다. 틈이 닫히며 둘레 2칸 안 적을 끌어당겨 피해의 50%를 한 번 더 줍니다.', tags: ['attack', 'melee', 'chaos', 'aoe', 'strength', 'dexterity'] },
    '대지의 함성': { isGem: true, mainCooldownMs: 4600, baseDmg: 2.85, baseSpd: 0.9, leech: 0, crit: 3, dmgScale: 0.061, spdScale: 0.02, hpDmgScale: 0.000125, regenDmgScale: 4.2, combatPattern: { kind: 'radialBurst', waveMsPerCell: 110 }, desc: '크게 외쳐 자신을 중심으로 마름모 진동파를 퍼뜨립니다. 생명력과 재생력을 피해로 바꿉니다.', ele: 'phys', targetMode: 'cleave', targets: 4, tags: ['attack', 'aoe', 'physical', 'shout', 'strength'] },
    '화염 부패': { isGem: true, mainCooldownMs: 3900, baseDmg: 0.94, baseSpd: 0.78, leech: 0, crit: 0, dmgScale: 0.021, spdScale: 0.01, ele: 'fire', targetMode: 'all', targets: 99, hpDmgScale: 0.00009, fireResOvercapMulPerPct: 0.1, fireResOvercapCap: 75, flameDecayDebuff: true, igniteTakenHpScalePer100: 0.08, igniteTakenMaxMultiplier: 5, dotMultiplier: 1.45, spellFlatBase: 8.75, spellFlatScale: 0.53, desc: '십자 범위에 낮은 부패의 불길을 남깁니다. 공격력 없이 생명력/초과 화염 저항 계수로 화염 지속 피해를 퍼뜨립니다. 이미 타는 적에게 다시 맞히면 남은 피해를 한 번에 주고 둘레 2칸에 70%로 터지며 가까운 적 셋에게 옮겨 붙습니다. 타는 채 죽어도 터집니다.', hideCombatScales: ['regen', 'fireRes'], tags: ['spell', 'dot', 'aoe', 'fire', 'intelligence'] },
    '빙결 침식': { isGem: true, mainCooldownMs: 4500, baseDmg: 0.72, baseSpd: 0.84, leech: 0, crit: 0, dmgScale: 0.016, spdScale: 0.01, ele: 'cold', targetMode: 'all', targets: 99, dotMultiplier: 1.3, spellFlatAtLevel1: 26, spellFlatBase: 27.5, spellFlatScale: 1.65, dotStackDamagePct: 14, dotStackSlowPct: 4, dotStackCap: 5, combatPattern: { kind: 'authored', stages: [{ label: '서리 균열', delayMs: 0, damagePct: 34, grid: { radius: 0 } }, { label: '침식 확산', delayMs: 240, damagePct: 33, grid: { radius: 1 } }, { label: '침식 완성', delayMs: 480, damagePct: 33, grid: { radius: 2 } }] }, desc: '서리가 중심에서 마름모 범위로 3단계 확산합니다. 반복 적용할 때마다 최대 5중첩까지 냉기 지속 피해가 14%, 둔화가 4%씩 누적됩니다.', tags: ['spell', 'dot', 'aoe', 'cold', 'intelligence'] },
    '서리 파동': { isGem: true, baseDmg: 1.08, baseSpd: 0.95, leech: 0, crit: 8, dmgScale: 0.05, spdScale: 0.02, ele: 'cold', targetMode: 'cleave', targets: 3, spellFlatBase: 20, spellFlatScale: 4.5, combatPattern: { kind: 'moving', intervalMs: 160 }, desc: '전방의 칸을 0.16초 간격으로 천천히 훑는 냉기 파동 주문입니다.', tags: ['spell', 'cold', 'aoe', 'intelligence'] },
    '뇌운 낙뢰': { isGem: true, mainCooldownMs: 4300, baseDmg: 1.94, baseSpd: 1.02, leech: 0, crit: 10, dmgScale: 0.041, spdScale: 0.02, ele: 'light', targetMode: 'chain', targets: 4, spellFlatAtLevel1: 23, spellFlatBase: 25, spellFlatScale: 1.5, periodicOnHit: { chance: 0.4, hits: 4, interval: 0.6, damagePct: 22, ele: 'light' }, desc: '적중 시 40% 확률로 뇌운을 적용해 0.6초마다 적중 피해의 22%를 4회 가합니다.', tags: ['spell', 'lightning', 'chain', 'intelligence'] },
    '심연 전염': { isGem: true, mainCooldownMs: 4100, baseDmg: 0.61, baseSpd: 0.88, leech: 0, crit: 0, dmgScale: 0.014, spdScale: 0.01, ele: 'chaos', targetMode: 'chain', targets: 4, dotMultiplier: 1.42, spellFlatAtLevel1: 25, spellFlatBase: 26.25, spellFlatScale: 1.58, dotTransferOnDeath: { targets: 1, remainingDamagePct: 100 }, desc: '2칸 이내의 적에게 차례로 감염이 건너갑니다. 감염된 적이 처치되면 남은 지속 피해를 다른 적 하나에게 이전합니다.', tags: ['spell', 'dot', 'chaos', 'aoe', 'intelligence'] },
    // 2026-10-07 사용자 결정: 너무 약했다(한 대상 실제 피해가 기본 공격보다 낮았다). 가운데 화살 0.36 → 0.92(한 대상 DPS를 다른
    // 직업 시작 룬 중앙값의 0.8배 안으로), 옆 화살 34% → 40%,
    // 부채꼴은 8방향(45도, 90도)에서 대상을 겨눈 20도 간격으로 좁혔다(SKILL_GRID_DB spreadDeg; 15도는 9×8 판에서 화살 줄이 겹쳤다).
    '연발 사격': { isGem: true, mainCooldownMs: 3400, baseDmg: 1.70, baseSpd: 1.18, leech: 0, crit: 5, dmgScale: 0.037, spdScale: 0.025, ele: 'phys', extraProjectileDamagePct: 40, projectilePattern: { mode: 'fan', kind: 'fan', rays: 5 }, combatPattern: { kind: 'volley', shots: [2, 1, 1, 1], shotMs: [0, 240, 480, 650] }, targetMode: 'spread', targets: 5, desc: '전방 좁은 부채꼴(20도 간격)로 화살 5발을 네 번에 나눠 쏩니다(2, 1, 1, 1발). 가운데 화살은 대상을 겨누고, 옆 화살은 각각 기본 타격 피해의 40%로 그 방향의 다른 적을 맞힙니다.', tags: ['attack', 'projectile', 'physical', 'dexterity'] },
    '폭열 창탄': { isGem: true, mainCooldownMs: 4500, baseDmg: 2.35, baseSpd: 1.02, leech: 0, crit: 8, dmgScale: 0.05, spdScale: 0.03, ele: 'fire', projectilePattern: { mode: 'delayedBlast', kind: 'line' }, targetMode: 'pierce', targets: 4, ailmentChanceBonus: { ignite: 25 }, periodicOnHit: { chance: 1, hits: 1, interval: 0.25, damagePct: 25, ele: 'fire' }, desc: '관통 후 0.25초 뒤 타격 피해의 25%로 폭발하며 점화 확률이 25% 증가합니다.', tags: ['attack', 'projectile', 'fire', 'elemental', 'dexterity'] },
    '암흑 파열': { isGem: true, baseDmg: 1.12, baseSpd: 0.98, leech: 0, crit: 9, dmgScale: 0.055, spdScale: 0.02, ele: 'chaos', targetMode: 'single', targets: 1, spellFlatBase: 27, spellFlatScale: 5.1, missingLifeDamagePct: 30, executeThreshold: 0.15, desc: '적이 잃은 생명력 비율만큼 최대 30% 피해가 증가하며, 생명력 15% 미만인 일반 적을 처형합니다.', tags: ['spell', 'chaos', 'intelligence'] },
    '중력 붕괴': { isGem: true, mainCooldownMs: 5600, baseDmg: 2.70, baseSpd: 0.9, leech: 0, crit: 6, dmgScale: 0.058, spdScale: 0.02, ele: 'phys', targetMode: 'cleave', targets: 3, spellFlatAtLevel1: 15, spellFlatBase: 33.75, spellFlatScale: 2.03, spellEarlyMul: 0.75, spellEarlyUntil: 10, pullTowardImpactCells: 1, combatPattern: { kind: 'authored', stages: [{ label: '중력 견인', delayMs: 0, damagePct: 30, grid: { radius: 2, shape: 'circle' } }, { label: '중심 압축', delayMs: 320, damagePct: 70, grid: { radius: 1, shape: 'circle' }, skipGridControl: true }] }, desc: '넓은 중력장으로 적을 중심에 1칸 끌어당긴 뒤, 0.32초 후 좁은 중심부를 압축합니다.', tags: ['spell', 'physical', 'aoe', 'intelligence'] },
    '화염 폭풍핵': { isGem: true, mainCooldownMs: 5200, baseDmg: 2.55, baseSpd: 0.96, leech: 0, crit: 8, dmgScale: 0.054, spdScale: 0.02, ele: 'fire', targetMode: 'cleave', targets: 3, spellFlatAtLevel1: 19, spellFlatBase: 30, spellFlatScale: 1.8, combatPattern: { kind: 'field', hits: 3, intervalMs: 260, damagePct: 34 }, desc: '목표 지역에 폭풍핵을 남겨 0.26초 간격으로 타격 피해의 34%를 3회 줍니다.', tags: ['spell', 'fire', 'aoe', 'intelligence'] },
    '빙결 파열창': { isGem: true, baseDmg: 1.16, baseSpd: 0.93, leech: 0, crit: 9, dmgScale: 0.058, spdScale: 0.018, ele: 'cold', targetMode: 'pierce', targets: 3, spellFlatBase: 25, spellFlatScale: 5.3, consumeAilmentDamageMore: [{ type: 'freeze', pct: 40 }, { type: 'chill', pct: 20 }], desc: '빙결 파편 창을 꿰뚫어 쏘는 냉기 주문입니다. 냉각된 적에게 적중 시 냉각을 소모해 20% 증폭된 피해를 주고, 동결된 적에게 적중 시 동결을 소모해 40% 증폭된 피해를 줍니다.', tags: ['spell', 'cold', 'intelligence'] },
    '천뢰 분기': { isGem: true, mainCooldownMs: 4800, baseDmg: 2.44, baseSpd: 1.0, leech: 0, crit: 10, dmgScale: 0.052, spdScale: 0.022, ele: 'light', targetMode: 'chain', targets: 4, spellFlatAtLevel1: 20, spellFlatBase: 28.75, spellFlatScale: 1.73, ailmentChanceBonus: { shock: 20 }, periodicOnHit: { chance: 0.5, hits: 1, interval: 0.18, damagePct: 25, ele: 'light' }, desc: '첫 적을 맞힌 번개가 그 적 주변 3칸의 적에게 동시에 갈라집니다. 감전 확률이 20% 증가하며, 적중 시 50% 확률로 0.18초 뒤 타격 피해의 25%인 낙뢰가 떨어집니다.', tags: ['spell', 'lightning', 'chain', 'intelligence'] },
    '유성 낙화': { isGem: true, mainCooldownMs: 7100, baseDmg: 4.657, baseSpd: 0.52, leech: 0, crit: 12, dmgScale: 0.101, spdScale: 0.006, ele: 'fire', targetMode: 'all', targets: 6, spellFlatAtLevel1: 12, spellFlatBase: 37.5, spellFlatScale: 2.25, combatPattern: { kind: 'meteor', groundHits: 6, groundIntervalMs: 400, groundDamagePct: 10 }, desc: '무기 피해 대신 주문 내장 화염 피해로 작은 유성을 빠르게 떨어뜨립니다. 폭발한 자리에 불타는 지대가 2.4초 동안 남아 0.4초마다 안의 적에게 타격 피해의 10%를 주며(6회), 첫 불길은 점화 확률이 100%입니다.', tags: ['spell', 'aoe', 'fire', 'intelligence'] },
    '난타 눈보라': { isGem: true, mainCooldownMs: 5400, baseDmg: 1.21, baseSpd: 0.88, leech: 0, crit: 5, dmgScale: 0.026, spdScale: 0.016, ele: 'cold', multiHit: 4, randomTargetEachHit: true, targetMode: 'all', targets: 7, spellFlatAtLevel1: 19, spellFlatBase: 27.5, spellFlatScale: 1.65, combatPattern: { kind: 'field', hits: 4, intervalMs: 300 }, desc: '마름모 지대에 바람과 고드름이 교차합니다. 목표 지역에 눈보라를 유지해 0.3초 간격으로 무작위 적을 4회 타격합니다.', tags: ['spell', 'cold', 'aoe', 'intelligence'] },
    '번개 각인': { isGem: true, mainCooldownMs: 5900, baseDmg: 3.969, baseSpd: 0.72, leech: 0, crit: 8, dmgScale: 0.086, spdScale: 0.012, ele: 'light', targetMode: 'cleave', targets: 4, spellFlatAtLevel1: 16, spellFlatBase: 35, spellFlatScale: 2.1, combatPattern: { kind: 'mine', armDelayMs: 460 }, ailmentChanceBonus: { shock: 20 }, desc: '가장 밀집된 목표 지역에 번개 각인을 설치합니다. 0.46초 뒤 십자 범위가 폭발하며 감전 확률이 20% 증가합니다.', tags: ['spell', 'lightning', 'aoe', 'mine', 'intelligence'] },
    '그림자 점멸': { isGem: true, mainCooldownMs: 4300, baseDmg: 3.60, baseSpd: 0.56, leech: 0, crit: 14, dmgScale: 0.076, spdScale: 0.008, ele: 'chaos', targetMode: 'single', targets: 1, mobilityPattern: { kind: 'blink', maxCells: 6 }, desc: '최대 6칸 안의 적 옆으로 점멸해 베어냅니다. 같은 칸을 반복 왕복하지 않으며 낮은 공격 속도로 재사용을 제한합니다.', tags: ['attack', 'melee', 'chaos', 'mobility', 'strength', 'dexterity'] },
    // 2026-10-17 스킬룬 인계(v32)의 새 룬 17종(60~76번). 피해 = 인계의 피해 / 100, 공격 속도는 같은 슬롯의 룬과 초당 피해가 비슷하게.
    '참격파': { isGem: true, mainCooldownMs: 4000, baseDmg: 3.25, baseSpd: 0.85, leech: 0, crit: 5, dmgScale: 0.068, spdScale: 0.015, ele: 'phys', targetMode: 'cleave', targets: 3, combatPattern: { kind: 'moving', intervalMs: 80 }, desc: '크게 베어 바닥을 긁으며 나아가는 칼바람을 3칸 보냅니다.', tags: ['attack', 'melee', 'physical', 'aoe', 'strength'] },
    '올려 베기': { isGem: true, baseDmg: 1.2, baseSpd: 0.95, leech: 0, crit: 5, dmgScale: 0.06, spdScale: 0.015, ele: 'phys', targetMode: 'cleave', targets: 2, launchMs: 420, desc: '아래에서 위로 베어 올려 맞은 적을 0.42초 띄웁니다. 떠 있는 동안 적은 움직이지도 공격하지도 못합니다.', tags: ['attack', 'melee', 'physical', 'strength'] },
    '돌진': { isGem: true, mainCooldownMs: 3600, baseDmg: 2.24, baseSpd: 0.8, leech: 0, crit: 4, dmgScale: 0.048, spdScale: 0.012, ele: 'phys', targetMode: 'cleave', targets: 3, mobilityPattern: { kind: 'charge', maxCells: 3 }, pushAwayCells: 1, mobilityCooldownMs: 3000, desc: '앞으로 3칸 돌진하며 부딪친 적 셋을 밀어냅니다.', tags: ['attack', 'melee', 'physical', 'mobility', 'strength'] },
    '섬머솔트 슬래시': { isGem: true, mainCooldownMs: 5800, baseDmg: 5.544, baseSpd: 0.55, leech: 0, crit: 8, dmgScale: 0.119, spdScale: 0.008, ele: 'phys', targetMode: 'cleave', targets: 3, mobilityPattern: { kind: 'charge', maxCells: 2, airMs: 360 }, mobilityCooldownMs: 4000, desc: '앞으로 공중제비를 돌며 2칸 나아가, 착지와 함께 앞을 크게 내려벱니다.', tags: ['attack', 'melee', 'physical', 'aoe', 'mobility', 'strength'] },
    '불사르기': { isGem: true, mainCooldownMs: 5500, baseDmg: 4.08, baseSpd: 0.7, leech: 0, crit: 5, dmgScale: 0.088, spdScale: 0.012, ele: 'fire', targetMode: 'cleave', targets: 5, pushAwayCells: 1, ailmentChanceBonus: { ignite: 25 }, desc: '무기를 치켜들었다 내려치며 앞쪽으로 넓게 불길을 터뜨려 적을 밀어냅니다.', tags: ['attack', 'melee', 'elemental', 'fire', 'aoe', 'slam', 'strength'] },
    '부싯돌 베기': { isGem: true, baseDmg: 1.3, baseSpd: 0.9, leech: 0, crit: 6, dmgScale: 0.065, spdScale: 0.015, ele: 'fire', projectileTravelTimeMultiplier: 1.4, projectilePattern: { mode: 'pierce', kind: 'line' }, targetMode: 'pierce', targets: 3, ailmentChanceBonus: { ignite: 20 }, desc: '무기 끝으로 바닥을 긁어 불꽃을 일으킨 뒤 올려 베어, 바닥을 타고 달리는 화염 검기를 5칸 날립니다.', tags: ['attack', 'melee', 'elemental', 'fire', 'projectile', 'strength'] },
    '폭발성 타격': { isGem: true, mainCooldownMs: 5100, baseDmg: 3.77, baseSpd: 0.75, leech: 0, crit: 5, dmgScale: 0.082, spdScale: 0.012, ele: 'fire', targetMode: 'cleave', targets: 6, combatPattern: { kind: 'authored', stages: [{ label: '폭발성 타격', delayMs: 0, damagePct: 55, grid: { kind: 'melee', range: 1 } }, { label: '불씨 폭발', delayMs: 300, damagePct: 45, grid: { kind: 'blast', range: 1, radius: 1, shape: 'circle' } }] }, ailmentChanceBonus: { ignite: 20 }, desc: '친 자리에 불씨를 심고 0.3초 뒤 주변까지 폭발합니다. 본 타격 55%, 폭발 45%.', tags: ['attack', 'melee', 'elemental', 'fire', 'aoe', 'strength'] },
    '피뢰침': { isGem: true, mainCooldownMs: 4100, baseDmg: 1.67, baseSpd: 1.0, leech: 0, crit: 5, dmgScale: 0.036, spdScale: 0.015, ele: 'light', targetMode: 'cleave', targets: 6, combatPattern: { kind: 'field', hits: 4, intervalMs: 220, damagePct: 30 }, ailmentChanceBonus: { shock: 20 }, desc: '무기를 높이 들어 몸 둘레 2칸에 정전기를 일으켜 0.22초마다 4번 번개 피해를 줍니다(한 번에 30%).', tags: ['attack', 'melee', 'elemental', 'lightning', 'aoe', 'strength', 'intelligence'] },
    '신성한 단두대': { isGem: true, mainCooldownMs: 7600, baseDmg: 7.877, baseSpd: 0.72, leech: 0, crit: 8, dmgScale: 0.169, spdScale: 0.01, ele: 'light', targetMode: 'all', targets: 4, combatPattern: { kind: 'authored', keepCastTargets: true, stages: [{ label: '빛의 단두대', delayMs: 320, damagePct: 100 }] }, ailmentChanceBonus: { shock: 20 }, desc: '시전하면 둘레 2칸 안 적 넷의 머리 위에 빛의 단두대가 나타나 벼락과 함께 칼날이 떨어집니다.', tags: ['attack', 'melee', 'elemental', 'lightning', 'aoe', 'strength', 'intelligence'] },
    '전도성 난격': { isGem: true, mainCooldownMs: 3800, baseDmg: 1.48, baseSpd: 1, leech: 0, crit: 5, dmgScale: 0.032, spdScale: 0.012, ele: 'light', targetMode: 'nearest-enemy', targets: 99, nativeCastId: 70, mobilityCooldownMs: 4000, ailmentChanceBonus: { shock: 15 }, rangeText: '사거리 5칸, 다음 적 4칸 안, 6번', desc: '번개가 되어 적 사이를 순간이동하며 6번 벱니다. 처음엔 5칸 안의 적에게, 그다음은 4칸 안의 아직 안 벤 적에게 차례로 건너가고, 혼자 남은 적은 좌우를 오가며 다시 벱니다.', tags: ['attack', 'melee', 'elemental', 'lightning', 'mobility', 'strength', 'intelligence'] },
    '서리베기': { isGem: true, baseDmg: 1.25, baseSpd: 1.0, leech: 0, crit: 5, dmgScale: 0.065, spdScale: 0.02, ele: 'cold', targetMode: 'cleave', targets: 2, ailmentChanceBonus: { chill: 25 }, desc: '얼음 안개가 서린 칼로 정면을 넓게 벱니다. 냉각 확률 +25%.', tags: ['attack', 'melee', 'elemental', 'cold', 'strength', 'dexterity'] },
    '얼어붙은 고리': { isGem: true, mainCooldownMs: 4400, baseDmg: 2.43, baseSpd: 0.95, leech: 0, crit: 5, dmgScale: 0.052, spdScale: 0.015, ele: 'cold', targetMode: 'cleave', targets: 6, combatPattern: { kind: 'authored', stages: [{ label: '얼음 칼날', delayMs: 0, damagePct: 100 }, { label: '얼음 파동', delayMs: 400, damagePct: 30, grid: { kind: 'nova', range: 2, radius: 2, shape: 'circle' } }] }, ailmentChanceBonus: { chill: 25 }, desc: '몸을 한 바퀴 돌리며 둘레를 육각으로 꺾이는 얼음 베기로 벱니다. 꼭짓점마다 얼음 결정이 맺혔다 떨어지고, 바닥에 눈꽃 결정진이 그려지며 2칸까지 퍼지는 투명한 얼음 파동이 한 번 더 칩니다(30%).', tags: ['attack', 'melee', 'elemental', 'cold', 'aoe', 'strength', 'dexterity'] },
    '혹한의 지진': { isGem: true, mainCooldownMs: 6800, baseDmg: 6.864, baseSpd: 0.58, leech: 0, crit: 5, dmgScale: 0.149, spdScale: 0.008, ele: 'cold', targetMode: 'cleave', targets: 6, combatPattern: { kind: 'authored', stages: [{ label: '내리찍기', delayMs: 0, damagePct: 45, grid: { kind: 'melee', range: 1 } }, { label: '얼음 기둥', delayMs: 260, damagePct: 55, grid: { kind: 'cone', range: 3, band: 1 } }] }, ailmentChanceBonus: { freeze: 15 }, desc: '바닥을 내리찍으면 0.26초 뒤 앞 3칸과 그 위아래 한 줄을 따라 얼음 기둥이 솟아 적을 칩니다. 내리찍기 45%, 얼음 기둥 55%.', tags: ['attack', 'melee', 'elemental', 'cold', 'aoe', 'slam', 'strength', 'dexterity'] },
    '불씨의 함성': { isGem: true, mainCooldownMs: 4800, baseDmg: 3.02, baseSpd: 0.95, leech: 0, crit: 3, dmgScale: 0.065, spdScale: 0.015, ele: 'fire', targetMode: 'cleave', targets: 6, combatPattern: { kind: 'authored', stages: [{ label: '불씨 폭발', delayMs: 0, damagePct: 60 }, { label: '타오르는 바닥', delayMs: 300, damagePct: 10 }, { label: '타오르는 바닥', delayMs: 600, damagePct: 10 }, { label: '타오르는 바닥', delayMs: 900, damagePct: 10 }, { label: '타오르는 바닥', delayMs: 1200, damagePct: 10 }] }, ailmentChanceBonus: { ignite: 20 }, desc: '외침과 함께 둘레가 터지고(60%), 2칸 안 바닥이 1.2초 동안 타오릅니다(10%씩 4번).', tags: ['attack', 'aoe', 'elemental', 'fire', 'shout', 'strength'] },
    '서리바람 내지르기': { isGem: true, mainCooldownMs: 4700, baseDmg: 2.88, baseSpd: 1.0, leech: 0, crit: 3, dmgScale: 0.061, spdScale: 0.015, ele: 'cold', targetMode: 'cleave', targets: 6, combatPattern: { kind: 'radialBurst', waveMsPerCell: 100 }, ailmentChanceBonus: { chill: 25 }, desc: '앞으로 내지른 냉기 파동이 앞 4칸과 그 위아래 한 줄로 퍼지며 닿는 적부터 맞습니다.', tags: ['attack', 'aoe', 'elemental', 'cold', 'shout', 'strength', 'dexterity'] },
    '화살비': { isGem: true, mainCooldownMs: 6100, baseDmg: 2.625, baseSpd: 0.55, leech: 0, crit: 6, dmgScale: 0.058, spdScale: 0.01, ele: 'phys', targetMode: 'all', targets: 6, projectilePattern: { mode: 'lob', kind: 'blast', fixed: true }, rangeText: '발사 방식: 하늘로 쏘아 올림, 사거리 7칸, 대상 둘레 1칸, 고유 궤적', combatPattern: { kind: 'authored', stages: [{ label: '화살비', delayMs: 380, damagePct: 100 }, { label: '화살비', delayMs: 600, damagePct: 30 }, { label: '화살비', delayMs: 820, damagePct: 30 }, { label: '화살비', delayMs: 1040, damagePct: 30 }, { label: '화살비', delayMs: 1260, damagePct: 30 }] }, desc: '하늘로 화살을 쏘아 올려 7칸 안 대상 둘레에 화살비를 내립니다. 떨어질 때 100%, 0.22초마다 30%씩 4번 더.', tags: ['attack', 'projectile', 'physical', 'aoe', 'dexterity'] },
    // 위습 정령 소환 6종 (스킬 변경분 2, 2026-09-30): 동물 소환 8종을 대신한다. 시트·비행 시간 data/wisp-summons.js, 수치 combat.js getSummonProfile.
    '화염 위습 소환': { isGem: true, baseDmg: 0.1, baseSpd: 1.0, leech: 0, crit: 0, dmgScale: 0, spdScale: 0, ele: 'fire', targetMode: 'single', targets: 1, desc: '공격형 소환수 룬. 상하좌우로 불꽃 꼬리가 달린 화염 위습 정령을 소환합니다. 위습이 불덩이를 포물선으로 던져 화염 피해를 줍니다.', tags: ['summon', 'summon_attack', 'fire', 'elemental', 'intelligence'], supportTags: ['projectile'] },
    '냉기 위습 소환': { isGem: true, baseDmg: 0.1, baseSpd: 1.0, leech: 0, crit: 0, dmgScale: 0, spdScale: 0, ele: 'cold', targetMode: 'single', targets: 1, desc: '공격형 소환수 룬. 얼음 수정 모양의 냉기 위습 정령을 소환합니다. 위습이 얼음 조각을 곧게 던져 냉기 피해를 줍니다.', tags: ['summon', 'summon_attack', 'cold', 'elemental', 'intelligence'], supportTags: ['projectile'] },
    '번개 위습 소환': { isGem: true, baseDmg: 0.1, baseSpd: 1.0, leech: 0, crit: 0, dmgScale: 0, spdScale: 0, ele: 'light', targetMode: 'single', targets: 1, desc: '공격형 소환수 룬. 전기 구체 모양의 번개 위습 정령을 소환합니다. 위습이 대상에게 전류를 흘려 감전시키는 번개 피해를 줍니다.', tags: ['summon', 'summon_attack', 'lightning', 'elemental', 'intelligence'] },
    '물리 위습 소환': { isGem: true, baseDmg: 0.1, baseSpd: 1.0, leech: 0, crit: 0, dmgScale: 0, spdScale: 0, ele: 'phys', targetMode: 'single', targets: 1, desc: '공격형 소환수 룬. 고목 씨앗 모양의 물리 위습 정령을 소환합니다. 위습이 땅속으로 뿌리를 보내 대상을 옭아매는 물리 피해를 줍니다.', tags: ['summon', 'summon_attack', 'physical', 'intelligence'], supportTags: ['projectile'] },
    '카오스 위습 소환': { isGem: true, baseDmg: 0.1, baseSpd: 1.0, leech: 0, crit: 0, dmgScale: 0, spdScale: 0, ele: 'chaos', targetMode: 'single', targets: 1, desc: '공격형 소환수 룬. 눈이 하나 있는 보라빛 구체의 카오스 위습 정령을 소환합니다. 위습이 공허 구슬을 포물선으로 던지고 떨어진 자리에 카오스 안개를 남깁니다.', tags: ['summon', 'summon_attack', 'chaos', 'intelligence'], supportTags: ['projectile'] },
    '수액 골렘 소환': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, leech: 0, crit: 0, ele: 'phys', targetMode: 'single', targets: 1, guardRedirectPct: 35, desc: '소환 한도 1을 사용합니다. 수액 골렘이 살아 있는 동안 최종 적중 피해의 35%를 대신 받습니다. 지속 피해는 대신 받지 않습니다.', tags: ['summon', 'summon_guard', 'physical', 'intelligence'] },
    // 사역룬(2026-10-24 공용 보조 개편, 같은 날 스킬룬 추가본 v54의 이름 "장군의 가호, 화염의 가호, 한기의 가호, 낙뢰의 가호, 심연의 가호"와
    // 이름 제안 "수액의 가호"): 소환 칸에서 한도 1을 쓰지만 소환수를 만들지 않고 가호를 건다(js/combat-support-runes.js activeBlessing). 가호는
    // 하나만, 보조룬은 받지 않는다. 수치는 인계 카드의 Lv.10(고정 피해 37, 물리 피해 감소 7%, 저항 16%, 카오스 저항 13%, 재생 1.2%, 이동 11%)에
    // 맞췄다(레벨 단계 9). 인계는 12초 가호를 다시 거는 방식이지만 게임의 소환 칸 룬은 끼어 있는 동안 늘 서 있으므로(위습과 같다) 가호도 늘 걸린다.
    '장군의 가호': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'phys', tags: ['summon', 'summon_buff', 'physical', 'intelligence'], aura: { flatStat: 'physFlatDmg', flatBase: 8, flatScale: 3.2, stats: [{ stat: 'dr', base: 2.5, scale: 0.5 }] }, desc: '세 스킬의 모든 타격에 물리 고정 피해가 더해지고 물리 피해 감소를 받습니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᚢ 룬이 떠오릅니다.' },
    '화염의 가호': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'fire', tags: ['summon', 'summon_buff', 'fire', 'elemental', 'intelligence'], aura: { flatStat: 'fireFlatDmg', flatBase: 8, flatScale: 3.2, stats: [{ stat: 'resF', base: 5.2, scale: 1.2 }] }, desc: '세 스킬의 모든 타격에 화염 고정 피해가 더해지고 화염 저항을 받습니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᛝ 룬이 떠오릅니다.' },
    '한기의 가호': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'cold', tags: ['summon', 'summon_buff', 'cold', 'elemental', 'intelligence'], aura: { flatStat: 'coldFlatDmg', flatBase: 8, flatScale: 3.2, stats: [{ stat: 'resC', base: 5.2, scale: 1.2 }] }, desc: '세 스킬의 모든 타격에 냉기 고정 피해가 더해지고 냉기 저항을 받습니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᛁ 룬이 떠오릅니다.' },
    '낙뢰의 가호': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'light', tags: ['summon', 'summon_buff', 'lightning', 'elemental', 'intelligence'], aura: { flatStat: 'lightFlatDmg', flatBase: 8, flatScale: 3.2, stats: [{ stat: 'resL', base: 5.2, scale: 1.2 }] }, desc: '세 스킬의 모든 타격에 번개 고정 피해가 더해지고 번개 저항을 받습니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᛊ 룬이 떠오릅니다.' },
    '심연의 가호': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'chaos', tags: ['summon', 'summon_buff', 'chaos', 'intelligence'], aura: { flatStat: 'chaosFlatDmg', flatBase: 8, flatScale: 3.2, stats: [{ stat: 'resChaos', base: 4, scale: 1 }] }, desc: '세 스킬의 모든 타격에 카오스 고정 피해가 더해지고 카오스 저항을 받습니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᛒ 룬이 떠오릅니다.' },
    '수액의 가호': { isGem: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'phys', elementLabel: '피해 없음', tags: ['summon', 'summon_buff', 'intelligence'], aura: { stats: [{ stat: 'regen', base: 0.3, scale: 0.1 }, { stat: 'move', base: 2, scale: 1 }] }, desc: '생명력이 천천히 차오르고 이동 속도가 오릅니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᛃ 룬이 떠오릅니다.' },
    // 2026-11-08 전달본 V3.13의 탐욕의 광기(사용자 "드랍률이 낮은 룬 … 처치한 몬스터의 드랍률을 높이며 맵에 있는 아이템을 이동하지 않아도 줍는 사역룬"): 다른 가호처럼
    // 끼어 있는 동안 늘 걸린다(전달본의 15초 다시 걸기는 쓰지 않는다). greed: 처치 드랍률 +dropPct%(js/combat.js), 맵의 아이템 줍기(js/act-exploration-progress.js).
    // 2026-11-11 사용자: 몬스터 드랍 전용. 2026-11-12 사용자: 체이싱 룬(chase), 보스에게서만 같은 무기 적합도의 일반 룬의 1/50 무게로(SKILL_RUNE_DROP_WEIGHTS).
    '탐욕의 광기': { isGem: true, dropOnly: true, chase: true, baseDmg: 0, baseSpd: 1, dmgScale: 0, spdScale: 0, ele: 'phys', elementLabel: '피해 없음', tags: ['summon', 'summon_buff', 'intelligence'], aura: { stats: [] }, greed: { dropPct: 60 }, desc: '처치한 몬스터의 드랍률이 60% 오르고, 맵에 떨어진 아이템을 움직이지 않아도 줍습니다. 소환 한도 1을 쓰고, 가호는 하나만 걸립니다. 발밑에 ᚠ 룬이 떠오릅니다.' }
};

// 루프의 시작 스킬룬(2026-10-15~2026-11-09 LOOP_STARTER_GEM_BY_HERO, 변이 루프 3택 LOOP_MUTATION_STARTER_GEMS)은 기초 스킬(BASIC_SKILL_ROWS)이 대신했다.

// v3.38 gem balance: coefficients are per confirmed contact.
Object.assign(SKILL_DB, {
    "탄성 플라스크": {"isGem":true,"ele":"chaos","baseSpd":0.5,"desc":"적 사이를 4번 튕기는 카오스 플라스크. 떨어질 때마다 1칸 안에 작은 중독 폭발(30%)이 일고, 둘레에 다른 적이 없으면 같은 적에게 다시 튕깁니다.","tags":["spell","projectile","chaos","potion","dexterity","intelligence"],"combatPattern":{"kind":"bouncingFlask","hits":4},"mainCooldownMs":4800,"baseDmg":1.99,"dmgScale":0.042,"spdScale":0.008,"spellFlatAtLevel1":7,"spellFlatBase":25,"spellFlatScale":1.5,"crit":6,"nativeCastId":44,"leech":0,"targets":99,"category":"spell","rangeText":"최대 4회 연쇄"},
    "신성한 기도": {"isGem":true,"category":"attack","ele":"light","baseSpd":0.68,"desc":"기도하면 둘레 3칸 안 가까운 적 셋에게 번개 창이 하늘에서 저마다 다른 각도로, 짧은 시간차를 두고 내리꽂혀 떨어진 자리 둘레 1칸을 칩니다.","tags":["attack","lightning","aoe","elemental","shout","strength","intelligence"],"targetMode":"all-enemies-around-caster","combatPattern":{"kind":"radiantLance","hits":1},"mainCooldownMs":6300,"baseDmg":7.298,"dmgScale":0.156,"spdScale":0.01,"crit":6,"nativeCastId":45,"leech":0,"targets":99,"rangeText":"주변 3칸 안 가까운 적 3명, 떨어진 자리 둘레 1칸"},
    "시간 가속": {"isGem":true,"category":"spell","ele":"chaos","baseSpd":1,"damageType":"dot","desc":"5초간 자신을 따라오는 카오스 지속 피해","tags":["spell","chaos","aoe","dot","duration","intelligence"],"targetMode":"all-enemies-around-caster","combatPattern":{"kind":"timeAcceleration","durationMs":5000,"intervalMs":1000,"ticks":5,"initialTick":false},"mainCooldownMs":5300,"baseDmg":1.57,"dmgScale":0.034,"spdScale":0,"spellFlatAtLevel1":20,"spellFlatBase":30,"spellFlatScale":1.8,"crit":0,"nativeCastId":46,"leech":0,"targets":99,"rangeText":"원형 반경 3칸, 1초마다 5회"},
    "폭발 혼합물": {"isGem":true,"category":"attack","ele":"fire","baseSpd":0.78,"desc":"투척 지점 3×3 화염 폭발","tags":["attack","projectile","fire","aoe","elemental","potion","dexterity","intelligence"],"targetMode":"aimed-cell","combatPattern":{"kind":"explosiveMixture","impacts":1,"homing":false},"mainCooldownMs":5300,"baseDmg":6.03,"dmgScale":0.13,"spdScale":0.014,"crit":6,"nativeCastId":47,"leech":0,"targets":6,"rangeText":"사거리 4칸, 착지 지점 3×3"},
    "과냉각 혼합물": {"isGem":true,"category":"attack","ele":"cold","baseSpd":0.76,"desc":"착지 지점에서 냉기 고리가 1칸, 2칸, 3칸으로 퍼집니다. 같은 병의 고리에 다시 맞은 적은 그 타격 피해의 50%를 받습니다.","tags":["attack","projectile","cold","aoe","elemental","potion","dexterity","intelligence"],"targetMode":"aimed-annuli","combatPattern":{"kind":"supercooledMixture","impacts":3,"radii":[1,2,3],"centerHit":true},"mainCooldownMs":5600,"baseDmg":6.50,"dmgScale":0.138,"spdScale":0.012,"crit":6,"nativeCastId":48,"ringRepeatDamagePct":50,"leech":0,"targets":99,"rangeText":"사거리 4칸, 반경 1→2→3 고리"},
    "빈 플라스크": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.78,"desc":"빈 병 적중 후 유리 파편 1~4개 발사, 다른 적이 모자라면 남은 파편이 맞은 적에게 차례로 꽂힘","tags":["attack","projectile","physical","potion","dexterity","intelligence"],"targetMode":"flask-then-shards","combatPattern":{"kind":"emptyFlask","baseShards":[1,4],"extraProjectileChance":true},"baseDmg":0.48,"dmgScale":0.032,"spdScale":0.012,"crit":6,"nativeCastId":49,"leech":0,"targets":99,"rangeText":"사거리 4칸, 파편 사거리 3칸"},
    "신성한 안개": {"isGem":true,"category":"spell","ele":"fire","baseSpd":0.9,"desc":"인접 8칸 화염 주문, 받는 화염 피해 +20%, 4초","tags":["spell","fire","aoe","debuff","elemental","strength","intelligence"],"targetMode":"self-adjacent","combatPattern":{"kind":"holyMist","radius":1,"hits":1},"mainCooldownMs":4900,"baseDmg":3.10,"dmgScale":0.066,"spdScale":0.016,"spellFlatAtLevel1":13,"spellFlatBase":27.5,"spellFlatScale":1.65,"crit":6,"nativeCastId":50,"leech":0,"targets":99,"rangeText":"주변 1칸, 인접 8칸"},
    "파문심판": {"isGem":true,"category":"attack","ele":"light","baseSpd":0.78,"desc":"향로를 앞으로 휘둘러, 전방 2칸 지점 십자 5칸에 번개를 떨어뜨립니다","tags":["attack","lightning","aoe","elemental","strength","intelligence"],"targetMode":"forward-two-cross","combatPattern":{"kind":"rippleJudgment","forwardCells":2,"crossRadius":1},"mainCooldownMs":5100,"baseDmg":5.92,"dmgScale":0.127,"spdScale":0.014,"crit":8,"nativeCastId":51,"leech":0,"targets":99,"rangeText":"전방 2칸, 십자 5칸"},
    "암살": {"isGem":true,"ele":"phys","category":"attack","baseSpd":0.74,"targetMode":"behind-target","targets":99,"desc":"적 뒤로 순간이동 후 찌르기(뒤가 막히면 가까운 옆, 그다음 반대쪽 옆), 중독 또는 출혈 30%","tags":["attack","melee","physical","mobility","dagger","strength","dexterity"],"combatPattern":{"kind":"assassination","range":4},"mainCooldownMs":6000,"baseDmg":7.644,"dmgScale":0.165,"spdScale":0.012,"crit":10,"nativeCastId":52,"leech":0,"rangeText":"사거리 4칸, 뒤/좌우 칸 중 한 곳이 비어 있어야 함"},
});
// 이동기 4종 (스킬 변경분 2, 2026-09-30 · 인계 mob4_core.js). Worn in the 이동 스킬 slot (js/mobility-skill.js) and cast
// by js/skill-gem-casts.js. Damage and cooldowns are provisional (handoff §8-5).
Object.assign(SKILL_DB, {
    "차원찢기": {"isGem":true,"category":"spell","ele":"chaos","baseSpd":0.8,"targetMode":"aimed-cell","targets":99,"nativeCastId":54,
        "desc":"오브로 허공을 갈라 차원의 틈을 열고 들어가, 최대 4칸 떨어진 빈 칸의 틈에서 나옵니다. 두 틈이 닫히는 순간 도착 칸 둘레 8칸의 적에게 카오스 피해를 줍니다.",
        "tags":["spell","chaos","aoe","mobility","intelligence"],"mainCooldownMs":5100,"baseDmg":3.61,"dmgScale":0.078,"spdScale":0.01,"spellFlatAtLevel1":23,"spellFlatBase":27.5,"spellFlatScale":1.65,"crit":6,"leech":0,
        "mobilityCooldownMs":4000,"rangeText":"사거리 4칸, 도착 칸 둘레 8칸"},
    "향로구름": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.9,"targetMode":"nearest-enemy","targets":99,"nativeCastId":55,
        "desc":"연막 속에서 사라졌다가 적 앞에 나타나, 도착 지점과 주변 1칸에 물리 피해를 한 번 줍니다.",
        "tags":["attack","physical","aoe","mobility","strength","intelligence"],"mainCooldownMs":4100,"baseDmg":2.12,"dmgScale":0.046,"spdScale":0.01,"crit":5,"leech":0,
        "mobilityCooldownMs":3000,"rangeText":"사거리 5칸, 적 앞으로 순간이동, 도착 지점 둘레 1칸"},
    "작살화살": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.8,"targetMode":"nearest-enemy","targets":99,"nativeCastId":56,
        "desc":"줄이 달린 작살 화살을 쏴 최대 5칸 안의 적에게 물리 피해를 주고, 줄을 당겨 그 적 바로 앞 칸까지 끌려갑니다. 이미 붙어 있으면 끌려가지 않습니다.",
        "tags":["attack","projectile","physical","mobility","dexterity"],"mainCooldownMs":4500,"baseDmg":3.66,"dmgScale":0.079,"spdScale":0.01,"crit":8,"leech":0,
        "mobilityCooldownMs":4000,"rangeText":"사거리 5칸, 적 앞 칸까지 끌려감"},
    // 2026-10-20 스킬룬 추가본(v44): 사용자가 구상한 플라스크 이동기. 피해 120, 5칸, 둘레 1칸, 돌진 0.26초는 추가본의 제안 값이다.
    "바위 플라스크": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.8,"targetMode":"nearest-enemy","targets":4,"nativeCastId":77,
        "desc":"단단한 바위를 연성한 플라스크에 줄을 매달아 던져 떨어진 자리 둘레에 피해를 주고, 줄을 당겨 그 앞까지 돌진합니다.",
        "tags":["attack","projectile","physical","aoe","mobility","potion","dexterity","intelligence"],"mainCooldownMs":4800,"baseDmg":2.67,"dmgScale":0.057,"spdScale":0.01,"crit":6,"leech":0,
        "mobilityCooldownMs":4000,"rangeText":"사거리 5칸, 떨어진 자리 둘레 1칸, 그 앞 칸까지 돌진"}
});
// 2026-11-01 스킬 전체 전달본 V3.6의 새 룬 넷. 피해는 전달본의 기본 피해(150, 110, 160, 46) 그대로이고, 공격 속도와 레벨 성장은 같은 계열 룬에 맞춘 값이다.
// 판정은 js/skill-gem-casts.js 78, 79, 80이 맡는다. 넷째 정화의 집행은 2026-11-08 전달본 V3.13이 지웠다(RETIRED_GEM_SUCCESSORS).
Object.assign(SKILL_DB, {
    "추적 사격": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.9,"targetMode":"nearest-enemy","targets":99,"nativeCastId":78,
        "desc":"쏜 화살이 가장 가까운 적을 쫓아가 맞힙니다. 대상이 쓰러지거나 비켜 가면 다음 적을 쫓고, 여러 발을 쏘면 서로 다른 적을 쫓습니다. 8칸을 날면 사라집니다.",
        "tags":["attack","projectile","physical","dexterity"],"mainCooldownMs":4700,"baseDmg":3.40,"dmgScale":0.074,"spdScale":0.02,"crit":7,"leech":0,
        "projectilePattern":{"mode":"focus","kind":"line","fixed":true},"rangeText":"발사 방식: 사거리 8칸, 가까운 적을 쫓음, 고유 궤적"},
    "석화 혼합물": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.78,"targetMode":"aimed-cell","targets":99,"nativeCastId":79,
        "desc":"떨어진 자리 둘레 1.5칸의 적을 돌로 굳힙니다. 석화 1.8초 동안 움직이지도 공격하지도 못합니다. 풀릴 때 돌 껍질이 부서집니다. 보스는 굳지 않습니다.",
        "tags":["attack","projectile","physical","aoe","potion","dexterity","intelligence"],"mainCooldownMs":5300,"baseDmg":2.55,"dmgScale":0.055,"spdScale":0.014,"crit":6,"leech":0,
        "rangeText":"사거리 4칸, 떨어진 자리 둘레 1.5칸"},
    "시간의 사선": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.75,"targetMode":"nearest-enemy","targets":99,"nativeCastId":80,
        "desc":"정면 찌르기로 시간의 칼날을 날립니다. 6칸 안 적의 이동을 1.3초 동안 30% 낮추고(공격 속도는 그대로), 가장 가까운 적을 칩니다. 투사체가 늘면 대상이 늘고, 대상이 모자라면 같은 적을 이어 칩니다. 대상마다 첫 적중은 주변 2칸 안 다른 적 둘에게 20% 피해로 튕깁니다.",
        "tags":["attack","projectile","physical","strength","dexterity"],"mainCooldownMs":6200,"baseDmg":4.641,"dmgScale":0.1,"spdScale":0.012,"crit":8,"leech":0,
        "projectilePattern":{"mode":"focus","kind":"line","fixed":true},"rangeText":"발사 방식: 사거리 6칸, 주변 2칸 둘에게 20% 튕김, 고유 궤적"}
});
// 2026-11-08 스킬 전체 전달본 V3.13의 새 룬 열(82~91). 이름, 무기, 속성은 사용자 결정, 피해는 전달본의 기본 피해 / 100이고 한 번 치는 몫(%)은 판정이 정한다
// (js/skill-gem-casts-v313.js). 공격 속도와 레벨 성장은 같은 무기, 같은 갈래 룬에 맞춘 값이다. 병에 담긴 번개는 전달본에서 주문과 공격 겸용이지만 두 태그를 함께 단 룬이 없어 주문이다.
Object.assign(SKILL_DB, {
    "절대 영도": {"isGem":true,"category":"spell","ele":"cold","baseSpd":0.8,"targetMode":"nearest-enemy","targets":99,"nativeCastId":82,"desc":"서리 구체를 천천히 쏘아 보냅니다. 구체가 돌며 사방으로 서리 화살을 흩뿌리고(한 발 22%), 끝에서 서리 화살 고리를 터뜨립니다. 대상 수와 투사체가 늘면 가까운 다른 적을 향해 구체가 그만큼 더 나갑니다.","tags":["spell","projectile","cold","elemental","aoe","intelligence"],"mainCooldownMs":6900,"baseDmg":3.245,"dmgScale":0.07,"spdScale":0.012,"crit":8,"spellFlatAtLevel1":17,"spellFlatBase":30,"spellFlatScale":1.8,"leech":0,"projectilePattern":{"mode":"focus","kind":"line","fixed":true},"rangeText":"발사 방식: 사거리 6칸, 서리 화살 2.6칸, 고유 궤적"},
    "전도성 형상체": {"isGem":true,"category":"spell","ele":"light","baseSpd":1,"targetMode":"all-enemies-around-caster","targets":99,"nativeCastId":83,"desc":"시전할 때마다 번개 구체가 하나씩 생겨 몸 둘레를 돕니다(최대 5개, 12초). 구체마다 0.9초에 한 번 3칸 안의 한 대상에게 정전기를 쏩니다(32%). 최대일 때 다시 쓰면 가장 오래된 구체의 시간이 다시 찹니다. 최대 개수는 효과 확장으로 7, 10개까지 늘어납니다.","tags":["spell","lightning","elemental","duration","intelligence"],"mainCooldownMs":5600,"baseDmg":1.34,"dmgScale":0.029,"spdScale":0.015,"crit":8,"spellFlatAtLevel1":17,"spellFlatBase":22.5,"spellFlatScale":1.35,"leech":0,"rangeText":"주변 3칸, 구체 최대 5개, 12초"},
    "특이점 분리": {"isGem":true,"category":"attack","ele":"chaos","baseSpd":0.62,"targetMode":"aimed-cell","targets":99,"nativeCastId":84,"desc":"대검을 내리그어 앞에 세로로 9칸 길이의 혼돈 차원 틈을 엽니다. 틈 위의 적을 베고 양옆의 적을 틈으로 끌어당긴 뒤, 0.52초 뒤 특이점이 붕괴하며 한 번 더 칩니다(60%).","tags":["attack","melee","chaos","aoe","slam","strength"],"mainCooldownMs":7000,"baseDmg":5.874,"dmgScale":0.127,"spdScale":0.01,"crit":6,"leech":0,"rangeText":"앞 2칸 줄, 세로 9칸, 양옆 1칸 끌어당김"},
    "일섬": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.55,"targetMode":"aimed-cell","targets":99,"nativeCastId":85,"desc":"대검을 가로로 크게 그어 화면 끝에서 끝까지 한 줄을 벱니다. 번쩍 그은 선이 지나간 뒤 0.22초 후 그 줄과 위아래 한 줄의 모든 적이 한꺼번에 베입니다.","tags":["attack","melee","physical","aoe","strength"],"mainCooldownMs":7700,"baseDmg":8.763,"dmgScale":0.191,"spdScale":0.008,"crit":8,"leech":0,"rangeText":"자기 줄과 위아래 한 줄, 앞뒤 10칸"},
    "공허의 빙의": {"isGem":true,"category":"attack","ele":"chaos","baseSpd":0.85,"targetMode":"all-enemies-around-caster","targets":99,"nativeCastId":86,"desc":"공허를 외쳐 둘레 3칸 안의 적을 끌어당기고, 공허의 혼을 깃들게 해 피해를 준 뒤 4초 동안 받는 피해를 20% 늘립니다.","tags":["attack","chaos","aoe","shout","strength","dexterity"],"mainCooldownMs":5200,"baseDmg":1.56,"dmgScale":0.034,"spdScale":0.015,"crit":3,"leech":0,"rangeText":"주변 3칸, 약화 4초"},
    "병에 담긴 번개": {"isGem":true,"category":"spell","ele":"light","baseSpd":0.7,"targetMode":"aimed-cell","targets":6,"nativeCastId":87,"desc":"정전기가 든 플라스크를 던집니다. 병이 깨진 자리로 정전기가 모였다가, 거대한 낙뢰가 한 번 강하게 내리꽂혀 둘레 2칸의 적에게 큰 피해를 줍니다(200%).","tags":["spell","projectile","lightning","elemental","aoe","potion","dexterity","intelligence"],"mainCooldownMs":5500,"baseDmg":2.35,"dmgScale":0.05,"spdScale":0.012,"crit":8,"spellFlatAtLevel1":11,"spellFlatBase":27.5,"spellFlatScale":1.65,"leech":0,"rangeText":"사거리 5칸, 떨어진 자리 둘레 2칸"},
    "연금 가마솥": {"isGem":true,"category":"spell","ele":"chaos","baseSpd":0.6,"targetMode":"aimed-cell","targets":99,"nativeCastId":88,"desc":"대상 위에 커다란 고딕 가마솥을 불러냅니다. 기울어진 솥에서 물약이 쏟아져 둘레 2.5칸의 적을 세 번 덮고(80%, 50%, 50%), 바닥에 물약 웅덩이가 잠시 남습니다.","tags":["spell","chaos","aoe","potion","dexterity","intelligence"],"mainCooldownMs":6700,"baseDmg":3.311,"dmgScale":0.072,"spdScale":0.012,"crit":6,"spellFlatAtLevel1":13,"spellFlatBase":30,"spellFlatScale":1.8,"leech":0,"rangeText":"사거리 6칸, 대상 둘레 2.5칸"},
    "거둬 가는 종": {"isGem":true,"category":"spell","ele":"phys","baseSpd":0.75,"targetMode":"aimed-cell","targets":99,"nativeCastId":89,"desc":"대상 위에 성당의 금빛 종을 불러내 두 번 울립니다(120%, 80%). 퍼져 나가는 음파가 둘레 3칸의 적에게 물리 피해를 주며, 종에서 멀어질수록 피해가 약해집니다(끝 35%).","tags":["spell","physical","aoe","strength","intelligence"],"mainCooldownMs":5400,"baseDmg":2.33,"dmgScale":0.051,"spdScale":0.014,"crit":6,"spellFlatAtLevel1":12,"spellFlatBase":27.5,"spellFlatScale":1.65,"leech":0,"rangeText":"사거리 6칸, 대상 둘레 3칸"},
    "탐욕 파문": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.7,"targetMode":"aimed-cell","targets":99,"nativeCastId":90,"desc":"향로를 내려찍어 대상 위의 금빛 샹들리에를 떨어뜨립니다. 부딪히는 순간 둘레 2칸의 적에게 물리 100%와 화염 100% 피해를 주고, 금빛 파문과 불길이 퍼집니다.","tags":["attack","physical","fire","elemental","aoe","slam","strength","intelligence"],"mainCooldownMs":5700,"baseDmg":3.276,"dmgScale":0.07,"spdScale":0.012,"crit":6,"leech":0,"rangeText":"사거리 5칸, 대상 둘레 2칸"},
    "판결-유죄": {"isGem":true,"category":"spell","ele":"light","baseSpd":0.8,"targetMode":"aimed-cell","targets":99,"nativeCastId":91,"desc":"앞에 반듯한 금빛 판결봉을 세워 전방 9칸(3×3)을 내리찍습니다(120%). 판결봉 아래 적은 번개 피해를 받고, 곧이어 하늘에서 유죄의 낙뢰가 한 번 더 떨어집니다(60%).","tags":["spell","lightning","elemental","aoe","strength","intelligence"],"mainCooldownMs":6300,"baseDmg":2.793,"dmgScale":0.06,"spdScale":0.014,"crit":8,"spellFlatAtLevel1":12,"spellFlatBase":27.5,"spellFlatScale":1.65,"leech":0,"rangeText":"앞 3칸 × 3줄"}
});
// 2026-11-26 전달본 V3.24 후속(96 계약)과 V3.25(97~99). 피해는 전달본의 기본 피해 / 100이고 한 번 치는 몫(%)은 판정이 정한다
// (modules/combat/gem-extension-v325.mjs). 기공파는 판정을 따로 두지 않은 곧은 투사체다.
// 공격 속도와 레벨 성장은 같은 무기, 같은 갈래 룬에 맞춘 값이다. 맨손 둘은 새 맨손 전용 계열(unarmed)이다.
// 영혼 흡수의 보호막 최대치: 전달본의 400(기본 피해 100 기준의 고정값)은 게임의 생명력 규모와 맞지 않아 최대 생명력의 40%로 옮겼다.
Object.assign(SKILL_DB, {
    "계약": {"isGem":true,"category":"spell","ele":"chaos","baseSpd":0.7,"targetMode":"aimed-cell","targets":99,"nativeCastId":96,"desc":"지정한 자리에 계약의 문양을 새깁니다. 높은 틈에서 쥔 주먹이 떨어져 바닥을 내리찍습니다. 착지점에서 충격파가 퍼지며 둘레 3칸의 적에게 카오스 피해를 입힙니다(170%).","tags":["spell","chaos","aoe","intelligence"],"mainCooldownMs":5800,"baseDmg":2.79,"dmgScale":0.06,"spdScale":0.012,"crit":6,"spellFlatAtLevel1":16,"spellFlatBase":30,"spellFlatScale":1.8,"leech":0,"rangeText":"사거리 6칸, 대상 둘레 3칸"},
    "영혼 흡수": {"isGem":true,"category":"spell","ele":"phys","baseSpd":0.9,"targetMode":"nearest-enemy","targets":99,"nativeCastId":97,"desc":"가까운 적에게서 영혼을 뽑아 물리 피해를 주고(130%), 흡수한 피해의 40%를 8초 동안 에너지 보호막으로 얻습니다. 보호막은 최대 생명력의 40%까지 쌓이며 레벨 5, 10, 15, 20에서 대상이 1명씩 늘어납니다.","tags":["spell","physical","intelligence"],"baseDmg":1,"dmgScale":0.05,"spdScale":0.012,"crit":6,"spellFlatBase":22,"spellFlatScale":4.8,"leech":0,"rangeText":"주변 5칸 안 가까운 적, 레벨에 따라 1~5명"},
    "기공파": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.9,"targetMode":"pierce","targets":1,"desc":"손바닥으로 기를 쏘아 5칸까지 날려 보냅니다. 근접 공격과 투사체 보조 룬이 적용됩니다.","tags":["attack","melee","projectile","physical","dexterity"],"baseDmg":1.5,"dmgScale":0.075,"spdScale":0.015,"crit":5,"leech":0,"projectilePattern":{"mode":"pierce","kind":"line"}},
    "야만스러운 난격": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.9,"targetMode":"cleave","targets":99,"nativeCastId":99,"desc":"앞 2칸과 위아래 3줄에 주먹을 빠르게 퍼붓습니다. 난격은 레벨 5에서 6회, 10에서 9회, 15에서 12회, 20에서 15회, 25에서 30회 타격합니다.","tags":["attack","melee","physical","aoe","strength"],"mainCooldownMs":3700,"baseDmg":0.65,"dmgScale":0.014,"spdScale":0.01,"crit":5,"leech":0,"rangeText":"앞 2칸, 위아래 3줄, 레벨에 따라 3~30회"}
});
// 2026-11-27 V3.24 시뮬레이터의 93~95(사용자 "세개 다 지금 게임 문법에 맞게"). 피해는 전달본의 기본 피해 / 100(190, 100, 220)이고 한 번 치는 몫(%)은 판정이 정한다
// (modules/combat/gem-extension-v324.mjs). 공격 속도와 레벨 성장은 같은 무기, 같은 갈래 룬에 맞춘 값이다(불의 세례는 같은 화면 끝까지 긋는 일섬, 독사의 춤은
// 한손검 룬, 강림은 같은 피해의 섬머솔트 슬래시와 지운 도약 강타). 강림은 2026-11-13 사용자 결정으로 도약 강타를 잇는 대검 전용 이동기다(RETIRED_GEM_SUCCESSORS).
Object.assign(SKILL_DB, {
    "불의 세례": {"isGem":true,"category":"attack","ele":"fire","baseSpd":0.55,"targetMode":"aimed-cell","targets":99,"nativeCastId":93,"desc":"향로를 한 번 휘둘러 천장 밧줄에 매달린 거대한 금빛 향로를 불러냅니다. 숯불이 타오르는 대향로가 흰 연기를 끌며 화면 끝에서 끝까지 한 번 가로지르고, 지나가는 순간 그 줄과 위아래 한 줄의 적이 차례로 화염 피해를 입고 지나가는 쪽으로 2칸 밀려납니다. 쓸 때마다 대향로가 들어오는 쪽이 좌우로 번갈아 바뀝니다.","tags":["attack","melee","fire","elemental","aoe","strength","intelligence"],"mainCooldownMs":7400,"baseDmg":7.36,"dmgScale":0.16,"spdScale":0.008,"crit":6,"leech":0,"rangeText":"자기 줄과 위아래 한 줄, 앞뒤 10칸, 2칸 밀어냄"},
    "독사의 춤": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.8,"targetMode":"all-enemies-around-caster","targets":99,"nativeCastId":94,"desc":"제자리에서 돌며 사복검을 풀어 휘두릅니다. 쇠줄에 이어진 칼날 마디들이 서로 멀리 벌어지며 둘레 3칸을 넓게 한 바퀴 훑고(80%), 칼날에 스친 적은 출혈(물리 지속 피해)과 중독(카오스 지속 피해)에 걸립니다. 다시 스치면 지속 시간만 새로 채웁니다.","tags":["attack","melee","physical","chaos","aoe","dot","strength","dexterity"],"mainCooldownMs":4600,"baseDmg":2.16,"dmgScale":0.047,"spdScale":0.012,"crit":6,"leech":0,"rangeText":"주변 3칸, 출혈 2초 동안 48%, 중독 2.5초 동안 50%"},
    "강림": {"isGem":true,"category":"attack","ele":"phys","baseSpd":0.6,"targetMode":"nearest-enemy","targets":99,"nativeCastId":95,"desc":"사거리 제한 없이 가장 가까운 적이 있는 곳으로, 몸이 화면 밖으로 사라질 만큼 높이 뛰어올랐다가 내리꽂혀 착지 둘레를 내려찍습니다(60%). 찍은 자리에서 땅이 갈라지며 지진이 두 번 퍼져 더 넓은 둘레의 적을 다시 칩니다(20%씩).","tags":["attack","melee","physical","aoe","slam","mobility","strength"],"mainCooldownMs":6600,"baseDmg":6.633,"dmgScale":0.142,"spdScale":0.008,"crit":6,"leech":0,"mobilityCooldownMs":4000,"rangeText":"사거리 제한 없음, 착지 둘레 2칸, 지진 3칸과 4칸"}
});
// The mobility slot's cooldowns for the mobility gems that were main gems before (provisional).
Object.assign(SKILL_DB['그림자 점멸'], { mobilityCooldownMs: 3500 });
Object.assign(SKILL_DB['암살'], { mobilityCooldownMs: 4000 });
// These authored flask trajectories own their contacts; generic pattern engraving cannot replace them.
for (const name of ['탄성 플라스크','폭발 혼합물','과냉각 혼합물','빈 플라스크','바위 플라스크','석화 혼합물','병에 담긴 번개']) {
    SKILL_DB[name].projectilePattern = { mode: 'lob', kind: 'blast', fixed: true };
    SKILL_DB[name].rangeText = '발사 방식: ' + SKILL_DB[name].rangeText + ', 고유 궤적';
}
// 작살화살's harpoon flies on its own rope: one straight shot that no engraving replaces.
Object.assign(SKILL_DB['작살화살'], { projectilePattern: { mode: 'focus', kind: 'line', fixed: true },
    rangeText: '발사 방식: ' + SKILL_DB['작살화살'].rangeText + ', 고유 궤적' });
/** 기초 스킬(2026-11-09 스킬 전체 전달본 V3.14, 사용자 "모든 무기별 첫 시작떄 주어지는 속성별 기초스킬"): 맨손 밖의 무기 여섯마다 하나 × 속성 다섯 = 30개.
 * 단일 대상의 단순한 기본기라 속성은 피해 속성과 색만 바꾼다(부가 효과 없음). 이름, 번호(무기 자리 200~250 + 속성 자리 1~5), 피해는 전달본의 제안이다.
 * 루프를 시작하며 직업을 고를 때 무작위 속성 가운데 하나를 골라 그 직업 무기의 것을 받는다(js/basic-skills.js). 드랍, 진열대, 보상에는 나오지 않는다
 * (js/gem-drop-rewards.js attackRunes). grid: 판정 범위(SKILL_GRID_DB): 근접 앞 1칸, 활 7칸, 오브 6칸, 플라스크 5칸 안의 한 칸. pattern: 투사체의 기본
 * 발사 방식(활과 오브는 단일 집속, 플라스크는 다른 플라스크처럼 고유 곡사). 능력치 태그는 그 무기 전용 룬의 규칙대로다(대검 힘, 활 민첩 …).
 * spellFlat: 주문의 룬 고유 피해 [spellFlatBase, spellFlatScale](주문은 무기 피해를 쓰지 않아 이것이 없으면 피해가 0이다). 오브는 Lv.1 시트 DPS가
 * 다른 기초 스킬(27~35)과 비슷하게 맞췄다. */
const BASIC_SKILL_WEAPONS = Object.freeze([
    Object.freeze({ family: 'greatsword', slot: 200, base: '내려베기', names: Object.freeze(['내려베기', '화염 내려베기', '냉기 내려베기', '번개 내려베기', '카오스 내려베기']), baseDmg: 1.1, tags: ['attack', 'melee', 'strength'], grid: { kind: 'melee', range: 1 }, desc: '대검을 크게 내려 앞의 적 하나를 벱니다.' }),
    Object.freeze({ family: 'sword', slot: 210, base: '찌르기', names: Object.freeze(['찌르기', '화염 찌르기', '냉기 찌르기', '번개 찌르기', '카오스 찌르기']), baseDmg: 0.95, tags: ['attack', 'melee', 'strength', 'dexterity'], grid: { kind: 'melee', range: 1 }, desc: '한손검으로 앞의 적 하나를 빠르게 찌릅니다.' }),
    Object.freeze({ family: 'bow', slot: 220, base: '겨냥 사격', names: Object.freeze(['겨냥 사격', '화염 겨냥 사격', '냉기 겨냥 사격', '번개 겨냥 사격', '카오스 겨냥 사격']), baseDmg: 0.95, tags: ['attack', 'projectile', 'dexterity'], grid: { kind: 'blast', range: 7, radius: 0 },
        pattern: { mode: 'focus', kind: 'line' },
        desc: '화살 한 발로 앞의 적 하나를 맞힙니다.' }),
    Object.freeze({ family: 'orb', slot: 230, base: '마력탄', names: Object.freeze(['마력탄', '화염 마력탄', '냉기 마력탄', '번개 마력탄', '카오스 마력탄']), baseDmg: 0.95, spellFlat: [8.5, 1.85], tags: ['spell', 'projectile', 'intelligence'], grid: { kind: 'blast', range: 6, radius: 0 },
        pattern: { mode: 'focus', kind: 'line' },
        desc: '오브에서 마력 구슬 하나를 쏘아 앞의 적 하나를 맞힙니다.' }),
    Object.freeze({ family: 'flask', slot: 240, base: '약병 던지기', names: Object.freeze(['약병 던지기', '화염 약병 던지기', '냉기 약병 던지기', '번개 약병 던지기', '카오스 약병 던지기']), baseDmg: 1, tags: ['attack', 'projectile', 'potion', 'dexterity', 'intelligence'], grid: { kind: 'blast', range: 5, radius: 0 },
        pattern: { mode: 'lob', kind: 'blast', fixed: true }, desc: '작은 약병을 던져 5칸 안의 적 하나를 맞힙니다.' }),
    Object.freeze({ family: 'censer', slot: 250, base: '향로 치기', names: Object.freeze(['향로 치기', '화염 향로 치기', '냉기 향로 치기', '번개 향로 치기', '카오스 향로 치기']), baseDmg: 1, tags: ['attack', 'melee', 'strength', 'intelligence'], grid: { kind: 'melee', range: 1 }, desc: '사슬에 매단 향로를 휘둘러 앞의 적 하나를 칩니다.' })
]);
/** 속성 자리(1~5)의 순서와 태그. 이름은 무기 줄의 names(같은 순서: 물리는 기본 이름, 나머지는 앞에 속성 이름)다. */
const BASIC_SKILL_ELEMENTS = Object.freeze([
    Object.freeze({ ele: 'phys', tags: ['physical'] }),
    Object.freeze({ ele: 'fire', tags: ['fire', 'elemental'] }),
    Object.freeze({ ele: 'cold', tags: ['cold', 'elemental'] }),
    Object.freeze({ ele: 'light', tags: ['lightning', 'elemental'] }),
    Object.freeze({ ele: 'chaos', tags: ['chaos'] })
]);
/** 기초 스킬 하나하나: { name, id(201~255), family(무기 계열), ele, weapon(무기 줄) }. */
const BASIC_SKILL_ROWS = Object.freeze(BASIC_SKILL_WEAPONS.flatMap(weapon => BASIC_SKILL_ELEMENTS.map((element, index) =>
    Object.freeze({ name: weapon.names[index], id: weapon.slot + index + 1, family: weapon.family, ele: element.ele, weapon, element }))));
BASIC_SKILL_ROWS.forEach(({ name, id, family, ele, weapon, element }) => {
    SKILL_DB[name] = { isGem: true, basicSkill: { id, family }, baseDmg: weapon.baseDmg, baseSpd: 1, leech: 0, crit: 5, dmgScale: 0.05, spdScale: 0.01, ele,
        targetMode: 'single', targets: 1, desc: weapon.desc, tags: [...weapon.tags, ...element.tags, 'single'],
        ...(weapon.pattern ? { projectilePattern: { ...weapon.pattern } } : {}),
        ...(weapon.spellFlat ? { spellFlatBase: weapon.spellFlat[0], spellFlatScale: weapon.spellFlat[1] } : {}) };
});
/** 사거리 증가 보조룬(2026-11-26 전달본 V3.24 후속)이 받는 룬: target 대상을 고르는 거리, travel 투사체와 파동이 나아가는 거리.
 * 전달본의 지원 목록 58개(이름 띄어쓰기는 게임 이름으로)와, 그 뒤 V3.25에서 같은 규칙(곧게 나는 투사체)에 드는 기공파다.
 * 룬의 rangeAxis가 되고 보조룬의 판정(modules/domain/support-runes.mjs)과 사거리 계산이 읽는다. */
const SKILL_RANGE_AXES = Object.freeze({
    travel: Object.freeze(['참격파', '부싯돌 베기', '공허 가르기', '얼음 창', '번개 창', '폭열 창탄', '서리 파동', '빙결 파열창', '관통 사격', '연발 사격', '추적 사격', '절대 영도',
        ...BASIC_SKILL_WEAPONS.filter(row => ['bow', 'orb'].includes(row.family)).flatMap(row => row.names), '기공파']),
    target: Object.freeze(['전도성 난격', '독창 투척', '화염 부패', '빙결 침식', '뇌운 낙뢰', '심연 전염', '암흑 파열', '중력 붕괴', '화염 폭풍핵', '천뢰 분기', '유성 낙화', '난타 눈보라',
        '번개 각인', '화살비', '작살화살', '암살', '시간의 사선', '그림자 점멸', '차원찢기', '향로구름', '탐욕 파문', '거둬 가는 종', '탄성 플라스크', '폭발 혼합물', '과냉각 혼합물',
        '빈 플라스크', '석화 혼합물', '계약', '병에 담긴 번개', '연금 가마솥', '바위 플라스크', ...BASIC_SKILL_WEAPONS.find(row => row.family === 'flask').names])
});
for (const [axis, names] of Object.entries(SKILL_RANGE_AXES)) for (const name of names) SKILL_DB[name].rangeAxis = axis;
/** 지운 룬 → 그 룬을 가진 저장이 대신 받는 룬 (2026-10-13 사용자: "인계에 없는 룬 5개는 삭제해줘". 스킬 이펙트 인계가 뺀 다섯 룬이다).
 * 룬 기록(레벨, 강화, 품질, 각성, 각인)은 대신 받는 룬으로 옮기고, 그 룬을 이미 가졌으면 더 자란 쪽을 남긴다
 * (js/save-migration-wisp-summons.js: 예전 소환 룬을 위습 룬으로 옮긴 길을 같이 쓴다). 끼고 있던 자리도 대신 받는 룬이 잇는다.
 * 고른 기준은 같은 속성과 같은 갈래(근접 공격, 주문, 이동기)다. 공중강타는 인계의 결정대로 방패 돌진이 대신한다. */
const RETIRED_GEM_SUCCESSORS = Object.freeze({
    '삼원 파동': '화염 폭풍핵', '뇌격 삼연타': '번개 타격', '집중 광선': '천뢰 분기', '공허 절삭광': '암흑 파열', '공중강타': '돌진',
    // 2026-10-17 스킬룬 인계(v32): 같은 번호의 이름이 바뀐 룬 9종(기록이 그대로 옮겨 간다)
    '연속 베기': '이중 베기', '묵직한 강타': '강타', '흡혈 타격': '흡혈 관통', '암살자의 일격': '기습 공격', '회오리바람': '회오리',
    '공허 베기': '공허 가르기', '불멸의 진동': '대지의 함성', '룬 지뢰': '번개 각인', '광창 강림': '신성한 기도',
    // 같은 인계가 지운 9종: 같은 속성, 같은 갈래(무기 무관 공격 → 함성, 근접, 투사체, 이동기)에서 고른 대신 받는 룬
    '서리 폭발': '서리바람 내지르기', '연쇄 폭풍': '신성한 기도', '인과': '대지의 함성', '지진 파쇄': '강타', '용암 강타': '폭발성 타격',
    '혈기 폭쇄': '흡혈 관통', '독니 사출': '독창 투척', '방패 투척': '참격파', '방패 돌진': '돌진',
    // 2026-10-19 스킬룬 인계(v36)가 지운 용화 숨결: 같은 속성에서 여러 번 치는 범위 주문
    '용화 숨결': '화염 폭풍핵',
    // 2026-10-20 스킬룬 인계(v42)가 지운 원소 포션 투척: 같은 플라스크 전용, 떨어진 자리를 치는 범위 룬
    '원소 포션 투척': '폭발 혼합물',
    // 2026-11-01 스킬 전체 전달본 V3.6이 지운 분광 위습: 같은 번개 위습이 잇는다
    '분광 위습 소환': '번개 위습 소환',
    // 2026-11-08 전달본 V3.13이 지운 정화의 집행: 같은 향로 전용, 화염 피해를 주는 범위 공격인 탐욕 파문이 잇는다
    '정화의 집행': '탐욕 파문',
    // 2026-11-13 사용자 "대검 전용 이동 스킬이 필요 … 도약강타를 삭제 … 강림": 같은 대검 전용 이동기 강림이 잇는다(2026-11-27 반영)
    '도약 강타': '강림'
});
/** 지운 보조스킬룬: 대신 받는 룬 없이 저장에서 걷어 낸다(js/save-migrations.js dropRetiredSupportGems).
 * 2026-10-23 사용자 "방패 공명: 보조 스킬 룬 삭제"(방패가 완갑이 된 뒤). */
const RETIRED_SUPPORT_GEMS = Object.freeze(['방패 공명']);


// 각성 룬 효과(각성 룬 변환 뒤, 2026-10-18 사용자 결정으로 룬 Lv.20 특전을 옮김). 앞의 셋은 능력치에(getActiveSkillStats), 강타는
// 치명타 적중에(getGemCritHitPerkMul) 붙는다. 룬 툴팁과 각성 룬 변환 칸도 이 표를 읽는다.
const GEM_AWAKENED_PERKS = Object.freeze({
    '이중 베기': Object.freeze({ stat: 'spd', mul: 1.2, label: '공격 속도 ×1.2' }),
    '흡혈 관통': Object.freeze({ stat: 'leech', mul: 2, label: '흡혈 ×2' }),
    '기습 공격': Object.freeze({ stat: 'crit', add: 15, label: '치명타 확률 +15%' }),
    '강타': Object.freeze({ critHitMul: 1.3, label: '치명타 적중 피해 30% 증폭' })
});


/** 스킬룬 계열 → 쓸 수 있는 무기 자세(data/stage-view.js STAGE_VIEW.stances). 2026-10-17 스킬룬 인계(v32) §4의 사용자 결정: 근접 = 맨손, 대검,
 * 한손검, 향로 / 투사체 = 활, 오브, 한손검 / 주문, 위습 = 맨손 제외 / 함성 = 일곱 무기 모두 / 전용 = 그 무기만. 이동기는 전용 무기로만 쓴다:
 * 돌진, 섬머솔트 슬래시, 강림(지운 도약 강타의 자리)은 대검 전용(2026-10-20 사용자 결정, 비어 있던 대검 전용 자리), 전도성 난격은 근접 무기 넷이 함께 쓴다.
 * 기본 공격은 어느 무기로나 쓴다.
 * 무기 이름은 2026-10-20 스킬룬 전달본 v42를 따른다(새 그림이 방패 없는 양손 대검과 한손검이라 검방패, 단검 표기를 되돌렸다). */
const SKILL_RUNE_WEAPONS = Object.freeze({
    melee: Object.freeze(['unarmed', 'greatsword', 'sword', 'censer']),
    shout: Object.freeze(['unarmed', 'greatsword', 'sword', 'bow', 'orb', 'flask', 'censer']),
    projectile: Object.freeze(['sword', 'bow', 'orb']),
    spell: Object.freeze(['greatsword', 'sword', 'bow', 'orb', 'flask', 'censer']),
    wisp: Object.freeze(['greatsword', 'sword', 'bow', 'orb', 'flask', 'censer']),
    servant: Object.freeze(['greatsword', 'sword', 'bow', 'orb', 'flask', 'censer']),
    greatsword: Object.freeze(['greatsword']), bow: Object.freeze(['bow']), sword: Object.freeze(['sword']), orb: Object.freeze(['orb']),
    censer: Object.freeze(['censer']), flask: Object.freeze(['flask']),
    // 2026-11-26 전달본 V3.25의 맨손 전용(기공파, 야만스러운 난격): 무기를 벗어야 쓴다
    unarmed: Object.freeze(['unarmed'])
});
/** 룬 → 계열(인계의 66종 그대로). 여기에 없는 룬(기본 공격)은 무기를 가리지 않는다. */
const SKILL_RUNE_FAMILY = Object.freeze({
    // melee
    '이중 베기': 'melee',
    '강타': 'melee',
    '흡혈 관통': 'melee',
    '기습 공격': 'melee',
    '회오리': 'melee',
    '참격파': 'melee',
    '올려 베기': 'melee',
    '화염 참격': 'melee',
    '불사르기': 'melee',
    '부싯돌 베기': 'melee',
    '폭발성 타격': 'melee',
    '서리베기': 'melee',
    '얼어붙은 고리': 'melee',
    '혹한의 지진': 'melee',
    '번개 타격': 'melee',
    '피뢰침': 'melee',
    '신성한 단두대': 'melee',
    '전도성 난격': 'melee',
    '공허 가르기': 'melee',
    // shout
    '대지의 함성': 'shout',
    '불씨의 함성': 'shout',
    '서리바람 내지르기': 'shout',
    '신성한 기도': 'shout',
    '공허의 빙의': 'shout',
    // projectile
    '얼음 창': 'projectile',
    '독창 투척': 'projectile',
    '번개 창': 'projectile',
    '폭열 창탄': 'projectile',
    // spell
    '화염 부패': 'spell',
    '빙결 침식': 'spell',
    '서리 파동': 'spell',
    '뇌운 낙뢰': 'spell',
    '심연 전염': 'spell',
    '암흑 파열': 'spell',
    '중력 붕괴': 'spell',
    '화염 폭풍핵': 'spell',
    '빙결 파열창': 'spell',
    '천뢰 분기': 'spell',
    '유성 낙화': 'spell',
    '난타 눈보라': 'spell',
    '번개 각인': 'spell',
    '시간 가속': 'spell',
    // wisp
    '화염 위습 소환': 'wisp',
    '냉기 위습 소환': 'wisp',
    '번개 위습 소환': 'wisp',
    '물리 위습 소환': 'wisp',
    '카오스 위습 소환': 'wisp',
    // servant(사역룬 가호, 2026-10-24 v54): 위습과 같이 맨손으로는 쓰지 못한다
    '장군의 가호': 'servant',
    '화염의 가호': 'servant',
    '한기의 가호': 'servant',
    '낙뢰의 가호': 'servant',
    '심연의 가호': 'servant',
    '수액의 가호': 'servant',
    '탐욕의 광기': 'servant',
    // bow
    '관통 사격': 'bow',
    '연발 사격': 'bow',
    '추적 사격': 'bow',
    '화살비': 'bow',
    '작살화살': 'bow',
    // greatsword
    '돌진': 'greatsword',
    '강림': 'greatsword',
    '섬머솔트 슬래시': 'greatsword',
    '특이점 분리': 'greatsword',
    '일섬': 'greatsword',
    // sword
    '암살': 'sword',
    '그림자 점멸': 'sword',
    '시간의 사선': 'sword',
    '독사의 춤': 'sword',
    // orb
    '차원찢기': 'orb',
    '절대 영도': 'orb',
    '전도성 형상체': 'orb',
    '계약': 'orb',
    '영혼 흡수': 'orb',
    // unarmed
    '기공파': 'unarmed',
    '야만스러운 난격': 'unarmed',
    // censer
    '신성한 안개': 'censer',
    '파문심판': 'censer',
    '향로구름': 'censer',
    '거둬 가는 종': 'censer',
    '탐욕 파문': 'censer',
    '판결-유죄': 'censer',
    '불의 세례': 'censer',
    // flask
    '탄성 플라스크': 'flask',
    '폭발 혼합물': 'flask',
    '과냉각 혼합물': 'flask',
    '빈 플라스크': 'flask',
    '바위 플라스크': 'flask',
    '석화 혼합물': 'flask',
    '병에 담긴 번개': 'flask',
    '연금 가마솥': 'flask',
    // 기초 스킬: 제 무기 전용
    ...Object.fromEntries(BASIC_SKILL_ROWS.map(row => [row.name, row.family]))
});
/** 룬 요구 레벨(2026-11-02 사용자: 룬의 특이함, 강력함, 고급짐으로 17, 37, 67. 각 무기의 기본 룬은 제한 없음. 보조룬은 연속 발동처럼 고급진 룬만 60, 101).
 * 여기에 없는 룬은 제한이 없다. 기초 스킬(BASIC_SKILL_ROWS)과 액트 보상 룬은 넣지 않는다. 얻거나 사는 데에는 제한이 없고 장착만 막는다
 * (js/skills.js canUseSkillWithCurrentEquipment, js/support-runes.js conflictReason). */
const SKILL_RUNE_LEVEL_REQ = Object.freeze(Object.fromEntries(Object.entries({
    17: ['회오리', '참격파', '올려 베기', '추적 사격', '빙결 파열창', '천뢰 분기',
        '시간의 사선', '석화 혼합물', '돌진', '그림자 점멸', '작살화살', '향로구름', '바위 플라스크', '차원찢기', '수액 골렘 소환', '공허의 빙의', '병에 담긴 번개', '거둬 가는 종',
        '영혼 흡수'],
    37: ['공허 가르기', '불사르기', '폭발성 타격', '혹한의 지진', '전도성 난격', '화염 폭풍핵', '유성 낙화', '난타 눈보라', '번개 각인', '화살비', '강림', '폭발 혼합물', '과냉각 혼합물',
        '파문심판', '화염의 가호', '한기의 가호', '낙뢰의 가호', '심연의 가호', '수액의 가호', '절대 영도', '특이점 분리', '연금 가마솥', '탐욕 파문', '판결-유죄',
        '계약', '야만스러운 난격', '불의 세례', '독사의 춤'],
    67: ['신성한 단두대', '신성한 기도', '암살', '섬머솔트 슬래시', '시간 가속', '장군의 가호', '전도성 형상체', '일섬', '탐욕의 광기']
}).flatMap(([level, names]) => names.map(name => [name, Number(level)]))));
/** 일반 룬보다 드물게 뽑히는 룬의 무게 배율(js/skills.js getSkillRuneRewardWeight). */
const SKILL_RUNE_DROP_WEIGHTS = Object.freeze({ '탐욕의 광기': 0.02 });
const SUPPORT_RUNE_LEVEL_REQ = Object.freeze(Object.fromEntries(Object.entries({
    37: ['추가 표적', '연쇄 타격'],
    60: ['갈래 투사체', '연쇄 투사체', '넓은 판정', '터지는 시체', '처형', '유지 시전', '집속', '분쇄의 일격', '비전 증폭', '화염 공명', '냉기 공명', '번개 공명', '혼돈 공명'],
    101: ['이중 발동', '이중 시전', '증원']
}).flatMap(([level, names]) => names.map(name => [name, Number(level)]))));
/** 낀 무기의 대분류(data/weapon-categories.js) → 무기 자세. 한손검(scimitar)은 방패를 함께 껴도 한손검 자세다(2026-10-20 새 그림에는 방패를 든 자세가 없다).
 * 무대의 주인공 그림(js/canvas-stage-actors.js)도 이 표로 자세를 정한다. */
const SKILL_RUNE_STANCE_BY_CATEGORY = Object.freeze({ greatsword: 'greatsword', scimitar: 'sword', shortbow: 'bow', orb: 'orb', flask: 'flask', censer: 'censer' });
const SKILL_RUNE_STANCE_LABELS = Object.freeze({ unarmed: '맨손', greatsword: '대검', sword: '한손검', bow: '활', orb: '오브', flask: '플라스크', censer: '향로' });
/** 지금 무기로 못 쓰는 룬의 카드와 알림에 붙는 이유(계열마다). 전용 계열은 그 무기 이름이 붙는다. */
const SKILL_RUNE_WEAPON_NOTES = Object.freeze({ melee: '근접 무기 필요', projectile: '활, 오브, 한손검 필요', spell: '무기 필요', wisp: '무기 필요', servant: '무기 필요' });
/** 패시브 트리의 무기 조건 줄(2026-11-01 사용자: "오브 사용 시" 옵션). id는 자세 + 능력치(swordCrit, bowProjectileChain)이고, 그 자세로 든 동안만 바탕 능력치로 더한다(js/utils.js addPassiveLineToBucket). */
const WEAPON_CONDITION_BASE_STATS = Object.freeze(['pctDmg', 'attackPctDmg', 'spellPctDmg', 'dotPctDmg', 'crit', 'critDmg', 'aspd', 'ds', 'minDmgRoll', 'maxDmgRoll', 'physIgnore', 'move',
    'bleedChance', 'igniteChance', 'poisonChance', 'leech', 'pctHp', 'cooldownRecovery', 'projectileExtraShots', 'projectileChain']);
const WEAPON_CONDITION_STATS = Object.freeze(Object.fromEntries(Object.keys(SKILL_RUNE_STANCE_LABELS).filter(stance => stance !== 'unarmed')
    .flatMap(stance => WEAPON_CONDITION_BASE_STATS.map(stat => [`${stance}${stat[0].toUpperCase()}${stat.slice(1)}`, Object.freeze({ stance, stat })]))));


/** 보조스킬룬 그림판의 칸 순서(assets/ui/support-rune-icons-32.png와 -64.png, 10열 6행, 전달본 support-001부터). 방패 공명은 없앤 룬이지만
 * 그림판의 자리를 지킨다. 룬 화면(js/support-gem-sigil-ui.js)과 액트 보상 창(js/passives.js actRewardChoiceLook)이 함께 쓴다. */
const SUPPORT_RUNE_ART_ORDER = Object.freeze([
    '근접 물리 피해', '투사체 강화', '원소 집중', '범위 피해', '지속 확산', '화염 주입', '냉기 증폭', '번개 전도', '혼돈 전환', '화염 공명',
    '냉기 공명', '번개 공명', '혼돈 공명', '카오스 잠식', '분쇄의 일격', '비전 증폭', '방패 공명', '지뢰 증폭', '연금 촉매', '기동 타격',
    '집중 유지', '소환수 피해 증폭', '소환수 생명력', '가속', '날카로움', '무자비', '연속타격', '생명력 흡수', '갑주 파쇄', '저항 침식',
    '재생 억제', '정밀 하한', '과충전 상한', '잔향', '소환수 가속', '소환수 예리함', '소환수 무자비', '화염 변환', '냉기 변환', '번개 변환',
    '카오스 변환', '이중 발동', '이중 시전', '갈래 투사체', '연쇄 투사체', '휩쓸기', '꿰뚫기', '넓은 판정', '밀어내기', '투척',
    '지뢰 설치', '강타화', '잔불', '유지 시전', '분산', '집속', '불붙이기', '터지는 시체', '처형', '증원',
    // 2026-11-26 전달본 V3.24 후속의 사각 아이콘(일곱째 줄 첫 칸, 그림판의 다른 칸과 테가 다르다)
    '사거리 증가'
]);
/** 능력치 → 계열 색(css/gem-loadout.css .is-tone-*): 보조스킬룬과 액트 보상 능력치가 함께 쓴다. */
const STAT_TONES = Object.freeze({
    aspd: 'speed', move: 'speed', ds: 'speed', crit: 'crit', critDmg: 'crit',
    meleePctDmg: 'phys', projectilePctDmg: 'phys', aoePctDmg: 'phys', slamPctDmg: 'phys', shieldPctDmg: 'phys', mobilityPctDmg: 'phys', physIgnore: 'phys', minDmgRoll: 'phys', maxDmgRoll: 'phys',
    elementalPctDmg: 'elemental', resPen: 'elemental', firePctDmg: 'fire', coldPctDmg: 'cold', lightPctDmg: 'lightning', chaosPctDmg: 'chaos',
    resF: 'fire', resC: 'cold', resL: 'lightning', resChaos: 'chaos', dotPctDmg: 'chaos', chaosErosion: 'chaos', regenSuppress: 'chaos',
    leech: 'life', regen: 'life', dr: 'guard', summonPctDmg: 'summon', summonAspd: 'summon', summonCrit: 'summon', summonCritDmg: 'summon', summonHpPct: 'summon', summonGuardRedirectPct: 'summon',
    echoPower: 'arcane', spellFlatPct: 'arcane', channelingPctDmg: 'arcane', minePctDmg: 'fire', potionPctDmg: 'life',
    resAll: 'elemental', pctHp: 'life', gemLevel: 'arcane', suppCap: 'arcane'
});
/** 체감형 보조스킬룬은 stat이 아니라 동작으로 색을 고른다. */
const SUPPORT_RUNE_BEHAVIOR_TONES = Object.freeze({
    '추가 표적': 'speed', '연쇄 타격': 'lightning',
    '화염 변환': 'fire', '냉기 변환': 'cold', '번개 변환': 'lightning', '카오스 변환': 'chaos', '이중 발동': 'phys', '이중 시전': 'arcane', '갈래 투사체': 'phys', '연쇄 투사체': 'lightning',
    '휩쓸기': 'phys', '꿰뚫기': 'crit', '넓은 판정': 'arcane', '밀어내기': 'guard', '투척': 'speed', '지뢰 설치': 'arcane', '강타화': 'crit', '잔불': 'fire',
    '유지 시전': 'speed', '분산': 'arcane', '집속': 'crit', '불붙이기': 'life', '터지는 시체': 'chaos', '처형': 'crit', '증원': 'summon',
    '사거리 증가': 'arcane'
});



// signature 스킬은 전용 이미지 프레임을 재생한다. 모든 액티브 룬을 명시하여 누락을 검사한다.
const SKILL_GEM_VFX_PROFILES = Object.freeze({
    '탄성 플라스크': {family:'worldTree',scale:1,impactVfx:false},
    '신성한 기도': {family:'worldTree',scale:1,impactVfx:false},
    '시간 가속': {family:'worldTree',scale:1,impactVfx:false},
    '폭발 혼합물': {family:'worldTree',scale:1,impactVfx:false},
    '과냉각 혼합물': {family:'worldTree',scale:1,impactVfx:false},
    '빈 플라스크': {family:'worldTree',scale:1,impactVfx:false},
    '바위 플라스크': {family:'worldTree',scale:1,impactVfx:false},
    '추적 사격': {family:'worldTree',scale:1,impactVfx:false},
    '석화 혼합물': {family:'worldTree',scale:1,impactVfx:false},
    '시간의 사선': {family:'worldTree',scale:1,impactVfx:false},
    '절대 영도': {family:'worldTree',scale:1,impactVfx:false},
    '전도성 형상체': {family:'worldTree',scale:1,impactVfx:false},
    '특이점 분리': {family:'worldTree',scale:1,impactVfx:false},
    '일섬': {family:'worldTree',scale:1,impactVfx:false},
    '공허의 빙의': {family:'worldTree',scale:1,impactVfx:false},
    '병에 담긴 번개': {family:'worldTree',scale:1,impactVfx:false},
    '연금 가마솥': {family:'worldTree',scale:1,impactVfx:false},
    '거둬 가는 종': {family:'worldTree',scale:1,impactVfx:false},
    '탐욕 파문': {family:'worldTree',scale:1,impactVfx:false},
    '판결-유죄': {family:'worldTree',scale:1,impactVfx:false},
    '계약': {family:'worldTree',scale:1,impactVfx:false},
    '영혼 흡수': {family:'worldTree',scale:1,impactVfx:false},
    '기공파': {family:'worldTree',scale:1,impactVfx:false},
    '야만스러운 난격': {family:'worldTree',scale:1,impactVfx:false},
    '불의 세례': {family:'worldTree',scale:1,impactVfx:false},
    '독사의 춤': {family:'worldTree',scale:1,impactVfx:false},
    '강림': {family:'worldTree',scale:1,impactVfx:false},
    '신성한 안개': {family:'worldTree',scale:1,impactVfx:false},
    '파문심판': {family:'worldTree',scale:1,impactVfx:false},
    '암살': {family:'worldTree',scale:1,impactVfx:false},
    '차원찢기': {family:'worldTree',scale:1,impactVfx:false},
    '향로구름': {family:'worldTree',scale:1,impactVfx:false},
    '작살화살': {family:'worldTree',scale:1,impactVfx:false},
    '기본 공격': { family: 'slash', scale: 0.82 },
    '이중 베기': { family: 'continuousSlash', scale: 1, repeats: 1, impactAccentVfx: false },
    '강타': { family: 'slam', scale: 0.92, sigil: 2 },
    '흡혈 관통': { family: 'slash', scale: 0.78, accent: 'blood', sigil: 3 },
    '기습 공격': { family: 'iai', scale: 0.92, sharp: true, sigil: 4 },
    '회오리': { family: 'whirlwind', scale: 1.02, sigil: 5 },
    '번개 타격': { family: 'chain', primaryFamily: 'slash', scale: 0.86, sigil: 6 },
    '얼음 창': { family: 'projectile', scale: 0.92, sigil: 7 },
    '화염 참격': { family: 'slash', scale: 0.9, sigil: 8 },
    '독창 투척': { family: 'projectile', scale: 0.82, sigil: 9 },
    '번개 창': { family: 'projectile', scale: 0.9, impactVfx: false, sigilVfx: false, sigil: 11 },
    '관통 사격': { family: 'projectile', scale: 0.86, sigil: 14 },
    '공허 가르기': { signature: 'voidSlash', family: 'slash', impactVfx: false, scale: 0.94, sigil: 16 },
    '대지의 함성': { signature: 'resonance', impactVfx: false, family: 'burst', scale: 0.98, sigil: 18 },
    '화염 부패': { signature: 'decay', impactVfx: false, family: 'dot', scale: 1.04, sigil: 19 },
    '빙결 침식': { signature: 'erosion', impactVfx: false, family: 'dot', scale: 0.98, sigil: 20 },
    '서리 파동': { family: 'burst', scale: 0.92, sigil: 21 },
    '뇌운 낙뢰': { family: 'stormStrike', scale: 0.96, impactParticles: false, impactAccentVfx: false, maxActiveImpacts: 4, sigilVfx: false, sigil: 22 },
    '심연 전염': { signature: 'infection', impactVfx: false, family: 'dot', scale: 1.02, sigil: 23 },
    '연발 사격': { family: 'projectile', scale: 0.7, sigil: 25 },
    '폭열 창탄': { family: 'projectile', scale: 0.9, sigil: 26 },
    '암흑 파열': { family: 'burst', scale: 0.84, sigil: 27 },
    '중력 붕괴': { signature: 'gravity', impactVfx: false, family: 'burst', scale: 0.96, sigil: 28 },
    '화염 폭풍핵': { signature: 'fireCore', family: 'fireCore', scale: 0.74, impactVfx: false, sigil: 29 },
    '빙결 파열창': { family: 'projectile', scale: 0.94, sigil: 30 },
    '천뢰 분기': { signature: 'fork', family: 'chain', scale: 0.98, sigil: 31 },
    '유성 낙화': { family: 'slam', scale: 1.18, sigil: 34 },
    '난타 눈보라': { signature: 'blizzard', family: 'blizzard', scale: 0.84, repeats: 1, impactVfx: false, sigil: 35 },
    '번개 각인': { signature: 'mine', family: 'mine', scale: 0.98, impactVfx: false, sigil: 43 },
    '그림자 점멸': { signature: 'blink', family: 'iai', scale: 1.0, accent: 'chaos', sigil: 46 },
    '참격파': { family: 'slash', scale: 0.96 },
    '올려 베기': { family: 'slash', scale: 0.9 },
    '돌진': { signature: 'charge', family: 'charge', scale: 1.0, sigilVfx: false, impactAccentVfx: false },
    '섬머솔트 슬래시': { family: 'slash', scale: 1.0 },
    '불사르기': { family: 'slash', scale: 1.0 },
    '부싯돌 베기': { family: 'projectile', scale: 0.9 },
    '폭발성 타격': { family: 'slam', scale: 0.92 },
    '피뢰침': { family: 'burst', scale: 0.96 },
    '신성한 단두대': { family: 'burst', scale: 0.96 },
    '전도성 난격': { family: 'slash', scale: 0.86 },
    '서리베기': { family: 'slash', scale: 0.9 },
    '얼어붙은 고리': { family: 'whirlwind', scale: 0.96 },
    '혹한의 지진': { family: 'slam', scale: 1.0 },
    '불씨의 함성': { family: 'burst', scale: 0.98 },
    '서리바람 내지르기': { family: 'burst', scale: 0.98 },
    '화살비': { family: 'burst', scale: 0.96 },
    '화염 위습 소환': { family: 'summon', scale: 0.8, impactVfx: false },
    '냉기 위습 소환': { family: 'summon', scale: 0.8, impactVfx: false },
    '번개 위습 소환': { family: 'summon', scale: 0.8, impactVfx: false },
    '물리 위습 소환': { family: 'summon', scale: 0.8, impactVfx: false },
    '카오스 위습 소환': { family: 'summon', scale: 0.8, impactVfx: false },
    // 기초 스킬은 무대의 새 연출이 그린다(data/stage-skill-vfx.js 201~255)
    ...Object.fromEntries(BASIC_SKILL_ROWS.map(row => [row.name, { family: 'worldTree', scale: 1, impactVfx: false }]))
});



// Skill effect textures are data, shared by the runtime manifest and the asset editor.
const SKILL_AREA_VFX_ASSETS = Object.freeze({
    skillFxWorldTree: 'assets/effects/world-tree-skills-v338.webp',
    skillFxBasicSlash: 'assets/effects/basic-slash-sheet.png',
    skillFxDoubleSlash: 'assets/effects/double-slash-sheet.png',
    skillFxGravitySheet: 'assets/effects/pixel-gravity-sheet-v1.png',
    skillFxFrostErosionSheet: 'assets/effects/pixel-frost-erosion-sheet-v2.png',
    skillFxFireCoreSheet: 'assets/effects/pixel-fire-core-sheet-v1.png',
    skillFxDecaySheet: 'assets/effects/pixel-flame-decay-sheet-v1.png',
    skillFxAbyssSheet: 'assets/effects/pixel-abyss-contagion-sheet-v1.png',
    skillFxSignatureLava: 'assets/effects/skill-lava-sheet-v1.png',
    skillFxSignatureVoidSlash: 'assets/effects/skill-voidSlash-sheet-v1.png',
    skillFxSignatureBlood: 'assets/effects/skill-blood-sheet-v1.png',
    skillFxSignatureChainStorm: 'assets/effects/skill-chainStorm-sheet-v1.png',
    skillFxSignatureResonance: 'assets/effects/skill-resonance-sheet-v1.png',
    skillFxSignatureFork: 'assets/effects/skill-fork-sheet-v1.png',
    skillFxSignatureBlizzard: 'assets/effects/skill-blizzard-sheet-v1.png',
    skillFxSignatureMine: 'assets/effects/skill-mine-sheet-v1.png',
    skillFxSignatureCharge: 'assets/effects/skill-charge-sheet-v1.png',
    skillFxSignatureBlink: 'assets/effects/skill-blink-sheet-v1.png',
    skillFxRadialWave: 'assets/effects/skill-radial-wave-v1.png',
    skillFxEarthCrack: 'assets/effects/pixel-earth-crack-v1.png'
});


/** Sprite definitions share a 4x4 grid; hitStart separates preparation from release frames.
 * Layout changes only image placement; the combat snapshot still owns collision and clipping.
 * @typedef {{asset:string,layout:string,hitStart:number,alpha:number,hold?:boolean,staticFrame?:boolean}} SkillSignatureSprite
 * @type {Readonly<Record<string,SkillSignatureSprite>>}
 */
const SKILL_SIGNATURE_SPRITES = Object.freeze({
    gravity: {asset:'skillFxGravitySheet',layout:'area',hitStart:7,alpha:0.72},
    erosion: {asset:'skillFxFrostErosionSheet',layout:'area',hitStart:7,alpha:0.72,staticFrame:true},
    decay: {asset:'skillFxDecaySheet',layout:'area',hitStart:7,alpha:0.8},
    infection: {asset:'skillFxAbyssSheet',layout:'link',hitStart:7,alpha:0.8},
    fireCore: {asset:'skillFxFireCoreSheet',layout:'area',hitStart:7,alpha:0.78,hold:true},
    lava: {asset:'skillFxSignatureLava',layout:'cone',hitStart:4,alpha:0.95},
    voidSlash: {asset:'skillFxSignatureVoidSlash',layout:'line',hitStart:4,alpha:0.95},
    blood: {asset:'skillFxSignatureBlood',layout:'area',hitStart:4,alpha:0.9},
    chainStorm: {asset:'skillFxSignatureChainStorm',layout:'link',hitStart:4,alpha:0.95},
    resonance: {asset:'skillFxSignatureResonance',layout:'wave',hitStart:4,alpha:0.65},
    fork: {asset:'skillFxSignatureFork',layout:'link',hitStart:4,alpha:0.95},
    blizzard: {asset:'skillFxSignatureBlizzard',layout:'area',hitStart:4,alpha:0.65,hold:true},
    mine: {asset:'skillFxSignatureMine',layout:'area',hitStart:4,alpha:0.9},
    charge: {asset:'skillFxSignatureCharge',layout:'impact',hitStart:4,alpha:0.95},
    blink: {asset:'skillFxSignatureBlink',layout:'impact',hitStart:4,alpha:0.92},
});


// 룬 아이콘(2026-10-19 스킬룬 인계 v36: 사용자가 PixelLab으로 만든 65종, 64×64, 테의 효과가 속성을 나타낸다).
// 경로를 한 곳에서 관리해 카드, 툴팁, 각인 오버레이, HUD 칸, 상점이 같은 그림을 쓴다.
const SKILL_GEM_ART_PATHS = Object.freeze({
    '탄성 플라스크': 'assets/gems/runes/044_ricochet-flask.png',
    '신성한 기도': 'assets/gems/runes/045_divine-prayer.png',
    '시간 가속': 'assets/gems/runes/046_quickening.png',
    '폭발 혼합물': 'assets/gems/runes/047_volatile-mixture.png',
    '과냉각 혼합물': 'assets/gems/runes/048_supercooled-mixture.png',
    '빈 플라스크': 'assets/gems/runes/049_shattering-flask.png',
    '신성한 안개': 'assets/gems/runes/050_sacred-haze.png',
    '파문심판': 'assets/gems/runes/051_ripple-judgment.png',
    '암살': 'assets/gems/runes/052_assassinate.png',
    '이중 베기': 'assets/gems/runes/001_cross-cut.png',
    '강타': 'assets/gems/runes/002_heavy-blow.png',
    '흡혈 관통': 'assets/gems/runes/003_sanguine-pierce.png',
    '기습 공격': 'assets/gems/runes/004_ambush.png',
    '회오리': 'assets/gems/runes/005_whirlwind.png',
    '번개 타격': 'assets/gems/runes/006_thunderstrike.png',
    '얼음 창': 'assets/gems/runes/007_ice-lance.png',
    '화염 참격': 'assets/gems/runes/008_flame-slash.png',
    '독창 투척': 'assets/gems/runes/009_venom-javelin.png',
    '번개 창': 'assets/gems/runes/011_thunder-lance.png',
    '관통 사격': 'assets/gems/runes/014_piercing-shot.png',
    '공허 가르기': 'assets/gems/runes/016_void-rend.png',
    '대지의 함성': 'assets/gems/runes/018_earthen-roar.png',
    '화염 부패': 'assets/gems/runes/019_cinder-rot.png',
    '빙결 침식': 'assets/gems/runes/020_creeping-frost.png',
    '서리 파동': 'assets/gems/runes/021_frost-wave.png',
    '뇌운 낙뢰': 'assets/gems/runes/022_stormcloud.png',
    '심연 전염': 'assets/gems/runes/023_abyssal-plague.png',
    '연발 사격': 'assets/gems/runes/025_spread-shot.png',
    '폭열 창탄': 'assets/gems/runes/026_blast-lance.png',
    '암흑 파열': 'assets/gems/runes/027_dark-rupture.png',
    '중력 붕괴': 'assets/gems/runes/028_gravity-collapse.png',
    '화염 폭풍핵': 'assets/gems/runes/029_firestorm-core.png',
    '빙결 파열창': 'assets/gems/runes/030_shatter-lance.png',
    '천뢰 분기': 'assets/gems/runes/031_forked-heavens.png',
    '유성 낙화': 'assets/gems/runes/034_meteorfall.png',
    '난타 눈보라': 'assets/gems/runes/035_hailstorm.png',
    '번개 각인': 'assets/gems/runes/037_thunder-sigil.png',
    '그림자 점멸': 'assets/gems/runes/040_shadow-blink.png',
    '참격파': 'assets/gems/runes/060_blade-gale.png',
    '올려 베기': 'assets/gems/runes/061_rising-slash.png',
    '돌진': 'assets/gems/runes/062_onrush.png',
    '섬머솔트 슬래시': 'assets/gems/runes/064_somersault-slash.png',
    '불사르기': 'assets/gems/runes/065_immolate.png',
    '부싯돌 베기': 'assets/gems/runes/066_flintstrike.png',
    '폭발성 타격': 'assets/gems/runes/067_explosive-strike.png',
    '피뢰침': 'assets/gems/runes/068_lightning-rod.png',
    '신성한 단두대': 'assets/gems/runes/069_sacred-guillotine.png',
    '전도성 난격': 'assets/gems/runes/070_conductive-flurry.png',
    '서리베기': 'assets/gems/runes/071_rime-slash.png',
    '얼어붙은 고리': 'assets/gems/runes/072_frozen-ring.png',
    '혹한의 지진': 'assets/gems/runes/073_glacial-quake.png',
    '불씨의 함성': 'assets/gems/runes/074_ember-roar.png',
    '서리바람 내지르기': 'assets/gems/runes/075_frostwind-howl.png',
    '화살비': 'assets/gems/runes/076_arrowfall.png',
    '화염 위습 소환': 'assets/gems/runes/111_summon-ember-wisp.png',
    '냉기 위습 소환': 'assets/gems/runes/112_summon-frost-wisp.png',
    '번개 위습 소환': 'assets/gems/runes/113_summon-storm-wisp.png',
    '물리 위습 소환': 'assets/gems/runes/114_summon-iron-wisp.png',
    '카오스 위습 소환': 'assets/gems/runes/115_summon-void-wisp.png',
    // 사역룬 가호 6종: 인계 v54의 임시 아이콘(Claude가 코드로 그림, 정식 아이콘은 사용자 PixelLab 차례)
    '장군의 가호': 'assets/gems/runes/121_generals-blessing.png',
    '화염의 가호': 'assets/gems/runes/122_blessing-of-flame.png',
    '한기의 가호': 'assets/gems/runes/123_blessing-of-frost.png',
    '낙뢰의 가호': 'assets/gems/runes/124_blessing-of-thunder.png',
    '심연의 가호': 'assets/gems/runes/125_blessing-of-the-abyss.png',
    '수액의 가호': 'assets/gems/runes/126_blessing-of-sap.png',
    '차원찢기': 'assets/gems/runes/054_riftstep.png',
    '향로구름': 'assets/gems/runes/055_censer-cloud.png',
    '작살화살': 'assets/gems/runes/056_harpoon-arrow.png',
    '바위 플라스크': 'assets/gems/runes/077_rock-flask.png',
    '추적 사격': 'assets/gems/runes/078_tracking-shot.png',
    '석화 혼합물': 'assets/gems/runes/079_petrifying-mixture.png',
    '시간의 사선': 'assets/gems/runes/080_line-of-time.png',
    // 2026-11-08 전달본 V3.13의 새 룬(전달본에 아이콘이 없어 PixelLab으로 가운데 그림을 만들고 같은 속성 룬의 테를 그대로 썼다. 탐욕의 광기는 낙뢰의 가호 원판에 ᚠ를 그렸다)
    '절대 영도': 'assets/gems/runes/082_absolute-zero.png',
    '전도성 형상체': 'assets/gems/runes/083_conductive-form.png',
    '특이점 분리': 'assets/gems/runes/084_singularity-rift.png',
    '일섬': 'assets/gems/runes/085_issen.png',
    '공허의 빙의': 'assets/gems/runes/086_void-possession.png',
    '병에 담긴 번개': 'assets/gems/runes/087_bottled-lightning.png',
    '연금 가마솥': 'assets/gems/runes/088_alchemical-cauldron.png',
    '거둬 가는 종': 'assets/gems/runes/089_reaping-bell.png',
    '탐욕 파문': 'assets/gems/runes/090_ripple-of-greed.png',
    '판결-유죄': 'assets/gems/runes/091_verdict-guilty.png',
    // 2026-11-26 전달본 V3.24 후속의 64×64 도트 아이콘으로 바꿨다(낙뢰의 가호 원판에 ᚠ를 그린 예전 그림 대신). 96~99도 전달본 그림 그대로다.
    '탐욕의 광기': 'assets/gems/runes/127_madness-of-greed.png',
    '계약': 'assets/gems/runes/096_pact.png',
    '영혼 흡수': 'assets/gems/runes/097_soul-drain.png',
    '기공파': 'assets/gems/runes/098_ki-wave.png',
    '야만스러운 난격': 'assets/gems/runes/099_barbaric-flurry.png',
    // 2026-11-27: V3.24 전달본 그림판(신규_룬_아이콘)의 93~95 칸 그대로
    '불의 세례': 'assets/gems/runes/093_fire-baptism.png',
    '독사의 춤': 'assets/gems/runes/094_viper-dance.png',
    '강림': 'assets/gems/runes/095_descent.png',
    // 기초 스킬: 그 무기의 그림을 속성 룬 테두리 안에 넣은 아이콘(scripts/build-basic-skill-icons.js)
    ...Object.fromEntries(BASIC_SKILL_ROWS.map(row => [row.name, `assets/gems/runes/${row.id}_basic-${row.family}-${row.ele}.png`])),
});



// 스킬룬별 8x8 그리드 공격 범위 프로필.
// kind:
//  - melee: 플레이어 인접(range) 칸의 단일 대상만 타격
//  - arc:   플레이어 기준 대상 방향 전방 부채꼴(대상 칸 + 플레이어·대상 모두에 인접한 칸)
//  - nova:  플레이어 자신 중심 radius칸 이내 전부
//  - line:  플레이어에서 대상 방향 직선을 range칸까지 관통
//  - chain: range칸 이내 첫 대상 적중 후 jump칸 이내 다른 적으로 연쇄
//  - blast: range칸 이내 대상 칸 중심 radius칸 폭발(0이면 원거리 단일)
//  - cone:  대상 방향으로 빈틈없이 채운 부채꼴 숨결(중심선 range칸)
//  - fan:   대상 방향을 중심으로 rays개의 직선 투사체를 부채꼴로 발사
//  band: 옆으로만 친다(무대 그림이 옆으로 나가는 룬). kind 대신 주인공 줄과 위아래 band줄 안, 대상 쪽 옆 range칸 네모를 친다
//        (바로 위나 아래 칸 포함, js/combat-grid.js getGridBandAreaCells). 2026-10-17 사용자 "옆으로 두툼하게, 위아래 한 줄까지 맞게".
// range/jump는 체비셰프 거리다. radius는 shape로 circle/diamond/square/cross/diagonal/ring을 선택한다.
const SKILL_GRID_DB = {
    "탄성 플라스크": {"kind":"chain","range":9},
    "신성한 기도": {"kind":"nova","range":3,"radius":3,"shape":"square","impactRadius":0},
    "시간 가속": {"kind":"nova","range":3,"radius":3,"shape":"circle","distanceMetric":"euclidean"},
    "폭발 혼합물": {"kind":"blast","range":4,"radius":1,"shape":"square","distanceMetric":"euclidean"},
    "과냉각 혼합물": {"kind":"blast","range":4,"radius":3,"shape":"ring","distanceMetric":"euclidean"},
    "빈 플라스크": {"kind":"chain","range":4},
    "바위 플라스크": {"kind":"blast","range":5,"radius":1,"shape":"square"},
    "석화 혼합물": {"kind":"blast","range":4,"radius":1,"shape":"circle","distanceMetric":"euclidean"},
    '추적 사격': { kind: 'line', range: 8 },
    '시간의 사선': { kind: 'line', range: 6 },
    // 2026-11-08 전달본 V3.13의 새 룬(판정은 js/skill-gem-casts-v313.js가 따로 하고, 이 표는 범위 표시와 다가가기에 쓴다)
    '절대 영도': { kind: 'line', range: 6 },
    '전도성 형상체': { kind: 'nova', range: 3, radius: 3, shape: 'square' },
    '특이점 분리': { kind: 'line', range: 3, band: 4 },
    '일섬': { kind: 'line', range: 10, band: 1 },   // 판정(modules/combat/gem-extension-values.mjs ISSEN depth 1.6)과 같은 띠: band 0이면 10칸 안을 닿는다고 보고 줄을 맞추러 가지 않아 멈췄다
    '공허의 빙의': { kind: 'nova', range: 3, radius: 3, shape: 'circle', distanceMetric: 'euclidean' },
    '병에 담긴 번개': { kind: 'blast', range: 5, radius: 2, shape: 'circle', distanceMetric: 'euclidean' },
    '연금 가마솥': { kind: 'blast', range: 6, radius: 2.5, shape: 'circle', distanceMetric: 'euclidean' },
    '거둬 가는 종': { kind: 'blast', range: 6, radius: 3, shape: 'circle', distanceMetric: 'euclidean' },
    '탐욕 파문': { kind: 'blast', range: 5, radius: 2, shape: 'circle', distanceMetric: 'euclidean' },
    '판결-유죄': { kind: 'line', range: 3, band: 1 },
    // 2026-11-26 전달본 V3.24 후속과 V3.25(판정은 modules/combat/gem-extension-v325.mjs가 하고, 기공파는 곧은 투사체다)
    '계약': { kind: 'blast', range: 6, radius: 3, shape: 'circle', distanceMetric: 'euclidean' },
    '영혼 흡수': { kind: 'nova', range: 5, radius: 5, shape: 'square' },
    '기공파': { kind: 'line', range: 5 },
    '야만스러운 난격': { kind: 'line', range: 2, band: 1 },
    // 2026-11-27 V3.24 시뮬레이터의 93~95(판정은 modules/combat/gem-extension-v324.mjs). 강림은 시야 안 누구에게나 뛰므로 판정에 거리가 없고, 이 표의 10칸은 범위 표시와 거리 유지만 쓴다
    '불의 세례': { kind: 'line', range: 10, band: 1 },
    '독사의 춤': { kind: 'nova', range: 3, radius: 3, shape: 'circle', distanceMetric: 'euclidean' },
    '강림': { kind: 'blast', range: 10, radius: 2, shape: 'circle', distanceMetric: 'euclidean' },
    "신성한 안개": {"kind":"nova","range":1,"radius":1,"shape":"square"},
    "파문심판": {"kind":"blast","range":2,"radius":1,"shape":"cross"},
    "암살": {"kind":"melee","range":4},
    '기본 공격':     { kind: 'melee', range: 1 },
    '이중 베기':     { kind: 'arc',   range: 1 },
    '강타':   { kind: 'melee', range: 1 },
    '흡혈 관통':     { kind: 'line',  range: 2, band: 1 },
    '기습 공격': { kind: 'melee', range: 1 },
    '회오리':    { kind: 'nova',  range: 1, radius: 1, shape: 'square' },
    '번개 타격':     { kind: 'chain', range: 1, jump: 3 },
    '얼음 창':       { kind: 'line',  range: 7 },
    '화염 참격':     { kind: 'arc',   range: 1 },
    '독창 투척':     { kind: 'chain', range: 5, jump: 3 },
    '번개 창':       { kind: 'line',  range: 7 },
    '관통 사격':     { kind: 'line',  range: 7 },
    '공허 가르기':     { kind: 'line', range: 3, band: 1 },
    '대지의 함성':   { kind: 'nova', range: 2, radius: 2, shape: 'diamond' },
    '화염 부패':     { kind: 'blast', range: 6, radius: 1, shape: 'cross' },
    '빙결 침식':     { kind: 'blast', range: 6, radius: 2, shape: 'diamond' },
    '서리 파동':     { kind: 'line',  range: 5, band: 1 },
    '뇌운 낙뢰':     { kind: 'chain', range: 6, jump: 3 },
    '심연 전염':     { kind: 'chain', range: 5, jump: 2 },
    '연발 사격':     { kind: 'fan',   range: 6, rays: 5, spreadDeg: 20 },
    '폭열 창탄':     { kind: 'line',  range: 7 },
    '암흑 파열':     { kind: 'blast', range: 6, radius: 0 },
    '중력 붕괴':     { kind: 'blast', range: 5, radius: 2, shape: 'circle' },
    '화염 폭풍핵':   { kind: 'blast', range: 5, radius: 1, shape: 'circle' },
    '빙결 파열창':   { kind: 'line',  range: 6 },
    '천뢰 분기':     { kind: 'chain', range: 6, jump: 3, fork: true },
    '유성 낙화':     { kind: 'blast', range: 6, radius: 2, shape: 'circle' },
    '난타 눈보라':   { kind: 'blast', range: 5, radius: 2, shape: 'diamond' },
    '번개 각인':       { kind: 'blast', range: 5, radius: 2, shape: 'cross' },
    '그림자 점멸':   { kind: 'melee', range: 6 },
    '참격파': { kind: 'line', range: 3, band: 1 },
    '올려 베기': { kind: 'arc', range: 1 },
    '돌진': { kind: 'arc', range: 3 },
    '섬머솔트 슬래시': { kind: 'cone', range: 2 },
    '불사르기': { kind: 'cone', range: 3, band: 1 },
    '부싯돌 베기': { kind: 'line', range: 5 },
    '폭발성 타격': { kind: 'melee', range: 1 },
    '피뢰침': { kind: 'nova', range: 2, radius: 2, shape: 'circle' },
    '신성한 단두대': { kind: 'nova', range: 2, radius: 2, shape: 'circle' },
    '전도성 난격': { kind: 'melee', range: 5 },
    '서리베기': { kind: 'arc', range: 1 },
    '얼어붙은 고리': { kind: 'nova', range: 1, radius: 1, shape: 'circle' },
    '혹한의 지진': { kind: 'melee', range: 1 },
    '불씨의 함성': { kind: 'nova', range: 2, radius: 2, shape: 'circle' },
    '서리바람 내지르기': { kind: 'cone', range: 4, band: 1 },
    '화살비': { kind: 'blast', range: 7, radius: 1, shape: 'circle' },
    '차원찢기':      { kind: 'blast', range: 4, radius: 1, shape: 'square' },
    '향로구름':      { kind: 'melee', range: 5 },
    '작살화살':      { kind: 'line',  range: 5 },
    // 소환 룬 카드에는 소환수 본체가 실제로 사용하는 공격 사거리를 표시한다.
    '화염 위습 소환':   { kind: 'summon', range: 4 },
    '냉기 위습 소환':   { kind: 'summon', range: 4 },
    '번개 위습 소환':   { kind: 'summon', range: 3 },
    '물리 위습 소환':   { kind: 'summon', range: 3 },
    '카오스 위습 소환': { kind: 'summon', range: 4 },
    // 기초 스킬: 무기 줄의 판정 범위(BASIC_SKILL_WEAPONS grid)
    ...Object.fromEntries(BASIC_SKILL_ROWS.map(row => [row.name, row.weapon.grid]))
};




// 범위 보조와 적중 상한은 피해 태그(aoe)와 별도로 분류한다. 방향형의 길이는 반경으로 세지 않는다.
for (const name of ['화염 부패', '빙결 침식', '시간 가속', '과냉각 혼합물', '신성한 안개', '파문심판', '특이점 분리', '일섬',
    '판결-유죄', '차원찢기', '향로구름', '석화 혼합물', '공허의 빙의', '연금 가마솥', '거둬 가는 종', '탐욕 파문', '신성한 기도', '계약',
    '야만스러운 난격', '불의 세례', '독사의 춤', '강림']) {
    SKILL_DB[name].areaKind = 'fixed';
}
for (const name of ['회오리', '대지의 함성', '폭발성 타격', '피뢰침', '신성한 단두대', '얼어붙은 고리', '불씨의 함성',
    '공허 가르기', '서리 파동', '참격파', '섬머솔트 슬래시', '불사르기', '혹한의 지진', '서리바람 내지르기', '중력 붕괴', '화염 폭풍핵',
    '유성 낙화', '난타 눈보라', '번개 각인', '화살비', '폭발 혼합물', '바위 플라스크', '병에 담긴 번개']) {
    const skill = SKILL_DB[name], grid = SKILL_GRID_DB[name];
    skill.areaKind = 'variable';
    skill.areaBaseRadius = grid.radius ?? 0;
}

// Only casts aimed into the field extend their initial reach. Self-centred and movement
// patterns own their geometry, including Verdict and Rift whose line grid is a hit area.
Object.entries(SKILL_GRID_DB).forEach(([name, profile]) => {
    const skill = SKILL_DB[name];
    if (!skill || profile.range <= 1 || !['blast', 'line', 'fan', 'chain'].includes(profile.kind)) return;
    if (skill.tags.some(tag => ['mobility', 'summon', 'melee'].includes(tag))) return;
    if ([51, 84, 85, 91].includes(skill.nativeCastId)) return;
    skill.firstAimEligible = true;
});

const CONDITION_PATTERN_TRIGGER_DB = Object.freeze([
  // 기본 조건은 전투 전술(액트 3 클리어)과 함께 열린다. 고급 조건만 추가 진행을 요구한다.
  { id:'hp_below', label:'생명력 이하', valueKind:'percent' },
  { id:'hp_above', label:'생명력 이상', valueKind:'percent' },
  { id:'enemy_many', label:'적 수 이상', valueKind:'count' },
  { id:'enemy_few', label:'적 수 이하', valueKind:'count' },
  { id:'es_below', label:'보호막 이하', valueKind:'percent' },
  { id:'es_above', label:'보호막 이상', valueKind:'percent' },
  { id:'boss_present', label:'보스 등장', valueKind:'none' },
  { id:'boss_warning', label:'내 위치에 보스 패턴 예고', valueKind:'none' },
  { id:'boss_absent', label:'보스 없음', valueKind:'none' },
  { id:'elite_present', label:'정예 등장', valueKind:'none', unlock:{ loop:5 } },
  { id:'ailment_active', label:'상태이상 보유', valueKind:'ailment', unlock:{ loop:8 } },
  { id:'distance_at_least', label:'가장 가까운 적 거리 이상', valueKind:'cells', unlock:{ loop:10 } },
  { id:'distance_at_most', label:'가장 가까운 적 거리 이하', valueKind:'cells', unlock:{ loop:10 } },
  { id:'recently_hit', label:'최근 피격', valueKind:'seconds', unlock:{ loop:15 } },
  { id:'boss_hp_below', label:'보스 생명력 이하', valueKind:'percent', unlock:{ journal:'woodsman' } },
  { id:'alone_with_boss', label:'보스와 단독 교전', valueKind:'none', unlock:{ journal:'cosmos_astra' } }
]);

const CONDITION_PATTERN_ACTION_DB = Object.freeze([
  { id:'target_nearest', label:'가장 가까운 적 우선', valueKind:'none', tactic:{ targetPriority:'nearest' } },
  { id:'target_weakest', label:'약한 적 마무리', valueKind:'none', tactic:{ targetPriority:'weakest' }, unlock:{ loop:5 } },
  { id:'target_dangerous', label:'위험한 적 우선', valueKind:'none', tactic:{ targetPriority:'dangerous' }, unlock:{ loop:8 } },
  { id:'target_dense', label:'밀집 지역 우선', valueKind:'none', tactic:{ targetPriority:'dense' }, unlock:{ loop:10 } },
  { id:'position_auto', label:'기본 위치 운용', valueKind:'none', tactic:{ positionMode:'auto' } },
  { id:'position_pressure', label:'근접 압박', valueKind:'none', tactic:{ positionMode:'pressure' }, unlock:{ loop:8 } },
  { id:'position_keep_range', label:'거리 유지', valueKind:'none', tactic:{ positionMode:'keepRange' }, unlock:{ loop:10 } },
  // 예전 귀환 룬: 조건이 맞으면 마을로 돌아간다(5초에 한 번, 열린 지도의 마지막 포털은 쓰지 않는다).
  { id:'return_town', label:'마을로 귀환', valueKind:'none', cooldownMs:5000, unlock:{ act:3 } }
]);
export { PROJECTILE_BONUS_SHOT_DAMAGE_PCT, PROJECTILE_PATTERN_MODE_DB, SKILL_DB, BASIC_SKILL_WEAPONS, BASIC_SKILL_ELEMENTS, BASIC_SKILL_ROWS, RETIRED_GEM_SUCCESSORS, RETIRED_SUPPORT_GEMS, GEM_AWAKENED_PERKS, SKILL_RUNE_WEAPONS, SKILL_RUNE_FAMILY, SKILL_RUNE_LEVEL_REQ, SKILL_RUNE_DROP_WEIGHTS, SUPPORT_RUNE_LEVEL_REQ, SKILL_RUNE_STANCE_BY_CATEGORY, SKILL_RUNE_STANCE_LABELS, SKILL_RUNE_WEAPON_NOTES, WEAPON_CONDITION_BASE_STATS, WEAPON_CONDITION_STATS, SUPPORT_RUNE_ART_ORDER, STAT_TONES, SUPPORT_RUNE_BEHAVIOR_TONES, SKILL_GEM_VFX_PROFILES, SKILL_AREA_VFX_ASSETS, SKILL_SIGNATURE_SPRITES, SKILL_GEM_ART_PATHS, SKILL_GRID_DB, CONDITION_PATTERN_TRIGGER_DB, CONDITION_PATTERN_ACTION_DB };
