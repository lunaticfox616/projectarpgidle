import { offeringsPicker, offeringChances } from './offerings.mjs';
import { byAffixSide, storedKind, affixKindName } from './equipment-affix-kind.mjs';
import { regionPlan } from '../domain/region-forging.mjs';
import { workList } from './region-forging.mjs';
import { seasonTools } from '../data/season-forge.mjs';
import { seasonPlan } from '../domain/season-forging.mjs';
import { toolPreview, craftTool } from './season-forging.mjs';
import { isJewel } from '../common/bag-item-shape.mjs';
import { storyMaterials, storyPrizes, palmLessons } from '../data/story-materials.mjs';
import { channelRank, ringRank, socketLink } from '../domain/story-channels.mjs';
import { palmAction } from '../domain/story-gear.mjs';
import { forkPreview, forkChoices, motifHint } from './story-growth-lines.mjs';
import { storyPlan, changeStoryItem } from '../domain/story-retool.mjs';
import { storyEffect, storyOption, pairHelp } from './story-gear-lines.mjs';

export function defaultStoryKey(ctx,item) {
    if (isJewel(item)) return 'skyDew';
    const {craftingCatalogUi}=ctx.deps;
    const seen=storyMaterials.filter(k=>craftingCatalogUi.visible(k));
    const plans=seen.map(key=>({key,plan:storyState(ctx,item,key)}));
    const fits=plans.filter(entry=>entry.plan.options.length);
    return fits.find(entry=>entry.plan.enabled)?.key || fits[0]?.key || seen[0];
}

export function storyState(ctx,item,key) {
    const {game,_t}=ctx.deps;
    const choice=key===ctx.state.recipe.key?ctx.state.storyChoice:'';
    const initial=Object.hasOwn(seasonTools,key)?seasonPlan(ctx.deps,item,key,choice):storyPlan(game,item,key,choice,ctx.deps.stumpBox);
    const plan=regionPlan(ctx.deps,item,key,choice,initial);
    let reason=plan.reason?_t(plan.reason):'';
    if (!reason && plan.shortage) reason=_t('{name} 부족 ({held}/{cost})',{name:ctx.deps.craftingCatalogUi.name(key),held:plan.owned,cost:plan.row.cost});
    if(!reason && plan.missing)reason=_t('{name} 부족 ({held}/{cost})',{name:_t(plan.cost.name),held:plan.cost.held,cost:3});
    return {...plan,reason};
}

function needsConfirmation(item,row) {
    if (Object.values(storyPrizes).includes(row.key)) return true;
    const changes=row.changes;
    if (growthConfirm(changes)) return true;
    if (changes.palmAction) return !!palmAction(item);
    if (changes.ringRelation) return ringRank(item)>0 && item.ringRelation!==changes.ringRelation;
    if (changes.sapRoute) return channelRank(item)>0 && item.sapRoute!==changes.sapRoute;
    return !!changes.skyLink;
}

function growthConfirm(changes) {
    return 'forkIndex' in changes || changes.palmAwake || changes.palmLegacy || changes.skyWeave || changes.sapFlow;
}

function future(item,changes,t) {
    if ('forkIndex' in changes) return forkPreview(item,t);
    return storyEffect({...item,...changes},changes,t);
}

function current(ctx,item,owner,recipe,choice) {
    return owner===ctx.deps.game && ctx.state.recipe===recipe && ctx.state.storyChoice===choice &&
        ctx.deps.getSelectedCraftItem({includeJewel:true})===item && ctx.deps.contentProgression.canOpen('item-tab-craft');
}

async function confirmStory(d,item,row) {
    if (!needsConfirmation(item,row)) return true;
    const t=d._t;
    const name=d.craftingCatalogUi.name(row.key);
    const before=storyEffect(item,row.changes,t);
    const after=future(item,row.changes,t);
    const cost=t('{name} {count}개를 사용합니다.',{name,count:row.cost});
    const prompt=[cost,t('현재')+'  '+before,t('제작 후')+'  '+after].join('\n');
    return d.requestGameConfirmation(prompt,{title:d.getItemDisplayName(item),confirmLabel:t('제작 확정')});
}

