// One frozen pose per visible defeat, shared by its fragments. No readback or per-particle canvases.
const styles = {
    phys:   ['break','#c59971','#fff1cd'],
    bleed:  ['cut','#be344a','#ffc09a'],
    fire:   ['burn','#ff742c','#fff293'],
    ignite: ['burn','#f44521','#ffe177'],
    cold:   ['ice','#6dd1fa','#e5faff'],
    chill:  ['ice','#82bbff','#c2ffff'],
    freeze: ['ice','#45c5ff','#f5ffff'],
    light:  ['arc','#8e95ff','#fbffae'],
    shock:  ['arc','#6c65ff','#e3ffff'],
    chaos:  ['void','#974fe7','#ffc2fb'],
    poison: ['melt','#72be48','#e4ff8b']
};

export function defeatInk(fx) {
    return Object.hasOwn(styles,fx.defeatStyle) ? styles[fx.defeatStyle] : styles.phys;
}

const SIDE = 256, MID = 128, FOOT = 192, LIMIT = 6;

function freezeDefeatPose(slot, fx, tile, paint) {
    const pen = slot.pen;
    pen.clearRect(0,0,SIDE,SIDE);
    pen.save();
    pen.translate(MID,FOOT);
    slot.scale = Math.min(1, 55/tile);
    pen.scale(slot.scale,slot.scale);
    pen.imageSmoothingEnabled=false;
    paint(pen);
    pen.restore();
    pen.save();
    pen.globalCompositeOperation='source-atop';
    pen.globalAlpha=fx.defeatStyle==='freeze' ? .84 : .42;
    pen.fillStyle=defeatInk(fx)[1];
    pen.fillRect(0,0,SIDE,SIDE);
    pen.restore();
    slot.fx=fx;
}

// Rows peel away at different speeds. Use integral source edges to avoid seams at rest.
function slabs(ctx, img, style, p) {
    const reach=p*(2-p);
    for (let i=0;i<8;i++) {
        const y=i*32, s=i%2?1:-1;
        const dx=style==='arc' ? s*reach*(i%3+1)*10 : s*reach*6;
        let top=y, height=32, width=SIDE;
        if (style==='burn') top-=reach*(28+(7-i)*5);
        if (style==='melt') top+=(FOOT-y)*reach*.94;
        if (style==='void') {
            width=SIDE*(1-reach);
            top+=(FOOT-36-y)*reach;
        }
        if (style!=='arc') height*=1-reach;
        ctx.drawImage(img,0,y,SIDE,32,Math.round((SIDE-width)/2+dx),Math.round(top),Math.ceil(width),Math.ceil(height));
    }
}

function fracture(ctx,img,style,p) {
    const d=p*(2-p);
    if (style==='cut') {
        ctx.drawImage(img,0,0,SIDE,154,Math.round(-22*d),Math.round(24*p*p-14*d),SIDE,154);
        ctx.drawImage(img,0,154,SIDE,102,Math.round(12*d),154,SIDE,102);
        return;
    }
    const edges=[0,112,145,SIDE], rows=[0,139,166,SIDE];
    for (let i=0;i<9;i++) {
        const a=i%3,b=Math.floor(i/3),x=edges[a],y=rows[b],w=edges[a+1]-x,h=rows[b+1]-y;
        const dx=(a-1)*d*(style==='ice'?32:18)+(b%2?4:-4)*d;
        const dy=32*p*p-(3-b)*d*(style==='ice'?14:8);
        ctx.drawImage(img,x,y,w,h,Math.round(x+dx),Math.round(y+dy),w,h);
    }
}

export class DefeatPoses {
    constructor() { this.slots=[]; }

    acquire(ctx,fx,now) {
        let slot=this.slots.find(s=>s.fx===fx);
        if (slot) return slot;
        slot=this.slots.find(s=>now>=s.fx.start+s.fx.duration || now<s.fx.start);
        if (slot || this.slots.length>=LIMIT) return slot;
        const canvas=ctx.canvas?.ownerDocument?.createElement('canvas');
        if (!canvas) return;
        canvas.width=canvas.height=SIDE;
        const pen=canvas.getContext('2d');
        if (!pen) return;
        slot={pen,fx:null,scale:1};
        this.slots.push(slot);
        return slot;
    }

