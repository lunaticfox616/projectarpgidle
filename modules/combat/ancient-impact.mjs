import { retireBloodPack } from './kill-state.mjs';
import { observerDisplace } from './observer-floor-impact.mjs';
import { moveCellOf } from './boss-move-geometry.mjs';
import { motionSameCell } from './exploration-motion-cells.mjs';

function legal(env,unit,to) {
    const d=env.deps, terrain=d.getGridPlacementTerrain();
    if (terrain.map.owner && d.actExplorationRooms.roomAt(terrain.map,unit)!==d.actExplorationRooms.roomAt(terrain.map,to)) return false;
    return d.canPlaceGridFootprint(d.getGridBlockedCells(unit),to.gx,to.gy,d.getGridUnitFootprint(unit),terrain);
}

function* shift(env,unit,to) {
    const run=env.deps.actExplorationState.current(env.owner);
    if (!run || motionSameCell(unit,to) || !legal(env,unit,to)) return;
    if (unit===env.owner.gridPlayer) env.deps.cancelCombatChannel('displaced');
    yield* observerDisplace(env,unit,to,run);
}

export function* rewindAncient(env,attack) {
    const a=attack.bossPattern.move.ancient;
    const player=env.owner.gridPlayer;
    a.departure=[moveCellOf(player),moveCellOf(attack.source)];
    yield* shift(env,attack.source,a.origin[1]);
    yield* shift(env,player,a.origin[0]);
}

function* tide(env,attack,move) {
    const player=env.owner.gridPlayer;
    const victims=env.deps.enemyAttackRules.impactTargets(attack,env.owner);
    if (move.swept) {
        attack.observerTargets=victims.filter(unit=>unit!==player);
        return;
    }
    if (!victims.includes(player)) return;
    // Sample before displacing. A single wave cannot sweep its own victim from row to row.
    attack.observerTargets=victims;
    move.swept=true;
    yield* shift(env,player,{gx:player.gx,gy:player.gy+move.ancient.dy});
}

function callPack(env,boss,spots) {
    const zone={...env.deps.getZone(env.owner.currentZoneId),type:'chaosRealm',floor:1};
    for (const cell of spots) {
        if (env.deps.getGridBlockedCells().has(env.deps.gridCellKey(cell.gx,cell.gy))) continue;
        const add=env.deps.createEnemy(zone,{boss:false,elite:false},0);
        const hp=Math.max(1,Math.ceil(boss.maxHp*.012));
        Object.assign(add,cell,{hp,maxHp:hp,energyShield:0,maxEnergyShield:0,gridMove:null,footprint:{columns:1,rows:1},
            bloodHost:boss.id,atkMul:.42,ele:boss.ele,name:env.deps._t('혈맥의 사냥개'),
            monsterArchetype:null,spriteVariantId:'underworld-hound',monsterVisualId:'underworld-hound'});
        env.owner.enemies.push(add);
    }
}

function bloodBeat(env,boss,pattern,a) {
    if (a.pack && !env.owner.enemies.some(e=>e.bloodHost===boss.id)) callPack(env,boss,a.marks);
    if (a.variant===1) {
        a.fuel=retireBloodPack(env,boss);
        boss.ancientField.power=Math.min(3,a.fuel.length);
    }
    if (a.strength) pattern.damageMul*=1+.12*a.strength;
}

export function* ancientImpact(env,attack,move) {
    const a=move.ancient;
    if (a.kind==='ebb') yield* tide(env,attack,move);
    if (a.kind==='blood' && move.next===1 && attack.source.hp>0)
        bloodBeat(env,attack.source,attack.bossPattern,a);
}
