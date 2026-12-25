import { storyMaterials } from '../data/story-materials.mjs';
import { finishHeld, finishKeys } from '../data/equipment-finishes.mjs';
import { stripDecorativeEmoji } from '../common/text.mjs';
/** 수확 계열의 식물(그 색의 꽃, 열매, 덩굴, 뿌리)이 없을 때의 말. */
export function sporeShortage(ctx, mode) {
    return (0, ctx.deps._t)('{name} 없음', { name: ctx.deps.stumpBox.harvestPriceName((0, ctx.deps.getSporeCraftPriceKey)(mode)) });
}

export function catalogCapture(ctx) { ctx.deps.craftingWorkspaceState.capture(ctx.deps.game); }

export function catalogVisible(ctx, key) {return !!catalogGroup(ctx, key)&&ctx.deps.game.craftingWorkspace.discovered.includes(key)&&ctx.deps.contentProgression.canDropCurrency(key);}

export function catalogGroup(ctx, key) { return ctx.deps.craftingWorkspaceState.group(key); }

export function catalogDescription(ctx, key, compact=false, guide=false) {
    const orb=ctx.deps.ORB_DB[key];
    const detail=compact?catalogSummary(ctx, key):guide&&orb.guide||orb.desc;
    return esc(ctx, (0, ctx.deps._t)(detail)).replace(ctx.state.keywordPattern,word=>`<span class="cl-keyword" data-keyword="${ctx.state.keywordTones[word]}">${word}</span>`);
}

export function catalogActionLabel(ctx, key, state) {
    const blocked=state&&!state.enabled;
    const { _t } = ctx.deps;
    const reason=blocked&&state.reason?_t(state.reason):'';
    return [key===(ctx.state.inspected||ctx.state.active)?_t('선택됨'):'',reason,finishHeld(ctx.deps.game.currencies,key)?'':_t('보유 없음')].filter(Boolean).join(', ');
}

function catalogCard(ctx, key, state) {
    const def=ctx.deps.ORB_DB[key], amount=finishHeld(ctx.deps.game.currencies,key);
    const selected=key===(ctx.state.inspected||ctx.state.active);
    const blocked=state&&!state.enabled;
    return `<button type="button" class="cl-resource ${amount?'':'is-empty'} ${selected?'is-selected':''} ${blocked?'is-unavailable':''}" data-theme="${ctx.state.theme(key)}" data-resource="${key}" aria-pressed="${selected}">
            <span class="cl-resource-head">${def.icon?`<img src="${esc(ctx, def.icon)}" alt="">`:''}<strong>${styledName(ctx, key)}</strong><b>${amount.toLocaleString(ctx.deps.i18n.locale)}</b></span>
            <span class="cl-resource-desc">${catalogDescription(ctx, key,true)}</span><small>${esc(ctx, catalogActionLabel(ctx, key,state))}</small></button>`;
}

export function catalogList(ctx) {
    catalogCapture(ctx);
    const query=ctx.state.query.normalize('NFC').toLocaleLowerCase(ctx.deps.i18n.locale);
    const keys=Object.keys(ctx.deps.ORB_DB).filter(ctx.handlers.listed)
        .filter(key=>(ctx.state.category==='all'||catalogGroup(ctx, key)===ctx.state.category)&&(ctx.state.jewelOnly||ctx.state.filter==='all'||finishHeld(ctx.deps.game.currencies,key)>0))
        .filter(key=>!query||[name(ctx,key),ctx.deps._t(catalogSummary(ctx,key)),ctx.deps._t(ctx.deps.ORB_DB[key].desc)].join(' ').normalize('NFC').toLocaleLowerCase(ctx.deps.i18n.locale).includes(query))
        .map(key=>({key,state:ctx.state.useState(key)}))
        .filter(row=>ctx.state.jewelOnly || ctx.state.filter!=='ready' || row.state?.enabled);
    ctx.state.dialog.querySelector('.cl-resource-list').innerHTML=keys.map(row=>catalogCard(ctx,row.key,row.state)).join('')||`<p class="cl-resource-empty">${ctx.deps._t('해당하는 재화가 없습니다.')}</p>`;
    ctx.state.dialog.querySelector('.cl-resource-count').textContent=(0, ctx.deps._t)('{length}종', { length: keys.length });
}

