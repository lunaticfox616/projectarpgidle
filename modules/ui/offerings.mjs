import { patrons, blessings } from '../data/offerings.mjs';
import { divineLine, divineText, heardPatron } from '../common/offering.mjs';

function baseName(line,t) {
    return divineText(line,t) || t(line.statName || line.id)+' +'+line.val;
}

export function offeringTitle(item,c,t) {
    const patron=patrons.find(p=>p.boss===c.boss);
    return t(patron.name)+'  '+baseName(item.baseStats[c.base],t);
}

export function offeringsPicker(ctx,item,plan) {
    const {_t:t,escapeHTML:esc}=ctx.deps;
    const selected=plan.row.changes;
    const options=(key,label)=>plan.options.filter(r=>r.changes[key]===selected[key]).map(row=>
        '<option value="'+row.choice+'"'+(row===plan.row?' selected':'')+'>'+esc(label(row.changes))+'</option>').join('');
    const choice=(id,text,values)=>'<label>'+t(text)+' <select id="'+id+'"'+(ctx.state.busy?' disabled':'')+'>'+values+'</select></label>';
    const lines=options('boss',c=>String(c.base+1)+'  '+baseName(item.baseStats[c.base],t));
    const names=options('base',c=>t(patrons.find(p=>p.boss===c.boss).name));
    return choice('cl-offer-line','바칠 줄',lines)+choice('cl-story-option','봉헌 대상',names);
}

export function offeringChances(ctx,item,c) {
    const {_t:t,escapeHTML:esc}=ctx.deps;
    const rows=patrons.find(p=>p.boss===c.boss).gifts;
    const scale=item.regionFind==='votive'?1.5:1;
    const list=rows.map(([key])=>'<li>'+esc(divineText(divineLine('sacred_'+key,scale),t))+'</li>').join('');
    const locked=patrons.filter(p=>!heardPatron(ctx.deps.game,p));
    const hint=locked.length?'<small>'+t('처치하면 해금')+'  '+locked.map(p=>t(p.name)).join(', ')+'</small>':'';
    return '<details><summary>'+t('신성 옵션 후보 보기 (각 1/6)')+'</summary><ol>'+list+'</ol>'+hint+'</details>';
}

export function offeringPreview(d,item,c,after) {
    const t=d._t,line=item.baseStats[c.base];
    const patron=patrons.find(p=>p.boss===c.boss);
    const next=after?divineText(line,t):t('{name} 신성 옵션 6종 중 한 줄로 교체',{name:t(patron.name)});
    return [baseName(line,t),next];
}

export function offeringTooltip(d,line) {
    const row=blessings.get(line.id);
    const label=d._t('신성')+'  '+d._t(row.name);
    return '<div class="tooltip-line"><span style="color:var(--skin-accent)">'+d.escapeHTML(label)+'</span>  '+
        d.escapeHTML(divineText(line,d._t))+'</div>';
}
