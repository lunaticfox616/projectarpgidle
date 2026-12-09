import { AWAY_HUNT } from '../data/away-hunt.mjs';

const TINTS_KEPT = 16;
const OUTLINE = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1]]);

/** 방치 정산 창의 사냥 장면 한 장을 그린다(modules/ui/away-hunt-scene.mjs가 고른 장과 자리). 그림 도트 하나 = 캔버스 화소 하나이고
 * 자리는 정수로 맞춘다. 그림은 장 그대로 찍고(왼쪽을 보는 몬스터는 좌우만 뒤집는다), 늘이거나 기울이지 않는다. 하늘은 비워 두어
 * 창의 바탕이 비치고, 바닥은 지역의 땅 색 띠다. 게임 상태를 읽거나 바꾸지 않는다. */
export class AwayHuntPainter {
    constructor(deps) {
        this.deps = deps, this.tints = /* @__PURE__ */ new Map(), this.labels = /* @__PURE__ */ new Map(), this.floor = null, this.edge = null;
    }

    release() {
        this.tints.clear();
        this.labels.clear();
        this.floor = null;
        this.edge = null;
    }

    /** @param {CanvasRenderingContext2D} ctx @param {object} frame modules/ui/away-hunt-scene.mjs framePoses의 모양 */
    paint(ctx, frame) {
        ctx.setTransform(1, 0, 0, 1, 0, 0), ctx.imageSmoothingEnabled = false, ctx.globalAlpha = 1, ctx.clearRect(0, 0, frame.width, frame.height), this.drawFloor(ctx, frame);
        for (const prop of frame.props) this.drawProp(ctx, prop, frame.feetY, frame.mobile);
        frame.monster && this.drawMonster(ctx, frame.monster, frame.feetY), frame.hero && this.drawHero(ctx, frame.hero, frame.feetY), frame.shot && this.drawShot(ctx, frame.shot), frame.effect && this.drawEffects(ctx, frame.effect), frame.floats && this.drawFloats(ctx, frame.floats), this.fadeEdges(ctx, frame);
    }

    /** 땅 색 띠(floorTile 도트마다 되풀이하는 무늬, 캔버스보다 한 무늬 넓다): 위로 갈수록 옅어지고, 밝고 어두운 자갈 도트가 흩어진다.
     * 색이나 캔버스 너비가 바뀔 때만 다시 만들어 프레임마다 한 번 찍는다. */
    floorStrip(palette, span) {
        const tile = AWAY_HUNT.floorTile, width = (Math.ceil(span / tile) + 1) * tile, key = palette.earth + palette.sky + width;
        if (this.floor && this.floor.key === key) return this.floor.canvas;
        const canvas = this.deps.document.createElement("canvas"), rows = AWAY_HUNT.floorRows;
        canvas.width = width, canvas.height = rows;
        const ctx = canvas.getContext("2d");
        for (let i = 0; i < rows; i++) ctx.globalAlpha = 0.14 + 0.62 * (i / (rows - 1)), ctx.fillStyle = palette.earth, ctx.fillRect(0, i, width, 1);
        ctx.globalAlpha = 0.85;
        for (let i = 0; i < 26; i++) {
            const x = (i * 37 + 11) % tile, y = 3 + i * 7 % (rows - 4);
            ctx.fillStyle = i % 3 === 0 ? palette.sky : "#0c0a0d";
            for (let from = 0; from < width; from += tile) ctx.fillRect(from + x, y, i % 4 === 0 ? 2 : 1, 1);
        }
        return this.floor = { key, canvas }, canvas;
    }

    drawFloor(ctx, frame) {
        const strip = this.floorStrip(frame.palette, frame.width), shift = Math.floor(frame.scroll) % AWAY_HUNT.floorTile;
        ctx.drawImage(strip, -shift, frame.height - AWAY_HUNT.floorRows);
    }

    /** 지역 소품: 발을 바닥 줄보다 두 도트 뒤에 두고 조금 옅게(멀리 있다). */
    drawProp(ctx, prop, feetY, mobile) {
        if (!prop.picture.ready) return;
        const [w, h, footX, footY] = prop.size, sc = mobile ? 0.55 : 1;
        ctx.globalAlpha = mobile ? 0.74 : 0.9, ctx.drawImage(prop.picture.source, 0, 0, w, h, Math.round(prop.x - footX * sc), Math.round(feetY - 2 - footY * sc), Math.max(1, Math.round(w * sc)), Math.max(1, Math.round(h * sc))), ctx.globalAlpha = 1;
    }

    /** 발밑 그림자: 세 줄의 납작한 타원 도트. */
    drawShadow(ctx, x, feetY, half) {
        const alpha = ctx.globalAlpha;
        ctx.fillStyle = '#000';
        ctx.globalAlpha = alpha * 0.32;
        ctx.fillRect(Math.round(x - half), feetY + 1, half * 2, 1);
        ctx.fillRect(Math.round(x - half + 3), feetY + 2, Math.max(2, half * 2 - 6), 1);
        ctx.globalAlpha = alpha;
    }

