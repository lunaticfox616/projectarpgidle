export function slotRole(deps, name) {
    const skill = deps.SKILL_DB[name];
    const tags = skill?.tags || [];
    if (tags.includes('summon')) return 'summon';
    return skill?.isGem && tags.includes('mobility') ? 'mobility' : 'active';
}

/** Name colour follows the library category, including skills promoted to the basic slot. */
export function runeRole(deps, name, support) {
    if (support) return 'support';
    const kind = slotRole(deps, name);
    if (kind !== 'active') return kind;
    return deps.window.basicMainSplit?.isBasicRune(name) || deps.SKILL_DB[name]?.basicSkill ? 'basic' : 'main';
}

export function runeName(deps, name, support = false, label = deps.escapeHTML(deps._t(name))) {
    return `<span class="rune-name-${runeRole(deps, name, support)}">${label}</span>`;
}
