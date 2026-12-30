import { materialButton } from './crafting-materials.mjs';
import { palmKeys, storyHuntNames, storyPrizes, storyPrizeChance } from '../data/story-materials.mjs';
import { unlockedStoryHunts } from '../domain/story-hunt-plan.mjs';
import { finishHeld } from '../data/equipment-finishes.mjs';
/** One slot: the picture, the held count in the corner, and the name, count and short effect on hover (stashTip).
* data-info-tooltip-anchor: js/ui.js's mousemove guard keeps the card while the pointer stays on the slot. */
function traceLabel(ctx,key) {
    if (!palmKeys.includes(key)) return '';
    const short=ctx.deps.ORB_DB[key].name.split('의 ')[0];
    return '<small class="cl-hand-label">'+esc(ctx,ctx.deps._t(short))+'</small>';
}
export function stashCellHtml(ctx, key, picked, shortcut=false) {
    if (!ctx.deps.craftingCatalogUi.visible(key)) return '<span class="cl-stash-cell is-blank" aria-hidden="true"></span>';
    const amount = finishHeld(ctx.deps.game.currencies,key), name = ctx.deps.craftingCatalogUi.name(key), omen = ctx.deps.CRAFT_OMENS.keys.includes(key);
    const on = omen ? picked.omen === key : picked.recipe === key;
    const count = amount.toLocaleString(ctx.deps.i18n.locale), held = (0, ctx.deps._t)('보유 {currencies}', { currencies: count });
    return `<button type="button" id="cl-${shortcut?'quick':'stash'}-${key}" class="cl-stash-cell${amount ? '' : ' is-empty'}${on ? ' is-on' : ''}" data-theme="${ctx.deps.craftingCatalogUi.theme(key)}"
            ${omen ? 'data-omen' : 'data-recipe'}="${key}" aria-pressed="${on}" aria-label="${esc(ctx, name)}, ${esc(ctx, held)}" data-info-tooltip-anchor="1"
            onpointerenter="craftingStashUi.tip(event,'${key}')" onpointerleave="hideInfoTooltip()"><img src="${esc(ctx, ctx.deps.ORB_DB[key].icon)}" alt="" draggable="false">${traceLabel(ctx,key)}${amount ? `<b>${count}</b>` : ''}</button>`;
}

/** The hover card of a slot, mouse only (2026-11-07 사용자: 재화별 툴팁에도 색감): the name in its own colour on its theme's tone
* (css/crafting-workspace.css .cl-stash-tip), the held count (red when none), and the effect with its keywords coloured as in the
* currency list (craftingCatalogUi.description). The card's edge takes the theme's tone. */
export function stashTip(ctx, event, key) {
    if (event.pointerType !== 'mouse') return;
    stashCard(ctx, event, key);
}

/** The same card without the mouse-only gate: the battle screen's currency strip (modules/ui/combat-currency-hud.mjs) shows it on
* hover, and on a tap where a phone sends the mouse events after the touch (2026-11-26 사용자: 제작 재료의 색감). */
export function stashCard(ctx, event, key) {
    const amount = finishHeld(ctx.deps.game.currencies,key);
    const held = (0, ctx.deps._t)('보유 {currencies}', { currencies: amount.toLocaleString(ctx.deps.i18n.locale) });
    const html = `<div class="cl-stash-tip"><div class="tooltip-title">${ctx.deps.craftingCatalogUi.styledName(key)}</div>`
        + `<div class="tooltip-line cl-stash-tip-held${amount ? '' : ' is-empty'}">${esc(ctx, held)}</div>`
        + `<div class="tooltip-line cl-stash-tip-effect">${ctx.deps.craftingCatalogUi.description(key, true)}</div></div>`;
    const tone = (0, ctx.deps.getComputedStyle)(event.currentTarget).getPropertyValue('--resource-tone').trim();
    (0, ctx.deps.showInfoTooltipHtml)(event.clientX, event.clientY, html, tone || '#a98546', `stash:${key}:${amount}`);
}

