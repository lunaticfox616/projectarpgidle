// The artwork lives in the world pass, under units. Timers are combat time, never wall time.
const palette={fire:'#ff9262',cold:'#9ae8ff',light:'#fff0ac',lightning:'#f3cc66',physical:'#f4ce9c',phys:'#f4ce9c',chaos:'#d9a6ff'};
import { encounterTitle, storyRoll } from '../common/encounter-roll.mjs';
import { drawFieldSeal } from './field-seal.mjs';
import { branchColor } from '../common/story-branches.mjs';
import { storyHuntNames, echoCounterMs } from '../data/story-materials.mjs';
const flaws=['과열','응고','탐식','허상','역류'];
const gold='#ffd573', violet='#ddbcff', paper='#fff6d1';
// Opaque bounds in the dot atlas from scripts/build-field-props.cjs. Feet share the last row.
const frames={
    sky:[2,7,27,22],lid:[34,8,28,21],knot:[76,20,7,9],
    shoot:[3,36,25,25],altar:[36,39,24,22],drop:[76,52,8,9],
    silk:[3,72,26,21],hatch:[34,72,28,21],spindle:[76,82,7,11]
};
let sheet;
const entrances=new WeakMap();
const clamp=t=>Math.max(0,Math.min(1,t));

function picture(v,frame,p,size,alpha=1) {
    if (!sheet.naturalWidth) return;
    const [sx,sy,w,h]=frame, scale=size/Math.max(w,h);
    const dw=Math.round(w*scale), dh=Math.round(h*scale);
    const {ctx}=v, before=ctx.globalAlpha;
    ctx.globalAlpha=before*alpha;
    ctx.drawImage(sheet,sx,sy,w,h,Math.round(p.x-dw/2),Math.round(p.y-dh/2),dw,dh);
    ctx.globalAlpha=before;
}

// North doors can carry a wide, opaque root seal in front of the scenery.
function rearPoint(v) {
    const run=v.deps.owner().actExploration;
    const record=!v.h.active && v.h.record;
    const id=record ? run.packs.find(p=>p.key===record)?.roomId : v.h.room;
    const map=v.deps.map(run), room=map.rooms.find(r=>r.id===id);
    if (!room || !Number.isFinite(room.y0)) return null;
    const gate=map.doors?.find(d=>d.room===room.index && d.side==='north');
    const gx=gate?.cell.gx;
    const center=room.gx;
    const shift=gx<center ? 2.5 : -2.5;
    const column=Math.abs(gx-center)<2.5 ? gx+shift : center;
    return v.proj.cellToScreen(Math.min(room.x1-1,Math.max(room.x0+1,column)),room.y0);
}

// Feet use the same world projection as the actors. Do not pin the roots to the viewport.
function place(v,frame) {
    const back=rearPoint(v);
    if (!back) return null;
    const dot=v.proj.tileW/24, h=Math.round(frame[3]*dot);
    const foot=Math.round(back.y+v.proj.actorGroundOffsetY);
    return {x:Math.round(back.x),y:foot-h/2,size:Math.round(frame[2]*dot),h,foot};
}

function shrine(v,frame,k) {
    const {ctx,at}=v;
    ctx.beginPath();
    ctx.ellipse(at.x,at.foot-1,at.size*.46,at.size*.078,0,0,Math.PI*2);
    ctx.fillStyle='rgba(18,10,12,.48)';
    ctx.fill();
    if (k<1) {
        ctx.beginPath();
        ctx.rect(at.x-at.size,at.foot-2*at.h,at.size*2,at.h*2);
        ctx.clip();
    }
    picture(v,frame,at,at.size);
}

function glint(v,x,y,color,r) {
    const ctx=v.ctx, cx=Math.round(x), cy=Math.round(y);
    ctx.fillStyle=color;
    ctx.fillRect(cx-r,cy,2*r+1,1);
    ctx.fillRect(cx,cy-r,1,2*r+1);
    ctx.fillStyle=paper;
    ctx.fillRect(cx,cy,1,1);
}

