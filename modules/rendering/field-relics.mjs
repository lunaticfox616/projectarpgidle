import { paintGlow } from './fx-particles.mjs';
import { quenchedForge } from '../common/field-groups.mjs';

// The Field kit owns the silhouettes. Only live details move relative to the feet.
const enamel={bell:{L:'#d0a677',H:'#fff1c5'},forge:{L:'#ff862c',H:'#ffd35b'}};
const ink={k:'#211824',g:'#eaa965',w:'#fff7a9'};

// The warning can last through an entire fight. Only a new arrival moves
// the clapper. A restored wave or a 200ms retry is not a new strike.
const bells=new WeakMap();
const swing=[3,3,2,0,-2,-2,-1,0,1,1,0];
function bellFrame(row,now) {
    const count=row.chime?.entered ?? row.wave;
    let state=bells.get(row);
    if(!state) {
        state={count,start:-Infinity};
        bells.set(row,state);
    }
    if(count!==state.count) {
        state.start=now && count>state.count ? now : -Infinity;
        state.count=count;
    }
    return now && now>=state.start ? Math.floor((now-state.start)/46) : Infinity;
}

function clapper(ctx,row,unit,now) {
    const frame=bellFrame(row,now),dx=swing[frame] ?? 0;
    const dot=Math.max(1,Math.round(unit)), x=Math.round((3+dx)*unit);
    const y=Math.round((Math.abs(dx)===3?-6:-4)*unit);
    const top=Math.round(-7*unit);
    ctx.fillStyle=ink.k;
    ctx.fillRect(Math.round((3+dx/2)*unit)-dot,top,3*dot,y-top);
    ctx.fillStyle=ink.g;
    ctx.fillRect(Math.round((3+dx/2)*unit),top,dot,y-top);
    ctx.fillStyle=ink.k;
    ctx.fillRect(x-dot,y-dot,3*dot,3*dot);
    ctx.fillStyle=frame<3?enamel.bell.H:enamel.bell.L;
    ctx.fillRect(x-dot,y,3*dot,dot);
    ctx.fillRect(x,y-dot,dot,3*dot);
    ctx.fillStyle=enamel.bell.H;
    ctx.fillRect(x,y,dot,dot);
    if(frame>=7)return;
    const fade=ctx.globalAlpha*(1-frame/7);
    paintGlow(ctx,{x,y:top,rx:unit*8,ry:unit*7,colour:enamel.bell.L,alpha:fade*.65});
    ctx.globalAlpha=fade;
    ctx.fillStyle=enamel.bell.H;
    if(frame<3)ctx.fillRect(0,Math.round(-9*unit),4*dot,dot);
    ctx.fillRect(Math.round((10+frame)*unit),Math.round((-9-frame)*unit),dot,dot*2);
    ctx.fillRect(Math.round((12+frame)*unit),Math.round((-8-frame/2)*unit),dot,dot);
}

function stoke(ctx,unit,fill,now) {
    const d=Math.max(1,Math.round(unit)),base=Math.round(-14*unit);
    for(let i=-1;i<=1;i++) {
        const h=Math.round((9-Math.abs(i)*4+Math.sin(now/135+i)*2)*fill);
        const x=Math.round(i*5*unit);
        for(let y=0;y<h;y++) {
            const t=y/h, r=Math.round(2*unit*(1-t));
            const drift=Math.round(t*2*unit*Math.sin(now/170+i+t*3));
            ctx.fillStyle=t>.7 ? enamel.forge.L : enamel.forge.H;
            ctx.fillRect(x+drift-r,base-Math.round(y*unit),r*2+d,d);
            if(t<.55) {
                ctx.fillStyle=ink.w;
                ctx.fillRect(x+drift,base-Math.round(y*unit),d,d);
            }
        }
    }
}

function reflect(ctx,unit,now) {
    const t=(now%2500)/2500;
    if(t>.33)return;
    const y=Math.round((-6-t*22)*unit);
    const x=Math.round((2-t*8)*unit);
    const dot=Math.max(1,Math.round(unit));
    ctx.globalAlpha*=Math.sin(t*3*Math.PI);
    ctx.fillStyle='#e2fcff';
    for(let i=-2;i<=2;i++)ctx.fillRect(x+i*dot,y-i*dot,dot,dot);
}

export function drawRelic(ctx,row,at,unit,{now,fill}) {
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    if(row.kind==='bell')clapper(ctx,row,unit,now);
    if(now && row.kind==='mirror')reflect(ctx,unit,now);
    if(now && row.kind==='forge' && fill && !quenchedForge(row))stoke(ctx,unit,fill,now);
    ctx.restore();
}
