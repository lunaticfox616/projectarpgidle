import { combatScreenPoint } from './combat-effect-geometry.mjs';

// All marks share the contact's time and camera. No extra swing, timer or simulation step.
const inks = { fire:'#ff8540', cold:'#89ddff', ice:'#89ddff', lightning:'#d5adff', light:'#ffdf89',
    chaos:'#be86fe', phys:'#ffdb96', poison:'#94ee79', dark:'#b597ec' };
const bright='#fff2cc';

function blade(c,x,y,w,[h,lift]) {
    c.beginPath();
    c.moveTo(x-w,y+h);
    c.quadraticCurveTo(x,y-lift,x+w,y-h);
    c.quadraticCurveTo(x*.8,y-lift+7,x-w,y+h);
    c.fill();
}

function echo(c,stance,t,unit) {
    const sweep=1-(1-t)**3;
    c.scale(unit,unit);
    c.translate(12*sweep-6,-2*sweep);
    switch(stance) {
    case 'greatsword':
        blade(c,0,0,22+12*sweep,[25,-9]);
        c.fillStyle=bright;
        blade(c,0,0,28,[19,-12]);
        break;
    case 'sword':
        blade(c,-9,1,30+20*sweep,[5,3]);
        c.fillStyle=bright;
        c.fillRect(-22,0,35,2);
        break;
    case 'bow':
        for(let i=-1;i<=1;i++) {
            const x=-44+i*7+42*sweep;
            c.fillRect(x-18,i*6,30,2);
            c.fillRect(x+12,i*6-1,4,4);
        }
        break;
    case 'flask': return splash(c,t,sweep);
    case 'censer': return plume(c,sweep);
    case 'orb': return pulse(c,sweep);
    default: blade(c,0,0,12*sweep,[10,0]);
    }
}

function splash(c,t,sweep){
        for(let i=-2;i<=2;i++){
            const x=i*13*sweep, y=(24-4*Math.abs(i))*(t*t*2.6-sweep);
            c.fillRect(x,y,4,5);
            c.fillRect(x*.65,y*.5,2,3);
        }
}

function plume(c,sweep){
        c.lineWidth=2;
        for(const side of [-1,1]) {
            c.beginPath();
            c.moveTo(0,14); c.bezierCurveTo(side*36,6,-side*20,-12,side*11,-36*sweep);
            c.stroke();
        }
}

function pulse(c,sweep){
        c.lineWidth=2;
        for(const r of [6,13]){
            c.beginPath(); c.ellipse(0,0,r+11*sweep,r*.62+5*sweep,-.65,.2,5.7);
            c.stroke();
        }
}

function arcane(c,kind,t,source) {
    const f=1-t;
    if(kind==='hunger'){
        c.fillStyle='#f8856f';
        for(const i of [-1,0,1]){
            const x=source.x*f, y=source.y*f+Math.sin(t*Math.PI)*(i*21-8);
            c.fillRect(x,y,5,4);c.fillRect(x+source.x*.05,y,2,2);
        }
    } else if(kind==='twilight'){
        c.strokeStyle='#aee4ff'; c.lineWidth=2;
        c.beginPath();
        for(const r of [13,18])c.arc(0,-14-16*t,r,Math.PI*.08,Math.PI*.92);
        c.stroke();
    } else {
        c.fillStyle='#dbbeff';
        blade(c,0,0,28*f,[7,2]);
        blade(c,0,0,5*f,[25,2]);
    }
}

function relic(c,kind,t,source) {
    const span=Math.sin(t*Math.PI);
    if(kind==='motherEmbrace') {
        c.strokeStyle='#96e6ca'; c.lineWidth=2.5;
        c.beginPath(); c.moveTo(source.x,source.y);
        c.quadraticCurveTo(source.x*.5,-28*span,0,0);
        c.arc(0,0,17*span,0,Math.PI); c.stroke();
    } else if(kind==='veilaEye') {
        c.strokeStyle='#d1afff'; c.lineWidth=2;
        c.beginPath(); c.moveTo(-23,-8);
        c.quadraticCurveTo(0,-8-21*span,23,-8);
        c.quadraticCurveTo(0,-8+21*span,-23,-8); c.stroke();
        c.fillRect(-2,-8-6*span,4,12*span);
    } else if(kind==='funeralLamp') {
        c.fillStyle='#ff7132';
        for(let i=-1;i<=1;i++) blade(c,i*8,6-t*18,3,[16*span,9]);
        c.fillStyle=bright; blade(c,0,10-t*18,2,[11*span,8]);
    } else if(kind==='fallenFruit') {
        c.fillStyle='#ef455a';
        for(const sign of [-1,1]) {
            c.scale(sign,1);
            blade(c,11+9*span,3+11*t,10,[21*span,18]);
        }
        c.fillStyle='#ffab87'; c.fillRect(-1,20*t,3,5);
    } else arcane(c,kind,t,source);
}

// Trace only the cells retained by the cast. Keep the second tremor low and jagged.
function outside(p,v,w) {
    return p.x < -w || p.x>v.width+w || p.y<0 || p.y>v.height+w;
}

