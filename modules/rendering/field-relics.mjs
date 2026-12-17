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
        '....kbk....kg',
        '....kbk....km',
        '...kgmbk....L',
        '..kggbbk...PH',
        '.kbbbmmmk...L',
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
        const x=kind==='bell' ? 0 : Math.round(Math.sin(t*6+i*2.1)*5);
        const y=kind==='bell' ? -4 : kind==='mirror' ? -10 : -17;
        ctx.fillRect(x*unit,Math.round(y-t*10)*unit,unit,unit*2);
    }
}

export function drawRelic(ctx,row,at,size,now) {
    const unit=size/25,spent=row.phase==='spent';
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    if (row.chime) {
        const t=(now%920)/920;
        ctx.save();
        ctx.globalAlpha=.85*(1-t);
        ctx.strokeStyle=enamel.bell.H;
        ctx.lineWidth=unit;
        ctx.beginPath();
        ctx.ellipse(0,-unit*2,unit*(8+31*t),unit*(3+11*t),0,0,2*Math.PI);
        ctx.stroke();
        ctx.restore();
    }
    const alpha=ctx.globalAlpha, pulse=.84+.16*Math.sin(now/185);
    for(const [x,y,width,color,hot] of pixelRuns(row.kind)) {
        if(spent && y < -4)continue;
        ctx.globalAlpha=alpha*(hot ? pulse : 1);
        ctx.fillStyle=color;
        const left=Math.round(x*unit), top=Math.round(y*unit);
        ctx.fillRect(left,top,Math.round((x+width)*unit)-left,Math.round((y+1)*unit)-top);
    }
    if(!spent)gleam(ctx,row.kind,unit,now);
    ctx.restore();
}
