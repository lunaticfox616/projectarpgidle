import { prizeHint } from '../common/incident-prize.mjs';
import { encounterRoll, encounterTitle, doubleBloom, passageName } from '../common/encounter-roll.mjs';
import { atlasSpoilsLine, nodeName, mapName, tierLabel } from './atlas-view-model.mjs';
import { lostRewards } from './atlas-view-results.mjs';

export function dropsText(runtime, detail) {
    const parts = [];
    if (detail.room) parts.push(`${detail.golden ? `${runtime.deps.ATLAS.goldenRoom.prefix} ` : ''}${runtime.deps.ATLAS.encounters[detail.room].name} 정리: ${detail.rewards.map(([key, n]) => `${(0, runtime.deps._t)(runtime.deps.getCurrencyInfo(key).name)} ${n}`).join(', ') || (0, runtime.deps._t)('보상 없음')}`);
    if (detail.maps.length) parts.push(detail.maps.map(map => mapName(runtime, map)).join(', '));
    if (detail.fragments.length) parts.push(`각인 ${detail.fragments.map(id => runtime.deps.atlas.fragment(id).name).join(', ')}`);
    // 깨어난 뒤 제단 · 리그 방의 재료(js/atlas-endgame.js roomItems): 보스를 잡아야 보관함에 들어온다.
    if (detail.late && detail.late.length) parts.push(`${detail.late.map(([id, n]) => `${runtime.deps.atlasEndgame.itemName(id)} ${n}`).join(', ')} (보스를 잡으면 받음)`);
    return `🗺️ ${parts.join(', ')}`;
}

export function logClass(runtime, detail) {
    if (detail.kind === 'failed') return 'death';
    return detail.kind === 'complete' && (detail.first || detail.bonus || detail.seed) ? 'loot-unique' : 'season-up';
}

export function returnText(runtime, detail) {
    if (detail.board) return ' → 심재의 나이테에서 다음 길을 고르세요.';
    if (detail.next) return '';
    const kind = runtime.deps.atlas.node(detail.nodeId)?.kind;
    if (!detail.memory?.spoils && ['map', 'guardian', 'pinnacle'].includes(kind)) return runtime.deps._t(' → 차륜 거점에서 다음 지침을 고를 수 있습니다.');
    if (runtime.deps.game.settings.mapCompleteAction === 'stop') return ' → 완료 후 멈춤 설정으로 전투를 멈춥니다.';
    return ' → 특수 도전을 마치고 원래 사냥터로 돌아갑니다.';
}

/** 받은 지도석 알림(토스트): 첫 완료가 연 지도와 패시브 별이 준 지도석, 마지막 포털이 닫혀 돌려받은 지도석, 별이 찾은 형체 없는 이슬.
 * 방치 정산 중에는 띄우지 않는다. */
export function stoneToast(runtime, detail) {
    // 검사 런타임(scripts/lib/replay-fixture.js)에는 토스트가 없다.
    if (runtime.deps.game.isBackgroundCalculation || typeof runtime.deps.showGameToast !== 'function') return;
    const granted = grantedCount(detail);
    const text = granted ? (0, runtime.deps._t)('새 지침 {count}개를 얻었습니다.', { count: granted })
        : detail.kind === 'failed' && detail.refund ? (0, runtime.deps._t)('포털이 모두 닫혀 T{tier} 지침 1개를 돌려받았습니다.', { tier: detail.refund.tier }) : '';
    if (text) (0, runtime.deps.showGameToast)(text, { tone: 'reward', duration: 3600 });
    const dew = detail.kind === 'complete' && detail.stars ? detail.stars.dew : 0;
    if (dew) dewToast(runtime, (0, runtime.deps._t)('형체 없는 이슬 {count}개를 얻었습니다.', { count: dew }));
}

/** A clear's stones: one per newly opened map and the ones the passive stars gave. */
function grantedCount(detail) {
    if (detail.kind !== 'complete') return 0;
    return (detail.granted || []).length + (detail.stars ? detail.stars.stones.length : 0);
}

/** 형체 없는 이슬 알림(토스트): 달의 별이 찾은 이슬, 입장 때 남긴 이슬(atlas-view-actions open). */
export function dewToast(runtime, text) {
    if (runtime.deps.game.isBackgroundCalculation || typeof runtime.deps.showGameToast !== 'function') return;
    (0, runtime.deps.showGameToast)(text, { tone: 'reward', duration: 3600 });
}

