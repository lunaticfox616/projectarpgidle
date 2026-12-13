import { incidentPrizes } from './incident-prizes.mjs';

// The existing unique generator rolls these ranges and restores identity by name, slot and base.
const powers = {
    sealed: {
        uniqueEffect:'보호막에 직접 타격 피해 45% 증폭. 직접 타격으로 깨면 다른 적의 남은 보호막 절반 제거',
        ranges:[['armor',75,115],['resAll',6,10],['aspd',6,10],['flatHp',35,55]]
    },
    nest: {
        uniqueEffect:'피격으로 생명력을 여섯 번 잃으면 지속 피해 상태 하나를 지우고 잃은 양의 30%를 4초간 회생',
        ranges:[['pctHp',12,18],['armor',70,120],['resChaos',10,16],['regen',1,2]]
    },
    ambush: {
        uniqueEffect:'생명력이 가득 찬 적에게 직접 타격 피해 35% 증폭. 일반 적은 공격 준비도 절반 감소',
        ranges:[['move',10,16],['evasion',70,120],['crit',3,5],['accuracy',30,50]]
    },
    mirror: {
        uniqueEffect:'같은 적에게 직전과 치명타 여부가 다른 직접 타격은 피해 30% 증폭',
        ranges:[['crit',3,5],['critDmg',14,22],['resC',12,18],['energyShield',25,48]]
    },
    forge: {
        uniqueEffect:'같은 적에 대한 세 번째 직접 타격마다 피해 66% 증폭',
        ranges:[['physPctDmg',35,48],['aspd',8,13],['meleePctDmg',20,32],['flatDmg',8,14]]
    },
    bell: {
        uniqueEffect:'같은 적에게 열세 번째 직접 타격마다 피해 325% 증폭',
        ranges:[['spellPctDmg',32,48],['crit',5,8],['aoePctDmg',15,25],['aspd',10,16]]
    },
    sleep: {
        uniqueEffect:'공격을 시전 중인 적에게 직접 타격 피해 38% 증폭',
        ranges:[['energyShield',50,85],['resC',15,24],['flatHp',45,70],['critDmg',20,28]]
    },
    raid: {
        uniqueEffect:'적이 넷 이상일 때 첫 직접 타격이 다른 적 둘에게도 피해의 35% 전달',
        ranges:[['aspd',10,16],['evasionPct',16,24],['resF',12,20],['crit',3,6]]
    },
    stray: {
        uniqueEffect:'처치할 때 가장 먼 적에게 표식을 넘김. 표식을 소모하는 직접 타격은 피해 65% 증폭',
        ranges:[['move',10,15],['evasion',70,120],['pctHp',10,15],['resL',15,20]]
    },
    convergence: {
        uniqueEffect:'같은 적에게 화염, 냉기, 번개를 모두 적중시키면 마지막 직접 타격 피해 90% 증폭 후 초기화',
        ranges:[['elementalPctDmg',25,40],['resAll',10,15],['crit',5,8],['pctHp',12,18]]
    },
    hive: {
        uniqueEffect:'직접 타격 시 10% 확률로 네 번 쏘는 벌 소환 (최대 4마리). 먼저 나온 벌 한 마리는 피해 두 배',
        ranges:[['summonPctDmg',20,32],['summonAspd',8,12],['poisonChance',10,15],['resChaos',12,18]]
    },
    meteor: {
        uniqueEffect:'같은 적에게 세 번째 치명타를 가하면 세 번 중 가장 강한 피해의 75%로 대상과 두 칸 안의 다른 적 둘을 타격',
        ranges:[['move',12,20],['firePctDmg',22,32],['crit',4,6],['resF',18,25]]
    },
    breach: {
        uniqueEffect:'직접 타격 피해의 30%가 대상에서 가장 먼 적에게 전해짐. 혼돈 타격은 45%',
        ranges:[['chaosPctDmg',20,30],['aspd',8,12],['resChaos',12,20],['poisonChance',10,16]]
    },
    underworld: {
        uniqueEffect:'한 칸 이내 직접 타격에 방어도의 6% 추가. 보호막을 친다면 12% (타격 피해의 최대 40%)',
        ranges:[['armor',130,175],['armorPct',15,23],['resF',18,28],['pctHp',12,17]]
    },
    ocean: {
        uniqueEffect:'세 번 피격할 때마다 잃은 보호막의 30% 회복. 보호막이 비었다면 45%',
        ranges:[['energyShield',70,95],['crit',4,7],['coldPctDmg',18,30],['resC',18,27]]
    },
    colony: {
        uniqueEffect:'쓰러진 소환수가 있으면 직접 타격 피해 26% 증폭. 직접 타격 시 부활 대기 0.5초 단축 (초당 한 번)',
        ranges:[['summonHpPct',16,25],['summonPctDmg',18,29],['flatHp',70,105],['resAll',8,12]]
    },
    labyrinth: {
        uniqueEffect:'네 칸 이상 떨어진 적에게 직접 타격 피해 24% 증폭. 그 적의 첫 피격 시 남은 보호막 절반 제거',
        ranges:[['move',14,20],['critDmg',16,28],['evasionPct',18,26],['resChaos',10,17]]
    },
    sky: {
        uniqueEffect:'막거나 보호막이 깨지면 낙뢰 충전. 다음 직접 타격 피해의 55%로 대상과 두 칸 안의 다른 적 둘을 타격',
        ranges:[['energyShield',55,88],['energyShieldPct',15,25],['resL',18,28],['spellPctDmg',15,25]]
    },
    cosmos: {
        uniqueEffect:'같은 적에게 한 칸 이내와 그 밖을 오가며 타격하면 직접 타격 피해 50% 증폭',
        ranges:[['lightPctDmg',24,36],['crit',4,7],['shockChance',12,18],['resL',16,25]]
    },
    timerift: {
        uniqueEffect:'적 타격으로 생명력이 절반 이하로 내려가면 그 타격으로 잃은 생명력의 50%를 2초간 회생 (재사용 8초)',
        ranges:[['energyShield',46,74],['aspd',10,16],['crit',4,7],['resC',15,24]]
    },
    trials: {
        uniqueEffect:'마지막 적 하나와 싸울 때 직접 타격 피해 18% 증폭. 그 적의 첫 타격 피해 절반 감소',
        ranges:[['armor',110,175],['flatHp',65,96],['resF',15,25],['critDmg',20,30]]
    },
    fossil: {
        uniqueEffect:'세 번의 피격 피해 30% 감폭. 껍질이 깨지면 다음 직접 타격에 막은 피해를 더함 (최대 100%, 재생 6초)',
        ranges:[['armor',150,210],['pctHp',12,18],['resChaos',15,22],['armorPct',18,25]]
    },
    memoryDungeon: {
        uniqueEffect:'같은 적에 대한 세 번째 직접 타격에 첫 타격 피해의 60% 추가',
        ranges:[['spellFlatDmg',12,22],['resC',15,22],['crit',4,7],['energyShield',32,55]]
    },
    ringRoute: {
        uniqueEffect:'같은 적을 거듭 때릴 때마다 직접 타격 피해 3%씩 증폭, 최대 21%',
        ranges:[['armorPct',15,25],['flatHp',65,105],['resAll',8,14],['regen',1,2]]
    },
    fishing: {
        uniqueEffect:'정확히 세 칸 거리에서 직접 타격 피해 36% 증폭. 이때 대상과 가장 가까운 다른 적에게 피해의 25% 전달',
        ranges:[['projectilePctDmg',32,48],['aspd',10,16],['crit',5,8],['flatDmg',10,17]]
    },
    duel: {
        uniqueEffect:'같은 적에 대한 첫 직접 타격 피해 40% 감폭, 두 번째는 110% 증폭',
        ranges:[['armor',80,140],['resAll',10,16],['critDmg',17,28],['meleePctDmg',14,24]]
    },
    battleTrials: {
        uniqueEffect:'세 번 처치하면 6초간 깃발을 세워 나와 소환수의 타격 피해 25% 증폭, 살아 있는 소환수 생명력 20% 회복',
        ranges:[['leech',1,2],['flatHp',72,108],['resAll',8,13],['meleePctDmg',16,24]]
    },
    chaosRealm: {
        uniqueEffect:'같은 적을 네 번 직접 타격하면 그 피해의 80%가 두 칸 안의 다른 적에게 퍼짐 (최대 4명)',
        ranges:[['chaosPctDmg',25,36],['energyShield',60,88],['resChaos',15,22],['aspd',8,14]]
    },
    beyond: {
        uniqueEffect:'적의 치명적인 타격을 생명력 1로 버팀. 3초 안에 직접 타격하면 최대 생명력의 15% 회복 (재사용 30초)',
        ranges:[['flatHp',70,110],['resChaos',16,25],['regen',1,2],['armor',95,155]]
    },
    deepChaos: {
        uniqueEffect:'혼돈 직접 타격 시 적의 잃은 생명력 10%마다 피해 4% 증폭. 혼돈으로 처치하면 최대 보호막의 8% 회복',
        ranges:[['chaosPctDmg',38,55],['spellFlatDmg',20,33],['crit',5,8],['aspd',10,17]]
    },
    emberField: {
        uniqueEffect:'점화된 적을 처치하면 가장 가까운 두 적에게 남은 점화를 옮김. 불씨를 받은 적은 첫 직접 타격 피해 50% 증폭',
        ranges:[['firePctDmg',29,43],['igniteChance',12,20],['aspd',8,13],['spellPctDmg',20,31]]
    },
    sapWound: {
        uniqueEffect:'출혈 중인 같은 적을 세 번 직접 타격하면 출혈을 처음 길이까지 갱신하고 최대 생명력의 3% 회복',
        ranges:[['bleedChance',14,22],['flatHp',60,91],['leech',1,2],['physPctDmg',16,24]]
    },
    nursery: {
        uniqueEffect:'소환수 한도 +1. 소환수마다 세 번 적중하면 다음 타격이 두 배의 피해를 주고 자신의 생명력 15% 회복',
        ranges:[['summonPctDmg',30,45],['summonCrit',6,10],['summonHpPct',16,26],['summonFlatDmg',14,24]]
    },
    witheredGarden: {
        uniqueEffect:'중독된 적이 죽으면 두 칸 안의 다른 적에게 독 한 겹당 처치한 적 최대 생명력의 3% 피해 (최대 12%, 보스 생명력의 1% 한도)',
        ranges:[['flatHp',66,96],['poisonChance',14,20],['resChaos',14,20],['dotPctDmg',18,26]]
    },
    treasure: {
        uniqueEffect:'일반 적을 처치하면 정예 적의 남은 보호막 절반 제거. 반피 이하 정예에게 직접 타격 피해 42% 증폭',
        ranges:[['crit',4,7],['critDmg',20,32],['resAll',8,13],['flatHp',32,60]]
    },
    redAltar: {
        uniqueEffect:'생명력이 절반 이하일 때 직접 타격 피해 28% 증폭. 이때 처치하면 최대 생명력의 8% 회복',
        ranges:[['firePctDmg',18,27],['aspd',9,15],['resF',14,22],['igniteChance',12,18]]
    },
    blueAltar: {
        uniqueEffect:'공격 준비가 절반 이상 찬 적에게 직접 타격하면 피해 24% 증폭, 최대 보호막의 5% 회복 (적마다 2초)',
        ranges:[['energyShield',52,85],['resC',18,26],['coldPctDmg',20,32],['crit',4,6]]
    }
};

export const incidentEquipment = Object.entries(incidentPrizes).map(([kind,prize])=>{
    const {ranges,...power}=powers[kind];
    return {
        name:prize.name, slots:[prize.slot], reqTier:prize.tier,
        dropOnly:{type:'uniqueIncident',id:kind}, syncEffectOnLoad:true,
        ...power, uniqueEffectKey:'incidentRelic', uniqueEffectParams:{kind},
        stats:ranges.map(([id,min,max])=>({id,min,max}))
    };
});