function canOpenResource(ctx,key) {
    return ctx.state.recipes.some(row=>row.key===key) || /^(spore|fossil)/.test(key);
}

export function catalogSelect(ctx, key) {
    if(!listed(ctx, key))return;
    ctx.state.inspected=key;catalogList(ctx);
    const detail=ctx.state.dialog.querySelector('.cl-resource-detail');
    const available=canOpenResource(ctx,key);
    const label=['fossil','fossilPrimal','fossilAncientPrimal'].includes(key)?ctx.deps._t('정제/복원 열기'):ctx.deps._t('제작실에서 선택');
    const state=ctx.state.useState(key), blocked=state&&!state.enabled;
    detail.innerHTML=`<div><strong>${styledName(ctx, key)}</strong><p>${catalogDescription(ctx, key,false,true)}</p>${blocked?`<small class="cl-use-reason">${esc(ctx, state.reason)}</small>`:''}</div>${available?`<button type="button" data-apply ${blocked&&!finishKeys.includes(key)&&!storyMaterials.includes(key)?'disabled':''}>${label}</button>`:''}`;
    detail.hidden=false;
    const selectedCard=ctx.state.dialog.querySelector(`[data-resource="${key}"]`);
    if(selectedCard){selectedCard.focus({preventScroll:true});selectedCard.scrollIntoView({block:'nearest',inline:'nearest'});}
}

export function catalogClose(ctx) {ctx.state.dialog.close();ctx.deps.document.getElementById(ctx.state.openerId)?.focus({preventScroll:true});}

export function catalogRenderNavigation(ctx) {
    const title=ctx.state.craftingOnly?ctx.deps._t('제작 재화 선택'):ctx.deps._t('재화 검색');
    ctx.state.dialog.querySelector('#cl-catalog-title').textContent=title;
    const methodsOnly=ctx.state.craftingOnly||ctx.state.filter==='methods';
    if(methodsOnly&&ctx.state.category==='omen')ctx.state.category='all';
    ctx.state.dialog.querySelectorAll('[data-category]').forEach(tab=>{
        tab.hidden=ctx.state.jewelOnly || (methodsOnly&&tab.dataset.category==='omen');
        tab.setAttribute('aria-pressed',String(tab.dataset.category===ctx.state.category));
    });
}

export function catalogOpen(ctx, available, callback, settings={}) {
    ctx.state.recipes=available;ctx.state.onSelect=callback;ctx.state.active=settings.active||'';ctx.state.inspected='';
    ctx.state.craftingOnly=!!settings.craftingOnly;
    ctx.state.jewelOnly=!!settings.jewelOnly;
    if(ctx.state.jewelOnly||settings.inspect)ctx.state.category='all';
    ctx.state.useState=settings.useState;
    ctx.state.openerId=ctx.deps.document.activeElement?.id||'cl-inventory-open';
    catalogCapture(ctx);if(!ctx.state.dialog)catalogCreate(ctx);
    catalogRenderNavigation(ctx);
    ctx.state.dialog.querySelector('.cl-resource-tools select').hidden=ctx.state.jewelOnly;
    ctx.state.query='';ctx.state.dialog.querySelector('input[type="search"]').value='';
    ctx.state.dialog.querySelector('.cl-resource-detail').hidden=true;catalogList(ctx);ctx.state.dialog.querySelector('.cl-resource-list').scrollTop=0;if(!ctx.state.dialog.open)ctx.state.dialog.showModal();
    catalogSelectOpeningResource(ctx, settings.inspect);
}

export function catalogSelectOpeningResource(ctx, key) {
    const target=key||ctx.state.active;
    if(listed(ctx,target)&&ctx.state.dialog.querySelector(`[data-resource="${target}"]`))catalogSelect(ctx,target);
}

