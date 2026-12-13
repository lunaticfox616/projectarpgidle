import { OBJECT_MONSTER_ART, OBJECT_MONSTER_BODY, objectMonsterFrame } from './object-monster-art.mjs';

// Read-only vignettes. No combat timer, live stage queue, sound or gameplay RNG.
const clamp = v => Math.min(1, Math.max(0, v));
const around = new Set([5,18,50,68,72,74,89,94]);
const close = new Set([2,6,16,60,65,67,75]);
const arc = new Set([44,47,48,79,87]);
const sequences = {
    // clip, centre, width, start ms, span ms, optional travel
    2: [['q_ground@stone',130,105,0,490],['q_pulse@phys',144,125,520,460]],
    5: [['swirl@phys',103,156,0,880,73]],
    6: [['q_lightstrike@light',125,55,0,470],['q_lighthit@light',175,55,190,380],['q_lighthit@light',225,55,360,380]],
    16: [['q_voidslash@chaos',158,165,0,540],['q_voidring@chaos',158,92,560,470]],
    18: [['ripple@stone',130,212,0,760],['q_burst@stone',130,105,0,420]],
    20: [['holymist@frost',201,152,0,1250]],
    22: [['q_lightring@light',202,120,0,1280]],
    23: [['q_voidhit@chaos',160,70,0,500],['q_voidring@chaos',205,118,430,740]],
    25: [],
    26: [['ma_fire@=',70,44,0,410,165],['q_fireerupt@fire',222,99,380,560]],
    28: [['q_voidring@chaos',200,158,0,720],['rockfall@=',200,95,550,460]],
    29: [['torn@fire',201,88,0,1190],['q_fireground@fire',201,125,0,1300]],
    31: [['q_lightstrike@light',160,62,0,540],['q_lighthit@light',207,68,155,430],['q_lighthit@light',247,68,155,430]],
    44: [],
    47: [['q_fireerupt@fire',202,117,420,630]],
    48: [],
    50: [['holymist@holy',130,182,0,1270]],
    51: [['judg51_bolt@light',201,75,0,720],['q_lightground@light',201,129,230,570]],
    60: [['slash_h@phys',115,82,0,290],['q_wind@phys',104,80,35,615,137]],
    65: [['q_firefan@fire',140,139,0,820]],
    67: [['slash_h@fire',127,84,0,360],['expl67_core@=',139,123,560,510]],
    68: [],
    72: [['ice72_wave@=',130,179,0,710]],
    74: [['q_fireerupt@fire',130,112,0,510],['q_fireground@fire',130,198,150,1020]],
    75: [['q_wind@frost',112,85,0,630,115],['q_iceburst@cold',195,122,380,590]],
    76: [],
    78: [],
    79: [['q_groundwave@stone',202,126,420,690]],
    87: [['q_lightground@light',202,115,420,770],['q_lightstrike@light',202,80,990,550]],
    89: [['q_hit@holy',130,90,0,450],['q_hit@holy',130,90,550,450]],
    91: [['q_lightground@light',200,134,325,620]],
    94: [['q_voidhit@chaos',188,65,210,410],['q_voidhit@chaos',73,65,450,410]]
};
for (let i = 0; i < 4; ++i) {
    sequences[22].push(['q_lightstrike@light', [184,222,171,210][i], 60, 250*i,400]);
    sequences[44].push(['puff@chaos', 123+i*42, 65, 345+i*251,390]);
    sequences[68].push(['q_lightring@light',130,168,270*i,425]);
    if (i === 3) continue;
    sequences[48].push(['q_icering@cold',202,70+i*38,420+i*208,490]);
    sequences[20].push(['q_icehit@cold',159+i*42,76,i*345,550]);
}

function streak(ctx, from, to, color, width = 2) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.lineTo(...to);
    ctx.stroke();
}

