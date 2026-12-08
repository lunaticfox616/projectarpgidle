import { MOBILE_MONSTER_ART_DOT } from '../common/stage-art-scale.mjs';

export const OBJECT_MONSTER_GOLD_SLIME = 'act1-slime-gold';
const OBJECT_MONSTER_ELITE_SLIMES = Object.freeze({
    'act1-slime': 'act1-slime-elite',
    'act3-slime': 'act3-slime-elite',
    'act4-slime': 'act4-slime-elite',
    'act5-slime': 'act5-slime-elite'
});

export const OBJECT_MONSTER_ELITE_VARIANTS = Object.freeze({
    ...OBJECT_MONSTER_ELITE_SLIMES,
    'act1-worm': 'act1-worm-elite',
    'act3-worm': 'act3-worm-elite',
    'act4-worm': 'act4-worm-elite',
    'act5-worm': 'act5-worm-elite'
});

/** [외형, 정지 자세 너비, 정지 자세 높이, 공격 타격 프레임].
 * @type {ReadonlyArray<readonly [string, number, number, number]>} */
export const OBJECT_WOOD_HUMANOID_FRAMES = Object.freeze([
    ['wood-cleric-moss', 50, 63, 4],
    ['wood-archer-bark', 57, 63, 5],
    ['wood-cleric-hood', 56, 59, 4],
    ['wood-archer-root', 51, 62, 5],
    ['wood-knight-shield', 59, 58, 4],
    ['wood-knight-thorn', 56, 62, 3],
    ['wood-cleric-ash', 54, 62, 4],
    ['wood-cleric-hollow', 53, 62, 4],
    ['wood-guard-poleaxe', 63, 63, 3],
    ['wood-archer-moss', 54, 62, 5],
    ['wood-knight-briar', 60, 62, 4],
    ['wood-knight-bulwark', 58, 58, 6],
    ['wood-stalker-blade', 49, 54, 4],
    ['wood-guard-hatchet', 56, 59, 2],
    ['wood-cleric-lantern', 58, 63, 4],
    ['wood-archer-antler', 52, 61, 4]
]);

// 오른쪽을 보는 그림에서 투명 여백을 뺀 너비·높이.
export const OBJECT_MONSTER_BODY = Object.freeze({
    'act1-slime': [17, 16],
    [OBJECT_MONSTER_ELITE_SLIMES['act1-slime']]: [121, 87],
    [OBJECT_MONSTER_GOLD_SLIME]: [70, 56],
    'act1-worm': [28, 19],
    [OBJECT_MONSTER_ELITE_VARIANTS['act1-worm']]: [118, 54],
    'act1-ant': [27, 22],
    'deacon-act2-melee': [26, 30],
    'deacon-act2-ranged': [22, 30],
    'act3-slime': [25, 27],
    [OBJECT_MONSTER_ELITE_SLIMES['act3-slime']]: [119, 107],
    'act3-worm': [28, 12],
    [OBJECT_MONSTER_ELITE_VARIANTS['act3-worm']]: [119, 62],
    'act3-ant': [28, 24],
    'act4-slime': [30, 26],
    [OBJECT_MONSTER_ELITE_SLIMES['act4-slime']]: [124, 108],
    'act4-worm': [28, 15],
    [OBJECT_MONSTER_ELITE_VARIANTS['act4-worm']]: [120, 50],
    'act4-ant': [30, 20],
    'act5-slime': [28, 28],
    [OBJECT_MONSTER_ELITE_SLIMES['act5-slime']]: [123, 101],
    'act5-worm': [28, 13],
    [OBJECT_MONSTER_ELITE_VARIANTS['act5-worm']]: [119, 44],
    'act5-ant': [29, 24],
    'deacon-act6-melee': [27, 30],
    'deacon-act6-ranged': [22, 30],
    'deacon-act7-melee': [27, 30],
    'deacon-act7-ranged': [22, 30],
    'act7-crackback-tick': [28, 27],
    'act7-husk-stag': [27, 30],
    'deacon-act8-melee': [28, 30],
    'deacon-act8-ranged': [21, 30],
    'act8-veil-moth': [26, 28],
    'act8-shroud-toad': [28, 24],
    'act9-dirge-crane': [26, 30],
    'act9-chorus-bulbs': [20, 30],
    'act10-graft-beast': [30, 30],
    'wisp-b01': [20, 18],
    'wisp-b02': [12, 18],
    'wisp-b04': [17, 17],
    'wisp-b06': [18, 17],
    'wisp-h04': [18, 18],
    'wisp-h06': [19, 17],
    'wisp-h07': [17, 18],
    'wisp-s01': [20, 16],
    'wisp-s02': [19, 18],
    'wisp-s03': [18, 18],
    'wisp-s04': [17, 19],
    'wisp-s05': [19, 18],
    ...Object.fromEntries(OBJECT_WOOD_HUMANOID_FRAMES.map(([id, width, height]) => [id, [width, height]])),
    'root-greatsword': [28, 30],
    'root-scimitar': [27, 29],
    'root-shortbow': [27, 29],
    'root-orb': [24, 28],
    'root-flask': [28, 29],
    'root-censer': [28, 29],
    'ashveil-stalker': [26, 29],
    'postchaos-inverted-sapling': [20, 30],
    'atlas-canopy-leafglider': [29, 28],
    'atlas-garden-bonsai-snail': [22, 28],
    'hive-worker': [24, 21],
    'hive-drone': [24, 23],
    'hive-scout': [111, 114],
    'hive-nurse': [106, 113],
    'hive-guard': [112, 116],
    'hive-royal': [112, 113]
});

