import { affixKindName, affixKindBadge, storedKind, storedAffixBadge, byAffixSide, shownAffixes, workspaceAffixList } from './equipment-affix-kind.mjs';
import { divineText } from '../common/offering.mjs';
import { materialButton } from './crafting-materials.mjs';
import { openLines } from '../common/season-gear.mjs';
import { storyControls, storyResult } from './story-gear-actions.mjs';
import { storyItemLine } from './story-gear-lines.mjs';
import { isJewel } from '../common/bag-item-shape.mjs';
import { finishHeld, finishEffectText } from '../data/equipment-finishes.mjs';
import { finishControls } from './weapon-finishes.mjs';
import { esc, selected, matches, workspaceCoin, workspaceGoalChoice, workspaceGoalTags, workspaceGoalOptions, workspaceArmedOmen, workspaceSporeReason, workspaceSideEffect, workspaceUsedOmen, workspaceAutoReason } from './crafting-workspace-selection.mjs';

export function workspaceAffixValue(ctx, stat, value, exactRange=false) {
    const fractional=['resPen','physIgnore','leech','spellLeech','regen','regenSuppress','leechRateCap','leechTotalCap','leechInstanceCap'].includes(stat.id)
        || [stat.val,stat.valMin,stat.valMax].some(number=>Number.isFinite(number)&&!Number.isInteger(number));
    return fractional?Number(value).toFixed(exactRange?2:1).replace(/(\.\d)0$/,'$1'):(0, ctx.deps.formatValue)(stat.id,value);
}

export function workspaceAffixRange(ctx, stat) {
    if(!Number.isFinite(stat.valMin)||!Number.isFinite(stat.valMax))return '';
    return `[${workspaceAffixValue(ctx, stat,stat.valMin,true)} ~ ${workspaceAffixValue(ctx, stat,stat.valMax,true)}]`;
}

/** ' is-max' when the roll sits at the top of its range (2026-11-08 사용자: 최대 옵션이면 강조). A fixed range ([5 ~ 5]) is always at
* its top, so it is not marked. */
export function workspaceMaxRollClass(ctx, stat) {
    const {val,valMin,valMax}=stat;
    return Number.isFinite(valMin)&&Number.isFinite(valMax)&&valMax>valMin&&val>=valMax-1e-9?' is-max':'';
}

/** One base option in the base line: the name in its stat colour like the added options, the value, its range. */
export function workspaceBaseStatHtml(ctx, item, stat) {
    const sacred=divineText(stat,ctx.deps._t);
    if(sacred)return '<span class="cl-base-stat" style="--cl-affix-tone:var(--skin-accent)">'+esc(ctx,ctx.deps._t('신성')+'  '+sacred)+'</span>';
    return `<span class="cl-base-stat${workspaceMaxRollClass(ctx, stat)}" style="--cl-affix-tone:${(0, ctx.deps.getItemStatToneColor)(stat.id)}"><span class="cl-base-name">${esc(ctx, stat.statName||(0, ctx.deps.getStatName)(stat.id))}</span> `
        +`<b class="cl-base-value">${esc(ctx, (0, ctx.deps.formatSignedValue)(stat.id,stat.val))}</b> <span class="cl-affix-range">${esc(ctx, workspaceAffixRange(ctx, stat))}</span>${ctx.deps.itemInfluencesUi.lineBadgeHtml(item,stat)}</span>`;
}

export function workspaceAffixQuality(ctx, stat, changed) {
    if(!changed||(0, ctx.deps.isFixedEquipmentAffix)(stat))return '';
    const mod=(0, ctx.deps.findStoredEquipmentAffix)(selected(ctx),stat);
    const cap=Math.min((0, ctx.deps.getItemCraftTier)(selected(ctx)),mod?.tierValues?.length||20);
    if(stat.tier>=cap)return 'is-max-tier';
    return stat.tier>=10?'is-high-tier':'';
}

function retentionNote(ctx,stat) {
    if(ctx.state.fossilRetained===stat)return ctx.deps._t('이번 재련에 보존');
    if(stat.lockedByHoney)return ctx.deps._t('벌꿀 고정');
    if(stat.lockedByRift)return ctx.deps._t('균열 고정');
    return ctx.deps.equipmentCrafting.keptOnReroll(selected(ctx),stat)?ctx.deps._t('다음 재굴림 보존'):'';
}

export function workspaceAffixNotes(ctx, stat, prior, feedback) {
    const { changed, hit, quality } = feedback;
    return [retentionNote(ctx,stat),
        changed&&prior?(0, ctx.deps._t)('이전 +{prior}', { prior: workspaceAffixValue(ctx, prior,prior.val) }):'',hit?'목표 일치':'',
        quality==='is-max-tier'?'최고 티어':'',ctx.deps.emberCorruptionUi.scaleNote(stat)].filter(Boolean)
        .map(note=>note==='목표 일치'?'<strong class="cl-goal-match">목표 일치</strong>':esc(ctx, note)).join(', ');
}

