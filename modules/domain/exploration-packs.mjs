import { encounterRoll, rollEncounterGroup } from '../common/encounter-roll.mjs';
import { packRollExplorationRoomWaves, packShouldSealEncounterRun, roomPackKind, packStarterRescueRoom, packOwnsNoPack, packEmptiedExplorationPack, packMarkExplorationAmbushRooms, RESCUE_STRIKE } from './exploration-pack-rules.mjs';
import { packCreateActExplorationPack } from './exploration-pack-create.mjs';
import { atlasExpeditions, expeditionSignatures, triadBodies } from '../data/atlas-expeditions.mjs';
import { planStoryHunt } from './story-hunt-plan.mjs';
import { rollHuntPack } from './hunt-traits.mjs';
import { packPlaceExplorationBoss } from './exploration-pack-placement.mjs';
import { repositionPassages } from './atlas-passage-cells.mjs';
import { packCreateExplorationBossStage, packCreateBeehiveRoomPacks, packCreateColonyDefenseRoomPacks, packCreateGrandBreachRoomPacks, packCreateMarkerRoomPacks } from './exploration-pack-content.mjs';

// c.owner is the current game state, supplied for each call; deps are legacy domain services.
/** How a zone is fought: a story act walks its authored map; any other zone whose factory declares `exploration` (a
 * generated-map spec, js/exploration-layouts.js, with bossStages) walks that map; everything else keeps the 9×8 board. */
export function packGetZoneExplorationPlan(c, zone) {
    if(!zone)return null;
    if(zone.type==='act')return c.deps.actExplorationMap.layout(zone.id+1) ? {act:zone.id+1,bossStages:c.deps.STORY_ACTS[zone.id].maxKills} : null;
    return zone.exploration ? {source:zone.exploration,zoneId:zone.id,bossStages:zone.exploration.bossStages||1} : null;
}

/** exploration: false = the legacy board (regression fixtures), true = must explore (throws where no map exists). */
export function packCreateActExplorationEncounter(c, zone, exploration) {
    const plan=exploration===false ? null : packGetZoneExplorationPlan(c, zone);
    if(!plan && exploration===true)throw Error('일반 액트나 전용 맵이 있는 콘텐츠에서만 탐험을 시작할 수 있습니다.');
    if(!plan)return null;
    plan.rotation=c.deps.actExplorationProgress.objects.savedFacing(zone)??c.deps.rollExplorationFacing();
    if(c.deps.actExplorationDoors.session())plan.rooms=c.deps.actExplorationDoors.planKey(zone,plan);
    const run=c.deps.actExplorationState.create(plan,packCreateExplorationPacks(c, zone,c.deps.actExplorationMap.forRun(plan),plan.bossStages),c.deps.getCombatTime());
    run.waves=packRollExplorationRoomWaves(c, zone,c.deps.actExplorationMap.forRun(run),run.packs);
    if(packShouldSealEncounterRun(plan,zone))run.sealed=true;
    run.mode=c.deps.actExplorationProgress.startMode(c.owner.settings);
    c.deps.actExplorationProgress.objects.initialize(run,zone);
    planStoryHunt(c,run,zone);
    if (zone.type === 'atlasMap' && !zone.pocket) repositionRunPassages(c,run);
    return run;
}

function repositionRunPassages(c,run) {
    const sites = c.owner.atlas.run?.passages?.sites;
    if (sites?.length) repositionPassages(c.deps.actExplorationMap.forRun(run),sites,c.deps.actExplorationState.objects.solidCells(run));
}

export function packCreateExplorationPacks(c, zone, map, bossStages) {
    if (zone.pocket) return expeditionPacks(c, zone, map);
    const own=roomPackKind(zone);
    if(own)return ROOM_BUILDERS[own](c,zone,map);
    const packs=[],encounters=c.deps.atlasEncounters.rooms(zone,map),arranger=c.deps.arranger.forMap(map,zone);
    const {counts,patrol}=c.deps.formation.plan(zone,map),rescueRoom=packStarterRescueRoom(c, zone,map);
    for(const room of map.rooms) {
        if(packOwnsNoPack(room,rescueRoom))continue;
        const encounter=encounters[room.id]||null;
        if(room.role!=='boss'){packs.push(zone.atlasCleared?.includes(room.id) ? packEmptiedExplorationPack(room)
            : packCreateActExplorationPack(c, zone,room,null,{encounter: encounter,formation: packArrangedRoomFormation(c, arranger,zone,room,{encounter: encounter,formation: counts.get(room.id)})}));continue;}
        for(let stage=0;stage<bossStages;stage++)packs.push(packCreateExplorationBossStage(c, zone,map,room,stage));
    }
    // 잔잔한 사건(js/combat-incidents.js): 새 지도와 모든 무리의 칸을 보고 드물게 금빛 수액 슬라임, 길 잃은 몬스터, 잠든 무리
    const dressed=c.deps.combatIncidents.dressPacks(zone,map,packs.concat(packCreateAddedExplorationPacks(c, zone,map,{patrol: patrol,arranger: arranger,keep: rescueRoom}),
        packCreateStarterRescuePack(c, zone,map,rescueRoom)));
    return packMarkExplorationAmbushRooms(c, zone,map,dressed);
}