function thread(v,a,b,bend,[color,t]) {
    const ctx=v.ctx, mid=(a.y+b.y)/2+bend;
    ctx.beginPath();
    ctx.moveTo(a.x,a.y);
    ctx.quadraticCurveTo((a.x+b.x)/2,mid,b.x,b.y);
    ctx.strokeStyle='#382637';
    ctx.lineWidth=3;
    ctx.stroke();
    ctx.strokeStyle=color;
    ctx.lineWidth=1.4;
    ctx.stroke();
    if (v.quiet) return;
    for (let i=0;i<4;i++) {
        const f=clamp(t-i*0.055), r=4-i;
        const x=a.x+(b.x-a.x)*f, y=a.y+(b.y-a.y)*f+2*f*(1-f)*bend;
        ctx.fillStyle=i?color:paper;
        ctx.fillRect(Math.round(x-r/2),Math.round(y-r/2),r,r);
    }
}

function point(v,id) {
    const enemy=v.enemies.find(e=>e.id===id && e.hp>0);
    if (!enemy) return;
    if (v.positions?.[id]) return v.positions[id];
    const p=v.proj.cellToScreen(enemy.gx,enemy.gy);
    return {x:p.x,y:p.y+v.proj.actorGroundOffsetY};
}

// Keep the token on the front-left rim, below health bars and elite names.
function rim(v,p) {
    return {x:Math.round(p.x-v.u*.37),y:Math.round(p.y+v.u*.12)};
}

function marker(v,p,color,frame,progress) {
    const ctx=v.ctx;
    ctx.beginPath();
    ctx.ellipse(p.x,p.y,v.u*0.43,v.u*0.21,0,0,2*Math.PI);
    ctx.strokeStyle=color;
    ctx.lineWidth=2;
    ctx.stroke();
    v.mark={...rim(v,p),color,frame,progress,u:v.u,alpha:ctx.globalAlpha,side:v.side};
}

// Door seals draw with actors. Only the caption and timed tokens should cover a seal.
export function drawStoryMark(ctx,{title,mark}) {
    ctx.save();
    if (title) caption(ctx,title);
    if (mark) drawToken(ctx,mark);
    ctx.restore();
}

function drawToken(ctx,mark) {
    const {x,y,color,frame,progress,u,alpha}=mark;
    ctx.imageSmoothingEnabled=false;
    for (const token of mark.side || []) {
        ctx.globalAlpha=alpha*.8;
        picture({ctx},frames.knot,token,u*.22);
        glint({ctx},token.x,token.y+u*.11,token.color,1);
    }
    ctx.globalAlpha=alpha;
    ctx.beginPath();
    ctx.arc(x,y,u*.2,0,Math.PI*2);
    ctx.fillStyle='rgba(29,15,32,.78)';
    ctx.fill();
    picture({ctx},frame,mark,u*.285);
    ctx.beginPath();
    ctx.arc(x,y,u*.2,-Math.PI/2,Math.PI*(1.5-2*clamp(progress)));
    ctx.strokeStyle=color;
    ctx.lineWidth=2;
    ctx.stroke();
}

function sap(v) {
    const {h,u,at,progress,fx}=v;
    const mark=point(v,h.target);
    if (mark) {
        const carrier={x:mark.x,y:mark.y-u*.63};
        const receiver=point(v,h.lead);
        const end=receiver && !h.unique ? {x:receiver.x,y:receiver.y-u*.67} : carrier;
        const start=h.unique ? at : carrier;
        if (receiver && !h.unique) glint(v,end.x,end.y,gold,4);
        if (start!==end) thread(v,start,end,-u*.47,[gold,progress]);
        if(h.pursuit && !h.unique) picture(v,frames.drop,{x:carrier.x-u*.23,y:carrier.y+u*.12},u*.26);
        else marker(v,mark,gold,frames.drop,progress);
        fx.carrier=carrier;
    }
    returnSap(v);
}

function returnSap(v) {
    const {h,now,u,at,fx}=v;
    if (fx.returning && now-h.returnAt<540 && !v.quiet) {
        const t=clamp((now-h.returnAt)/540);
        const {x,y}=fx.returning;
        picture(v,frames.drop,{x:x+(at.x-x)*t,y:y+(at.y-y)*t-u*t*(1-t)},u*.35,1-t*.55);
    }
    for (let i=0;i<h.saved;i++) {
        const x=at.x+at.size*([-.25,.23,.07][i]);
        glint(v,x,at.y-at.h*[.17,.1,.39][i],gold,Math.round(2+v.wave));
    }
}

