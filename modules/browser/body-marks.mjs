/**
 * 화면 상태를 body의 클래스(`shows-...`)로 옮긴다. 스타일은 `body:has(...)` 대신 이 표시를 읽는다.
 * body에서 출발하는 :has()는 툴팁 글을 한 번 바꿀 때마다 문서 전체를 다시 훑었다(2026-12-11 측정, docs/ui-display.md).
 *
 * 한 줄: [표시, 묻는 선택자들, 지켜볼 요소]. 묻는 선택자는 예전 :has() 괄호 안의 것을 쉼표마다 나눠 적는다(하나라도 맞으면 표시가 붙는다).
 * 쉼표 목록을 한 번에 물으면 브라우저가 문서의 모든 요소를 대 보지만, 낱개는 id나 클래스로 곧장 찾는다(한 번 맞추는 데 1.2ms → 0.3ms).
 * 지켜볼 요소는 그 답을 바꿀 수 있는 요소로, 살아 있는 동안 바뀌지 않는 id, 태그, 고정 클래스로만 적는다
 * (그 요소가 생기거나 사라지거나 body-marks-watch.mjs의 WATCHED_ATTRIBUTES가 바뀌면 다시 묻는다).
 * 표시는 syncBodyMarks만 쓴다. 새 표시는 여기에 줄을 더하고, 스타일의 `shows-` 이름은 `npm run check:css`가 이 목록과 맞춰 본다.
 */
const TAB = '.tab-content';
const PIP = '#mobile-battle-pip';
const FLOATING = '.mobile-battle-dock.is-shown:not(.is-tree-docked, .is-workshop-docked, .is-map-docked)';
const LOOP_OVERLAYS = Object.freeze(['#loop-ready-overlay', '#loop-decision-overlay', '#loop-hero-select-overlay', '#loop-cinematic', '#reward-overlay', '#patch-notes-overlay']);
/** @type {ReadonlyArray<readonly [string, ReadonlyArray<string>, string]>} */
export const BODY_MARKS = Object.freeze([
    ['shows-tab-battle', ['#tab-battle.active'], TAB],
    ['shows-tab-items', ['#tab-items.active'], TAB],
    ['shows-tab-char', ['#tab-char.active'], TAB],
    // 휴대폰에서 바깥 스크롤 없이 화면을 채우는 관리 탭들.
    ['shows-pane-tab', ['#tab-items.active', '#tab-skills.active:not(.merged-subtab-pane)', '#tab-settings.active', '#tab-season.active', '#tab-char.active',
        '#tab-trade.active', '#tab-journal.active', '#tab-map.active', '#tab-stump.active'], TAB],
    // 화면 아래에 누를 것이 있어 알림이 위로 비키는 상태: 패시브 탭과 그 상세, 장비 상세 시트, 전직 카드.
    ['shows-bottom-action', ['#tab-char.active', '#passive-mobile-detail:not([hidden])', '#ui-equipment-inventory-inspector:popover-open', '#tab-traits.active .ascend-detail:not(.is-empty)'],
        TAB + ', #passive-mobile-detail, #ui-equipment-inventory-inspector, .ascend-detail'],
    ['shows-passive-detail', ['#passive-mobile-detail:not([hidden])'], '#passive-mobile-detail'],
    ['shows-selection', ['.selection-overlay'], '.selection-overlay'],
    ['shows-away-result', ['#background-combat-result-overlay'], '#background-combat-result-overlay'],
    // 전장의 통로 안내를 가리는 창들.
    ['shows-stage-cover', ['dialog:modal', '.mobile-battle-tab #ui-goal-drawer.expanded', '#loop-hero-select-overlay.active', '.tutorial-overlay.active', '.background-combat-progress-overlay', '.background-combat-result-overlay', '.selection-overlay.active'],
        'dialog, #ui-goal-drawer, #loop-hero-select-overlay, .tutorial-overlay, .background-combat-progress-overlay, .background-combat-result-overlay, .selection-overlay'],
    ['shows-modal-dialog', ['dialog:modal'], 'dialog'],
    ['shows-gem-picker', ['#gem-slot-dialog', '#gem-engrave-slot-overlay'], '#gem-slot-dialog, #gem-engrave-slot-overlay'],
    ['shows-tutorial', ['#tutorial-overlay.active'], '#tutorial-overlay'],
    ['shows-story-scene', ['#tutorial-overlay.is-story-scene.active'], '#tutorial-overlay'],
    ['shows-overlay', ['.tutorial-overlay.active'], '.tutorial-overlay'],
    ['shows-loop-overlay', LOOP_OVERLAYS.map(id => id + '.active'), LOOP_OVERLAYS.join(', ')],
    ['shows-rail-misc', ['#ui-rail-misc-panel:not([hidden])'], '#ui-rail-misc-panel'],
    ['shows-gauge-layout', ['#battle-hud-layout-dialog[open][data-battle-layout-view="gauges"]'], '#battle-hud-layout-dialog'],
    ['shows-map-dock', ['#tab-battle.active #mobile-combat-map-dock:not([hidden])'], TAB + ', #mobile-combat-map-dock'],
    ['shows-coach-card', ['.tutorial-action-card:not([hidden])'], '.tutorial-action-card'],
    // 떠 있는(다른 판에 붙지 않은) 작은 전투 화면, 그리고 그것이 접힌 상태.
    ['shows-floating-pip', [PIP + FLOATING], PIP],
    ['shows-folded-pip', [PIP + '.is-collapsed' + FLOATING], PIP],
    ['shows-boss-target', ['#ui-enemy-list:not([hidden]) .enemy-card.targeted:is(.enemy-elite, .enemy-boss)'], '#ui-enemy-list, .enemy-card']
]);

/**
 * 지금의 화면 상태로 표시를 맞춘다. 서비스가 변화를 보고 다음 그리기 전에 부르므로 보통은 부를 일이 없다.
 * 상태를 바꾼 그 자리에서 곧바로 크기나 위치를 재는 코드만 재기 전에 부른다(탭 전환, HUD 배치 창의 보기 전환).
 * @param {Document} document
 */
export function syncBodyMarks(document) {
    const marks = document.body.classList;
    for (const [name, selectors] of BODY_MARKS) marks.toggle(name, selectors.some(selector => document.querySelector(selector) !== null));
}
