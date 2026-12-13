import { combatScreenPoint } from './combat-effect-geometry.mjs';

const ink={relay:'#ac9fff',shatter:'#7edfff',combust:'#ff832c',whorl:'#ffab3b',harvest:'#e64e62'};

function thread(ctx,from,to,t,bolt) {
    const x=to.x-from.x,y=to.y-from.y;
    ctx.beginPath();
    ctx.moveTo(from.x,from.y);
    for (let k=1;k<6;k++) {
        const step=k/6,offset=bolt?((k%2?1:-1)*(1-t)*.11):step*(1-step)*.22;
        ctx.lineTo(Math.round(from.x+x*step-y*offset),Math.round(from.y+y*step+x*offset));
    }
    ctx.lineTo(to.x,to.y);
    ctx.stroke();
    ctx.save();
    ctx.strokeStyle='#fffbd5';ctx.lineWidth=1;ctx.stroke();
    ctx.restore();
}

function petals(ctx,mode,t,span,count) {
    const cold=mode==='shatter',burn=mode==='combust';
    for (let i=0;i<count;i++) {
        ctx.save();
        ctx.rotate(i*Math.PI*2/count+(cold?.24:t*1.6));
        const reach=span*(1-(1-t)**3)*(i%2?.78:1);
        ctx.beginPath();
        ctx.moveTo(reach*.4,0);
        ctx.lineTo(reach,-span*.065);
        ctx.lineTo(reach*(cold?1.45:1.1),cold?0:span*.28);
        ctx.lineTo(reach*.74,span*.04);
        ctx.fill();
        ctx.fillStyle=burn?'#fff494':'#fffae3';
        ctx.fillRect(Math.round(reach),-1,3,2);
        ctx.restore();
    }
}

export function drawSkillReaction(ctx,fx,t,p,reduced) {
    const mode=fx.reaction;
    if (!p) return;
    const start=combatScreenPoint(p,fx.origin);
    const span=Math.min(60,p.tileW*.72);
    ctx.save();
    ctx.globalAlpha*=(1-t*t)*(reduced?.58:1);
    ctx.strokeStyle=ctx.fillStyle=ink[mode];ctx.lineWidth=3;
    let last=start;
    for (const cell of fx.ends) {
        const end=combatScreenPoint(p,cell);
        if (start.x!==end.x || start.y!==end.y) thread(ctx,last,end,t,mode==='relay');
        if (mode==='relay') last=end;
    }
    ctx.translate(start.x,start.y-6);
    if(mode==='harvest') ctx.scale(1,.34);
    if(mode==='whorl') ctx.scale(1.25,.67);
    petals(ctx,mode,t,span,reduced?3:8);
    ctx.restore();
}

export function drawEmberCell(ctx,fx,t,p) {
    if(!p || !fx.origin?.until)return;
    const at=p.cellToScreen(fx.origin.gx,fx.origin.gy);
    ctx.save();
    ctx.globalAlpha*=Math.min(.85,6*(1-t));
    ctx.translate(Math.round(at.x),Math.round(at.y));
    ctx.strokeStyle='#f69b41';ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,0,p.tileW*.33,p.tileH*.25,0,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<5;i++){
        ctx.fillStyle=i%2?'#ffd275':'#ff823b';
        ctx.fillRect((i-2)*4,-Math.round(10*((t*6+i*.37)%1)),3,4);
    }
    ctx.restore();
}