function arrow(ctx, x, y, dx, dy) {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = '#be8949';
    ctx.fillRect(-32,-1,32,2);
    ctx.fillStyle = '#fff3bc';
    ctx.fillRect(-18,-1,18,1);
    ctx.fillRect(-4,-2,4,5);
    ctx.fillRect(0,0,3,1);
    ctx.restore();
}

function arrows(ctx, id, time) {
    const rain = id === 76, seek = id === 78;
    const [count,delay,span] = ({25:[5,110,309],76:[14,58,240],78:[3,294,309]})[id];
    for (let i = 0; i < count; i++) {
        const t = (time - i*delay)/span;
        if (t < 0 || t >= 1) continue;
        const h = seek ? 31 : 0;
        if (rain) arrow(ctx, 125 + i*37%96 + t*48, t*95 - 16, 48, 95);
        else arrow(ctx, 66 + t*(seek ? 94+i*42 : 186), 48 - Math.sin(Math.PI*t)*h + t*(i-2)*7, 120, -Math.cos(Math.PI*t)*h*3);
    }
}

function bottle(ctx, id, time) {
    const bounce = id === 44;
    const i = time < 345 ? 0 : 1+Math.floor((time-345)/251);
    if (time < 0 || (bounce ? i > 3 : time >= 420)) return;
    flaskFlight(ctx, id, time, i, bounce);
}

function flaskFlight(ctx, id, time, i, bounce) {
    const t = !bounce ? time/420 : i === 0 ? time/345 : ((time-345)%251)/251;
    const x = !bounce ? 64 + t*138 : i === 0 ? 64+t*59 : 123+(i-1+t)*42;
    const y = (bounce && i ? 72 : 48+24*t) - Math.sin(Math.PI*t)*(i && bounce ? 25 : 35);
    ctx.fillStyle = '#fff4ce';
    ctx.fillRect(x-4,y-5,9,9);
    ctx.fillRect(x-1,y-8,4,4);
    ctx.fillStyle = ({44:'#a271ca',47:'#ef6727',48:'#87daff',79:'#ad9363',87:'#777cf5'})[id];
    ctx.fillRect(x-3,y-2,7,5);
}

function chains(ctx, id, time) {
    for (let j = 0; j < 2; j++) {
        const t = time - (id === 6 ? 150 + j*170 : 125);
        if (t < 0 || t > 245) continue;
        const x = id === 6 ? 125 + j*50 : 160;
        const end = id === 6 ? x+50 : 207+j*40;
        let a = [x,55];
        for (let k=1; k<=6; k++) {
            const b = [x+(end-x)*k/6,55+Math.sin(k*Math.PI/6)*(j ? 1 : -1)*19+(k%2)*8];
            streak(ctx,a,b,'#6663db',4);
            streak(ctx,a,b,'#fcf3ff',1.5);
            a=b;
        }
    }
}

function shapes(ctx, id, time) {
    if (id === 91 && time < 650) {
        const y = Math.round(60*clamp(time/325)**2);
        ctx.fillStyle = '#a56f36';
        ctx.fillRect(171,y-22,59,24);
        ctx.fillStyle = '#ffeb87';
        ctx.fillRect(174,y-19,53,18);
        ctx.fillRect(197,y-63,7,49);
    }
    if (id === 89 && time < 1060) {
        const x = 130 + 6*Math.sin(time/87);
        ctx.fillStyle = '#f6c964';
        ctx.fillRect(x-11,12,22,14);
        ctx.fillRect(x-16,24,32,4);
        ctx.fillRect(x-2,28,5,4);
        ctx.fillRect(x-3,9,6,4);
    }
    orbit(ctx,id,time);
}

