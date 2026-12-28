import { strikeMaterial, strikeStamp } from './atlas-strike-art.mjs';
import { cellGridCellKey } from '../combat/grid-units.mjs';
import { signatureStages } from '../combat/atlas-signature.mjs';
const palettes={antler:['#b84f60','#ffccb1'],loom:['#9980dd','#f1d9ff'],comet:['#569ecb','#d6fbff']};
const boundsByStages=new WeakMap();

function warningStages(enemy,timing) {
    const plan=enemy.nextPatternState;
    if (plan?.signature && timing.isLiveWarning(enemy)) return signatureStages(enemy.patternArea,plan,enemy);
}

/** Frame the whole cast once, so the camera does not jump on each successive hit. */
export function signatureRange(enemy,live,timing) {
    const active=live.find(({move,source})=>source.id===enemy.id && move.kind==='signature' && move.next<move.stages.length);
    const stages=active?.move.stages || warningStages(enemy,timing);
    if (!stages?.length) return null;
    if (!boundsByStages.has(stages)) {
        let min=enemy.gx,max=enemy.gx+1;
        for (const stage of stages) for (const cell of stage.cells) {
            min=Math.min(min,cell.gx);max=Math.max(max,cell.gx);
        }
        boundsByStages.set(stages,{min,max});
    }
    return boundsByStages.get(stages);
}

export function nextSignatureStages(enemies,live,timing) {
    const upcoming=[];
    for (const {move,source} of live) {
        if (move.kind==='signature' && enemies.some(enemy => enemy.id === source.id && enemy.hp > 0))
            upcomingStrikes(upcoming, move.stages, move.next, strikeMaterial(source,move.family));
    }
    for (const enemy of enemies) {
        upcomingStrikes(upcoming, warningStages(enemy,timing), 0, strikeMaterial(enemy,enemy.nextPatternState?.signature));
    }
    return upcoming;
}

// Show every unspent hit, drawing the nearest beat on top. A returning wave can reuse a footprint.
function upcomingStrikes(out, stages, next, material) {
    if (!stages?.[next]) return;
    for (let i = stages.length - 1; i >= next; i--) {
        const cells = stages[i].cells;
        if (stages.some((stage, j) => j >= next && j < i && stage.cells === cells)) continue;
        out.push({ cells, delay: i - next, material:stages[i].surface || material });
    }
}

// Connect only tiles that resolve together. Cache each fixed footprint for the cast.
const seamsByCells=new WeakMap();
// Diagonals meet exactly at the shared corner. Skip diagonal lines across a filled elbow.
const offsets=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[-1,-1,5],[1,-1,6],[-1,1,9],[1,1,10]];
function strikeSeams(cells) {
    if (seamsByCells.has(cells)) return seamsByCells.get(cells);
    const occupied=new Set(cells.map(c=>cellGridCellKey(c.gx,c.gy)));
    const seams=cells.map(({gx,gy})=>offsets.reduce((mask,[x,y,elbow],i)=>
        !(mask & elbow) && occupied.has(cellGridCellKey(gx+x,gy+y)) ? mask | (1<<i) : mask,0));
    seamsByCells.set(cells,seams);
    return seams;
}

/** Later strikes are dimmer. Never shrink their footprint or split their seams. */
export function drawNextStrike(ctx,p,stages) {
    if (!stages?.length) return;
    const w=p.tileW,h=p.tileH;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    const alpha = ctx.globalAlpha;
    for (const stage of stages) {
        ctx.globalAlpha = alpha * (stage.delay ? (stage.delay === 1 ? .77 : .62) : 1);
        const seams=strikeSeams(stage.cells);
        for (let i=0;i<stage.cells.length;i++) {
            const cell=stage.cells[i];
            const at=p.cellToScreen(cell.gx,cell.gy);
            const stamp=strikeStamp(ctx.canvas,stage.material,seams[i],(cell.gx+3*cell.gy+(cell.gy>>1))&1);
            const x=Math.round(at.x-w/2), y=Math.round(at.y-h/2);
            ctx.drawImage(stamp,x,y,Math.round(at.x+w/2)-x,Math.round(at.y+h/2)-y);
        }
    }
    ctx.restore();
}

function trace(ctx,points) {
    ctx.beginPath();ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.stroke();
}

function shape(ctx,family,r,t) {
    if (family==='antler') {
        trace(ctx,[0,0,-r*0.12,-r*0.48,r*0.19,-r]);trace(ctx,[-r*0.09,-r*0.32,-r*0.48,-r*0.57,-r*0.57,-r*0.94]);
        trace(ctx,[0,-r*0.68,r*0.5,-r*0.86,r*0.61,-r*1.24]);
    } else if (family==='loom') {
        ctx.rotate(t*0.8);
        for(const s of [-1,1]) trace(ctx,[0,-r,r*s*0.4,-r*0.28,0,0,-r*s*0.4,r*0.28,0,r]);
    } else {
        trace(ctx,[-r*0.16,0,r*0.45,-r*1.3,r*0.22,-r*0.1,0,r*0.13,-r*0.16,0]);
    }
}

