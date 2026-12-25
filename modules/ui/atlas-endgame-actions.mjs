export function setFilter(runtime, value) {
    if (!['all', 'ready', 'undefeated'].includes(value)) return;
    runtime.state.filter = value;
    runtime.deps.atlasUi.refresh();
    runtime.deps.document.querySelector(`[data-atlas-fight-filter="${runtime.state.filter}"]`)?.focus();
}

/** Links select an existing destination; they never spend an offering or enter a fight. */
export function showSource(runtime, item) {
    if (!Object.hasOwn(runtime.state.E.items, item)) return;
    const guardian = Object.entries(runtime.state.E.guardianShears).find(([, material]) => material === item);
    runtime.deps.atlasUi.setView('maps');
    // 수호자 지도 보기: 그 수호자를 치르는 천문도의 자리(자리가 없는 「나이테 왕」은 그 수호자).
    if (guardian) runtime.deps.atlasUi.selectNode(runtime.deps.atlas.gateOf(`${guardian[0]}_g`)?.id ?? `${guardian[0]}_g`, true);
    else runtime.deps.atlasUi.revealStash();
}

export function preparePinnacle(runtime) {
    runtime.deps.atlasUi.setView('maps');
    runtime.deps.atlasUi.selectNode(runtime.deps.atlas.gateOf('pinnacle').id, true);
}

export function showFight(runtime, id) {
    if (!runtime.deps.atlasEndgame.def(id)) return;
    runtime.state.filter = 'all';
    runtime.deps.atlasUi.refresh();
    const card = runtime.deps.document.querySelector(`[data-atlas-fight="${id}"]`);
    card?.scrollIntoView({ block: 'start' });
    card?.focus({ preventScroll: true });
}

export function challenge(runtime, id) {
    const reason = runtime.deps.atlasRun.openEndgame(id);
    if (reason) return (0, runtime.deps.addLog)(reason, 'attack-monster');
    if (runtime.state.E.stories[id]) (0, runtime.deps.addLog)((0, runtime.deps.escapeHTML)(runtime.state.E.stories[id].entry), 'season-up');
    (0, runtime.deps.queueImportantSave)(200);
    runtime.deps.atlasUi.refresh();
    (0, runtime.deps.switchTab)('tab-battle');
}

/** The offering as have/need chips; the free first fight of a chart boss has none. */
export function entryHtml(runtime, entry) {
    if (!entry.length) return `<span class="is-on">${(0, runtime.deps._t)('입장 시 소모 없음')}</span>`;
    return entry.map(row => `<span class="${row.have >= row.need ? 'is-on' : ''}">${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(row.name))} ${row.have}/${row.need}</span>`).join('');
}

export function sourcesHtml(runtime, fight) {
    const missing = fight.entry.filter(row => row.have < row.need);
    if (!missing.length) return '';
    const rows = missing.map(row => {
        const apostle = runtime.state.E.apostles.find(entry => entry.item === row.item);
        const regions = apostle ? (0, runtime.deps._t)(', {regions}의 마름 지도', { regions: apostle.regions.map(runtime.handlers.regionName).join(', ') }) : '';
        const guardian = Object.values(runtime.state.E.guardianShears).includes(row.item);
        return `<li><b>${(0, runtime.deps._t)('{name} {value}개 부족', { name: (0, runtime.deps.escapeHTML)((0, runtime.deps._t)(row.name)), value: row.need - row.have })}</b><span>${(0, runtime.deps.escapeHTML)(runtime.state.E.items[row.item].from + regions)}</span>
                <button type="button" onclick="atlasEndgameUi.showSource('${row.item}')">${guardian ? (0, runtime.deps._t)('수호자 지도 보기') : (0, runtime.deps._t)('지도 보관함 보기')}</button></li>`;
    }).join('');
    return `<details class="atlas-material-sources"><summary>${(0, runtime.deps._t)('부족한 재료 획득처')}</summary><ul>${rows}</ul></details>`;
}