function orbit(ctx,id,time) {
    if (![72,94,89].includes(id) || time > 1040) return;
    const n = id === 72 ? 6 : 20;
    const r = id === 89 ? (time%550)/6 : 78;
    for (let i=0; i<n; ++i) {
        const a = i*2*Math.PI/n + time/173;
        const x = 130 + Math.cos(a)*r, y = 56+Math.sin(a)*r*.35;
        streak(ctx,[x,y],[130+Math.cos(a+6/n)*r,56+Math.sin(a+6/n)*r*.35], id === 72 ? '#c7f6ff' : id === 94 ? '#d599ec' : '#ffe394');
    }
}

function aim(id, index, time) {
    const x = around.has(id) ? [71,183,215][index] : close.has(id) ? 125+50*index : 160+42*index;
    if (id === 16 || id === 28) return x+((id===16 ? 158 : 200)-x)*clamp(time/510)*.77;
    if (id === 65) return x + clamp(time/415)*32;
    return x;
}

function dummy(sample, x, y, hit, petrified) {
    const {ctx, foe, sprite} = sample;
    if (!sprite.naturalWidth) return;
    ctx.save();
    ctx.translate(Math.round(x + (hit ? 4 : 0)), y);
    ctx.scale(-1,1);
    if (petrified) ctx.filter = 'grayscale(1)';
    const frame = hit ? Math.min(foe.walkCols-1,2) : 0;
    const scale = sample.player ? 1 : .42;
    ctx.drawImage(sprite,frame*foe.w,0,foe.w,foe.h,-Math.round(foe.feet[0]*scale),-Math.round(foe.feet[1]*scale),Math.round(foe.w*scale),Math.round(foe.h*scale));
    if (hit) {
        ctx.fillStyle = '#fff2a6';
        const height = sample.player ? OBJECT_MONSTER_BODY[foe.id][1] : 23;
        ctx.fillRect(-2,-height,3,height);
        ctx.fillRect(-11,-Math.round(height*.65),21,3);
    }
    ctx.restore();
}

function drawStage(ctx, bg, floor) {
    ctx.fillStyle = '#271d18';
    ctx.fillRect(0,0,280,96);
    if (bg.naturalWidth) ctx.drawImage(bg,0,0,280,floor ? 61 : 160);
    if (floor?.naturalWidth) ctx.drawImage(floor,0,56,280,75);
    ctx.fillStyle = '#100f1c89';
    ctx.fillRect(0,0,280,96);
    ctx.fillStyle = '#c8935944';
    ctx.fillRect(0,80,280,1);
}

function showStrike(sample, time) {
    const {ctx, id, vfx, kit} = sample;
    const ready = vfx.ready();
    for (const [ref,x,width,delay,span,dx=0] of sequences[id] || []) {
        const t = (time-delay)/span;
        if (t < 0 || t >= 1) continue;
        const size = vfx.clipWidth(ref);
        const cx = x+t*dx;
        if (ready && size) {
            vfx.stamp(ctx,ref,t*(vfx.clipLength(ref)-1),{
                x:cx, y:kit.onGround(ref)?77:50,
                dot:Math.min(width/size, 78/vfx.clipHeight(ref)), alpha:clamp(4-4*t)
            });
        } else {
            ctx.strokeStyle = sample.color;
            ctx.beginPath();
            ctx.ellipse(cx,60,(.1+.4*t)*width,5+t*19,0,0,Math.PI*2);
            ctx.stroke();
        }
    }
    trajectories(ctx,id,time);
}

function trajectories(ctx,id,time) {
    if (arc.has(id)) bottle(ctx,id,time);
    if ([25,76,78].includes(id)) arrows(ctx,id,time);
    if (id === 6 || id === 31) chains(ctx,id,time);
    shapes(ctx,id,time);
}

function actorX(id, time) {
    if (id === 5) return 103+clamp(time/880)*73;
    return around.has(id) ? 130 : close.has(id) ? 84 : 46;
}

