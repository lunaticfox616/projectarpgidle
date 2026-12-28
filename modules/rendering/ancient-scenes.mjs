import { ancientFights } from '../data/ancient-fights.mjs';
import { relic } from './ancient-relics.mjs';

const pos=(p,c)=>p.cellToScreen(c.gx,c.gy);
const feet=(p,b)=>p.cellToScreen(b.gx+((b.footprint?.columns || 2)-1)/2,b.gy+((b.footprint?.rows || 2)-1)/2);
const above=(a,h)=>({x:a.x,y:a.y-h});
const at=(a,b,r)=>({x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r});
const unit=p=>p.tileW/32;
const clamp=n=>Math.min(1,Math.max(0,n));

function spark(ctx,a,s,color) {
    ctx.fillStyle=color;
    ctx.fillRect(Math.round(a.x-s),Math.round(a.y-s),Math.ceil(s*2),Math.ceil(s*2));
}

function tether(ctx,a,b,u,colors) {
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    ctx.strokeStyle=colors[0];ctx.lineWidth=u*2.5;ctx.stroke();
    ctx.strokeStyle=colors[1];ctx.lineWidth=u;ctx.stroke();
}

function cinders(ctx,p,field,now) {
    const u=unit(p);
    for (const m of field.marks) {
        const a=pos(p,m);
        for(let i=0;i<7;i++) {
            const t=(now/950+i*.31)%1;
            const b={x:a.x+(i-3)*u*2,y:a.y+Math.sin(i*4)*u*2};
            spark(ctx,b,u*2,'#622034');
            spark(ctx,b,u*1.3,i%2 ? '#ed5630' : '#ffb74a');
            spark(ctx,above(b,t*t*23*u),u*(1-t),'#ffe282');
        }
    }
}

function veins(ctx,p,owner,boss,now) {
    const u=unit(p),to=above(feet(p,boss),u*16);
    for (const e of owner.enemies) {
        if (e.bloodHost!==boss.id || e.hp<=0) continue;
        const from=above(pos(p,e),u*6);
        tether(ctx,from,to,u,['#52152d','#f44860']);
        for(let i=0;i<3;i++) spark(ctx,at(from,to,(now/1150+i/3)%1),u,'#ffdf98');
    }
    const power=boss.ancientField?.power || boss.patternArea?.ancient?.strength;
    if (power) relic(ctx,'antlers',above(to,16*u),u*(.54+.2*power));
}

function dial(ctx,a,u,now,reversing) {
    const spin=now*(reversing ? -.0036 : .001);
    ctx.save();ctx.translate(a.x,a.y);ctx.scale(u,u*.52);
    ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,16,0,Math.PI*2);ctx.strokeStyle='#473480';ctx.stroke();
    ctx.lineWidth=.85;ctx.strokeStyle='#b2e5ff';ctx.stroke();
    for(let i=0;i<12;i++){
        ctx.rotate(Math.PI/6);
        ctx.fillStyle=i%3 ? '#9ed2ff' : '#fff5cd';ctx.fillRect(-.6,-16,1.2,i%3 ? 2 : 4);
    }
    ctx.rotate(spin);
    ctx.fillRect(-.6,-13,1.2,15);ctx.rotate(2.1);ctx.fillRect(-.8,-9,1.6,11);
    ctx.restore();
}

function lowWater(ctx,p,boss,now) {
    const u=unit(p),a=feet(p,boss),level=boss.ancientField.level;
    for (let i=0;i<level;i++) {
        const r=19+9*i+Math.sin(now/360+i)*2;
        ctx.beginPath();ctx.ellipse(a.x,a.y-4*i*u,r*u,r*u*.31,0,0,Math.PI*2);
        ctx.lineWidth=u*2;ctx.strokeStyle='#104366';ctx.stroke();
        ctx.lineWidth=u;ctx.strokeStyle='#8af7ff';ctx.stroke();
    }
}

function shadow(ctx,p,a) {
    for (const m of a.shade) {
        const b=pos(p,m);
        ctx.fillStyle='#131426ee';
        ctx.fillRect(b.x-p.tileW*.48,b.y-p.tileH*.5,p.tileW*.96,p.tileH);
        ctx.fillStyle='#87b8dd';
        for (const s of [-.48,.46]) ctx.fillRect(b.x+p.tileW*s,b.y-p.tileH*.5,unit(p),p.tileH);
    }
    for (const m of a.marks) relic(ctx,'spire',pos(p,m),unit(p)*.88);
}

function persistent(ctx,p,boss,field,now) {
    if (!field) return;
    switch(ancientFights[boss.bossLifeId]?.kind) {
    case 'kiln': cinders(ctx,p,field,now);break;
    case 'ebb': lowWater(ctx,p,boss,now);break;
    case 'storm': for(const m of field.marks) relic(ctx,'lance',pos(p,m),unit(p)*.83);break;
    case 'moon': for(const m of field.marks) dial(ctx,pos(p,m),unit(p),now,false);break;
    }
}

