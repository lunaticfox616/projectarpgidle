import { encounterSeed, encounterRoll, expeditionSeed, rollEncounterGroup } from '../common/encounter-roll.mjs';
import { packExplorationPackKey, packMarkExplorationPackShape, packMarkExplorationAlertPack } from './exploration-pack-rules.mjs';
import { atlasChallenges } from '../data/atlas-challenges.mjs';
import { dressHuntPack } from './hunt-traits.mjs';
import { dressFieldBee } from './field-bee-spawn.mjs';

// c.owner is the current game state, supplied for each call; deps are legacy domain services.
/** 무리의 한 자리에 설 적. 그 자리에 따로 정한 배역(role: 케르베로스의 머리와 몸통)이 있으면 그 표식으로 만들고, 만든 뒤 꾸민다. */
export function packCreateExplorationPackEnemy(c, zone, marker, index, role) {
    const enemy=c.deps.createEnemy((role && role.zone) || zone,role?{...marker,...role.marker}:marker,index);
    if(role)role.dress(enemy);
    return enemy;
}

/** 콘텐츠 외형을 최종 확정한 뒤 그 몸에 맞는 공격 방식을 적용한다. 수치 보정은 한 번만 한다. */
export function packTuneExplorationEncounterEnemy(c, enemy, encounter, zone) {
    if(!encounter)return;
    c.deps.atlasEncounters.tuneEnemy(enemy,encounter,zone);
    if(c.deps.atlasEncounters.hasOwnLook(encounter))c.deps.assignEnemyGridCombatProfile(enemy);
}

function dressEncounter(pack,zone,encounter) {
    if (!encounter || zone.type !== 'atlasMap') return;
    pack.encounterRoll = zone.pocket ? expeditionSeed(zone.atlasSeed,zone.pocket,zone.expeditionStars,zone.crown)
        : encounterSeed(zone.atlasSeed,encounter + '/' + pack.roomId);
    if (!zone.pocket || pack.stage!==null) rollEncounterGroup(pack.waiting,encounterRoll(pack),pack.stage);
}

// Borrow the invading monster's actual roster and combat profile. Credit remains with the host.
function guestOfRoom(zone,room,stage,index,cells) {
    if (stage!==null || index!==cells.length-1) return;
    return zone.graft || zone.crown?.[Number(room.id.slice(1))-1];
}

function tuneExpeditionMember(c,enemy,zone,encounter,invader) {
    if (!invader) return packTuneExplorationEncounterEnemy(c,enemy,encounter,zone);
    packTuneExplorationEncounterEnemy(c,enemy,invader,zone);
    enemy.atlasEncounter=encounter;
    enemy.encounterSparks='#c496ff';
    enemy.encounterOutline='#9867c8';
}

export function packCreateActExplorationPack(c, zone, room, stage, {encounter = null, formation = null} = {}) {
    const shape=c.deps.formation.prepare(zone,room,stage,encounter,formation),{key,at,cells,elite}=shape,waiting=[];
    const cast=(formation && formation.cast) || [];
    const roster=c.deps.formation.roster(zone,stage,encounter,shape,formation);
    cells.forEach((cell,index)=>{
        const marker={at,count:1,boss:stage!==null,elite:elite && index===0,storyStage:stage,waitForEntrance:stage!==null,
            ownLook:c.deps.atlasEncounters.hasOwnLook(encounter),packVisualId:roster[index]};
        const enemy=packCreateExplorationPackEnemy(c, zone,marker,index,cast[index]);
        tuneExpeditionMember(c,enemy,zone,encounter,guestOfRoom(zone,room,stage,index,cells));
        if (room.host && index === 0) {
            enemy.name = atlasChallenges[encounter][1];
            enemy.maxHp = Math.ceil(enemy.maxHp * 2);
            enemy.hp = enemy.maxHp;
        }
        if (stage !== null) dressStageBoss(c, zone, enemy, stage);
        Object.assign(enemy,cell,{gridMoveTimer:0,regenBank:0,spawnStamp:0,explorationPack:key});
        waiting.push(enemy);
    });
    dressOrdinaryFieldPackBee(c, zone, room, { key, elite, encounter, formation }, waiting);
    c.deps.formation.placeRanks(waiting,formation);
    dressHuntPack(waiting,formation?.huntRule,formation?.originalCount);
    const pack={key,roomId:room.id,stage,waiting,aliveIds:waiting.map(enemy=>enemy.id),eliteIds:waiting.filter(enemy=>enemy.isElite).map(enemy=>enemy.id)};
    dressEncounter(pack,zone,encounter);
    packMarkExplorationPackShape(pack,encounter,shape,formation);
    packMarkExplorationAlertPack(c, pack);
    c.deps.atlasFinds.dressTreasurePack(zone,pack);
    return pack;
}

function dressStageBoss(c, zone, enemy, stage) {
    if (zone.atlasStages || zone.atlasApostle) c.deps.atlasEndgame.tuneStage(enemy, zone, stage);
    if (zone.memoryTier) c.deps.memoryDungeon.tuneBoss(enemy, zone.memoryTier);
    if (typeof c.deps.bossVariants === 'object') c.deps.bossVariants.dress(enemy);
}

const ordinaryRoomRoles = new Set(['battle', 'optional']);

function dressOrdinaryFieldPackBee(c, zone, room, { key, elite, encounter, formation }, waiting) {
    if (elite || encounter || room.host || formation?.rescue || formation?.cast) return;
    if (!ordinaryRoomRoles.has(room.role) || key !== packExplorationPackKey(room, null)) return;
    dressFieldBee(zone, key, waiting, c.deps);
}