export function workspaceAffixHtml(ctx, stat, index) {
    const prior=ctx.state.last?.before.stats.find(row=>row.id===stat.id);
    const changed=ctx.state.last && JSON.stringify(prior)!==JSON.stringify((0, ctx.deps.copyCraftResultStat)(stat));
    const hit=ctx.state.goal.rules.some(rule=>ctx.deps.equipmentLootPolicy.lineMatchesRule(stat,rule));
    const quality=workspaceAffixQuality(ctx, stat,changed);
    const rift=stat.id==='fossilRiftBlank'||stat.id==='fossilRiftAmp';
    const effect=rift?ctx.deps._t(stat.statName):finishEffectText(stat,ctx.deps._t);
    const name=ctx.deps._t(stat.statName||(0, ctx.deps.getStatName)(stat.id));
    const value=stat.craftSource==='fossil'?ctx.deps.formatValue(stat.id,stat.val):workspaceAffixValue(ctx,stat,stat.val);
    return `<li class="cl-affix ${hit?'is-target':''} ${changed?'is-changed':''} ${quality}" data-affix="${index}">
            <div><span style="--cl-affix-tone:${(0, ctx.deps.getItemStatToneColor)(stat.id)}">${storedAffixBadge(ctx.deps,selected(ctx),stat)}${effect?esc(ctx,effect):`${esc(ctx, name)} <span class="cl-affix-value${workspaceMaxRollClass(ctx, stat)}"><b>+${esc(ctx, value)}</b> <span class="cl-affix-range">${esc(ctx, workspaceAffixRange(ctx, stat))}</span></span>`}</span>
            <span class="cl-tier">${(0, ctx.deps.getItemAffixTierHtml)(stat)}${ctx.deps.itemInfluencesUi.lineBadgeHtml(selected(ctx),stat)}</span></div>
            <small>${workspaceAffixNotes(ctx, stat,prior,{changed,hit,quality})}</small></li>`;
}

/** 허리띠의 액막이 칸 수(축복의 꽃잎이 다시 굴린다, js/colony-wards.js rerollBelt): 기본 옵션 줄 맨 앞에 "액막이 칸 +2 [1 ~ 3]". */
export function workspaceWardSlotsText(ctx, item) {
    const slots=ctx.deps.colonyWards.beltRoll(item),range=ctx.deps.COLONY_WARD_RULES.beltSlots;
    return slots?(0, ctx.deps._t)('액막이 칸 +{slots} [{min} ~ {max}]', { slots, min: range.min, max: range.max }):'';
}

export function workspaceFoldButton(id, label) {
    return `<button type="button" class="cl-fold-toggle" id="cl-toggle-${id}" aria-controls="cl-${id}" aria-expanded="false">${label}</button>`;
}

function locateItemButton(ctx) {
    const t = ctx.deps._t;
    return `<button type="button" class="cl-locate-item" data-tip="${esc(ctx,t('장비 창에서 이 아이템을 선택합니다.'))}" onclick="equipmentInventoryInteraction.revealCraftItem()">${esc(ctx,t('위치 보기'))}</button>`;
}

function jewelTarget(ctx,item) {
    const d=ctx.deps,t=d._t;
    const stats=item.stats.map(stat=>{
        const name=t(stat.statName||d.getStatName(stat.id));
        return '<li class="cl-affix"><div><span>'+esc(ctx,name)+' <b>'+esc(ctx,d.formatSignedValue(stat.id,stat.val))+'</b></span></div></li>';
    });
    const art=esc(ctx,d.bagItems.jewelArt(item)),name=esc(ctx,d.getItemDisplayName(item));
    const detail=storyItemLine(item,t) || '<div class="tooltip-line">'+t('나이테 없음')+'</div>';
    return `<section id="forge-item-display" class="cl-item">
        <div class="cl-item-head"><div class="cl-art"><img src="${art}" alt=""></div>
        <div><small>${t('제작 중인 주얼')}</small><h2>${name}</h2><span>${t('하늘 이슬로 나이테를 새기거나 키웁니다.')}</span></div>${locateItemButton(ctx)}</div>
        <div class="cl-target-row">${ctx.state.adapter.targetControls()}${workspaceFoldButton('item-options',t('상세'))}</div>
        <div id="cl-item-options"><div class="cl-story-current">${detail}</div>
        <div class="cl-section-title">${t('주얼 옵션')}</div><ul class="cl-affixes">${stats.join('')}</ul></div></section>`;
}