export function drawAncientFloor(owner,ctx,p,now,live) {
    for(const boss of owner.enemies) {
        if(!boss.bossLifeId || boss.hp<=0 || !ancientFights[boss.bossLifeId])continue;
        paintGround({owner,ctx,p,now,boss},live);
    }
}

function currentCast(boss,live) {
    return live.find(e=>e.source===boss && e.move.ancient && !e.move.cutAt)?.move;
}

function paintGround({owner,ctx,p,now,boss},live) {
    const move=currentCast(boss,live);
    const a=boss.patternArea?.ancient || move?.ancient;
    ctx.save();ctx.imageSmoothingEnabled=false;
    if (!a?.spears) persistent(ctx,p,boss,move?.next===0 ? move.before : boss.ancientField,now);
    if (boss.bossLifeId==='apex_devourer') veins(ctx,p,owner,boss,now);
    if (a) previewAnchors(ctx,p,a,now);
    ctx.restore();
}

function previewAnchors(ctx,p,a,now) {
    if (a.shade) shadow(ctx,p,a);
    if (a.spears && a.variant) for(const m of a.spears) relic(ctx,'lance',pos(p,m),unit(p)*1.06);
    if (a.origin) for (const m of a.origin) dial(ctx,pos(p,m),unit(p)*1.15,now,true);
}

function sun(ctx,p,boss,scale) {
    const u=unit(p),b=above(feet(p,boss),u*72);
    const at=above(b,u*31*scale);
    ctx.save();ctx.globalCompositeOperation='lighter';
    const glow=ctx.createRadialGradient(at.x,at.y,12*u,at.x,at.y,51*u);
    glow.addColorStop(0,'#ffbf57a0');glow.addColorStop(1,'#e1501400');
    ctx.fillStyle=glow;ctx.fillRect(at.x-51*u,at.y-51*u,102*u,102*u);
    ctx.restore();
    relic(ctx,'corona',b,u*scale);
}

// The coastline stops at every gap, including an escape channel or a prop.
const banks=new WeakMap();
function spans(cells) {
    if (banks.has(cells)) return banks.get(cells);
    const result=[];
    for (const c of cells) {
        const prev=result.at(-1);
        if (prev && c.gy===prev.left.gy && c.gx===prev.right.gx+1) prev.right=c;
        else result.push({left:c,right:c});
    }
    banks.set(cells,result);
    return result;
}

function breaker(ctx,p,row,dy,force) {
    const u=unit(p);
    for (const {left,right} of spans(row)) {
        const a=pos(p,left),w=(right.gx-left.gx+1)*p.tileW;
        const height=(10+force*8)*u,y=a.y+dy*p.tileH;
        ctx.save();ctx.translate(Math.round(a.x-p.tileW*.5),Math.round(y));
        const fill=ctx.createLinearGradient(0,-height,0,6*u);
        fill.addColorStop(0,'#7de9ef');fill.addColorStop(.38,'#119bbd');fill.addColorStop(1,'#09246e18');
        ctx.beginPath();ctx.moveTo(0,2*u);
        const count=Math.ceil(w/(3*u));
        for(let j=0;j<=count;j++){
            const k=j/count;
            const crest=Math.sin(k*Math.PI)*(.8+.14*Math.sin(k*10+force)+.06*Math.sin(k*36));
            ctx.lineTo(k*w,-Math.round(height*crest/u)*u);
        }
        ctx.lineWidth=u*2;ctx.strokeStyle='#c5ffff';ctx.stroke();
        ctx.lineTo(w,6*u);ctx.lineTo(0,6*u);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
        relic(ctx,'crest',{x:w*.46,y:0},Math.min(u,w/32)*(.56+force*.35));
        ctx.restore();
    }
}

function foam(ctx,p,a,elapsed) {
    const g=a.stages.find(stage=>stage.ms>=elapsed) || a.stages.at(-1);
    const age=elapsed-g.ms;
    if(age>220)return;
    ctx.globalAlpha=.86*clamp(1-age/220);
    breaker(ctx,p,g.cells,a.dy*age/270,a.variant===2 ? 1 : .36+a.level*.2);
}

export function sunlight(ctx,entry,p,now) {
    const {move,source}=entry,u=unit(p);
    const from=above(feet(p,source),u*94);
    ctx.save();
    for (const g of move.stages) {
        const age=now-move.releasedAt-g.ms;
        if (age< -140 || age>440) continue;
        ctx.globalAlpha=clamp(1-Math.abs(age)/440)*(age < 0 ? .27 : 1);
        for(const {left,right} of spans(g.cells)){
            const a=pos(p,left),x=a.x-p.tileW/2,y=a.y-p.tileH/2,w=(right.gx-left.gx+1)*p.tileW;
            ctx.fillStyle='#f28a28ba'; ctx.fillRect(x,y,w,p.tileH);
            ctx.fillStyle='#fff392';ctx.fillRect(x,y+p.tileH-u,w,u);
            ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(x,y);ctx.lineTo(x+w,y);ctx.closePath();
            ctx.fillStyle='#ffb33621';ctx.fill();
        }
    }
    ctx.restore();
}

