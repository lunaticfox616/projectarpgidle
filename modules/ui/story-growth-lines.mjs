import { lessonNames } from '../data/story-materials.mjs';
import { forks, forkOptions, learnedPalm, weaveLevel } from '../domain/story-growth.mjs';
import { mayWeave } from '../domain/story-hunt-plan.mjs';

const forkNames={guard:'보호막',edge:'반격',spring:'증폭',crown:'황금 수관'};
const forkTips={
    guard:'수로가 실제로 회복한 생명력의 35%만큼 보호막 회복. 연결 시 70%',
    edge:'수로 실회복량의 50%를 다음 첫 타에 물리 피해로 추가 (최대 생명력 4% 한도). 연결 시 100%, 한도 8%',
    spring:'수로 저장량과 회귀 적립량 15% 증가. 연결 시 30% (한도 유지)',
    crown:'보호막, 반격, 증폭이 모두 발동하며 같은 장비의 다른 분기도 연결됩니다.'
};
const imprints={
    ember:'점화가 끝나면 3칸 내 주변 적에게 최대 1.5초 전이 (재전이 불가)',
    rekindle:'첫 타가 치명타면 대상의 남은 점화를 원래 지속시간으로 갱신',
    flare:'점화 첫 피해에 남은 시간의 25%만큼 피해를 앞당기고 지속시간 단축',
    venom:'중독 3중첩 이상인 적에게 첫 타 피해의 15%를 카오스로 추가',
    drain:'첫 타가 중독된 적에게 적중하면 최대 생명력의 1.5% 회복 (재사용 1.5초)',
    frost:'냉각 또는 빙결된 적에게 첫 타 피해의 12%를 냉기로 추가',
    arc:'감전된 적에게 첫 타 적중 시 3칸 내 다른 적에게 25% 번개 피해',
    cleave:'첫 타 후 생명력 30% 이하인 적 주위 2칸 내 다른 적 둘에게 20% 물리 피해'
};
const motifNames={white:'알비노',cycle:'오행',blaze:'화염꽃',storm:'서리와 번개',cold:'냉기',chaos:'카오스',
    fire:'화염',physical:'물리',lightning:'번개'};

export function motifHint(board,t) {
    if (!mayWeave(board)) return t('하늘 중심 주변 3×3에 다 자란 작물과 상생, 공명 또는 규율을 만드세요.');
    return t('현재 배치  {name}',{name:t(motifNames[board.pattern])});
}

function patternText(id,n,t) {
    const value=n+2;
    if (id==='blaze') return t('화염 첫 타 피해 +{hit}%, 점화 피해 +{dot}%',{hit:1+n,dot:3*(1+n)});
    if (id==='storm') return t('빙결된 적에게 첫 타 피해의 {value}%를 번개로 추가',{value:15+n*5});
    if (id==='cycle') return t('속성을 바꾸면 첫 타 피해의 {value}%를 직전 속성으로 추가',{value:5+n*3});
    if (id==='white') return t('주요 스킬 첫 타 피해의 {value}%를 카오스로 추가',{value:6+n*3});
    return t('{name} 속성의 첫 타 피해 +{value}%',{name:t(motifNames[id]),value});
}

export function weaveLine(item,t) {
    const n=weaveLevel(item);
    if (!n) return t('작물 무늬 없음');
    return t('{name} 무늬 {rank}/5',{name:t(motifNames[item.skyWeave]),rank:n})+'  '+patternText(item.skyWeave,n,t);
}

export function palmLine(item,t) {
    if (item.palmAwake!==true) return t('각성 전');
    const learned=learnedPalm(item);
    if (learned) return t('각성한 손금')+'  '+t(imprints[learned]);
    return t('각성한 손금  여섯 번의 탄생에서 첫 무리에게 쓴 기술을 적이 배웁니다. 처치하면 그 기억을 계승할 수 있습니다.');
}

function forkLine(part,t) {return t(forkNames[part])+'  '+t(forkTips[part]);}

export function growthLines(item,t) {
    const lines=forks(item).map(f=>forkLine(f,t));
    if (item.palmAwake===true) lines.push(palmLine(item,t));
    if (weaveLevel(item)) lines.push(weaveLine(item,t));
    return lines;
}

export function forkPreview(item,t) {
    const pool=forkOptions(item);
    const rare=pool.includes('crown');
    const normal=pool.filter(id=>id!=='crown').map(id=>t(forkNames[id])).join(', ');
    if (!rare) return normal+'  '+t('각 후보의 확률은 같습니다.');
    return t('황금 수관 6%, 나머지 94%는 {names}에 균등 분배',{names:normal});
}

export function forkChoices(item,t) {
    return forkOptions(item).map(f=>forkLine(f,t)).join(' / ');
}

export function growthChange(item,c,t) {
    if ('forkIndex' in c) {
        const part=forks(item)[c.forkIndex];
        return part?forkLine(part,t):t('빈 분기');
    }
    if (c.palmAwake || c.palmLegacy) return palmLine(item,t);
    if (c.skyWeave) return weaveLine(item,t);
    return '';
}

export function growthOption(item,c,t) {
    if ('forkIndex' in c) {
        const part=forks(item)[c.forkIndex];
        return part?t('{name} 분기 교체',{name:t(forkNames[part])}):t('수로 확장  {n}/2',{n:c.forkIndex+1});
    }
    if (c.palmAwake) return t('손금 각성');
    if (c.palmLegacy) return t('계승')+'  '+t(lessonNames[c.palmLegacy]);
    if (c.skyWeave) return t('{name} 무늬 {action}',{name:t(motifNames[c.skyWeave]),action:t(c.skyWeave===item.skyWeave?'성장':'새기기')});
    return '';
}