export async function craftStory(ctx,item,token,stillAvailable) {
    const d=ctx.deps,owner=d.game,recipe=ctx.state.recipe,choice=ctx.state.storyChoice;
    const plan=storyState(ctx,item,recipe.key);
    if (!plan.enabled) return false;
    if (plan.row.changes.tool) return craftTool(ctx,item,token,stillAvailable,plan);
    const row=plan.row,snapshot=JSON.stringify(item);
    const action=storyOption(item,row,d._t);
    if (!await confirmStory(d,item,row)) return null;
    if (!current(ctx,item,owner,recipe,choice) || !stillAvailable()) return false;
    if (!changeStoryItem(owner,item,snapshot,row,d.stumpBox)) return false;
    token.meta.storyChanges=row.changes;
    token.meta.storyCost=row.cost;
    ctx.state.storyChoice=growthConfirm(row.changes)?'':row.choice;
    d.playerStatCache.invalidate();
    d.updateStaticUI();
    d.addLog(d._t('시즌 제작 완료')+'  '+d.getItemDisplayName(item)+'  '+action,'item');
    return true;
}

function guide(item,key,t) {
    if (key==='skyDew' && isJewel(item)) {
        return t('새로 새긴 나이테는 2단계, 처음부터 나이테가 있던 주얼은 3단계까지 강화합니다. 교체해도 단계와 기존 옵션은 유지됩니다.');
    }
    if (key==='skyDew' && socketLink(item)) return t('홈의 관계만 바뀝니다. 끼운 주얼과 다른 관계를 선택하세요.');
    if (key==='sapElbow') return channelRank(item)===3 ? t('급류는 빠르고 저수는 오래 모읍니다. 조율해도 단계와 연결은 유지됩니다. 치명적인 피해는 막지 못합니다.') :
        t('같은 수로는 강화하고 다른 수로로 교체해도 단계는 유지합니다. 치명적인 피해는 막지 못합니다.');
    if (key==='skySeed') return t('기존 홈과 주얼을 유지합니다. 조합은 한 쌍만 적용하며 겹나이테 조합을 먼저 사용합니다.');
    if (key.startsWith('palmTrace')) return t('손금은 하나만 유지합니다. 기존 장비 옵션과 룬은 그대로 남습니다.');
    return '';
}

export function comparison(ctx,before,after,changes,done) {
    const {_t,escapeHTML}=ctx.deps;
    const line=(label,text)=>'<div><strong>'+_t(label)+'</strong><span>'+escapeHTML(text)+'</span></div>';
    const values=changes.tool && (done?ctx.state.last.meta.toolResult:toolPreview(ctx.deps,before,changes));
    const from=values?values[0]:storyEffect(before,changes,_t);
    const to=values?values[1]:done?storyEffect(after,changes,_t):future(before,changes,_t);
    return '<div class="cl-story-compare">'+line(done?'제작 전':'현재',from)+line(done?'제작 후':'예상 결과',to)+'</div>';
}

function selector(ctx,item,plan) {
    const {escapeHTML,_t}=ctx.deps;
    if (plan.options.length<2 && plan.row) return '<strong>'+escapeHTML(storyOption(item,plan.row,_t))+'</strong>';
    const side=row=>row.changes.tool && Number.isInteger(row.changes.index)
        ? storedKind(ctx.deps,item,item.stats[row.changes.index]) : '';
    const sorted=byAffixSide(plan.options.filter(side),side);
    let i=0;
    const ordered=plan.options.map(row=>side(row)?sorted[i++]:row);
    const label=row=>(side(row)?affixKindName(_t,side(row))+'  ':'')+storyOption(item,row,_t);
    const options=ordered.map(row=>'<option value="'+row.choice+'"'+(row===plan.row?' selected':'')+'>'+escapeHTML(label(row))+'</option>');
    if (!plan.row) options.unshift('<option value="" disabled selected>'+_t('효과 선택')+'</option>');
    return '<label>'+_t('제작 효과')+' <select id="cl-story-option"'+(ctx.state.busy?' disabled':'')+'>'+options.join('')+'</select></label>';
}