function swing(ctx,p,center,age) {
    const t=clamp(1+age/380),u=unit(p);
    const b=above(pos(p,center),u*(1-t*t*t)*56);
    ctx.save();ctx.translate(b.x,b.y);ctx.rotate(.62*(1-t));
    relic(ctx,'hammer',{x:0,y:0},u);
    ctx.restore();
}

function castCue(ctx,p,area,boss,progress) {
    const a=area.ancient,u=unit(p),b=feet(p,boss);
    ctx.globalAlpha=.62+.34*progress;
    switch(a.kind) {
    case 'kiln': swing(ctx,p,area.center,-400); break;
    case 'blood': relic(ctx,'antlers',above(b,u*35),u*(.6+.45*progress));break;
    case 'eclipse': sun(ctx,p,boss,.58+.5*progress); break;
    case 'storm': if (!a.variant) for (const m of a.spears) relic(ctx,'lance',above(pos(p,m),u*36),u*1.06);break;
    case 'moon': dial(ctx,above(b,u*58),u*1.65,progress*1600,!!a.variant);break;
    case 'ebb': breaker(ctx,p,a.stages[0].cells,-a.dy*.42,progress); break;
    }
}

export function drawAncientCharge(ctx,p,boss,share) {
    ctx.save();ctx.imageSmoothingEnabled=false;
    castCue(ctx,p,boss.patternArea,boss,share);
    ctx.restore();
}

function arcStrike(ctx,p,a,elapsed,bolt) {
    const u=unit(p);
    if (!a.variant) {
        const d=clamp(1-elapsed/a.stages[0].ms);
        if (d>0) for(const m of a.spears) relic(ctx,'lance',above(pos(p,m),36*u*d*d),u*.83);
        return;
    }
    // Branches follow the actual cells. A gap in a line cannot receive a through-bolt.
    for (const g of a.stages) {
        const age=elapsed-g.ms;
        if (age< -95 || age>280) continue;
        thunderLine(ctx,p,g.cells,Math.floor(elapsed/75),bolt);
    }
}

function thunderLine(ctx,p,cells,tick,bolt) {
    const u=unit(p);
    let last;
    for (const cell of cells) {
        const b=pos(p,cell),top=above(b,u*25);
        if (last && Math.abs(last.x-top.x)<=p.tileW+1 && Math.abs(last.y-top.y)<=p.tileH+1)
            bolt(ctx,last,top,u,tick);
        else bolt(ctx,above(top,u*55),top,u,tick);
        bolt(ctx,top,b,u,tick);
        last=top;
    }
}

function drain(ctx,p,entry,elapsed) {
    const {ancient:a}=entry.move, u=unit(p),b=feet(p,entry.source);
    if (!a.fuel) {
        relic(ctx,'antlers',above(b,u*36),u*(.84+.12*(a.strength || 0)));
        return;
    }
    const t=clamp((elapsed-a.stages[0].ms)/550);
    for(const m of a.fuel) {
        const end=above(b,u*30),from=pos(p,m);
        for(let i=0;i<6;i++) {
            const k=clamp(t*1.4-i*.07),c=above(at(from,end,k),Math.sin(k*Math.PI)*u*22);
            spark(ctx,c,u*(3-i*.4),i ? '#fb4561' : '#ffe9af');
        }
    }
}

function turning(ctx,p,a,elapsed) {
    const u=unit(p);
    for (const [i,m] of (a.origin || a.marks).entries()) {
        dial(ctx,pos(p,m),u,elapsed,true);
        const old=a.departure?.[i];
        if (!old || elapsed>=640) continue;
        const from=pos(p,old),to=pos(p,m);
        for(let j=0;j<5;j++) {
            const k=clamp(elapsed/410-j*.14);
            spark(ctx,above(at(from,to,k),u*(7+j*3)),u*2,'#bfeaff');
        }
    }
}

export function ancientAir(ctx,entry,p,now,bolt) {
    const {move,source,center}=entry,a=move.ancient,elapsed=now-move.releasedAt;
    const tail=elapsed-move.stages.at(-1).ms;
    if (tail>340)return;
    ctx.imageSmoothingEnabled=false;
    ctx.globalAlpha=clamp(1-tail/340);
    switch(a.kind) {
    case 'kiln': if (elapsed<660) swing(ctx,p,center,elapsed-a.stages[0].ms);break;
    case 'eclipse': sun(ctx,p,source,1.08); break;
    case 'storm': arcStrike(ctx,p,a,elapsed,bolt);break;
    case 'blood': drain(ctx,p,entry,elapsed);break;
    case 'moon': turning(ctx,p,a,elapsed);break;
    case 'ebb': foam(ctx,p,a,elapsed);break;
    }
}
