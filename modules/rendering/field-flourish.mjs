import { forgeTemper } from '../data/field-plays.mjs';

// Use the object's ground point as the origin, in 32 dots per cell.
export function fieldDetail(ctx,row,at,unit,now) {
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    ctx.scale(unit,unit);
    if (row.kind==='sealed' && row.phase==='warning') spill(ctx,now?1-row.remainingMs/900:0);
    if (row.kind==='mirror') cracks(ctx,row.glass?.length||0);
    if (row.kind==='forge') cinders(ctx,row.coals);
    if (row.chime) mist(ctx,now,row.chime);
    ctx.restore();
}

function spill(ctx,t) {
    for (let i=0;i<6;i++) {
        const p=Math.min(1,Math.max(0,(t-i*.05)*1.6));
        const x=Math.round((i%2?1:-1)*(3+p*(5+i)));
        const y=Math.round(-8*(1-p)-Math.sin(p*Math.PI)*(4+i));
        ctx.fillStyle='#854717';
        ctx.fillRect(x-1,y-1,3,2);
        ctx.fillStyle='#ffdb61';
        ctx.fillRect(x-1,y-2,2,2);
        ctx.fillStyle='#fff4c0';
        ctx.fillRect(x-1,y-2,1,1);
    }
}

function cracks(ctx,count) {
    for(let i=0;i<count;i++) {
        const side=i%2?1:-1, dy=i<2?-1:1;
        ctx.fillStyle='#bbfff9';
        for(let j=0;j<5;j++)ctx.fillRect(side*j,-13+dy*(j+(j>2?2:0)),1,2);
    }
}

function cinders(ctx,coals) {
    if (!coals) return;
    for (let i=0;i<coals.length;i++) {
        const x=(i-1)*5;
        ctx.fillStyle=forgeTemper[coals[i]].color;
        ctx.fillRect(x-1,-6,3,2);
        ctx.fillStyle='#fff7ce';
        ctx.fillRect(x,-7,1,2);
    }
}

function mist(ctx,now,chime) {
    ctx.globalAlpha*=.16+.25*chime.entered/chime.total;
    for(let i=0;i<8;i++) {
        const f=((now+i*277)%2100)/2100;
        const x=Math.round((i%2?-1:1)*(5+14*f));
        const y=Math.round(i%4-6*f*f);
        ctx.fillStyle=i%3?'#918ec8':'#d2c4ff';
        ctx.fillRect(x-4,y,8,1);
        ctx.fillRect(x-2,y-1,4,1);
    }
}

export function fieldSize(e) {
    if (e?.fieldForm==='brood') return 1.22+.04*(e.feasts||0);
    if (e?.fieldForm==='larva') return .74;
    return 1;
}

// Worn on the sprite, in its local facing. No extra text or status icons.
export function fieldAttire(ctx,enemy,pos,height,dot) {
    if (enemy.parasiteHost) return eggs(ctx,pos,height,dot);
    if (enemy.fieldForm==='runner') return satchel(ctx,pos,height,dot);
    if (!enemy.temper && !enemy.bellGuard && !enemy.feasts) return;
    const color=enemy.encounterOutline || '#c6b7ff';
    const x=Math.round(pos.x), y=Math.round(pos.y-height*.68);
    const d=Math.max(1,Math.round(dot));
    for (const s of [-1,1]) {
        ctx.fillStyle='#332239';
        ctx.fillRect(x+(s*5-3)*d,y-d,6*d,4*d);
        ctx.fillStyle=color;
        ctx.fillRect(x+(s*5-2)*d,y,4*d,2*d);
        ctx.fillRect(x+s*7*d,y-2*d,d,3*d);
        ctx.fillStyle='#ffecc0';
        ctx.fillRect(x+s*5*d,y,2*d,d);
    }
}

function eggs(ctx,pos,height,dot) {
    const d=Math.max(1,Math.round(dot));
    for(let i=0;i<3;i++) {
        const x=Math.round(pos.x-(4+i*3)*d),y=Math.round(pos.y-height*.62-(i===1?4:0)*d);
        ctx.fillStyle='#403322';
        ctx.fillRect(x-2*d,y-3*d,4*d,6*d);
        ctx.fillStyle='#bcd462';
        ctx.fillRect(x-d,y-2*d,2*d,4*d);
        ctx.fillStyle='#fff5b0';
        ctx.fillRect(x-d,y-d,d,d);
    }
}

function satchel(ctx,pos,height,dot) {
    const d=Math.max(1,Math.round(dot)),x=Math.round(pos.x-6*d),y=Math.round(pos.y-height*.42);
    ctx.fillStyle='#553028';
    ctx.fillRect(x-4*d,y-d,8*d,5*d);
    ctx.fillRect(x-3*d,y-3*d,6*d,8*d);
    ctx.fillStyle='#bc732a';
    ctx.fillRect(x-3*d,y,6*d,3*d);
    ctx.fillStyle='#ffcd50';
    ctx.fillRect(x-2*d,y-2*d,4*d,4*d);
    ctx.fillRect(x-2*d,y-4*d,4*d,d);
    ctx.fillStyle='#fff3bf';
    ctx.fillRect(x-d,y-d,2*d,d);
}
