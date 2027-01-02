import { drawStoryHunt, drawStoryMark } from './story-hunt-scene.mjs';
/**
 * 잔잔한 사건의 그림(js/combat-incidents.js): 별똥별. 처음 들어선 방의 빈 칸에 별 하나가 오른쪽 위에서 비스듬히 떨어지고(fallMs), 닿은
 * 자리에서 네 갈래 빛이 퍼졌다가 사라진다(burstMs, 둘 다 data/act-exploration-maps.js ACT_EXPLORATION_INCIDENTS.star). 바닥 효과 층에서
 * 그린다(js/canvas-battlefield.js drawBattleGroundLayer). 크기는 칸 너비를 따른다(40점 칸에서 1배, 1.6배까지).
 * 그림 파일 없이 점과 선으로만 그리고, 도트 결을 지키려고 좌표를 정수로 맞춘다.
 */
class StageIncidents {
    constructor(deps) {
        this.deps = deps;
        this.STAR = Object.freeze({ from: Object.freeze([130, -270]), tail: 120, head: '#fff6c8', glow: '#ffe27a', ray: '#ffe9a0' });
        this.lerp = (a, b, t) => a + (b - a) * t;
    }

    /** 떨어지는 별: 꼬리(머리 쪽이 진한 여덟 마디)와 빛무리를 두른 머리. k: 크기 배율. */
    drawFall(ctx, end, progress, k) {
        const x = this.lerp(end.x + this.STAR.from[0] * k, end.x, progress), y = this.lerp(end.y + this.STAR.from[1] * k, end.y, progress);
        const len = Math.hypot(this.STAR.from[0], this.STAR.from[1]), ux = this.STAR.from[0] / len, uy = this.STAR.from[1] / len, tail = this.STAR.tail * k;
        ctx.lineWidth = Math.max(2, Math.round(3 * k));
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * tail, b = ((i + 1) / 8) * tail;
            ctx.globalAlpha = 0.9 * (1 - i / 8);
            ctx.strokeStyle = i < 3 ? this.STAR.head : this.STAR.glow;
            ctx.beginPath();
            ctx.moveTo(Math.round(x + ux * a), Math.round(y + uy * a));
            ctx.lineTo(Math.round(x + ux * b), Math.round(y + uy * b));
            ctx.stroke();
        }
        this.drawCore(ctx, Math.round(x), Math.round(y), k);
    }

    drawCore(ctx, x, y, k) {
        const r = Math.round(5 * k);
        ctx.globalAlpha = .34;
        ctx.fillStyle = this.STAR.glow;
        ctx.beginPath();
        ctx.arc(x,y,r*2.4,0,2*Math.PI);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = this.STAR.head;
        ctx.fillRect(x-2*r,y-1,4*r,2);
        ctx.fillRect(x-1,y-2*r,2,4*r);
        ctx.fillRect(x-r,y-2,2*r,4);
        ctx.fillRect(x-2,y-r,4,2*r);
    }

    /** 닿은 자리: 네 갈래 빛이 10에서 46점까지 뻗으며 옅어지고, 그 사이 대각선으로 반짝임. k: 크기 배율. */
    drawBurst(ctx, end, progress, k) {
        const fade = 1 - progress, reach = Math.round(this.lerp(10, 46, Math.sqrt(progress)) * k), cx = Math.round(end.x), cy = Math.round(end.y);
        const thick = Math.max(2, Math.round(3 * k)), dot = Math.max(2, Math.round(3 * k));
        ctx.globalAlpha = fade;
        ctx.fillStyle = this.STAR.ray;
        ctx.fillRect(cx - reach, cy - Math.floor(thick / 2), reach * 2, thick);
        ctx.fillRect(cx - Math.floor(thick / 2), cy - reach, thick, reach * 2);
        ctx.strokeStyle = this.STAR.glow;
        ctx.lineWidth = 2 * k;
        ctx.beginPath();
        ctx.ellipse(cx,cy,reach,reach*.36,0,0,Math.PI*2);
        ctx.stroke();
        const twinkle = Math.round(reach * 0.5);
        ctx.globalAlpha = fade * 0.75;
        for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) ctx.fillRect(cx + dx * twinkle - 1, cy + dy * twinkle - 1, dot, dot);
        ctx.globalAlpha = fade;
        ctx.fillStyle = this.STAR.head;
        ctx.fillRect(cx - dot, cy - dot, dot * 2, dot * 2);
    }

    /** 바닥 효과 층: battleFx의 'fallingStar'(js/combat-incidents.js dropStar)마다. view: { now, gridProj } */
    ground(ctx, view) {
        view.storyMark=drawStoryHunt(ctx,view,this.deps);
        const { fallMs, burstMs } = this.deps.ACT_EXPLORATION_INCIDENTS.star, k = Math.min(1.6, Math.max(1, (Number(view.gridProj.tileW) || 40) / 40));
        for (const fx of this.deps.battleFx) {
            if (fx.type !== 'fallingStar' || !fx.cell || view.now < fx.start || view.now - fx.start >= fallMs + burstMs) continue;
            const end = view.gridProj.cellToScreen(fx.cell.gx, fx.cell.gy), age = view.now - fx.start;
            if (!end) continue;
            ctx.save();
            if (this.deps.reduced()) this.drawCore(ctx, Math.round(end.x), Math.round(end.y), k);
            else if (age < fallMs) this.drawFall(ctx, end, age / fallMs, k);
            else this.drawBurst(ctx, end, (age - fallMs) / burstMs, k);
            ctx.restore();
        }
    }
}

export function createStageIncidents(deps) {
    const instance = new StageIncidents(deps);
    return Object.freeze({ ground: instance.ground.bind(instance), mark: drawStoryMark });
}
