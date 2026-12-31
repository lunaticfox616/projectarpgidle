export function itemRequirementStatus(runtime, item, equipped, slot) {
    if (equipped) return { reason: (runtime.deps.combatEquipmentStats.evaluate(runtime.deps.game).disabled[slot] || []).join(', ') };
    const slots = (0, runtime.deps.getEquipCandidateSlots)(item);
    // One scope for every slot the item could go in: outside a scope each check reads the whole build signature again.
    const checks = runtime.deps.combatEquipmentStats.withinTick(() => slots.map(target => runtime.deps.combatEquipmentStats.inspect(item, target)));
    const available = slots.filter((_, index) => checks[index].ok);
    return { reason: available.length ? '' : [...new Set(checks.map(check => check.reason))].join(' / '),
        available: available.length < slots.length ? available.map(runtime.deps.getDualSlotDisplayLabel).join(', ') : '' };
}

export function item(runtime, item, equipped, slot, statusOnly = false) {
    const { reason, available } = itemRequirementStatus(runtime, item, equipped, slot);
    const warning = reason ? `<div class="tooltip-line" style="color:var(--danger,#ed8d83)">${equipped ? `${(0, runtime.deps._t)('효과 비활성')}, ` : ''}${(0, runtime.deps.escapeHTML)(reason)}</div>` : '';
    const grace = equipped && item.legacyRequirementGrace ? `, ${(0, runtime.deps._t)('기존 장착 유예')}` : '';
    const slotHint = available ? `<div class="tooltip-line equipment-slot-hint" style="color:var(--color-success)">${(0, runtime.deps._t)('장착 가능')}: ${(0, runtime.deps.escapeHTML)(available)}</div>` : '';
    if (statusOnly) return warning + slotHint;
    const required = runtime.deps.levelProgression.requirements(item);
    const attributes = Object.entries(required.attributes).filter(([, value]) => value > 0)
        .map(([key, value]) => `${(0, runtime.deps.getStatName)(key)} ${value}`);
    const level = (0, runtime.deps._t)('요구 Lv.{level}', { level: required.level });
    return `<div class="tooltip-line tooltip-meta tooltip-meta-base">${(0, runtime.deps.escapeHTML)([level,...attributes].join(', ') + grace)}</div>${warning}${slotHint}`;
}

export function area(runtime, zone) {
    return `Lv.${runtime.deps.levelProgression.areaLevel(zone)}`;
}

/** Area level and the experience / rune experience / ordinary drop percentages an ordinary enemy of the zone gives at the hero's level. */
export function rewardRates(runtime, zone) {
    const enemy = { level: runtime.deps.levelProgression.areaLevel(zone) };
    const rate = kind => Math.round(runtime.deps.levelProgression.rewardMultiplier(zone, enemy, runtime.deps.game.level, kind) * 100);
    return { level: enemy.level, xp: rate('experience'), rune: rate('gemExperience'), loot: rate('loot') };
}

/** The map card badge: '보상 감소' when an ordinary enemy gives under 100% experience or drops, else ''. */
export function rewardHint(runtime, zone) {
    const { xp, loot } = rewardRates(runtime, zone);
    return xp < 100 || loot < 100 ? (0, runtime.deps._t)('보상 감소') : '';
}

/** data-* attributes the 권장 전투력 tooltip reads (js/ui.js buildMapRewardRow). */
export function rewardData(runtime, zone) {
    const { level, xp, rune, loot } = rewardRates(runtime, zone);
    return `data-area-level="${level}" data-reward-xp="${xp}" data-reward-rune="${rune}" data-reward-loot="${loot}"`;
}

/** 비활성 장비의 요구치는 합산하지 않고, 최종 능력치에서 각 최고 요구치까지의 차이만 알린다. */
export function missingStats(runtime, disabled, totals) {
    const { game, levelProgression, getStatName, _t } = runtime.deps;
    const slots = Object.keys(disabled);
    if (!slots.length) return '';
    const highest = {};
    let level = game.level;
    for (const slot of slots) {
        const req = levelProgression.requirements(game.equipment[slot]);
        level = Math.max(level, req.level);
        for (const [key, value] of Object.entries(req.attributes)) {
            highest[key] = Math.max(highest[key] ?? 0, value);
        }
    }
    const gaps = [];
    if (level > game.level) gaps.push(_t('레벨') + ' ' + (level - game.level));
    for (const [key, required] of Object.entries(highest)) {
        const gap = required - (totals[key] ?? 0);
        if (gap > 0) gaps.push(_t(getStatName(key)) + ' ' + Math.ceil(gap));
    }
    return gaps.length ? _t('{name} 부족', { name: gaps.join(', ') }) : _t('효과 비활성');
}

export function decorateSlots(runtime, root) {
    const { disabled, totals } = runtime.deps.combatEquipmentStats.evaluate(runtime.deps.game);
    for (const card of root.querySelectorAll('.equipment-slot')) {
        card.classList.toggle('equipment-requirements-unmet', !!disabled[card.dataset.slot]);
    }
    const warning = root.parentElement?.querySelector('#ui-equipment-shortage');
    if (!warning) return;
    const text = missingStats(runtime, disabled, totals);
    if (warning.textContent !== text) warning.textContent = text;
}