    /** 한 장을 한 색으로 칠한 그림(몬스터가 맞았을 때의 번쩍임, 주인공이 맞았을 때의 테). 가장 최근 TINTS_KEPT장만 들고 있는다. */
    tinted(source, cell, colour) {
        const key = `${cell.url}|${cell.x}|${cell.y}|${colour}`;
        let canvas = this.tints.get(key);
        if (canvas) return canvas;
        canvas = this.deps.document.createElement("canvas"), canvas.width = cell.w, canvas.height = cell.h;
        const c = canvas.getContext("2d");
        return c.drawImage(source, cell.x, cell.y, cell.w, cell.h, 0, 0, cell.w, cell.h), c.globalCompositeOperation = "source-in", c.fillStyle = colour, c.fillRect(0, 0, cell.w, cell.h), this.tints.set(key, canvas), this.tints.size > TINTS_KEPT && this.tints.delete(this.tints.keys().next().value), canvas;
    }

    /** 몬스터: 왼쪽을 보도록 발을 축으로 좌우만 뒤집어 찍는다. 맞은 순간은 흰 번쩍임을 덧찍고, 쓰러지면 옅어진다. */
    drawMonster(ctx, monster, feetY) {
        const { picture, stillPicture: sp, cell: originalCell, footX, footY, x, alpha, flash, half, scale: sc = 1, lift: lf = 0 } = monster;
        let pic = picture, cell = originalCell;
        if (!pic.ready) {
            if (sp && sp.ready) {
                pic = sp, cell = { url: sp.url, x: 0, y: 0, w: originalCell.w, h: originalCell.h };
            } else return;
        }
        if (alpha <= 0) return;
        const dw = Math.max(1, Math.round(cell.w * sc)), dh = Math.max(1, Math.round(cell.h * sc));
        ctx.save(), ctx.imageSmoothingEnabled = false, ctx.globalAlpha = alpha, this.drawShadow(ctx, x, feetY, half), ctx.translate(Math.round(x), 0), ctx.scale(-1, 1);
        const left = -Math.round(footX * sc), top = Math.round(feetY - (footY + lf) * sc);
        ctx.drawImage(pic.source, cell.x, cell.y, cell.w, cell.h, left, top, dw, dh), flash && (ctx.globalAlpha = alpha * 0.85, ctx.drawImage(this.tinted(pic.source, cell, AWAY_HUNT.flash), 0, 0, cell.w, cell.h, left, top, dw, dh)), ctx.restore();
    }

    /** 주인공: 오른쪽을 본다. 맞았을 때는 붉은 테를 두르고 몇 도트 뒤로 밀린다(무대와 같은 규칙, data/stage-characters.js hit). */
    drawHero(ctx, hero, feetY) {
        if (hero.mobile) {
            this.drawMobileHero(ctx, hero, feetY);
            return;
        }
        const { picture, clip, frame, hurt } = hero;
        if (!picture.ready) return;
        const x = Math.round(hero.x - (hurt ? hurt.back : 0)), left = x - clip.ax, top = feetY - clip.ay, cell = { url: picture.url, x: frame * clip.w, y: 0, w: clip.w, h: clip.h };
        if (this.drawShadow(ctx, x, feetY, 12), hurt && hurt.outline) {
            const rim = this.tinted(picture.source, cell, hurt.outline);
            for (const [dx, Ze] of OUTLINE) ctx.drawImage(rim, left + dx, top + Ze);
        }
        ctx.drawImage(picture.source, cell.x, 0, clip.w, clip.h, left, top, clip.w, clip.h);
    }

    /** 타격 이펙트: 잘라 둔 띠(장 하나가 effectSize 정사각형)에서 그 장을 몸 가운데에. */
    drawEffects(ctx, effect) {
        const size = AWAY_HUNT.effectSize, sz = effect.size || size, left = Math.round(effect.x - sz / 2), top = Math.round(effect.y - sz / 2);
        for (const index of effect.indices) ctx.drawImage(effect.strip, index * size, 0, size, size, left, top, sz, sz);
    }

    /** 피해 숫자 하나를 그려 둔 작은 캔버스(갈무리 도트 글꼴, 검은 테). 글을 프레임마다 그리면 휴대폰 속도에서 한 번에 1ms가 넘어
     * 숫자마다 한 번만 그리고 찍는다. 숫자는 장면마다 몇 가지뿐이다. */
    label(text, font) {
        const key = font + '|' + text;
        let canvas = this.labels.get(key);
        if (canvas) return canvas;
        canvas = this.deps.document.createElement('canvas');
        const c = canvas.getContext('2d'), size = AWAY_HUNT.fontPx, pad = 2, face = `${size}px ${font}`;
        c.font = face;
        canvas.width = Math.ceil(c.measureText(text).width) + pad * 2;
        canvas.height = size + pad * 2 + 2;
        c.font = face;
        c.textBaseline = 'alphabetic';
        c.lineWidth = 3;
        c.lineJoin = 'round';
        c.strokeStyle = AWAY_HUNT.numberInk;
        c.fillStyle = '#fff';
        c.strokeText(text, pad, size + pad);
        c.fillText(text, pad, size + pad);
        this.labels.set(key, canvas);
        return canvas;
    }