export function workspaceItemHtml(ctx) {
    const item=selected(ctx);
    if(isJewel(item))return jewelTarget(ctx,item);
    const sources=new Set(item.stats.map(stat=>ctx.deps.equipmentCrafting.getSource(stat)));
    return `<section id="forge-item-display" class="cl-item ${matches(ctx, item)?'goal-hit':''}"><div class="cl-item-head"><div class="cl-art"><img src="${esc(ctx, (0, ctx.deps.getEquipmentGridVisualAsset)(item))}" alt="${esc(ctx, (0, ctx.deps.getItemSlotDisplayLabel)(item))}"></div>
            <div><small>${(0, ctx.deps._t)('제작 중인 장비 &ensp; T{item}', { item: (0, ctx.deps.getItemCraftTier)(item) })}</small><h2>${esc(ctx, (0, ctx.deps.getItemDisplayName)(item))}${ctx.api.imprintMark(item)}</h2>${ctx.deps.itemInfluencesUi.tagsHtml(item)}<span>${(0, ctx.deps._t)('{baseName} &ensp; 추가 옵션 {item}/{cap}', { baseName: esc(ctx, (0, ctx.deps._t)(item.baseName)), item: (0, ctx.deps.getItemExplicitOptionCount)(item), cap:openLines(item,6) })}</span></div>${locateItemButton(ctx)}</div>
            <div class="cl-target-row">${ctx.state.adapter.targetControls()}${workspaceFoldButton('item-options', (0, ctx.deps._t)('상세'))}</div><div id="cl-item-options"><div class="cl-sources"><span class="${sources.has('spore')?'filled':''}">${(0, ctx.deps._t)('수확 {value}/1', { value: sources.has('spore')?'1':'0' })}</span><span class="${sources.has('fossil')?'filled':''}">${(0, ctx.deps._t)('화석 {value}/1', { value: sources.has('fossil')?'1':'0' })}</span></div>
            <div class="cl-story-current">${storyItemLine(item,ctx.deps._t)}</div>
            <div class="cl-section-title">${(0, ctx.deps._t)('추가 옵션')}</div><ul class="cl-affixes">${workspaceAffixList(ctx,item)}${item.chaosInfusion?`<li class="cl-affix">${storedAffixBadge(ctx.deps,item,item.chaosInfusion)}${(0, ctx.deps._t)('혼돈 주입 {id} +{chaosInfusion}', { id: esc(ctx, (0, ctx.deps.getStatName)(item.chaosInfusion.id)), chaosInfusion: esc(ctx, workspaceAffixValue(ctx, item.chaosInfusion,item.chaosInfusion.val)) })}</li>`:''}</ul>
            <div class="cl-base">기본 옵션 &ensp; ${[esc(ctx, workspaceWardSlotsText(ctx, item)),...(item.baseStats||[]).map(stat=>workspaceBaseStatHtml(ctx, item,stat))].filter(Boolean).join(' / ')}</div>${workspaceImprintHtml(ctx, item)}${workspaceEncroachmentHtml(ctx, item)}${ctx.deps.emberCorruptionUi.cardHtml(item)}
            ${ctx.state.extras}</div></section>`;
}

/** 기억 조각칼: shown when the hero holds one or the item is engraved (기억 새겨짐). Engrave, restore, and the engraved lines. */
export function workspaceImprintHtml(ctx, item) {
    const have=ctx.deps.game.currencies.memoryImprint||0, imprint=ctx.deps.equipmentCrafting.normalizeImprint(item.imprint);
    if(!have&&!imprint)return '';
    return `<div class="cl-imprint" data-theme="special"><div class="cl-section-title"><span>${(0, ctx.deps._t)('{value}기억 조각칼', { value: workspaceCoin(ctx, 'memoryImprint') })}</span><small>${(0, ctx.deps._t)('보유 {have}', { have })}</small></div>
            <div class="cl-imprint-actions">${workspaceImprintButton(ctx, 'engrave',imprint?'다시 새기기':'지금 옵션 새기기',ctx.deps.equipmentCrafting.engraveReason(ctx.deps.game,item))}${imprint?workspaceImprintButton(ctx, 'restore','새긴 옵션으로 되돌리기',ctx.deps.equipmentCrafting.restoreReason(item)):''}</div>
            ${imprint?`<details><summary>${(0, ctx.deps._t)('기억 새겨짐, 새긴 옵션 {length}줄', { length: imprint.stats.length })}</summary><ul>${shownAffixes(ctx.deps,item,imprint.stats).map(stat=>`<li>${storedAffixBadge(ctx.deps,item,stat)}${esc(ctx, stat.statName||(0, ctx.deps.getStatName)(stat.id))} +${esc(ctx, workspaceAffixValue(ctx, stat,stat.val))}${(0, ctx.deps.getItemAffixTierHtml)(stat)}</li>`).join('')}</ul></details>`:''}</div>`;
}

export function workspaceGoalHtml(ctx) {
    if(!['add','reroll','fossil','value'].includes(ctx.state.recipe.kind))return '';
    const rule=ctx.state.goal.rules[0]||{statId:'',minTier:0}, choice=workspaceGoalChoice(ctx, rule);
    const tiers=Array.from({length:(choice?.maxTier||0)+1},(_,i)=>i);
    return `<section class="cl-goal"><div class="cl-section-title"><span class="cl-goal-help"><button type="button" id="cl-goal-help" aria-describedby="cl-goal-tooltip">${(0, ctx.deps._t)('목표 옵션')}</button><span role="tooltip" id="cl-goal-tooltip">${(0, ctx.deps._t)('확률은 변경되지 않으며, 목표 옵션 출현 시 강조됩니다. 태그는 그 태그가 붙은 줄 수를 셉니다.')}</span></span></div><div class="cl-goal-fields ${rule.tag?'has-count':''}">
            <label>${(0, ctx.deps._t)('옵션')}<select id="cl-goal-stat">${workspaceGoalTargetOptions(ctx, rule,choice)}</select></label>${workspaceGoalCountHtml(ctx, rule,choice)}
            <label>${(0, ctx.deps._t)('최소 티어')}<select id="cl-goal-tier" ${!choice?'disabled':''}>${tiers.map(tier=>`<option value="${tier}" ${tier===rule.minTier?'selected':''}>${tier===0?(0, ctx.deps._t)('티어 무관'):(0, ctx.deps._t)('T{tier} 이상', { tier })}</option>`).join('')}</select></label></div>${workspaceExtraGoalsHtml(ctx)}</section>`;
}

