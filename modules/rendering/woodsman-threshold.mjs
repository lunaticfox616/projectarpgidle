import { ease, share } from './entrance-timing.mjs';

// The axe belongs to the far side of the sky. Only its shadow reaches the stone.
const cut = [[-19,0],[-14,12],[-12,13],[-9,24],[-9,27],[-5,30],[-4,37],[3,46],[3,49],[6,54],[11,59],[10,61],[18,69],[22,77],[30,84],[35,92]];
const edge = [[-61,13],[-58,6],[-51,-3],[-42,-10],[-31,-15],[-20,-17],[-7,-17],[4,-15],[15,-9],
    [24,0],[28,7],[22,4],[15,3],[10,4],[7,8],[7,25],[5,27],[6,45],[8,70],[11,105],
    [12,144],[-1,144],[-5,85],[-8,45],[-8,27],[-10,25],[-10,9],[-17,4],[-26,0],[-36,-1],[-45,1],[-55,6]];
function blade(ctx, size, sweep) {
    ctx.translate(Math.round(size*(.82-1.06*sweep)), Math.round(size*(.03+.10*sweep)));
    ctx.scale(size/100, size/135);
    ctx.transform(1, -.07, .54, 1, 0, 0);
    const dusk = ctx.createLinearGradient(-32, -10, 2, 120);
    dusk.addColorStop(0,'rgba(28,18,33,.73)');
    dusk.addColorStop(.38,'#1c1121');
    dusk.addColorStop(1,'rgba(21,10,24,.1)');
    ctx.fillStyle = dusk;
    ctx.beginPath();
    for (const [x,y] of edge) ctx.lineTo(x,y);
    ctx.fill();
}

function split(ctx, spread, ink) {
    ctx.fillStyle = ink;
    ctx.beginPath();
    for (const [x,y] of cut) ctx.lineTo(x,y);
    for (let i=cut.length-1;i>=0;i--) {
        const [x,y] = cut[i];
        ctx.lineTo(x + spread * (1 - y/94) * (i===4 || i===8 ? 1.23 : 1),y);
    }
    ctx.fill();
}

function embers(ctx, time, width) {
    const offset = share(time,.17,.97);
    for (let i=0; i<17; i++) {
        const age = (offset + (i*11%17)/17) % 1;
        const [x,y] = cut[1+i%12];
        const side = i%2 ? 1 : -1;
        const left = Math.round(x + side*(width*.36+(9+i%5*5)*age));
        const top = Math.round(y + age*(16+i%4*7));
        ctx.fillStyle = i%3 ? '#fff1b5' : '#eca254';
        const unit = age<.6 ? 1.4 : .8;
        ctx.fillRect(left,top,unit,unit);
        if (i%4===1) ctx.fillRect(left+side*unit,top-unit*.8,unit,unit);
    }
}

function openSky(ctx,x,ground,time) {
    const extension = ease(share(time,.04,.42)), gap = ease(share(time,.23,.52)) * (1 - share(time,.7,1));
    const height = ground * 1.05;
    ctx.save();
    ctx.translate(x,-ground*.08);
    ctx.scale(height/100,height/100);
    ctx.beginPath();
    ctx.rect(-52,0,115,extension*95);
    ctx.clip();
    const amber = ctx.createRadialGradient(7,44,0,7,44,47);
    amber.addColorStop(0,'rgba(255,210,124,.75)');
    amber.addColorStop(1,'rgba(242,154,77,0)');
    ctx.fillStyle = amber;
    ctx.fillRect(-42,0,96,95);
    const width = 2+12*gap;
    ctx.translate(-width*.55,0);
    split(ctx,width+1.8,'#ffc267');
    split(ctx,width+.9,'#fff2b6');
    split(ctx,width,'#6b3641');
    split(ctx,width*.82,'#2b1c35');
    split(ctx,width*.48,'#130e1c');
    ctx.translate(1,0);
    split(ctx,.84,'#db7542');
    embers(ctx,time,width);
    ctx.restore();
}

export class WoodsmanThreshold {
    // The travel timer is saved in seconds and only ticks every 100ms. Interpolate at most one tick.
    progress(owner, deps) {
        if (deps.uiDisplay.reducedEffects()) return .72;
        const now=deps.performance.now();
        if (this.left !== owner.moveTimer) {
            this.left = owner.moveTimer;
            this.tick = now;
        }
        const left = this.left - Math.min(.1,(now-this.tick)/1000);
        return 1 - Math.max(0,left)/Math.max(.1,owner.moveTotalTime);
    }

    draw(ctx, owner, deps, frame) {
        const { p, area, room } = frame;
        const t = this.progress(owner, deps);
        const ground = Math.round(p.mapY + room.y0*p.tileH);
        const at = p.cellToScreen(owner.gridPlayer.gx,owner.gridPlayer.gy);
        const height = Math.max(0, area.height - ground), size = Math.min(area.width*.68, height*1.42);
        const fade = share(t,0,.12) * (1 - share(t,.84,1));
        if (!fade || !size || ground<1) return;
        ctx.save();
        const alpha = ctx.globalAlpha * fade;
        ctx.globalAlpha = alpha * .26;
        ctx.fillStyle = '#24152c';
        ctx.fillRect(0,0,area.width,area.height);
        ctx.globalAlpha = alpha;
        openSky(ctx, Math.round(at.x-size*.09), ground, t);
        ctx.beginPath();
        ctx.rect(0,ground,area.width,height);
        ctx.clip();
        ctx.translate(Math.round(at.x), Math.round(Math.max(ground+size*.13,at.y-size*.14)));
        ctx.globalAlpha = alpha * .76 * share(t,.27,.52);
        blade(ctx,size,ease(share(t,.29,1)));
        ctx.restore();
    }
}
