// Lightweight stamps use the same projected grid as the damage queue. Screen positions are never saved.
const hues = {
    kiln:['#458fca','#abfaff'], blood:['#a61938','#ffad82'], eclipse:['#29284f','#c7c7ff'],
    storm:['#bd8426','#fff6a8'], moon:['#5f4e9f','#e3d6ff'], ebb:['#148597','#adfff2'],
    thread:['#783b76','#ffbbf2'], mirror:['#8257af','#f3d9ff'], cover:['#947238','#fff2ad']
};

function floor(ctx,at,p,ink,alpha) {
    const w=Math.round(p.tileW*.9), h=Math.round(p.tileH*.87);
    const x=Math.round(at.x-w/2), y=Math.round(at.y-h/2);
    ctx.globalAlpha=alpha*.52;
    ctx.fillStyle=ink[0];ctx.fillRect(x,y,w,h);
    ctx.globalAlpha=alpha;
    ctx.fillStyle=ink[1];
    ctx.fillRect(x+2,y,w-4,1);ctx.fillRect(x+2,y+h-1,w-4,1);
    ctx.fillRect(x,y+1,1,h-2);ctx.fillRect(x+w-1,y+1,1,h-2);
}

// Two-tone silhouettes occupy the lower edge of the tile. The centre is free for the hero's feet.
const glyphs={
    kiln:['....1....','...121...','..12221..','.1222221.','122222221','122122221','122211221','.1222221.','..11111..'],
    blood:['.11...11.','1.1...1.1','..11.11..','.1122211.','112222211','121111121','.1122211.','..1...1..','.1.....1.'],
    eclipse:['...111...','..12221..','..12121..','..12121..','..12111..','..12111..','..12111..','.1222221.','111111111'],
    storm:['....11...','...121...','..121....','.1222221.','1111211..','...121...','..121....','..11.....','..1......'],
    moon:['..111....','.121.....','121......','121....2.','1221.....','12221...1','.12221121','..122221.','...1111..'],
    cover:['....2....','..22122..','221111122','211121112','211121112','.2111112.','.2111112.','..21112..','...222...']
};
const stamps = new Map();
function icon(ctx,kind,at,p,y) {
    if (!stamps.has(kind)) {
        const tile=ctx.canvas.ownerDocument.createElement('canvas');
        tile.width=tile.height=11;
        const pen=tile.getContext('2d');
        glyphs[kind].forEach((row,j)=>[...row].forEach((digit,i)=>{
            if (digit==='.') return;
            pen.fillStyle='#241724';pen.fillRect(i,j,3,3);
        }));
        glyphs[kind].forEach((row,j)=>[...row].forEach((digit,i)=>{
            if (digit==='.') return;
            pen.fillStyle=hues[kind][Number(digit)-1];pen.fillRect(i+1,j+1,1,1);
        }));
        stamps.set(kind,tile);
    }
    const size=11*Math.max(1,Math.round(p.tileW/25));
    ctx.drawImage(stamps.get(kind),Math.round(at.x-size/2),Math.round(y-size),size,size);
}

function paintMark(ctx,p,sign,now,step) {
    const k=sign.kind, ink=hues[k];
    if (!ink || k==='ebb' && (step===0 || sign.swept)) return;
    if (k==='cover') return shelterIcon(ctx,p,sign);
    const shimmer=.84+.15*Math.sin(now/210);
    for (const c of sign.cells) {
        if (c.cut) continue;
        const at=p.cellToScreen(c.gx,c.gy);
        floor(ctx,at,p,ink,k==='eclipse' ? 1 : shimmer);
        if (['kiln','blood','moon','storm'].includes(k))
            icon(ctx,k,at,p,at.y+p.tileH*.18);
    }
    shelterIcon(ctx,p,sign);
}

function shelterIcon(ctx,p,sign) {
    const k=sign.kind;
    if (sign.pillar) {
        const at=p.cellToScreen(sign.pillar.gx,sign.pillar.gy);
        icon(ctx,k,at,p,at.y);
    }
    if (k==='cover' && sign.cells.length) {
        const at=p.cellToScreen(sign.cells[Math.floor(sign.cells.length/2)].gx,sign.cells[Math.floor(sign.cells.length/2)].gy);
        icon(ctx,k,at,p,at.y);
    }
}

function pulse(ctx,p,source,sign,ratio) {
    const end=p.cellToScreen(source.gx,source.gy);
    ctx.globalAlpha=1;
    for (const cell of sign.cells) {
        if (cell.cut) continue;
        const at=p.cellToScreen(cell.gx,cell.gy);
        const x=Math.round(at.x+(end.x-at.x)*ratio),y=Math.round(at.y+(end.y-at.y)*ratio);
        ctx.strokeStyle=sign.kind==='blood'?'#d34350':'#fdf2a8';
        ctx.beginPath(); ctx.moveTo(at.x,at.y); ctx.lineTo(x,y); ctx.stroke();
        ctx.fillStyle=hues[sign.kind][1]; ctx.fillRect(x-2,y-2,5,5);
    }
}

function liveMark(ctx,p,entry,now) {
    const {move,source}=entry, sign=move.response || move.cast?.cover;
    if (!sign || move.cutAt) return;
    const elapsed=now-move.releasedAt;
    if (sign.kind==='blood') {
        if (move.next===0) pulse(ctx,p,source,sign,Math.min(1,elapsed/move.stages[0].ms));
    } else if (sign.kind==='storm' && sign.broken) {
        pulse(ctx,p,source,sign,Math.min(1,(elapsed-move.stages.at(-1).ms)/240));
    } else if (move.next<move.stages.length) paintMark(ctx,p,sign,now,move.next);
}

function paintWarning(ctx,p,enemy,now) {
    const area=enemy.patternArea, sign=area.response || area.woodsman?.cover;
    if (!sign) return;
    paintMark(ctx,p,sign,now,0);
    if (sign.kind!=='kiln' || sign.cooled) return;
    const at=p.cellToScreen(area.source.gx,area.source.gy);
    const dot=Math.max(2,Math.round(p.tileW/10));
    for (let i=0;i<3;i++) {
        ctx.fillStyle=i<sign.heat ? '#ffb44d' : '#633842';
        ctx.fillRect(Math.round(at.x+(i-1.5)*dot*2),Math.round(at.y+3),dot*1.5,dot);
    }
}

export function drawEncounterMarks(ctx,p,owner,live,timing) {
    const enemy=owner.enemies?.find(e=>e.bossLifeId && e.hp>0);
    if (!enemy) return;
    const now=timing.now();
    ctx.save();ctx.imageSmoothingEnabled=false;
    if (timing.isLiveWarning(enemy)) paintWarning(ctx,p,enemy,now);
    for (const entry of live) if (entry.source===enemy) liveMark(ctx,p,entry,now);
    ctx.restore();
}
