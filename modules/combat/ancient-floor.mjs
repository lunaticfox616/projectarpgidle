import { motionSameCell } from './exploration-motion-cells.mjs';
import { bossRollShare } from './boss-special-plan.mjs';
import { moveCellOf as point } from './boss-move-geometry.mjs';
import { empoweredAtlasBoss } from '../common/atlas-hunt.mjs';

const near = (a,b) => Math.abs(a.gx-b.gx)+Math.abs(a.gy-b.gy);
const has = (cells,p) => cells.some(c=>motionSameCell(c,p));
const group = (ms,cells,share=1) => ({ms,cells,share});
const keep = (cells,p,n) => [...cells.filter(c=>!motionSameCell(c,p)),point(p)].slice(-n);

function original(area, gap) {
    const groups = [];
    for (const cell of area.cells) (groups[cell.beat-1] ??= []).push(cell);
    return groups.filter(g=>g?.length).map((cells,i)=>group(450+i*gap,cells));
}

function hammer(c) {
    const {floor,a,area,old}=c, target=area.center;
    const previous=old.marks || [];
    const wide=a.variant===1;
    a.marks=wide ? [target] : keep(previous,target,3);
    if (!wide && a.marks.length<=previous.length) {
        const extra=floor.find(p=>near(p,target)===2 && !has(a.marks,p));
        if (extra) a.marks=keep(a.marks,extra,3);
    }
    const hits=a.variant===0 ? original(area,390) : [
        group(480,floor.filter(p=>near(p,target)<=1)),
        group(820,floor.filter(p=>Math.abs(p.x)===Math.abs(p.y) && Math.abs(p.x)>=2 && Math.abs(p.x)<=3),.7)
    ];
    if (previous.length) {
        const flares=floor.filter(p=>previous.some(m=>near(p,m)<=Number(wide || c.empowered)));
        hits.push(group(hits.at(-1).ms+(a.phase===2 ? 380 : 540),flares,.62));
    }
    return hits;
}

function herd(c) {
    const {floor,a,area,old,env,enemy}=c;
    a.pack=a.variant===0;
    a.power=a.variant===2 ? 0 : old.power || 0;
    if (a.pack) {
        const places=floor.filter(p=>near(p,enemy)>=2 && near(p,enemy)<=3 && near(p,area.center)>1);
        places.sort((p,q)=>p.gx-q.gx || p.gy-q.gy);
        a.marks=[places[0],places.at(-1),places[places.length>>1]].slice(0,a.phase || c.empowered ? 3 : 2).filter(Boolean).map(point);
        return original(area,290);
    }
    if (a.variant===1) {
        const adds=env.owner.enemies.filter(e=>e.bloodHost===enemy.id && e.hp>0);
        const lines=adds.flatMap(p=>env.deps.gridLineCells(p.gx,p.gy,enemy.gx,enemy.gy,14));
        return [group(500,floor.filter(p=>has(lines,p) || !near(p,area.center))),
            group(1040,floor.filter(p=>near(p,enemy)===2),.72)];
    }
    a.strength=old.power || 0;
    const prongs=floor.filter(p=>Math.abs(p.x)===Math.abs(p.y) && Math.abs(p.y)<=2+a.strength);
    const hits=[group(400,prongs),group(950,floor.filter(p=>Math.abs(p.x)===1+a.strength && Math.abs(p.y)<=2),.74)];
    if (a.phase===2 || c.empowered) hits.push(group(1460,floor.filter(p=>near(p,area.center)===2),.55));
    return hits;
}

function solar(c) {
    const {floor,a,area,free,side}=c;
    if (!a.variant) return original(area,580);
    // Cast columns from the back of the room. The closest free tile is in shade, even against an edge.
    const refuge=free.find(p=>p.x===side) || free[0];
    const centers=refuge ? [refuge] : [];
    const far=floor.find(p=>p.x===-side*3 && p.y===0);
    if (far && !(c.empowered && a.variant===2)) centers.push(far);
    a.shade=floor.filter(p=>centers.some(q=>q.x===p.x && p.y>=q.y && p.y<=q.y+2)).map(point);
    a.marks=centers.map(p=>point(floor.find(q=>q.x===p.x && q.y===p.y-1) || p));
    const light=floor.filter(p=>Math.abs(p.x)<=4 && Math.abs(p.y)<=3 && !has(a.shade,p));
    const hits=[group(620,light)];
    if (a.variant===2) hits.push(group(1550,light,.5));
    return hits;
}

function surge(c) {
    const {a,floor,area,old,enemy,free,side}=c;
    const direction=Math.sign(area.center.gy-enemy.gy) || 1;
    const tide=a.variant===1 ? -1 : 1;
    a.dy=direction*tide;
    a.level=a.variant===2 ? 0 : Math.max(0,Math.min(2,(old.level || 0)+tide));
    const reach=(a.variant===2 ? 4 : 2+a.level) + Number(c.empowered);
    const channel=free.find(p=>p.x===side) || free.find(p=>p.x!==0);
    const rows=floor.filter(p=>Math.abs(p.x)<=reach && Math.abs(p.y)<=2 && p.x!==channel?.x);
    const order=c.empowered && a.variant===2 ? [-2,2,-1,1,0] : [-2,-1,0,1,2];
    return order.map((n,i)=>group(360+i*270,rows.filter(p=>p.y===n*a.dy),.86));
}