export function catalogClick(ctx, event) {
    const button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-close'))return catalogClose(ctx);
    if(button.hasAttribute('data-apply')){if(catalogVisible(ctx, ctx.state.inspected)){catalogClose(ctx);ctx.state.onSelect(ctx.state.inspected);}return;}
    if(button.dataset.resource)return catalogSelect(ctx, button.dataset.resource);
    ctx.state.category=button.dataset.category;
    ctx.state.dialog.querySelector('.cl-resource-detail').hidden=true;
    catalogRenderNavigation(ctx);catalogList(ctx);
}

export function catalogCreate(ctx) {
    ctx.state.dialog=ctx.deps.document.createElement('dialog');ctx.state.dialog.className='cl-catalog';ctx.state.dialog.setAttribute('aria-labelledby','cl-catalog-title');
    ctx.state.dialog.innerHTML=`<header><div><small data-i18n>보관함</small><h2 id="cl-catalog-title"></h2></div><div><button type="button" data-close data-i18n data-i18n-attr="aria-label" aria-label="재화 목록 닫기">닫기</button></div></header>
            <nav data-i18n-attr="aria-label" aria-label="재화 분류">${ctx.state.groups.map(([key,label])=>`<button type="button" data-category="${key}" data-theme="${key}" aria-pressed="${key===ctx.state.category}" data-i18n>${label}</button>`).join('')}</nav>
            <div class="cl-resource-tools"><input type="search" data-i18n-attr="aria-label placeholder" aria-label="재화 검색" placeholder="이름/효과 검색"><select data-i18n-attr="aria-label" aria-label="제작 재화 필터"><option value="owned" data-i18n>보유 중</option><option value="methods" data-i18n>제작 재화만</option><option value="ready" data-i18n>지금 사용 가능</option><option value="all" data-i18n>소진한 재화 포함</option></select><small class="cl-resource-count"></small></div>
            <div class="cl-resource-list"></div><aside class="cl-resource-detail" tabindex="-1" hidden></aside>`;
    ctx.deps.i18n.applyStatic(ctx.state.dialog);
    ctx.deps.document.body.append(ctx.state.dialog);
    ctx.state.dialog.addEventListener('click',ctx.handlers.catalogClick);
    ctx.state.dialog.addEventListener('input',event=>{
        if(event.target.type==='search')ctx.state.query=event.target.value.trim();
        else {
            ctx.state.filter=event.target.value;
            catalogRenderNavigation(ctx);
        }
        catalogList(ctx);
        if(!ctx.state.dialog.querySelector('.cl-resource.is-selected'))ctx.state.dialog.querySelector('.cl-resource-detail').hidden=true;
    });
    ctx.state.dialog.addEventListener('cancel',()=>ctx.deps.document.getElementById(ctx.state.openerId)?.focus({preventScroll:true}));
}

export function esc(ctx, value) { return (0, ctx.deps.escapeHTML)(String(value)); }

export function name(ctx, key) { return stripDecorativeEmoji((0, ctx.deps._t)(ctx.deps.ORB_DB[key].name)); }

export function listed(ctx, key) {
    if(ctx.state.jewelOnly)return key==='skyDew'&&catalogVisible(ctx,key);
    if(!catalogVisible(ctx,key))return false;
    if(!ctx.state.craftingOnly&&ctx.state.filter!=='methods')return true;
    return catalogGroup(ctx,key)!=='omen'&&!ctx.state.separateMaterials.has(key);
}

export function styledName(ctx, key) {
    const localizedName = esc(ctx, (0, ctx.deps._t)(ctx.deps.ORB_DB[key].name));
    return `<span class="cl-currency-name" data-theme="${ctx.state.theme(key)}">${ctx.deps.window.getStyledOrbName(key, localizedName)}</span>`;
}

/** The short effect line (the stash's hover text, the cards here), plain text. */
export function catalogSummary(ctx, key) { return ctx.state.summaries[key]||ctx.deps.ORB_DB[key].desc; }
