import { isJewel } from '../common/bag-item-shape.mjs';

export function affixKindName(_t, kind) {
    if (kind === 'prefix') return _t('접두');
    if (kind === 'suffix') return _t('접미');
    return _t('특수');
}

export function affixKindBadge(deps, kind, study = false) {
    if (!kind) return '';
    const name = affixKindName(deps._t, kind);
    const mode = study ? 'cl-study-kind' : 'affix-side';
    return `<span class="item-affix-kind ${mode} is-${deps.escapeHTML(kind)}">${deps.escapeHTML(name)}</span>`;
}

export function storedKind(deps, item, stat) {
    if (!item || !stat || !deps.EXPLICIT_AFFIX_RULES[item.rarity] || isJewel(item)) return '';
    return deps.equipmentCrafting.storedAffixKind(item, stat);
}

export function storedAffixBadge(deps, item, stat) {
    return affixKindBadge(deps, storedKind(deps, item, stat));
}

// Only the view changes order. Craft actions and previousKinds refer to the original slots.
export function byAffixSide(stats, kindOf) {
    const prefixes = [], suffixes = [], other = [];
    stats.forEach((stat, index) => {
        const kind = kindOf(stat, index);
        if (kind === 'prefix') prefixes.push(stat);
        else if (kind === 'suffix') suffixes.push(stat);
        else other.push(stat);
    });
    return prefixes.concat(suffixes, other);
}

export function shownAffixes(deps, item, stats = item.stats) {
    return byAffixSide(stats, stat => storedKind(deps, item, stat));
}

export function workspaceAffixList(ctx, item) {
    return shownAffixes(ctx.deps, item).map(stat => ctx.handlers.workspaceAffixHtml(stat, item.stats.indexOf(stat))).join('');
}

/** The result ledger strips source tags. Capture sides before a transfer or reroll, in the same order as its stat snapshot. */
export function beginWorkspaceCraft(ctx, item, meta) {
    const previousKinds = item.stats.map(stat => storedKind(ctx.deps, item, stat));
    return ctx.deps.craftingResultLedger.begin(item, { ...meta, previousKinds });
}