export function workspaceExtraGoalsHtml(ctx) {
    const rows=ctx.state.goal.rules.slice(1).map((rule,index)=>`<li>${esc(ctx, rule.tag?ctx.deps.AFFIX_TAG_LABELS[rule.tag]+' '+rule.minCount+'줄':(0, ctx.deps.getStatName)(rule.statId))}, ${rule.minTier?'T'+rule.minTier+' 이상':(0, ctx.deps._t)('티어 무관')} <button data-command="remove-goal:${index+1}" aria-label="${(0, ctx.deps._t)('목표 조건 제거')}">${(0, ctx.deps._t)('제거')}</button></li>`).join('');
    const simulator=ctx.deps.contentProgression.status('craftSimulator');
    const combine=rows.length?`<label>${ctx.deps._t('목표 조합')} <select id="cl-goal-match"><option value="all" ${ctx.state.goalMatch==='all'?'selected':''}>${ctx.deps._t('모두 충족')}</option><option value="any" ${ctx.state.goalMatch==='any'?'selected':''}>${ctx.deps._t('하나 이상')}</option></select></label>`:'';
    return `${rows.length?`<ul class="cl-extra-goals">${rows}</ul>`:''}<div class="cl-study-controls"><button type="button" data-command="add-goal" ${ctx.state.goal.rules.length>=3||!ctx.state.goal.rules.length?'disabled':''}>${ctx.deps._t('조건 추가')}</button>${combine}<button type="button" data-command="study" ${simulator.unlocked?'':`disabled data-tip="${esc(ctx, simulator.reason)}"`}>${ctx.deps._t('제작 시뮬레이터{value}', { value: simulator.unlocked?'':ctx.deps._t(' (잠김)') })}</button></div>`;
}

/** Tags the craft can roll first, then single options; a goal it can no longer reach stays listed as the current one. */
export function workspaceGoalTargetOptions(ctx, rule, choice) {
    const key=rule.tag?'tag:'+rule.tag:rule.statId, name=rule.tag?(0, ctx.deps._t)('{AFFIX_TAG_LABELS} 태그', { AFFIX_TAG_LABELS: ctx.deps.AFFIX_TAG_LABELS[rule.tag] }):(0, ctx.deps.getStatName)(rule.statId);
    const retained=!choice&&key?`<option selected disabled value="${esc(ctx, key)}">${(0, ctx.deps._t)('{name} (현재 목표)', { name: esc(ctx, name) })}</option>`:'';
    const tags=workspaceGoalTags(ctx).map(row=>`<option value="tag:${row.id}" ${'tag:'+row.id===key?'selected':''}>${(0, ctx.deps._t)('{name} 태그', { name: esc(ctx, (0, ctx.deps._t)(row.name)) })}</option>`).join('');
    const options=workspaceGoalOptions(ctx).map(row=>`<option value="${row.id}" ${row.id===key?'selected':''}>${esc(ctx, (0, ctx.deps._t)(row.name))}</option>`).join('');
    return `<option value="">${(0, ctx.deps._t)('목표 선택')}</option>${retained}${tags?`<optgroup label="${(0, ctx.deps._t)('태그')}">${tags}</optgroup>`:''}<optgroup label="${(0, ctx.deps._t)('옵션')}">${options}</optgroup>`;
}

export function workspaceGoalCountHtml(ctx, rule, choice) {
    if(!rule.tag)return '';
    const counts=Array.from({length:choice?.maxCount||rule.minCount},(_,i)=>i+1);
    return `<label>${(0, ctx.deps._t)('최소 줄 수')}<select id="cl-goal-count" ${!choice?'disabled':''}>${counts.map(count=>`<option value="${count}" ${count===rule.minCount?'selected':''}>${(0, ctx.deps._t)('{count}줄 이상', { count })}</option>`).join('')}</select></label>`;
}

export function workspaceEncroachmentHtml(ctx, item) {
    if(!item.encroached)return '';
    const stat=item.encroached.chosen;
    if(item.encroached.liberated&&stat)return `<div class="cl-base">${(0, ctx.deps._t)('잠식 {statName} +{id}', { statName: esc(ctx, stat.statName||(0, ctx.deps.getStatName)(stat.id)), id: esc(ctx, (0, ctx.deps.formatValue)(stat.id,stat.val)) })}</div>`;
    if(item.offeringSealed)return `<div class="cl-base">${ctx.deps._t('봉헌 완료  제작 불가')}</div>`;
    return '<div class="cl-base">잠식 미해방 <button type="button" onclick="liberateSelectedEncroachedItem()">해방</button></div>';
}

