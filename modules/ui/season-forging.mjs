import { offeringTitle, offeringPreview } from './offerings.mjs';
import { byAffixSide, storedKind, shownAffixes } from './equipment-affix-kind.mjs';
import { lineText } from '../common/region-work.mjs';
import { applyRegionTool } from '../domain/region-forging.mjs';
import { specialTitle,specialPreview,workNotes } from './region-forging.mjs';
import { cocoonRisk, seasonTools, vacancyPercent } from '../data/season-forge.mjs';
import { riskOf, rareShape } from '../common/season-gear.mjs';
import { applySeasonTool, emberRange } from '../domain/season-forging.mjs';

const invaders={aspd:'공격 속도',dotPctDmg:'지속 피해',move:'이동 속도',pctHp:'최대 생명력 증가',meleePctDmg:'근접 피해',
    physPctDmg:'물리 피해',resPen:'원소 관통',sight:'시야',aoePctDmg:'범위 피해',crit:'치명타 확률',resAll:'모든 저항'};
const shape=(item,t)=>{
    const {prefix,suffix}=rareShape(item,{prefix:3,suffix:3});
    return t('접두어 {prefix}칸, 접미어 {suffix}칸',{prefix,suffix});
};

export function seasonGearLines(item,t) {
    const lines=workNotes(item,t);
    if (item.barkSide) lines.push(t('두 번째 껍질')+'  '+shape(item,t));
    if (Object.hasOwn(invaders,item.rootLine)) lines.push(t('침범 후보  {name}',{name:t(invaders[item.rootLine])}));
    if (item.seasonSeal) lines.push(t('빈칸 {n}개 봉인, 일반 수치 효과 +{pct}%',{n:item.seasonSeal,pct:vacancyPercent[item.seasonSeal]}));
    if (item.twinSplit) lines.push(t('분할됨  재분할 불가'));
    if (item.hiveFixed && item.stats.some(s=>s.lockedByHoney)) lines.push(t('벌집에서 고정된 옵션'));
    if (item.twistedRoll) lines.push(t('뒤틀린 잉걸  타락'));
    if (item.cocoonSpent) lines.push(t('고치 제련 불가'));
    else if (item.cocoonUses) lines.push(t('다음 고치 제련 실패 확률 {pct}%',{pct:riskOf(item)}));
    return lines;
}

export function toolTitle(item,c,t) {
    if(c.tool==='myrrh') return offeringTitle(item,c,t);
    if(c.tool==='reversedRing' && !c.region) return Number.isInteger(c.index)?t(item.stats[c.index].statName):t('전체 반전');
    return regularTitle(item,c,t);
}

function regularTitle(item,c,t) {
    if(c.pair)return c.pair.map(index=>{
        const s=item.stats[index];
        return t(s.statName||s.id)+' T'+s.tier;
    }).join(' ↔ ');
    if(c.region)return specialTitle(item,c,t);
    if (c.side) return shape({barkSide:c.side},t);
    if (c.id) return t('후보 추가  {name}',{name:t(invaders[c.id])});
    if (c.tool==='unfinishedCocoon') return t(item.stats[c.index].statName||item.stats[c.index].id);
    return t(seasonTools[c.tool].name);
}

function valueLines(d,item,c,preview) {
    return byAffixSide(c.indexes,i=>storedKind(d,item,item.stats[i])).map(i=>{
        const s=item.stats[i],label=d._t(s.statName||d.getStatName(s.id));
        if (c.tool==='emptyGrace' && (preview || item.seasonSeal)) {
            const pct=vacancyPercent[c.count];
            return label+' '+Number((s.val*(1+pct/100)).toFixed(2))+' (+'+pct+'%)';
        }
        if (!preview) return label+' '+s.val;
        if (c.tool==='reversedRing') return label+' '+Number((s.valMin+s.valMax-s.val).toFixed(3));
        const {lo,hi}=emberRange(d,item,s);
        return label+' '+lo+'~'+hi;
    }).join(' / ');
}

function nextCocoon(t,risk) {
    const next=cocoonRisk[Math.min(cocoonRisk.indexOf(risk)+1,cocoonRisk.length-1)];
    if (!risk) return t('첫 시도는 확정 성공입니다. 같은 종류의 후보 3개 중 하나를 고릅니다. 다음 실패 확률 {next}%.',{next});
    return t('같은 종류의 후보 3개 중 하나 선택. 실패 {risk}% (해당 줄 삭제, 고치 제련 종료). 성공하면 다음 실패 확률 {next}%.',{risk,next});
}

