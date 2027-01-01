import { missingStats } from './level-progression-markup.mjs';

function strikeOdds(t,ds) {
    if(!(ds>0))return t('없음');
    const count=Math.floor(ds/100), chance=Number((ds%100).toFixed(2));
    if(!chance)return t('{count}회 확정',{count});
    if(!count)return t('1회 {chance}%',{chance});
    return t('{count}회 확정, 한 번 더 {chance}%',{count,chance});
}

function castChange(deps,before,after) {
    const {splitRoles,game,_t:t}=deps;
    if(!splitRoles)return [];
    const cd=stats=>splitRoles.getMainSkillCooldownInfo(game.activeSkill,stats,game);
    const a=cd(before),b=cd(after);
    const parts=[];
    if(a.isMain && b.isMain && a.effectiveMs!==b.effectiveMs) {
        const seconds=value=>Number((value/1000).toFixed(2));
        if(seconds(a.effectiveMs)!==seconds(b.effectiveMs))
            parts.push(t('주요 스킬 대기 {a}초 → {b}초',{a:seconds(a.effectiveMs),b:seconds(b.effectiveMs)}));
    }
    const from=splitRoles.mainLifeCost(before),to=splitRoles.mainLifeCost(after);
    if(from!==to)parts.push(t('시전당 생명력 소모 {from} → {to}',{from,to}));
    return parts;
}

export function combatChanges(runtime,before,after,tooltip=false) {
    const {deps}=runtime;
    const lines=castChange(deps,before,after);
    if(after.ds!==before.ds && Math.max(after.ds,before.ds)>=100)
        lines.push(deps._t('교체 후 추가타 {odds}',{odds:strikeOdds(deps._t,after.ds)}));
    const css=tooltip?'tooltip-line item-compare-line':'eqw-dl-note';
    return lines.map(line=>`<div class="${css}">${deps.escapeHTML(line)}</div>`).join('');
}

function lostSlots(before, after) {
    return Object.keys(after.disabledEquipment || {}).filter(slot => !before.disabledEquipment?.[slot]);
}

// Reuse the simulated loadout so a swap never runs an extra character calculation.
export function swapWarning(runtime, before, after, target) {
    const slots = lostSlots(before, after).filter(slot => slot !== target);
    if (!slots.length) return '';
    const { _t, getDualSlotDisplayLabel, escapeHTML } = runtime.deps;
    const disabled = Object.fromEntries(slots.map(slot => [slot, after.disabledEquipment[slot]]));
    const gap = missingStats(runtime, disabled, after.requirementAttributes);
    const names = slots.map(slot => _t(getDualSlotDisplayLabel(slot))).join(', ');
    return escapeHTML(_t('{gap} — {slots} 효과 비활성', { gap, slots: names }));
}

// Display order shared by the hover tooltip and the selected equipment panel.
export const DELTA_TINT = Object.freeze({
    dps: 'dps', summonDps: 'dps', maxHp: 'life', energyShield: 'es', armor: 'armor', evasion: 'evasion',
    resF: 'fire', resC: 'cold', resL: 'light', resChaos: 'chaos'
});
const priority = Object.keys(DELTA_TINT);
const summaryRows = 3;

// Preserve a trade-off in the short view even if the first three changes all go one way.
export function comparisonKeys(meta, before, alternatives) {
    const directions = new Map();
    for (const key of Object.keys(meta)) {
        const base = Number(before[key]) || 0;
        const changes = alternatives.map(after => (Number(after[key]) || 0) - base);
        const up = changes.some(d => d >= 0.001);
        const down = changes.some(d => d <= -0.001);
        if (up || down) directions.set(key, Number(up) - Number(down));
    }
    const keys = priority.filter(key => directions.has(key)).concat([...directions.keys()].filter(key => !DELTA_TINT[key]));
    const first = directions.get(keys[0]);
    if (first && !alternatives.some(after => lostSlots(before, after).length) && keys.slice(0, summaryRows).every(key => directions.get(key) === first)) {
        const opposite = keys.findIndex(key => directions.get(key) !== first);
        if (opposite >= summaryRows) {
            const [tradeOff] = keys.splice(opposite, 1);
            keys.splice(summaryRows - 1, 0, tradeOff);
        }
    }
    return { keys, fold: keys.slice(summaryRows) };
}
