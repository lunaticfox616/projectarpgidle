import { combatChanges, comparisonKeys, DELTA_TINT, swapWarning } from './equipment-comparison-summary.mjs';
import { pretty, slotName } from './equipment-window-actions.mjs';

/** Stats with `item` in `slot`, by the comparison tooltip's own swap (js/ui.js buildSlotPanel). @returns [before, after]
* @param {object} before the stats now, read once for all of one item's slots (fillDeltas) */
export function swapStats(runtime, item, slot, before) {
    const equipment = runtime.deps.game.equipment, had = Object.prototype.hasOwnProperty.call(equipment, slot), backup = equipment[slot];
    const twins = Array.isArray(runtime.deps.game.cosmosTwinKeystones) ? runtime.deps.game.cosmosTwinKeystones.slice() : runtime.deps.game.cosmosTwinKeystones;
    try {
        equipment[slot] = item;
        return [before, (0, runtime.deps.getUiPlayerStats)({}, false)];
    } finally {
        if (had) equipment[slot] = backup;
        else delete equipment[slot];
        runtime.deps.game.cosmosTwinKeystones = twins;
    }
}

/** The change of a stat from a by d. DPS는 앞뒤 값이 이미 길어서 증감은 비율만 적는다(좁은 칸에서 "-473,651 (-24.7%)"가 네 줄로 꺾였다). */
export function deltaText(runtime, key, a, d) {
    const sign = d > 0 ? '+' : '-';
    return key === 'dps' && a > 0 ? `${sign}${Math.abs(100 * d / a).toFixed(1)}%` : `${sign}${pretty(runtime, runtime.deps.COMPARE_STAT_META[key].format(Math.abs(d)))}`;
}

export function deltaRow(runtime, key, a, b, rest) {
    const meta = runtime.deps.COMPARE_STAT_META[key], d = b - a;
    const from = pretty(runtime, meta.format(a)), to = pretty(runtime, meta.format(b)), change = deltaText(runtime, key, a, d);
    const wide = Math.max(from.length, to.length, change.length) > 8;
    return `<div class="eqw-dl ${d > 0 ? 'up' : 'down'}${rest ? ' is-rest' : ''}${wide ? ' is-long' : ''}">${deltaLabel(runtime, key)}<b>${from}</b><i>→</i>`
        + `<b>${to}</b><em>${change}</em></div>`;
}

/** One stat across the sides of a two-slot item: the value now, then each side's value after the swap with its change, - where that
* side leaves the stat alone. */
export function multiDeltaRow(runtime, key, now, sides, rest) {
    const meta = runtime.deps.COMPARE_STAT_META[key], a = Number(now[key]) || 0;
    const cells = sides.map(side => {
        const d = (Number(side.after[key]) || 0) - a;
        if (Math.abs(d) < 0.001) return '<td role="cell" class="eqw-dl-side">-</td>';
        return `<td role="cell" class="eqw-dl-side ${d > 0 ? 'up' : 'down'}"><b>${pretty(runtime, meta.format(a + d))}</b><em>${deltaText(runtime, key, a, d)}</em></td>`;
    }).join('');
    return `<tr role="row"${rest ? ' class="is-rest"' : ''}><th scope="row" role="rowheader">${deltaLabel(runtime, key)}</th><td role="cell"><b>${pretty(runtime, meta.format(a))}</b></td>${cells}</tr>`;
}

function previewSide(runtime, item, slot, now) {
    const check = runtime.deps.combatEquipmentStats.inspect(item, slot);
    if (!check.ok) return { slot, after: now, blocked: true, warning: runtime.deps.escapeHTML(check.reason) };
    const [, after] = swapStats(runtime, item, slot, now);
    return { slot, after, blocked: false, warning: swapWarning(runtime, now, after, slot), impact: combatChanges(runtime,now,after) };
}

function warningHtml(side) {
    const warning=side.warning ? `<div class="eqw-conflict">${side.warning}</div>` : '';
    return warning+(side.impact || '');
}

/** A side's ward and unique effect changes, under the side's name. */
export function sideNotes(runtime, item, side) {
    const { slot } = side;
    const notes = warningHtml(side) + (side.blocked ? '' : wardRows(runtime, item, slot) + uniqueRows(runtime, item, runtime.deps.game.equipment[slot]));
    return notes ? `<div class="eqw-dl-side-name">${(0, runtime.deps.escapeHTML)(slotName(runtime, slot))}</div>${notes}` : '';
}

