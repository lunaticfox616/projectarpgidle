import { isProgressionBoss } from '../common/boss-role.mjs';
import { strikeStages } from './boss-strikes.mjs';

// One movement per phase. Only the chart's own bosses get these orders, not a borrowed mechanic.
const chartScores = {
    apex_archbishop: [['개방된 화로','out'],['불길의 합창','wings'],['꺼지지 않는 잉걸','out']],
    apex_devourer: [['혈맥의 뿔','fork'],['군집의 맥박','in'],['심재의 고동','fork']],
    pinnacle_underking: [['태초의 용광로','rise'],['검은 해돋이','out']],
    pinnacle_leviathan: [['기억의 밀물','tide'],['태고의 썰물','ebb']],
    pinnacle_sky: [['창백한 낙뢰','fall'],['창공의 경계','border']],
    cosmos_astra: [['은빛 차륜','orbit'],['달의 인력','in']],
    pinnacle_observer: [['시차','orbit'],['거울의 경계','wings'],['관측의 끝','in']],
    apex_compost: [['썩음 번짐','out'],['사도들의 행진','tide'],['밑거름 삼키기','in']]
};

const apostleWaves = {
    apostleRoot: ['fork','wings'],
    apostleHusk: ['out','in'],
    apostleSeed: ['tide','ebb'],
    apostleSap: ['rise','fall']
};

// The silhouette and cadence of each family's released attack. Every strike stays in the previewed area.
const families = {
    forge:['pyre','hymn','blackSun','cinderRain','ashTide'],
    antler:['gnaw','tendril','hunger','prune','graft','thornLash','saplingRush','rootSnare'],
    loom:['weave','echo','memory','rift','amberSeal','vault','sapBurst'],
    comet:['sting','starfall','verdict','decay','swarm','compost','witherBloom']
};
const byMechanic=/* @__PURE__ */ (()=>Object.fromEntries(Object.entries(families).flatMap(([family,ids])=>ids.map(id=>[id,family]))))();
const repeated={rift:['beam','split'],sting:['fan','lane'],vault:['pulse','wave'],starfall:['ring','pulse']};
const firstHit={forge:520,antler:380,loom:660,comet:510};
// Locked areas are replaced on each new cast. Preview and release read the same ordered cells.
const castStages=new WeakMap();

function chartMovement(enemy, phase, plan) {
    if (!isProgressionBoss(enemy)) return;
    const waves = apostleWaves[enemy.atlasApostle];
    if (waves) return [plan.label, waves[plan.castIndex % waves.length]];
    if (!enemy.atlasPhaseCount) return;
    if (enemy.bossLifeId === 'apex_weaver' && plan.mode === 'echo')
        return [plan.label, phase === 1 ? 'wings' : 'in'];
    return chartScores[enemy.bossLifeId || enemy.monsterVisualId]?.[phase];
}

function signatureShape(plan, phase, score) {
    const shapes = repeated[plan.mode];
    if (!shapes) return plan.telegraphKind;
    const offset = score ? plan.castIndex || 0 : 0;
    return shapes[(phase + offset) % shapes.length];
}

function castLabel(enemy,score,plan,translate) {
    if (!score || enemy.atlasApostle || enemy.bossLifeId === 'apex_weaver') return plan.label;
    return translate(score[0]) + (plan.beat ? ', '+translate(plan.beat) : '');
}

export function signaturePreview(enemy,plan,translate) {
    if (!plan?.isSpecial || !byMechanic[plan.mode]) return plan;
    const phase=enemy.atlasPhase || 0;
    const score=chartMovement(enemy, phase, plan);
    const label=castLabel(enemy,score,plan,translate);
    const rewind=enemy.memoryTier >= 2 && plan.castIndex % 2 === 1;
    const pause=enemy.familiarMoves?.includes(plan.mode) ? 450 : 0;
    return {...plan,signature:byMechanic[plan.mode],phase,rewind,label:rewind ? translate('역순')+' / '+label : label,order:score?.[1],
        telegraphKind:signatureShape(plan,phase,score),
        warningMs:Math.max(plan.warningMs,950)+pause,recoveryMs:Math.max(plan.recoveryMs,480)+pause};
}

