import { ancientAir } from './ancient-scenes.mjs';

// Short, world-anchored accents. Every endpoint is a locked cell or a real actor.
// All clocks belong to the current cast. No particles, timers or random samples survive it.
const centre = (p,c) => p.cellToScreen(c.gx,c.gy);
const point = (x,y) => ({x:Math.round(x),y:Math.round(y)});
const offsets = [0,-2,3,0,4,-3,1,0];

function ray(ctx,a,b,ink,unit) {
    ctx.beginPath();
    ctx.moveTo(Math.round(a.x),Math.round(a.y));
    ctx.lineTo(Math.round(b.x),Math.round(b.y));
    ctx.lineWidth=unit*3;
    ctx.strokeStyle=ink[0];
    ctx.stroke();
    ctx.lineWidth=unit;
    ctx.strokeStyle=ink[1];
    ctx.stroke();
}

const thunder=['#624ab7','#fcffdc'], ember=['#bf3816','#ffe28a'], ice=['#26889c','#cbffff'];
const silver=['#7662b5','#fff4ff'], crimson=['#79132d','#ff8a64'], gold=['#bd782d','#fff4be'];

function bolt(ctx,a,b,u,tick) {
    const path=[a];
    for(let i=1;i<8;i++) {
        const j=offsets[(tick+i)%8];
        path.push(point(a.x+(b.x-a.x)*i/8+u*j,a.y+(b.y-a.y)*i/8+u*offsets[7-i]));
    }
    path.push(b);
    ctx.beginPath();ctx.moveTo(a.x,a.y);
    for(const vertex of path)ctx.lineTo(vertex.x,vertex.y);
    ctx.moveTo(path[3].x,path[3].y);
    ctx.lineTo(path[3].x-u*5,path[3].y+u*4);
    ctx.lineTo(path[3].x-u*4,path[3].y+u*9);
    ctx.lineJoin='bevel';
    for(const [i,color] of thunder.entries()) {
        ctx.strokeStyle=color;ctx.lineWidth=(i?1:3)*u;ctx.stroke();
    }
}

function shard(ctx,at,r,ink) {
    ctx.fillStyle=ink[0];
    ctx.beginPath();
    ctx.moveTo(at.x,at.y-r*2);ctx.lineTo(at.x+r,at.y);
    ctx.lineTo(at.x,at.y+r*2);ctx.lineTo(at.x-r,at.y);
    ctx.closePath();ctx.fill();
    ctx.fillStyle=ink[1];ctx.fillRect(at.x,at.y-r,Math.ceil(r/2),r*2);
}

// One dart per sample, even when a wide pattern spans dozens of tiles.
function skyfall(ctx,p,move,elapsed,kind) {
    const u=Math.max(1,Math.round(p.tileW/31));
    for (const stage of move.stages) {
        const age=elapsed-stage.ms;
        if(age< -230 || age>=0)continue;
        const stride=Math.max(1,Math.ceil(stage.cells.length/5));
        ctx.globalAlpha=.76*(1+age/230);
        for(let i=0;i<stage.cells.length;i+=stride){
            const at=centre(p,stage.cells[i]);
            fallingMark(ctx,kind,at,u,age);
        }
    }
}

function fallingMark(ctx,kind,at,u,age) {
    const y=at.y+Math.min(0,age)*u*.15;
    if(kind==='storm') {
        bolt(ctx,point(at.x+7*u,at.y-40*u),point(at.x,y),u,Math.floor((age+240)/55));
    } else if(kind==='ebb') {
        const tip=point(at.x-4*u,at.y-u*(6+Math.max(0,age)/22));
        for(let i=0;i<3;i++)ray(ctx,point(at.x+(7-i*3)*u,at.y),point(tip.x+i*u,tip.y+i*u*2),ice,u);
    } else if(kind==='eclipse') {
        ray(ctx,point(at.x+6*u,y-22*u),point(at.x,y),gold,u);
    } else {
        const side=(Math.round(at.x)%2?1:-1);
        shard(ctx,point(at.x+side*(at.y-y)*.4,y),3*u,silver);
    }
}

function steam(ctx,b,u,t) {
    for(let i=0;i<9;i++) {
        const life=(t-i%3*.09)*1.3;
        if(life<0 || life>=1)continue;
        const x=b.x+Math.round((i-4)*(1+life*3))*u,y=b.y-Math.round(life*28+Math.abs(offsets[i%8]))*u;
        const r=Math.ceil(1+life*3)*u;
        ctx.globalAlpha=.94*(1-life);
        ctx.fillStyle='#659bad';ctx.fillRect(x-r,y-r,2*r,2*r);
        ctx.fillStyle='#e4ffff';ctx.fillRect(x-r,y-r,2*r,u);ctx.fillRect(x-r-u,y-r+u,u,r);
    }
}

