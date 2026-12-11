import { clampNumber, lerpNumber } from '../common/numbers.mjs';
import { COMBAT_STEP_MS } from '../common/combat-clock.mjs';

const DEGREE = Math.PI / 180;
const BOW_RECOIL_MS = 28;
const VOLLEY_DRAW_MS = 185;
const PLANT_HOLD_MS = 28;
const greatswordSwing = { ready: [0.5, -0.5, -69], contact: [4.5, 2.75, 0], raisedContact: [5.5, -4, -90], slamContact: [4.5, 2.75, 18], recoverMs: 190, trail: 'sweep' };
const uprightGreatsword = { ...greatswordSwing, ready: [4.5, -6, -90] };
const bowShot = { ready: [2.5, -0.5, 0], wind: [2, 0, -7], contact: [2.5, 0, 0], recoverMs: 150 };
const bottleThrow = { ready: [-14.5, -12.5, 0], wind: [-13.5, -13, -58], contact: [0, 0, 67], recoverMs: 170 };

// 오른쪽을 보는 캐릭터의 손 기준. x, y는 16px 원화의 도트 수다.
const profiles = {
    greatsword: greatswordSwing,
    sword: { ready: [3, 2, 0], contact: [6, 2, 0], recoverMs: 140, trail: 'thrust', reach: 0.78 },
    spear: { ...greatswordSwing, contact: [6, 1.5, 0], trail: 'thrust', reach: 1.18 },
    kris: { ready: [0.5, -0.5, 0], contact: [4, 2, 0], recoverMs: 140, trail: 'thrust', reach: 0.6 },
    bow: { ...bowShot, ready: [9, -7, 0], wind: [9, -6, -7], contact: [8, -2, 0] },
    longbow: { ...bowShot, ready: [9, -0.5, 0], wind: [8.5, 0, -7], contact: [9, 0, 0] },
    launcher: bowShot,
    orb: { ready: [3.5, -4, 0], wind: [4, -5, -20], contact: [3.5, -3, 16], recoverMs: 180 },
    staff: { ready: [0.5, -0.5, -72], wind: [0, 0, -104], contact: [0, 0, -12], recoverMs: 180 },
    flask: { ...bottleThrow, ready: [-16, -12.5, 0], wind: [-18.5, -13.5, -58], contact: [-10.5, 0, 67] },
    retort: bottleThrow,
    censer: { ready: [4, -2.75, -90], contact: [3.5, 3.75, 0], raisedContact: [4, -2.75, -90], slamContact: [3.5, 3.75, 10], recoverMs: 220, trail: 'sweep', reach: 0.64, slamReach: 0.60 },
    censerPlant: { ready: [4, -2.75, -90], wind: [4, -6.75, -90], contact: [4.5, 0, -90], recoverMs: 180, trail: 'plant' },
    censerPush: { ready: [1, -0.5, 0], wind: [-1.25, -0.5, 0], contact: [7, -0.5, 0], recoverMs: 140 }
};

// 좌우 반전 뒤에도 병이 화면 왼쪽에 오도록 보정한다. 플라스크는 투척할 때도 얼굴 바깥에 둔다.
const leftFacingBottles = {
    flask: { ...profiles.flask, ready: [9, -12.5, 0], wind: [8, -13, -58], contact: [12.5, 1.5, 67] },
    retort: { ...bottleThrow, ready: [7.5, -12.5, 0], wind: [6.5, -13, -58] }
};
const motionProfile = (stance, glyph, facingLeft) =>
    (facingLeft && leftFacingBottles[glyph || stance]) || (glyph === 'greatsword' ? uprightGreatsword : profiles[glyph]) || profiles[stance];

const alternatingSweep = profile => profile?.trail === 'sweep' && !!profile.raisedContact;

/** @param {string} stance @param {string} [glyph] */
export const stageWeaponAlternates = (stance, glyph) => alternatingSweep(motionProfile(stance, glyph, false));

const raisedSweep = (profile, strikeIndex = 0) => alternatingSweep(profile) && strikeIndex % 2 === 1;
const contactFor = (profile, upward, fixedSlam) => {
    if (fixedSlam && profile.slamContact) return profile.slamContact;
    return upward ? profile.raisedContact : profile.contact;
};

