const hints = {
    apex_archbishop: '공격할수록 화로가 달아오릅니다. 푸른 물방울을 밟아 식히세요.',
    apex_devourer: '붉은 군집을 밟아 없애세요. 남은 군집은 흡수되어 다음 공격이 강해집니다.',
    pinnacle_underking: '검은 해가 뜨면 돌기둥 뒤의 그늘로 피하세요.',
    pinnacle_leviathan: '첫 파도를 피한 뒤 물이 빠진 자리를 밟으면 다음 파도가 약해집니다.',
    pinnacle_sky: '마지막 벼락 전에 번개 표식에서 두 칸 이상 떨어지면 벼락이 엘라하에게 돌아갑니다.',
    cosmos_astra: '초승달이 투사체의 궤적을 휘게 합니다. 가까이 있으면 달 쪽으로 한 칸 끌려갑니다.',
    pinnacle_observer: '베일라가 직전에 쓴 주요 스킬의 속성과 공격 범위를 마지막 타격에 흉내 냅니다.',
    apex_weaver: '앞선 공격이 보랏빛 실로 남아 다음 기술 끝에 한 번 더 터집니다.',
    woodsman: '함 뒤에서 강타를 끝까지 막아 내면 나무꾼과 함의 소환이 잠시 멎습니다.'
};

export function tacticHint(id,_t) {
    return Object.hasOwn(hints,id) ? _t(hints[id]) : '';
}

const cues={
    eclipse:'그늘로', storm:'낙뢰에서 두 칸', moon:'달의 인력', thread:'남은 실 피하기', cover:'함 뒤로'
};

function responseText(sign,step,_t) {
    if (sign.kind==='kiln') return sign.cooled ? _t('불이 꺼짐') : _t('냉각수로')+' '+sign.heat+'/3';
    if (sign.swept) return null;
    if (sign.kind==='ebb') return step ? _t('물길로') : _t('밀물 피하기');
    if (sign.kind==='blood') return sign.cells.every(cell=>cell.cut) || sign.remaining!=null ? null : _t('군집 밟기');
    if (sign.kind==='mirror') return _t('모방 {skill}',{skill:_t(sign.name)});
    return _t(cues[sign.kind]);
}

function activeMark(enemy,pending,cast) {
    const area=pending?.bossPattern?.area || (cast && enemy.patternArea);
    return area?.response || area?.woodsman?.cover;
}

export function tacticCall(enemy,pending,cast,now,_t) {
    if (!pending && enemy.counterUntil>now) return _t('빈틈');
    const sign=activeMark(enemy,pending,cast);
    if (sign) return responseText(sign,pending?.bossPattern.move?.next,_t) || cast?.label;
    return cast?.label;
}
