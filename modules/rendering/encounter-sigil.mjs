// A single small seal below the subject. All drawing uses combat time, no timers or particle arrays.
function star(ctx,x,y,size) {
    x = Math.round(x);
    y = Math.round(y);
    ctx.fillRect(x-size,y,2*size+1,1);
    ctx.fillRect(x,y-size,1,2*size+1);
}

// One mark per dormant wave, tied to the cells the enemies will actually occupy.
export function drawReserve(ctx,p,pack,time) {
    const pulse=pack.echoFx;
    if (pulse?.burst && time-pulse.at < 620 && pack.encounter==='hive') {
        for (const cell of pulse.shells) drawPod(ctx,p,cell,time,true);
    }
    if (!pack.reserve) return;
    for (const cell of pack.reserve) {
        if (pack.encounter==='hive') drawPod(ctx,p,cell,time,false);
        else drawBreach(ctx,p,cell,time,pack.encounter);
    }
}

function drawPod(ctx,p,cell,time,broken) {
    const at=p.cellToScreen(cell.gx,cell.gy);
    const dot=Math.max(1,Math.round(p.tileW/17*2)/2);
    const style={phase:time/420+cell.gx,progress:Math.max(0,Math.sin(time/310+cell.gy))};
    ctx.save();ctx.translate(Math.round(at.x),Math.round(at.y+p.actorGroundOffsetY));ctx.scale(dot,dot);
    if (broken) drawShellPieces(ctx,cell.guard);
    else if (cell.monsterVisualId==='hive-guard' || cell.isElite) drawGuardCase(ctx,style);
    else drawWaxCluster(ctx,style);
    if (!broken && cell.hp<cell.maxHp) {
        ctx.strokeStyle='#54302b';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(1,-11);ctx.lineTo(-2,-7);ctx.lineTo(1,-6);ctx.lineTo(-2,-2);ctx.stroke();
    }
    ctx.restore();
}

function drawBreach(ctx,p,cell,time,type) {
    const at=p.cellToScreen(cell.gx,cell.gy);
    const phase=time/1150+cell.gx*.34;
    const water=type==='ocean' || type==='fishing';
    const r=p.tileW*.42;
    ctx.save();ctx.translate(at.x,at.y);
    ctx.strokeStyle=water?'#93eafb':'#ffd99b';
    ctx.fillStyle=ctx.strokeStyle;
    for(let i=0;i<4;i++) {
        const life=(phase+i*.25)%1;
        ctx.globalAlpha=Math.sin(life*Math.PI)*.85;
        const x=r*Math.sin(i*3.9+phase*.7)*.66,y=-life*r*2;
        if (water) {
            ctx.beginPath();ctx.arc(x,y,1+life*3,0,Math.PI*2);ctx.stroke();
        } else lozenge(ctx,x,y,life*4+1);
    }
    ctx.globalAlpha=.65;
    ctx.beginPath();ctx.ellipse(0,0,r,r*.36,0,0,Math.PI*2);ctx.stroke();
    ctx.restore();
}

function facet(ctx,color,points) {
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();ctx.fill();
}
function drawWaxCluster(ctx,{phase,progress}) {
    for(const [x,y,i] of [[0,-12,0],[-7,-7,1],[7,-6,2],[0,-3,3]]) {
        ctx.save();ctx.translate(x,y+Math.floor(progress*2));
        facet(ctx,'#694020',[-6,-4,-2,-7,3,-7,7,-3,6,1,2,5,-3,4,-6,1]);
        facet(ctx,'#ce8740',[-5,-4,-1,-6,3,-6,6,-3,4,1,1,3,-3,2]);
        facet(ctx,'#ffe19a',[-5,-4,-1,-6,3,-6,4,-5,0,-4,-3,-1,-5,-1]);
        const nudge=Math.sin(phase*5+i*1.8)>.64 ? 1 : 0;
        ctx.fillStyle='#8c572e';ctx.fillRect(-2+nudge,-2,4,2);ctx.fillRect(nudge,0,2,1);
        ctx.restore();
    }
}
function drawGuardCase(ctx,{phase,progress}) {
    const push=Math.round(Math.max(0,Math.sin(phase*2.4))**6*2+progress*2);
    facet(ctx,'#49353f',[-8,-5,-9,-13,-5,-20,0,-24,5,-21,9,-14,10+push,-6,6,0,-2,1]);
    facet(ctx,'#92666e',[-6,-5,-7,-13,-3,-19,0,-21,5,-18,7+push,-10,6,-3,0,-1]);
    facet(ctx,'#5d4251',[-4,-10,-2,-14,1,-16,2,-13,5,-12,4,-8,1,-6,-2,-7]);
    facet(ctx,'#e0ae8f',[-8,-13,-4,-19,0,-22,2,-21,-1,-18,-3,-13,-6,-9]);
    facet(ctx,'#bd9291',[-7,-9,-4,-11,1,-8,7+push,-13,8+push,-10,1,-5,-5,-7]);
    facet(ctx,'#b28785',[-6,-5,-3,-6,1,-4,7+push,-8,6+push,-5,1,-2,-3,-3]);
    if(progress>.35) facet(ctx,'#392b37',[-2,-18,0,-14,-1,-11,3,-8,0,-9,-3,-12,-1,-14]);
}
function drawShellPieces(ctx,brood) {
    const rim=brood ? '#c59b9b' : '#edba69';
    facet(ctx,'#51352d',[-12,-4,-7,-2,-4,-5,-1,-2,-4,1,-10,0]);
    facet(ctx,rim,[-12,-5,-7,-3,-4,-6,-5,-3,-8,-2,-11,-3]);
    facet(ctx,rim,[2,-3,5,-1,11,-5,9,-1,5,1,2,0]);
}

