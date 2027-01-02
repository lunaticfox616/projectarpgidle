import { heldShape } from './held-equipment-art.mjs';

// Classic sheets include hands, shafts, strings and weapons in the same layer.
// Only the authored material colours are interchangeable. Keep the hand and outline intact.
const materials = {
    wanderer:{greatsword:'6c6969 615e5e dad6cb efe9dd',sword:'7a7c7d 848789 a3a2a0',bow:'dbb26f',censer:'76685b c18d5d d69750 ae7a4c',flask:'30387b 262b57 3d67b3 647992 4d6288 4c83bd'},
    warrior:{greatsword:'66646f d2cecc 99979e a29da2',sword:'757478 99979e',bow:'a76c50',censer:'b18d5a eee1d8',flask:'477cb4 3e4ca9 4baacf 52c0e9 7293c0 498ec4 6fdeeb 3a89cf'},
    archer:{greatsword:'515354 a1a9ae 798994 bdbfc0 5b5e63 93969e 787779',sword:'6e6f71 7b8890 889096',bow:'886135',censer:'886135',flask:'445e9d 4896c6'},
    occultist:{greatsword:'565a61 6f8c9d 797e7f 404d65 dee5e3 d7dcd8 566371',sword:'535355 d7dee0',bow:'dbb26f',censer:'753f38 a15b4d c09570',flask:'94868c d4f5fe 857472 a5a19f 384254'},
    alchemist:{greatsword:'636467 b0adaa 97a1a0 b2c0c2',sword:'959ca7 b0b2b6',bow:'723f28 935c35 8e5028 864826 824d2f',censer:'aaa6a1 e0dbc9 9e654f',flask:'2f4074 616f79 a04a40 263068 cd633b b7573f 3f3f57 6f7f8c'},
    cleric:{greatsword:'49505e 67727e 66686e 93999e 9ca3a9',sword:'788082 919da4',bow:'915847 b07664',censer:'915847',flask:'495c84 6a8cb3 5e6f84 7291ad 8dabbe 647a96 b4cfd8'}
};

function canvasFor(doc,w,h) {
    const canvas=doc.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    return canvas.getContext('2d',{willReadFrequently:true});
}

function metal(doc,picture) {
    const ctx=canvasFor(doc,32,32);
    ctx.drawImage(picture.source,0,0,32,32);
    const data=ctx.getImageData(0,0,32,32).data;
    let sum=0, r=0, g=0, b=0;
    for (let i=0;i<data.length;i+=4) {
        const high=Math.max(data[i],data[i+1],data[i+2]);
        if (data[i+3]<180 || high<48) continue;
        const weight=high-Math.min(data[i],data[i+1],data[i+2])+12;
        r+=data[i]*weight; g+=data[i+1]*weight; b+=data[i+2]*weight;
        sum+=weight;
    }
    const norm=Math.max(1,140*sum,(r+g+b)/3);
    return [r/norm,g/norm,b/norm];
}

function tint(ctx,clip,art,swatches) {
    const frame=ctx.getImageData(0,0,clip.w,clip.h), data=frame.data;
    const palette=new Set(swatches.split(' ').map(s=>parseInt(s,16)));
    const [red,green,blue]=art.tone;
    for (let i=0;i<data.length;i+=4) {
        if (!data[i+3] || !palette.has(data[i]*65536+data[i+1]*256+data[i+2])) continue;
        const l=(data[i]+data[i+1]+data[i+2])/3;
        data[i]=l*red; data[i+1]=l*green; data[i+2]=l*blue;
    }
    ctx.putImageData(frame,0,0);
}

// On these six sheets the floating orb is the dense cool highlight. Sparse motes
// also travel with the animation, so locate the core by median instead of bounds.
function orbCenter(data,w) {
    const xs=[],ys=[];
    for(let i=0;i<data.length;i+=4) {
        if (data[i+3]>128 && data[i+2]>130 && data[i+2]>data[i]+20 && data[i+1]>=data[i]-10) {
            xs.push((i/4)%w);
            ys.push(Math.floor(i/4/w));
        }
    }
    if (xs.length<44) return null;
    const mid=Math.floor(xs.length/2);
    xs.sort((a,b)=>a-b);
    const x=xs[mid],y=ys[mid];
    if (xs[mid+18]-xs[mid-18]>14 || ys[mid+18]-ys[mid-18]>14) return null;
    return {x,y};
}

function orb(ctx,clip,art,id) {
    const center=orbCenter(ctx.getImageData(0,0,clip.w,clip.h).data,clip.w);
    if (!center) return;
    const radius=id==='archer' || id==='alchemist' || id==='cleric'?7:8;
    ctx.beginPath();
    ctx.arc(center.x+.5,center.y+.5,radius+.4,0,2*Math.PI);
    ctx.fillStyle='#211b2d';
    ctx.fill();
    const r=radius+1;
    ctx.imageSmoothingEnabled=false;
    // For a sceptre, animate its inset gem in the floating orb slot.
    const inset=heldShape('orb',art.url,'orb')==='staff' ? 16 : 0;
    ctx.drawImage(art.source,inset,0,art.width-inset,art.height-inset,center.x-r,center.y-r,r*2+1,r*2+1);
}

// Only cache frames actually shown, owned by the equipped picture. Switching
// weapon releases this cache along with the decoded picture.
export function classicFrame(doc,picture,sheet,pose) {
    if (!picture?.ready || pose.palm) return null;
    const {clip}=pose;
    const [id,stance]=clip.file.split('/');
    const ink=materials[id]?.[stance];
    if (stance!=='orb' && !ink) return null;
    return cachedFrame(doc,picture,sheet,pose,{id,stance,ink});
}

function cachedFrame(doc,picture,sheet,{clip,frame},{id,stance,ink}) {
    const clips=picture.frames??=new WeakMap();
    if (!clips.has(sheet)) clips.set(sheet,[]);
    const cache=clips.get(sheet);
    if (cache[frame]) return cache[frame];
    const ctx=canvasFor(doc,clip.w,clip.h);
    ctx.drawImage(sheet.source,frame*clip.w,0,clip.w,clip.h,0,0,clip.w,clip.h);
    if (stance==='orb') orb(ctx,clip,picture,id);
    else {
        picture.tone??=metal(doc,picture);
        tint(ctx,clip,picture,ink);
    }
    cache[frame]=ctx.canvas;
    return ctx.canvas;
}
