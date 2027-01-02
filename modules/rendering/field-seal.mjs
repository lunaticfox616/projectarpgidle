import { encounterRewards } from '../data/encounter-profiles.mjs';
import { paintGlow } from './fx-particles.mjs';

// One cut per prefix (left) and reward (right). These are the actual effect
// and reward ids, never localized names or re-decoded save numbers.
const cuts = {
    regrowth:['..#..','..#..','....#','##.##','..##.','..#..','..#..'],
    bait:  ['#...#','.#.##','..##.','#.#..','.#.#.','..#..','..#..'],
    ward:  ['..#..','.###.','##.##','#...#','#.#.#','.#.#.','..#..'],
    hoard: ['.###.','#...#','#...#','.###.','..#..','..##.','..#..'],
    brood: ['..#..','.###.','.#.#.','#...#','#.#.#','#...#','.###.'],
    moult: ['#...#','.#.#.','..#..','#...#','.#.#.','..#..','..#..'],
    aim:   ['..#..','.###.','.#.#.','#.#.#','.#.#.','.###.','..#..'],
    pincer:['#...#','#...#','.#.#.','..#..','.#.#.','#...#','#...#'],
    twin:  ['.#.#.','#.#.#','#.#.#','#.#.#','#.#.#','#.#.#','.#.#.'],
    glass: ['...##','..##.','.##..','#####','..##.','.##..','##...'],
    smith: ['##.##','#####','.###.','..#..','..#..','.###.','#####'],
    heat:  ['..#..','..##.','.#.#.','##..#','#.#.#','#.###','.###.'],
    dirge: ['..#..','.###.','.#.#.','#...#','#####','.....','..#..'],
    toll:  ['#####','.#.#.','..#..','..#..','.#.#.','.###.','#####'],
    vault: ['..#..','#.#.#','#.#.#','#####','.###.','.....','.###.'],
    mint:  ['.###.','#...#','#.#.#','#.#.#','#.#.#','#...#','.###.'],
    shell: ['..#..','.#.#.','#####','#.#.#','#.#.#','.#.#.','..#..'],
    silk:  ['#####','.#.#.','..#..','.###.','..#..','.#.#.','#####'],
    hunt:  ['#...#','#.#.#','.#.#.','..#..','..#..','.###.','..#..'],
    blades:['....#','...##','..##.','#.##.','.##..','.#.#.','#....'],
    prism: ['..#..','.#.#.','#...#','#####','.#.#.','.#.#.','..#..'],
    ash:   ['..#..','.#.#.','..#..','.....','.###.','..#..','#####'],
    echo:  ['..#..','.#.#.','#...#','#.#.#','#.#.#','.#.#.','.##..'],
    knot:  ['..#..','.#.#.','#.#.#','.#.#.','#.#.#','.#.#.','..#..']
};
const rewardCuts = new Map(Object.entries(encounterRewards).map(([id,reward])=>[reward,id]));
const colours = {
    gear:     ['#14202c','#dcffff'],
    currency: ['#2a1919','#fff3c4'],
    treasure: ['#21172e','#fff0ff'],
    unique:   ['#2c1219','#fff0ad']
};
const stamps = new Map();

// Two open sprays of World Tree leaves frame a unique, which has no affixes.
const sprig = [
    '........#',
    '.......##',
    '......###',
    '......##.',
    '..#..#...',
    '..##.#...',
    '...##..##',
    '....####.',
    '....#....',
    '.#.#..##.',
    '.###.##..',
    '..####...',
    '..#......',
    '.#.......',
    '#........'
];

function stamp(ctx,id,cut,metal) {
    const key=id+'/'+cut;
    if(stamps.has(key))return stamps.get(key);
    const leaf=cut==='sprig', rows=leaf?sprig:cuts[cut], dot=leaf?1:2;
    const w=rows[0].length*dot+2,h=rows.length*dot+2;
    const tile=ctx.canvas.ownerDocument?.createElement('canvas') ?? new globalThis.OffscreenCanvas(w,h);
    tile.width=w;tile.height=h;
    const c=tile.getContext('2d'),[ink,highlight]=colours[id];
    for(const border of [1,0]) {
        rows.forEach((row,y)=>{
            c.fillStyle=border?ink:y<2?highlight:metal;
            for(let x=0;x<row.length;x++)if(row[x]==='#'){
                c.fillRect(x*dot+1-border,y*dot+1-border,dot+2*border,dot+2*border);
            }
        });
    }
    stamps.set(key,tile);
    return tile;
}

export function drawFieldSeal(ctx,at,r,roll,time) {
    const id=roll.unique?'unique':roll.base.id;
    const dx=Math.max(24,Math.round(r*.76)),colour=roll.base.color;
    ctx.save();
    ctx.translate(Math.round(at.x),Math.round(at.y));
    ctx.imageSmoothingEnabled=false;
    // A low reflection, below the sprite. No orbit or scan across the floor.
    const alpha=ctx.globalAlpha;
    paintGlow(ctx,{x:0,y:1,rx:dx*1.36,ry:dx*.38,colour,alpha:alpha*(.34+.05*Math.sin(time/640))});
    ctx.globalAlpha=alpha;
    if(roll.unique) {
        const leaf=stamp(ctx,id,'sprig',colour);
        ctx.drawImage(leaf,dx-8,-14);
        ctx.scale(-1,1);
        ctx.drawImage(leaf,dx-8,-14);
    } else {
        const left=Object.hasOwn(cuts,roll.effects[0])?roll.effects[0]:'knot';
        const right=rewardCuts.get(roll.suffix) ?? 'knot';
        if (roll.effects.length) ctx.drawImage(stamp(ctx,id,left,colour),-dx-6,-14);
        if (roll.suffix) ctx.drawImage(stamp(ctx,id,right,colour),dx-6,-14);
    }
    ctx.restore();
}