function lozenge(ctx,x,y,r) {
    ctx.beginPath();
    ctx.moveTo(x,y-r);
    ctx.lineTo(x+r*.62,y);
    ctx.lineTo(x,y+r);
    ctx.lineTo(x-r*.62,y);
    ctx.closePath();
    ctx.fill();
}

function inscriptions(ctx,time,r) {
    ctx.save();
    ctx.scale(1,.38);
    ctx.rotate(time*.00033);
    ctx.lineWidth=1.6;
    for(let i=0;i<8;i++) {
        ctx.rotate(Math.PI/4);
        ctx.beginPath();
        ctx.arc(0,0,r,.09,.69);
        ctx.stroke();
        lozenge(ctx,0,r,3);
        ctx.beginPath();
        ctx.moveTo(-r*.34,r*.81);
        ctx.lineTo(0,r*1.11);
        ctx.lineTo(r*.34,r*.81);
        ctx.stroke();
    }
    ctx.restore();
}

export function drawEncounterSeal(ctx,at,r,roll,time) {
    if (!roll) return;
    const color=roll.base.color;
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    ctx.strokeStyle=color;
    ctx.fillStyle=color;
    ctx.globalAlpha*=.75+.15*Math.sin(time/350);
    inscriptions(ctx,time,r);
    if(roll.unique)uniqueHalo(ctx,r,time);
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<9;i++) {
        const life=(time/1700+i*.381)%1;
        const x=Math.sin(i*2.4)*r*.86;
        ctx.globalAlpha=.52*Math.sin(Math.PI*life);
        ctx.fillRect(Math.round(x),Math.round(-life*r*1.4),i%2+1,Math.ceil(r*(1-life)*.64));
        star(ctx,x,-life*r*1.4,1+i%3);
    }
    ctx.restore();
}

function uniqueHalo(ctx,r,time) {
    ctx.strokeStyle='#ffae54';
    ctx.lineWidth=1.5;
    ctx.beginPath();
    ctx.ellipse(0,0,r*1.15,r*.42,0,0,Math.PI*2);
    ctx.stroke();
    ctx.fillStyle='#fff1ce';
    for(let i=0;i<5;i++) {
        const angle=time/1450+Math.PI*2*i/5;
        star(ctx,Math.cos(angle)*r*1.15,Math.sin(angle)*r*.42,3);
    }
}

function starAspect(ctx,sign,r,time) {
    ctx.save();
    ctx.translate(0,-r*.65+Math.sin(time/560)*2);
    ctx.lineWidth=2;
    ctx.strokeStyle=ctx.fillStyle=sign==='lunar'?'#bfdbff':sign==='solar'?'#ffcb65':'#97e1c2';
    if (sign==='lunar') {
        ctx.beginPath();
        ctx.arc(0,0,r*.48,-1.24,1.24,true);
        ctx.arc(r*.26,0,r*.468,1.8,-1.8,false);
        ctx.fill();
        star(ctx,.33*r,-.1*r,4);
    } else if (sign==='solar') {
        ctx.beginPath();ctx.arc(0,0,r*.29,0,Math.PI*2);ctx.stroke();
        ctx.rotate(time*.00025);
        for(let i=0;i<12;i++) {
            ctx.rotate(Math.PI/6);
            lozenge(ctx,0,r*.48,r*(i%2?.09:.16));
        }
    } else {
        ctx.beginPath();ctx.moveTo(0,r*.42);ctx.lineTo(0,-r*.34);
        for(const side of [-1,1]) {
            ctx.moveTo(0,.1*r);ctx.quadraticCurveTo(side*.36*r,0,side*.37*r,-r*.21);
            lozenge(ctx,side*.35*r,-r*.32,r*.1);
        }
        ctx.stroke();lozenge(ctx,0,-r*.39,r*.18);
    }
    ctx.restore();
}

