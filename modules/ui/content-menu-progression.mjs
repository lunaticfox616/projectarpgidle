import { takeMenuUnlock, starterWeaponTarget, journalPanelReady, takeBoundaryMenuReveal, takeInfusionUnlock, takeFourthTrialUnlock } from '../domain/content-menu-progress.mjs';

export function getStarterWeaponTutorialTarget(runtime) { return starterWeaponTarget(runtime.deps.game); }
export function isJournalTabUnlockReady(runtime) { return journalPanelReady(runtime.deps.game); }

/** Keep discovery/notice ordering: opening lessons may inspect the flags set by earlier steps. */
export function syncMenuUnlocks(runtime) {
    const { deps } = runtime;
    deps.storyJournalUi.sync();
    const owner = deps.game;
    if (runtime.state.menuOwner !== owner) cancelBoundaryReveal(runtime);
    runtime.state.menuOwner = owner;
    const starter = starterWeaponTarget(owner);
    if (typeof deps.stumpBoxUi === 'object') deps.stumpBoxUi.checkStumpBoxUnlock();
    announceBasicBattle(runtime);
    // Currency can reveal the bag. Only queueStarterGuides has an actual equipment target.
    takeMenuUnlock(owner, 'items', starter);
    deps.contentProgression.opening.sync(owner);
    runtime.handlers.announceStarterWeapon(starter);
    deps.queueStarterGuides(owner);
    takeMenuUnlock(owner, 'skills');
    deps.tutorialActionUi.announceRune();
    unlockCodexAndMap(runtime);
    revealBoundary(runtime);
    if (takeMenuUnlock(owner, 'season')) runtime.handlers.announceLoop();
    unlockTraitsAndInfusion(runtime);
    if (owner.level >= 200) deps.unlockJournalEntry('level_200');
    if (takeFourthTrialUnlock(owner)) deps.addLog(deps._t('🏛️ Lv.100 달성으로 4차 전직 미궁 시련이 개방되었습니다!'), 'loot-unique');
    runtime.handlers.syncOpened();
    deps.detectNewMapUnlockAlarms();
    deps.announceMapPrimaryContentUnlocks();
}

function announceBasicBattle(runtime) {
    const { deps } = runtime;
    if (!(deps.game.seenTutorials || []).includes('tutorial_battle_basics')) {
        deps.queueTutorialNotice('tutorial_battle_basics', deps._t('첫 여정'), deps._t('지금 할 일은 ‘목표’에서 확인하세요.\n자동 사냥을 켜면 캐릭터가 알아서 걷고 싸웁니다.'));
    }
}

function unlockCodexAndMap(runtime) {
    const { deps } = runtime;
    // takeMenuUnlock skips the inventory scan once codex discovery is saved.
    if (takeMenuUnlock(deps.game, 'codex')) {
        deps.queueContentNotice('unlock_codex', '첫 고유 장비', 'codex', { open: '고유 장비를 처음 얻었습니다.\n‘루프 → 도감’에 등록하면 도감 보너스를 받습니다.',
            locked: '고유 장비를 처음 얻었습니다.\n고유 도감을 해금하면 등록해 도감 보너스를 얻습니다.' }, 'tab-codex');
    }
    if (takeMenuUnlock(deps.game, 'map')) {
        deps.queueTutorialNotice('unlock_map', deps._t('지도 개방'), deps._t('다음 액트가 열렸습니다.\n‘지도’에서 지나온 액트로 돌아가 다시 사냥하거나, 마친 액트의 보상을 받을 수 있습니다.'), 'tab-map');
    }
}

function unlockTraitsAndInfusion(runtime) {
    const { deps } = runtime;
    if (takeMenuUnlock(deps.game, 'traits')) {
        deps.queueContentNotice('unlock_traits', '전직', 'trials', { open: '첫 시련을 통과했습니다.\n‘스킬트리 → 전직’에서 전직할 직업을 고르세요.',
            locked: '‘해금’에서 전직을 먼저 여세요.' }, 'tab-traits');
    }
    if (typeof deps.isChaosInfuserUnlocked === 'function' && takeInfusionUnlock(deps.game, deps.isChaosInfuserUnlocked())) {
        deps.addLog(deps._t('혼돈 주입이 열렸습니다. 희귀 장비의 ‘주입’을 눌러 옵션 한 줄을 추가하세요.'), 'loot-unique');
    }
}

function revealBoundary(runtime) {
    const { deps } = runtime;
    deps.reconcileBeyondBoundaryUnlock(deps.game);
    if (!takeBoundaryMenuReveal(deps.game, deps.ensureBeyondBoundaryState(deps.game))) return;
    const button = deps.document.getElementById('btn-map-explore-beyond');
    if (!button) return;
    cancelBoundaryReveal(runtime);
    button.style.display = '';
    button.classList.add('map-explore-tab-unlock-reveal');
    runtime.state.boundaryRevealButton = button;
    runtime.state.boundaryRevealTimer = deps.setTimeout(() => cancelBoundaryReveal(runtime), 1400);
}

export function cancelBoundaryReveal(runtime) {
    runtime.deps.clearTimeout(runtime.state.boundaryRevealTimer);
    runtime.state.boundaryRevealTimer = null;
    runtime.state.boundaryRevealButton?.classList.remove('map-explore-tab-unlock-reveal');
    runtime.state.boundaryRevealButton = null;
}