/** One fight: who and where, the offering (have/need) and where its missing parts come from, the unlock condition and the
* challenge. block: why nothing can depart now (an open map, another content's run), said once above the cards. */
export function fightHtml(runtime, fight, block) {
    const row = fight.row, tier = runtime.deps.atlas.effectiveTier(runtime.deps.game, runtime.deps.atlas.node(row.id)), why = fight.reason || block, [who, where] = titleOf(runtime, row);
    const lockId = `atlas-late-lock-${row.id}`;
    return `<div class="atlas-late-card${why ? '' : ' is-ready'}${fight.unlocked ? '' : ' is-locked'}" data-atlas-fight="${row.id}" tabindex="-1">
            <strong>${(0, runtime.deps.escapeHTML)((0, runtime.deps._t)(who))}</strong><small>${(0, runtime.deps.escapeHTML)(where)}, ${tier}등급, ${row.stages.length}단계${fight.kills ? (0, runtime.deps._t)(', 처치 {kills}회', { kills: fight.kills }) : ''}</small>
            ${powerHtml(runtime, row, tier)}<div class="atlas-late-entry">${entryHtml(runtime, fight.entry)}</div>
            ${sourcesHtml(runtime, fight)}${fight.lock ? `<p class="atlas-lock" id="${lockId}">${(0, runtime.deps.escapeHTML)(fight.lock)}</p>` : ''}
            <button class="atlas-primary" data-exploration-departure onclick="atlasEndgameUi.challenge('${row.id}')" aria-label="${(0, runtime.deps._t)('{who} 도전', { who: (0, runtime.deps.escapeHTML)(who) })}"
                ${fight.lock ? `aria-describedby="${lockId}"` : ''} ${why ? `disabled data-tip="${(0, runtime.deps.escapeHTML)(why)}"` : ''}>${(0, runtime.deps._t)('도전')}</button></div>`;
}

/** Why no late fight can depart right now (said once): the atlas's own lock, an open map, or another content's run. */
export function departBlock(runtime) {
    return runtime.deps.atlas.runOpenReason(runtime.deps.game) || runtime.deps.atlas.lockReason(runtime.deps.game) || runtime.deps.atlasRun.blockReason();
}

export function headHtml(runtime, view, block) {
    if (!view.awakened) return `<section class="atlas-late-head"><h3>${(0, runtime.deps._t)('잠든 아틀라스')}</h3>
            <p class="atlas-muted">${(0, runtime.deps._t)('정점을 쓰러뜨리면 열립니다.')}</p>
            <button type="button" onclick="atlasEndgameUi.preparePinnacle()">${(0, runtime.deps._t)('정점 준비 보기')}</button></section>`;
    const fights = [...view.apexes, ...view.leagues];
    const filters = [['all', '전체', fights.length], ['ready', '도전 가능', fights.filter(fight => ready(runtime, fight, block)).length],
        ['undefeated', '미처치', fights.filter(fight => !fight.kills).length]];
    return `<section class="atlas-late-head"><h3>${(0, runtime.deps._t)('깨어난 아틀라스')}</h3>
            <p class="atlas-muted">최종 보스 ${view.apexes.filter(fight => fight.kills > 0).length}/${view.apexes.length}종 격파</p>
            <p class="atlas-muted">나이테가 목격한 처치 ${view.witness}회, ${runtime.deps.atlasEndgame.count(runtime.deps.game, 'ringInvite') >= runtime.state.E.itemCap
        ? (0, runtime.deps._t)('초대장이 보관 한도({itemCap}개)라 더 받지 못합니다', { itemCap: runtime.state.E.itemCap }) : (0, runtime.deps._t)('다음 초대장까지 {value}/{witnessPer}', { value: view.witness % view.witnessPer, witnessPer: view.witnessPer })}</p>
            ${block ? `<p class="atlas-lock">${(0, runtime.deps.escapeHTML)(block)}</p>` : ''}
            <nav class="atlas-fight-filters" aria-label="${(0, runtime.deps._t)('보스 목록')}">${filters.map(([id, label, count]) => `<button type="button" data-atlas-fight-filter="${id}"
                aria-pressed="${runtime.state.filter === id}" onclick="atlasEndgameUi.setFilter('${id}')">${label} ${count}</button>`).join('')}</nav></section>`;
}

