import { gearNote } from './gear-note.mjs';
import { byAffixSide, shownAffixes } from './equipment-affix-kind.mjs';
import { forgeWindows,workLoops } from '../data/region-work.mjs';
import { lineText } from '../common/region-work.mjs';
import { beyondUnlockPreview } from '../common/unlock-preview.mjs';

const kinds={
    count:['줄 증감','일반 옵션 한 줄을 추가하거나 잃습니다. 각각 50%입니다.'],
    edge:['극값','무작위 일반 옵션 한 줄이 최솟값 또는 최댓값이 됩니다. 각각 50%입니다.'],
    tier:['등급 변동','무작위 일반 옵션 한 줄의 등급이 한 단계 올라가거나 내려갑니다. 각각 50%입니다.'],
    base:['기본 옵션 교체','보조 기본 옵션 한 줄을 임의 옵션으로 바꿔 고정합니다.']
};
const colors={fire:'화염',cold:'냉기',light:'번개',chaos:'카오스',damage:'피해'};
export function specialTitle(item,c,t) {
    if(c.kind)return t(kinds[c.kind][0]);
    if(c.region==='birth')return t('보스전 접미어 새김');
    const label=c.mode?t('수확 교체')+' '+t(colors[c.mode]):t('기본 옵션으로 옮기기');
    return label+'  '+lineText(item.stats[c.index]);
}

export function specialPreview(d,item,c) {
    const t=d._t;
    if(c.kind){
        const before=c.kind==='base'?item.baseStats:shownAffixes(d,item);
        return [before.map(lineText).join(' / '),t(kinds[c.kind][1])+' '+t('타락 유지, 장비당 한 번')];
    }
    if(c.region==='birth')return [(item.backLines||[]).map(lineText).join(' / ')||t('일반 접미어만 적용 중'),
        t('보스가 살아 있는 동안 일반 접미어 최대 {n}줄을 새로 뽑은 접미어로 대체합니다. 기존 보스용 옵션은 사라집니다.',{n:c.n})];
    const line=item.stats[c.index];
    if(c.mode)return [lineText(line),t('같은 쪽의 {tier}등급 수확 옵션 중 하나로 교체합니다.',{tier:line.tier})+' '+c.candidates.map(name=>t(name)).join(' / ')];
    return [lineText(line),t('수치 그대로 빈 기본 옵션에 고정합니다. 추가 옵션 한 칸이 비며 같은 효과는 다시 붙지 않습니다.')];
}

function sourceNotes(item,t) {
    const lines=[];
    const find=forgeWindows.find(([key])=>key===item.regionFind);
    if(item.regionFind==='votive')lines.push(t('순교목  신성 옵션 수치 50% 증가, 추가 옵션 1줄 소실, 타락'));
    else if(item.regionFind==='remembrance')lines.push(t('회상목  기본 옵션 1줄 감소, 뒤집힌 나이테로 한 줄만 반전 가능'));
    else if(item.regionFind==='crossGrain')lines.push(t('엇결 장비  기본 옵션 1줄 감소, 추가 옵션 1줄이 최댓값으로 고정됨'));
    else if(find)lines.push(t(find[1])+'  '+t(find[2]));
    return lines;
}

export function workNotes(item,t) {
    const lines=sourceNotes(item,t).map(note=>gearNote('craft',t('출처'),note));
    if(item.blankBase)lines.push(gearNote('craft',t('빈 기본 옵션'),t('추가 옵션 1줄을 기본 옵션으로 고정 (고동치는 심재 1개, 황금 관절 3개)')));
    if(item.baseStats?.some(s=>s.settled))lines.push(gearNote('craft',t('기본 옵션 고정')));
    if(item.emberWorked)lines.push(gearNote('craft',t('타락 재세공 완료')));
    if(item.dualBirth)lines.push(gearNote('craft',t('두 얼굴'),t('최초의 손자국으로 보스전 접미어 새김 가능')));
    if(item.backLines?.length)lines.push(gearNote('active',t('보스전 접미어'),t('일반 접미어 대신 적용')+'  '+item.backLines.map(lineText).join(' / ')));
    return lines.concat(latentNotes(item,t));
}

function latentNotes(item,t) {
    if(!item.latent?.length) return [];
    const lines=byAffixSide(item.latent,line=>line.side).map(s=>gearNote(s.side==='prefix'?'prefix':'suffix',
        s.side==='prefix'?t('잠재 접두어'):t('잠재 접미어'),lineText(s)+'  T'+s.tier));
    lines.push(gearNote('dormant',t('미적용'),item.latent.length===1
        ? t('해당 쪽에 빈칸이 있을 때 수액 봉오리로 발현')
        : t('수액 봉오리로 빈칸에 1줄만 발현. 양쪽이 비면 각 50%, 나머지는 소멸')));
    return lines;
}

export function workList(d) {
    const t=d._t,esc=d.escapeHTML;
    const rows=forgeWindows.filter(([key])=>!beyondUnlockPreview(workLoops[key],d.game.season)).map(([key,name,detail])=>{
        const n=workLoops[key];
        const label=t(name)+'  '+t(detail);
        return '<div>'+esc(t('루프 {n}',{n})+'  '+label)+'</div>';
    });
    if(!rows.length)return '';
    return '<details><summary>'+t('지역 장비와 제작 해금')+'</summary>'+rows.join('')+'</details>';
}
