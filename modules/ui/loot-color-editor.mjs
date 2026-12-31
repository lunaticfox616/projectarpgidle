import { applyLootInk } from './loot-name-ink.mjs';

// Keep the unsaved filters in this form. Only a successful save changes the floor.
export class LootColorEditor {
    constructor(view) {
        this.view = view;
        this.deps = view.deps;
    }
    get policy() { return this.deps.equipmentLootPolicy; }
    get rows() { return this.view.settings.lootNameColors; }
    render() {
        return `<details class="loot-colors loot-filter-section"><summary>${this.deps._t('드랍 이름표 색상')} <small>${this.rows.length} / ${this.policy.nameColorLimit}</small></summary>
            <div class="loot-ink-body"></div></details>`;
    }
    open(root) {
        if (!root.querySelector('.loot-ink-body').children.length) this.list(root, !this.rows.length);
    }
    list(root, start = false) {
        const { _t } = this.deps;
        root.querySelector('small').textContent = this.rows.length + ' / ' + this.policy.nameColorLimit;
        const body = root.querySelector('.loot-ink-body');
        const add = this.rows.length < this.policy.nameColorLimit;
        body.innerHTML = `<p class="loot-filter-note">${_t('위에서 처음 맞는 색을 써요. 습득과 해체에는 영향을 주지 않아요.')}</p>
            ${this.rows.map((row, i) => this.saved(row, i)).join('')}
            ${add ? `<button type="button" data-ink-action="new">${_t('색상 규칙 추가')}</button>` : ''}`;
        body.querySelectorAll('.loot-ink-sample').forEach((label, i) => applyLootInk(label, this.rows[i].color));
        if (start) this.edit(root, 0);
    }
    saved(row, i) {
        const { _t, escapeHTML, getItemSlotDisplayLabel } = this.deps;
        const base = row.baseId && this.policy.colorBases(row.slot).find(b => b.id === row.baseId);
        const slot = row.slot === 'any' ? _t('모든 장비 부위') : getItemSlotDisplayLabel(null, row.slot);
        const conditions = row.rules.map(rule => this.condition(rule)).join(', ');
        const count = row.rules.length > 1 ? ` (${row.minMatches}/${row.rules.length})` : '';
        return `<div class="loot-ink-row" data-ink-index="${i}">
            <div><span class="loot-ink-sample">${escapeHTML(base ? _t(base.name) : slot)}</span>
                ${escapeHTML(conditions)}${count}</div>
            ${i ? `<button type="button" data-ink-action="first">${_t('맨 위로')}</button>` : ''}
            <button type="button" data-ink-action="edit">${_t('수정')}</button>
            <button type="button" data-ink-action="remove">${_t('삭제')}</button></div>`;
    }
    condition(rule) {
        const { _t } = this.deps;
        const tag = rule.tag && this.policy.tagOptions().find(t => t.id === rule.tag);
        const text = tag ? _t('{tag} {count}줄', { tag: _t(tag.name), count: rule.minCount })
            : _t(this.policy.statName(rule.statId)) + (rule.minValue ? ' ≥ ' + rule.minValue : '');
        return text + (rule.minTier ? ' T' + rule.minTier + '+' : '');
    }
    bases(slot, selected) {
        const { _t, escapeHTML } = this.deps;
        const choices = this.policy.colorBases(slot).map(b =>
            `<option value="${escapeHTML(b.id)}" ${b.id === selected ? 'selected' : ''}>${escapeHTML(_t(b.name))}</option>`);
        return `<option value="">${_t('모든 베이스')}</option>` + choices.join('');
    }
    edit(root, index) {
        const { _t } = this.deps;
        const rule = this.rows[index] || { slot: 'any', baseId: '', scope: 'explicit', rules: [], color: '#89ffdc', minMatches: 1 };
        const body = root.querySelector('.loot-ink-body');
        body.innerHTML = `<div class="loot-ink-edit" data-ink-index="${index}">
            <div class="loot-filter-fields">
                <label>${_t('장비 부위')}<select data-ink="slot">${this.view.slotOptions(rule.slot)}</select></label>
                <label>${_t('장비 베이스')}<select data-ink="base">${this.bases(rule.slot, rule.baseId)}</select></label>
            </div>
            <div class="loot-ink-rules">${rule.rules.map(this.view.renderRule).join('')}</div>
            <div class="loot-filter-actions">
                <button type="button" data-ink-action="stat">${_t('옵션 추가')}</button>
                <button type="button" data-ink-action="tag">${_t('태그 추가')}</button>
            </div>
            <div class="loot-filter-fields" data-ink-conditions>
                <label>${_t('검사할 옵션')}<select data-ink="scope">${this.view.scopeOptions(rule.scope)}</select></label>
                <label>${_t('충족할 조건 수')}<select data-ink="count"></select></label>
            </div>
            <p role="status" class="loot-filter-note"></p>
            <div class="loot-ink-picker"><label>${_t('글자색')}<input data-ink="color" type="color" value="${rule.color}"></label>
                <span class="loot-ink-sample"></span>
                <button type="button" data-ink-action="save">${_t('저장')}</button>
                <button type="button" data-ink-action="cancel">${_t('취소')}</button></div>
        </div>`;
        this.counts(body, rule.minMatches);
        this.preview(body);
    }
    counts(body, amount) {
        const n = body.querySelectorAll('[data-target-rule]').length;
        const count = body.querySelector('[data-ink="count"]');
        body.querySelector('[data-ink-conditions]').hidden = n === 0;
        body.querySelectorAll('[data-ink-action="stat"],[data-ink-action="tag"]').forEach(b => b.disabled = n >= 6);
        count.innerHTML = Array.from({ length: Math.max(1, n) }, (_, i) =>
            `<option value="${i + 1}">${i + 1} / ${Math.max(1, n)}</option>`).join('');
        count.value = String(Math.min(amount, Math.max(1, n)));
    }
    preview(body) {
        const note = body.querySelector('[role="status"]');
        note.classList.remove('is-error');
        const label = body.querySelector('.loot-ink-sample');
        const base = body.querySelector('[data-ink="base"]');
        note.textContent = base.value || body.querySelector('[data-target-rule]') ? '' : this.deps._t('베이스를 고르거나 조건을 추가해 주세요.');
        label.textContent = base.value ? base.selectedOptions[0].textContent : this.deps._t('이름표 미리보기');
        applyLootInk(label, body.querySelector('[data-ink="color"]').value);
    }
    input(target) {
        if (target.matches('[data-ink="color"]')) this.preview(target.closest('.loot-ink-edit'));
    }
    change(target) {
        const body = target.closest('.loot-ink-edit');
        if (!body) return;
        if (target.dataset.ink === 'slot') body.querySelector('[data-ink="base"]').innerHTML = this.bases(target.value, '');
        if (target.dataset.field === 'target') {
            const row = target.closest('[data-target-rule]');
            const index = [...body.querySelectorAll('[data-target-rule]')].indexOf(row);
            row.outerHTML = this.view.renderRule(this.view.readRule(row), index);
        }
        this.preview(body);
    }
    modify(body, kind, remove) {
        const rules = [...body.querySelectorAll('[data-target-rule]')].map(this.view.readRule);
        const old = Number(body.querySelector('[data-ink="count"]').value);
        const all = old >= rules.length;
        const filter = { rules };
        if (kind === 'delete') filter.rules.splice(remove, 1);
        else if (!this.policy.appendRule(filter, kind)) return;
        body.querySelector('.loot-ink-rules').innerHTML = filter.rules.map(this.view.renderRule).join('');
        this.counts(body, all ? Math.max(1, filter.rules.length) : old);
        this.preview(body);
    }
    commit(body, index) {
        for (const number of body.querySelectorAll('input[type="number"]')) {
            number.required = true;
            if (!number.reportValidity()) return false;
        }
        const value = key => body.querySelector(`[data-ink="${key}"]`).value;
        const rules = [...body.querySelectorAll('[data-target-rule]')].map(this.view.readRule);
        const input = { slot: value('slot'), baseId: value('base'), scope: value('scope'), rules,
            minMatches: Number(value('count')), color: value('color') };
        if (this.policy.setNameColor(this.view.settings, index, input)) return true;
        const note = body.querySelector('[role="status"]');
        note.classList.add('is-error');
        note.textContent = rules.length ? this.deps._t('같은 조건은 한 번만 선택해 주세요.') : this.deps._t('장비 베이스나 옵션을 하나 이상 골라 주세요.');
        return false;
    }
    click(target) {
        const button = target.closest('button');
        if (!button) return;
        const root = button.closest('.loot-colors');
        const row = button.closest('[data-ink-index]');
        const index = Number(row?.dataset.inkIndex);
        const action = button.dataset.inkAction;
        if (button.hasAttribute('data-loot-rule')) return this.modify(row, 'delete', Number(button.dataset.lootRule));
        if (['stat', 'tag'].includes(action)) return this.modify(row, action);
        if (action === 'new') return this.edit(root, this.rows.length);
        if (action === 'edit') return this.edit(root, index);
        if (action === 'cancel') return this.list(root);
        const saved = this.persist(action, row, index);
        if (!saved) return;
        this.deps.queueImportantSave(200);
        this.list(root);
    }
    persist(action, row, index) {
        if (action === 'save') return this.commit(row, index);
        return ['first', 'remove'].includes(action) && this.policy.moveNameColor(this.view.settings, index, action === 'remove');
    }
}