/** 마름: only once the gardener has fallen (it spreads from then on; a fallen apostle lifts its region's). */
export function blightHtml(runtime, view) {
    if (!view.gardenerDown) return '';
    // 지역마다 그 사도가 주는 조각을 함께 적는다(밑거름의 장로는 네 조각을 다 모아야 하는데 이름으로는 지역을 알 수 없었다).
    const shard = region => { const apostle = runtime.state.E.apostles.find(row => row.regions.includes(region.id)); return apostle ? runtime.state.E.items[apostle.item].name : ''; };
    const chips = view.blight.map(({ region, level }) => `<span style="--tint:${region.tint}"><i></i>${(0, runtime.deps._t)(region.name)} ${level}/${runtime.state.E.blight.max}`
            + `${shard(region) ? `, ${shard(region)}` : ''}</span>`).join('');
    return `<section class="atlas-late-group"><h3>${(0, runtime.deps._t)('마름')}</h3>
            <div class="atlas-late-blight">${chips}</div></section>`;
}

export function groupHtml(runtime, title, fights, block, awakened) {
    const shown = fights.filter(fight => !awakened || runtime.state.filter === 'all' || (runtime.state.filter === 'ready' ? ready(runtime, fight, block) : !fight.kills));
    if (!shown.length) return '';
    return `<section class="atlas-late-group"><h3>${title}</h3><div class="atlas-late-cards">${shown.map(fight => fightHtml(runtime, fight, block)).join('')}</div></section>`;
}

export function html(runtime) {
    const view = runtime.deps.atlasEndgame.overview(runtime.deps.game), block = view.awakened ? departBlock(runtime) : '';
    const ancientIds = new Set(runtime.deps.ATLAS.lore.bosses.map(row => row.id));
    const groups = [['sun','태양의 계열'],['moon','달의 계열'],['pinnacle','피나클']].map(([path,title]) => {
        const fights = runtime.deps.ATLAS.lore.bosses.filter(row => row.path === path).map(row => view.apexes.find(fight => fight.row.id === row.id));
        return groupHtml(runtime, (0, runtime.deps._t)(title), fights, block, view.awakened);
    }).join('') + groupHtml(runtime, (0, runtime.deps._t)('남겨진 시련'), view.apexes.filter(fight => !ancientIds.has(fight.row.id)), block, view.awakened)
        + groupHtml(runtime, (0, runtime.deps._t)('리그 우두머리'), view.leagues, block, view.awakened);
    return `<div class="atlas-late">${headHtml(runtime, view, block)}<p class="atlas-ancient-order">${(0, runtime.deps._t)('괴브니우와 케르눈노스 → 벨라-루 / 비포르네우스와 엘라하 → 아리안로드 / 두 계열 → 나무꾼 → 베일라')}</p>${followupHtml(runtime, view)}
            ${groups || `<div class="atlas-fight-empty"><p class="atlas-muted">${(0, runtime.deps._t)('조건에 맞는 보스가 없습니다.')}</p><button onclick="atlasEndgameUi.setFilter('all')">${(0, runtime.deps._t)('전체 목록 보기')}</button></div>`}
            ${blightHtml(runtime, view)}</div>`;
}

