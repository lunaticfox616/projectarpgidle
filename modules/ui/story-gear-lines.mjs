import { toolTitle, seasonGearLines } from './season-forging.mjs';
import { growthOption, growthLines, growthChange } from './story-growth-lines.mjs';
import { channelRank, ringRank, ringLimit, socketLink, sapBases, weaponStyle,
    ringPower, flowProfile, activeFlow, pairKind, relationKeys } from '../domain/story-channels.mjs';
import { palmAction, nativePalm, sapGrade, gateTicks } from '../domain/story-gear.mjs';

const actions={
    2:'과열  기본 스킬 3회 후 주요 첫 적중에 피해 25% 추가',
    3:'응고  주요 스킬 뒤 기본 첫 타로 깎은 보호막의 30% 회복 (최대 보호막의 5% 한도)',
    4:'탐식  기본 스킬로 처치 후 주요 첫 적중 피해만큼 생명력 흡수 (최대 3%)',
    5:'허상  주요 스킬 뒤 기본 첫 타가 이전 착탄 칸의 다른 적에게 35% 피해',
    6:'역류  기본 스킬의 점화와 중독이 남은 적에게 주요 스킬로 남은 피해 20%를 앞당김'
};
const nativeEffects={
    greatsword:'대검  적 생명력이 35% 이하면 타격 피해 25% 추가',
    scimitar:'한손검  4초 안에 같은 적에게 다시 발동하면 타격 피해 20% 추가',
    shortbow:'단궁  4칸 이상 떨어진 적에게 타격 피해 18% 추가',
    orb:'오브  직전 손금과 다른 속성으로 발동하면 타격 피해 20% 추가',
    flask:'플라스크  점화 또는 중독 중인 적에게 발동하면 최대 생명력의 2% 회복',
    censer:'향로  첫 생존 소환수가 3칸 내 가장 가까운 적에게 타격 피해의 20% 전달'
};
const flows={steady:'균형',swift:'급류',deep:'저수'};
const pairs={
    relay:'공명 + 상생  같은 속성 2회 후 다른 속성 2회로도 공명 발동',
    bloom:'상생 + 규율  최근 5초간 3속성 이상 사용 시 상생으로 최대 생명력의 2%도 회복',
    vow:'규율 + 공명  공명 발동 후 5초간 규율의 속성 수 +2 (최대 5개)'
};
export function pairHelp(item,changes,t) {
    if (!changes?.ringRelation && !changes?.skyLink) return '';
    if (changes.skyLink && item.voidSocket?.jewel?.ringRelation) return '';
    const relation=changes.ringRelation || changes.skyLink;
    return relationKeys.filter(other=>other!==relation).map(other=>t(pairs[pairKind(relation,other)])).join(' / ');
}

const styles={
    greatsword:'대검  대상 2칸 안의 다른 적 2명까지 타격 피해의 25%로 휩씁니다.',
    scimitar:'한손검  3초 안에 같은 적을 기본 스킬 첫 타로 다시 베면 피해 35% 추가',
    shortbow:'단궁  대상 6칸 안에서 가장 먼 다른 적에게 타격 피해의 45%를 보냅니다.',
    orb:'오브  3초 안에 다른 속성으로 시전한 첫 타격 피해 40% 추가',
    flask:'플라스크  적에게 걸린 점화와 중독 한 종류마다 피해 20% 추가, 최대 보호막의 2% 회복',
    censer:'향로  소환수마다 최대 생명력의 5% 회복, 쓰러진 소환수는 부활 1초 단축'
};

function masteryLine(item,t) {
    return t('손금 발동 시 (재사용 2초)')+' '+t(styles[weaponStyle(item)]);
}

function actionLine(item,t) {
    return t(actions[palmAction(item)])+' / '+t(nativePalm(item)?'전용 무기  재사용 제한 없음':'일반 무기  재사용 3초');
}

function ringLine(t,kind,rank) {
    const value=ringPower(rank)[kind];
    if (kind==='resonance') return t('공명  같은 속성으로 4회 연속 시전 시 네 번째 첫 타격 피해 {value}% 추가',{value});
    if (kind==='feed') return t('상생  직전과 다른 속성 시전 시 최대 보호막의 {value}% 회복 (재사용 1초)',{value});
    return t('규율  최근 5초 동안 사용한 속성마다 모든 원소 저항 +{value}% (최대 {cap}%)',{value,cap:value*5});
}

function jewelLine(item,t) {
    const rank=ringRank(item);
    return t('나이테 {rank}/{max}',{rank,max:ringLimit(item)})+'  '+ringLine(t,item.ringRelation,rank);
}

function homeLine(item,t) {
    const attached=item.voidSocket?.jewel;
    const link=pairKind(attached?.ringRelation,item.skyLink);
    const extra=link?t(pairs[link]):t(attached?.ringRelation?'같은 관계라 홈 효과가 잠들어 있습니다.':'다른 나이테 주얼을 끼우면 홈의 효과도 발동합니다.');
    return t('겹나이테 홈')+'  '+ringLine(t,item.skyLink,1)+' / '+extra;
}