    draw(ctx,fx,motion,at,paint) {
        const p=clampProgress(motion.t,fx.defeatStyle);
        if (p>=1) return true;
        const slot=this.acquire(ctx,fx,at.now);
        if (!slot) return false;
        if (slot.fx!==fx) freezeDefeatPose(slot,fx,at.gridProj?.tileW || 40,paint);
        const style=defeatInk(fx)[0];
        ctx.save();
        ctx.imageSmoothingEnabled=false;
        ctx.globalAlpha*=1-p*p;
        ctx.translate(Math.round(motion.x),Math.round(motion.y));
        ctx.scale(1/slot.scale,1/slot.scale);
        ctx.translate(-MID,-FOOT);
        if (style==='break' || style==='ice' || style==='cut') fracture(ctx,slot.pen.canvas,style,p);
        else slabs(ctx,slot.pen.canvas,style,p);
        ctx.restore();
        return true;
    }
}

function clampProgress(t,style) {
    return Math.min(1,Math.max(0,(t-(style==='freeze' ? .16 : .04))*1.48));
}

function crack(ctx,x,y,dx,dy) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+dx*.7,y+dy*.4);
    ctx.lineTo(x+dx*.31,y+dy*.52);
    ctx.lineTo(x+dx,y+dy);
    ctx.stroke();
}

function shard(ctx,x,y,dx,dy) {
    const sx=dx>0?1:-1;
    ctx.beginPath();
    ctx.moveTo(x+dx,y+dy);
    ctx.lineTo(x+sx*3,y+3);
    ctx.lineTo(x-sx*2,y);
    ctx.closePath();
    ctx.fill();
}

// All paths spend the original shard budget. No extra effect queue entries.
export function drawRemains(ctx,fx,t,point,vectors) {
    const [style,tone,light]=defeatInk(fx);
    const boost=fx.burst || 0;
    const y=point.y-(fx.elite?27:19),reach=t*(2-t);
    ctx.save();
    ctx.globalAlpha*=Math.min(1,(1-t)*2.2);
    ctx.lineWidth=2;
    for (let i=0;i<vectors.count;i++) {
        const [vx,baseLift]=vectors.path[(vectors.start+i)%vectors.path.length];
        const lift=baseLift*(1+.65*boost);
        const r=style==='void'?1-reach:reach;
        const dx=vx*r*(1+.48*boost*Number(fx.push>0)),dy=37*t*t-lift*r;
        const x=Math.round(point.x+dx),sy=Math.round(y+dy);
        ctx.fillStyle=ctx.strokeStyle=i%3?tone:light;
        if (style==='arc') crack(ctx,point.x,y,dx*1.2,dy*(i%2?1:-.58));
        else if (style==='burn') ember(ctx,point.x+dx*.65,y+12-lift*1.8*t,t);
        else if (style==='melt') bubble(ctx,point.x+dx*.7,point.y-4-lift*.55*Math.sin(t*Math.PI),i);
        else debris(ctx,style,x,sy,vectors.path[(vectors.start+i)%vectors.path.length]);
    }
    ctx.restore();
}

function debris(ctx,style,x,y,[vx,lift]) {
    if (style==='ice') shard(ctx,x,y,vx*.22,-lift*.31);
    else if (style==='void') crack(ctx,x,y,vx*.22,vx*.26);
    else if (style==='cut') shard(ctx,x,y,vx*.5,-vx*.18);
    else ctx.fillRect(x,y,4,3);
}

function ember(ctx,x,y,t) {
    x=Math.round(x); y=Math.round(y);
    ctx.fillRect(x,y,4,Math.ceil(10*(1-t)));
    ctx.fillRect(x+2,y-4,2,5);
}

function bubble(ctx,x,y,i) {
    ctx.beginPath();
    ctx.arc(Math.round(x),Math.round(y),2+i%3,0,2*Math.PI);
    ctx.stroke();
}
