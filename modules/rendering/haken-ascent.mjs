import { isProgressionBoss } from '../common/boss-role.mjs';

const unit = n => Math.max(0, Math.min(1, n));
const ease = n => unit(n) ** 2 * (3 - 2 * unit(n));
// The upper cell is the sanctuary root. The lower cell is a transparent coil around the druid.
// Its silhouette stays in world space. Varying the reveal along the grain keeps the foot planted.
const ROOT = { width:340, height:610 };
const COIL = { top:614, height:312 };
const RIDGE = [152,150,145,166,214,193,126,99,109,159,236,308];

function growingEdge(c, amount, height) {
    const edge = Math.round(height*(1-amount));
    const depth = Math.min(92, (height-edge)*.7, edge*2);
    if (depth<1) return;
    c.save();
    c.globalCompositeOperation='destination-out';
    const shade=c.createLinearGradient(0,edge-depth*.42,0,edge+depth*.82);
    shade.addColorStop(0,'#000');
    shade.addColorStop(1,'rgba(0,0,0,0)');
    c.fillStyle=shade;
    c.fillRect(0,0,ROOT.width,edge+depth);
    c.restore();
}

function paintRoot(sheet,image,amount) {
    const step=Math.round(amount*ROOT.height);
    if (sheet.step===step) return;
    sheet.step=step;
    const c=sheet.ctx;
    c.clearRect(0,0,ROOT.width,ROOT.height);
    c.drawImage(image,0,0,ROOT.width,ROOT.height,0,0,ROOT.width,ROOT.height);
    if (step<ROOT.height) growingEdge(c,amount,ROOT.height);
}

function tips(ctx,frame) {
    const index=frame.growth*(RIDGE.length-1), low=Math.floor(index);
    const x=RIDGE[low]+(RIDGE[Math.ceil(index)]-RIDGE[low])*(index-low);
    const y=ROOT.height*(1-frame.growth);
    for (let i=0;i<12;i++) {
        const t=(frame.now/1570+i*.37)%1;
        ctx.globalAlpha=Math.sin(t*Math.PI)*.7;
        ctx.fillStyle=i%2 ? '#fee3b8' : '#c39678';
        ctx.fillRect(Math.round(x+Math.sin(i*7)*54),Math.round(y+40-t*88),4,4);
    }
}

function drawRoots(ctx,sheet,foot,state,frame) {
    if (frame.growth<=0) return;
    const tile=state.gridProj.tileW, base=foot.y+tile*.23;
    const scale=Math.max(base+tile*.64,tile*5.7)/ROOT.height;
    const centre=foot.x+tile*.66;
    ctx.save();
    ctx.translate(Math.round(centre),Math.round(base));
    ctx.globalAlpha=unit(frame.growth*4)*.38;
    ctx.fillStyle='#191322';
    ctx.beginPath();
    ctx.ellipse(0,-scale*14,scale*143,scale*18,0,0,Math.PI*2);
    ctx.fill();
    ctx.scale(scale,scale);
    ctx.translate(-163,-ROOT.height);
    ctx.globalAlpha=frame.down ? 1 : .9;
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(sheet.ctx.canvas,0,0);
    if (!frame.reduced && frame.growth<1) tips(ctx,frame);
    ctx.restore();
}

function bind(ctx,image,x,y,size) {
    const { width,height,amount }=size;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.translate(Math.round(x-width/2),Math.round(y-height*.97));
    ctx.globalAlpha*=unit(amount*4);
    // The two tips reach his arms at slightly different times.
    for (const side of [0,1]) {
        const w=Math.round(width*.5), h=Math.ceil(height*unit(amount*1.18-side*.18));
        if (h<1) continue;
        const src=COIL.height*h/height;
        ctx.drawImage(image,side*170,COIL.top+COIL.height-src,170,src,side*w,height-h,w,h);
    }
    ctx.restore();
}

function timing(cue, hp, down, elapsed) {
    if (down) {
        const farewell=cue?.key==='farewell';
        const fall=farewell ? unit((cue.age-cue.duration+800)/1350) : (cue?.key==='class' ? unit((cue.age+800)/1350) : 0);
        const deathMs=Math.min(720,elapsed*.37)+fall*730;
        return { growth:.84+.16*ease(elapsed/1300), thorns:1-ease(elapsed/690), fall, deathMs };
    }
    if (cue?.key==='ascent') {
        const phase=cue.age/cue.duration;
        return { growth:.43*ease((phase-.12)/.65), thorns:ease((phase-.65)/.35) };
    }
    return { growth:.43+.41*(1-unit(hp)), thorns:1 };
}

export class HakenAscent {
    constructor(deps) {
        this.deps=deps;
        this.runs=new WeakMap();
        this.portrait=null;
        this.image=null;
        this.root=null;
    }

    holdsFarewell(id,now) {
        return this.portrait?.id===id && this.portrait.now===now;
    }