    /** 피해 숫자: 그려 둔 숫자를 머리 위 자리에 정수로 찍는다(아래쪽 끝이 그 줄). 가장 높은 숫자가 캔버스 위로 나가면(키 큰 몬스터)
     * 보이는 숫자를 모두 같은 만큼 내려 숫자 사이는 그대로 둔다. */
    drawFloats(ctx, floats) {
        const marks = floats.rows.map((mark) => {
            const image = this.label(mark.label, floats.font);
            return { image, alpha: mark.alpha, left: Math.round(floats.x + mark.shift - image.width / 2), top: Math.round(floats.y - mark.lift - image.height) };
        }), down = Math.max(2, -Math.min(...marks.map((mark) => mark.top)) + 2);
        for (const mark of marks) ctx.globalAlpha = mark.alpha, ctx.drawImage(mark.image, mark.left, mark.top + down);
        ctx.globalAlpha = 1;
    }

    /** 양 끝을 투명하게 하는 가로 그라디언트(캔버스 너비가 바뀔 때만 다시 만든다). 너비가 너무 좁으면 null. */
    edgeMask(ctx, width) {
        if (this.edge && this.edge.ctx === ctx && this.edge.width === width) return this.edge.mask;
        const edge = AWAY_HUNT.edgeFade / Math.max(1, width);
        if (edge >= 0.5) return null;
        const mask = ctx.createLinearGradient(0, 0, width, 0);
        mask.addColorStop(0, 'rgba(0,0,0,0)');
        mask.addColorStop(edge, '#000');
        mask.addColorStop(1 - edge, '#000');
        mask.addColorStop(1, 'rgba(0,0,0,0)');
        this.edge = { ctx, width, mask };
        return mask;
    }

    /** 양 끝을 edgeFade 도트에 걸쳐 투명하게: 들어오는 몬스터와 흐르는 바닥이 창 안에서 끊기지 않고 스며든다. */
    fadeEdges(ctx, frame) {
        const mask = this.edgeMask(ctx, frame.width);
        if (!mask) return;
        ctx.globalCompositeOperation = 'destination-in';
        ctx.fillStyle = mask;
        ctx.fillRect(0, 0, frame.width, frame.height);
        ctx.globalCompositeOperation = 'source-over';
    }

    drawShot(ctx, shot) {
        const dx = shot.tx - shot.sx, dy = shot.ty - shot.sy, x = shot.sx + dx * shot.t, y = shot.sy + dy * shot.t, ang = Math.atan2(dy, dx);
        ctx.save(), ctx.translate(Math.round(x), Math.round(y)), ctx.rotate(ang);
        ctx.globalAlpha = 0.45, ctx.fillStyle = shot.color, ctx.fillRect(-10, -1, 10, 2);
        ctx.globalAlpha = 0.95, ctx.fillStyle = shot.color, ctx.fillRect(-3, -2, 6, 4);
        ctx.fillStyle = "#fff8e0", ctx.fillRect(-1, -1, 4, 2);
        ctx.restore();
    }

    drawMobileHero(ctx, hero, feetY) {
        const actors = this.deps.stageActors;
        if (!actors || typeof actors.drawPlayer != "function") return;
        const x = Math.round(hero.x + hero.lunge), y = Math.round(feetY - hero.hop);
        ctx.save(), ctx.imageSmoothingEnabled = false;
        actors.drawPlayer(ctx, x, y, {
            classId: hero.classId,
            skinId: hero.skinId || null,
            stance: hero.stance,
            tile: hero.tile,
            facing: "east",
            moving: !!hero.moving,
            running: false,
            moveRate: 1.05,
            moveDirection: "east",
            attack: hero.attack || null,
            spell: !!hero.spell,
            throwsWeapon: !!hero.throwsWeapon,
            motion: hero.motion || null,
            hurtAt: hero.hurtAt,
            weaponCombat: !!hero.combat,
            weaponStrikeIndex: hero.strikeIndex | 0,
            weaponFollowThrough: false,
            weaponHoldFinish: false,
            alpha: 1
        }, hero.clock);
        if (hero.cheerT >= 0) {
            const t = hero.cheerT, tw = Math.floor(t * 10) % 2;
            ctx.fillStyle = tw ? "#ffe396" : "#fff6d6";
            const pts = [[-14, -44], [15, -41], [2, -51]];
            for (let i = 0; i < pts.length; i++) {
                const [px, py] = pts[i], dy = Math.round(Math.sin((t * 6 + i) * Math.PI) * 2);
                ctx.fillRect(x + px, y + py + dy, 2, 2);
            }
        }
        ctx.restore(), ctx.imageSmoothingEnabled = false;
    }
}
