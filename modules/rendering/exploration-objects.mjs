import { fieldDetail } from './field-flourish.mjs';
import { drawRelic } from './field-relics.mjs';
import { relics } from '../data/field-incidents.mjs';
import { drawEncounterSeal } from './encounter-sigil.mjs';
import { drawFieldSeal } from './field-seal.mjs';
import { encounterRoll, encounterTitle } from '../common/encounter-roll.mjs';
import { bellBossPending, incidentGroups, objectWaveCount, hatchSide, quenchedForge } from '../common/field-groups.mjs';
import { drawHatching, drawLock, drawAmbushDust } from './field-warning.mjs';
// Exploration objects on the stage (js/canvas-stage-objects.js draws the sheet). Standing objects are actors sorted with the hero; broken
// pots and crates, a spent nest and ambush tracks are ground decals drawn on the terrain, under the fog, the loot and every actor.
// Until the sheet has arrived (it is fetched again after a failure, js/stage-asset-retry.js) nothing is drawn: the top-down field's
// 16-dot sprites that stood in were removed on 2026-11-11 (사용자: 구버전 맵 방식은 쓰지 않는다). DOM buttons provide touch/keyboard hit areas only.
const spentLooks={pot:'potBroken',crate:'crateBroken',bell:'bellSpent',mirror:'mirrorSpent',nest:'nestSpent'};
function forgeLook(row) {
    if(row.phase==='ready')return 'embers';
    if(row.phase==='spent')return 'forgeOff';
    return quenchedForge(row)?'forgeCold':'forge';
}

class ExplorationObjectView {
    constructor(deps, interaction) {
        this.bellMeters = new WeakMap();
        this.events = new WeakMap();
        this.interaction = interaction, this.deps = deps, this.RIM = { chest: "#ffd36b", sealed: "#e0b4ff", nest: "#ff9a6a", pot: "#f3d6a4", crate: "#f3d6a4" }, this.RIM_HOT = "#fff8e6", this.RIM_GRADE = { silver: "#e4eefa", gold: "#ffbf2e" }, this.rimColour = (row) => row.kind === "chest" && this.RIM_GRADE[row.grade] || this.RIM[row.kind], this.SILVER_HALO = 0.3, this.DRAW_REACH = 3, this.NAME_FONT = `12px ${this.deps.i18n.fontFamily("'Galmuri11'")}`;
    }

    /** 누른 물건(상자의 pendingId): 주인공이 다가가 열거나 부술 때까지 테가 밝은 채로 멈추고 머리 위에 금빛 화살표가 선다
     * (2026-10-17 사용자 "상자, 항아리(파괴하거나 열러가기 전까지) 클릭 시 타겟이 지정되었다는 표시", js/canvas-target-marks.js). */
    targeted(owner, row) {
        const run=this.deps.actExplorationState.current(owner);
        return !!run?.objects && run.objects.pendingId===row.id && row.phase==='ready';
    }

    /** 테를 밝게 그리는가: 마우스를 올렸거나 초점이 갔거나, 누른 물건이다. */
    lit(owner, row) { return this.interaction.hovered===row.id||this.targeted(owner, row); }

    /** Which picture a row shows, and whether it stands (actor) or lies on the floor (decal). */
    look(row) {
        const spent=row.phase==='spent';
        if(row.kind==='chest')return {name:spent?'chestOpen':'chest',standing:true,tint:row.grade};
        if(row.kind==='sealed')return {name:spent || (row.play && row.phase!=='ready')?'sealedOpen':'sealed',standing:true};
        if(row.kind==='ambush')return {name:'tracks',standing:false};
        if(row.kind==='forge')return {name:forgeLook(row),standing:!spent};
        return {name:spent?spentLooks[row.kind]:row.kind,standing:!spent};
    }

    /** Actor pass: standing objects join the sort, and the clickable ones are noted for flushButtons. */
    append(owner, actors,view) {
        const run=this.deps.actExplorationState.current(owner),p=view.gridProj;
        const pending={run,p,rows:[]};
        if(!run?.objects)return pending;
        for(const row of run.objects.entries) {
            if(!this.deps.actExplorationState.objects.visible(run,row))continue;
            const point=p.cellToScreen(row.gx,row.gy),y=point.y+p.actorGroundOffsetY;
            if(!this.nearScreen(point,view,p))continue; // 가 본 다른 방이나 지도 먼 곳의 물건은 그리지 않는다
            const ready=this.canClick(run,row);
            const actor={kind:'object',id:row.id,y,point,object:row,ready};
            if(this.look(row).standing)actors.push(actor);
            this.queueEventLabel(run,view,actor);
            if((ready||actor.inspect)&&this.onScreen(point,view))pending.rows.push({row,point,actor});
        }
        return pending;
    }