function expeditionPacks(c, zone, map) {
    const course = atlasExpeditions[zone.pocket];
    return map.rooms.filter(room => room.role === 'battle' || room.role === 'boss').flatMap(room => {
        if (room.role === 'boss') return Array.from({length:zone.exploration.bossStages},(_,stage) =>
            expeditionBoss(c,zone,map,room,stage));
        const [base, reserve] = course[Number(room.id.slice(1)) - 1];
        const count=base+(zone.pocket!=='convergence' && zone.expeditionStars?.reinforced ? 2 : 0);
        const pack = packCreateActExplorationPack(c, zone, room, null, {encounter:zone.pocket, formation:{count}});
        const roll=encounterRoll(pack);
        const split=expeditionReserve(roll,count,reserve);
        if (split && pack.waiting.length > split) {
            pack.reserve = pack.waiting.splice(-split);
            rollEncounterGroup(pack.reserve,roll);
            pack.aliveIds = pack.waiting.map(enemy => enemy.id);
            pack.eliteIds = pack.waiting.filter(enemy => enemy.isElite).map(enemy => enemy.id);
        }
        rollEncounterGroup(pack.waiting,roll);
        return pack;
    });
}

function expeditionReserve(roll,count,reserve) {
    if(roll.unique)return count>=5 && ['ocean','sky','duel','fossil','timerift','beyond'].includes(roll.profile.kind)?2:0;
    if(count<3)return reserve;
    if(roll.effects.includes('brood'))return count-1;
    if(roll.effects.some(key=>['dirge','twin','relay','pincer'].includes(key)))return 0;
    return reserve;
}

function expeditionMechanics(enemy,zone,signature,stage) {
    const guest=id=>expeditionSignatures[id].find(mode=>mode!==signature);
    if (zone.crown) {
        const modes=zone.crown.map(guest);
        if (modes[0]===modes[1]) {
            const other=id=>id!==signature && id!==modes[0];
            const alternate=expeditionSignatures[zone.crown[1]].find(other);
            if (alternate) modes[1]=alternate;
            else modes[0]=expeditionSignatures[zone.crown[0]].find(other) || modes[0];
        }
        enemy.graftMechanic=stage===2 ? modes : modes[stage];
        enemy.maxHp=Math.ceil(enemy.maxHp*(1.35+stage*.15));
        enemy.hp=enemy.maxHp;
    } else if (zone.bloom) {
        enemy.graftMechanic=expeditionSignatures[zone.graft].filter(id=>id!==signature);
        enemy.maxHp=Math.ceil(enemy.maxHp*1.4);
        enemy.hp=enemy.maxHp;
    } else if (zone.graft) enemy.graftMechanic=guest(zone.graft);
    if (enemy.graftMechanic) enemy.encounterSparks='#c496ff';
}

function expeditionBoss(c,zone,map,room,stage) {
    const pack = packCreateActExplorationPack(c, zone, room, stage, {encounter:zone.pocket});
    const enemy = pack.waiting[0], roll = encounterRoll(pack);
    const triad = zone.pocket === 'convergence';
    const form = triad ? triadBodies[c.owner.atlas.triad[stage]] : null;
    const signature = form ? form[2] : roll.unique ? roll.profile.signature : expeditionSignatures[zone.pocket][roll.slot];
    expeditionMechanics(enemy,zone,signature,stage);
    Object.assign(enemy,{name:form ? form[0] : zone.bossName,bossAssetKey:null,spriteVariantId:null,
        monsterVisualId:form ? form[1] : zone.bossVisualId,patternMode:'apex',apexMechanic:signature});
    if (form) dressStarGuardian(c.owner.atlas.triad, enemy, stage);
    c.deps.assignEnemyGridCombatProfile(enemy);
    packPlaceExplorationBoss(c,map,room,pack);
    return pack;
}

function dressStarGuardian(marks, enemy, stage) {
    Object.assign(enemy,{atlasPhase:stage,atlasPhaseCount:3});
    // A graft or a coronation already supplies guest attacks. Never overwrite that course.
    if (stage && !enemy.graftMechanic) enemy.graftMechanic = marks.slice(0, stage).map(side => triadBodies[side][2]);
}