/** 재화 보관함과 고른 재화. 오른쪽 아래에도 사용 단추가 있다(2026-11-08 사용자: 목표 조건을 많이 달면 아래 단추까지 내려가야 했다). */
function methodOptions(ctx,state) {
    if (ctx.state.recipe.kind==='story') return storyControls(ctx,selected(ctx),state);
    if (ctx.state.recipe.kind==='finish') return finishControls(ctx);
    return workspaceFossilRetentionHtml(ctx)+workspaceSporeHtml(ctx)+workspaceOmenHtml(ctx);
}

export function workspaceMethodsHtml(ctx, state, stopped) {
    const key=ctx.state.recipe.key;
    const cost=workspaceCostText(ctx,state)||ctx.deps.craftingCatalogUi.name(key);
    const reason=state.enabled?'':state.reason;
    const jewel=isJewel(selected(ctx));
    const tabs=jewel?'':workspaceFoldButton('stash-box',ctx.deps._t('재화 보관함'));
    const stash=ctx.deps.craftingStashUi.html({recipe:key,harvest:ctx.state.mode,recent:ctx.state.recent,jewel,omen:workspaceArmedOmen(ctx)?.key||''});
    return `<section class="cl-methods"><div id="cl-currency-picker"><div class="cl-section-title"><span>${ctx.deps._t('재화 보관함')}</span>${tabs}
            <button type="button" id="cl-inventory-open" data-command="inventory" aria-haspopup="dialog">${ctx.deps._t('재화 검색')}</button></div>${stash}</div>
            <p class="cl-method-note" data-theme="${ctx.deps.craftingCatalogUi.theme(key)}"><span class="cl-method-heading"><strong>${(0, ctx.deps._t)('선택 중 &ensp; {styledName}', { styledName: ctx.deps.craftingCatalogUi.styledName(key) })}</strong><small>${(0, ctx.deps._t)('보유 {currencies}', { currencies: finishHeld(ctx.deps.game.currencies,key) })}</small></span>${ctx.deps.craftingCatalogUi.description(key)}</p>${methodOptions(ctx,state)}${fossilPreview(ctx,state)}
            <div class="cl-method-use">
                <div class="cl-use-cost"><small>${esc(ctx,cost)}</small>
                    ${reason?`<small id="cl-use-reason" class="cl-block cl-error" role="status">${esc(ctx,reason)}</small>`:''}</div>
                ${workspacePrimaryButtonHtml(ctx, state,stopped)}
            </div></section>`;
}

export function workspaceFossilLineLabel(ctx, stat) {
    const name = ctx.deps._t(stat.statName || ctx.deps.getStatName(stat.id));
    const kind = ctx.deps.equipmentCrafting.storedAffixKind(selected(ctx),stat);
    return `${affixKindName(ctx.deps._t,kind)}  ${name} ${workspaceAffixValue(ctx, stat, stat.val)} (T${stat.tier})`;
}

function workspaceFossilRetentionHtml(ctx) {
    if (ctx.state.recipe.key !== 'fossilOld') return '';
    const {_t, equipmentCrafting} = ctx.deps;
    const retained = ctx.state.fossilRetained;
    const {rows, reason} = equipmentCrafting.inspectFossilRetention(selected(ctx));
    const stale = retained && !rows.some(row => row.stat === retained);
    if (!rows.length && !stale) return reason ? `<p class="cl-addon-note">${esc(ctx, reason)}</p>` : '';
    const options = rows.map(({stat, index}) =>
        `<option value="${index}" ${stat===retained?'selected':''}>${esc(ctx, workspaceFossilLineLabel(ctx,stat))}</option>`).join('');
    const missing = stale ? `<option value="stale" selected disabled>${_t('보존할 일반 옵션을 다시 선택하세요.')}</option>` : '';
    return `<label class="cl-spore cl-fossil-retention">${_t('보존할 옵션')}<select id="cl-fossil-retained">
        <option value="">${_t('보존 없이 재련')}</option>${options}${missing}</select></label>
        <p class="cl-addon-note">${esc(ctx, reason || _t('기본 재련은 최대 4~5줄, 한 줄을 보존하면 최대 3~4줄입니다.'))}</p>
        <p class="cl-addon-note">${_t('첫 새 수치 옵션에 황금 세공 5%. T10 이상이면 이 중 5%는 최대치의 130%로 별빛 세공.')}</p>`;
}

export function workspaceAddonNote(ctx, reason, effect, clear='', shortage=false) {
    return `<p class="cl-addon-note ${shortage?'is-shortage':''}" aria-live="polite">${esc(ctx, effect)}${reason?`<br>${esc(ctx, reason)}`:''}${clear}</p>`;
}