    queueEventLabel(run,view,actor) {
        const {point,object}=actor;
        if(!this.deps.actExplorationState.objects.isEvent(object))return;
        if(point.x<0 || point.x>view.width)return;
        if(object.kind!=='bell') {
            const meter=this.eventMeter(run,object);
            if(!meter)return;
            actor.meter=meter;
            actor.inspect=object.kind==='ambush' && object.phase==='ready' && run.status==='active';
        } else if(object.phase==='spent')return;
        (view.eventLabels ??= []).push(actor);
    }

    // Rendering only. Recover from the current warning timer and live pack on load.
    // Half of each segment announces a wave. The other half counts actual kills.
    eventMeter(run,row) {
        const now=this.deps.performance.now();
        let meter=this.events.get(row);
        if(row.phase==='spent') {
            if(!meter || !meter.live)return;
            meter.end ??= now;
            if(now-meter.end>=340)return;
        }
        if(!meter) {
            meter={time:now,lift:0,live:false};
            this.events.set(row,meter);
        }
        if(row.phase==='ready')return meter;
        meter.live=true;
        const target=this.progress(run,row,meter);
        const step=1-Math.exp(-Math.max(0,now-meter.time)/65);
        const prior=meter.fill ?? target;
        meter.fill=prior+(target-prior)*step;
        if(now-meter.end>=145)meter.fill=1;
        meter.time=now;
        return meter;
    }

    progress(run,row,meter) {
        if(row.phase==='spent')return 1;
        const total=objectWaveCount(row);
        if(row.phase==='warning') {
            const duration=row.play && row.wave ? 280 : this.deps.actExplorationState.objects.warningMs[row.kind];
            const charge=Math.max(0,1-row.remainingMs/duration);
            return (row.wave+.5*charge)/total;
        }
        if (row.play) return this.activeProgress(run,row,meter,total);
        return this.legacyProgress(run,row,meter,total);
    }

    legacyProgress(run,row,meter,total) {
        if(meter.pack?.objectWave!==row.wave)
            meter.pack=run.packs.find(p=>p.objectId===row.id && p.objectWave===row.wave);
        const count=incidentGroups(row)?.[row.wave-1];
        const alive=count && meter.pack ? meter.pack.aliveIds.length/count : 1;
        return (row.wave-.5*alive)/total;
    }

    activeProgress(run,row,meter,total) {
        if (meter.waveNumber!==row.wave) {
            meter.waveNumber=row.wave;
            meter.groups=run.packs.filter(p=>p.objectId===row.id);
        }
        const sizes=incidentGroups(row);
        let deficit=0;
        for (const p of meter.groups) deficit+=p.aliveIds.length/sizes[p.objectWave-1];
        return (row.wave-.5*deficit)/total;
    }

    canClick(run,row) {return row.phase==='ready'&&row.kind!=='ambush'&&!run.arrival&&!run.completionApplied&&run.status==='active';}

    onScreen(point,view) {return point.x>=0&&point.y>=0&&point.x<=view.width&&point.y<=view.height;}

    nearScreen(point,view,p) {
        const reach=p.tileW*this.DRAW_REACH;
        return point.x>=-reach&&point.y>=-reach&&point.x<=view.width+reach&&point.y<=view.height+reach;
    }

    /** Fog mode dims an object past the sight radius; a room seen whole (room mode) dims nothing. */
    fade(owner, row) {
        const run=this.deps.actExplorationState.current(owner);
        if(this.deps.actExplorationSight.wholeRoom(run))return 1;
        const distance=Math.hypot(row.gx-owner.gridPlayer.gx,row.gy-owner.gridPlayer.gy);
        return Math.max(.35,1-Math.max(0,distance-this.deps.actExplorationState.sight(run))*.08);
    }

    /** A standing object (actor pass): ground shadow, the sprite, a shake and a fuse bar while an event is about to burst. */
    draw(owner, ctx,actor,view) {
        if(!this.deps.stageObjects.ready(owner))return;
        this.drawStaged(owner, ctx,actor,view);
        if(this.targeted(owner, actor.object))this.targetArrow(owner,ctx,actor,view);
    }