export const signatureFirstHit = family => firstHit[family];

function distances(source,area,family) {
    const centre=area.center || area.cells[Math.floor(area.cells.length/2)] || source;
    const score={
        forge:cell=>Math.hypot(cell.gx-source.gx,cell.gy-source.gy),
        antler:cell=>-Math.abs(cell.gx-centre.gx),
        loom:cell=>-Math.hypot(cell.gx-centre.gx,cell.gy-centre.gy),
        comet:cell=>cell.gy*3+cell.gx
    }[family];
    return area.cells.map(cell=>({cell,dist:score(cell)})).sort((a,b)=>a.dist-b.dist);
}

// Group ties before dividing into beats. Two sides of a pincer must land simultaneously,
// including near walls, where the footprint can be shorter on just one side.
const ranks = {
    out:(x,y)=>x*x+y*y, in:(x,y)=>-x*x-y*y,
    wings:x=>-Math.abs(x), fork:(x,y)=>-Math.abs(x)+Math.abs(y)*.25,
    rise:(_x,y)=>-y, fall:(_x,y)=>y,
    tide:(x,y,dx,dy)=>x*dx+y*dy, ebb:(x,y,dx,dy)=>-x*dx-y*dy,
    border:(x,y)=>Math.abs(y), cut:(x,y,dx)=>x*(dx<0?-1:1)+y,
    orbit:(x,y)=>x || y ? Math.atan2(y,x) : 4
};

function chartWaves(area,source,plan) {
    const center=area.center || area.cells.at(-1);
    const dx=center.gx-source.gx,dy=center.gy-source.gy;
    const bands=new Map(), rank=ranks[plan.order];
    for (const cell of area.cells) {
        const key=rank(cell.gx-center.gx,cell.gy-center.gy,dx,dy);
        if (!bands.has(key)) bands.set(key,[]);
        bands.get(key).push(cell);
    }
    // A single column or row can collapse the intended sweep. Follow its long axis instead.
    if (bands.size===1 && area.cells.length>1) return null;
    return [...bands.keys()].sort((a,b)=>a-b).map(key=>bands.get(key));
}

export function signatureStages(area,plan,enemy) {
    const cached=castStages.get(area);
    if (cached) return cached;
    if (!area.cells.length) return [];
    const main = area.primaryCells ? {...area,cells:area.primaryCells} : area;
    /** @type {{ms:number,cells:Array<{gx:number,gy:number}>,share?:number}[]} */
    const stages = area.strikeGapMs ? strikeStages(area, plan, firstHit[plan.signature]) : standardStages(main, plan, enemy);
    if (area.response?.kind==='ebb') area.response.cells=stages[0].cells;
    if (area.response?.kind==='thread' && stages.length)
        stages.push({ms:stages.at(-1).ms+680, cells:area.response.cells, share:.48});
    castStages.set(area,stages);
    return stages;
}

function standardStages(area,plan,enemy) {
    const family=plan.signature,source=area.source || enemy;
    const bands=plan.order && chartWaves(area,source,plan);
    const ranked=bands || distances(source,area,family).map(row=>[row.cell]);
    // Reverse the order before both the early warning and the actual attack take their groups.
    if (plan.rewind) ranked.reverse();
    const groups=Math.min(ranked.length,2+Math.min(1,plan.phase));
    const stages=Array.from({length:groups},(_,i)=>({ms:firstHit[family]+i*330,
        cells:ranked.slice(Math.floor(i*ranked.length/groups),Math.floor((i+1)*ranked.length/groups)).flat()}));
    // The final form draws the attack back along its outward path, leaving time to cross the first wave.
    if (plan.phase>=2) stages.push(...stages.slice().reverse().map((s,i)=>({ms:stages.at(-1).ms+600+i*260,cells:s.cells,share:0.55})));
    return stages;
}

export function planSignature(plan,enemy) {
    const family=plan.signature,source={gx:enemy.gx,gy:enemy.gy},stages=signatureStages(plan.area,plan,enemy);
    if (!stages.length) return null;
    plan.move={kind:'signature',family,phase:plan.phase,source,stages,next:0,spent:[],hits:[],releasedAt:0};
    return plan.move;
}