function echo(v,lead) {
    const {h,proj,now,u}=v, e=h.echo;
    if (!e || now-e.at>680) return;
    const t=clamp((now-e.at)/680), color=palette[e.ele]||violet;
    const p=proj.cellToScreen(e.gx,e.gy), end=proj.cellToScreen(v.player.gx,v.player.gy);
    if (!p || !end) return;
    if (e.n===5) picture(v,frames.hatch,p,u,1-t);
    const f=e.n===6?1-Math.abs(t*2-1):t;
    if (e.shape==='area') {
        v.ctx.beginPath();
        v.ctx.ellipse(p.x,p.y,u*(0.5+f),u*0.38,0,0,2*Math.PI);
        v.ctx.strokeStyle=color;
        v.ctx.stroke();
    } else thread(v,lead,end,e.shape==='line'?0:-u*0.65,[color,f]);
}

function birth(v) {
    const {h,at,u}=v;
    const lead=point(v,h.lead);
    h.casts.forEach((cast,i)=>{
        const x=at.x+(i-(h.casts.length-1)/2)*at.size*.18;
        glint(v,x,at.y+at.h*.37,palette[cast.ele]||paper,cast.main?4:2);
    });
    if (lead) {
        marker(v,lead,violet,frames.spindle,clamp(h.step/Math.max(h.casts.length,h.variants.length)));
        if (h.variants.includes(4)) {
            const next=point(v,h.left.find(id=>id!==h.lead));
            if (next) thread(v,next,lead,-u*.5,['#ef8478',v.progress]);
        }
        echo(v,lead);
        echoMark(v);
    }
    if (h.caught) glint(v,at.x,at.y,gold,v.quiet?3:Math.round(4+2*v.wave));
}

// During a reply window the spindle winds down. The hit lights it once.
function echoMark(v) {
    const {h,now,mark}=v;
    const since=now-h.echo?.at;
    if (!(since>=0 && since<=echoCounterMs) || h.variants.includes(3)) return;
    if (h.echo.answeredAt!=null) {
        mark.color=gold;
        mark.progress=0;
    } else if (h.barrier) {
        mark.color=h.echo.main?paper:gold;
        mark.progress=since/echoCounterMs;
    }
}

// The nine crop positions become a constellation inside the hollow. Empty slots stay dark.
function constellation(v) {
    const {at,h,ctx}=v, board=h.board;
    const step=at.size*.1, dot=Math.max(1,Math.round(at.size/62));
    board.cells.forEach((color,i)=>{
        if (!color) return;
        const row=Math.floor(i/3)-1;
        const x=Math.round(at.x+(i%3-1)*step);
        const y=Math.round(at.y+at.h*(row*.078+(h.unique?.175:.133)));
        ctx.fillStyle=palette[color]||gold;
        const form=board.forms?.[i];
        if (form==='fruit') ctx.fillRect(x-dot,y-dot,2*dot,2*dot);
        else if (form==='vine') ctx.fillRect(x-dot,y,dot*3,dot);
        else if (form==='root') ctx.fillRect(x,y-dot,dot,dot*3);
        else ctx.fillRect(x,y,dot,dot);
    });
}

function sky(v) {
    const {h,at,u}=v;
    constellation(v);
    const start={x:at.x,y:at.foot-2};
    if (h.pursuit) rootNetwork(v,start);
    otherBranches(v);
    skyLine(v,start);
    for (let i=0;i<h.saved;i++) {
        const x=at.x+(i-1)*at.size*.094;
        glint(v,x,start.y,palette[h.colors?.[i]]||gold,Math.max(2,Math.round(u*.05)));
    }
}

function rootNetwork(v,start) {
    const {h,ctx,u}=v;
    const d=Math.max(1,Math.round(u/40));
    for (const id of h.marks) {
        const p=point(v,id);
        if (!p || h.spent.includes(id) || id===h.target) continue;
        rootTrail(ctx,start,rim(v,p),d,h.variant);
    }
    if (!v.quiet && h.severed) shedLeaves(v,start,d);
}

function shedLeaves(v,start,d) {
    const {ctx,u,h}=v;
    const age=(v.now-h.severed.at)/420;
    if (age<0 || age>1) return;
    for (let i=0;i<6;i++) {
        const x=start.x+(i-2.5)*u*.25*age;
        const y=start.y+u*(age*age-age*(.75+i%3*.32));
        ctx.fillStyle=i%2?'#9ccb68':'#f1d886';
        ctx.fillRect(Math.round(x),Math.round(y),d*3,d);
    }
}