    /** 누른 물건 위의 금빛 화살표: 그림의 맨 위, 이름이 달린 물건(몬스터가 나오는 것)은 이름 위에 선다. */
    targetArrow(owner, ctx, actor, view) {
        const row = actor.object, tile = view.gridProj.tileW, dot = this.deps.stageActors.scaleFor(tile), top = relics[row.kind] ? actor.y-tile : this.deps.stageObjects.top(owner, this.look(row), { x: actor.point.x, y: actor.y, dot }), labelHeight = this.deps.stageActors.mobileArt ? 0.74 : 0.98, label = this.deps.actExplorationState.objects.isEvent(row) ? actor.y - tile * labelHeight - 8 : 1 / 0;
        this.deps.targetMarks.arrow(ctx, actor.point.x, Math.min(top, label) - dot * 2, dot);
    }

    /** 무대의 숨 쉬는 테. 은빛 상자는 테로 읽힌다: 덜 꺼지는 숨(.75~1)과 그 바깥 한 도트의 옅은 테(SILVER_HALO). */
    drawStagedRim(owner, ctx,row,at) {
        const hot=this.lit(owner, row),silver=row.kind==='chest'&&row.grade==='silver'&&!hot,dot=at.dot;
        const wave=Math.sin(this.deps.performance.now()/300+row.gx+row.gy),breath=hot?1:silver?.875+.125*wave:.6+.4*wave;
        if(silver) {
            ctx.globalAlpha=this.fade(owner, row)*breath*this.SILVER_HALO;
            for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])this.deps.stageObjects.outline(owner,ctx,this.look(row),{x:at.x+dx*dot,y:at.y+dy*dot,dot},this.rimColour(row));
        }
        ctx.globalAlpha=this.fade(owner, row)*breath;
        this.deps.stageObjects.outline(owner,ctx,this.look(row),at,hot?this.RIM_HOT:this.rimColour(row));
        ctx.globalAlpha=this.fade(owner, row);
    }

    reduced() { return this.deps.document.body.classList.contains('reduced-effects'); }

    seal(ctx,row,at,r,time) {
        const roll=encounterRoll(row);
        if(!roll)return;
        const clock=this.reduced()?0:time;
        if(!roll.profile)return drawEncounterSeal(ctx,at,r,roll,clock);
        drawFieldSeal(ctx,at,r,roll,clock);
    }

    shake(row,now,dot) {
        if(row.phase!=='warning'||row.kind!=='nest'||this.reduced())return 0;
        return Math.round(Math.sin(now/60))*dot;
    }

    /** 옆에서 보는 무대(js/canvas-stage-objects.js): 캐릭터와 같은 도트 크기의 그림으로, 같은 그림자와 숨 쉬는 테, 흔들림, 도화선 막대. */
    drawStaged(owner, ctx, actor, view) {
        const row=actor.object, tile=view.gridProj.tileW, dot=this.deps.stageActors.scaleFor(tile);
        const now=this.deps.getCombatTime(),mobile=!!this.deps.stageActors.mobileArt;
        const at={x:actor.point.x+this.shake(row,now,dot),y:actor.y,dot};
        if (actor.ready) this.seal(ctx,row,at,tile*.74,now);
        ctx.save();
        ctx.imageSmoothingEnabled=false;
        ctx.globalAlpha=this.fade(owner,row);
        ctx.fillStyle="rgba(10,6,4,.4)";
        ctx.beginPath();
        this.objectShadow(ctx,at,tile,mobile);
        ctx.fill();
        if(actor.ready && this.RIM[row.kind])this.drawStagedRim(owner,ctx,row,at);
        this.drawObject(owner,ctx,row,at,{tile,now,fill:actor.meter?.fill});
        if(row.phase==="warning" && this.countTotal(row)===1) {
            const width = tile * (mobile ? 0.54 : 0.7), left = at.x - width / 2, top = at.y - tile * (mobile ? 0.62 : 0.78);
            ctx.fillStyle = "#1a120d", ctx.fillRect(left - dot, top - dot, width + dot * 2, dot * 4), ctx.fillStyle = row.kind === "sealed" ? "#b47ae0" : "#dfae75", ctx.fillRect(left, top, width * (1 - row.remainingMs / this.deps.actExplorationState.objects.warningMs[row.kind]), dot * 2);
        }
        ctx.restore();
    }

    /** 사건의 그림은 깊이 순으로, 이름은 인물과 무기를 모두 그린 뒤 한 번만 찍는다.
     * 도화선이 흔들려도 글자와 터치 기준은 본래 칸에 둔다. */
    drawLabels(owner,ctx,view) {
        if(!this.deps.stageObjects.ready(owner))return;
        const tile=view.gridProj.tileW, lift=this.deps.stageActors.mobileArt ? .98 : 1.15;
        ctx.save();
        for(const actor of view.eventLabels) {
            const x=actor.point.x, y=this.labelHeight(actor,view,lift);
            if(actor.labelY!==undefined) {
                ctx.fillStyle='#ffedb1';
                ctx.fillRect(Math.round(x),Math.round(y+8),1,Math.max(2,Math.round(actor.y-tile-y-9)));
            }
            const cx=this.nameLabel(ctx,actor,x,y,view.width);
            if(actor.inspect)actor.tipAt={x:cx,y};
        }
        ctx.restore();
    }

    labelHeight(actor,view,lift) {
        const tile=view.gridProj.tileW, meter=actor.meter;
        const height=this.look(actor.object).standing ? lift : .75;
        if(actor.labelY!==undefined)return actor.labelY;
        if(!meter)return actor.y-tile*height;
        const cx=Math.max(60,Math.min(view.width-60,actor.point.x));
        let y=actor.y-tile*Math.max(height,meter.lift);
        for(const body of view.eventBodies || []) {
            if(Math.abs(body.x-cx)>body.halfW+62 || body.y<y-36)continue;
            y=Math.min(y,body.y-body.h-13);
        }
        // Hold the clearance for this encounter. Walking back out mustn't tug the text down.
        meter.lift=Math.min(2.8,(actor.y-y)/tile);
        return Math.max(36,actor.y-tile*meter.lift);
    }

    drawObject(owner,ctx,row,at,view) {
        const {tile,fill=0}=view;
        if(!this.deps.stageObjects.draw(owner,ctx,this.look(row),at) || row.phase==='spent')return;
        const now=this.reduced()?0:view.now;
        if(relics[row.kind])drawRelic(ctx,row,at,tile/32,{now,fill});
        if(row.play)fieldDetail(ctx,row,at,tile/32,now);
        if(fill)this.drawOpening(ctx,row,at,tile,fill);
    }

    drawOpening(ctx,row,at,tile,fill) {
        const size=tile*.65;
        if(row.kind==='nest')drawHatching(ctx,{x:at.x+hatchSide(row)*size*.19,y:at.y},size,fill);
        if(row.kind==='sealed' && !row.play)drawLock(ctx,at,size,fill);
    }

    objectShadow(ctx, at, tile, mobile) {
        const { dot } = at;
        ctx.ellipse(at.x + dot * (mobile ? 1 : 2), at.y - dot * (mobile ? 0.5 : 1), tile * (mobile ? 0.27 : 0.36), tile * (mobile ? 0.07 : 0.085), 0, 0, Math.PI * 2);
    }

    nameLabel(ctx,actor,x,y,width) {
        const row=actor.object;
        ctx.save();ctx.globalAlpha=1;ctx.font=this.NAME_FONT;ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.lineWidth=2;ctx.strokeStyle='rgba(8,6,4,0.9)';ctx.fillStyle=this.RIM[row.kind]||'#f3d6a4';
        const roll=encounterRoll(row);
        const name=encounterTitle(roll,this.deps._t(this.deps.actExplorationState.objects.name(row)),this.deps._t);
        const count=this.countTotal(row);
        // Reserve the gauge's space before activation so the name stays still.
        const labelY=count>1 ? y-10 : y;
        const cx=this.drawName(ctx,name,{x,y:labelY,width},roll);
        if(row.phase!=='ready' && count>1)this.drawCount(ctx,actor,cx,Math.round(labelY)+9,count);
        ctx.restore();
        return cx;
    }

    countTotal(row) { return row.chime?.total ?? objectWaveCount(row); }

    // Reserve the last fifth for the toll that calls the visitor. Use the same
    // warning clock as combat, including when resuming during the final toll.
    bellFill(row,entered,total) {
        const delay=this.deps.actExplorationState.objects.warningMs.bell;
        if(bellBossPending(row) && row.remainingMs<delay)
            return this.easeBell(row,1,delay-row.remainingMs);
        const waiting=row.chime?.boss && entered<total;
        return this.easeBell(row,waiting ? .8*entered/(total-1) : entered/total,0);
    }

    easeBell(row,target,chargeMs) {
        const now=this.deps.performance.now();
        let meter=this.bellMeters.get(row);
        if(!meter || meter.target!==target) {
            const from=meter?.value ?? (chargeMs ? .8 : target);
            meter={target,from,value:from,at:now};
            this.bellMeters.set(row,meter);
        }
        const duration=chargeMs ? this.deps.actExplorationState.objects.warningMs.bell-300 : 340;
        const t=Math.min(1,Math.max(now-meter.at,chargeMs)/duration);
        meter.value=meter.from+(target-meter.from)*t*t*(3-2*t);
        return meter.value;
    }

    drawCount(ctx,actor,cx,top,total) {
        const row=actor.object;
        const entered=row.chime?.entered ?? row.wave;
        const bell=row.kind==='bell';
        const share=bell ? this.bellFill(row,entered,total) : actor.meter.fill;
        const left=cx-27,fill=Math.round(54*share);
        ctx.fillStyle='#1a120d';ctx.fillRect(left-1,top-1,56,6);
        ctx.fillStyle='#544536';ctx.fillRect(left,top,54,4);
        ctx.fillStyle='#dfae75';ctx.fillRect(left,top,fill,4);
        ctx.fillStyle='#ffedb1';ctx.fillRect(left,top,fill,1);
        if(bell) {
            if(fill===54 && bellBossPending(row))ctx.fillRect(left,top,54,3);
            return;
        }
        ctx.fillStyle='#1a120d';
        for(let i=1;i<total && total<=9;i++)ctx.fillRect(left+Math.round(54*i/total),top,1,4);
    }

    drawName(ctx,name,{x,y,width},roll) {
        const lines=name.split(/ (?=\[)/);
        const half=Math.min(width/2,Math.max(...lines.map(line=>ctx.measureText(line).width))/2+6);
        const cx=Math.round(Math.max(half,Math.min(width-half,x)));
        lines.forEach((line,index)=>{
            const cy=Math.round(y-(lines.length-1-index)*15);
            if (roll) ctx.fillStyle=index ? roll.base.color : '#fff1ce';
            this.deps.drawCrispCanvasText(ctx,line,cx,cy,'strokeText');
            this.deps.drawCrispCanvasText(ctx,line,cx,cy);
        });
        return cx;
    }

    /** Where a floor decal is drawn, or null: the object lies on the floor, the player knows its cell and it is near the screen. */
    decalPoint(run,row,p,area) {
        if(this.look(row).standing||!this.deps.actExplorationState.objects.visible(run,row))return null;
        const point=p.cellToScreen(row.gx,row.gy);
        return this.nearScreen(point,area,p)?point:null;
    }

    ambushWarning(ctx,run,row,p) {
        if(row.phase!=='warning' || this.reduced())return;
        const meter=this.events.get(row);
        if(!meter)return;
        // Read the same free cells as the spawn, once per combat step, never per frame.
        if(meter.remaining!==row.remainingMs || meter.wave!==row.wave) {
            meter.cells=this.deps.spawnCells(run,row);
            meter.remaining=row.remainingMs;
            meter.wave=row.wave;
        }
        const charge=1-row.remainingMs/this.deps.actExplorationState.objects.warningMs.ambush;
        drawAmbushDust(ctx,p,meter.cells,charge);
    }

    /** Floor decals (terrain pass): broken pots and crates, a spent nest, ambush tracks. The fog drawn after covers unseen ones.
     * area = { width, height } of the view: decals off the screen are skipped. */
    drawGround(owner,ctx,run,p,area) {
        if(!run?.objects||!this.deps.stageObjects.ready(owner))return;
        for(const row of run.objects.entries) {
            const point=this.decalPoint(run,row,p,area);
            if(!point)continue;
            ctx.globalAlpha=row.kind==='ambush'&&row.phase==='ready'?.75:1;
            if (row.phase!=='spent') this.seal(ctx,row,point,p.tileW*.66,run.motionTimeMs);
            const at={x:point.x,y:point.y+p.actorGroundOffsetY,dot:this.deps.stageActors.scaleFor(p.tileW)};
            this.drawObject(owner,ctx,row,at,{tile:p.tileW,now:run.motionTimeMs});
            if(row.kind==='ambush')this.ambushWarning(ctx,run,row,p);
        }
        ctx.globalAlpha=1;
    }
}

export function createExplorationObjectView(deps, interaction) {
    const instance = new ExplorationObjectView(deps, interaction);
    return {append: instance.append.bind(instance),draw: instance.draw.bind(instance),drawLabels: instance.drawLabels.bind(instance),drawGround: instance.drawGround.bind(instance)};
}
