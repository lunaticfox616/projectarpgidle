import { beginWorkspaceCraft } from './equipment-affix-kind.mjs';
import { rotHarvestCandidates } from '../domain/equipment-workshop-harvest.mjs';
import { refineGetRotHarvestRefusal } from '../domain/equipment-refinement-admission.mjs';
import { selected, esc } from './crafting-workspace-selection.mjs';

import { renderFossilWorkbench, wireFossilWorkbench, runFossilOrder } from './fossil-workbench.mjs';

export function materialButton(deps,key) {
    const t=deps._t;
    const harvest=key==='harvest';
    if(!harvest&&!deps.contentProgression.isUnlocked('fossil'))return '<small>'+t('화석 제작 해금 필요')+'</small>';
    const label=harvest?t('수확 재화 사용'):t('화석 정제');
    return `<div class="cl-tools"><button type="button" aria-haspopup="dialog" aria-controls="cl-materials" data-material="${key}">${label}</button></div>`;
}

export function openMaterials(ctx, key, stock='') {
    const dialog=ctx.deps.document.getElementById('cl-materials'), harvest=key==='harvest';
    if(ctx.state.busy || dialog.open)return;
    if(ctx.state.auto)ctx.handlers.workspaceStopAuto('');
    dialog.querySelector('#cl-material-title').textContent=harvest?ctx.deps._t('수확 제작'):ctx.deps._t('화석 정제');
    dialog.querySelector('#ui-craft-spore-actions').hidden=!harvest;
    dialog.querySelector('#fossil-materials').hidden=harvest;
    dialog.querySelector('#cl-refine-result').replaceChildren();
    const item=selected(ctx);
    dialog.querySelector('#cl-material-target').textContent=item?ctx.deps.getItemDisplayName(item):ctx.deps._t('아이템 미선택');
    ctx.state.materialItem=item;
    ctx.state.materialOwner=ctx.deps.game;
    if(harvest)openHarvest(ctx,dialog,stock);
    else renderFossilWorkbench(ctx.deps,key);
    dialog.showModal();
    dialog.scrollTop=0;
    const panel=harvest?'#ui-craft-spore-actions':'#ui-fossil-material-actions';
    dialog.querySelector(panel+' .cl-refine-tabs [aria-pressed="true"]')?.focus({preventScroll:true});
}

function openHarvest(ctx,dialog,stock) {
    ctx.state.harvestPane=stock==='root'?'rift':'family';
    const mode=stock||ctx.state.mode;
    ctx.state.plant=mode!=='none'&&ctx.deps.getAvailableSporeCraftModes().includes(mode)?mode:'';
    renderHarvest(ctx,dialog);
}

export function refreshMaterials(ctx) {
    const dialog=ctx.deps.document.getElementById('cl-materials');
    if(!dialog?.open || ctx.state.busy)return;
    if(!isCurrent(ctx)){dialog.close();return;}
    const harvest=dialog.querySelector('#ui-craft-spore-actions');
    if(harvest.hidden)renderFossilWorkbench(ctx.deps);
    else renderHarvest(ctx,dialog);
}

function isCurrent(ctx) {
    return ctx.state.materialOwner===ctx.deps.game && ctx.state.materialItem===selected(ctx);
}

function lockReason(ctx) {
    const {equipmentCrafting:craft,game,_t}=ctx.deps;
    if(!selected(ctx))return _t('먼저 아이템을 선택하세요.');
    if(!ctx.deps.isSporeCraftEquipment(selected(ctx)))return _t('수확 제작은 장비에만 사용할 수 있습니다.');
    return craft.buildLockReason(game)||craft.choiceWaitReason(game);
}

function familyReason(ctx,key,mode='none') {
    const {game,_t,equipmentCrafting,craftCurrencyUse}=ctx.deps;
    const locked=lockReason(ctx);
    if(locked)return locked;
    if(!game.currencies[key])return _t('재화 부족');
    const item=selected(ctx), action=equipmentCrafting.resolveAction(key,item.rarity);
    return craftCurrencyUse.blockReason(item,action)||craftCurrencyUse.addonReason(item,action,mode);
}

const harvestKeys=['formlessDew','sapBud','magicBud'];

function choosePlant(ctx,key,mode) {
    if(!harvestKeys.includes(key)||!mode||mode==='none')return false;
    if(!ctx.deps.getAvailableSporeCraftModes().includes(mode))return false;
    if(familyReason(ctx,key,mode)||!ctx.deps.hasSporeCraftCost(mode))return false;
    ctx.deps.game.sporeCraftModes[key]=mode;
    ctx.deps.queueImportantSave(180);
    ctx.state.mode=mode;
    ctx.handlers.workspacePickResource(key);
    return true;
}

