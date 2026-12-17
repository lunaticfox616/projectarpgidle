const rendered = new WeakMap();
const primal = ['fossilPrimal','fossilAncientPrimal'];

function methodOf(key) {
    return key==='restore'||primal.includes(key)?'restore':key==='fossil'?'fossil':'surplus';
}

function methods(deps) {
    const t=deps._t;
    const rows=[];
    if(deps.contentProgression.isUnlocked('fossil'))rows.push({id:'fossil',label:t('정제')});
    if(deps.contentProgression.isUnlocked('fossilRestore'))rows.push({id:'restore',label:t('복원')},{id:'surplus',label:t('압축')});
    return rows;
}

function sourceOptions(deps,method) {
    if(method==='fossil')return ['fossil'];
    if(method==='restore')return primal;
    return ['fossil',...deps.FOSSIL_DB.map(row=>row.key)].filter(key=>deps.getFossilSurplusRefiningCost(key));
}

function material(deps,method,key) {
    const cost=method==='surplus'?deps.getFossilSurplusRefiningCost(key):1;
    const held=deps.game.currencies[key]||0;
    return {key,cost,held,max:Math.floor(held/cost)};
}

function sourceHtml(deps,method,keys,key) {
    const {_t:t,ORB_DB,escapeHTML:esc}=deps;
    if(method==='fossil'){
        const info=ORB_DB[key];
        return `<div class="cl-refine-source"><img src="${esc(info.icon)}" alt=""><strong>${esc(t(info.name))}</strong>
            <span>${t('보유 {currencies}',{currencies:deps.game.currencies[key]||0})}</span></div>`;
    }
    const options=keys.map(id=>{
        const {cost,held,max}=material(deps,method,id);
        const amount=method==='surplus'?held+' / '+cost:held;
        return `<button type="button" data-fossil-source="${id}" class="cl-material-slot${max?'':' is-short'}" aria-pressed="${id===key}">
            <img src="${esc(ORB_DB[id].icon)}" alt=""><span>${esc(t(ORB_DB[id].name))}</span><b>${amount}</b></button>`;
    });
    const caption=method==='surplus'?t('재료 선택 (보유/필요)'):t('복원할 화석');
    return `<h3>${caption}</h3><div class="cl-material-grid cl-sources-${method}">${options.join('')}</div>`;
}

function effect(t,order) {
    const {key,count,method}=order;
    if(method==='surplus')return t('원시 화석')+' × '+count;
    const random=t('무작위 화석')+' × '+count;
    if(key==='fossil')return random;
    const ancient=key==='fossilAncientPrimal';
    const output=[t('미궁 화석')+' × '+(ancient?count*2:count)];
    if(ancient)output.push(t('태고 화석')+' × '+count);
    return [...output,random,t('재화')].join(', ');
}

function controls(t,method,key) {
    return `<div class="cl-refine-order" data-method="${method}" data-source="${key}">
        <label for="cl-refine-count">${t('수량')}</label>
        <button type="button" data-delta="-1">−</button>
        <input id="cl-refine-count" type="number" inputmode="numeric" min="1" step="1" required value="1" aria-describedby="cl-refine-cost">
        <button type="button" data-delta="1">+</button>
        <button type="button" data-delta="10">+10</button>
        <button type="button" data-delta="max">${t('최대')}</button>
    </div><small id="cl-refine-cost" role="status"></small>
    <button type="button" data-refine="${method}" disabled></button>`;
}

function initialSource(deps,method,keys,key) {
    if(keys.includes(key))return key;
    return keys.find(id=>material(deps,method,id).max>0)||keys.find(id=>deps.game.currencies[id])||keys[0];
}

function orderView(deps,root,request,source) {
    const choices=methods(deps);
    const previous=root.querySelector('.cl-refine-order')?.dataset;
    const mode=request?methodOf(request):previous?.method;
    if(!choices.length)return null;
    const method=(choices.find(row=>row.id===mode)||choices[0]).id;
    deps.document.getElementById('finish-exchange-fossil').hidden=!choices.some(row=>row.id==='restore');

    const keys=sourceOptions(deps,method);
    const key=initialSource(deps,method,keys,source||request||previous?.source);
    return {method,key,choices,keys};
}

function paintOrder(deps,root,view) {
    const {method,key,choices,keys}=view;
    const tabs=choices.map(row=>`<button type="button" data-fossil-method="${row.id}" aria-pressed="${method===row.id}">${row.label}</button>`);
    const html=`<div class="cl-refine-tabs">${tabs.join('')}</div>`+
        sourceHtml(deps,method,keys,key)+controls(deps._t,method,key);
    if(rendered.get(root)===html)return;
    const focus=root.contains(deps.document.activeElement)?deps.document.activeElement:null;
    root.innerHTML=html;
    rendered.set(root,html);
    restoreFocus(deps,root,focus);
}