/** @param {{start:number, impactAt:number, channelUntil?:number}} attack */
const attackClock = attack => {
    const impact = Math.max(attack.start + 1, attack.impactAt);
    return { impact, recoverAt: Math.max(impact, attack.channelUntil || 0) };
};

/** 외형별 타격 프레임을 판정 시점에 배치한다. 회전 톱은 대기와 공격 사이에도 회전이 이어진다.
 * @param {?{start:number, impactAt:number, channelUntil?:number}} attack @param {number} now
 * @param {{hitFrame:?number,idleMs:number}} art @returns {{clip:'idle'|'attack',frame:number}} */
export const stageCenserFrame = (attack, now, { hitFrame, idleMs }) => {
    const idleFrame = idleMs ? Math.floor(Math.max(0, now) / idleMs) % 8 : 0;
    if (hitFrame === null || !attack || now < attack.start) return { clip: 'idle', frame: idleFrame };
    const { impact } = attackClock(attack);
    if (now < impact) {
        const progress = (now - attack.start) / (impact - attack.start);
        return { clip: 'attack', frame: Math.min(hitFrame - 1, Math.floor(progress * hitFrame)) };
    }
    const frame = hitFrame + Math.floor((now - impact) * (8 - hitFrame) / profiles.censer.recoverMs);
    return frame < 8 ? { clip: 'attack', frame } : { clip: 'idle', frame: idleFrame };
};

/** @param {?{start:number, impactAt:number, channelUntil?:number}} attack @param {number} now */
export const stageOrbGlow = (attack, now) => {
    if (!attack || now < attack.start) return 0;
    const { impact, recoverAt } = attackClock(attack);
    if (now < impact) return 0.55 * (now - attack.start) / (impact - attack.start);
    return 1 - clampNumber((now - recoverAt) / profiles.orb.recoverMs, 0, 1);
};

/** @param {?{start:number, impactAt:number, channelUntil?:number}} attack @param {number} now */
export const stageBowStringPull = (attack, now) => {
    if (!attack || now < attack.start) return 0;
    const { impact } = attackClock(attack);
    if (now < impact) {
        const draw = clampNumber((now - attack.start) / ((impact - attack.start) * 0.83), 0, 1);
        return draw * draw * (3 - 2 * draw);
    }
    return Math.min(0, (now - impact) / BOW_RECOIL_MS - 1);
};

/** @typedef {{previous:?number, next:?{start:number, at:number}}} VolleyLaunches */

/** @param {VolleyLaunches} launches @param {number} now @param {number} [previousFrame] */
export const stageVolleyStringPull = ({ previous, next }, now, previousFrame = now) => {
    if (previous === null) return next ? stageBowStringPull({ start: next.start, impactAt: next.at }, now) : 0;
    const recoil = Math.min(BOW_RECOIL_MS, next ? (next.at - previous) / 3 : Infinity);
    const age = now - previous;
    // A launch between draws still shows the release on the first frame that can display it.
    if (previous > previousFrame && age < COMBAT_STEP_MS) return -1;
    if (age < recoil) return age / recoil - 1;
    if (!next) return 0;
    const start = Math.max(previous + recoil, next.at - VOLLEY_DRAW_MS, next.start);
    return stageBowStringPull({ start, impactAt: next.at }, now);
};

/** @param {number[]} position @param {boolean} carried */
const heldPose = ([x, y, angle], carried) => ({ x, y, angle: angle * DEGREE, behind: false, carried });
const trailStrength = (shape, age, lead) => age < 0 ? 1 + age / lead : 1 - age / (shape === 'sweep' ? 155 : 90);

/** @param {number|WeaponPoseView} selection */
const trailLook = (profile, selection) => {
    const view = typeof selection === 'number' ? { strikeIndex: selection } : selection;
    const { strikeIndex, fixedSlam } = view;
    const upward = raisedSweep(profile, strikeIndex) && !fixedSlam;
    const [x, y] = contactFor(profile, upward, fixedSlam);
    return { x, y, upward, cardinal: profile.trail === 'sweep' && !fixedSlam, reach: (fixedSlam && profile.slamReach) || profile.reach || 1 };
};

