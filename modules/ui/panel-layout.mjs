/** Responsive battle docking and panel controls; owns the pointer listener used by tutorial placement. */
export class PanelLayout {
    constructor(deps, controls) {
        this.deps = deps;
        this.controls = controls;
        this.onPointer = e => { controls.mouseX = e.clientX; controls.mouseY = e.clientY; };
        deps.document.addEventListener('mousemove', this.onPointer);
    }

    dispose() { this.deps.document.removeEventListener('mousemove', this.onPointer); }

    syncBattleTabLayout(forceTabSwitch) {
        let tabBattle = this.deps.document.getElementById('tab-battle');
        let leftPane = this.deps.document.getElementById('left-pane');
        let battleColumn = this.deps.document.getElementById('battle-column');
        let battleBtn = this.deps.document.getElementById('btn-tab-battle');
        if ([tabBattle, leftPane, battleColumn, battleBtn].some(element => !element)) return;
        let isMobileBattle = this.deps.uiDisplay.matches(`(max-width: ${this.deps.MOBILE_BATTLE_BREAKPOINT}px)`);
        // 낮은 가로 화면에서는 두 화풍 모두 옆에 조작부를 둔다. 카메라 배율은 화풍 설정을 따른다.
        const splitBattle = isMobileBattle && !this.deps.uiDisplay.battleHudAtSide && this.deps.uiDisplay.mobileSplitBattle;
        this.dockBattleActions(battleColumn, isMobileBattle, splitBattle);
        this.deps.document.body.classList.toggle('mobile-battle-tab', isMobileBattle);
        this.deps.document.body.classList.toggle('mobile-battle-split', !!splitBattle);
        battleBtn.style.display = isMobileBattle ? 'flex' : 'none';
        const target = isMobileBattle ? tabBattle : leftPane;
        if (battleColumn.parentElement !== target) target.appendChild(battleColumn);
        if (isMobileBattle && forceTabSwitch && !tabBattle.classList.contains('active')) this.deps.switchTab('tab-battle');
    }

    dockBattleActions(column, isMobile, splitBattle) {
        const portrait = splitBattle && this.deps.uiDisplay.matches('(orientation: portrait)');
        this.dockPlayerEffects(column, isMobile, portrait);
        const belowField = isMobile && !this.deps.uiDisplay.battleHudAtSide;
        const actions = column.querySelector('.combat-zone-actions');
        const target = column.querySelector(belowField || splitBattle ? '.combat-panel' : '.combat-zone-row');
        if (actions && target && actions.parentElement !== target) target.appendChild(actions);
        this.dockPortraitShortcuts(column, actions, portrait);
        this.dockAutoButton(column, actions, portrait);
        this.dockVitals(column, isMobile, belowField && !splitBattle);
        this.dockPortraitProfile(column, portrait);
    }

    dockAutoButton(column, actions, portrait) {
        const button = column.querySelector('#btn-act-exploration-auto');
        const anchor = portrait ? column.querySelector('.combat-feed-title > .ui-context-dock-tab') : actions?.querySelector('#btn-combat-skill-window');
        if (button && anchor && anchor.previousElementSibling !== button) anchor.before(button);
    }

    dockPortraitProfile(column, portrait) {
        const profile = column.querySelector('.mobile-hero-profile');
        if (!profile) return;
        const free = portrait && this.deps.document.defaultView?.getComputedStyle(column).getPropertyValue('--portrait-vitals-mode').trim() === 'free';
        const host = column.querySelector(portrait && !free ? '.player-hud-shell' : '.mobile-battle-vitals');
        if (host && profile.parentElement !== host) host.prepend(profile);
    }

    dockPortraitShortcuts(column, actions, portrait) {
        if (!actions) return;
        const shortcuts = [
            ['#btn-combat-return', '.combat-zone-row-title'],
            ['#btn-combat-goal-toggle', '.combat-feed-title > .ui-context-dock-tab']
        ];
        for (const [selector, reference] of shortcuts) {
            const button = column.querySelector(selector);
            if (!button) continue;
            if (portrait) {
                const anchor = column.querySelector(reference);
                if (anchor?.nextElementSibling !== button) anchor?.after(button);
            } else if (button.parentElement !== actions) actions.appendChild(button);
        }
    }

    dockVitals(column, isMobile, aboveField) {
        const header = column.querySelector('.mobile-battle-vitals');
        if (!header) return;
        const headerParent = isMobile && !aboveField ? column.querySelector('.player-hud') : column;
        if (header.parentElement !== headerParent) {
            if (headerParent === column) column.querySelector('.combat-panel').before(header);
            else headerParent.prepend(header);
        }
        if (header.hidden === !isMobile) return;
        header.hidden = !isMobile;
        const name = column.querySelector('.player-hud-identity-row');
        const health = column.querySelector('.player-health-frame');
        if (!isMobile) column.querySelectorAll('.hp-detail-panel:popover-open').forEach(panel => panel.hidePopover());
        if (isMobile) {
            const profile = column.querySelector('.mobile-hero-profile');
            (profile ?? header).appendChild(name);
            header.appendChild(health);
        } else {
            column.querySelector('.player-hud-left-wing').prepend(name);
            column.querySelector('#act-exploration-panel').before(health);
        }
    }