function growthGuide(ctx,item,state) {
    const {deps:d,state:{recipe}}=ctx,t=d._t;
    const change=state.row?.changes;
    if (change && 'forkIndex' in change) return t('선택한 분기만 바뀝니다. 다른 부위에 같은 분기가 있으면 두 부위까지 연결됩니다.');
    if (change?.palmLegacy) return t('기억 하나를 교체합니다. 배운 기억과 기존 손금은 사라지지 않습니다.');
    if (change?.palmAwake) return t('각성한 무기를 장착하면 적이 보호막을 더 얻고 한 번 더 따라 합니다. 점화와 중독을 먼저 배우고, 그 외에는 주요 스킬의 속성을 따릅니다.');
    if (change?.skyWeave) return t('현재 함 배치를 새깁니다. 무늬를 바꿔도 단계와 나이테 관계를 유지합니다.');
    return guide(item,recipe.key,t);
}

function extraHelp(ctx,item,state) {
    const {deps:{_t:t,escapeHTML:esc}}=ctx;
    const detail=(title,body)=>'<details><summary>'+t(title)+'</summary>'+esc(body)+'</details>';
    const c=state.row?.changes;
    const pair=pairHelp(item,c,t);
    let html=pair?detail('겹나이테 조합',pair):'';
    if (channelRank(item)===3 && ctx.state.recipe.key==='sapElbow')
        html+=detail('분기별 효과',forkChoices(item,t));
    if (state.board) html+=detail('그루터기 함 배치',motifHint(state.board,t)+'  '+
        t('화염 꽃 셋을 공명시키거나, 카오스 작물 → 냉기 뿌리 → 번개 덩굴을 한 줄로 놓아 상생을 만드세요. 규율과 알비노 중심에서도 전용 무늬가 나옵니다. 나이테가 있어야 새길 수 있습니다.'));
    if (item?.palmAwake) html+=detail('손금 기억',t('첫 무리의 기술을 따라 하는 적을 처치하세요. 배운 기억 {n}/{max}. 같은 손금 2개로 계승합니다.',{n:ctx.deps.game.craftingWorkspace.lessons?.length||0,max:palmLessons.length}));
    return html;
}

export function storyControls(ctx,item,state) {
    const details=extraHelp(ctx,item,state)+workList(ctx.deps);
    if (!state.options?.length) return details;
    const {row}=state;
    if (row?.key==='myrrh') return '<div class="cl-finish-options cl-story-options">'+offeringsPicker(ctx,item,state)+
        comparison(ctx,item,item,row.changes,false)+offeringChances(ctx,item,row.changes)+'</div>';
    const help=state.cost?ctx.deps._t('추가 소모  {name} 3개',{name:ctx.deps._t(state.cost.name)}):growthGuide(ctx,item,state);
    const preview=row?comparison(ctx,item,item,row.changes,false):'';
    return '<div class="cl-finish-options cl-story-options">'+selector(ctx,item,state)+preview+details+
        (help?'<small>'+ctx.deps.escapeHTML(help)+'</small>':'')+'</div>';
}

export function storyResult(ctx,last) {
    const {deps:d}=ctx, {currencyKey,storyCost,storyChanges}=last.meta;
    const paid=d._t('{name} {count}개 사용',{name:d.craftingCatalogUi.name(currencyKey),count:storyCost});
    return '<h3>'+d._t('직전 제작')+'  '+d.escapeHTML([paid,last.meta.storyExtra].filter(Boolean).join(" / "))+'</h3>'+comparison(ctx,last.before.story,last.after.story,storyChanges,true);
}
