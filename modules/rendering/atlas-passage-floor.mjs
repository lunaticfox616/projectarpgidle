import { encounterRoll, expeditionSeed, encounterTitle, passageName } from '../common/encounter-roll.mjs';
import { drawEncounterSeal, drawEncounterPulse, drawConstellation, drawReserve } from './encounter-sigil.mjs';

export function drawAtlasPassageFloor(ctx,p,owner,room,deps) {
    const run = owner.actExploration;
    if (!run) return;
    const pack = run.packs.find(row => row.roomId === room.id && row.encounterRoll !== undefined && row.aliveIds.length);
    if (pack) drawAspect(ctx,p,owner,room,pack);
    if (pack && !run.source?.pocket) drawRoomName(ctx,p,room,pack,deps);
    if (run.zoneId === 'atlas_map' && !run.source?.pocket) drawSites(ctx,p,owner,room,deps);
}

function drawRoomName(ctx,p,room,pack,deps) {
    const t=deps._t, at=p.cellToScreen(room.gx,room.gy);
    const name=pack.encounter ? t(deps.ATLAS.encounters[pack.encounter].name) : fieldName(pack,t);
    const title=encounterTitle(encounterRoll(pack),name,t);
    ctx.save();
    ctx.font='12px Galmuri11, monospace';
    ctx.translate(labelX(ctx,p,at,title),at.y+p.tileH*1.57);
    ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#201727';
    ctx.strokeText(title,0,0);
    ctx.fillStyle='#fff1ce';ctx.fillText(title,0,0);
    ctx.restore();
}

function fieldName(pack,t) {
    if (pack.sleep) return t('잠든 무리');
    return pack.ambush ? t('습격') : t('길 잃은 무리');
}

function drawSites(ctx,p,owner,room,deps) {
    const run = owner.actExploration;
    for (const site of owner.atlas.run?.passages?.sites || []) {
        if (site.used || site.host!==room.id) continue;
        const roll = encounterRoll({encounterRoll:expeditionSeed(owner.atlas.run.map.uid,site.type,owner.atlas.run.stars,site.crown)});
        const name = deps._t(passageName(owner.atlas.run,site,deps.ATLAS.encounters[site.type].name));
        const elapsed = site.openedAt ? Math.max(0,run.motionTimeMs-site.openedAt) : 700;
        const at=p.cellToScreen(site.gx,site.gy);
        drawEncounterSeal(ctx,at,p.tileW*.73,roll,run.motionTimeMs);
        const title=site.graft ? deps._t('겹뿌리 / {host} × {guest}',{host:name,guest:deps._t(deps.ATLAS.encounters[site.graft].name)})
            : encounterTitle(roll,name,deps._t);
        drawPortal(ctx,p,at,title,Math.min(1,elapsed/650));
    }
}

function drawAspect(ctx,p,owner,room,pack) {
    const time=owner.actExploration.motionTimeMs;
    const at=p.cellToScreen(room.gx,room.gy);
    // Reuse the room projection for both stationary and moving effects.
    drawReserve(ctx,p,pack,time);
    if (pack.echoFx) drawEncounterPulse(ctx,p,pack.echoFx,time);
    if (pack.encounter === 'convergence' && pack.stage !== null) {
        drawConstellation(ctx,at,owner.atlas.triad[pack.stage],p.tileW*2.25,time);
    }
    drawEncounterSeal(ctx,at,p.tileW*1.06,encounterRoll(pack),time);
}

function labelX(ctx,p,at,text) {
    const edge=Math.min(p.width/2,ctx.measureText(text).width/2+6);
    return Math.round(Math.max(edge,Math.min(p.width-edge,at.x)));
}

function drawPortal(ctx,p,at,label,opening) {
    const w = p.tileW*.52, h = p.tileH*.46;
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    ctx.lineWidth=Math.max(2,w*.08);
    drawFissure(ctx,w,h,opening);
    ctx.font=Math.max(11,Math.round(p.tileW*.21))+'px Galmuri11, monospace';
    ctx.translate(labelX(ctx,p,at,label)-Math.round(at.x),0);
    ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#201727';ctx.strokeText(label,0,-h-7);
    ctx.fillStyle='#fff1ce';ctx.fillText(label,0,-h-7);
    ctx.restore();
}

function drawFissure(ctx,w,h,opening) {
    ctx.save();
    ctx.scale(.55+.45*opening,.12+.88*opening);
    ctx.fillStyle='#160e21';ctx.strokeStyle='#d2a2ec';
    ctx.beginPath();
    [[-1,0],[-.53,-.37],[-.29,-.24],[.3,-.8],[1,-.42],[.49,.05],[.18,.55],[-.32,.78],[-.55,.32]].forEach(([dx,dy],i)=>{
        if(i)ctx.lineTo(w*dx,h*dy);else ctx.moveTo(w*dx,h*dy);
    });
    ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='#805190';ctx.beginPath();ctx.moveTo(-w*.65,h*.1);ctx.lineTo(-w*.1,h*.18);ctx.lineTo(w*.52,-h*.3);ctx.stroke();
    ctx.restore();
}