/** Picking stock never applies an item mutation. Ask for a currency only if the current one cannot be paired. */
export function pickStock(ctx,mode) {
    if(mode!=='root'&&choosePlant(ctx,ctx.state.recipe.key,mode))return;
    openMaterials(ctx,'harvest',mode);
}

function plantChoice(ctx,mode) {
    const {stumpBox:box,game,_t,STUMP_BOX_HARVEST_CRAFT:rule,STUMP_BOX_COLORS:colors}=ctx.deps;
    const price=ctx.deps.getSporeCraftPriceKey(mode), count=box.harvestPriceHeld(game,price);
    const color=colors[rule.colors[mode]];
    return `<button type="button" class="cl-material-slot" data-family="${mode}" aria-pressed="${mode===ctx.state.plant}" ${count?'':'disabled'}>
        <img src="${esc(ctx,box.harvestPriceIcon(price))}" alt=""><span style="color:${color.tone}">${esc(ctx,_t(color.label))}</span><b>${count}</b></button>`;
}

function pairReason(ctx,key,mode) {
    if(mode&&!ctx.deps.hasSporeCraftCost(mode))return ctx.deps._t('재료 부족');
    return familyReason(ctx,key,mode||'none');
}

function currencyPair(ctx,key,mode) {
    const {game,_t:t,ORB_DB,craftingCatalogUi:catalog}=ctx.deps;
    const count=game.currencies[key]||0;
    const reason=pairReason(ctx,key,mode);
    const disabled=reason||!mode;
    const label=reason?esc(ctx,t(reason)):catalog.description(key,true);
    const chosen=ctx.state.recipe.key===key&&ctx.state.mode===mode;
    return `<button type="button" class="cl-pair" data-harvest-key="${key}" ${disabled?'disabled':''}>
        <img src="${esc(ctx,ORB_DB[key].icon)}" alt="">
        <span><strong>${esc(ctx,t(ORB_DB[key].name))}</strong> × ${count}<small class="${reason?'cl-block':''}">${label}</small></span>
        ${disabled?'':'<b>'+(chosen?t('선택됨'):t('선택'))+'</b>'}</button>`;
}

function familyPanel(ctx) {
    const {plant}=ctx.state, t=ctx.deps._t;
    const plants=ctx.deps.getAvailableSporeCraftModes().filter(mode=>mode!=='none');
    const rows=plants.map(mode=>plantChoice(ctx,mode)).join('');
    const note=plant?t('{SPORE_LABELS} 계열 옵션 1줄 보장',{SPORE_LABELS:t(ctx.state.SPORE_LABELS[plant])}):t('함께 사용할 식물을 고르세요.');
    return `<div class="cl-material-grid cl-plants">${rows}</div>
        <small class="cl-family-note" role="status">${esc(ctx,note)}</small>
        <h3>${t('함께 쓸 재화')}</h3>
        ${harvestKeys.map(key=>currencyPair(ctx,key,plant)).join('')}
        <small class="cl-pair-note">${t('선택한 재화와 식물은 제작대에서 사용 시 소모됩니다.')}</small>`;
}

function renderHarvest(ctx,dialog) {
    const {contentProgression,_t:t,document}=ctx.deps;
    const root=dialog.querySelector('#ui-craft-spore-actions');
    const advanced=contentProgression.isUnlocked('advancedSpores');
    const pane=advanced?ctx.state.harvestPane:'family';
    const tabs=[['family',t('계열 지정')],['rot',t('부패 수확')],['rift',t('균열 수확')]];
    const choices=tabs.map(([key,label])=>`<button type="button" data-harvest-tab="${key}" aria-pressed="${key===pane}">${label}</button>`);
    const html=(advanced?'<div class="cl-refine-tabs">'+choices.join('')+'</div>':'')+
        (pane==='family'?familyPanel(ctx):advancedHarvest(ctx,pane));
    if(ctx.state.harvestHtml===html)return;
    const focus=document.activeElement;
    const control=focus?.closest('#ui-craft-spore-actions [aria-pressed]');
    root.innerHTML=html;
    ctx.state.harvestHtml=html;
    if(!control)return;
    const selector=control.dataset.harvestTab?'[data-harvest-tab]':'[data-family]';
    root.querySelector(selector+'[aria-pressed="true"]')?.focus({preventScroll:true});
}

