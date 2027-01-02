import { bladePixels } from '../data/held-blade-pixels.mjs';
import { bowPixels, isHeldCrossbow } from '../data/held-bow-pixels.mjs';
import { censerPixels } from '../data/held-censer-pixels.mjs';
import { focusPixels, isHeldStaff } from '../data/held-focus-pixels.mjs';

// The key comes from the same catalog entry as the bag icon. The held art
// has its own upright pixel grid, tang, string and smoke socket.
const iconKey = (url='')=>url.slice(url.lastIndexOf('/')+1,-4);

export function heldShape(stance,url,shape) {
    if (stance==='orb') return isHeldStaff(iconKey(url))?'staff':'orb';
    if (stance==='bow' && isHeldCrossbow(iconKey(url))) return 'launcher';
    return shape==='launcher'?'bow':shape;
}

const metal={K:'#1a1221',W:'#543443',S:'#766274',M:'#b29aaa',L:'#f1dbce',
    C:'#6a3b28',G:'#c58537',Y:'#ffda86',V:'#ad49ae'};
const pigments={
    // Shadow, bevel, local colour, specular highlight.
    slate:['#28212d','#3d414f','#627282','#c5d6d7'],
    steel:['#202239','#424656','#718293','#d9e6eb'],
    silver:['#3d3041','#5f6478','#abb6cb','#fffcf3'],
    iron:['#272233','#434052','#726e75','#cdc5bd'],
    ash:['#271e28','#473644','#7a6464','#cab7a3'],
    ivory:['#493343','#95817b','#dec9ad','#fffbdf'],
    wine:['#47233d','#832653','#ca4074','#fa92ac'],
    blood:['#351524','#711f32','#ae3942','#ff9881'],
    rose:['#4a2049','#994971','#ce7794','#ffe0e0'],
    amber:['#431f21','#884022','#d67829','#ffe598'],
    sun:['#572324','#a65b27','#e99a38','#fff3c5'],
    fire:['#531736','#b33925','#ff7629','#fff197'],
    ice:['#233354','#356592','#79c0e2','#e7fffd'],
    frost:['#2f3157','#51749d','#acd7ed','#ffffff'],
    storm:['#18153c','#273570','#4367b9','#b1e8ff'],
    aqua:['#0c3442','#12606e','#3ac3bd','#c8fff4'],
    jade:['#11262a','#1b4545','#489087','#94edca'],
    moss:['#142121','#24413a','#6d9872','#c4dda2'],
    leaf:['#29302a','#556332','#93a749','#e7ee9a'],
    violet:['#2f1c46','#583379','#9951c3','#f4b3fc'],
    iris:['#2a1e41','#4a3160','#8963a2','#ceb8f4'],
    prism:['#322348','#7b4b93','#b18fd6','#a4f4ff'],
    rift:['#160e28','#3e245d','#724797','#bc8cfc'],
    void:['#100920','#2e1746','#593176','#d0a4ff'],
    night:['#100e1b','#201e31','#433956','#aaa6ce']
};

function pattern(stance,key) {
    if (stance==='bow') return bowPixels(key);
    if (stance==='censer') return censerPixels(key);
    if (stance==='orb' || stance==='flask') return focusPixels(stance,key);
    return bladePixels(stance,key);
}

function paintRow(ctx,ink,row,x,y) {
    for (const glyph of row) {
        if (glyph!=='.') {
            ctx.fillStyle=ink[glyph];
            ctx.fillRect(x,y,1,1);
        }
        x++;
    }
}

function raster(doc,art) {
    const [D,B,R,P]=pigments[art.palette];
    const ink={...metal,D,B,R,P};
    const source=doc.createElement('canvas');
    source.width=Math.max(...art.rows.map(row=>row.length));
    source.height=art.rows.length;
    const ctx=source.getContext('2d');
    art.rows.forEach((row,y)=>{
        const x=art.left?0:Math.floor((source.width-row.length)/2);
        paintRow(ctx,ink,row,x,y);
    });
    return source;
}

export function equippedArt(doc,url,stance) {
    const art=pattern(stance,iconKey(url));
    if (!art) return null;
    const source=raster(doc,art);
    const {width,height}=source;
    const grip=[art.gripX??width/2,art.gripY??height-2.5];
    const angle=art.tilt || ['greatsword','sword','censer'].includes(stance)?Math.PI/2:0;
    // One weapon motion unit is four screen pixels. Flasks use a half-size unit.
    const scale=art.pitch/(stance==='flask'?2:4);
    return {source,url,grip,angle,scale,size:height*scale,string:!!art.string,bowstring:!!art.string,
        chain:!!art.chain,shaftEnd:(height-grip[1])*scale,head:art.smoke?[width/2,art.smoke]:undefined};
}

// Only the string bends. The limbs, notches and grip remain on their native grid.
function drawString(ctx,height,pull) {
    const mid=(height-1)/2;
    ctx.fillStyle='#a58c79';
    for (let y=1;y<height-1;y++) {
        const x=Math.round(-pull*3*(1-Math.abs(y-mid)/mid));
        ctx.fillRect(x,y,1,1);
    }
}

export function drawEquippedArt(ctx,{icon,pose,dot}) {
    ctx.save();
    ctx.translate(Math.round(pose.x),Math.round(pose.y));
    ctx.rotate(pose.angle+icon.angle);
    ctx.scale(dot*icon.scale,dot*icon.scale);
    ctx.translate(-icon.grip[0],-icon.grip[1]);
    ctx.imageSmoothingEnabled=false;
    if (icon.string) drawString(ctx,icon.source.height,pose.stringPull);
    ctx.drawImage(icon.source,0,0);
    ctx.restore();
}

export function drawEquippedGlow(ctx,{pose,dot,icon}) {
    const radius=icon.size*dot*.8;
    const x=pose.x+Math.cos(pose.angle)*radius*.23, y=pose.y+Math.sin(pose.angle)*radius*.23;
    ctx.save();
    ctx.globalAlpha*=pose.glow*.7;
    const light=ctx.createRadialGradient(x,y,0,x,y,radius);
    light.addColorStop(0,'#fff9ef');
    light.addColorStop(1,'rgba(202,178,255,0)');
    ctx.fillStyle=light;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    ctx.restore();
}
