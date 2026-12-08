/** Screen pixels per authored dot, shared by actors and their effects. */
export function scaleForStageArt(tile, heroTile) {
    return (Number(tile) || heroTile) / heroTile;
}

/** 월드에서 차지하는 도트 수. 화면 확대는 전장 투영에서 적용한다. */
export const MOBILE_HERO_ART_DOT = 3;
export const MOBILE_MONSTER_ART_DOT = 2;

export const stageArtMode = (location, SearchParams, selectedArt) => {
    if (selectedArt !== '16px') return 'original';
    const preview = location && SearchParams && new SearchParams(location.search).get('act1');
    return preview === 'original' ? 'mobile' : 'mobile-pixellab';
};