function specialReason(ctx,kind) {
    const {game,stumpBox:box,STUMP_BOX_HARVEST_CRAFT:rule,_t}=ctx.deps;
    const locked=lockReason(ctx);
    if(locked)return locked;
    const item=selected(ctx);
    if(kind==='rift'){
        const reason=ctx.deps.equipmentCrafting.getRiftHarvestBlockReason(item);
        if(reason)return reason;
        if(!ctx.deps.getFossilExclusivePool(item).length)return _t('이 장비 슬롯에 붙일 수 있는 화석 전용 옵션이 없습니다.');
        if(!game.currencies.fossil)return _t('미궁 화석이 부족합니다.');
        return box.harvestPriceHeld(game,box.harvestPriceKey(rule.riftKind))?'':_t('뿌리가 부족합니다.');
    }
    const refusal=refineGetRotHarvestRefusal(item);
    if(refusal)return refusal;
    if(!rotHarvestCandidates(item,ctx.deps.ROT_SPORE_STAT_IDS).length)return _t('제거할 원소 계열 옵션이 없습니다.');
    return rule.rot.every(color=>box.harvestPriceHeld(game,box.harvestPriceKey('any',color)))?'':_t('부패 수확에는 화염, 냉기, 번개 식물이 하나씩 필요합니다.');
}

function rotPreview(ctx) {
    const lines=rotHarvestCandidates(selected(ctx),ctx.deps.ROT_SPORE_STAT_IDS);
    const labels=lines.map(({stat})=>ctx.deps._t(stat.statName||ctx.deps.getStatName(stat.id))+' +'+ctx.deps.formatValue(stat.id,stat.val));
    return '<small class="cl-rot-preview">'+esc(ctx,labels.join(', '))+'</small>';
}

function specialPrice(ctx,kind) {
    const {stumpBox:box,STUMP_BOX_HARVEST_CRAFT:rule,game,ORB_DB,_t:t}=ctx.deps;
    const line=(icon,name,count)=>`<span class="cl-price${count?'':' cl-block'}"><img src="${esc(ctx,icon)}" alt="">
        ${esc(ctx,name)}<b>${count} / 1</b></span>`;
    const plant=key=>line(box.harvestPriceIcon(key),box.harvestPriceName(key),box.harvestPriceHeld(game,key));
    const costs=kind==='rot'?rule.rot.map(color=>plant(box.harvestPriceKey('any',color))):
        [line(ORB_DB.fossil.icon,t(ORB_DB.fossil.name),game.currencies.fossil||0),plant(box.harvestPriceKey(rule.riftKind))];
    return '<h3>'+t('소모 재료 (보유/필요)')+'</h3><div class="cl-harvest-price">'+costs.join('')+'</div>';
}

function advancedHarvest(ctx,kind) {
    const t=ctx.deps._t;
    const block=specialReason(ctx,kind);
    const rot=kind==='rot';
    const desc=rot?t('고정되지 않은 원소 옵션 한 줄을 무작위로 제거합니다.'):t('화석 전용 옵션 한 줄을 추가합니다.');
    const preview=rot&&!block?'<h3>'+t('제거 후보')+'</h3>'+rotPreview(ctx):'';
    const label=rot?t('부패 수확 사용'):t('균열 수확 사용');
    return `<div class="cl-special-harvest"><p>${desc}</p>${preview}${specialPrice(ctx,kind)}
        ${block?'<small class="cl-block">'+esc(ctx,t(block))+'</small>':''}
        <button type="button" data-harvest="${kind}" ${block?'disabled':''}>${label}</button></div>`;
}

/** 결과가 잘릴 때만 재료 창 안에서 이동하고 첫 줄은 고정 헤더 아래에 남긴다. */
function revealMaterialRows(dialog,first,last=first) {
    const bottom=last.getBoundingClientRect().bottom-dialog.getBoundingClientRect().bottom+8;
    if(bottom<=0)return;
    const top=first.getBoundingClientRect().top-dialog.querySelector('header').getBoundingClientRect().bottom-5;
    dialog.scrollTop+=Math.max(0,Math.min(top,bottom));
}

function showGains(ctx,dialog,before,summary) {
    const {game,_t,ORB_DB,FOSSIL_DB}=ctx.deps;
    const results=Object.keys(ORB_DB).filter(key=>game.currencies[key]>(before[key]||0));
    const rows=results.map(key=>{
        const count=game.currencies[key]-(before[key]||0);
        const choose=selected(ctx)&&FOSSIL_DB.some(row=>row.key===key);
        const block=choose?ctx.handlers.workspaceResourceState(key)?.reason:'';
        const text=`<img src="${esc(ctx,ORB_DB[key].icon)}" alt="">${esc(ctx,_t(ORB_DB[key].name))} +${count}`;
        if(['fossilPrimal','fossil'].includes(key)){
            const next=key==='fossil'?_t('정제'):_t('복원');
            return `<button type="button" data-next-source="${key}" data-amount="${count}">${text}<small>${_t('{method} 준비',{method:next})}</small></button>`;
        }
        if(!choose)return '<span>'+text+'</span>';
        return `<button type="button" data-use-result="${key}" ${block?'disabled':''}>${text}<small>${block?esc(ctx,_t(block)):_t('선택')}</small></button>`;
    });
    const result=dialog.querySelector('#cl-refine-result');
    result.innerHTML='<strong>'+esc(ctx,summary)+'</strong>'+rows.join('');
    revealMaterialRows(dialog,result);
}