/** The card of a two-slot item: a head row (지금, then each side's name) and a row per stat any side changes. */
export function multiDeltaHtml(runtime, item, slots, now) {
    // Keep both worn items in the option table, but only forecast swaps the player can make.
    // When none fit, show each slot's reason for refusing the item.
    const candidates = slots.map(slot => previewSide(runtime, item, slot, now));
    const eligible = candidates.filter(side => !side.blocked);
    const sides = eligible.length ? eligible : candidates;
    const { keys, fold } = comparisonKeys(runtime.deps.COMPARE_STAT_META, now, sides.map(side => side.after));
    const head = `<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" aria-label="${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)('능력치'))}"></th><th scope="col" role="columnheader">${(0, runtime.deps._t)('지금')}</th>${sides.map(side => `<th scope="col" role="columnheader">${(0, runtime.deps.escapeHTML)(slotName(runtime, side.slot))}</th>`).join('')}</tr></thead>`;
    const rows = keys.map(key => multiDeltaRow(runtime, key, now, sides, fold.includes(key))).join('');
    const table = rows ? `<table class="eqw-dl-multi" role="table">${head}<tbody role="rowgroup">${rows}</tbody></table>` : '';
    return comparisonBody(runtime, fold.length, sides.map(side => sideNotes(runtime, item, side)).join('') + table);
}

/** The card's body for its slots (data-eqw-slot, commas between the sides of a two-slot item). */
export function slotsDeltaHtml(runtime, item, slotsKey, now) {
    const slots = slotsKey.split(',');
    return slots.length > 1 ? multiDeltaHtml(runtime, item, slots, now) : deltaHtml(runtime, item, slots[0], now);
}

export function uniqueRows(runtime, item, worn) {
    if ((worn && worn.uniqueEffect) === item.uniqueEffect) return '';
    const gain = item.uniqueEffect ? `<div class="eqw-dl-note is-gain">${(0, runtime.deps._t)('획득: {uniqueEffect}', { uniqueEffect: (0, runtime.deps.escapeHTML)((0, runtime.deps._t)(item.uniqueEffect)) })}</div>` : '';
    return gain + (worn && worn.uniqueEffect ? `<div class="eqw-dl-note is-loss">${(0, runtime.deps._t)('상실: {uniqueEffect}', { uniqueEffect: (0, runtime.deps.escapeHTML)((0, runtime.deps._t)(worn.uniqueEffect)) })}</div>` : '');
}

/** 허리띠를 바꾸면 달라지는 액막이 칸 한 줄(2026-10-11, 허리띠마다 1~3칸이라): 칸 수 변화만(사용자: "액막이 칸수 변화만 보여줘"). */
export function wardRows(runtime, item, slot) {
    const change = runtime.deps.colonyWards.slotChange(item, slot);
    if (!change) return '';
    const { colonyWards, game } = runtime.deps;
    if (change.from === colonyWards.beltRoll(game.equipment[slot]) && change.to === colonyWards.beltRoll(item)) return '';
    return `<div class="eqw-dl-note ${change.to > change.from ? 'is-gain' : 'is-loss'}">${(0, runtime.deps._t)('액막이 칸 {from} → {to}', { from: change.from, to: change.to })}</div>`;
}

/** Keep the toggle above the rows so expanding doesn't scroll the summary off the screen. */
function comparisonBody(runtime, count, content) {
    if (!content) return `<p class="eqw-none">${runtime.deps._t('교체 시 변화 없음')}</p>`;
    const toggle = count ? `<button type="button" class="eqw-dl-more" aria-expanded="false" data-rest="${count}" onclick="equipmentWindowUi.toggleDeltas(this)">${runtime.deps._t('더 보기 ({count})', { count })}</button>` : '';
    return `<div class="eqw-dl-head">${runtime.deps._t('바꾸면')}${toggle}</div>${content}`;
}

export function toggleDeltas(runtime, button) {
    const open = button.closest('.eqw-dl-body').classList.toggle('is-open');
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? (0, runtime.deps._t)('접기') : runtime.deps._t('더 보기 ({count})', { count: button.dataset.rest });
    runtime.deps.equipmentInventoryInteraction.positionInspector();
}