function workspaceSporeNote(ctx) {
    const reason=workspaceSporeReason(ctx,ctx.state.mode);
    const {_t:t,game,stumpBox:box}=ctx.deps;
    const price=ctx.deps.getSporeCraftPriceKey(ctx.state.mode);
    const count=box.harvestPriceHeld(game,price);
    const effect=t('{SPORE_LABELS} 계열 옵션 1줄 보장',{SPORE_LABELS:t(ctx.state.SPORE_LABELS[ctx.state.mode])});
    return `<div class="cl-active-plant">
        <img src="${esc(ctx,box.harvestPriceIcon(price))}" alt="">
        <div aria-live="polite">${esc(ctx,effect)}<small class="${reason?'cl-block':''}">${esc(ctx,reason||t('보유 {currencies}',{currencies:count}))}</small></div>
        <button type="button" data-material="harvest" aria-haspopup="dialog" aria-controls="cl-materials">${t('변경')}</button>
        <button type="button" data-command="clear-spore" aria-label="${t('수확 사용 해제')}">${t('해제')}</button></div>`;
}

export function workspaceSporeHtml(ctx) {
    if(!ctx.deps.isSporeCraftEquipment(selected(ctx))||!['add','reroll'].includes(ctx.state.recipe.kind))return '';
    if(ctx.state.mode!=='none')return workspaceSporeNote(ctx);
    const available=ctx.deps.getAvailableSporeCraftModes().some(value=>value!=='none'&&ctx.deps.hasSporeCraftCost(value));
    return available?materialButton(ctx.deps,'harvest'):'';
}

/** [value, label] for omen keys in a select: 허기 twice (접두, 접미). count(key) adds the held number. */
export function workspaceOmenOptions(ctx, keys, count=()=>'') {
    return keys.flatMap(key=>{const name=(0, ctx.deps._t)(ctx.deps.ORB_DB[key].name)+count(key);
        return ctx.deps.CRAFT_OMENS.effects[key].effect==='side'?[[`${key}:prefix`,(0, ctx.deps._t)('{name}, 접두', { name })],[`${key}:suffix`,(0, ctx.deps._t)('{name}, 접미', { name })]]:[[`${key}:prefix`,name]];});
}

/** 제작 뿌리 칸(data/items.js CRAFT_OMENS): 뿌리를 가졌을 때만. 아래 줄은 지금 고른 재화에 쓰이는지. */
export function workspaceOmenHtml(ctx) {
    const owned=ctx.deps.CRAFT_OMENS.keys.filter(key=>(ctx.deps.game.currencies[key]||0)>0), armed=workspaceArmedOmen(ctx);
    if(!owned.length)return '';
    const value=armed?`${armed.key}:${armed.side}`:'';
    const options=[['','사용 안 함'],...workspaceOmenOptions(ctx, owned,key=>` (${ctx.deps.game.currencies[key]})`)];
    const note=workspaceOmenNote(ctx, armed);
    return `<label class="cl-spore" data-theme="omen"><span>${(0, ctx.deps._t)('{value}뿌리 함께 사용', { value: armed?workspaceCoin(ctx, armed.key):'' })}</span><select id="cl-omen">${options.map(([key,label])=>`<option value="${key}" ${key===value?'selected':''}>${esc(ctx, label)}</option>`).join('')}</select></label>${note}`;
}

export function workspaceOmenNote(ctx, armed) {
    if(!armed)return '';
    const spec=ctx.deps.equipmentCrafting.omenSpec(armed.key,armed.side);
    const action=ctx.deps.equipmentCrafting.resolveAction(ctx.state.recipe.key,selected(ctx).rarity);
    const reason=ctx.deps.equipmentCrafting.omenReason(selected(ctx),action,spec,ctx.state.mode);
    const effect=spec.effect==='side'?workspaceSideEffect(ctx, spec):ctx.deps.ORB_DB[armed.key].desc;
    return workspaceAddonNote(ctx, reason,effect);
}

function workspaceCostText(ctx,state) {
    if(ctx.state.recipe.kind==='story')return state.row&&!state.shortage ? ctx.deps._t('{name} {amount}개 소모',{name:ctx.deps.craftingCatalogUi.name(state.row.key),amount:state.row.cost}):'';

    const pieces=[ctx.deps._t('{name} 1개 소모',{name:ctx.deps.craftingCatalogUi.name(ctx.state.recipe.key)})];
    if((0, ctx.deps.isSporeCraftEquipment)(selected(ctx))&&['add','reroll'].includes(ctx.state.recipe.kind)&&ctx.state.mode!=='none') {
        pieces.push(`${ctx.deps.stumpBox.harvestPriceName((0, ctx.deps.getSporeCraftPriceKey)(ctx.state.mode))} 1`);
    }
    const omen=workspaceUsedOmen(ctx);
    if(omen)pieces.push(`${(0, ctx.deps._t)(ctx.deps.ORB_DB[omen.key].name)} 1`);
    if(['enchantedHoney','venomStinger','voidChisel','ouroboros','oceanRerollShard'].includes(ctx.state.recipe.key))return '';
    return pieces.join(' + ');
}