function restoreFocus(deps,root,focus) {
    if(!focus)return;
    if(focus.id)deps.document.getElementById(focus.id)?.focus({preventScroll:true});
    if(focus.dataset.fossilMethod)root.querySelector('[data-fossil-method][aria-pressed="true"]').focus({preventScroll:true});
    if(focus.dataset.fossilSource)root.querySelector('[data-fossil-source][aria-pressed="true"]')?.focus({preventScroll:true});
}

/** Keep the editable amount across game renders, never carry it to another operation. */
export function renderFossilWorkbench(deps,request='',quantity=1,source='') {
    const root=deps.document.getElementById('ui-fossil-material-actions');
    const view=orderView(deps,root,request,source);
    if(!view){root.textContent=deps._t('화석 제작 해금 필요');rendered.delete(root);return;}
    const previous=root.querySelector('.cl-refine-order')?.dataset;
    const preserve=!request&&previous?.source===view.key;
    const value=preserve?root.querySelector('input').value:String(quantity);
    paintOrder(deps,root,view);
    const input=root.querySelector('input');
    if(input.value!==value)input.value=value;
    updateAmount(deps,root);
}

function readOrder(deps,root) {
    const {method,source:key}=root.querySelector('.cl-refine-order').dataset;
    const input=root.querySelector('#cl-refine-count');
    const source=material(deps,method,key);
    const count=input.valueAsNumber;
    const valid=Number.isSafeInteger(count)&&count>0&&count<=source.max;
    return {...source,method,input,count,valid};
}

function costText(deps,order) {
    const {key,cost,count,held,valid,max}=order;
    const {_t:t,ORB_DB}=deps;
    if(!max)return t('재료 부족')+' ('+held+'/'+cost+')';
    if(!valid)return t('정제 개수가 올바르지 않습니다.')+' (1~'+max+')';
    const preview=t('{name} {spent}개 소모 (보유 {held} → {left})',{name:t(ORB_DB[key].name),spent:cost*count,held,left:held-cost*count});
    const output=effect(t,order);
    return preview+'\n'+output;
}

function updateAmount(deps,root) {
    const order=readOrder(deps,root);
    const {max,input,count,valid,method}=order;
    input.max=String(max);
    input.disabled=!max;
    const note=root.querySelector('#cl-refine-cost');
    const text=costText(deps,order);
    if(note.textContent!==text)note.textContent=text;
    note.classList.toggle('cl-block',!valid);
    for(const button of root.querySelectorAll('[data-delta]')){
        const minus=button.dataset.delta==='-1';
        button.disabled=!max||(minus?count<=1:count===max);
    }
    const use=root.querySelector('[data-refine]');
    const label=methods(deps).find(row=>row.id===method)?.label;
    use.disabled=!valid||!label;
    const action=valid?deps._t('{count}회 {method}',{count,method:label}):label;
    if(use.textContent!==action)use.textContent=action;
}

function stepAmount(deps,root,delta) {
    const {input,max,count}=readOrder(deps,root);
    const next=delta==='max'?max:(Number.isSafeInteger(count)?count:0)+Number(delta);
    input.value=String(Math.min(max,Math.max(1,next)));
    updateAmount(deps,root);
}

export function wireFossilWorkbench(deps,dialog) {
    const root=dialog.querySelector('#ui-fossil-material-actions');
    root.addEventListener('input',event=>{
        if(event.target.id==='cl-refine-count')updateAmount(deps,root);
    });

    root.addEventListener('click',event=>{
        const button=event.target.closest('button');
        if(!button||button.disabled)return;
        const {delta,fossilMethod,fossilSource}=button.dataset;
        if(fossilSource&&button.getAttribute('aria-pressed')!=='true'){
            const {method}=root.querySelector('.cl-refine-order').dataset;
            renderFossilWorkbench(deps,method,1,fossilSource);
        }
        if(delta)stepAmount(deps,root,delta);
        if(fossilMethod&&button.getAttribute('aria-pressed')!=='true'){
            renderFossilWorkbench(deps,fossilMethod);
        }
    });
}

export async function runFossilOrder(deps,dialog) {
    const root=dialog.querySelector('#ui-fossil-material-actions');
    const {method,key,count,valid}=readOrder(deps,root);
    if(!valid||!methods(deps).some(row=>row.id===method)||!sourceOptions(deps,method).includes(key))return '';
    if(method==='fossil')await deps.applyFossilCraft(count);
    else if(method==='surplus')deps.refineFossilSurplus(key,count);
    else deps.restorePrimalFossil(key==='fossilPrimal'?'normal':'ancient',count);
    return key;
}