function rootTrail(ctx,a,b,d,variant) {
    const dx=b.x-a.x,dy=b.y-a.y;
    const n=Math.min(170,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/d));
    const leaf=['#cfa965','#b9c867','#88ced3'][variant];
    for(let i=1;i<n;i++) {
        const t=i/n,x=Math.round(a.x+dx*t);
        const y=Math.round(a.y+dy*t+Math.sin(Math.PI*t)*(d*10+d*Math.sin(t*9)*3));
        ctx.fillStyle='#4b302a';
        ctx.fillRect(x-d,y,3*d,2*d);
        ctx.fillStyle='#bb8154';
        ctx.fillRect(x,y,d,d);
        if(i%14===6) {
            ctx.fillStyle='#53502a';
            ctx.fillRect(x+d,y-2*d,d*3,d*3);
            ctx.fillStyle=leaf;
            ctx.fillRect(x+d,y-2*d,d*2,d*2);
            ctx.fillRect(x+d*3,y-3*d,d,d);
        }
    }
}

function otherBranches(v) {
    const {h}=v;
    for (let i=0;i<h.marks.length;i++) {
        const id=h.marks[i];
        if (id===h.target || h.spent?.includes(id)) continue;
        const p=point(v,id);
        if (!p) continue;
        (v.side??=[]).push({...rim(v,p),color:palette[branchColor(h.board,i)]||violet});
    }
}

function skyLine(v,start) {
    const {h,u,progress}=v;
    const mark=point(v,h.target);
    if (mark) {
        const color=palette[branchColor(h.board,h.marks.indexOf(h.target))]||violet;
        thread(v,start,rim(v,mark),u*.38,[color,progress]);
        marker(v,mark,color,frames.knot,progress);
    }
}

// The recording room counts captured casts. In the next room the spindle
// already tracks the echoes, so the recording meter ends there.
function huntCount(h) {
    if (h.kind==='birth') return !h.active && h.casts.length ? h.casts.length : null;
    return h.active ? h.saved : null;
}