export function workspacePreviousOptionsHtml(ctx) {
    if(!ctx.state.last)return '';
    return `<details><summary>${(0, ctx.deps._t)('이전 옵션 보기')}</summary>${byAffixSide(ctx.state.last.before.stats,stat=>previousKind(ctx,stat)).map(stat=>`<div>${affixKindBadge(ctx.deps,previousKind(ctx,stat))}${esc(ctx, stat.statName||(0, ctx.deps.getStatName)(stat.id))} +${esc(ctx, workspaceAffixValue(ctx, stat,stat.val))}, T${stat.tier||0} <small>${esc(ctx, workspaceAffixRange(ctx, stat))}</small></div>`).join('')}</details>`;
}

function primaryLabels(ctx) {
    const t=ctx.deps._t;
    const name=t(ctx.deps.ORB_DB[ctx.state.recipe.key].name);

    return {label:t('{name} 1회 사용',{name}),text:t('1회 사용')};
}

/** The same primary action stays in view for manual use, stopping and goal confirmation. */
export function workspacePrimaryButtonHtml(ctx, state, stopped) {
    if(ctx.state.auto)return `<button data-command="stop" class="cl-primary cl-stop">${(0, ctx.deps._t)('자동 사용 중지 {runCount}/{limit}회', { runCount: ctx.state.runCount, limit: ctx.state.limit })}</button>`;
    if(stopped)return '<button data-command="ack" class="cl-primary">목표 옵션 확인</button>';
    const {label,text}=primaryLabels(ctx);
    return `<button data-command="craft" data-craft-resource="${ctx.state.recipe.key}" class="cl-primary" aria-label="${esc(ctx,label)}" ${!state.enabled&&state.reason?'aria-describedby="cl-use-reason"':''} ${ctx.state.busy||!state.enabled?'disabled':''}>${ctx.state.busy?ctx.deps._t('사용 중…'):esc(ctx,text)}</button>`;
}

export function workspaceActionHtml(ctx, state) {
    if(ctx.state.auto||!['reroll','add','fossil'].includes(ctx.state.recipe.kind))return '';
    return workspaceAutoControlsHtml(ctx, state);
}

export function workspaceAutoControlsHtml(ctx, state) {
    const reason=workspaceAutoReason(ctx);
    return `<div class="cl-auto"><label>${(0, ctx.deps._t)('최대')} <input id="cl-limit" type="number" min="1" max="100" value="${ctx.state.limit}" aria-label="${(0, ctx.deps._t)('자동 사용 최대 횟수')}">${(0, ctx.deps._t)('회')}</label>
            <button data-command="auto" ${ctx.state.busy||!state.enabled||reason?'disabled':''}><span class="px-center">${(0, ctx.deps._t)('목표까지 자동 사용')}</span></button></div>${reason&&ctx.state.goal.rules.length?`<small>${esc(ctx, reason)}</small>`:''}`;
}

/** Signal only a new line or an actual improvement. Keeping a good line or just locking it is silent. */
function prizeLine(ctx,stat,prior,base) {
    if(prior && !(stat.tier>prior.tier || stat.val>prior.val))return '';
    if(!base && ctx.state.goal.rules.some(rule=>ctx.deps.equipmentLootPolicy.lineMatchesRule(stat,rule)))return ctx.deps._t('목표 일치');
    if(workspaceMaxRollClass(ctx,stat))return ctx.deps._t('최대 수치');
    if(base || !(stat.tier>=10) || ctx.deps.isFixedEquipmentAffix(stat))return '';
    return ctx.deps._t('높은 티어');
}

export function craftPrizes(ctx,item) {
    const before=ctx.state.last?.before;
    const hits=new Map();
    if(!before)return hits;
    for(const group of ['stats','baseStats']){
        for(const stat of item[group]||[]){
            const prior=before[group].find(row=>row.id===stat.id);
            const label=prizeLine(ctx,stat,prior,group==='baseStats');
            if(label)hits.set(group+':'+stat.id,label);
        }
    }
    return hits;
}

function changedOptions(ctx) {
    const last=ctx.state.last;
    if(!last || last.meta.storyChanges)return '';
    const {before,after}=last;
    const changes=optionChanges(ctx,before.baseStats,after.baseStats,ctx.deps._t('기본 옵션'));
    changes.push(...optionChanges(ctx,before.stats,after.stats,''));
    return changes.length?'<ul class="cl-delta">'+changes.join('')+'</ul>':'';
}

function previousKind(ctx,stat) {
    const {meta,before}=ctx.state.last;
    return meta.previousKinds?.[before.stats.indexOf(stat)];
}

function sameRoll(prior,stat) {
    return prior && prior.val===stat.val && prior.tier===stat.tier;
}

function optionChanges(ctx,before,after,group) {
    const changes=[];
    const item=selected(ctx);
    const ordered=group?after:byAffixSide(after,(_,index)=>storedKind(ctx.deps,item,item?.stats[index]));
    for(const stat of ordered) {
        const index=after.indexOf(stat);
        const prior=before.find(row=>row.id===stat.id);
        const kind=group?'':storedKind(ctx.deps,item,item?.stats[index]);
        const from=previousKind(ctx,prior);
        const moved=from && from!==kind;
        if(!moved && sameRoll(prior,stat))continue;
        const side=(moved?affixKindBadge(ctx.deps,from)+'→ ':'')+affixKindBadge(ctx.deps,kind);
        changes.push(optionLine(ctx,stat,prior,group,side));
    }
    const removed=before.filter(old=>!after.some(row=>row.id===old.id));
    if(removed.length)changes.push('<li class="cl-lost">'+esc(ctx,ctx.deps._t('제거된 옵션'))+' '+byAffixSide(removed,row=>previousKind(ctx,row)).map(row=>
        affixKindBadge(ctx.deps,previousKind(ctx,row))+esc(ctx,ctx.deps._t(row.statName||ctx.deps.getStatName(row.id)))).join(', ')+'</li>');
    return changes;
}

