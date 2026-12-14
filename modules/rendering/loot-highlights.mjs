/** A text-only row using the same loot chips as its host receipt. */
export const highlightStrip = (rows,deps,away=false) => {
    if (!rows?.length) return '';
    const chip=away ? 'background-result-chip' : 'atlas-find';
    const labels = {thread:'실타래',gear:'장비',gold:'황금 세공',starlit:'별빛 세공',challenge:'정복',overdrive:'위험 강행',discovery:'첫 고유',complete:'실타래 완성',target:'목표 달성'};
    const group=away ? 'background-result-chips' : 'atlas-result-finds';
    return '<div class="'+group+'"><small>'+deps._t('최고 득템')+'</small>'+rows.map(row=>
        '<span class="'+chip+'">'+deps.escapeHTML(deps._t(labels[row.kind]))+' '+deps.escapeHTML(deps._t(row.name))+'</span>').join('')+'</div>';
};