async function refine(ctx,dialog) {
    const {game}=ctx.deps;
    const before={...game.currencies};
    const summary=dialog.querySelector('[data-refine]').textContent;
    const key=await runFossilOrder(ctx.deps,dialog);
    if(game!==ctx.deps.game || !key || !(game.currencies[key]<before[key]))return;
    ctx.deps.queueImportantSave(180);
    ctx.deps.playUiFeedbackSound('craftSuccess');
    dialog.querySelector('#cl-refine-count').value='1';
    renderFossilWorkbench(ctx.deps);
    showGains(ctx,dialog,before,ctx.deps._t('{operation} 결과',{operation:summary}));
}

function pickHarvest(ctx,dialog,button) {
    const {family,harvestTab,harvestKey}=button.dataset;
    if(harvestKey){
        if(choosePlant(ctx,harvestKey,ctx.state.plant))dialog.close();
        return;
    }
    if(family)ctx.state.plant=family;
    if(harvestTab)ctx.state.harvestPane=harvestTab;
    renderHarvest(ctx,dialog);
    if(family)revealMaterialRows(dialog,dialog.querySelector('.cl-plants'),dialog.querySelector('.cl-pair-note'));
}

function harvest(ctx,dialog,kind,onHarvest) {
    if(!ctx.deps.contentProgression.isUnlocked('advancedSpores')||specialReason(ctx,kind))return;
    const item=selected(ctx), token=beginWorkspaceCraft(ctx,item,{});
    const count=item.stats.length;
    if(kind==='rift')ctx.deps.applyRiftSporeToSelectedItem();
    else ctx.deps.applyCorruptSporeToSelectedItem();
    if(count===item.stats.length)return;
    dialog.close();
    onHarvest(item,token,kind);
}

function selectGains(ctx,dialog,button) {
    const {useResult,nextSource,amount}=button.dataset;
    if(nextSource){
        renderFossilWorkbench(ctx.deps,nextSource,Number(amount));
        dialog.querySelector('#cl-refine-result').replaceChildren();
        dialog.scrollTop=0;
        dialog.querySelector('[data-fossil-method][aria-pressed="true"]')?.focus({preventScroll:true});
        return;
    }
    if(!ctx.handlers.workspaceResourceState(useResult)?.enabled)return;
    dialog.close();
    ctx.handlers.workspacePickResource(useResult);
}

async function act(ctx,dialog,button,onHarvest) {
    if(ctx.state.busy || button.disabled || !isCurrent(ctx))return;
    const {useResult,harvest:kind,refine:method,nextSource}=button.dataset;
    if(nextSource||useResult)return selectGains(ctx,dialog,button);
    if(button.matches('[data-family],[data-harvest-tab],[data-harvest-key]'))return pickHarvest(ctx,dialog,button);
    ctx.state.busy=true;
    try{
        if(kind)harvest(ctx,dialog,kind,onHarvest);
        else if(method)await refine(ctx,dialog);
    }finally{
        ctx.state.busy=false;
        ctx.handlers.workspaceRender(!dialog.open);
    }
}

export function wireMaterials(ctx,onHarvest) {
    const dialog=ctx.deps.document.getElementById('cl-materials');
    if(!dialog)return;
    wireFossilWorkbench(ctx.deps,dialog);
    dialog.addEventListener('close',()=>{
        if(dialog.open)return;
        ctx.state.materialItem=null;
        ctx.state.materialOwner=null;
        if(!ctx.state.busy)ctx.handlers.workspaceRender();
    });

    dialog.addEventListener('click',async event=>{
        const button=event.target.closest('button:is([data-family],[data-harvest-tab],[data-harvest-key],[data-use-result],[data-harvest],[data-refine],[data-next-source])');
        if(!button||event.detail>1)return;
        try{await act(ctx,dialog,button,onHarvest);}
        catch(error){
            ctx.deps.console.error('Craft material action failed',error);
            const note=ctx.deps._t('제작 실패: {message}', {message:error.message});
            dialog.querySelector('#cl-material-target').textContent=note;
        }
    });
}