function optionLine(ctx,stat,prior,group,side) {
    const value=row=>Number.isFinite(row.val)?workspaceAffixValue(ctx,row,row.val)+(row.tier!=null?' T'+row.tier:''):'';
    const name=ctx.deps._t(stat.statName || ctx.deps.getStatName(stat.id));
    const label=group?group+' / '+name:name;
    const from=prior?esc(ctx,value(prior))+' → ':esc(ctx,ctx.deps._t('신규'))+' ';
    const tone=prior&&stat.val<prior.val?'cl-lost':'';
    const prize=ctx.state.prizes?.get((group?'baseStats:':'stats:')+stat.id);
    const tag=prize?'<strong class="cl-prize">'+esc(ctx,prize)+'</strong> ':'';

    return '<li><span>'+side+tag+esc(ctx,label)+'</span><span>'+from+'<b class="'+tone+'">'+esc(ctx,value(stat))+'</b></span></li>';
}

function currentOptions(ctx) {
    const item=selected(ctx);
    if(isJewel(item)||!item.stats.length)return '';
    const lines=shownAffixes(ctx.deps,item).map(stat=>{
        const text=ctx.deps._t(stat.statName || ctx.deps.getStatName(stat.id));
        const keeps=stat===ctx.state.fossilRetained||ctx.deps.equipmentCrafting.keptOnReroll(item,stat);
        const value=Number.isFinite(stat.val)?esc(ctx,workspaceAffixValue(ctx,stat,stat.val)):'';
        const tag=keeps&&ctx.state.recipe.kind==='fossil'?ctx.deps._t('보존')+' ':'';
        return '<li><span>'+storedAffixBadge(ctx.deps,item,stat)+esc(ctx,text)+'</span><span>'+tag+value+' '+ctx.deps.getItemAffixTierHtml(stat)+'</span></li>';
    });
    return '<section class="cl-current"><strong>'+ctx.deps._t('현재 추가 옵션')+'</strong><ul class="cl-delta">'+lines.join('')+'</ul></section>';
}

function fossilPreview(ctx,state) {
    if(!state.enabled || ctx.state.recipe.kind!=='fossil' || ctx.state.recipe.key==='fossilRift')return '';
    const item=selected(ctx);
    const kept=item.stats.filter(stat=>stat===ctx.state.fossilRetained||ctx.deps.equipmentCrafting.keptOnReroll(item,stat));
    if(!item.stats.length)return '';
    return '<small class="cl-fossil-plan">'+ctx.deps._t('기존 추가 옵션 중 {kept}줄 보존, {rolled}줄 재련',{kept:kept.length,rolled:item.stats.length-kept.length})+'</small>';
}

function resultCaption(ctx) {
    const entries=Object.entries(ctx.state.spent);
    const t=ctx.deps._t;
    const cost=entries.map(([key,value])=>esc(ctx,t(ctx.deps.ORB_DB[key]?.name||key))+' '+value).join(', ');
    if(!ctx.state.count)return '';
    return '<div class="cl-session"><b>'+t('{count}회 제작',{count:ctx.state.count})+'</b><small>'+cost+'</small></div>';
}

export function workspaceResultHtml(ctx) {
    const hit=matches(ctx, selected(ctx));
    if(![ctx.state.last,ctx.state.notice,ctx.state.count,hit].some(Boolean))return currentOptions(ctx);
    return `<section class="cl-result ${hit?'goal-hit':''}" aria-live="polite"><div><h3>${(0, ctx.deps._t)('제작 경과')}</h3>
            ${ctx.state.last?.meta.outcome?`<p class="cl-outcome">${esc(ctx, ctx.state.last.meta.outcome)}</p>`:''}
            ${ctx.state.last?ctx.deps.craftingResultUi.getMetaRows(ctx.state.last).map(text=>`<p>${esc(ctx, text)}</p>`).join(''):''}
            ${changedOptions(ctx)}
            ${hit?(0, ctx.deps._t)('<p>목표 옵션을 확보했어요</p>'):''}${ctx.state.notice?`<p>${esc(ctx, ctx.state.notice)}</p>`:''}
            ${ctx.state.last?.meta.storyChanges?storyResult(ctx,ctx.state.last):workspacePreviousOptionsHtml(ctx)}</div>
            ${resultCaption(ctx)}</section>`;
}

export function workspaceImprintButton(ctx, command, label, reason) { return `<button type="button" data-command="${command}" ${reason?`disabled data-tip="${esc(ctx, reason)}"`:''}>${label}</button>`; }