export function deltaHtml(runtime, item, slot, now) {
    const side = previewSide(runtime, item, slot, now);
    if (side.blocked) return warningHtml(side);
    const before = now, { after } = side;
    const { keys, fold } = comparisonKeys(runtime.deps.COMPARE_STAT_META, before, [after]);
    const rows = keys.map(key => deltaRow(runtime, key, Number(before[key]) || 0, Number(after[key]) || 0, fold.includes(key))).join('');
    return comparisonBody(runtime, fold.length, warningHtml(side) + rows + wardRows(runtime, item, slot) + uniqueRows(runtime, item, runtime.deps.game.equipment[slot]));
}

/** A short key for the long gear signature (FNV-1a). */
export function hashKey(runtime, text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
}

/** Fills the panel's 바꾸면 tables right after the panel's first frame; the same item and gear (signature) reuse the last result.
* It waited for an idle moment before (up to 200 ms of "계산 중" while the fight kept the browser busy, 2026-11-07). */
export function fillDeltas(runtime, root, item, signature) {
    if (!runtime.active) return;
    cancelDeltaJob(runtime, runtime.state.deltaJobs.get(root));
    const tables = [...root.querySelectorAll('.eqw-deltas[data-eqw-slot]')];
    if (!tables.length) return;
    const owner = runtime.deps.game;
    if (runtime.state.deltaOwner !== owner) runtime.state.deltaCache.clear();
    runtime.state.deltaOwner = owner;
    const job = { root, frame: 0, timer: 0 };
    runtime.state.deltaJobs.set(root, job);
    runtime.state.pendingDeltas.add(job);
    const sig = hashKey(runtime, String(signature));
    let now = null; // the stats before the swap, once for every slot of the item (a ring tries three)
    const fill = table => {
        if (!table.isConnected) return;
        const key = `${sig}|${runtime.deps.i18n.locale}|${table.dataset.eqwSlot}`;
        let html = signature ? runtime.state.deltaCache.get(key) : undefined;
        if (html === undefined) {
            now ||= (0, runtime.deps.getUiPlayerStats)({}, false);
            html = slotsDeltaHtml(runtime, item, table.dataset.eqwSlot, now);
            if (signature) runtime.state.deltaCache.set(key, html);
        }
        const body = table.querySelector('.eqw-dl-body');
        const focused = body.contains(runtime.deps.document.activeElement);
        body.innerHTML = html;
        const more = body.querySelector('.eqw-dl-more');
        if (more && body.classList.contains('is-open')) {
            more.setAttribute('aria-expanded', 'true');
            more.textContent = (0, runtime.deps._t)('접기');
        }
        if (focused) more?.focus({ preventScroll: true });
    };
    const run = () => {
        const current = runtime.state.deltaJobs.get(root) === job;
        cancelDeltaJob(runtime, job);
        if (!runtime.active || !current || runtime.deps.game !== owner) return;
        // Each worn-item swap is evaluated once, not at every equipment read of its calculation (see static-frame-render.mjs).
        runtime.deps.combatEquipmentStats.withinTick(() => tables.forEach(fill));
        runtime.deps.equipmentInventoryInteraction.positionInspector(); // the taller floating panel finds its place again
    };
    if (runtime.state.deltaCache.size > 24) runtime.state.deltaCache.clear();
    job.frame = runtime.deps.requestAnimationFrame(() => {
        job.frame = 0;
        job.timer = runtime.deps.setTimeout(run, 0);
    });
}

export function cancelDeltaJob(runtime, job) {
    if (!job) return;
    runtime.deps.cancelAnimationFrame(job.frame);
    runtime.deps.clearTimeout(job.timer);
    if (runtime.state.deltaJobs.get(job.root) === job) runtime.state.deltaJobs.delete(job.root);
    runtime.state.pendingDeltas.delete(job);
}

export function deltaLabel(runtime, key) {
    const tint = runtime.state.COLOR[DELTA_TINT[key]];
    return `<span${tint ? ` style="color:${tint}"` : ''}>${(0, runtime.deps._t)(runtime.deps.COMPARE_STAT_META[key].label)}</span>`;
}
