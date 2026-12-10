/** A text-only row using the same loot chips as its host receipt. */
export const highlightStrip = (rows,deps,away=false) => {
    if (!rows?.length) return '';
    const chip=away ? 'background-result-chip' : 'atlas-find';
    const labels = {thread:'실타래',gear:'장비',gold:'황금 세공',overdrive:'위험 강행'};
    return '<div class="atlas-result-finds"><small>'+deps._t('최고 득템')+'</small>'+rows.map(row=>
        '<span class="'+chip+'">'+deps.escapeHTML(deps._t(labels[row.kind]))+' '+deps.escapeHTML(deps._t(row.name))+'</span>').join('')+'</div>';
};