export function packCreateStarterRescuePack(c, zone, map, room) {
    if(!room)return [];
    // 하켄의 양옆에 RESCUE_STRIKE.gap칸씩 떨어져 선다(방 밖이면 그 너머 칸을 쓰지 않는다): 주인공은 앞의 한 마리부터 치게 된다.
    const post=c.deps.actExplorationRooms.npcPost(room),inside=gx=>gx>=room.x0 && gx<=room.x1;
    const cells=[post.gx+RESCUE_STRIKE.gap,post.gx-RESCUE_STRIKE.gap].filter(inside).slice(0,RESCUE_STRIKE.pair).map(gx=>({gx,gy:post.gy}));
    const pack=packCreateActExplorationPack(c, zone,room,null,{encounter: null,formation: {cells,rescue:true}});
    // 게이지를 거의 채워 둔다: 첫 장면(액트 이름과 깨어나는 대사 동안 게임이 멈춘다)에서 하켄을 향해 공격을 준비하는 자세로 보인다.
    // 처음 시작(js/opening-journey-ui.js)의 주인공이 아직 이 괴물을 치지 않았으면, 다가와 칠 때까지 하켄을 계속 친다(patient).
    const patient=!(c.owner.seenTutorials||[]).includes('opening_attack');
    pack.waiting.forEach(enemy=>Object.assign(enemy,{rescue:{gx:post.gx,gy:post.gy,strikes:0,patient},attackTimer:RESCUE_STRIKE.windUp,
        hp:Math.round(enemy.hp*RESCUE_STRIKE.share),maxHp:Math.round(enemy.maxHp*RESCUE_STRIKE.share),damageMul:enemy.damageMul*RESCUE_STRIKE.share}));
    return [pack];
}

/** 방의 원래 무리가 설 자리: 방 단위 무대에서는 그 방의 자리 묶음을 따른다(stageRoomArranger). 이어진 지도에서는 전의 자리 그대로다. */
export function packArrangedRoomFormation(c, arranger, zone, room, {encounter, formation}) {
    const count=room.host ? 4 : c.deps.formation.count(zone,encounter,formation);
    const pack=encounter || room.host ? null : rollHuntPack(c.owner,zone,count,c.deps.random);
    const shape=pack ? {...formation,count:pack.count,huntRule:pack.rule,originalCount:count} : formation;
    const cells=arranger.cells(room,0,pack?.count ?? count);
    return cells ? {...shape,cells,front:arranger.front(room),escort:room.role==='elite' && !encounter} : shape;
}

/** Packs beside the one each room has: the quiet-road group, and on a room-by-room stage the packs added to every room. */
/** keep: a room left to its own scene (the first start's rescue room, starterRescueRoom): no patrol and no extra packs there. */
export function packCreateAddedExplorationPacks(c, zone, map, {patrol, arranger, keep}) {
    const packs=patrol && patrol.roomId!==keep?.id?[packCreateActExplorationPack(c, zone,map.rooms.find(room=>room.id===patrol.roomId),null,{encounter: null,formation: patrol})]:[];
    return map.stage?packs.concat(packCreateStageExtraPacks(c, zone,map,arranger,keep)):packs;
}

/** 방 단위 무대의 방마다 더 서는 무리(data/stage-view.js STAGE_ROOMS.extraPacks, 2026-10-13 사용자: "한 방에 몬스터 한무리~1.5무리
 * 정도 더"): 지역의 기본 무리 크기로(큰 방에 얹는 덧수는 원래 무리만 받는다), 방 가운데의 양옆에 선다(첫째는 보스 쪽, 둘째는 입구 쪽). 열쇠는 "방:extra1", "방:extra2".
 * 정예는 없고 생김새는 열쇠마다 다르게 뽑힌다. 방에 들어서면 방 안을 모두 보므로 원래 무리와 함께 덤빈다. */
export function packCreateStageExtraPacks(c, zone, map, arranger, keep) {
    const rule=c.deps.STAGE_ROOMS.extraPacks,packs=[];
    for(const room of c.deps.actExplorationState.packRooms(map).filter(row=>row!==keep)) {
        const more=rule.always+(c.deps.random()<rule.chance?1:0);
        // 자리는 그 방의 자리 묶음에서(2026-10-13 밤부터: 전에는 늘 방 가운데의 양옆이었다)
        for(let extra=1;extra<=more;extra++) {
            packs.push(packCreateActExplorationPack(c, zone,room,null,{encounter: null,formation: {extra,cells:arranger.cells(room,extra,c.deps.formation.count(zone,null,{extra})),front:arranger.front(room)}}));
        }
    }
    return packs;
}

const ROOM_BUILDERS = Object.freeze({hive:packCreateBeehiveRoomPacks,colony:packCreateColonyDefenseRoomPacks,
    breach:packCreateGrandBreachRoomPacks,markers:packCreateMarkerRoomPacks});
