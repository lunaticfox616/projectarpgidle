// Telegraphs are painted underneath the actors. The mask joins neighbours of one impact,
// never cells scheduled for a different time. One cached blit per cell, even during a sweep.
const media = {
    kiln: ['#441825','#b33818','#ff8635','#fff3ab'],
    blood: ['#310e22','#8e173f','#f64761','#ffdfaf'],
    eclipse: ['#24132d','#451a31','#ffad27','#fffad2'],
    ebb: ['#0d2741','#03668c','#25d7e3','#e3fcff'],
    storm: ['#221951','#5834ad','#a189ff','#f6fdff'],
    moon: ['#12204c','#34488a','#73b8fc','#fff7ff'],
    mirror: ['#281947','#9a3d99','#ff8ddd','#fffbe3'],
    thread: ['#34172b','#782457','#f0967d','#fff3d0'],
    thorn: ['#202635','#435524','#97ce50','#ffffbb'],
    honey: ['#43210c','#a85b10','#ffbc35','#fff5ba'],
    rot: ['#192125','#225644','#3dd887','#d6ffc9']
};
const patterns = {
    apex_archbishop:'kiln', apex_devourer:'blood', pinnacle_underking:'eclipse',
    pinnacle_leviathan:'ebb', pinnacle_sky:'storm', cosmos_astra:'moon',
    pinnacle_observer:'mirror', apex_weaver:'thread', apex_gardener:'thorn', apex_compost:'rot',
    pinnacle:'eclipse', league_breach:'mirror', league_treasure:'thread', league_ember:'kiln',
    league_hive:'honey', league_meteor:'storm', league_sap:'honey', league_nursery:'thorn',
    league_withered:'rot', s6_beast_cerberus:'blood'
};
const byFamily={forge:'kiln',antler:'thorn',loom:'thread',comet:'storm'};
export function strikeMaterial(source,family) {
    return patterns[source.bossLifeId] || byFamily[family] || 'kiln';
}

function shape(ctx,ink,points) {
    ctx.fillStyle=ink;
    ctx.beginPath();
    ctx.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
    ctx.closePath();
    ctx.fill();
}

// A lit channel runs through the joins. Feather the ends inside the actual footprint.
function vein(c,points,p) {
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.lineJoin='round';
    for(const [width,ink] of [[5,p[0]],[3,p[2]],[1,p[3]]]){
        c.lineWidth=width;c.strokeStyle=ink;c.stroke();
    }
}

function strikeBed(c,p,mask) {
    c.save();c.translate(16,9);c.scale(21,11);
    const edge=c.createRadialGradient(0,0,0,0,0,1);
    edge.addColorStop(0,p[1]);edge.addColorStop(.47,p[1]+'eb');
    edge.addColorStop(.72,p[0]+'bc');edge.addColorStop(1,p[0]+'00');
    c.fillStyle=edge;c.fillRect(-1,-1,2,2);c.restore();
    if(mask&1)vein(c,[0,9,9,10,16,9],p);
    if(mask&2)vein(c,[16,9,24,7,32,9],p);
    if(mask&4)vein(c,[16,0,14,4,16,9],p);
    if(mask&8)vein(c,[16,9,19,13,16,18],p);
    if(mask&16)vein(c,[-1,-1,6,5,9,4,16,9],p);
    if(mask&32)vein(c,[33,-1,24,6,21,5,16,9],p);
    if(mask&64)vein(c,[16,9,10,14,8,12,-1,19],p);
    if(mask&128)vein(c,[16,9,23,14,25,13,33,19],p);
}

