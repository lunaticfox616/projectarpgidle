// The number's face describes its element. Critical hits lean, excess damage leaves a red lower edge.
const dotTints = { fire: '#ffb07a', cold: '#8be8ff', light: '#ffe97d', chaos: '#d79cff', phys: '#dcd6cc' };
const incoming = ['#ff9c9c', '#ff4b4b', '#c92228'];
const defense = ['#e4e9ef', '#b6bfc9'];

export function damagePalette(element) {
    return {
        phys: ['#ffffff', '#f4ede3', '#d5cabe'],
        fire: ['#ffe6af', element('fire'), '#ff5434'],
        cold: ['#edffff', element('cold'), '#479fff'],
        light: ['#fffcd5', element('light'), '#fdb525'],
        chaos: ['#f2d8ff', '#cd94ff', element('chaos')]
    };
}

function colorsFor(row, palette) {
    const { text, cue } = row;
    if (cue) return text.bodyCue && text.color ? [text.color] : defense;
    if (text.enemyHit) return text.deflected ? ['#b7c8c5'] : incoming;
    if (text.dot) return [dotTints[text.dotType] || dotTints.phys];
    return palette[text.dotType] || palette.phys;
}

function drawUnderlay(ctx, row) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = row.focus && row.finish ? 4 : 3;
    ctx.strokeStyle = '#100e18';
    if (row.finish) {
        if (!row.group) ctx.strokeText(row.label, -1, 3);
        ctx.strokeStyle = row.group ? '#6e1a29' : '#c9422d';
        ctx.strokeText(row.label, row.group ? 0 : -1, row.group ? 1.5 : 2);
        ctx.strokeStyle = '#180f1b';
    } else if (row.crit && !row.group) {
        ctx.strokeText(row.label, -1, 1.5);
    }
    ctx.strokeText(row.label, 0, 0);
}

function ink(ctx, row, colors) {
    if (colors.length === 1) return colors[0];
    const fill = ctx.createLinearGradient(0, -row.size * .84, 0, 1);
    if (row.direct) {
        fill.addColorStop(0, row.focus ? '#fffdf6' : colors[0]);
        fill.addColorStop(.24, colors[0]);
        fill.addColorStop(.51, colors[1]);
        fill.addColorStop(.56, colors[2]);
        fill.addColorStop(.86, colors[1]);
        fill.addColorStop(1, colors[0]);
    } else {
        colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
    }
    return fill;
}

function shine(ctx, row) {
    const t = (row.age - 35) / 152;
    if (t <= 0 || t >= 1 || row.group || row.reduced) return;
    const left = (row.width + 34) * t - 26;
    const light = ctx.createLinearGradient(left, -row.size * .5, left + 18, 0);
    light.addColorStop(0, '#ffffff00');
    light.addColorStop(.5, '#ffffff');
    light.addColorStop(1, '#ffffff00');
    ctx.fillStyle = light;
    ctx.fillText(row.label, 0, 0);
}

function paintCount(ctx, row, color) {
    ctx.translate(row.width + 5, -2);
    ctx.font = row.tagFont;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#100e18';
    ctx.strokeText(row.count, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(row.count, 0, 0);
}

export function paintDamageLabel(ctx, row, palette) {
    const colors = colorsFor(row, palette);
    ctx.save();
    ctx.translate(row.x, row.y);
    ctx.scale(row.scale, row.scale);
    ctx.globalAlpha = row.alpha;
    ctx.font = row.font;
    if (row.crit) {
        ctx.save();
        const slant = (row.group ? .17 : .23) + (row.reduced ? 0 : .12 * Math.max(0, 1 - row.age / 145));
        ctx.transform(1, 0, -slant, 1, -row.size * slant * .42, 0);
    }
    drawUnderlay(ctx, row);
    ctx.fillStyle = ink(ctx, row, colors);
    ctx.fillText(row.label, 0, 0);
    if (row.crit) {
        shine(ctx, row);
        ctx.restore();
    }
    if (row.count) paintCount(ctx, row, colors[1] || colors[0]);
    ctx.restore();
}
