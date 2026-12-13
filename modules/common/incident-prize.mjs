import { incidentPrizes, repeatPrizeChance } from '../data/incident-prizes.mjs';

export function incidentPrize(roll) {
    return roll?.unique ? incidentPrizes[roll.profile.kind] : null;
}

export function prizeRegistered(owner,prize) {
    return !!owner.uniqueCodex?.[prize.slot+'|'+prize.name];
}

export function prizeChanceText(registered,t) {
    return registered ? t('재획득 {chance}%',{chance:repeatPrizeChance*100}) : t('첫 획득 확정');
}

export function prizeHint(roll,owner,t,perfect=false) {
    const prize=incidentPrize(roll);
    if(!prize)return '';
    const chance=perfect ? t('옵션 최대치 확정') : prizeChanceText(prizeRegistered(owner,prize),t);
    return t('사건 전용')+'  '+t(prize.name)+' / '+chance;
}