const surfaces={
    ebb(c,p) {
        shape(c,p[2],[0,11,6,10,14,5,21,4,17,8,24,10,32,9,32,14,23,15,12,11,0,13]);
        shape(c,p[3],[0,11,8,9,13,5,20,4,15,7,11,11,6,11,0,12]);
        c.fillStyle=p[3];c.fillRect(24,8,4,1);
    },
    storm(c,p,mask,side) {
        if(mask) {
            const x=side ? 6 : 26;
            shape(c,p[3],[x,3,16,9,18,10]);
            c.fillStyle=p[2];c.fillRect(x,13,2,2);
            return;
        }
        if(side) {c.translate(32,0);c.scale(-1,1);}
        vein(c,[3,15,10,10,15,11,18,6,23,7,30,2],p);
        shape(c,p[3],[14,10,10,4,17,10]);
    },
    moon(c,p) {
        c.fillStyle=p[2];c.beginPath();c.moveTo(2,6);
        c.quadraticCurveTo(19,17,30,3);c.quadraticCurveTo(21,22,2,6);c.fill();
        c.strokeStyle=p[3];c.lineWidth=1;c.stroke();
    },
    blood(c,p,mask,side) {
        if(side) {c.translate(32,0);c.scale(-1,1);}
        shape(c,p[2],[2,14,9,8,7,3,14,8,20,5,28,4,19,8,14,13,9,11]);
        shape(c,p[3],[5,12,12,8,17,9,27,4,16,12,11,10]);
    },
    mirror(c,p) {
        shape(c,p[2],[2,12,15,3,12,9,24,5,11,14]);
        shape(c,p[3],[10,13,24,4,30,4,18,10]);
    },
    thread(c,p) {
        for(const y of [5,9,13]){
            shape(c,p[y===9?3:2],[0,y,11,y-2,22,y,32,y-1,32,y,22,y+1,12,y,0,y+1]);
        }
    },
    eclipse(c,p,mask,side) {
        const x=mask&1?0:3, end=mask&2?32:29;
        shape(c,p[0],[x,5,10,2,26,4,end,6,end,15,8,17,x,14]);
        shape(c,p[2],[x,7,9,7,12,4,23,7,end,7,end,13,18,13,14,15,8,13,x,13]);
        c.fillStyle=p[3];c.fillRect(x,9,end-x,2);
        c.fillRect(side?23:9,3,2,4);
    },
    kiln(c,p,mask,side) {
        if(side) {c.translate(32,0);c.scale(-1,1);}
        shape(c,p[2],[2,11,8,6,13,9,18,3,18,7,25,5,22,10,31,8,22,14,16,12,8,14]);
        shape(c,p[3],[3,11,13,10,16,7,16,10,26,8,19,12,10,12]);
    }
};
surfaces.thorn=surfaces.blood;
surfaces.honey=surfaces.kiln;
surfaces.rot=surfaces.ebb;

// Continuous ground for sun and sea. Outline only the perimeter of a simultaneous hit.
function fieldBed(c,mask,side,water) {
    const ink=water ? media.ebb : media.eclipse;
    c.fillStyle=water ? '#034f70a8' : '#8c3628af';
    c.fillRect(0,0,32,18);
    c.fillStyle=ink[2];
    if (!(mask&1)) c.fillRect(0,0,1,18);
    if (!(mask&2)) c.fillRect(31,0,1,18);
    if (!(mask&4)) c.fillRect(0,0,32,1);
    if (!(mask&8)) c.fillRect(0,17,32,1);
    c.fillStyle=ink[3];
    if (side) {c.translate(32,0);c.scale(-1,1);}
    if (water) {
        c.fillRect(4,7,8,1);c.fillRect(11,6,3,1);c.fillRect(20,12,4,1);
    } else {
        c.fillRect(8,6,1,3);c.fillRect(20,13,1,1);
        shape(c,'#ff943068',[1,18,13,8,12,11,24,0,17,10,18,9,6,18]);
    }
}

const stamps=new Map();
export function strikeStamp(canvas,material,mask,side) {
    const key=material+(mask*2+side);
    if(stamps.has(key))return stamps.get(key);
    const stamp=canvas.ownerDocument.createElement('canvas');
    stamp.width=32;stamp.height=18;
    const c=stamp.getContext('2d'), p=media[material];
    if (material==='noon' || material==='tide') fieldBed(c,mask,side,material==='tide');
    else {
        strikeBed(c,p,mask);
        surfaces[material](c,p,mask,side);
    }
    stamps.set(key,stamp);
    return stamp;
}

