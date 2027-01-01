import { combatChanges, swapWarning } from './equipment-comparison-summary.mjs';
import { cancelTooltipComparison, invalidateTooltipSize, positionTooltipElement } from './tooltip-core.mjs';
import { getPlayerStatComparisonLines, getUniqueEffectApplicationHint } from './tooltip-item-details.mjs';

export function setTooltipComparisonPointer(runtime, event) {
    runtime.state.tooltipComparisonPointer = {
        x: Number.isFinite(event && event.clientX) ? event.clientX : 0,
        y: Number.isFinite(event && event.clientY) ? event.clientY : 0
    };
}

export function getTooltipComparisonSlots(runtime, item) {
    let slots = (0, runtime.deps.getEquipCandidateSlots)(item).filter(slotKey => !!runtime.deps.game.equipment[slotKey]);
    if (slots.length === 0) slots = (0, runtime.deps.getEquipCandidateSlots)(item);
    return slots;
}

export function isTooltipComparisonActive(runtime, job) {
    if (!runtime.active || runtime.owner !== runtime.deps.game || runtime.state.tooltipComparisonJob !== job) return false;
    if (job.receiver) return job.receiver.isActive();
    if (runtime.state.activeItemTooltipToken !== job.tooltipToken) return false;
    return !(typeof runtime.deps.equipmentInventoryInteraction !== 'undefined'
            && runtime.deps.equipmentInventoryInteraction && typeof runtime.deps.equipmentInventoryInteraction.isCarrying === 'function'
            && runtime.deps.equipmentInventoryInteraction.isCarrying());
}

export function keepTooltipComparisonActive(runtime, job) {
    if (isTooltipComparisonActive(runtime, job)) return true;
    if (runtime.state.tooltipComparisonJob === job) cancelTooltipComparison(runtime);
    return false;
}

function appendEffectChanges(runtime, changedLines, item, targetSlot, backup) {
    const previous = backup?.uniqueEffect;
    if (previous === item.uniqueEffect) return;
    let hint = item.uniqueEffect ? getUniqueEffectApplicationHint(runtime, item, true, targetSlot) : '';
    // The new effect already appears in the item description. Keep slot-specific restrictions visible.
    const repeatedGain = item.rarity === 'unique' && !hint && changedLines.length > 0;
    if (item.uniqueEffect) changedLines.push(`<div class="tooltip-line item-compare-line${repeatedGain ? ' is-rest' : ''}" style="color:#d8b5ff;">◆ 획득: ${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(item.uniqueEffect))}${hint ? `<small style="display:block;color:#a995bf;">${(0, runtime.deps.escapeHTML)(hint)}</small>` : ''}</div>`);
    if (previous) changedLines.push(`<div class="tooltip-line item-compare-line" style="color:#c98f9f;">◇ 상실: ${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(previous))}</div>`);
}

export function buildTooltipComparisonPanel(runtime, item, targetSlot) {
    // The item header already describes unmet requirements and eligible slots.
    if (!runtime.deps.combatEquipmentStats.inspect(item, targetSlot).ok) return '';
    const backup = runtime.deps.game.equipment[targetSlot];
    const { before, after } = runtime.deps.previewBuildStats(copy => {
        copy.equipment[targetSlot] = item;
    });
    let changedLines = getPlayerStatComparisonLines(runtime, before, after);
    appendEffectChanges(runtime, changedLines, item, targetSlot, backup);
    const impact=combatChanges(runtime,before,after,true);
    if(impact)changedLines.unshift(impact);
    const warning = swapWarning(runtime, before, after, targetSlot);
    if (warning) changedLines.unshift(`<div class="tooltip-line item-compare-line" style="color:#ff9a80;">${warning}</div>`);
    let label = (0, runtime.deps.getDualSlotDisplayLabel)(targetSlot);
    if (changedLines.length > 0) return `<div class="item-compare-panel"><div class="tooltip-line item-compare-title">${runtime.deps.isDualSlotItem(item.slot) ? label : runtime.deps._t('바꾸면')}</div>${changedLines.join('')}</div>`;
    if (!(0, runtime.deps.isDualSlotItem)(item.slot)) return '';
    return `<div class="item-compare-panel item-compare-empty"><div class="tooltip-line item-compare-title">${label}</div><div class="tooltip-line">${(0, runtime.deps._t)('교체 시 변화 없음')}</div></div>`;
}

export function applyTooltipComparison(runtime, job, result) {
    if (!keepTooltipComparisonActive(runtime, job)) return;
    if (job.receiver) { job.receiver.apply(result); return; }
    let tt = runtime.deps.document.getElementById('item-tooltip-box');
    if (!tt) return;
    if (!result.hasSections && !tt.classList.contains('item-compare-tooltip')) return; // nothing to add: the tooltip already shows the item alone
    tt.classList.toggle('item-compare-tooltip', result.hasSections);
    tt.classList.toggle('dual-compare-tooltip', result.hasSections && (0, runtime.deps.isDualSlotItem)(job.item.slot));
    tt.innerHTML = result.hasSections
        ? `<div class="item-tooltip-main">${job.mainHtml}</div>${result.markup}` : job.mainHtml;
    if (result.hasSections && tt.querySelector('.item-compare-line.is-rest')) {
        const hint = runtime.deps.document.createElement('span');
        hint.className = 'item-compare-more';
        hint.textContent = runtime.deps._t('Shift로 전체 비교');
        tt.lastElementChild.appendChild(hint);
    }
    invalidateTooltipSize(runtime, tt);
    positionTooltipElement(runtime, tt, runtime.state.tooltipComparisonPointer.x, runtime.state.tooltipComparisonPointer.y);
}

