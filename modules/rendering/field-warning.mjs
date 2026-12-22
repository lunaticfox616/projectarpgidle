// Keep these marks inside the footprint of the existing art. One unit is a sprite pixel.
export function drawLock(ctx,at,size,fill) {
    const d=Math.max(1,Math.round(size/24));
    const x=Math.round(at.x),y=Math.round(at.y-size*.37);
    const gap=Math.round(fill*size*.32);
    ctx.fillStyle='#21151c';
    ctx.fillRect(x-gap-3*d,y-2*d,2*gap+6*d,4*d);
    ctx.fillStyle='#e7a24a';
    ctx.fillRect(x-gap-2*d,y-d,2*d,2*d);
    ctx.fillRect(x+gap,y-d,2*d,2*d);
    ctx.fillStyle='#ffedb1';
    ctx.fillRect(x-gap-d,y-d,2*gap+2*d,d);
    if(fill>.45)ctx.fillRect(x-d,y-3*d,2*d,3*d);
}

const crack=[[0,0],[-1,1],[-2,2],[-1,3],[0,4],[1,5],[0,6],[-1,7],[-2,8],[-3,9]];
export function drawHatching(ctx,at,size,fill) {
    const d=Math.max(1,Math.round(size/24));
    const x=Math.round(at.x),y=Math.round(at.y-size*.59);
    const count=Math.ceil(fill*crack.length);
    for(let i=0;i<count;i++) {
        const [dx,dy]=crack[i];
        ctx.fillStyle='#573033';
        ctx.fillRect(x+dx*d,y+dy*d,2*d,d);
        ctx.fillStyle='#ffedb1';
        ctx.fillRect(x+(dx+1)*d,y+dy*d,d,d);
    }
}

export function drawAmbushDust(ctx,p,cells,charge) {
    if(charge<.16)return;
    const d=Math.max(1,Math.round(p.tileW/34));
    ctx.save();
    for(const cell of cells) {
        const point=p.cellToScreen(cell.gx,cell.gy);
        const x=Math.round(point.x),y=Math.round(point.y+p.actorGroundOffsetY);
        for(let i=0;i<6;i++) {
            const t=Math.max(0,(charge-.16-i*.07)/.84);
            ctx.globalAlpha=Math.sin(t*Math.PI)*.85;
            const dx=(i%2?-1:1)*Math.round((i+6*t)*d);
            const dy=Math.round(t*(i%3+4)*d);
            ctx.fillStyle=i<3?'#985a32':'#dfae75';
            ctx.fillRect(x+dx-2*d,y-dy,4*d,2*d);
            ctx.fillStyle='#ffedb1';
            ctx.fillRect(x+dx,y-dy-d,d,d);
        }
    }
    ctx.restore();
}
