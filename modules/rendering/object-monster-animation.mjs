import { OBJECT_MONSTER_ELITE_VARIANTS, OBJECT_MONSTER_GOLD_SLIME, OBJECT_WOOD_HUMANOID_FRAMES } from './object-monster-art.mjs';

const SLIME_ART_VERSION = 'pixellab-slime-20261206';
const ELITE_SLIME_ART_VERSION = 'pixellab-slime-elite-20261206';
const WORM_ART_VERSION = 'pixellab-worm-20261206';
const ELITE_WORM_ART_VERSION = 'pixellab-worm-elite-20261206';
const WORM_CLIPS = Object.freeze({ walk: 7, attack: [7, 4], death: 7, version: WORM_ART_VERSION });
const BEE_ART_VERSION = 'pixellab-hive-bees-20261206';
const SMALL_BEE_CLIPS = Object.freeze({ idle: 7, walk: 7, attack: [7, 3], version: BEE_ART_VERSION });
const WISP_ART_VERSION = 'pixellab-wisps-20261206';
const WOOD_HUMANOID_ART_VERSION = 'pixellab-wood-humanoids-20261206';
const eightFrameClips = (contact, version) => ({ idle: 8, walk: 8, attack: [8, contact], death: 8, version });

// 파일이 있는 동작만 등록한다. 가로 시트의 프레임 수와 공격 타격 프레임(0부터).
export const OBJECT_MONSTER_ANIMATION = Object.freeze({
    'act1-ant': { walk: 16, attack: [16, 5] },
    'act1-slime': { walk: 5, attack: [5, 3], death: 5, version: SLIME_ART_VERSION },
    [OBJECT_MONSTER_ELITE_VARIANTS['act1-slime']]: { idle: 9, walk: 9, attack: [9, 5], death: 8, version: ELITE_SLIME_ART_VERSION },
    [OBJECT_MONSTER_GOLD_SLIME]: { walk: 9, death: 9, version: ELITE_SLIME_ART_VERSION },
    'act1-worm': WORM_CLIPS,
    [OBJECT_MONSTER_ELITE_VARIANTS['act1-worm']]: { idle: 9, walk: 9, attack: [8, 5], death: 8, version: ELITE_WORM_ART_VERSION },
    'act10-graft-beast': { walk: 16, attack: [16, 7] },
    'act3-ant': { walk: 16, attack: [16, 7] },
    'act3-slime': { walk: 5, attack: [6, 3], death: 5, version: SLIME_ART_VERSION },
    [OBJECT_MONSTER_ELITE_VARIANTS['act3-slime']]: { idle: 9, walk: 9, attack: [9, 5], death: 8, version: ELITE_SLIME_ART_VERSION },
    'act3-worm': WORM_CLIPS,
    [OBJECT_MONSTER_ELITE_VARIANTS['act3-worm']]: { idle: 9, walk: 9, attack: [8, 3], death: 8, version: ELITE_WORM_ART_VERSION },
    'act4-ant': { walk: 16, attack: [16, 6] },
    'act4-slime': { walk: 5, attack: [5, 2], death: 5, version: SLIME_ART_VERSION },
    [OBJECT_MONSTER_ELITE_VARIANTS['act4-slime']]: { idle: 9, walk: 9, attack: [9, 6], death: 9, version: ELITE_SLIME_ART_VERSION },
    'act4-worm': WORM_CLIPS,
    [OBJECT_MONSTER_ELITE_VARIANTS['act4-worm']]: { idle: 8, walk: 9, attack: [9, 6], death: 8, version: ELITE_WORM_ART_VERSION },
    'act5-ant': { walk: 16, attack: [16, 5] },
    'act5-slime': { walk: 5, attack: [6, 3], death: 5, version: SLIME_ART_VERSION },
    [OBJECT_MONSTER_ELITE_VARIANTS['act5-slime']]: { idle: 9, walk: 9, attack: [8, 5], death: 8, version: ELITE_SLIME_ART_VERSION },
    'act5-worm': WORM_CLIPS,
    [OBJECT_MONSTER_ELITE_VARIANTS['act5-worm']]: { idle: 9, walk: 9, attack: [8, 5], death: 8, version: ELITE_WORM_ART_VERSION },
    'act7-crackback-tick': { walk: 16, attack: [16, 9] },
    'act7-husk-stag': { walk: 16, attack: [16, 4] },
    'act8-shroud-toad': { walk: 16, attack: [15, 6] },
    'act8-veil-moth': { walk: 16, attack: [15, 4] },
    'act9-chorus-bulbs': { walk: 16, attack: [16, 9] },
    'act9-dirge-crane': { walk: 16, attack: [16, 7] },
    'ashveil-stalker': { walk: 16, attack: [16, 8] },
    'atlas-canopy-leafglider': { walk: 16, attack: [16, 7] },
    'atlas-garden-bonsai-snail': { walk: 16, attack: [16, 8] },
    'deacon-act2-melee': { walk: 16, attack: [13, 6] },
    'deacon-act2-ranged': { walk: 16, attack: [14, 6] },
    'deacon-act6-melee': { walk: 16, attack: [16, 8] },
    'deacon-act6-ranged': { walk: 16, attack: [16, 9] },
    'deacon-act7-melee': { walk: 16, attack: [16, 9] },
    'deacon-act7-ranged': { walk: 16, attack: [16, 7] },
    'deacon-act8-melee': { walk: 16, attack: [15, 9] },
    'deacon-act8-ranged': { walk: 15, attack: [16, 9] },
    'hive-worker': SMALL_BEE_CLIPS,
    'hive-drone': SMALL_BEE_CLIPS,
    'hive-scout': { idle: 9, walk: 9, walkUsesIdle: true, attack: [8, 3], death: 8, version: BEE_ART_VERSION },
    'hive-nurse': { idle: 9, walk: 9, walkUsesIdle: true, attack: [8, 4], death: 8, version: BEE_ART_VERSION },
    'hive-guard': { idle: 9, walk: 8, attack: [8, 3], death: 8, version: BEE_ART_VERSION },
    'hive-royal': { idle: 9, walk: 8, attack: [8, 4], death: 8, version: BEE_ART_VERSION },
    'postchaos-inverted-sapling': { walk: 16, attack: [16, 8] },
    'root-censer': { walk: 16, attack: [16, 7] },
    'root-flask': { walk: 16, attack: [16, 6] },
    'root-greatsword': { walk: 16, attack: [15, 6] },
    'root-orb': { walk: 16, attack: [16, 7] },
    'root-scimitar': { walk: 16, attack: [16, 8] },
    'root-shortbow': { walk: 16, attack: [16, 8] },
    'wisp-b01': eightFrameClips(4, WISP_ART_VERSION),
    'wisp-b02': eightFrameClips(4, WISP_ART_VERSION),
    'wisp-b04': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-b06': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-h04': eightFrameClips(1, WISP_ART_VERSION),
    'wisp-h06': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-h07': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-s01': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-s02': eightFrameClips(1, WISP_ART_VERSION),
    'wisp-s03': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-s04': eightFrameClips(2, WISP_ART_VERSION),
    'wisp-s05': eightFrameClips(4, WISP_ART_VERSION),
    ...Object.fromEntries(OBJECT_WOOD_HUMANOID_FRAMES.map(([id, , , contact]) => [id, eightFrameClips(contact, WOOD_HUMANOID_ART_VERSION)]))
});

