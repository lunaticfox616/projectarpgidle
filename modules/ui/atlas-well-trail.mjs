// Follow the existing regional blight. Never spend a stone or roll an encounter from the UI.
function trailMap({ atlas, game }, regions) {
    const maps = atlas.nodes.filter(node => node.kind === 'map' && regions.has(node.region)
        && atlas.status(game, node.id) !== 'locked');
    maps.sort((a, b) => regions.get(b.region).level - regions.get(a.region).level || a.tier - b.tier);
    return maps.find(node => game.atlas.stash.some(stone => atlas.matchesNode(game, stone, node))) || maps[0];
}

function findApostle(runtime, lands, targets) {
    const { _t, game, atlasEndgame } = runtime.deps;
    const regions = new Map(lands.filter(({ region }) => targets.some(row => row.regions.includes(region.id)))
        .map(row => [row.region.id, row]));
    const node = trailMap(runtime.deps, regions);
    if (!node) return null;
    const name = _t(targets.find(row => row.regions.includes(node.region)).name);
    const region = _t(regions.get(node.region).region.name);
    const chance = atlasEndgame.apostleChance(game, node);
    const text = chance ? _t('{region}에서 {name} 출현 확률 {chance}%. 사도를 쓰러뜨리면 이 땅의 마름이 걷힙니다.', { region, name, chance })
        : _t('{region}의 지도를 완료하면 마름이 번지고 {name}의 흔적이 드러납니다.', { region, name });
    return { text, label: _t('{name} 지도 보기', { name: _t(node.name) }), action: `atlasUi.selectNode('${node.id}',true)` };
}

function trailGate(runtime, view) {
    const { _t, atlas, game } = runtime.deps;
    if (game.atlas.run) return { text: _t(atlas.runOpenReason(game)), label: _t('열린 지도 보기'), action: "atlasUi.setView('maps')" };
    if (!view.awakened || !view.gardenerDown) {
        const id = view.awakened ? 'apex_gardener' : 'pinnacle';
        const gate = atlas.gateOf(id);
        const name = view.awakened ? _t('정원사의 메아리') : _t('세계수의 그림자');
        return { text: _t('마름의 자취를 찾으려면 먼저 {name}를 쓰러뜨리세요.', { name }),
            label: _t('{name} 준비 보기', { name }), action: `atlasUi.selectNode('${gate.id}',true)` };
    }
    return null;
}

function trailStep(runtime, view, missing) {
    const { _t } = runtime.deps;
    const targets = runtime.state.E.apostles.filter(row => missing.some(cost => cost.item === row.item));
    const hunt = missing.length && findApostle(runtime, view.blight, targets);
    if (hunt) return hunt;
    const text = missing.length ? _t('마름의 사도가 있는 권역을 열어 남은 조각을 모으세요.')
        : _t('네 조각이 모였습니다. 밑거름의 우물에서 장로와 대면하세요.');
    return { text, label: _t('밑거름의 장로 준비 보기'), action: "atlasEndgameUi.showFight('apex_compost')" };
}

export function wellTrail(runtime, view) {
    const { _t } = runtime.deps;
    const elder = view.apexes.find(fight => fight.row.id === 'apex_compost');
    const missing = elder.entry.filter(cost => cost.have < cost.need);
    const title = _t('{name} / 마름 조각 {count}/{total}', {
        name: _t('밑거름의 우물'),
        count: elder.entry.length - missing.length, total: elder.entry.length
    });
    return { title, ...(trailGate(runtime, view) || trailStep(runtime, view, missing)) };
}
