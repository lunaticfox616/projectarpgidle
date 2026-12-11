// index.html의 <script> 순서대로 게임 전체를 node vm에 올린다.
//
// 점진적으로 ESM 원본을 도입하지만 기존 소비자들은 아직 전역을 통해 서로를 부른다. 그래서
// "실제로 불러왔을 때 그 함수가 전역에 있는가"는 소스만 읽어서는 알 수 없고,
// 한 번 올려 봐야 안다. mergeDefaults 같은 관문 함수나 모듈 간 호출면 검사가
// 이 로더를 쓴다.
//
// DOM은 최소 shim만 준다. 파일들이 로드 시점에 document/window를 건드리므로
// 없으면 로드 자체가 실패한다. 화면을 검사하려는 것이 아니라 로드를 통과시키는 것이 목적이다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPOSITORY_ROOT = path.resolve(__dirname, '..', '..');
// js/ and data/ are build output: make them before anything here reads them.
require('./ensure-modules').ensureModules();

// index.html의 <script src> 순서와 같아야 한다. 이 목록 자체가 로드 순서 계약이다.
const LOAD_ORDER = [
    'data/constants.js', 'data/level-progression.js', 'data/build-stat-inputs.js', 'data/content-progression.js', 'data/maps.js', 'data/story-journal.js', 'data/act-exploration-maps.js', 'data/cosmos-route.js', 'data/exploration-regions.js', 'data/atlas-board.js', 'data/atlas-chart.js', 'data/atlas.js', 'data/atlas-endgame.js', 'data/loot-omens.js', 'data/knitting.js', 'data/memory-leaves.js', 'data/gem-core-forge.js', 'data/skills.js', 'data/skill-effect-expansion.js', 'data/skill-fx-atlas.js', 'data/endgame-progression.js', 'data/severed-wanderers.js', 'data/items.js', 'data/currency-exchange.js', 'data/weapon-categories.js', 'data/affix-tags.js', 'data/region-affixes.js', 'data/item-influences.js', 'data/colony-wards.js', 'data/ember-corruption.js', 'data/memory-dungeon.js', 'data/boss-variants.js', 'data/sap-catalysts.js', 'data/garden-oils.js', 'data/stump-nursery.js', 'data/weapon-mastery.js', 'data/chronicle.js', 'data/unique-equipment.js', 'data/offline-progress.js',
     'data/stump-box.js', 'data/talismans.js', 'data/stump-cube.js', 'data/core-items.js', 'data/player-stall.js', 'data/passives.js', 'data/ascendancies.js', 'data/hana-weapon-combos.js', 'data/stage-characters.js', 'data/stage-view.js', 'data/stage-story-art.js', 'data/hana-skill-fx.js', 'data/passive-node-id-migrations.js', 'data/passive-tree-v22.js', 'data/wisp-monster-visuals.js', 'data/bosses.js', 'data/wisp-sprites.js', 'data/monster-sprites.js', 'data/monster-combat-roles.js', 'data/boss-fx.js', 'data/woodsman-battle.js', 'data/wisp-summons.js', 'data/rewards.js',
    'data/talent-cards.js', 'data/hotkeys.js', 'data/locales/ko.js',
    'js/utils.js', 'js/i18n.js', 'js/hotkeys.js', 'js/app-platform.js', 'js/ui-audio.js', 'js/ui-feedback.js', 'js/selection-dialog-ui.js', 'js/stat-tone-text-ui.js', 'js/exploration-layouts.js', 'js/content-maps.js', 'js/act-exploration-map.js', 'js/act-exploration-rooms.js', 'js/act-exploration-sight.js', 'js/act-exploration-motion.js', 'js/gem-drop-rewards.js', 'js/act-exploration-loot.js', 'js/act-exploration-state.js', 'js/exploration-objects.js', 'js/act-exploration-doors.js', 'js/exploration-ground-loot.js', 'js/stump-box.js', 'js/item-appraisal.js', 'js/player-stall.js', 'js/auction-house.js', 'js/level-progression.js', 'js/gem-progression.js', 'js/state.js', 'js/tutorial-history.js', 'js/combat-loot-receipts.js', 'js/ui-display.js', 'js/combat-clock.js', 'js/content-progression.js', 'js/unlock-plan.js', 'js/endgame-progression.js', 'js/salvage-recovery.js', 'js/unique-hunt.js', 'js/offline-progress.js', 'js/records.js', 'js/crafting-workspace-state.js', 'js/save.js', 'js/items.js', 'js/black-market.js', 'js/weapon-categories.js', 'js/equipment-loadouts.js', 'js/equipment-inventory-grid.js',
    'js/crafting-payment.js', 'js/equipment-crafting.js', 'js/item-tooltip-rules.js', 'js/passive-routing.js', 'js/guest-save-check.js', 'js/passive-selection-ui.js', 'js/play-feedback-ui.js', 'js/battle-visual-runtime.js', 'js/passives.js', 'js/canvas-battle-assets.js', 'js/craft-currency.js', 'js/item-rolls.js', 'js/currency-exchange.js', 'js/item-save-slim.js', 'js/loot.js', 'js/background-build-cache.js',
     'js/equipment-stat-resolution.js', 'js/gem-core-forge.js', 'js/skills.js', 'js/core-items.js', 'js/equipment-sockets.js', 'js/talismans.js', 'js/talisman-effects.js', 'js/talisman-combat.js', 'js/stump-cube-recipes.js', 'js/stump-cube.js', 'js/support-runes.js', 'js/build-loadout-runes.js', 'js/combat-support-runes.js', 'js/combat-projectile-shots.js', 'js/combat-support-summons.js', 'js/skill-effect-expansion.js', 'js/combat-grid.js', 'js/skill-gem-casts.js', 'js/skill-gem-casts-v313.js', 'js/act-exploration-progress.js', 'js/exploration-object-combat.js', 'js/act-exploration-ui.js', 'js/act-exploration-rooms-ui.js', 'js/currency-acquisition-ui.js', 'js/condition-patterns.js', 'js/hidden-journal.js', 'js/severed-wanderers.js',
    'js/enemy-attack-rules.js', 'js/combat-patterns.js', 'js/boss-moves.js', 'js/combat-woodsman.js', 'js/combat-woodsman-stumps.js', 'js/combat-room-invader.js', 'js/enemy-ambush.js', 'js/cosmos-rules.js', 'js/combat-build-stats.js', 'js/combat-equipment-stats.js', 'js/player-stat-cache.js', 'js/cosmos-route.js', 'js/loot-omens.js', 'js/memory-leaves.js', 'js/atlas-maps.js', 'js/atlas-passives.js', 'js/atlas-encounters.js', 'js/atlas-epoch.js', 'js/atlas-board.js', 'js/atlas.js', 'js/atlas-endgame.js', 'js/loop-mutation.js', 'js/basic-skills.js', 'js/combat.js', 'js/combat-summon-stats.js', 'js/combat-tick.js', 'js/ascendancy-node-rules.js', 'js/player-stats.js', 'js/combat-resources.js', 'js/combat-enemy-build.js', 'js/combat-skill-effects.js', 'js/combat-encounters.js', 'js/combat-kill-rewards.js', 'js/combat-player-attack.js', 'js/combat-enemy-turn.js', 'js/loop-reset.js', 'js/combat-incidents.js', 'js/region-affix-effects.js', 'js/item-influences.js', 'js/item-influences-ui.js', 'js/colony-wards.js', 'js/world-tree-bark.js', 'js/colony-wards-ui.js', 'js/bag-items.js', 'js/bag-items-ui.js', 'js/equipment-window-ui.js', 'js/ember-corruption.js', 'js/memory-dungeon.js', 'js/boss-variants.js', 'js/sap-catalysts.js', 'js/garden-oils.js', 'js/stump-nursery.js', 'js/weapon-mastery.js', 'js/chronicle.js', 'js/atlas-run.js', 'js/atlas-finds.js', 'js/mobility-skill.js', 'js/wisp-summons.js', 'js/combat-ehp.js', 'js/equipment-triage.js', 'js/canvas-slash-vfx.js', 'js/canvas-skill-footprint.js', 'js/canvas-earth-spikes.js', 'js/canvas-trial-traps.js', 'js/canvas-skill-signatures.js', 'js/canvas-fx-remake.js', 'js/canvas-redrawn-skill-fx.js', 'js/canvas-wisp-summon-fx.js', 'js/canvas-world-tree-native.js', 'js/canvas-world-tree-fx.js', 'js/canvas-combat-feedback.js', 'js/canvas-enemy-projectiles.js', 'js/battle-ground-loot-ui.js', 'js/canvas-act-exploration.js', 'js/canvas-exploration-objects.js', 'js/stage-asset-retry.js', 'js/canvas-stage-pictures.js', 'js/canvas-stage-cache.js', 'js/canvas-stage-dots.js', 'js/canvas-stage-rings.js', 'js/canvas-stage-actors.js', 'js/canvas-stage-objects.js', 'js/canvas-stage-story.js', 'js/canvas-stage-door-marks.js', 'js/canvas-stage-scene.js', 'js/canvas-stage-room-pictures.js', 'js/canvas-stage-rooms.js', 'js/canvas-act-title-card.js', 'js/canvas-battle-units.js', 'js/canvas-boss-entrance.js', 'js/canvas-enemy-ambush.js', 'js/canvas-boss-attacks.js', 'js/canvas-woodsman.js', 'js/canvas-wisp-actors.js', 'js/canvas-monster-actors.js', 'js/canvas-stage-warmup.js', 'js/battle-frame-stats.js', 'js/canvas-battle-draw-list.js', 'js/canvas-battlefield.js',
'js/canvas-attack-fx.js', 'js/canvas-passive-tree.js', 'js/equipment-inventory-grid-ui.js', 'js/equipment-inspection-ui.js', 'js/loop-ui.js', 'js/loop-mutation-ui.js', 'js/loop-automation-ui.js', 'js/world-tree-bark-ui.js',  'js/endgame-progression-ui.js', 'js/system-tutorials-ui.js', 'js/tutorial-ui.js', 'js/story-journal-ui.js', 'js/inventory-search-ui.js', 'js/colony-ward-ui.js', 'js/ui-panel-markup.js', 'js/underworld-rune-ui.js', 'js/tab-layout-ui.js', 'js/chaos-infuser-ui.js', 'js/core-items-ui.js', 'js/fishing-ui.js', 'js/level-progression-ui.js', 'js/crafting-goal-options.js', 'js/ember-corruption-ui.js', 'js/memory-dungeon-ui.js', 'js/boss-variants-ui.js', 'js/sap-catalysts-ui.js', 'js/garden-oils-ui.js', 'js/weapon-mastery-ui.js', 'js/chronicle-ui.js', 'js/crafting-workspace-ui.js', 'js/ui-runtime-ui.js', 'js/map-cards-ui.js', 'js/tab-navigation-ui.js', 'js/map-discovery-ui.js', 'js/realm-entry-ui.js', 'js/realm-content-ui.js', 'js/gem-cards-ui.js', 'js/combat-log-ui.js', 'js/tooltips-ui.js', 'js/battlefield-sprites-ui.js', 'js/combat-hud-ui.js', 'js/passive-tree-ui.js', 'js/loop-ascend-ui.js', 'js/away-settlement-ui.js', 'js/startup-screen-ui.js', 'js/patch-notes-ui.js', 'js/cloud-save-ui.js', 'js/shop-view-ui.js', 'js/market-ui.js', 'js/black-market-ui.js', 'js/equipment-loot-ui.js', 'js/content-progression-ui.js', 'js/salvage-recovery-ui.js', 'js/unique-hunt-ui.js', 'js/equipment-loadouts-ui.js',  'js/stump-talisman-ui.js', 'js/stump-cube-ui.js', 'js/stump-ripening-ui.js', 'js/stump-harvest-ui.js', 'js/stump-box-ui.js', 'js/stump-box-drag-ui.js', 'js/player-stall-ui.js',
    'js/gem-selection-ui.js', 'js/support-gem-sigil-ui.js', 'js/gem-slot-dialog-ui.js', 'js/gem-core-forge-ui.js', 'js/skill-gem-board-ui.js', 'js/skills-ui.js',   'js/equipment-sockets-ui.js', 'js/equipment-aux-ui.js', 'js/records-ui.js',
    'js/knitting.js', 'js/knitting-rewards.js', 'js/knitting-ui.js',
    'js/talent-cards.js', 'js/talent-precise.js',
    'js/cosmos-route-ui.js', 'js/atlas-board-ui.js', 'js/atlas-ui.js', 'js/atlas-passives-ui.js', 'js/ascendancy-tree-ui.js', 'js/atlas-epoch-ui.js', 'js/atlas-endgame-ui.js', 'js/exploration-atlas-ui.js', 'js/canvas-side-encounters.js', 'js/side-encounter-ui.js', 'js/save-migration-wisp-summons.js', 'js/save-migrations.js', 'js/build-feedback-ui.js', 'js/combat-replay.js', 'js/settings-ui.js', 'js/game-tab-guard-ui.js', 'js/cloud-session-guard-ui.js', 'js/main.js'
];
// main의 실제 스케줄러까지 읽지만 setTimeout/DOM 이벤트 shim은 자동 부팅을 실행하지 않는다.
// UI-window-manager·goal-system 등 DOM 조립 모듈은 실제 브라우저 검사에서 검증한다.
// index.html 전체 순서와의 일치는 smoke-boot-script-contract.js가 확인한다.

