import { paintGlow } from './fx-particles.mjs';

// One 25-dot silhouette per interactive relic. Each row holds the left half through the centre.
// Shared brass trim, deep ink and coloured enamel. Bright pixels pulse without resampling the sprite.
const silhouettes={
    mirror:[
        '............k',
        '...........kw',
        '..........kgb',
        '.......kkkbbg',
        '.....kkwgbbwg',
        '....kggbmkkkm',
        '....kbmkLHHHH',
        '...kgbkLHHwHP',
        '...kbkLHwwHPD',
        '..kgbkHwwHPDD',
        '..kbmkHwHPDDP',
        '.kkbmkHHPDDPL',
        'kwkbbkHPDDDLP',
        'kgkkmkHPDDPLw',
        'kbkgbkHPDPLwL',
        'kmkbbkDPPLwLP',
        'kmbkgbkPLwLPD',
        '.kbkgbmkPLPDH',
        '.kbkkgbmkkkHH',
        '.kbkmkggbbmkk',
        '.kbk.kmmbggbb',
        '.kbk..kkkmmkb',
        'kgbbk...kgggb',
        'kmmmk..kbbbbm',
        'kkkkkkkkkkkkk'
    ],
    forge:[
        '.........k...',
        '.........kL..',
        '........kLk.D',
        '.....k..kHL.D',
        '.....kL.kLHPP',
        '....kHPkLHPHL',
        '..k.kLPLHPLHw',
        '..kPLHHLPLHww',
        '...PLPLHHLwww',
        '.kkkkLHLHwwww',
        'kwgggkkkkkkkk',
        'kbgwwgggggggg',
        '.kmbbbbbgmmgb',
        '.kmkkmmkkHHkk',
        '..kgbkggkHHkg',
        '..kmbkbbkLLkb',
        '...kmkmmkPPkm',
        '...kgbkkgkkgb',
        '....kmbbbggbb',
        '....kmmkkmmkk',
        '...kgmk..kggb',
        '..kggbk.kbbmm',
        '.kbbbbkkmmkkk',
        '.kmmmkkk.....'
    ],
    bell:[
        '...........kk',
        '..........kgw',
        '..........kbk',
        '.......kkkbbg',
        '...kkkkgwwggg',
        '..kwwggbbmmmb',
        '..kbmmmmkkkbk',
        '...kkgbk.kgbg',
        '....kmbkkggbb',
        '....kbkkwgkkk',
        '....kbkgkggwg',
        '....kbkbkgbbm',
        '....kbkkbgmbm',
        '....kbkkbgmbk',
        '....kbkgbgmkP',
        '....kbkbgmkPL',
        '....kkgbbggkw',
        '....kkmbbbgkk',
        '....kbkkkkkkb',
        '....kbk......',
        '....kbk......',
        '...kgmbk.....',
        '..kggbbk.....',
        '.kbbbmmmk....',
        '.kkkkkkkk....'
    ]
};
const ink={k:'#21151c',m:'#573033',b:'#985a32',g:'#e7a24a',w:'#ffedb1'};
const enamel={
    mirror:{D:'#153249',P:'#246579',L:'#50c9d0',H:'#c5fffc'},
    forge:{D:'#9c352c',P:'#d24927',L:'#ff862c',H:'#ffd35b'},
    bell:{P:'#66458c',L:'#b697f2',H:'#f7dbff'}
};
const dots={};

function pixelRuns(kind) {
    if(dots[kind])return dots[kind];
    const colors={...ink,...enamel[kind]},rows=silhouettes[kind];
    const runs=[];
    rows.forEach((half,y)=>{
        const line=half+half.slice(0,12).split('').reverse().join('');
        for(const m of line.matchAll(/([a-zA-Z])\1*/g))
            runs.push([m.index-12,y-rows.length,m[0].length,colors[m[1]],m[1]==='H']);
    });
    dots[kind]=runs;
    return runs;
}

function gleam(ctx,kind,unit,now) {
    const c=enamel[kind];
    ctx.fillStyle=c.H;
    for(let i=0;i<3;i++) {
        const t=(now/1400+i*.333)%1;
        ctx.globalAlpha=.82*Math.sin(t*Math.PI);
        const x=Math.round(Math.sin(t*6+i*2.1)*5);
        const y=kind==='mirror' ? -10 : -17;
        ctx.fillRect(x*unit,Math.round(y-t*10)*unit,unit,unit*2);
    }
}