function ringComparison(d,item,pair,after) {
    const lines=pair.map((index,i)=>{
        const s=item.stats[index];
        const label=(i?d._t('접미'):d._t('접두'))+' '+d._t(s.statName||s.id);
        const now=label+' T'+s.tier+' ('+s.val+')';
        if(after)return [now,now];
        const tier=item.stats[pair[1-i]].tier;
        const {min,max}=d.getListedAffixTierRange(d.findStoredEquipmentAffix(item,s),tier);
        return [now,label+' T'+tier+' ('+(min===max?min:min+'~'+max)+')'];
    });
    return [0,1].map(col=>lines.map(line=>line[col]).join(' / '));
}

export function toolPreview(d,item,c,after=false,twin=null) {
    if(c.tool==='myrrh') return offeringPreview(d,item,c,after);
    return regularPreview(d,item,c,after,twin);
}

function regularPreview(d,item,c,after,twin) {
    if(c.pair)return ringComparison(d,item,c.pair,after);
    const t=d._t;
    if(c.region)return specialPreview(d,item,c);
    if (c.side) return [shape(item,t),shape({barkSide:c.side},t)];
    if (c.id) return [t('침범 없음'),t('다음 제작부터 {name} 등장 가능',{name:t(invaders[c.id])})];
    if (c.tool==='unfinishedCocoon') return cocoonPreview(d,item,c,after);
    if (c.tool==='twinSeed') {
        const half=Math.floor(c.count/2);
        const result=t('추가 옵션 {first}줄과 {second}줄로 분할. 두 장비 모두 재분할 불가.',{first:c.count-half,second:half});
        return [t('추가 옵션 {n}줄',{n:c.count}),twin?result+' '+t('가방에 새 장비 추가'):result];
    }
    const extra=previewNote(c,t);
    return [valueLines(d,item,c,false),extra+valueLines(d,item,c,!after)];
}

function cocoonPreview(d,item,c,after) {
    if (after && item.cocoonSpent) return ['',d._t('실패로 해당 줄이 사라졌습니다. 다른 제작은 가능합니다.')];
    const s=item.stats[c.index];
    const text=d._t(s.statName||d.getStatName(s.id))+' '+s.val;
    return [text,after?d._t('후보 3개 중 하나를 고르세요.'):nextCocoon(d._t,c.risk)];
}

function previewNote(c,t) {
    if(c.tool==='twistedEmber')return t('타락 후 일반 제작 불가')+' ';
    return c.count?t('빈칸 {n}개 영구 봉인',{n:c.count})+' ':'';
}
function extraCost(plan,t) {
    return plan.cost?t('추가 소모  {name} 3개',{name:t(plan.cost.name)}):'';
}

function craftWarning(plan,t) {
    return plan.row.changes.tool==='myrrh'?t('봉헌 후에는 몰약을 포함한 모든 제작이 영구히 불가능합니다.'):extraCost(plan,t);
}

export async function craftTool(ctx,item,token,ready,plan) {
    const d=ctx.deps,t=d._t,row=plan.row,c=row.changes;
    const snapshot=JSON.stringify(item), owner=d.game,recipe=ctx.state.recipe,choice=ctx.state.storyChoice;
    const [before,preview]=toolPreview(d,item,c);
    const title=t(d.ORB_DB[c.tool].name);
    const prompt=[t('{name} 1개를 사용합니다.',{name:title}),craftWarning(plan,t),before,preview].filter(Boolean).join('\n');
    if (!await d.requestGameConfirmation(prompt,{title:d.getItemDisplayName(item),confirmLabel:t('제작 확정')})) return null;
    if (owner!==d.game || recipe!==ctx.state.recipe || choice!==ctx.state.storyChoice || !ready() ||
        d.getSelectedCraftItem({includeJewel:true})!==item || !d.contentProgression.canOpen('item-tab-craft')) return false;
    const result=(c.region?applyRegionTool:applySeasonTool)(d,item,snapshot,row);
    if (!result) return false;
    const after=outcome(d,item,c,result);
    Object.assign(token.meta,{storyChanges:c,storyCost:1,storyExtra:extraCost(plan,t),toolResult:[before,after]});
    ctx.state.storyChoice='';
    d.playerStatCache.invalidate();
    d.updateStaticUI();
    d.addLog(title+'  '+after,'item');
    return true;
}
function outcome(d,item,c,result) {
    if(c.region && c.kind && c.kind!=='base')return shownAffixes(d,item).map(lineText).join(' / ');
    return result.detail??toolPreview(d,item,c,true,result.twin)[1];
}