/** @param {string} stance @param {?{start:number, impactAt:number, channelUntil?:number}} attack @param {number} now @param {string} glyph @param {number|WeaponPoseView} [selection] */
export const stageWeaponTrail = (stance, attack, now, glyph, selection = 0) => {
    const profile = motionProfile(stance, glyph, false);
    if (!profile?.trail || !attack || now < attack.start) return null;
    const { impact } = attackClock(attack);
    const lead = Math.min(105, (impact - attack.start) * 0.8);
    const age = now - impact;
    if (profile.trail === 'plant' && age < 0) return null;
    const strength = trailStrength(profile.trail, age, lead);
    if (strength <= 0) return null;
    return { shape: profile.trail, strength, age, ...trailLook(profile, selection) };
};

const rangedWeaponPose = (profile, start, now, { impact, recoverAt }) => {
    const { ready, wind, contact, recoverMs } = profile;
    const turn = lerpNumber(start, impact, 0.6);
    let segment;
    if (now < turn) segment = [ready, wind, (now - start) / (turn - start)];
    else if (now < impact) segment = [wind, contact, (now - turn) / (impact - turn)];
    else segment = [contact, ready, clampNumber((now - recoverAt) / recoverMs, 0, 1)];
    const [from, to, progress] = segment;
    const eased = progress * progress * (3 - 2 * progress);
    return {
        x: lerpNumber(from[0], to[0], eased), y: lerpNumber(from[1], to[1], eased),
        angle: lerpNumber(from[2], to[2], eased) * DEGREE, behind: false,
        carried: now >= recoverAt + recoverMs
    };
};

/** @typedef {{facingLeft?:boolean, strikeIndex?:number, followThrough?:boolean, holdFinish?:boolean, fixedSlam?:boolean, groundY?:number}} WeaponPoseView */

const groundedProfile = (profile, groundY, windup) => ({
    ...profile,
    contact: [profile.contact[0], groundY, profile.contact[2]],
    recoverMs: Math.min(profile.recoverMs, windup * 0.65)
});

/** @param {WeaponPoseView} view */
const weaponWindup = (profile, view) => view.followThrough && alternatingSweep(profile)
    ? heldPose(contactFor(profile, !raisedSweep(profile, view.strikeIndex), false), false)
    : heldPose(profile.ready, true);

/** @param {WeaponPoseView} view */
const meleeWeaponPose = (profile, now, clock, view) => {
    if (now < clock.impact) return weaponWindup(profile, view);
    const staysAtContact = view.holdFinish && alternatingSweep(profile);
    if (!staysAtContact && now >= clock.recoverAt + profile.recoverMs) return heldPose(profile.ready, true);
    return holdingWeaponPose(profile, view);
};

/** @param {WeaponPoseView} view */
const holdingWeaponPose = (profile, view) =>
    heldPose(contactFor(profile, raisedSweep(profile, view.strikeIndex), view.fixedSlam), false);

/**
 * 근접 무기는 타격 때 고정된 자세를 바꾼다. 발사·투척은 준비와 복귀를 이어서 그린다.
 * 몸, 무기 그림, 투사체와는 독립적이다. 왼쪽 반전은 몸과 함께 그리기 직전에 한다.
 * @param {string} stance
 * @param {?{start:number, impactAt:number, channelUntil?:number}} attack
 * @param {number} now
 * @param {string} [glyph]
 * @param {WeaponPoseView} [view]
 */
export const stageWeaponPose = (stance, attack, now, glyph, view = {}) => {
    const profile = motionProfile(stance, glyph, view.facingLeft);
    if (!profile) return null;
    if (!attack && view.holdFinish && alternatingSweep(profile)) return holdingWeaponPose(profile, view);
    if (!attack || now < attack.start) return weaponWindup(profile, view);
    const clock = attackClock(attack);
    if (view.groundY !== undefined) {
        const grounded = groundedProfile(profile, view.groundY, clock.impact - attack.start);
        return rangedWeaponPose(grounded, attack.start, now, { ...clock, recoverAt: clock.recoverAt + PLANT_HOLD_MS });
    }
    if (profile.wind) return rangedWeaponPose(profile, attack.start, now, clock);
    return meleeWeaponPose(profile, now, clock, view);
};