    dockPlayerEffects(column, isMobile, portrait) {
        const sheet = column.querySelector('#mobile-effects-sheet');
        const strip = column.querySelector('#ui-player-ailments-under');
        if (!sheet || !strip) return;
        const life = portrait ? column.querySelector('.player-hud-vitals > .combat-hp-bar') : null;
        const target = life || (isMobile ? sheet : sheet.parentElement);
        column.toggleAttribute('data-inline-player-effects', Boolean(life));
        if (strip.parentElement === target) return;
        if (strip.parentElement === sheet && sheet.matches(':popover-open')) sheet.hidePopover();
        if (target === sheet.parentElement) sheet.after(strip);
        else target.appendChild(strip);
    }

    isTutorialOpen() {
        let overlay = this.deps.document.getElementById('tutorial-overlay');
        return !!this.controls.activeTutorial && !!overlay && overlay.classList.contains('active');
    }

    isLoadingOverlayOpen() {
        let overlay = this.deps.document.getElementById('loading-overlay');
        return !!overlay && overlay.classList.contains('active');
    }

    applyPanelLayoutSettings() {
        let leftPane = this.deps.document.getElementById('left-pane');
        let leftToggleButtons = ['left-pane-collapse-toggle', 'left-pane-floating-toggle']
            .map(id => this.deps.document.getElementById(id))
            .filter(Boolean);
        let leftExpandFab = this.deps.document.getElementById('left-pane-expand-fab');
        let combatFeed = this.deps.document.querySelector('.combat-feed');
        let combatLogToggleBtn = this.deps.document.getElementById('btn-combat-log-toggle');
        let isLeftCollapsed = !!(this.deps.game && this.deps.game.settings && this.deps.game.settings.leftPaneCollapsed);
        let isLogCollapsed = this.deps.uiDisplay.matches('(max-width: 1080px)')
            ? !this.deps.game.settings.mobileCombatLogExpanded : !!this.deps.game.settings.combatLogCollapsed;
        if (leftPane) leftPane.classList.toggle('collapsed', isLeftCollapsed);
        this.deps.document.body.classList.toggle('left-pane-collapsed', isLeftCollapsed);
        // 정적 UI를 새로 그릴 때마다 불린다. 같은 글자와 속성을 다시 쓰고 innerText를 읽으면 문서 스타일과 배치를 강제로 다시
        // 계산했다(2026-10-07 프레임 드랍: 몇 초마다 한 번씩 튀던 프레임). 바뀐 것만 쓴다.
        const leftLabel = this.deps._t(isLeftCollapsed ? '전투 패널 펼치기' : '전투 패널 접기');
        leftToggleButtons.forEach(button => this.syncPanelToggle(button, isLeftCollapsed ? '▶' : '◀', { 'data-tip': leftLabel, 'aria-label': leftLabel }));
        if (leftExpandFab) this.syncPanelToggle(leftExpandFab, '▶', {});
        if (combatFeed) combatFeed.classList.toggle('collapsed', isLogCollapsed);
        this.deps.document.body.classList.toggle('combat-log-collapsed', isLogCollapsed);
        const [logText, logLabel] = isLogCollapsed ? ['펼치기', '전투 기록 펼치기'] : ['접기', '전투 기록 접기'];
        if (combatLogToggleBtn) this.syncPanelToggle(combatLogToggleBtn, this.deps._t(logText), { 'aria-expanded': String(!isLogCollapsed), 'aria-label': this.deps._t(logLabel) });
    }

    syncPanelToggle(el, text, attributes) {
        if (el.textContent !== text) el.textContent = text;
        Object.entries(attributes).forEach(([name, value]) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); });
    }

    toggleLeftPaneCollapse() {
        this.deps.game.settings.leftPaneCollapsed = !this.deps.game.settings.leftPaneCollapsed;
        this.applyPanelLayoutSettings();
    }

    toggleCombatLogCollapse() {
        if (this.deps.uiDisplay.matches('(max-width: 1080px)')) this.deps.game.settings.mobileCombatLogExpanded = !this.deps.game.settings.mobileCombatLogExpanded;
        else this.deps.game.settings.combatLogCollapsed = !this.deps.game.settings.combatLogCollapsed;
        this.applyPanelLayoutSettings();
        // 숨긴 기록은 스크롤 자리를 잃는다. 사용자가 펼칠 때만 최신 줄로 간다.
        const log = this.deps.document.getElementById('log');
        if (log && !this.deps.document.body.classList.contains('combat-log-collapsed')) log.scrollTop = log.scrollHeight;
    }
}