function spreadTime(durations, count) {
    const total = durations.reduce((sum, duration) => sum + duration, 0);
    return durations.length === count ? durations : Array(count).fill(total / count);
}

/** 그림 장수가 달라도 준비, 타격, 복귀의 전투 시간은 이전과 같다. */
export function objectMonsterTimings(actor, clips, { w, h, feet }) {
    const timing = {};
    if (clips.idle) {
        timing.idleCols = clips.idle;
        timing.idleMs = spreadTime([900], clips.idle);
    }
    if (clips.walk) {
        timing.walkCols = clips.walk;
        timing.walkMs = spreadTime(actor.walkMs, clips.walk);
        timing.still = false;
    }
    if (clips.attack) {
        const [attackCols, impactFrame] = clips.attack;
        const { attackMs, impactFrame: previousImpact } = actor;
        timing.attackCols = attackCols;
        timing.impactFrame = impactFrame;
        timing.attackMs = [
            ...spreadTime(attackMs.slice(0, previousImpact), impactFrame),
            attackMs[previousImpact],
            ...spreadTime(attackMs.slice(previousImpact + 1), attackCols - impactFrame - 1)
        ];
    }
    if (clips.death) {
        timing.death = { w, h, feet, cols: clips.death, ms: spreadTime([340], clips.death) };
    }
    return timing;
}

/** 합창 구근의 여섯 자세와 발사 시점을 새 그림의 해당 프레임에 맞춘다. */
export function objectMonsterCastFrame(frame, actor) {
    const { impactFrame, attackCols } = actor;
    const perFrame = frame <= 3 ? impactFrame / 3 : (attackCols - 1 - impactFrame) / 2;
    return impactFrame + Math.round((frame - 3) * perFrame);
}
