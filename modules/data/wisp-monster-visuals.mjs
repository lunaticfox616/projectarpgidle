const RETIRED_WISP_MONSTER_SKINS = Object.freeze({
    'wisp-b03': 'wisp-s03', 'wisp-b05': 'wisp-s04', 'wisp-h01': 'wisp-h04',
    'wisp-h02': 'wisp-b04', 'wisp-h03': 'wisp-s03', 'wisp-h05': 'wisp-s03'
});

// 기존 시트의 셀 번호는 저장 호환과 남은 외형이 같은 그림을 사용하도록 보존한다.
/** @type {Array<[string, string, string, string, string[]]>} */
const WISP_MONSTER_ROWS = [
    ['B01', 'sediment-core', '침전핵 위습', 'basic', ['phys']],
    ['B02', 'ember', '불씨 위습', 'basic', ['fire']],
    ['B03', 'frost-core', '서리핵 위습', 'basic', ['cold']],
    ['B04', 'lightning', '뇌전 위습', 'basic', ['light']],
    ['B05', 'chaos-rift', '혼돈균열 위습', 'basic', ['chaos']],
    ['B06', 'poison-sac', '독낭 위습', 'basic', ['chaos']],
    ['H01', 'thermal-shock', '열충격 위습', 'hybrid', ['fire', 'cold']],
    ['H02', 'thunder-flame', '뇌화 위습', 'hybrid', ['fire', 'light']],
    ['H03', 'frost-thunder', '빙뢰 위습', 'hybrid', ['cold', 'light']],
    ['H04', 'charred-core', '탄화핵 위습', 'hybrid', ['phys', 'fire']],
    ['H05', 'frozen-sediment', '동결침전 위습', 'hybrid', ['phys', 'cold']],
    ['H06', 'storm-sediment', '낙뢰침전 위습', 'hybrid', ['phys', 'light']],
    ['H07', 'blight-chaos', '괴독 위습', 'hybrid', ['chaos']],
    ['S01', 'sacred-sap', '성수액 위습', 'special', ['phys', 'fire']],
    ['S02', 'sealed-necrosis', '봉인괴저 위습', 'special', ['chaos']],
    ['S03', 'depleted-backflow', '고갈역류 위습', 'special', ['cold', 'chaos']],
    ['S04', 'veil-fold', '장막접힘 위습', 'special', ['chaos']],
    ['S05', 'convergence-ring', '수렴륜 위습', 'special', ['phys', 'light']]
];
const WISP_MONSTER_VISUAL_CELLS = Object.freeze(WISP_MONSTER_ROWS.map(([code, slug, name, category, elements], cell) => Object.freeze({
    id: `wisp-${code.toLowerCase()}`,
    code,
    slug,
    name,
    category,
    elements: Object.freeze(elements),
    cell
})));
const WISP_MONSTER_VISUALS = Object.freeze(WISP_MONSTER_VISUAL_CELLS.filter(wisp => !Object.hasOwn(RETIRED_WISP_MONSTER_SKINS, wisp.id)));

const retiredWispReplacement = id => {
    if (typeof id !== 'string' || !Object.hasOwn(RETIRED_WISP_MONSTER_SKINS, id)) return null;
    const previous = WISP_MONSTER_VISUAL_CELLS.find(wisp => wisp.id === id);
    const replacement = WISP_MONSTER_VISUALS.find(wisp => wisp.id === RETIRED_WISP_MONSTER_SKINS[id]);
    return { id: replacement.id, name: replacement.name, formerName: previous.name };
};

export { WISP_MONSTER_VISUALS, RETIRED_WISP_MONSTER_SKINS, retiredWispReplacement };
