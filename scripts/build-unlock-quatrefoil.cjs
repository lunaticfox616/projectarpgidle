#!/usr/bin/env node
/* 해금 탭 단추 틀(2026-12-11 사용자: 고딕 사엽 장식 단추 틀을 루프 창 해금 탭 단추에, 흰 단추만 있어 눈이 아프니 종류별 색과 가시성):
 * 받은 그림(assets/ui/pixel/unlock-quatrefoil/source의 기본·올림·누름, 161 × 81 테두리 둘레)에서 밝은 바탕만 걷어 낸 틀을 만든다.
 *   node scripts/build-unlock-quatrefoil.cjs
 * 바탕색은 css/unlock-tab.css가 해금 갈래(장비, 룬, 성장)와 상태마다 칠하고, 이 틀이 그 위에 놓인다. 바탕의 사엽 무늬와 아래 그늘은
 * 바탕보다 어두운 만큼 반투명 검정으로, 위 빛줄은 반투명 흰색으로 남아 어느 바탕색 위에서도 무늬가 보인다. 테두리와 모서리 장식은 그대로다.
 */
const fs = require('node:fs'), path = require('node:path');
const { decodePng, encodePng } = require('./lib/png.cjs');
const DIR = path.join(__dirname, '..', 'assets/ui/pixel/unlock-quatrefoil');
const SOURCES = { normal: 'button.png', hover: 'hover.png', pressed: 'pressed.png' };
const WIDTH = 161, HEIGHT = 81, RING = 6;
const SHADE = [24, 14, 10];

const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
const saturation = (r, g, b) => { const max = Math.max(r, g, b); return max ? (max - Math.min(r, g, b)) / max : 0; };

/** The source cut to the frame's box (the base picture has a 6px clear margin the state pictures do not). */
function framePixels(png) {
    const left = (png.width - WIDTH) >> 1, top = (png.height - HEIGHT) >> 1, data = Buffer.alloc(WIDTH * HEIGHT * 4);
    for (let y = 0; y < HEIGHT; y++) png.data.copy(data, y * WIDTH * 4, ((top + y) * png.width + left) * 4, ((top + y) * png.width + left + WIDTH) * 4);
    return data;
}

/** The fill's brightness: the most common colour in the middle of the picture. */
function fillLuma(data) {
    const counts = new Map();
    for (let y = 25; y < 55; y++) for (let x = 40; x < 120; x++) {
        const at = (y * WIDTH + x) * 4, key = data.readUIntBE(at, 3);
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    const key = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    return luma(key >> 16, (key >> 8) & 255, key & 255);
}

/** A pale, grey pixel inside the ring belongs to the fill (its marks and bevel too); the ring and corner ornaments are dark or golden. */
function isFill(data, x, y, fill) {
    if (x < RING || y < RING || x >= WIDTH - RING || y >= HEIGHT - RING) return false;
    const at = (y * WIDTH + x) * 4, [r, g, b] = data.subarray(at, at + 3);
    return saturation(r, g, b) < 0.25 && luma(r, g, b) >= fill - 110;
}

function clearFill(data) {
    const fill = fillLuma(data);
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
        if (!isFill(data, x, y, fill)) continue;
        const at = (y * WIDTH + x) * 4, light = luma(data[at], data[at + 1], data[at + 2]);
        const dark = light <= fill;
        const alpha = dark ? Math.min(1, (fill - light) / fill * 2.2) : Math.min(1, (light - fill) / Math.max(1, 255 - fill) * 0.6);
        const [r, g, b] = dark ? SHADE : [255, 255, 255];
        data[at] = r; data[at + 1] = g; data[at + 2] = b; data[at + 3] = Math.round(alpha * 255);
    }
    return data;
}

for (const [name, file] of Object.entries(SOURCES)) {
    const png = decodePng(fs.readFileSync(path.join(DIR, 'source', file)));
    fs.writeFileSync(path.join(DIR, `${name}.png`), encodePng(WIDTH, HEIGHT, clearFill(framePixels(png))));
}
console.log('unlock quatrefoil frames written');