// A third stake off the first axis gives the cage three distinct edges, even against a stationary hero.
function stakeScore(p,marks,sign) {
    const [a,b]=marks;
    const area=b ? Math.abs((b.gx-a.gx)*(p.gy-a.gy)-(b.gy-a.gy)*(p.gx-a.gx)) : 0;
    return area+Math.min(...marks.map(q=>near(p,q)))+sign*p.x*.7-Math.abs(p.y+2);
}

function stakeCount(c) {
    return c.a.variant===2 || (c.empowered && c.a.variant===1) ? 3 : 2;
}

function spears(c) {
    const {env,a,old,area,floor,side}=c;
    const marks=keep((old.marks || []).filter(m=>has(floor,m)),area.center,2);
    const count=stakeCount(c);
    while (marks.length<count) {
        const spots=floor.filter(p=>near(area.center,p)>=3 && near(area.center,p)<=5 && !has(marks,p));
        if (!spots.length) break;
        const sign=marks.length===1 ? side : -side;
        spots.sort((p,q)=>stakeScore(q,marks,sign)-stakeScore(p,marks,sign));
        marks.push(point(spots[0]));
    }
    a.spears=marks;
    a.marks=a.variant ? [area.center] : marks;
    if (!a.variant) return [group(430,floor.filter(p=>has(marks,p) || (p.y===0 && Math.abs(p.x)<=1)))];
    const pairs=marks.slice(1).map((b,i)=>[marks[i],b]);
    if (a.variant===2 && marks.length>=3) pairs.push([marks.at(-1),marks[0]]);
    return pairs.map(([u,v],i)=>{
        const line=[u,...env.deps.gridLineCells(u.gx,u.gy,v.gx,v.gy,16)];
        return group(460+i*450,line.filter(p=>has(floor,p)),i ? .55 : 1);
    });
}

function rewind(c) {
    const {env,a,old,area,enemy,floor}=c;
    const fresh=area.cells.map(point);
    if (!a.variant) {
        a.marks=[point(env.owner.gridPlayer),point(enemy)];
        a.echo=fresh;
        return original(area,250);
    }
    a.origin=old.marks?.length===2 ? old.marks : [point(env.owner.gridPlayer),point(enemy)];
    const past=old.echo?.length ? old.echo : fresh;
    // The rewind itself deals no damage. The first strike arrives well after the forced move.
    const echo=floor.filter(p=>has(past,p));
    const hits=[group(1610,echo.length ? echo : fresh)];
    if (a.variant===2) hits.push(group(2570,fresh,.68));
    else if (c.empowered) hits.push(group(2440,fresh,.45));
    return hits;
}

const floors={kiln:hammer,blood:herd,eclipse:solar,ebb:surge,storm:spears,moon:rewind};

function markStages(groups,free,center) {
    const spare=free.find(p=>groups.every(g=>!has(g.cells,p))) || free[0];
    const hits=[];
    for (const g of groups) {
        const cells=g.cells.filter(p=>!spare || !motionSameCell(spare,p))
            .map(p=>({...point(p),beat:hits.length+1}));
        if (cells.length) hits.push({...g,cells});
    }
    return hits.length ? hits : [group(520,[{...center,beat:1}])];
}

export function ancientFloor(env,enemy,state,area,floor) {
    const blocked=env.deps.getGridBlockedCells(env.owner.gridPlayer);
    const free=floor.filter(p=>Math.abs(p.x)+Math.abs(p.y)===1 && !blocked.has(env.deps.gridCellKey(p.gx,p.gy)));
    const side=bossRollShare(enemy,state.attackNumber,'facing')<.5 ? -1 : 1;
    const a={kind:state.ancient,variant:state.variant,phase:state.phase,marks:[],echo:[],level:0,power:0,pack:false};
    const ctx={env,enemy,area,floor,free,side,a,old:enemy.ancientField || {},empowered:empoweredAtlasBoss(env.owner)};
    const groups=floors[a.kind](ctx);
    const stages=markStages(groups,free,area.center);
    if (a.shade || a.kind==='ebb') for (const stage of stages) stage.surface=a.shade ? 'noon' : 'tide';
    const unique=new Map();
    for (const cell of stages.flatMap(s=>s.cells)) {
        const key=env.deps.gridCellKey(cell.gx,cell.gy);
        if (!unique.has(key)) unique.set(key,cell);
    }
    if (a.echo.length) a.echo=[...unique.values()].map(point);
    return {...area, cells:[...unique.values()], response:{kind:a.kind}, ancient:{...a,stages}};
}

// Only a released cast can consume a transition. Never persist stages, attacks or unit references.
export function rememberAncient(enemy,plan) {
    const a=plan.move?.ancient;
    if (!a) return;
    const {phase,variant,marks,echo,level,power,pack}=a;
    plan.move.before=enemy.ancientField;
    enemy.ancientField={attack:plan.attackNumber,phase,variant,marks,echo,level,power,pack};
}