// Each animation is registered to the striking tile. Tall strokes stay narrow at the foot.
const contacts={
    kiln(c,p,h) {
        shape(c,p[1],[-14,0,-8,-h*.7,-5,-h*.4,4,-h,6,-h*.4,13,-h*.6,10,0]);
        shape(c,p[2],[-10,0,1,-h*.82,2,-h*.28,9,-h*.4,7,0]);
        shape(c,p[3],[-5,0,1,-h*.43,4,0]);
    },
    blood(c,p,h) {
        shape(c,p[0],[-9,0,-5,-h*.36,-11,-h*.69,-3,-h*.5,7,-h,3,-h*.4,8,0]);
        shape(c,p[2],[-6,0,-2,-h*.5,7,-h,0,-h*.33,3,0]);
        shape(c,p[3],[1,-h*.62,7,-h,3,-h*.54]);
    },
    ebb(c,p,h) {
        shape(c,p[1],[-16,2,-8,-h*.6,3,-h,11,-h*.9,5,-h*.65,16,-h*.15,16,3]);
        shape(c,p[2],[-16,2,3,-h,10,-h*.8,4,-h*.52,15,-2,2,-5]);
        shape(c,p[3],[-12,-h*.34,0,-h,8,-h,13,-h*.7,4,-h*.81]);
    },
    eclipse(c,p,h) {
        c.fillStyle=p[2];c.fillRect(-11,-h,22,h);
        shape(c,p[0],[-9,0,-7,-h*.57,-1,-h,7,-h*.65,9,0]);
        shape(c,p[3],[-6,0,0,-h*.75,2,0]);
    },
    moon(c,p,h) {
        c.save();c.translate(-16,-h*.44);c.scale(1,1.45);surfaces.moon(c,p);c.restore();
    },
    mirror(c,p,h) {
        shape(c,p[2],[-8,0,9,-h,3,-h*.21,7,-h*.3,2,0]);
        shape(c,p[3],[-6,0,9,-h,-2,-h*.4]);
    },
    thread(c,p,h) {
        for(const y of [-h,-h*.5,-2]){
            c.fillStyle=p[2];c.fillRect(-16,y,32,2);
            c.fillStyle=p[3];c.fillRect(-15,y,30,1);
        }
    },
    storm(c,p,h) {
        shape(c,p[2],[-8,0,5,-h*.45,-6,-h*.42,1,-h,11,-h,1,-h*.53,12,-h*.57,4,0]);
        shape(c,p[3],[-3,0,8,-h*.52,-3,-h*.47,6,-h,0,-h*.55,10,-h*.56,1,0]);
    }
};
contacts.thorn=contacts.blood;
contacts.honey=contacts.kiln;
contacts.rot=contacts.ebb;

const reach={storm:58,thread:15,moon:61,ebb:22,rot:19,eclipse:49};
const bursts=new Map();
function burst(canvas,kind,tick) {
    const key=kind+tick;
    if(bursts.has(key))return bursts.get(key);
    const stamp=canvas.ownerDocument.createElement('canvas');
    stamp.width=32;stamp.height=72;
    const c=stamp.getContext('2d'),p=media[kind];
    c.translate(16,65);
    const h=(reach[kind]||34)*[.34,1,.96,.78,.57,.39,.22][tick];
    shape(c,p[2],[-16,0,-6,-4,13,-3,16,1,2,4,-10,3]);
    shape(c,p[3],[-14,0,1,-2,14,0,2,2]);
    contacts[kind](c,p,h);
    c.fillStyle=p[3];
    for(let i=0;i<4;i++){
        const y=(tick+1)*(2+i%3);
        c.fillRect((i%2?-1:1)*(6+(i+tick)%9),-y-4*i,2,2);
    }
    bursts.set(key,stamp);
    return stamp;
}

export function strikeContact(ctx,entry,p,now) {
    const {move,source}=entry;
    if(move.cutAt || source.hp<=0)return;
    const material=strikeMaterial(source,move.family);
    const w=Math.round(p.tileW), h=Math.round(w*72/32);
    ctx.save();ctx.imageSmoothingEnabled=false;
    for(const stage of move.stages) {
        const age=now-move.releasedAt-stage.ms;
        if(age<0 || age>=315)continue;
        const tick=Math.floor(age/45);
        const art=burst(ctx.canvas,material,tick);
        ctx.globalAlpha=[1,1,.98,.89,.74,.51,.27][tick];
        for(const cell of stage.cells) {
            const at=p.cellToScreen(cell.gx,cell.gy);
            ctx.drawImage(art,Math.round(at.x-w/2),Math.round(at.y-h*65/72),w,h);
        }
    }
    ctx.restore();
}
