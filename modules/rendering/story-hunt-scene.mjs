// The artwork lives in the world pass, under units. Timers are combat time, never wall time.
const palette={fire:'#ff9262',cold:'#9ae8ff',light:'#fff0ac',lightning:'#f3cc66',physical:'#f4ce9c',phys:'#f4ce9c',chaos:'#d9a6ff'};
const names={sap:['황금 길의 끝','마지막 공납'],birth:['여섯 번의 탄생','빈손'],sky:['함 안의 하늘','누가 뚜껑을 닫는가']};
const flaws=['과열','응고','탐식','허상','역류'];
const gold='#ffd573', violet='#ddbcff', paper='#fff6d1';
const images=new Map();
const clamp=t=>Math.max(0,Math.min(1,t));

function picture(v,n,p,size,alpha=1) {
    let image=images.get(n);
    if (!image) {
        image=v.deps.sprite();
        image.src='assets/items/pixel-32/stories/'+n+'.png';
        images.set(n,image);
    }
    if (!image.naturalWidth) return;
    const ctx=v.ctx, before=ctx.globalAlpha;
    ctx.globalAlpha=before*alpha;
    const w=Math.round(size);
    ctx.drawImage(image,Math.round(p.x-w/2),Math.round(p.y-w/2),w,w);
    ctx.globalAlpha=before;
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
    return enemy && (v.positions?.[id] || v.proj.cellToScreen(enemy.gx,enemy.gy));
}

function marker(v,p,color,n,progress) {
    const y=p.y-v.u*1.08, ctx=v.ctx;
    ctx.beginPath();
    ctx.ellipse(p.x,p.y,v.u*0.43,v.u*0.21,0,0,2*Math.PI);
    ctx.strokeStyle=color;
    ctx.lineWidth=2;
    ctx.stroke();
    picture(v,n,{x:p.x,y},v.u*0.57);
    ctx.beginPath();
    ctx.arc(p.x,y,v.u*0.32,-Math.PI/2,Math.PI*(1.5-2*clamp(progress)));
    ctx.stroke();
}

// Short horizontal pixel runs. The root shadow stays on the floor as the camera moves.
/** @type {Array<[string, number[][]]>} */
const shoot = [
    ['#37202a', [[-8,-1,17,2],[-5,-2,11,4],[-2,-10,4,9],[-7,-12,6,4],[-6,-8,6,2],[1,-14,6,5],[0,-10,5,3]]],
    ['#955530', [[-6,-1,13,1],[-3,-2,7,1],[-1,-9,2,8],[-6,-11,5,3],[2,-13,4,4],[0,-9,4,1]]],
    ['#ed9d32', [[-6,-11,4,2],[-4,-9,3,2],[2,-12,4,2],[1,-10,3,1],[-1,-6,1,3]]],
    ['#ffe487', [[-6,-11,3,1],[-3,-10,1,1],[4,-13,2,1],[2,-12,2,1],[1,-11,1,1]]],
    ['#eee0b4', [[-1,-7,2,1],[0,-6,1,3],[-1,-3,3,1],[-3,-2,3,1],[2,-2,2,1],[-5,-1,2,1],[4,-1,2,1]]]
];

function sprout(v, root) {
    const {ctx,h,u}=v, d=Math.max(1,Math.round(u/24));
    const x=Math.round(root.x), y=Math.round(root.y);
    for (const [color,runs] of shoot) {
        ctx.fillStyle=color;
        for (const [dx,dy,w,height] of runs) ctx.fillRect(x+dx*d,y+dy*d,w*d,height*d);
    }
    for (let i=0;i<3;i++) {
        const left=x+(i-1)*5*d;
        ctx.fillStyle='#362331';
        ctx.fillRect(left-2*d,y+d,4*d,4*d);
        ctx.fillStyle=i<h.saved ? gold : '#80634f';
        ctx.fillRect(left-d,y+2*d,2*d,2*d);
    }
}

function sap(v) {
    const {h,u,at,progress,now}=v;
    const mark=point(v,h.target);
    if (mark) {
        marker(v,mark,gold,23,progress);
        const top={x:mark.x,y:mark.y-u*1.54};
        const label=v.deps.translate('수액 차단')+'  '+h.saved+'/3';
        caption(v,label,top);
    }
    if (!at) return;
    sprout(v,at);
    if (h.returnAt && now<h.returnAt+680 && !v.quiet) {
        const t=(now-h.returnAt)/680;
        picture(v,31,{x:at.x,y:at.y-u*(0.55+t*0.4)},u*0.35,1-t);
    }
}