/** 완료 줄의 등급: 지침으로 연 천문도 지도는 T 등급, 나이테 원정, 기억, 수호자, 후반 싸움은 싸움 등급. */
function clearTier(runtime, detail) {
    const chart = !detail.board && !detail.memory?.spoils && runtime.deps.atlas.node(detail.nodeId)?.kind === 'map';
    return tierLabel(runtime, chart ? detail.tier : detail.combatTier, chart);
}

function expeditionName(runtime,type,roll,site) {
    const {ATLAS,_t}=runtime.deps;
    const name=site?.crown?_t('검은 대관식'):_t(ATLAS.encounters[type].name);
    if (!site?.graft) return encounterTitle(roll,name,_t);
    return _t('겹뿌리 원정 / {host} × {guest}',{host:name,guest:_t(ATLAS.encounters[site.graft].name)});
}

function expeditionNotice(runtime,type) {
    const {game,_t}=runtime.deps;
    const roll=encounterRoll(game.actExploration?.packs[0]);
    const site=game.atlas.run.passages?.sites.find(row=>row.type===type);
    const crown=site?.crown, bloom=doubleBloom(game.atlas.run,site);
    const title=expeditionName(runtime,type,roll,site);
    if(!roll?.unique)return title;
    const extra=atlasSpoilsLine(runtime,roll);
    return [bloom && _t('겹꽃이 핀 밤'),title,_t(roll.special.rule),prizeHint(roll,game,_t,crown || bloom),extra && _t('추가 전리품')+' '+extra].filter(Boolean).join(' / ');
}

function passageNotice(runtime,type) {
    const {game,ATLAS,_t}=runtime.deps, run=game.atlas.run;
    const site=run.passages?.sites.find(row=>row.type===type);
    const name=_t(passageName(run,site,ATLAS.encounters[type].name));
    return _t('바닥이 갈라져 {name} 입구가 열렸습니다. 바닥의 틈을 눌러 들어가세요.',{name});
}

export function announce(runtime, detail) {
    const text = {
        passage: () => passageNotice(runtime,detail.type),
        expedition: () => expeditionNotice(runtime,detail.type),
        board: () => detail.message,
        omen: () => (0, runtime.deps._t)('🔮 뿌리를 품은 몬스터에게서 {name}를 얻었습니다.', { name: (0, runtime.deps._t)(runtime.deps.ORB_DB[detail.key].name) }),
        complete: () => `🗺️ ${detail.name} ${clearTier(runtime, detail)} 완료${detail.first ? (0, runtime.deps._t)(', 첫 완료') : ''}${detail.bonus ? (0, runtime.deps._t)(', 보너스 달성') : ''}${detail.drops ? (0, runtime.deps._t)(', 지침 {drops}개', { drops: detail.drops }) : ''}`
            + (detail.ticket ? `, ${(0, runtime.deps._t)(runtime.deps.ORB_DB[detail.ticket].name)}` : '') + (detail.seed ? (0, runtime.deps._t)(', 세계수 씨앗 {seeds}/{max}', { seeds: detail.seeds, max: runtime.deps.ATLAS.seeds.max }) : '')
            + (detail.next ? (0, runtime.deps._t)(' → 다음 지도: {next}', { next: nodeName(runtime, detail.next) }) : returnText(runtime, detail)),
        portal: () => (0, runtime.deps._t)('🌀 {REASON}, 남은 포털 {portals}', { REASON: runtime.state.REASON[detail.reason] || detail.reason, portals: detail.portals }),
        failed: () => (0, runtime.deps._t)('🗺️ {REASON}, 포털이 모두 닫혀 지도가 실패했습니다.', { REASON: runtime.state.REASON[detail.reason] || detail.reason }),
        drops: () => dropsText(runtime, detail),
        starter: () => detail.opened ? `🌳 세계수 아틀라스가 열렸습니다${detail.count ? (0, runtime.deps._t)(', 지침 {count}개', { count: detail.count }) : ''}` : (0, runtime.deps._t)('🌳 이번 루프의 지침 {count}개가 보관함에 들어왔습니다.', { count: detail.count })
    }[detail.kind];
    if (!text) return;
    (0, runtime.deps.addLog)(text(), logClass(runtime, detail));
    stoneToast(runtime, detail);
    if (detail.kind === 'complete' && (detail.lost || detail.lostFragments)) (0, runtime.deps.addLog)((0, runtime.deps._t)('보관 한도가 가득 차 {detail}를 보관하지 못했습니다.', { detail: lostRewards(runtime, detail).join(', ') }), 'attack-monster');
    if (detail.kind === 'starter' && detail.opened) runtime.deps.contentUnlockUi.announceJourney('map-explore-worldtree');
    runtime.state.signature = '';
}
