// Tiny immutable pixel stamps. All animation is positioned by the combat projection.
const cache=new Map();
const iron='#1c1428', shade='#432641', brass='#b36229', gold='#ffb339', edge='#fff3ae';
const steel='#75739c', silver='#dedfff', light='#fcffff';

function facet(c,fill,path) {
    c.fillStyle=fill;
    c.beginPath();
    c.moveTo(path[0],path[1]);
    for (let i=2;i<path.length;i+=2) c.lineTo(path[i],path[i+1]);
    c.closePath(); c.fill();
}

function gem(c,x,y,r,color) {
    facet(c,color,[x,y-r*1.6,x+r,y,x,y+r*1.6,x-r,y]);
}

function cut(c,x,y,w,...style) {
    const [h,fill]=style;
    c.fillStyle=fill;c.fillRect(x,y,w,h);
}

function hammer(c) {
    // Gilt poll, flared cheek and the white-hot central nail.
    cut(c,-4,-63,8,52,iron);
    cut(c,-3,-62,4,48,brass);
    cut(c,-3,-62,1,46,edge);
    for (let y=-56;y<-27;y+=7) cut(c,-3,y,6,2,shade);
    cut(c,-6,-62,12,4,gold);
    facet(c,iron,[-21,-25,-15,-29,15,-29,21,-25,19,-4,15,0,-15,0,-19,-4]);
    facet(c,brass,[-19,-24,-14,-27,14,-27,19,-24,16,-4,-16,-4]);
    facet(c,shade,[-15,-23,-10,-25,11,-25,15,-23,12,-8,-12,-8]);
    for (const s of [-1,1]) {
        c.save(); c.scale(s,1);
        facet(c,gold,[15,-26,19,-24,17,-6,13,-6]);
        cut(c,15,-23,2,12,edge);
        facet(c,brass,[6,-21,13,-21,10,-18,11,-11,7,-15]);
        c.restore();
    }
    cut(c,-16,-6,32,4,gold);cut(c,-15,-4,30,2,edge);
    gem(c,0,-17,9,iron);gem(c,0,-17,7,gold);gem(c,0,-17,5,'#ef531a');gem(c,0,-17,3,edge);
}

function lance(c) {
    cut(c,-2,-40,4,40,iron);
    cut(c,-1,-40,1,38,silver);
    cut(c,0,-38,1,35,'#7460c0');
    for (const y of [-38,-31,-11,-8]) cut(c,-2,y,4,2,gold);
    facet(c,iron,[0,-64,6,-45,4,-40,10,-44,5,-35,0,-33,-6,-35,-10,-44,-4,-40,-6,-45]);
    facet(c,steel,[0,-62,4,-44,0,-37,-4,-44]);
    facet(c,light,[0,-62,0,-38,-4,-44]);
    facet(c,silver,[-8,-41,0,-36,8,-41,4,-36,0,-35,-4,-36]);
    gem(c,0,-39,3,gold);gem(c,0,-39,2,light);
    facet(c,'#735dd4',[1,-33,8,-33,15,-37,20,-36,12,-33,16,-31,8,-29,1,-31]);
    cut(c,2,-33,7,1,silver);
}

function spire(c) {
    facet(c,iron,[0,-46,10,-32,8,-9,13,-6,13,-1,0,1,-13,-1,-13,-6,-8,-9,-10,-32]);
    facet(c,brass,[0,-44,8,-32,5,-11,-5,-11,-8,-32]);
    facet(c,edge,[0,-44,0,-28,-8,-32]);
    facet(c,shade,[-6,-30,0,-27,6,-30,4,-9,-4,-9]);
    gem(c,0,-23,4,gold);gem(c,0,-23,2,iron);
    cut(c,-9,-9,18,2,brass);cut(c,-11,-5,22,1,gold);
}

function corona(c) {
    c.translate(0,-31);
    for(let i=0;i<16;i++) {
        c.rotate(Math.PI/8);
        facet(c,brass,[-4,-20,0,-30,2,-21]);
        facet(c,gold,[-3,-20,0,-28,0,-21]);
    }
    for (const [i,ink] of [brass,gold,edge,iron,shade,iron].entries()) {
        c.beginPath();c.arc(0,0,22-i*.95,0,Math.PI*2);
        c.fillStyle=ink;c.fill();
    }
    facet(c,'#f88729',[-15,-4,-4,-2,0,-9,3,-2,15,-4,3,1,0,11,-3,1]);
    gem(c,0,0,3,edge);
}

function antlers(c) {
    for (const s of [-1,1]) {
        c.save();c.scale(s,1);
        facet(c,'#64132f',[1,0,4,-12,16,-20,10,-37,19,-28,18,-47,24,-25,31,-41,27,-16,12,-10]);
        facet(c,'#fe445d',[3,-3,7,-11,19,-19,15,-29,21,-24,20,-39,23,-20,29,-34,25,-18,11,-9]);
        facet(c,'#ffd9a2',[7,-9,22,-19,28,-30,24,-17]);
        c.restore();
    }
}

function crest(c) {
    facet(c,'#0b3868',[-16,0,-16,-9,-8,-14,-1,-26,9,-30,14,-25,12,-20,7,-22,4,-14,16,-9,16,0]);
    facet(c,'#088fac',[-16,-1,-16,-10,-7,-14,1,-26,10,-28,12,-24,5,-23,0,-12,16,-10,16,-2]);
    facet(c,'#4fe2eb',[-16,-4,-16,-11,-8,-14,0,-27,9,-31,14,-26,14,-21,9,-24,5,-23,-5,-10]);
    facet(c,'#e9ffff',[-16,-9,-16,-12,-10,-12,-1,-27,7,-32,12,-30,14,-23,9,-27,4,-26,-7,-11]);
    facet(c,'#adffff',[-16,-2,-7,-5,0,-9,12,-12,16,-12,16,-9,6,-8,-6,-3]);
    for (let i=0;i<6;i++) cut(c,-12+i*5,-15-i*2-(i%3)*5,2,2,light);
}

const stamps={hammer,lance,spire,corona,antlers,crest};
function stamp(canvas,key) {
    if (!cache.has(key)) {
        const art=canvas.ownerDocument.createElement('canvas');
        art.width=64;art.height=68;
        const pen=art.getContext('2d');
        pen.translate(32,65);
        stamps[key](pen);
        cache.set(key,art);
    }
    return cache.get(key);
}

export function relic(ctx,key,at,unit) {
    ctx.drawImage(stamp(ctx.canvas,key),Math.round(at.x-32*unit),Math.round(at.y-65*unit),
        Math.round(64*unit),Math.round(68*unit));
}
