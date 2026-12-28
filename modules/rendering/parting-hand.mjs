// The last panel starts on two hands that never quite meet. Use just the opening
// of each class's unarmed pose, before the pointing arm goes up into the air.
const PALM = { warrior: 3, wanderer: 3, cleric: 3, archer: 2, occultist: 3, alchemist: 2 };

export function farewellPose(state, position) {
    const cue = state.storyCue;
    if (!cue?.ended || cue.run.source || ![2, 4, 10].includes(cue.run.act)) return;
    if (!['defeat', 'class'].includes(cue.key)) return;
    const target = state.gridProj.cellToScreen(cue.gx, cue.gy);
    const facing = target.x > position.x ? 'east' : 'west';
    if (cue.run.act !== 10) return { facing };
    return { moving: false, attack: null, facing, reachMs: cue.reduced || cue.key === 'class' ? Infinity : cue.age };
}

export function offerFrame(classId, since) {
    if (since < 1180) return 0;
    if (since < 1450) return 1;
    if (since < 1720) return 2;
    return PALM[classId];
}

// Sixteen-pixel heroes have the same exposed palm and a one-pixel cuff. Draw the
// sleeve to match the idle cell, filtering out the non-human skins at the caller.
const CLOTH = { warrior: '#b9aeaf', wanderer: '#af9875', cleric: '#e3ccba',
    archer: '#bba28e', occultist: '#73515a', alchemist: '#a68b77' };
export function offerPalm(ctx, figure, base, pose) {
    if (!pose.handStep || pose.skinId) return;
    const size = figure.scale * pose.clip.dot;
    const x = Math.round(figure.axis + 1.25 * size), y = Math.round(base - size * 4);
    const dot = Math.max(1, Math.round(size));
    const hand = pose.handStep;
    const up = hand - 2;
    ctx.fillStyle = '#21171d';
    ctx.fillRect(x, y - dot, (hand + 1) * dot, 3 * dot);
    ctx.fillRect(x + hand * dot, y - (1 + up) * dot, 3 * dot, 3 * dot);
    ctx.fillStyle = CLOTH[pose.sleeve];
    ctx.fillRect(x, y, hand * dot, dot);
    ctx.fillStyle = '#f2c8af';
    ctx.fillRect(x + hand * dot, y - up * dot, 2 * dot, dot);
    ctx.fillStyle = '#fcdcc4';
    ctx.fillRect(x + (1 + hand) * dot, y - up * dot, dot, dot);
}

// Elbow, cuff and angle in each class's own raise sheet. Keep the cloth, gloves,
// proportions and planted feet. The hand opens before the spell gesture would point.
const SLEEVES = {
    warrior: [72,52,90,52,.46], wanderer: [46,33,60,32,.89],
    cleric: [42,39,56,41,.53], archer: [34,52,45,53,.18],
    occultist: [49,32,73,32,.62], alchemist: [40,36,54,31,.99]
};
const HAND = [
    '    ###     ',
    '   #321#    ',
    '  ##32#  ###',
    ' ##332###33#',
    ' #33333332# ',
    ' #2333222#  ',
    ' #122221#   ',
    '  #111##    ',
    '   ###      '
];
const SKIN = ['#1f151d','#985448','#eaa98d','#fedabc'];
const GLOVE = ['#160e13','#2e2020','#503938','#805849'];

function spreadFingers(ctx, x, y, palette) {
    for (let row = 0; row < HAND.length; row++) {
        for (let col = 0; col < HAND[row].length; col++) {
            const mark = HAND[row][col];
            if (mark === ' ') continue;
            ctx.fillStyle = palette[Number(mark) || 0];
            ctx.fillRect(x + col - 3, y + row - 4, 1, 1);
        }
    }
}

export function lowerSleeve(doc, source, pose) {
    const { w, h } = pose.clip, start = pose.frame * w;
    const [ex, ey, wx, wy, angle] = SLEEVES[pose.sleeve];
    const canvas = doc.createElement('canvas');
    canvas.width = w + 12;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, start, 0, w, h, 0, 0, w, h);
    ctx.clearRect(ex, ey - 12, w - ex, 24);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.drawImage(source, start + ex - 3, ey - 11, wx - ex + 3, 21, -3, -11, wx - ex + 3, 21);
    ctx.restore();
    const dx = (wx - ex) * Math.cos(angle) - (wy - ey) * Math.sin(angle);
    const dy = (wx - ex) * Math.sin(angle) + (wy - ey) * Math.cos(angle);
    const gloved = pose.sleeve === 'cleric' || pose.sleeve === 'archer';
    spreadFingers(ctx, ex + Math.round(dx), ey + Math.round(dy), gloved ? GLOVE : SKIN);
    return { source: canvas, ready: true, sleeve: pose.sleeve };
}