function shower(ctx,b,u,t,ink) {
    for(let i=0;i<10;i++) {
        const angle=i*2.4, radius=(4+t*(10+i%4*4))*u;
        const at=point(b.x+Math.cos(angle)*radius,b.y+Math.sin(angle)*radius*.73+u*(12*t*t-6*t));
        shard(ctx,at,Math.max(1,Math.round(u*(2-t))),ink);
    }
}

function arc(ctx,a,r,ink,phase) {
    for(const side of [0,Math.PI]){
        const start=side+phase;
        ctx.beginPath();ctx.ellipse(a.x,a.y,r,r*.51,-.33,start,start+2.35);
        ctx.strokeStyle=ink[0];ctx.lineWidth=3;ctx.stroke();
        ctx.strokeStyle=ink[1];ctx.lineWidth=1;ctx.stroke();
    }
}

const answers={
    kiln(ctx,{b,u,t,success}) {
        if(success)steam(ctx,b,u,t);
        else shower(ctx,b,u,t,ember);
    },
    blood(ctx,{b,u,t,success}) {
        if(success)shower(ctx,b,u,t,crimson);
        else arc(ctx,b,u*(5+(1-t)*16),crimson,t*4);
    },
    eclipse(ctx,{b,u,t,success}) {
        if(success)shower(ctx,b,u,t,gold);
        else shower(ctx,b,u,t,ember);
    },
    ebb(ctx,{a,b,u,t,success}) {
        if(success)arc(ctx,a,u*(7+10*t),ice,-t*3);
        else shower(ctx,b,u,t,ice);
    },
    storm(ctx,{b,u,t,success,mark}) {
        if(success && t<.46)bolt(ctx,mark,b,u,Math.floor(t*15));
        if(!success || t>.1)shower(ctx,success?b:mark,u,t,thunder);
    },
    moon(ctx,{u,t,success,mark}) {
        arc(ctx,mark,u*(4+15*(success?t:1-t)),silver,-t*5);
    },
    thread(ctx,{a,b,u,t,success}) {
        const end=success?b:a;
        for(const s of [-1,1])ray(ctx,point(end.x-u*9,end.y+s*t*10*u),point(end.x+u*9,end.y-s*t*10*u),silver,u);
    },
    mirror(ctx,{a,b,u,t,success}) {
        const end=success?b:a;
        if(t<.26)arc(ctx,end,u*13,silver,t*4);
        shower(ctx,end,u,t,silver);
    },
    cover(ctx,{u,t,success,box}) {
        if(success)shower(ctx,box,u,t,gold);
        else shower(ctx,box,u,t,ember);
    }
};

function decision(ctx,entry,p,now,sign) {
    const {answer}=entry.move;
    if(!answer)return;
    const t=(now-answer.at)/790;
    if(t<0 || t>=1)return;
    const a=centre(p,answer.cell),b=centre(p,entry.source),u=Math.max(1,Math.round(p.tileW/32));
    const last=entry.move.stages.at(-1).cells;
    const mark=last.length && (sign.kind==='storm'||sign.kind==='moon') ? centre(p,last[Math.floor(last.length/2)]) : a;
    const chest=entry.source.woodsmanStumps?.[0];
    const box=chest ? p.cellToScreen(chest.gx+(chest.footprint.columns-1)/2,chest.gy) : point(a.x,a.y);
    a.y-=u*7;b.y-=u*20;box.y-=u*7;
    ctx.globalAlpha=Math.min(1,(1-t)*2);
    answers[sign.kind]?.(ctx,{a,b,u,t,success:answer.success,mark,box});
}

export function drawReactionAir(ctx,entry,p,now) {
    const {move}=entry, sign=move.response || move.cast?.cover;
    if(!sign || move.cutAt || entry.source.hp<=0)return false;
    const own=['storm','ebb','moon','mirror','eclipse'].includes(sign.kind);
    ctx.save();
    if (move.ancient) ancientAir(ctx,entry,p,now,bolt);
    else if(own)skyfall(ctx,p,move,now-move.releasedAt,sign.kind);
    decision(ctx,entry,p,now,sign);
    ctx.restore();
    return !!move.ancient || own;
}