    liveShot(run,actors,p) {
        const live=actors.find(a=>a.entry && isProgressionBoss(a.entry.enemy) && !a.entry.enemy.chaosActRuler)?.entry;
        if (!live || live.enemy.hp<=0) return null;
        let shot=this.runs.get(run);
        if (shot?.enemy!==live.enemy) {
            shot={ enemy:live.enemy, gone:false };
            this.runs.set(run,shot);
        }
        shot.gx=(live.x-p.mapX)/p.tileW;
        shot.gy=(live.y-p.mapY)/p.tileH;
        return shot;
    }

    fallenShot(run,cue,p) {
        const shot=this.runs.get(run);
        if (shot || !cue) return shot;
        // The hero can defeat Haken between two draws, before liveShot sees him.
        const foot=p.cellToScreen(cue.gx,cue.gy);
        const last={enemy:cue.enemy,gx:(foot.x-p.mapX)/p.tileW,gy:(foot.y+p.actorGroundOffsetY-p.mapY)/p.tileH,gone:false};
        this.runs.set(run,last);
        return last;
    }

    frameFor(shot,cue,fallenAt,now) {
        const down=fallenAt!==null;
        const elapsed=down ? this.deps.performance.now()-fallenAt : 0;
        const hp=down ? 0 : shot.enemy.hp/shot.enemy.maxHp;
        const beat=timing(cue,hp,down,elapsed);
        if (shot && !cue?.reduced) this.grow(shot,beat,now);
        return { ...beat, down, reduced:cue?.reduced, now };
    }

    grow(shot,beat,now) {
        // A large hit makes the tip travel to the next ledge, never jump or shrink on healing.
        const previous=shot.height ?? beat.growth;
        const step=Math.max(0,now-(shot.at ?? now))/1650;
        shot.height=beat.growth=Math.max(previous,Math.min(previous+step,beat.growth));
        shot.at=now;
    }

    append(run,room,actors,state,fallenAt) {
        this.image ??= this.deps.stageAssetRetry.image('assets/stage-story/haken-ascent.webp');
        const cue=state.storyCue?.run===run ? state.storyCue : null;
        const down=fallenAt!==null, p=state.gridProj;
        if (!down && !cue) return;
        const shot=down ? this.fallenShot(run,cue,p) : this.liveShot(run,actors,p);
        if (!down && !shot) return;
        const foot=p.cellToScreen(room.gx, room.gy);
        const frame=this.frameFor(shot,cue,fallenAt,state.now);
        actors.push({ kind:'scenery', id:-3005, y:p.mapY+room.y0*p.tileH, storyPiece:{ ascent:'path',foot,frame } });
        this.appendBody(actors,shot,p,frame,cue);
    }

    appendBody(actors,shot,p,frame,cue) {
        if (!shot || !cue) return;
        if (frame.down && (frame.fall>=1 || (cue.ended && !cue.key))) shot.gone=true;
        if (shot.gone) return;
        const x=p.mapX+shot.gx*p.tileW, y=p.mapY+shot.gy*p.tileH;
        actors.push({kind:'scenery', id:-3006, y:y+.02, storyPiece:{ ascent:'body', x,y, enemy:shot.enemy, frame }});
    }

    drawPath(ctx,piece,state) {
        const {frame}=piece;
        if (!this.deps.stageAssetRetry.loaded(this.image)) return;
        if (!this.root) {
            const canvas=this.deps.document.createElement('canvas');
            canvas.width=ROOT.width; canvas.height=ROOT.height;
            this.root={ctx:canvas.getContext('2d'),step:-1};
        }
        paintRoot(this.root,this.image,frame.growth);
        drawRoots(ctx,this.root,piece.foot,state,frame);
    }

    draw(owner,ctx,piece,state) {
        const {x,y,enemy,frame}=piece, tile=state.gridProj.tileW;
        if (piece.ascent==='path') return this.drawPath(ctx,piece,state);
        const roster=this.deps.stageRoster;
        if (frame.down) {
            const pose={ x,y,tile,now:state.now,facing:x>state.playerPos.x?'west':'east',spawnScale:this.deps.bossScale,deathMs:frame.deathMs };
            ctx.save();
            ctx.globalAlpha*=unit((1-frame.fall)*4);
            const drawn=roster.drawDeath(owner,ctx,enemy,pose) || roster.draw(owner,ctx,enemy,pose);
            if (drawn) this.portrait={ id:enemy.id, now:state.now };
            ctx.restore();
        }
        if (frame.thorns<=0 || !this.deps.stageAssetRetry.loaded(this.image)) return;
        const body=roster.bodySize(owner,enemy,tile);
        if (!body) return;
        bind(ctx,this.image,x,y,{width:Math.round(body.halfW*2.45),height:Math.round(body.h*.73),amount:frame.thorns});
    }
}