// runtimeScripts: optional [{file, code}] from packClassicScripts for checking the
// same domain/save runtime after release packaging. Default callers keep LOAD_ORDER.
function buildGameRuntime(sourceOverrides = {}, eventTarget = null, documentOverrides = {}, runtimeScripts = null, environmentOverrides = {}) {
    const noop = () => {};
    const stubCtx = {
        fillRect: noop, clearRect: noop, drawImage: noop, save: noop, restore: noop,
        beginPath: noop, arc: noop, fill: noop, stroke: noop, closePath: noop, clip: noop,
        moveTo: noop, lineTo: noop, fillText: noop, translate: noop, rotate: noop,
        scale: noop, setTransform: noop, putImageData: noop,
        measureText: () => ({ width: 0 }), getImageData: () => ({ data: [] }),
        createLinearGradient: () => ({ addColorStop: noop })
    };
    const makeEl = () => ({
        style: {}, dataset: {}, children: [], childNodes: [],
        classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
        innerHTML: '', innerText: '', textContent: '', value: '',
        hidden: false, disabled: false, checked: false, offsetParent: null,
        showModal() { this.open = true; }, close() { this.open = false; },
        appendChild: noop, insertBefore: noop, removeChild: noop, remove: noop,
        setAttribute: noop, getAttribute: () => null, removeAttribute: noop, toggleAttribute: noop,
        addEventListener: noop, removeEventListener: noop,
        querySelector: () => null, querySelectorAll: () => [], closest: () => null,
        getBoundingClientRect: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
        getContext: () => stubCtx
    });
    const context = {
        console: { log: noop, warn: noop, error: noop, info: noop },
        setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
        requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
        Math, JSON, Date, Number, String, Boolean, Array, Object, Set, Map, WeakMap, Promise, structuredClone, AbortController,
        isNaN, parseInt, parseFloat, Infinity, NaN,
        performance: { now: () => Date.now() },
        localStorage: { getItem: () => null, setItem: noop, removeItem: noop, clear: noop, length: 0 },
        navigator: { userAgent: 'node', language: 'ko' },
        location: { href: 'http://localhost/', protocol: 'http:', search: '' },
        fetch: () => Promise.reject(new Error('vm has no network')),
        Image: function () { return makeEl(); },
        Path2D: require('./canvas-path'),
        matchMedia: () => ({ matches: false, addEventListener: noop, addListener: noop }),
        // 이 문서는 바뀌는 일을 알리지 않는다: 지켜보는 서비스(modules/browser/body-marks-watch.mjs)는 켜지기만 한다.
        MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
        addEventListener: noop, removeEventListener: noop, dispatchEvent: noop,
        getComputedStyle: () => ({ getPropertyValue: () => '' }),
        innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
        scrollTo: noop, alert: noop, confirm: () => false, prompt: () => null
    };
    if(eventTarget)Object.assign(context,{
        CustomEvent,
        addEventListener:eventTarget.addEventListener.bind(eventTarget),
        removeEventListener:eventTarget.removeEventListener.bind(eventTarget),
        dispatchEvent:eventTarget.dispatchEvent.bind(eventTarget)
    });
    // Native services capture platform functions at construction, so test clocks/timers must be supplied before loading.
    Object.assign(context, environmentOverrides);
    context.window = context;
    context.globalThis = context;
    context.self = context;
    context.document = {
        readyState: 'complete', hidden: false, visibilityState: 'visible',
        body: makeEl(), documentElement: makeEl(), head: makeEl(),
        getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
        createElement: makeEl, createTextNode: makeEl, createDocumentFragment: makeEl,
        addEventListener: noop, removeEventListener: noop, hasFocus: () => true
    };
    // DOM boundary supplied by interaction tests; production modules remain unmodified.
    Object.assign(context.document, documentOverrides);
    vm.createContext(context);
    (runtimeScripts || LOAD_ORDER.map(file => ({file}))).forEach(({file, code}) => {
        // Read from the repository root, not the working folder, so a tool started from elsewhere (the app's launcher) loads the same game.
        vm.runInContext(sourceOverrides[file] ?? code ?? fs.readFileSync(path.join(REPOSITORY_ROOT, file), 'utf8'), context, { filename: file });
    });
    return context;
}

module.exports = { LOAD_ORDER, buildGameRuntime };