export const OBJECT_MONSTER_ART = Object.freeze({
    path: 'assets/enemies/objects-32/', version: 'pixellab-objects-32-1', w: 32, h: 32,
    feet: Object.freeze([16, 31]), dotScale: MOBILE_MONSTER_ART_DOT, chorusBud: Object.freeze({ x: 6, y: -10 })
});

const eliteSlimeFrame = Object.freeze({ w: 132, h: 120, feet: Object.freeze([66, 116]), dotScale: 0.7 });
const eliteWormFrame = Object.freeze({ w: 184, h: 86, feet: Object.freeze([92, 79]), dotScale: 0.72 });
const largeBeeFrame = Object.freeze({ w: 248, h: 224, feet: Object.freeze([124, 187]) });
const hiveBeeFrame = Object.freeze({ ...largeBeeFrame, dotScale: 0.58 });
const eliteBeeFrame = Object.freeze({ ...largeBeeFrame, dotScale: 0.73 });
const woodHumanoidFrame = Object.freeze({ w: 72, h: 72, feet: Object.freeze([34, 68]), dotScale: 0.92 });
const OBJECT_MONSTER_FRAMES = Object.freeze({
    ...Object.fromEntries(Object.values(OBJECT_MONSTER_ELITE_SLIMES).map(id => [id, eliteSlimeFrame])),
    [OBJECT_MONSTER_ELITE_VARIANTS['act1-worm']]: eliteWormFrame,
    [OBJECT_MONSTER_ELITE_VARIANTS['act3-worm']]: eliteWormFrame,
    [OBJECT_MONSTER_ELITE_VARIANTS['act4-worm']]: eliteWormFrame,
    [OBJECT_MONSTER_ELITE_VARIANTS['act5-worm']]: eliteWormFrame,
    'hive-scout': hiveBeeFrame,
    'hive-nurse': hiveBeeFrame,
    'hive-guard': eliteBeeFrame,
    'hive-royal': eliteBeeFrame,
    [OBJECT_MONSTER_GOLD_SLIME]: Object.freeze({ w: 192, h: 96, feet: Object.freeze([96, 75]), dotScale: 0.6 }),
    ...Object.fromEntries(OBJECT_WOOD_HUMANOID_FRAMES.map(([id]) => [id, woodHumanoidFrame]))
});

export function objectMonsterFrame(id) {
    const frame = OBJECT_MONSTER_FRAMES[id] ?? OBJECT_MONSTER_ART;
    return { w: frame.w, h: frame.h, feet: frame.feet, dotScale: frame.dotScale };
}

/** 한 장짜리 외형의 발을 맞출 때 쓰는 한 도트 걸음과 부유 높이. */
export function objectMonsterLift(gait, clip, index, animated = false) {
    const airborne = gait === 'fly' || gait === 'float' || gait === 'swim';
    return (airborne ? 2 : 0) + (clip === 'walk' && !animated ? index % 2 : 0);
}