// Backlight the crack shortly before contact, then eject hot chips sideways on the floor.
export function drawForgeFloor(ctx,move,p,now) {
    ctx.save();
    const dot=Math.max(1,Math.round(p.tileW/34));
    for (const stage of move.stages) {
        const age=now-move.releasedAt-stage.ms;
        if (age< -235 || age>200) continue;
        const t=Math.max(0,age/200);
        ctx.globalAlpha=age<0 ? (1+age/235)*.85 : 1-t;
        for (const cell of stage.cells) {
            const at=p.cellToScreen(cell.gx,cell.gy);
            const x=Math.round(at.x),y=Math.round(at.y);
            ctx.fillStyle='#ff9637';ctx.fillRect(x-4*dot,y,8*dot,dot);
            ctx.fillStyle='#fff0a3';ctx.fillRect(x-dot,y-dot,3*dot,dot);
            if (age<0) continue;
            for (const side of [-1,1]) {
                const dx=Math.round(side*(.07+.32*t)*p.tileW),dy=Math.round(4*t*(1-t)*p.tileH*.37);
                ctx.fillStyle='#e86827';ctx.fillRect(x+dx,y-dy,3*dot,2*dot);
                ctx.fillStyle='#ffca62';ctx.fillRect(x+dx+side*3*dot,y-dy-2*dot,dot,dot);
            }
        }
    }
    ctx.restore();
}

function forgeEmbers(ctx,entry,p,now) {
    const {move}=entry,stage=move.stages[move.next];
    if (!stage) return;
    const charge=1-(move.releasedAt+stage.ms-now)/400;
    if (charge<=0) return;
    const at=p.cellToScreen(entry.source.gx,entry.source.gy),dot=Math.max(1,Math.round(p.tileW/28));
    const x=Math.round(at.x-p.tileW*.28),y=Math.round(at.y-p.tileW*.85);
    ctx.save();ctx.globalAlpha=Math.min(1,charge);
    for (let i=0;i<4;i++) {
        const rise=(Math.max(0,charge)+i*.26)%1;
        ctx.fillStyle=i%2 ? '#ffc262' : '#f48337';
        ctx.fillRect(x+(i-2)*dot*2,y-Math.round(rise*6)*dot,dot,2*dot);
    }
    ctx.restore();
}

/** Travel ends on the exact tile at its scheduled hit. Very large areas share up to six overhead accents per beat. */
export function drawSignature(ctx,entry,projection,now) {
    const {move}=entry,elapsed=now-move.releasedAt;
    if (move.stages[0].cells[0]?.beat) return;
    if (move.family==='forge') { forgeEmbers(ctx,entry,projection,now); return; }
    const hand=projection.cellToScreen(move.source.gx,move.source.gy);
    for (const stage of move.stages) {
        const time=elapsed-stage.ms;
        if (time< -360 || time>170) continue;
        const t=Math.min(1,Math.max(0,(time+360)/360));
        const stride=Math.max(1,Math.ceil(stage.cells.length/6));
        for (let i=0;i<stage.cells.length;i+=stride) {
            const cell=stage.cells[i],at=projection.cellToScreen(cell.gx,cell.gy);
            paint(ctx,move.family,{t,time,hand,at,unit:projection.tileW,offset:projection.actorGroundOffsetY || 0});
        }
    }
}

function paint(ctx,family,{t,time,hand,at,unit,offset}) {
    const [outer,inner]=palettes[family],arc=Math.sin(t*Math.PI);
    let x=hand.x+(at.x-hand.x)*t,y=hand.y+(at.y-hand.y)*t-unit*(1-t)-arc*unit*0.55;
    if (family==='comet') {x=at.x+(1-t)*unit*0.75;y=at.y-(1-t)*unit*2.5;}
    if (family==='antler') {x=at.x;y=at.y+(1-t)*unit*0.22;}
    ctx.save();ctx.translate(Math.round(x),Math.round(y+offset));ctx.globalAlpha=time>0 ? 1-time/170 : 0.40+0.55*t;
    const radius=unit*(family==='antler' ? 0.20+0.52*t : 0.35);
    ctx.strokeStyle=outer;ctx.lineWidth=3.7;ctx.save();shape(ctx,family,radius,t);ctx.restore();
    ctx.strokeStyle=inner;ctx.lineWidth=1.35;shape(ctx,family,radius,t);
    ctx.restore();
}