export function finishTooltipComparison(runtime, job) {
    let sections = job.sections.filter(Boolean);
    let layoutClass = sections.length > 1 ? 'item-compare-grid' : 'item-compare-single';
    let result = {
        hasSections: sections.length > 0,
        markup: sections.length > 0 ? `<div class="${layoutClass}">${sections.join('')}</div>` : ''
    };
    applyTooltipComparison(runtime, job, result);
    if (runtime.state.tooltipComparisonJob === job) runtime.state.tooltipComparisonJob = null;
}

export function failTooltipComparison(runtime, job, error) {
    runtime.deps.console.error('equipment tooltip comparison failed:', error);
    let result = {
        hasSections: true,
        markup: '<div class="item-compare-single"><div class="item-compare-panel item-compare-empty"><div class="tooltip-line">장비 비교를 표시하지 못했습니다.</div></div></div>'
    };
    applyTooltipComparison(runtime, job, result);
    if (runtime.state.tooltipComparisonJob === job) runtime.state.tooltipComparisonJob = null;
}

// A slot quicker than this runs the remaining slots in the same task; a slower one yields a task between slots.
const TOOLTIP_COMPARISON_BATCH_MS = 8;

/** One slot of the comparison; false once the job ended (finished, failed or no longer shown). */
function runTooltipComparisonSlot(runtime, job) {
    if (!keepTooltipComparisonActive(runtime, job)) return false;
    let slot = job.slots[job.index++];
    try {
        // One slot reads the live build and its copy: each is evaluated once inside the scope (see static-frame-render.mjs).
        job.sections.push(runtime.deps.combatEquipmentStats.withinTick(() => buildTooltipComparisonPanel(runtime, job.item, slot)));
    } catch (error) {
        failTooltipComparison(runtime, job, error);
        return false;
    }
    if (job.index < job.slots.length) return true;
    finishTooltipComparison(runtime, job);
    return false;
}

/** A normal task, not idle time: a battle drawing every frame of a 240 Hz screen leaves no idle period, and each slot waited for
 * the idle timeout. The first slot's time decides whether the rest run in the same task or one task each. */
export function queueTooltipComparisonWork(runtime, job) {
    if (!keepTooltipComparisonActive(runtime, job)) return;
    let run = () => {
        job.workHandle = null;
        const started = runtime.deps.performance.now();
        if (!runTooltipComparisonSlot(runtime, job)) return;
        if (runtime.deps.performance.now() - started >= TOOLTIP_COMPARISON_BATCH_MS) { queueTooltipComparisonWork(runtime, job); return; }
        let more = true;
        while (more) more = runTooltipComparisonSlot(runtime, job);
    };
    job.workHandle = (0, runtime.deps.setTimeout)(run, 0);
}

// 가방을 훑는 포인터는 지나가는 장비마다 툴팁을 띄운다. 앞 툴팁이 뜬 지 SWEEP_MS가 안 됐으면 훑는 중으로 보고 비교는 포인터가
// DWELL_MS 머문 뒤에 시작한다: 지나친 장비마다 칸별 능력치 계산과 툴팁 다시 쓰기(스타일 계산, 배치)를 하던 것이 머문 장비만 한다
// (2026-12-11). 하나씩 천천히 올리는 장비는 전과 같이 다음 프레임에 비교한다.
const TOOLTIP_COMPARISON_SWEEP_MS = 180, TOOLTIP_COMPARISON_DWELL_MS = 100;

/** @param {{isActive: () => boolean, apply: (result: {hasSections: boolean, markup: string}) => void} | null} receiver */
export function scheduleTooltipComparison(runtime, item, tooltipToken, mainHtml, receiver = null) {
    cancelTooltipComparison(runtime);
    let slots = getTooltipComparisonSlots(runtime, item);
    if (slots.length === 0) return;
    let job = {
        item, tooltipToken, mainHtml, receiver, slots, sections: [], index: 0,
        delayHandle: null, dwellHandle: null, workHandle: null
    };
    runtime.state.tooltipComparisonJob = job;
    // Paint details first (one frame), then compare against fresh stats in a task.
    const start = () => {
        job.dwellHandle = null;
        job.delayHandle = (0, runtime.deps.requestAnimationFrame)(() => {
            job.delayHandle = null;
            queueTooltipComparisonWork(runtime, job);
        });
    };
    const now = runtime.deps.performance.now(), sweeping = !receiver && now - runtime.state.tooltipComparisonAskedAt < TOOLTIP_COMPARISON_SWEEP_MS;
    if (!receiver) runtime.state.tooltipComparisonAskedAt = now;
    if (sweeping) job.dwellHandle = (0, runtime.deps.setTimeout)(start, TOOLTIP_COMPARISON_DWELL_MS);
    else start();
}