function ground(c,v,fx,t) {
    const cells=fx.attackFootprint.cells, {tileW,tileH}=v.gridProj;
    const shock=fx.stageKind==='slamAftershock', w=tileW*.34, h=tileH*.3;
    c.lineWidth=fx.crit?2.5:1.5;
    c.beginPath();
    for (let i=0;i<cells.length;i++) {
        const cell=cells[i], p=v.gridProj.cellToScreen(cell.gx,cell.gy);
        if(outside(p,v,w))continue;
        const dir=(cell.gx+cell.gy)&1?1:-1;
        const x=p.x,y=p.y;
        if(fx.slam) {
            const reach=shock ? 1-t*.34 : .42+t*.58;
            c.moveTo(x-w*reach,y+h*dir); c.lineTo(x-2,y-h*.4*dir);
            c.lineTo(x+2,y+h*.5*dir); c.lineTo(x+w*reach,y-h*dir);
            if(shock)c.lineTo(x+w*.53,y-h*dir-10*(1-t));
        } else {
            c.moveTo(x-w*.5,y); c.quadraticCurveTo(x,y+h*.75,x+w*.5,y);
            c.moveTo(x+dir*3,y); c.lineTo(x+dir*(4+t*5),y-(fx.crit?12:7)*t);
        }
    }
    c.stroke();
}

function paint(c,v,row) {
    const {fx,stance,kind,life}=row,t=(v.now-fx.start)/life;
    c.save();
    c.globalAlpha*=Math.min(1,(1-t)*1.6);
    c.fillStyle=c.strokeStyle=inks[fx.element] || fx.color || bright;
    if(kind==='ground') {
        c.globalAlpha*=fx.slam ? .87 : .55;
        ground(c,v,fx,t);
    } else {
        const source=combatScreenPoint(v.gridProj,fx.sourceCell,v.playerPos);
        const at=fx.enemyId!=null ? v.enemyPosMap[fx.enemyId] || combatScreenPoint(v.gridProj,fx.targetCell,row.at) : v.playerPos;
        c.translate(Math.round(at.x),Math.round(at.y-v.gridProj.tileH*.95));
        if(kind==='relic') relic(c,row.group,t,{x:source.x-at.x,y:source.y-at.y});
        else {
            if(source.x>at.x)c.scale(-1,1);
            echo(c,stance,t,Math.min(1.3,v.gridProj.tileW/58)*(fx.crit?1.12:1));
        }
    }
    c.restore();
}

export class CombatAccents {
    constructor(deps) {
        this.deps=deps;
        this.active=[];
    }
    // A single volley can strike the same group dozens of times in one frame.
    add(fx,at,kind,life) {
        const group=kind==='relic'?(fx.relic || 'firstStrike'):kind;
        const recent=this.active.find(row=>row.group===group && fx.start-row.fx.start<65 && fx.start>=row.fx.start);
        if(recent){
            if(recent.kind==='echo')recent.life=Math.min(230,recent.life+12);
            return;
        }
        if(this.active.length<10) this.active.push({fx,at,kind,life,group,stance:fx.echoWeapon});
    }
    observe(fx,v) {
        if(fx.type==='enemyDeath' && fx.excess>0 && !fx.boss)return this.defeat(fx,v);
        if(!fx.relic && fx.type!=='hit')return;
        if(fx.dot || this.deps.tree.feedback.reduced())return;
        this.contact(fx,v);
    }
    contact(fx,v) {
        const at=v.enemyPosMap[fx.enemyId] || this.deps.visual().enemyGhostPos[fx.enemyId] || v.playerPos;
        if(fx.relic)return this.add(fx,at,'relic',fx.duration);
        if(!(fx.damage>0))return;
        if(fx.firstStrike)this.add(fx,at,'relic',170);
        if(fx.echoWeapon)return this.add(fx,at,'echo',165);
        this.trace(fx,at);
    }
    trace(fx,at) {
        const n=fx.attackFootprint?.cells?.length;
        if(n && n<=64 && (fx.slam || n>=5))this.add(fx,at,'ground',fx.slam?270:155);
    }
    defeat(fx,v) {
        if(this.deps.tree.feedback.reduced())return;
        const at=v.enemyPosMap[fx.enemyId] || this.deps.visual().enemyGhostPos[fx.enemyId];
        const unit=at?.enemy;
        if(!unit || !Number.isInteger(unit.gx))return;
        this.limitPush(fx,v,unit,at);
    }
    limitPush(fx,v,unit,at) {
        const map=this.deps.gridSize();
        const next={gx:unit.gx+Math.sign(at.x-v.playerPos.x),gy:unit.gy+Math.sign(at.y-v.playerPos.y)};
        const clear=map.tiles ? this.deps.walkable(map,next) :
            next.gx>=0 && next.gy>=0 && next.gx<map.columns && next.gy<map.rows;
        fx.burst=Math.min(1,Math.log2(1+fx.excess)/5);
        fx.push=clear ? fx.burst*Math.min(16,v.gridProj.tileH*.32) : 0;
    }
    begin(v) {
        const visual=this.deps.visual();
        if(visual!==this.visual || v.now<this.now || this.deps.tree.feedback.reduced())this.active.length=0;
        this.visual=visual;
        this.now=v.now;
        for(let i=this.active.length-1;i>=0;i--) {
            const row=this.active[i];
            if(v.now-row.fx.start>=row.life)this.active.splice(i,1);
        }
    }
    draw(ctx,v) {
        for(const row of this.active)if(v.now>=row.fx.start && v.now-row.fx.start<row.life)paint(ctx,v,row);
    }
}