/** A boss kill can open another preparation goal even when the player's ready-only filter is now empty. */
export function followupHtml(runtime, view) {
    const result = runtime.deps.game.atlas.lastResult;
    if (!result || result.outcome !== 'complete' || result.memory?.foughtTier) return '';
    const next = view.apexes.find(fight => fight.unlocked && !fight.kills && fight.row.unlock?.kill === result.nodeId);
    if (!next) return '';
    return `<section class="atlas-fight-followup"><h3>${(0, runtime.deps._t)('새 목표: {name}', { name: (0, runtime.deps.escapeHTML)((0, runtime.deps._t)(next.row.name)) })}</h3>
            <button onclick="atlasEndgameUi.showFight('${next.row.id}')">${(0, runtime.deps._t)('준비할 재료 보기')}</button></section>`;
}

/** The awakening card follows the state (once, by seenTutorials): an awakening in background replay or an old save still gets it.
* Called from atlasUi.render on every static refresh; the card opens the atlas's late view. */
export function noticeAwakened(runtime) {
    if (runtime.deps.atlas.autoUnlocked(runtime.deps.game)) runtime.deps.contentUnlockUi.announceJourney('atlas-wheel-auto');
    if (!runtime.deps.atlasEndgame.awakened(runtime.deps.game)) return;
    runtime.deps.contentUnlockUi.announceJourney('atlas-late');
}

export function spoilsText(runtime, spoils) {
    const parts = [...spoils.rewards.map(([key, amount]) => `${(0, runtime.deps._t)(runtime.deps.ORB_DB[key].name)} ${amount}`),
        ...spoils.items.map(([id, amount]) => `${runtime.deps.atlasEndgame.itemName(id)} ${amount}`)];
    if (spoils.invite) parts.push(`${runtime.deps.atlasEndgame.itemName('ringInvite')} ${spoils.invite}`);
    return parts.join(', ');
}

export function announce(runtime, detail) {
    const spoils = detail.kind === 'complete' ? detail.endgame : null;
    if (!spoils) return;
    const story = runtime.state.E.stories[detail.nodeId];
    if (story) (0, runtime.deps.addLog)((0, runtime.deps.escapeHTML)(story.fall), 'season-up');
    if (spoils.awakened) (0, runtime.deps.addLog)((0, runtime.deps._t)('🌳 세계수의 그림자가 쓰러져 아틀라스가 깨어났습니다.'), 'loot-unique');
    noticeAwakened(runtime);
    const text = spoilsText(runtime, spoils);
    if (text) (0, runtime.deps.addLog)((0, runtime.deps._t)('🌳 후반부 보상: {text}', { text }), 'season-up');
    if (spoils.unique) (0, runtime.deps.addLog)((0, runtime.deps._t)("👑 고유 장비 <span class='loot-unique'>[{unique}]</span>", { unique: (0, runtime.deps.escapeHTML)(spoils.unique) }), 'loot-unique');
    if (spoils.sacred) runtime.deps.addLog(runtime.deps._t("성유물 <span class='loot-unique'>[{name}]</span>", { name: runtime.deps.escapeHTML(runtime.deps._t(spoils.sacred)) }), 'loot-unique');
    if (spoils.blight && spoils.blight.cleansed) (0, runtime.deps.addLog)((0, runtime.deps._t)('🌿 사도가 쓰러져 {region}의 마름이 걷혔습니다.', { region: (0, runtime.deps.escapeHTML)(regionName(runtime, spoils.blight.region)) }), 'season-up');
}

export function regionName(runtime, id) { return (runtime.deps.ATLAS.regions.find(region => region.id === id) || {}).name || id; }

export function ready(runtime, fight, block) { return !(fight.reason || block); }

export function titleOf(runtime, row) { return row.kind === 'league' ? [row.boss, row.name] : [row.stages[0].name, row.domain]; }

export function powerHtml(runtime, row, tier) { return (0, runtime.deps.buildMapPowerEstimateHtml)(runtime.deps.atlas.preview(runtime.deps.game, runtime.deps.atlasMaps.create(row.id, tier, 'normal', () => 0))); }