function echo(v,lead) {
    const {h,proj,now,u}=v, e=h.echo;
    if (!e || now-e.at>680) return;
    const t=clamp((now-e.at)/680), color=palette[e.ele]||violet;
    const p=proj.cellToScreen(e.gx,e.gy), end=proj.cellToScreen(v.player.gx,v.player.gy);
    if (!p || !end) return;
    if (e.n===5) picture(v,25,p,u,1-t);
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
    picture(v,h.active?25:24,at,1.82*u);
    if (h.active) picture(v,26,{x:at.x,y:at.y-u*0.15},1.52*u);
    h.casts.forEach((cast,i)=>{
        const x=at.x+(i-1)*0.63*u, y=at.y+0.61*u;
        v.ctx.fillStyle=palette[cast.ele]||paper;
        v.ctx.fillRect(x-6,y-4,12,8);
        picture(v,27,{x,y},cast.main?u*0.55:u*0.4);
    });
    if (lead) {
        marker(v,lead,violet,27,h.step/3);
        if (h.variants.includes(4)) {
            const next=point(v,h.left.find(id=>id!==h.lead));
            if (next) thread(v,next,lead,-u*0.5,['#ef8478',v.progress]);
        }
        echo(v,lead);
    }
    if (h.caught) picture(v,29,{x:at.x+u*0.88,y:at.y+u*0.25},1.4*u);
}

function sky(v) {
    const {h,at,u,progress,ctx}=v;
    const hand={x:at.x+u*0.76,y:at.y+u*0.57*progress};
    h.board.cells.forEach((color,i)=>{
        if (!color) return;
        const p={x:at.x+(i%3-1)*u*1.19+(Math.floor(i/3)-1)*u*0.27,y:at.y+(Math.floor(i/3)-1)*u*0.33};
        ctx.fillStyle=palette[color]||gold;
        ctx.beginPath();
        ctx.arc(p.x,p.y,u*0.2,0,2*Math.PI);
        ctx.fill();
        picture(v,h.board.forms?.[i]==='fruit'?31:16,p,u*0.52,0.86);
    });
    const mark=point(v,h.target);
    if (mark) {
        thread(v,hand,{x:mark.x,y:mark.y-u},u*0.42,[violet,progress]);
        marker(v,mark,violet,30,progress);
    }
    picture(v,28,hand,u*1.48);
    if (h.unique) picture(v,29,{x:at.x-u,y:at.y+u*0.43},1.5*u);
    for (let i=0;i<h.saved;i++) picture(v,31,{x:at.x+(i-1)*u*0.36,y:at.y+u*0.64},u*0.34);
}

function label(v) {
    const {at,h,u}=v, t=v.deps.translate;
    let text=t(names[h.kind][Number(h.unique)]);
    if (h.kind==='birth' && h.active && !h.unique && h.known[h.variant-2]) text+='  '+t(flaws[h.variant-2]);
    if (h.kind!=='birth') text+='  '+h.saved+'/3';
    caption(v,text,{x:at.x,y:at.y-u*0.87});
}

function caption(v,text,point) {
    const {ctx,h,u}=v;
    ctx.textAlign='center';
    const {a,e}=ctx.getTransform();
    const zoom=a/v.renderScale;
    const width=v.width/zoom, left=-e/a;
    ctx.font=Math.max(9,Math.round(Math.max(12,u*0.27)/zoom))+'px Galmuri11, monospace';
    const limit=Math.min(width-12,4.3*u);
    const pad=Math.min(limit,ctx.measureText(text).width)/2+4;
    const x=Math.min(left+width-pad,Math.max(left+pad,point.x));
    ctx.lineWidth=3;
    ctx.strokeStyle='#241824';
    ctx.fillStyle=h.unique?gold:paper;
    ctx.strokeText(text,x,point.y,limit);
    ctx.fillText(text,x,point.y,limit);
}

const scene={birth,sky};
export function drawStoryHunt(ctx,view,deps) {
    const owner=deps.owner(), h=owner.actExploration?.storyHunt;
    if (!h) return;
    const now=deps.clock(),proj=view.gridProj;
    if (h.paid && now>=h.finish+820 && !h.lost) return;
    const u=Math.max(28,Math.min(view.width/5,view.height/5,proj.tileW));
    const v={ctx,deps,h,u,now,proj,enemies:owner.enemies,player:owner.gridPlayer,positions:view.enemyPosMap,width:view.width,renderScale:view.renderScale};
    if (h.paid && now>=h.finish+820) return drawRemnant(v);
    const present=owner.enemies.find(e=>e.hp>0 && (h.left.includes(e.id) || (!h.active && e.explorationPack===h.record)));
    if (!present && !h.paid) return;
    showScene(v,view);
}

function drawRemnant(v) {
    const enemy=v.enemies.find(e=>e.storyRemnant && e.hp>0);
    if (!enemy) return;
    const p=point(v,enemy.id);
    if (p) picture(v,23,{x:p.x,y:p.y-v.u},v.u*0.42);
}

function showScene(v,view) {
    const {ctx,h,now,u}=v;
    v.quiet=v.deps.reduced();
    v.wave=v.quiet?0:Math.sin(view.now/380);
    v.at={x:view.width/2,y:Math.max(u*1.22,view.height*0.22)+v.wave*1.6};
    v.progress=h.due>h.since?clamp((now-h.since)/(h.due-h.since)):0;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    if (h.paid) ctx.globalAlpha*=clamp((h.finish+820-now)/480);
    if (h.kind==='sap') {
        const room=v.deps.room(v.deps.owner().actExploration,h.room);
        const cell=room && v.proj.cellToScreen(room.gx,room.gy);
        v.at=cell && {x:cell.x,y:cell.y+(v.proj.actorGroundOffsetY || 0)};
        sap(v);
    } else {
        scene[h.kind](v);
        label(v);
    }
    ctx.restore();
}