export function stashGroupHtml(ctx, group, picked) {
    return `<div class="cl-stash-group" style="--cl-stash-cols:${group.cols}"><small>${esc(ctx, (0, ctx.deps._t)(group.label))}</small>${group.keys.map(key => stashCellHtml(ctx, key, picked)).join('')}</div>`;
}

/** A tab: its currency's picture and name, and a gold mark when the chosen currency or the armed omen is in it. */
export function stashTabHtml(ctx, tab, current, picked) {
    const keys = tab.groups.flatMap(group => group.keys);
    const marked = keys.includes(picked.recipe) || keys.includes(picked.omen) || (tab.id==='harvest' && picked.harvest && picked.harvest!=='none');
    const icon=tab.id==='harvest'?ctx.deps.stumpBox.harvestPriceIcon(ctx.deps.getSporeCraftPriceKey('fire')):ctx.deps.ORB_DB[tab.icon].icon;
    return `<button type="button" id="cl-stash-tab-${tab.id}" class="cl-stash-tab${marked ? ' has-pick' : ''}" role="tab" data-theme="${tab.id}" data-stash-tab="${tab.id}"
            aria-selected="${tab === current}" aria-controls="cl-stash-page"><img src="${esc(ctx, icon)}" alt="" draggable="false"><span>${esc(ctx, (0, ctx.deps._t)(tab.label))}</span></button>`;
}

function quickMethods(ctx,picked) {
    const t=ctx.deps._t, visible=ctx.deps.craftingCatalogUi.visible;
    const keys=[...new Set([...picked.recent,'formlessDew','sapBud','goldenRule','pruningShears','blessing'])].filter(visible).slice(0,5);
    if(!keys.length)return '';
    return '<div class="cl-shortcuts" role="group" aria-label="'+esc(ctx,t('최근 선택과 기본 재화'))+'"><small>'+t('빠른 선택')+'</small><div class="cl-recent">'
        +keys.map(key=>stashCellHtml(ctx,key,picked,true)).join('')+'</div></div>';
}

function harvestStock(ctx,picked) {
    const {stumpBox:box,STUMP_BOX_HARVEST_CRAFT:rule,STUMP_BOX_COLORS:colors,game,_t:t}=ctx.deps;
    const modes=ctx.deps.getAvailableSporeCraftModes();
    const stock=(mode,price,label,tone)=>{
        const held=box.harvestPriceHeld(game,price);
        const ready=mode==='root'?ctx.deps.contentProgression.isUnlocked('advancedSpores'):modes.includes(mode);
        return `<button type="button" class="cl-stock${held?'':' is-empty'}" data-stock-mode="${mode}"
            aria-pressed="${mode===picked.harvest}" ${!ready||!held||picked.materialOnly?'disabled':''}>
            <img src="${esc(ctx,box.harvestPriceIcon(price))}" alt=""><span style="color:${tone}">${esc(ctx,label)}</span>
            <b>${held.toLocaleString(ctx.deps.i18n.locale)}</b></button>`;
    };
    const rows=Object.entries(rule.colors).map(([mode,color])=>
        stock(mode,ctx.deps.getSporeCraftPriceKey(mode),t(colors[color].label),colors[color].tone));
    rows.push(stock('root',box.harvestPriceKey(rule.riftKind),t('뿌리'),'var(--cl-gold)'));
    return '<div class="cl-harvest-stock">'+rows.join('')+'</div><small class="cl-stock-note">'+
        t('사용 가능한 식물 수입니다. 뿌리는 속성별 수량에 포함됩니다.')+'</small>';
}

function huntFocusNote(ctx,focus) {
    const { game, _t, ORB_DB } = ctx.deps;
    if (!focus) return _t('다음 탐험부터 우선 등장 / 전용 최상위 재화 확률 2배');
    if (focus==='birth' && !game.journalEntries.includes('rival_masterwork')) return _t('탄생 우선 / 완성작 처치 후 빈손 등장');
    return _t('{name} 성공 시 {prize} {chance}%', {
        name:_t(storyHuntNames[focus][1]), prize:_t(ORB_DB[storyPrizes[focus]].name), chance:100*storyPrizeChance.focused
    });
}