export function drawConstellation(ctx,at,sign,r,time) {
    ctx.save();
    ctx.translate(at.x,at.y-r*.24);
    ctx.globalAlpha=.74;
    starAspect(ctx,sign,r,time);
    ctx.rotate(-time*.00017);
    ctx.strokeStyle='#ffe1a2';
    ctx.fillStyle='#fff6d6';
    ctx.lineWidth=1;
    for(let i=0;i<3;i++) {
        ctx.rotate(Math.PI*2/3);
        ctx.beginPath();
        ctx.ellipse(0,0,r,r*.68,0,0,Math.PI*2);
        ctx.stroke();star(ctx,r,0,4);
    }
    ctx.restore();
}

const waveColors = {ebb:'#85e4ff',swarm:'#ffd35b',drain:'#cf8dff',fracture:'#ffdfa0',regrow:'#82e0a2',
    flare:'#ff8c48',rally:'#f3a877',rush:'#9edbff',vein:'#ffdfa0',siphon:'#cf8dff',reverse:'#85e4ff'};

function drawResponseMarks(ctx,p,fx,age) {
    const from=p.cellToScreen(fx.gx,fx.gy), dot=p.tileW/20;
    ctx.save();
    ctx.translate(0,p.actorGroundOffsetY);
    ctx.globalAlpha*=Math.min(1,(1-age)*2);
    ctx.strokeStyle=ctx.fillStyle=waveColors[fx.effect];
    ctx.lineWidth=Math.max(1,dot*.8);
    for(const cell of fx.marks) {
        const {x,y}=p.cellToScreen(cell.gx,cell.gy);
        if(fx.effect==='siphon') {
            const t=Math.min(1,age*1.35);
            lozenge(ctx,from.x+(x-from.x)*t,from.y+(y-from.y)*t-p.tileW*Math.sin(t*Math.PI)*.55,2*dot);
        } else if(fx.effect==='reverse') {
            const a=-age*Math.PI*2;
            ctx.beginPath();ctx.arc(x,y,dot*4,0,a,true);ctx.lineTo(x,y);ctx.stroke();
        } else if(fx.effect==='vein') {
            ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo((from.x+x)/2+dot,(from.y+y)/2-dot);
            ctx.lineTo(x,y);ctx.stroke();
            star(ctx,x,y,Math.round(2*dot));
        } else {
            star(ctx,x,y-6*dot,Math.round(3*dot*(1-age)));
        }
    }
    ctx.restore();
}

export function drawEncounterPulse(ctx,p,fx,time) {
    const age = (time-fx.at)/640;
    if (age<0 || age>=1) return;
    if (fx.marks?.length) return drawResponseMarks(ctx,p,fx,age);
    if (['siphon','vein','reverse'].includes(fx.effect)) return;
    const at=p.cellToScreen(fx.gx,fx.gy),r=p.tileW*(.2+age*(fx.burst?2.4:1.55));
    ctx.save();
    ctx.translate(at.x,at.y);
    ctx.globalAlpha=(1-age)*.88;
    ctx.strokeStyle=ctx.fillStyle=waveColors[fx.effect];
    ctx.lineWidth=3-2*age;
    ctx.beginPath();ctx.ellipse(0,0,r,r*.38,0,0,Math.PI*2);ctx.stroke();
    for(let i=0;i<12;i++) {
        const x=Math.cos(i*2.4)*r,y=Math.sin(i*2.4)*r*.38;
        if(fx.effect==='ebb') {
            ctx.beginPath();ctx.arc(x,y-r*.3,2+i%4,0,Math.PI*2);ctx.stroke();
        } else {
            lozenge(ctx,x,y-p.tileW*Math.sin(age*3)*(i%4)*.22,2+i%5);
        }
    }
    ctx.restore();
}