function channelLine(item,t) {
    const rank=channelRank(item), lines=[], profile=flowProfile(item);
    const twin=rank===3 && item.sapHeart===true;
    if (item.sapYield) lines.push(t('접두어 1칸 사용 / 효율 {n}%',{n:item.sapYield}));
    if (item.sapRoute==='store' || (twin && item.sapRoute==='return')) lines.push(t('저장  초과 회복의 {rate}%를 모아 피격 직후 잃은 생명력만큼 방출 (최대 생명력의 {cap}% 한도)',{rate:profile.store,cap:profile.cap}));
    extendedStorage(item,lines,profile,t);
    if (item.sapRoute==='return' || twin) lines.push(t('회귀  첫 피격부터 {seconds}초간 잃은 생명력의 {rate}%를 모아 회복 (합산 한도 12%)',{seconds:profile.seconds,rate:profile.refund}));
    const flow=rank===3?' '+t(flows[activeFlow(item)]):'';
    return t('수로 {rank}/3',{rank})+flow+'  '+lines.join(' / ');
}

function extendedStorage(item,lines,profile,t) {
    if (item.sapRoute==='shield') lines.push(t('초과 회복의 {rate}%를 저장해 보호막 손실 시 사용량의 70% 회복 (최대 생명력의 {cap}%까지 저장)',{rate:profile.store,cap:profile.cap}));
    if (item.sapRoute==='evade') lines.push(t('초과 회복의 {rate}%를 저장해 회피 시 생명력 회복 (최대 생명력의 {cap}%까지 저장)',{rate:profile.store,cap:profile.cap}));
}

function baseLine(item,t) {
    const text=item.baseId==='sap_gate' ? t('흡혈의 30%를 {seconds}초 뒤 방출. 생명력이 절반 이하면 즉시 방출',{seconds:gateTicks(item)/10})
        : t('초과 회복 {rate}% 저장 (생명력의 {cap}% 한도). 생존한 피격에서 잃은 만큼 방출',{rate:25+sapGrade(item),cap:5+Math.floor(sapGrade(item)/5)});
    return t('품질 {grade}/15',{grade:sapGrade(item)})+'  '+text+' / '+t(item.sapShield?'보호막 70%':'생명력 100%');
}

export function storyItemLine(item,t) {
    const lines=[];
    if (sapBases.includes(item.baseId)) lines.push(baseLine(item,t));
    if (channelRank(item)) lines.push(channelLine(item,t));
    if (palmAction(item)) {
        lines.push(actionLine(item,t));
        if (nativePalm(item)) lines.push(t('손금 발동 시 (재사용 3초)')+' '+t(nativeEffects[weaponStyle(item)]));
        if (item.firstPalm) lines.push(masteryLine(item,t));
    }
    if (ringRank(item)) lines.push(jewelLine(item,t),t('한 개만 적용. 겹나이테 조합 우선, 그다음 높은 단계 우선'));
    lines.push(...growthLines(item,t),...seasonGearLines(item,t));
    if (socketLink(item)) lines.push(homeLine(item,t));
    return lines.map(line=>'<div class="tooltip-line">'+line+'</div>').join('');
}

export function storyEffect(item,changes,t) {
    if ('sapShield' in changes) return baseLine(item,t);
    if (changes.skyLink) return socketLink(item)?homeLine(item,t):t('일반 홈');
    if (changes.ringRelation || changes.randomRing) return ringRank(item)?jewelLine(item,t):t('나이테 없음');
    return growthChange(item,changes,t) || equipmentEffect(item,changes,t);
}

function equipmentEffect(item,changes,t) {
    if (changes.firstPalm) return item.firstPalm?masteryLine(item,t):t('추가 동작 없음');
    if (changes.palmAction) return palmAction(item)?actionLine(item,t):t('손금 없음');
    return channelRank(item)?channelLine(item,t):t('수로 없음');
}

const names={store:'저장',return:'회귀',resonance:'공명',discipline:'규율',feed:'상생'};
function rankLabel(t,name,rank,next) {
    if (!rank) return t('{name} 새기기',{name});
    if (next>rank) return t('{name} 강화 ({rank} → {next}단계)',{name,rank,next});
    return t('{name} 교체 ({rank}단계 유지)',{name,rank});
}

export function storyOption(item,row,t) {
    const c=row.changes;
    if (c.tool) return toolTitle(item,c,t);
    const growth=growthOption(item,c,t);
    if (growth) return growth;
    if (c.sapFlow) return t('수로 조율  {name}',{name:t(flows[c.sapFlow])});
    if ('sapShield' in c) return t(c.sapShield?'출구 전환  보호막':'출구 전환  생명력');
    if (c.sapRoute) return rankLabel(t,t(names[c.sapRoute]),channelRank(item),c.sapRank);
    if (c.randomRing) return t('무작위 나이테 새기기');
    if (c.ringRelation) return ringOption(item,c,t);
    return extraOption(item,c,t);
}

function ringOption(item,c,t) {
    const name=t(names[c.ringRelation]),rank=ringRank({...item,...c});
    if(c.ringRelation===item.ringRelation)return rankLabel(t,name,ringRank(item),rank);
    return t('{name} 교체 ({rank}단계)',{name,rank});
}

function extraOption(item,c,t) {
    if (c.skyLink) return t('겹나이테 홈  {name}',{name:t(names[c.skyLink])});
    if (c.firstPalm) return t('무기 동작 열기');
    if (c.sapHeart) return t('저장과 회귀 연결');
    return palmAction(item)?t('손금 교체'):t('손금 새기기');
}