// The warning can last through an entire fight. Only a new arrival moves
// the clapper. A restored wave or a 200ms retry is not a new strike.
const bells=new WeakMap();
const swing=[3,3,2,0,-2,-2,-1,0,1,1,0];
function bellFrame(row,now) {
    const count=row.chime?.entered ?? row.wave;
    let state=bells.get(row);
    if(!state) {
        state={count,start:-Infinity};
        bells.set(row,state);
    }
    if(count!==state.count) {
        state.start=now && count>state.count ? now : -Infinity;
        state.count=count;
    }
    return now && now>=state.start ? Math.floor((now-state.start)/46) : Infinity;
}

function clapper(ctx,row,unit,now) {
    const frame=bellFrame(row,now),dx=swing[frame] ?? 0;
    const dot=Math.max(1,Math.round(unit)), x=Math.round(dx*unit);
    const y=Math.round((Math.abs(dx)===3?-5:-3)*unit);
    const top=Math.round(-7*unit);
    ctx.fillStyle=ink.k;
    ctx.fillRect(Math.round(x/2)-dot,top,3*dot,y-top);
    ctx.fillStyle=ink.g;
    ctx.fillRect(Math.round(x/2),top,dot,y-top);
    ctx.fillStyle=enamel.bell.P;
    ctx.fillRect(x-dot,y-dot,3*dot,3*dot);
    ctx.fillStyle=frame<3?enamel.bell.H:enamel.bell.L;
    ctx.fillRect(x-dot,y,3*dot,dot);
    ctx.fillRect(x,y-dot,dot,3*dot);
    ctx.fillStyle=enamel.bell.H;
    ctx.fillRect(x,y,dot,dot);
    if(frame>=7)return;
    const fade=ctx.globalAlpha*(1-frame/7);
    paintGlow(ctx,{x,y:top,rx:unit*8,ry:unit*7,colour:enamel.bell.L,alpha:fade*.65});
    ctx.globalAlpha=fade;
    ctx.fillStyle=enamel.bell.H;
    if(frame<3)ctx.fillRect(0,Math.round(-9*unit),4*dot,dot);
    ctx.fillRect(Math.round((10+frame)*unit),Math.round((-9-frame)*unit),dot,dot*2);
    ctx.fillRect(Math.round((12+frame)*unit),Math.round((-8-frame/2)*unit),dot,dot);
}

function stoke(ctx,unit,fill,now) {
    const d=Math.max(1,Math.round(unit)),base=Math.round(-19*unit);
    for(let i=-1;i<=1;i++) {
        const h=Math.round((11-Math.abs(i)*4+Math.sin(now/135+i)*2)*fill);
        const x=Math.round(i*5*unit);
        for(let y=0;y<h;y++) {
            const t=y/h, r=Math.round(2*unit*(1-t));
            const drift=Math.round(t*2*unit*Math.sin(now/170+i+t*3));
            ctx.fillStyle=t>.7 ? enamel.forge.L : enamel.forge.H;
            ctx.fillRect(x+drift-r,base-Math.round(y*unit),r*2+d,d);
            if(t<.55) {
                ctx.fillStyle=ink.w;
                ctx.fillRect(x+drift,base-Math.round(y*unit),d,d);
            }
        }
    }
}

function animateRelic(ctx,row,unit,now,fill) {
    if(row.kind==='forge' && fill)stoke(ctx,unit,fill,now);
    if(row.kind==='bell')clapper(ctx,row,unit,now);
    else if(now)gleam(ctx,row.kind,unit,now);
}

export function drawRelic(ctx,row,at,size,{now,fill}) {
    const unit=size/25,spent=row.phase==='spent';
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    const alpha=ctx.globalAlpha, pulse=.84+.16*Math.sin(now/185);
    for(const [x,y,width,color,hot] of pixelRuns(row.kind)) {
        if(spent && y < -4)continue;
        ctx.globalAlpha=alpha*(hot ? pulse : 1);
        ctx.fillStyle=color;
        const left=Math.round(x*unit), top=Math.round(y*unit);
        ctx.fillRect(left,top,Math.round((x+width)*unit)-left,Math.round((y+1)*unit)-top);
    }
    ctx.globalAlpha=alpha;
    if(!spent)animateRelic(ctx,row,unit,now,fill);
    ctx.restore();
}
