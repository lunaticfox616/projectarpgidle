export function updateSearchFilter(runtime, key, value) {

    const d = (0, runtime.deps.getSearchFilterState)();
    d[key] = String(value || '');
    const { cursor, activeTabId } = captureSearchCursor(runtime, key, value);
    if (typeof runtime.deps.updateStaticUI === 'function') (0, runtime.deps.updateStaticUI)();
    restoreSearchCursor(runtime, key, cursor, activeTabId);
}

function captureSearchCursor(runtime, key, value) {
    let cursor = null;
    let active = runtime.deps.document.activeElement;
    let activeTabId = null;
    if (active && active.tagName === 'INPUT' && active.dataset && active.dataset.searchKey === key) {
        let pos = Number(active.selectionStart);
        cursor = Number.isFinite(pos) ? pos : String(value || '').length;
        let activeTab = active.closest('.tab-content.active');
        activeTabId = activeTab ? activeTab.id : null;
    }
    return { cursor, activeTabId };
}

function restoreSearchCursor(runtime, key, cursor, activeTabId) {
    if (cursor !== null) {
        let scope = activeTabId ? runtime.deps.document.getElementById(activeTabId) : null;
        let next = scope ? scope.querySelector(`input[data-search-key="${key}"]`) : runtime.deps.document.querySelector(`input[data-search-key="${key}"]`);
        if (next) {
            next.focus();
            let len = next.value.length;
            let pos = Math.max(0, Math.min(cursor, len));
            next.setSelectionRange(pos, pos);
        }
    }

}

export function isGemLibraryMatchVisible(runtime, searchable, query, foldInactive, isActive) {

    if (!(0, runtime.deps.matchSearchQuery)(searchable, query)) return false;
    return !foldInactive || !!String(query || '').trim() || !!isActive;

}

export function getGemSearchText(runtime, name, definition) {

    let def = definition || {};
    let tags = Array.isArray(def.tags) ? def.tags : [];
    let localizedTags = tags.map(tag => (0, runtime.deps.translateSkillTag)(tag));
    let statIds = Array.isArray(def.stats)
        ? def.stats.map(stat => stat.id || stat.stat || '').filter(Boolean)
        : [];
    if (def.stat) statIds.push(def.stat);
    let statNames = statIds.map(statId => (0, runtime.deps.getStatName)(statId));
    return [name, def.name || '', tags.join(' '), localizedTags.join(' '), def.desc || '',
        def.type || '', def.ele || '', def.targetMode || '', statIds.join(' '), statNames.join(' ')].join(' ');

}