function pose(sample, time) {
    const {clip, image, ctx, id} = sample;
    if (sample.player) {
        const attack = time < 650 ? { start:0, impactAt:490, direction:'right', skillName:sample.name } : null;
        sample.player(ctx,actorX(id,time),77,{ ...sample.hero, facing:'right', tile:64, motion:sample.motion, attack, weaponStrikeIndex:0 },time+490);
        return;
    }
    if (!image?.naturalWidth) return;
    const hit = clip.hitFrame ?? clip.hit?.[0] ?? Math.floor(clip.frames/2);
    const pre = Math.floor(clamp(1+time/490)*hit);
    const post = Math.floor(time/95)+hit;
    const frame = time < 0 ? pre : post >= clip.frames ? 0 : post;
    const x = actorX(id,time);
    const s = Math.min(.50, 76 / clip.ay);
    ctx.drawImage(image,frame*clip.w,0,clip.w,clip.h,Math.round(x-clip.ax*s),Math.round(77-clip.ay*s),Math.round(clip.w*s),Math.round(clip.h*s));
}

function contactTime(id, i) {
    if (id === 78) return 290+i*294;
    if (id === 44) return 345+(i+1)*251;
    if (arc.has(id)) return 420;
    if (id === 76) return 240+i*135;
    if (id === 25) return 169+i*70;
    return i*93;
}

function drawSample(sample, time) {
    const {ctx, bg, id} = sample;
    ctx.imageSmoothingEnabled = false;
    drawStage(ctx,bg,sample.floor);
    for (let i=0; i<3; ++i) {
        const x = aim(id,i,time);
        const a = time - contactTime(id,i);
        if ((id === 78 || (id === 23 && !i)) && a>320) continue;
        dummy(sample,x,76+(i%2)*3,a>=0 && a<110,id===79 && time>=420);
    }
    if (time >= 0) showStrike(sample,time);
    pose(sample,time);
}

function makeSample(canvas, name, hero, deps) {
    const {actors, sheets, image, kit, vfx} = deps;
    const {classId, stance} = hero;
    const motion = actors.motionFor(name,classId,stance);
    const clip = actors.clipOf(classId,stance,motion) || actors.clipOf(classId,stance,'attack');
    const id = kit.gemOf(name)?.id;
    const player = actors.mobileArt ? actors.samplePlayer(image) : null;
    return { player,hero,motion,name,ctx:canvas.getContext('2d'),canvas,clip,id,kit,vfx,
        color:canvas.ownerDocument.defaultView.getComputedStyle(canvas).getPropertyValue('--main-ele'),
        image:!player && clip && image(sheets.path+clip.file+'?v='+sheets.version) };
}

export function showStarterExamples(grid, sets, hero, deps) {
    const doc = grid.ownerDocument, win = doc.defaultView;
    const small = deps.actors.mobileArt, base = 'assets/stage-scenes/regions/';
    const bg = deps.image(base+(small ? 'mobile/act-02-far.png' : 'act-02.png'));
    const floor = small && deps.image(base+'mobile/act-02-floor-whole-pro.png');
    const art = small ? OBJECT_MONSTER_ART : deps.roster;
    const foe = { ...deps.roster.actors['act1-slime'], ...(small && objectMonsterFrame('act1-slime')) };
    const sprite = deps.image(art.path+foe.id+'-walk.png?v='+art.version);
    const samples = Array.from(grid.querySelectorAll('.starter-set-preview'), (canvas,i) =>
        ({ ...makeSample(canvas,sets[i].mainSkill,hero,deps),bg,floor,foe,sprite }));
    if (!samples.length) return;
    const reduced = win.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start, last = -Infinity;
    function tick(now) {
        if (!samples[0].canvas.isConnected || !grid.getClientRects().length) return;
        start ??= now;
        if (!doc.hidden && now-last >= 45) {
            last=now;
            for (const sample of samples) drawSample(sample,reduced ? 425 : (now-start)%2460-490);
        }
        if (!reduced || now-start<2500) win.requestAnimationFrame(tick);
    }
    win.requestAnimationFrame(tick);
}
