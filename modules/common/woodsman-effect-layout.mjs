import { clampNumber } from './numbers.mjs';
import { WOODSMAN_BATTLE } from '../data/woodsman-battle.mjs';

const LANCE_ROOTS = [540, 690, 840];
export const woodTravels = e => ['annulus', 'front', 'sidefront'].includes(e.kind);

export function woodGeometry(event, age) {
    const t = clampNumber(age / event.duration, 0, 1);
    if (event.kind === 'annulus') return { ...event, radius: 140 + t * (event.range || 530) };
    if (event.kind === 'front') return { ...event, y: 500 + t * 360 };
    if (event.kind === 'sidefront') return { ...event, x: event.fromX + (event.toX - event.fromX) * t };
    return event;
}

function effectFrame(event, age) {
    const t = age / event.duration;
    if (woodTravels(event)) return [.08, .19, .49, .76, .94].filter(n => t >= n).length;
    if (age < 160) return age < 80 ? 0 : 1;
    return 2 + [.47, .68, .86].filter(n => t >= n).length;
}

function waveStamps(e, aspect) {
    const stamps = [];
    for (const [left, right] of waveSpans(e)) {
        const count = Math.ceil((right - left) / 320), step = (right - left) / count;
        for (let i = 0; i < count; i++) {
            // Overlap the crests. Only the authored corridor separates the two sides.
            const w = step / .66;
            stamps.push({ x: left + (i + .5) * step, y: e.y, w, h: w / aspect, left, right });
        }
    }
    return stamps;
}

function waveSpans(e) {
    return e.gapWidth ? [[220, e.gap - e.gapWidth / 2], [e.gap + e.gapWidth / 2, 1452]] : [[220, 1452]];
}

const oval = (x, y, rx, ry, angle = 0) => ({ kind: 'oval', x, y, rx, ry, angle });

function bladeFootprint(event, aspect) {
    const direction = event.mirrored ? -1 : 1;
    const dx = 620 * .30 * direction, dy = -620 * .245 / aspect;
    return oval(event.x + 12 * direction, event.y + 66 / aspect, Math.hypot(dx, dy), 29, Math.atan2(dy, dx));
}

// Authored floor contact in the same coordinate space as the art. Texture details never split a hit zone.
export function woodGroundRegions(event, age, aspect) {
    const e = woodGeometry(event, age);
    if (e.kind === 'front') return waveSpans(e).map(([left, right]) => ({
        kind: 'band', left, right, y: e.y, halfDepth: 28
    }));
    if (e.kind === 'lane' || e.kind === 'sidefront') return LANCE_ROOTS.map(y => oval(e.x, y, 82, 45));
    if (e.kind === 'ellipse') return [oval(e.x, e.y, e.rx, e.ry)];
    if (e.kind === 'segment') return [bladeFootprint(e, aspect)];
    return [{ kind: 'ring', x: e.x, y: e.y, radius: e.radius, width: 38, depth: .43 }];
}

// Positions are on the reference floor. Upright sprites keep square screen pixels.
function effectStamps(e, aspect) {
    const square = (x, y, w) => ({ x, y, w, h: w / aspect });
    if (e.kind === 'front') return waveStamps(e, aspect);
    if (e.kind === 'lane' || e.kind === 'sidefront') return LANCE_ROOTS.map(y => square(e.x, y, 220));
    if (e.kind === 'ellipse') return [square(e.x, e.y, e.fx === 'nova' ? 300 : 230)];
    if (e.kind === 'segment') return [square(e.x, e.y, 620)];
    const w = e.radius * 2 / .82;
    return [{ x: e.x, y: e.y, w, h: w * .95 }];
}

export function woodEffectLayout(event, age, aspect) {
    const frame = effectFrame(event, age), anchors = WOODSMAN_BATTLE.anchors[event.fx];
    return { frame, anchor: anchors[Math.min(frame, anchors.length - 1)],
        mirrored: event.kind === 'segment' && !!event.mirrored, stamps: effectStamps(woodGeometry(event, age), aspect) };
}
