import { battlePresentationSuspended } from './battle-presentation-gates.mjs';

const MAP_CONTEXTS = [
    ['atlas', 'map-explore-worldtree'], ['labyrinth', 'map-explore-labyrinth'], ['chaosRealm', 'map-tab-chaos-realm'],
    ['sky', 'map-tab-sky'], ['colony', 'map-explore-colony'], ['beehive', 'map-explore-beehive'],
    ['timerift', 'map-explore-timerift'], ['underworld', 'map-tab-underworld']
];

/** 접힌 모습은 빽빽한 화면이 빌려 쓴다: 그림 대신 전투 보기 단추 하나(누르면 펼친다). 펼친 그림에는 단추가 없다(2026-11-23 사용자: 전투로, 접기 단추 제거). */
export function setBattlePreviewCollapsed(deps, host, collapsed) {
    host.classList.toggle('is-collapsed', collapsed);
    host.querySelector('[data-pip-toggle]').setAttribute('aria-expanded', String(!collapsed));
}

function syncContext(deps, host, context) {
    if ((host.dataset.compactContext || '') !== context) {
        if (host.hasAttribute('data-context-collapsed')) {
            setBattlePreviewCollapsed(deps, host, host.dataset.contextCollapsed === 'true');
            delete host.dataset.contextCollapsed;
        }
        if (context) {
            host.dataset.contextCollapsed = String(host.classList.contains('is-collapsed'));
            setBattlePreviewCollapsed(deps, host, true);
        }
        host.dataset.compactContext = context;
    }
    for (const [name, id] of MAP_CONTEXTS) {
        const panel = deps.document.getElementById(id);
        if (!panel) continue;
        const hasPip = context === name && deps.game.settings.showMobileBattlePip !== false;
        panel.classList.toggle('has-battle-pip', hasPip);
        panel.classList.toggle('is-pip-expanded', hasPip && !host.classList.contains('is-collapsed'));
    }
}

const equipmentBattleReadAt = new WeakMap();

/** 장비 화면을 보고 있을 때만 실제 전투와 최신 기록 한 줄을 확인한다. 별도의 타이머는 두지 않는다. */
function syncEquipmentBattleLine(deps, line) {
    if (!line) return;
    const now = deps.now(), before = equipmentBattleReadAt.get(line) ?? -Infinity;
    if (now - before < 200) return;
    equipmentBattleReadAt.set(line, now);
    const view = equipmentBattleState(deps), status = line.firstElementChild;
    if (line.dataset.state !== view.state) line.dataset.state = view.state;
    if (status.textContent !== view.label) status.textContent = view.label;
    const message = line.children[1];
    const latest = deps.document.getElementById('log')?.lastElementChild?.textContent.trim() || '';
    if (message.textContent !== latest) message.textContent = latest;
}

function equipmentBattleState(deps) {
    if (battlePresentationSuspended(deps) || deps.background.failed || deps.foregroundPaused) {
        return { state: 'paused', label: deps._t('전투 일시 정지') };
    }
    return deps.foregroundCombatActive
        ? { state: 'active', label: deps._t('전투 진행 중') }
        : { state: 'waiting', label: deps._t('전투 대기 중') };
}

function itemTarget(deps) {
    const { document } = deps;
    if (!document.querySelector('#tab-items.active')) return { context: '', anchor: null };
    const runes = document.querySelector('#tab-items.active #tab-skills.active');
    if (runes) return { context: 'runes', anchor: runes };
    const craft = document.querySelector('#tab-items.active .merged-subtab-pane.active #item-tab-craft.active');
    if (craft) return { context: 'craft', anchor: craft };
    const pane = document.querySelector('#tab-items.active #item-tab-equip.active');
    if (pane && deps.display.matches('(orientation: portrait)')) {
        syncEquipmentBattleLine(deps, pane.querySelector('#equipment-live-battle'));
    }
    return { context: pane ? 'equipment' : 'items', anchor: null };
}

function dockTarget(deps) {
    const document = deps.document;
    if (!deps.display.matches('(max-width: 1080px)')) return { context: '', anchor: null };
    if (document.querySelector('#tab-guide.active')) return { context: 'guide', anchor: null };
    const workshop = document.querySelector('#tab-map.active #map-tab-fishing.active #fishing-workshop[data-mobile-selected="true"] #fishing-battle-preview');
    if (workshop) return { context: 'fishing', anchor: workshop };
    const title = deps.display.matches('(orientation: landscape) and (max-height: 600px)')
        ? document.querySelector('#tab-char.active .merged-tab-shell:not(:has(> .window-tab-strip:not([hidden]))) .h2-right') : null;
    if (title) return { context: 'tree', anchor: title };
    const world = document.querySelector('#tab-map.active #map-tab-zones.active #map-explore-atlas.active');
    if (world) return { context: 'world', anchor: world };
    const map = MAP_CONTEXTS.find(([, id]) => document.querySelector(`#tab-map.active #${id}.active`));
    return map ? { context: map[0], anchor: null } : itemTarget(deps);
}

/** Dense views borrow the folded state; leaving restores the player's previous choice. */
export function dockBattlePreview(deps, host) {
    const dock = dockTarget(deps);
    syncContext(deps, host, dock.context);
    const docked = !!dock.anchor && (dock.context === 'fishing' || host.classList.contains('is-collapsed'));
    host.classList.toggle('is-tree-docked', docked && dock.context === 'tree');
    host.classList.toggle('is-panel-docked', docked && ['craft','runes'].includes(dock.context));
    host.classList.toggle('is-map-docked', docked && dock.context === 'world');
    host.classList.toggle('is-workshop-docked', docked && dock.context === 'fishing');
    const parent = docked ? dock.anchor : deps.document.body;
    if (host.parentElement !== parent) parent.appendChild(host);
}