function huntFocusHtml(ctx) {
    const {game, _t, ORB_DB} = ctx.deps;
    const kinds = unlockedStoryHunts(game);
    if (!kinds.length) return '';
    const focus = kinds.includes(game.craftingWorkspace.huntFocus) ? game.craftingWorkspace.huntFocus : '';
    const short = { sap:_t('황금 길'), birth:_t('탄생'), sky:_t('하늘') };
    const buttons = kinds.map(kind => {
        const prize = ORB_DB[storyPrizes[kind]];
        const label = esc(ctx, _t(storyHuntNames[kind][0]));
        return `<button type="button" class="psd-btn" data-hunt-focus="${kind}" aria-pressed="${focus === kind}" aria-label="${label} / ${esc(ctx, _t(prize.name))}"><img alt="" src="${esc(ctx, prize.icon)}">${esc(ctx,short[kind])}</button>`;
    });
    const note = huntFocusNote(ctx, focus);
    return `<div class="cl-hunt-focus"><strong>${_t('집중 사냥')}</strong>${buttons.join('')}<small aria-live="polite">${esc(ctx,note)}</small></div>`;
}

function stashPage(ctx,current,picked) {
    if (current.id==='quality' && picked.materialOnly) return huntFocusHtml(ctx);
    if(current.id==='harvest')return harvestStock(ctx,picked)+materialButton(ctx.deps,'harvest');
    const groups=picked.materialOnly?current.groups.slice(0,1):current.groups;
    const slots=groups.map(group=>stashGroupHtml(ctx,group,picked)).join('');
    if(current.id==='quality')return huntFocusHtml(ctx)+slots;
    if(current.id!=='fossil')return slots;
    return slots+materialButton(ctx.deps,'fossil');
}

/**
* @param {{recipe: string, omen: string, jewel?:boolean, harvest?:string, materialOnly?:boolean, recent:string[]}} picked the currency chosen for the craft and the armed omen ('' for none)
* @returns {string} the tab row and the shown tab's slots (first shown: the tab of the chosen currency)
*/
export function stashHtml(ctx, picked) {
    ctx.deps.craftingCatalogUi.capture();
    if (picked.jewel) return jewelStash(ctx,picked);
    const tabs=picked.materialOnly?materialTabs(ctx):ctx.state.TABS;
    const current = tabs.find(tab => tab.id === ctx.state.shownTab) || stashTabOf(ctx, picked.recipe) || tabs[0];
    if(!picked.materialOnly)ctx.state.shownTab = current.id;
    const recent=picked.materialOnly?'':quickMethods(ctx,picked);
    return `${recent}<div class="cl-stash-box" id="cl-stash-box"><div class="cl-stash-tabs" role="tablist" aria-label="${esc(ctx, ctx.deps._t('재화 보관함'))}">${tabs.map(tab => stashTabHtml(ctx, tab, current, picked)).join('')}</div>
            <div class="cl-stash" id="cl-stash-page" role="tabpanel" aria-labelledby="cl-stash-tab-${current.id}">${stashPage(ctx,current,picked)}</div></div>`;
}

function materialTabs(ctx) {
    const available = ['harvest','fossil'];
    if (unlockedStoryHunts(ctx.deps.game).length) available.push('quality');
    return available.map(id=>ctx.state.TABS.find(tab=>tab.id===id));
}

function jewelStash(ctx,picked) {
    const key='skyDew';
    if (!ctx.deps.craftingCatalogUi.visible(key)) return '';
    return '<div class="cl-stash-box cl-jewel-stash">'+stashCellHtml(ctx,key,picked)
        +'<span>'+ctx.deps._t('주얼 제작')+' / '+ctx.deps.craftingCatalogUi.styledName(key)+'</span></div>';
}

/** Shows the tab of a currency or the requested tab; an unknown id is ignored. */
export function stashShowTab(ctx, id) {
    const chosen=ctx.state.TABS.find(tab=>tab.id===id)||stashTabOf(ctx,id);
    if(chosen)ctx.state.shownTab=chosen.id;
}

export function esc(ctx, value) { return (0, ctx.deps.escapeHTML)(String(value)); }

export function stashTabOf(ctx, key) { return ctx.state.TABS.find(tab => tab.groups.some(group => group.keys.includes(key))); }
