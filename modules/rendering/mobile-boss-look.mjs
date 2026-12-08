import { MOBILE_BOSS_ART, MOBILE_HIVE_BOSS_ART } from './mobile-boss-art.mjs';

const SHEETS = 'assets/enemies/mobile-bosses/';
const BOSS_ART = Object.freeze({ ...MOBILE_BOSS_ART, ...MOBILE_HIVE_BOSS_ART });
const sum = values => values.reduce((total, value) => total + value, 0);
const split = (total, count) => Array(count).fill(total / Math.max(1, count));
// 동봉 시트에서 무기가 닿거나 빛이 나가는 칸을 봤다. 값은 시트의 0 기준 칸 번호다.
const CONTACT = {
    bossAct1: { attack: 5, spell_casting: 3 },
    bossAct2: { attack: 3, spell_casting: 5 },
    bossAct3: { attack: 3, spell_casting: 6 },
    bossAct4_1: { attack_2: 4, spell_casting: 4 },
    bossAct4_2: { attack: 6, spell_casting: 7, spell_cating: 7 },
    bossAct5: { attack: 6, spell_casting: 2 },
    bossAct6: { attack: 6, spell_casting_1: 4, spell_casting_2: 4 },
    bossAct7: { attack: 6, spell_casting: 5 },
    bossAct8_1: { attack_1: 7, attack_2: 5 },
    bossAct8_2: { attack: 5, spell_casting: 3 },
    bossAct8_3: { spell_casting_1: 4, spell_casting_2: 6 },
    bossAct9: { attack: 3, spell_casting: 5, spell_casting_2: 5 },
    bossAct10_2: { attack: 4, spell_cast: 5, spell_casting: 5 }
};

function sourceMotion(art, key) {
    const clip = art.clips[key];
    const file = clip.file ?? `${art.archiveId ?? art.slug}-${key}.png`;
    return { ...clip, file: file.startsWith('assets/') ? file : SHEETS + file };
}

export function mobileBossAttackTiming(base, key, clip) {
    const { attackMs, impactFrame: legacyHit } = base;
    const impactFrame = clip.impactFrame ?? CONTACT[base.id]?.[key] ?? Math.floor(clip.frames / 2);
    const wind = sum(attackMs.slice(0, legacyHit)), recover = sum(attackMs.slice(legacyHit + 1));
    const trailing = clip.frames - impactFrame - 1;
    const hit = attackMs[legacyHit] + (impactFrame ? 0 : wind) + (trailing ? 0 : recover);
    return { impactFrame, attackMs: [...split(wind, impactFrame), hit, ...split(recover, trailing)] };
}

function attackMotion(art, key, base, motionKey) {
    const clip = sourceMotion(art, key);
    return { ...clip, ...mobileBossAttackTiming(base, key, clip), motionKey };
}

const deathMotion = (art, base) => {
    const sheet = sourceMotion(art, 'death');
    const times = base.death?.ms ?? split(880, sheet.frames);
    const hold = times.at(-1);
    return { ...sheet, w: art.w, h: art.h, feet: art.feet, ms: [...split(sum(times) - hold, sheet.frames - 1), hold] };
};

export function createMobileBossLook(base, legacyScale) {
    const art = BOSS_ART[base.id];
    if (!art) return base;
    const keys = Object.keys(art.clips);
    const [idleKey, altIdleKey] = keys.filter(key => /^idle/.test(key)).sort();
    const walkKey = keys.find(key => /^walk/.test(key));
    const attackKeys = keys.filter(key => /^attack/.test(key)).sort();
    const spellKeys = keys.filter(key => /^spell/.test(key)).sort();
    const idle = sourceMotion(art, idleKey);
    const walk = walkKey ? sourceMotion(art, walkKey) : idle;
    const idleAlternate = altIdleKey ? sourceMotion(art, altIdleKey) : null;
    const attack = attackMotion(art, attackKeys[0] ?? spellKeys[0], base, 'attack');
    const specialVariants = [...spellKeys, ...attackKeys.slice(1)].map((key, index) =>
        attackMotion(art, key, base, index ? `special${index + 1}` : 'special'));
    const special = specialVariants[0] ?? null;
    const death = deathMotion(art, base);
    const clips = { idle, walk, attack, death };
    if (idleAlternate) clips.idleAlternate = { ...idleAlternate, ms: split(110 * idleAlternate.frames, idleAlternate.frames) };
    for (const variant of specialVariants) clips[variant.motionKey] = variant;

    return { ...base, id: 'mobile-' + base.id, sourceId: base.id, version: art.version ?? 'boss-handoff-1',
        w: art.w, h: art.h, feet: art.feet, height: art.height, width: art.width, still: false,
        frontFacing: art.frontFacing === true,
        dotScale: legacyScale * base.height / art.height,
        pace: walkKey ? base.pace : 'time', walkCols: walk.cols,
        walkMs: split(sum(base.walkMs), walk.frames), idleCols: idle.cols, idleMs: split(110 * idle.frames, idle.frames),
        attackCols: attack.cols, attackMs: attack.attackMs, impactFrame: attack.impactFrame,
        special, specialVariants, death, mobileBoss: { legacy: base, clips } };
}
