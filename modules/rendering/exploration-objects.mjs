import { drawRelic } from './field-relics.mjs';
import { relics } from '../data/field-incidents.mjs';
import { drawEncounterSeal } from './encounter-sigil.mjs';
import { encounterRoll, encounterTitle } from '../common/encounter-roll.mjs';
// Exploration objects on the stage (js/canvas-stage-objects.js draws the sheet). Standing objects are actors sorted with the hero; broken
// pots and crates, a spent nest and ambush tracks are ground decals drawn on the terrain, under the fog, the loot and every actor.
// Until the sheet has arrived (it is fetched again after a failure, js/stage-asset-retry.js) nothing is drawn: the top-down field's
// 16-dot sprites that stood in were removed on 2026-11-11 (사용자: 구버전 맵 방식은 쓰지 않는다). DOM buttons provide touch/keyboard hit areas only.
class ExplorationObjectView {
    constructor(deps, interaction) {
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
        if(row.kind==='sealed')return {name:spent?'sealedOpen':'sealed',standing:true};
        if(row.kind==='nest')return {name:spent?'nestSpent':'nest',standing:!spent};
        if(row.kind==='ambush')return {name:'tracks',standing:false};
        return {name:spent?(row.kind==='pot'?'potBroken':'crateBroken'):row.kind,standing:!spent};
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
            this.queueEventLabel(view,actor);
            if(ready&&this.onScreen(point,view))pending.rows.push({row,point,actor});
        }
        return pending;
    }

    queueEventLabel(view,actor) {
        const {point,object}=actor;
        if(object.phase==='spent'||!this.deps.actExplorationState.objects.isEvent(object))return;
        if(point.x>=0 && point.x<=view.width)(view.eventLabels ??= []).push(actor);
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

    /** 옆에서 보는 무대(js/canvas-stage-objects.js): 캐릭터와 같은 도트 크기의 그림으로, 같은 그림자와 숨 쉬는 테, 흔들림, 도화선 막대. */
    drawStaged(owner, ctx, actor, view) {
        const row = actor.object, dot = this.deps.stageActors.scaleFor(view.gridProj.tileW), now = this.deps.getCombatTime(), tile = view.gridProj.tileW, mobile = !!this.deps.stageActors.mobileArt, shake = row.phase === "warning" ? Math.round(Math.sin(now / 45)) * dot * 2 : 0, at = { x: actor.point.x + shake, y: actor.y, dot };
        if (actor.ready) drawEncounterSeal(ctx,at,tile*.74,encounterRoll(row),now);
        ctx.save();
        ctx.imageSmoothingEnabled=false;
        ctx.globalAlpha=this.fade(owner,row);
        ctx.fillStyle="rgba(10,6,4,.4)";
        ctx.beginPath();
        this.objectShadow(ctx,at,tile,mobile);
        ctx.fill();
        if(actor.ready && this.RIM[row.kind])this.drawStagedRim(owner,ctx,row,at);
        this.drawObject(owner,ctx,row,at,{tile,now,mobile});
        if(row.phase==="warning") {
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
            const x=actor.point.x, y=actor.labelY ?? actor.y-tile*(this.look(actor.object).standing ? lift : .5);
            if(actor.labelY!==undefined) {
                ctx.fillStyle='#ffedb1';
                ctx.fillRect(Math.round(x),Math.round(y+8),1,Math.max(2,Math.round(actor.y-tile-y-9)));
            }
            this.nameLabel(ctx,actor.object,x,y,view.width);
        }
        ctx.restore();
    }

    drawObject(owner,ctx,row,at,{tile,now,mobile}) {
        if(relics[row.kind])drawRelic(ctx,row,at,tile*(mobile ? .78 : .95),now);
        else this.deps.stageObjects.draw(owner,ctx,this.look(row),at);
    }

    objectShadow(ctx, at, tile, mobile) {
        const { dot } = at;
        ctx.ellipse(at.x + dot * (mobile ? 1 : 2), at.y - dot * (mobile ? 0.5 : 1), tile * (mobile ? 0.27 : 0.36), tile * (mobile ? 0.07 : 0.085), 0, 0, Math.PI * 2);
    }

    nameLabel(ctx,row,x,y,width) {
        ctx.save();ctx.globalAlpha=1;ctx.font=this.NAME_FONT;ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.lineWidth=2;ctx.strokeStyle='rgba(8,6,4,0.9)';ctx.fillStyle=this.RIM[row.kind]||'#f3d6a4';
        const roll=encounterRoll(row);
        const name=row.chime ? this.deps._t('망자의 종  {n}/{total}',{n:row.chime.entered,total:row.chime.total})
            : encounterTitle(roll,this.deps._t(this.deps.actExplorationState.objects.name(row)),this.deps._t);
        this.drawName(ctx,name,{x,y,width},roll);
        ctx.restore();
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
    }

    /** Where a floor decal is drawn, or null: the object lies on the floor, the player knows its cell and it is near the screen. */
    decalPoint(run,row,p,area) {
        if(this.look(row).standing||!this.deps.actExplorationState.objects.visible(run,row))return null;
        const point=p.cellToScreen(row.gx,row.gy);
        return this.nearScreen(point,area,p)?point:null;
    }

    /** Floor decals (terrain pass): broken pots and crates, a spent nest, ambush tracks. The fog drawn after covers unseen ones.
     * area = { width, height } of the view: decals off the screen are skipped. */
    drawGround(owner,ctx,run,p,area) {
        if(!run?.objects||!this.deps.stageObjects.ready(owner))return;
        for(const row of run.objects.entries) {
            const point=this.decalPoint(run,row,p,area);
            if(!point)continue;
            ctx.globalAlpha=row.kind==='ambush'&&row.phase==='ready'?.75:1;
            if (row.phase!=='spent') drawEncounterSeal(ctx,point,p.tileW*.66,encounterRoll(row),run.motionTimeMs);
            const at={x:point.x,y:point.y+p.actorGroundOffsetY,dot:this.deps.stageActors.scaleFor(p.tileW)};
            this.drawObject(owner,ctx,row,at,{tile:p.tileW,now:run.motionTimeMs,mobile:this.deps.stageActors.mobileArt});
        }
        ctx.globalAlpha=1;
    }
}

export function createExplorationObjectView(deps, interaction) {
    const instance = new ExplorationObjectView(deps, interaction);
    return {append: instance.append.bind(instance),draw: instance.draw.bind(instance),drawLabels: instance.drawLabels.bind(instance),drawGround: instance.drawGround.bind(instance)};
}