function label(v) {
    const {at,h,u,roll}=v, t=v.deps.translate;
    let name=t(storyHuntNames[h.kind][h.unique ? 1 : 0]);
    if (h.kind==='birth' && h.active && !h.unique && h.known[h.variant-2]) name+='  '+t(flaws[h.variant-2]);
    const [text,reward]=encounterTitle(roll,name,t).split(/ (?=\[)/);
    return {text,reward,count:huntCount(h),metal:roll?.base.color,
        x:at.x,y:Math.round(at.y-at.h*.5-u*.12),u,width:v.width,renderScale:v.renderScale,
        alpha:v.ctx.globalAlpha,color:h.unique?gold:paper};
}

function countBar(ctx,x,y,count,unit) {
    const text=count+'/3', half=ctx.measureText(text).width/2;
    const x0=Math.round(x-20*unit-half), y0=Math.round(y-6*unit);
    const right=Math.round(x+20*unit);
    ctx.fillStyle='#1a120d';
    ctx.fillRect(x0-unit,y0-unit,37*unit,6*unit);
    for(let i=0;i<3;i++) {
        ctx.fillStyle=i<count ? gold : '#544536';
        ctx.fillRect(x0+i*12*unit,y0,11*unit,4*unit);
    }
    ctx.strokeText(text,right,y);
    ctx.fillStyle=paper;
    ctx.fillText(text,right,y);
}

function caption(ctx,point) {
    const {text,reward,count,u}=point;
    ctx.globalAlpha=point.alpha;
    ctx.textAlign='center';
    ctx.textBaseline='alphabetic';
    const {a,e,f}=ctx.getTransform();
    const zoom=a/point.renderScale, unit=1/zoom;
    const width=point.width/zoom, left=-e/a;
    if (point.x<left || point.x>left+width) return;
    const font=Math.max(9,Math.round(Math.max(12,u*0.27)/zoom)), line=font+3*unit;
    ctx.font=font+'px Galmuri11, monospace';
    const limit=Math.min(width-12,4.3*u);
    const widest=Math.max(ctx.measureText(text).width,reward?ctx.measureText(reward).width:0,count===null?0:68*unit);
    const pad=Math.min(limit,widest)/2+4;
    const x=Math.round(Math.min(left+width-pad,Math.max(left+pad,point.x)));
    const rows=Number(!!reward)+Number(count!==null);
    let y=Math.round(Math.max(-f/a+line,point.y-rows*line));
    ctx.lineWidth=3*unit;
    ctx.strokeStyle='#241824';
    ctx.fillStyle=point.color;
    ctx.strokeText(text,x,y,limit);
    ctx.fillText(text,x,y,limit);
    if (reward) {
        y=Math.round(y+line);
        ctx.fillStyle=point.metal;
        ctx.strokeText(reward,x,y,limit);
        ctx.fillText(reward,x,y,limit);
    }
    if (count!==null) countBar(ctx,x,Math.round(y+line),count,unit);
}

const scene={birth,sky,sap};

function prop(h) {
    if (h.kind==='sky') return h.unique?frames.lid:frames.sky;
    if (h.kind==='sap') return h.unique?frames.altar:frames.shoot;
    return h.active && (!h.unique || h.caught) ? frames.hatch : frames.silk;
}

export function drawStoryHunt(ctx,view,deps) {
    const owner=deps.owner(), h=owner.actExploration?.storyHunt;
    if (!h) return;
    if (!sheet) {
        sheet=deps.sprite();
        sheet.src='assets/stage-story/story-shrines.png';
    }
    const now=deps.clock(),proj=view.gridProj;
    const finished=h.paid && now>=h.finish+820;
    if (finished && !h.lost) return;
    const u=Math.max(28,Math.min(view.width/5,view.height/5,proj.tileW));
    const v={ctx,deps,h,u,now,proj,enemies:owner.enemies,player:owner.gridPlayer,positions:view.enemyPosMap,width:view.width,renderScale:view.renderScale};
    if (finished) return drawRemnant(v);
    const present=owner.enemies.find(e=>e.hp>0 && (h.left.includes(e.id) || (!h.active && e.explorationPack===h.record)));
    if (!present && !h.paid) return;
    return showScene(v,view);
}

function drawRemnant(v) {
    const enemy=v.enemies.find(e=>e.storyRemnant && e.hp>0);
    if (!enemy) return;
    const p=point(v,enemy.id);
    if (!p) return;
    return {mark:{...rim(v,p),color:violet,frame:frames.knot,progress:1,u:v.u,alpha:v.ctx.globalAlpha}};
}

// Lifetimes are local to a single encounter, including the separate recording room.
function enter(v) {
    const {h,now}=v;
    let fx=entrances.get(h);
    if (!fx || fx.active!==h.active) {
        fx={at:now,active:h.active,saved:h.saved};
        entrances.set(h,fx);
    }
    if (fx.saved!==h.saved) {
        fx.saved=h.saved;
        fx.returning=fx.carrier;
    }
    v.fx=fx;
    return v.quiet ? 1 : clamp((now-fx.at)/460);
}

function arrival(v,k) {
    const {at,h}=v;
    if (k>=1) return;
    const drift=(1-k)**2;
    if (h.kind==='birth') at.y+=at.h*.12*drift;
    if (h.kind==='sap') at.y+=at.h*.21*drift;
    if (h.kind==='sky') {
        for (let i=0;i<5;i++) {
            const x=at.x+(i-2)*at.size*.17;
            glint(v,x,at.y-Math.sin(k*Math.PI)*at.h*(.43+i%2*.25),violet,2);
        }
    }
}

function showScene(v,view) {
    const {ctx,h,now}=v;
    v.quiet=v.deps.reduced();
    v.wave=v.quiet?0:Math.sin(view.now/380);
    const frame=prop(h);
    v.roll=storyRoll(h);
    v.at=place(v,frame);
    if (!v.at) return;
    v.progress=h.due>h.since?clamp((now-h.since)/(h.due-h.since)):0;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    if (h.paid) ctx.globalAlpha*=clamp((h.finish+820-now)/480);
    const k=enter(v);
    ctx.save();
    ctx.globalAlpha*=1-(1-k)**3;
    arrival(v,k);
    if (v.roll) drawFieldSeal(ctx,{x:v.at.x,y:v.at.foot},v.at.size*.86,v.roll,v.quiet?0:now);
    if (sheet.naturalWidth) shrine(v,frame,k);
    ctx.restore();
    scene[h.kind](v);
    const title=label(v);
    ctx.restore();
    return {title,mark:v.mark};
}
