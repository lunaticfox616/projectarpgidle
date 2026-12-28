import { LIVE_MS } from '../rendering/story-presentation-values.mjs';
import { stripHtmlMessage } from './combat-log-markup.mjs';
import { queueCombatLogTimer, queueCombatLogFrame, syncCombatLogOwner } from './combat-log-lifetime.mjs';
import { listenView, releaseViewTarget } from './view-events.mjs';

export function shouldShowMobileToast(runtime, msg, cls, opts = {}) {
    if (opts && opts.noToast) return false;
    // Settlement already lists these gains. Keep the individual entries in the log, not in a backlog over the next hero.
    if (cls === 'season-up' && runtime.deps.game.pendingLoopHeroSelection) return false;
    if (!usesToastPresentation(runtime)) return false;
    if (cls === 'season-up' || cls === 'loot-unique') return true;
    return /(부족|실패|불가|필요|없습니다|찾을 수 없습니다|잠겨|환불|반환)/.test(stripHtmlMessage(runtime, msg));
}

function usesToastPresentation(runtime) {
    const isMobile = (runtime.deps.window.matchMedia && runtime.deps.uiDisplay.matches('(max-width: 900px)')) || ('ontouchstart' in runtime.deps.window);
    const logHidden = runtime.deps.game && runtime.deps.game.settings && runtime.deps.game.settings.showCombatLog === false;
    return isMobile || logHidden;
}

export function getMobileToastRoot(runtime) {
    let root = runtime.deps.document.getElementById('mobile-toast-root');
    if (root) return root;
    root = runtime.deps.document.createElement('div');
    root.id = 'mobile-toast-root';
    root.style.position = 'fixed';
    root.style.left = '50%';
    root.style.bottom = 'var(--mobile-toast-bottom, 84px)'; // 전투 화면은 CSS가 HUD 판 위로 올린다(pixel-mobile.css)
    root.style.transform = 'translateX(-50%)';
    root.style.zIndex = '22000';
    root.style.pointerEvents = 'none';
    root.style.display = 'flex';
    root.style.flexDirection = 'column';
    root.style.gap = '8px';
    root.style.width = 'min(calc(92vw / var(--scale-display-factor, 1)), 420px)';
    runtime.deps.document.body.appendChild(root);
    return root;
}

/** The same reward can use the full notice on both screens or a phone log line, never both. */
export function enqueueMobileToast(runtime, msg, cls, banner = null) {
    // The kill, experience and loot all arrive within one combat tick, before the next canvas frame.
    const reward = cls === 'loot-unique' || cls === 'season-up';
    const after = reward && runtime.deps.game.actExploration ? runtime.deps.performance.now() + 105 : 0;
    const entry = { msg: banner ? msg : stripHtmlMessage(runtime, msg), cls: cls || '', after, banner };
    const queue = runtime.state.mobileToastQueue;
    // Direct action errors first. Full notices have their own space and needn't wait for a phone log slot.
    const firstHeld = after && !banner ? -1 : queue.findIndex(row => row.after && (!banner || !row.banner));
    if (firstHeld < 0) queue.push(entry);
    else queue.splice(firstHeld, 0, entry);
    pumpMobileToastQueue(runtime);
}

// The last floor pickups take place between the closing line and the act card.
// Don't wait indefinitely for a player who is manually picking up items.
function waitingForAct(runtime, since) {
    const { deps } = runtime, run = deps.game.actExploration;
    if (deps.isRewardOpen()) return true;
    if (since >= 14000) return false;
    if (deps.actRewardPromptPending() || (run?.status === 'cleared' && !run.completionApplied)) return true;
    return deps.tutorialQueue.some(row => row.key.startsWith('notice_resist_penalty_') || /^story_act_\d+_end$/.test(row.key));
}

// Ignore a stale frame when the battlefield is hidden.
function waitForStage(runtime) {
    const head = runtime.state.mobileToastQueue[0];
    if (!head?.after) return 0;
    const visual = runtime.deps.battleVisualState, now = runtime.deps.performance.now();
    if (runtime.deps.game.pendingLoopHeroSelection) return 800;
    if (runtime.deps.actTitleCard?.speaking() || (visual.storyVictory && now - visual.lastWallNow < LIVE_MS)) {
        // A conversation can last longer than the entire pickup walk. Count the walk from the last line.
        head.after = now + 180;
        return 180;
    }
    if (waitingForAct(runtime, now - head.after)) return 240;
    return Math.max(0, Math.ceil(head.after - now));
}

/** The offline result card and the last words of a boss precede reward notifications. */
export function resumeMobileToastsAfterResult(runtime) {
    runtime.state.mobileToastResultHoldTimer = null;
    pumpMobileToastQueue(runtime);
}

export function pumpMobileToastQueue(runtime) {
    if (runtime.deps.document.body.classList.contains('startup-active')) return;
    // A guide card sits where these notices appear on phones: hold them until it closes (dismissTutorial pumps again).
    if (typeof runtime.deps.isTutorialOpen === 'function' && (0, runtime.deps.isTutorialOpen)()) return;
    const queue = runtime.state.mobileToastQueue;
    // A direct action error can overtake a reward. Check the new head before every delivery.
    while (queue.length) {
        const delay = runtime.deps.document.getElementById('background-combat-result-overlay') ? 600 : waitForStage(runtime);
        if (delay > 0) {
            runtime.state.mobileToastResultHoldTimer ||= queueCombatLogTimer(runtime, runtime.handlers.resumeMobileToastsAfterResult, delay);
            return;
        }
        if (queue[0].banner) {
            const { msg, banner } = queue.shift();
            runtime.deps.showGameToast(msg, banner);
        } else if (runtime.state.mobileToastActiveCount < runtime.state.MOBILE_TOAST_MAX_CONCURRENT) {
            showNextMobileToast(runtime);
        } else return;
    }
}

export function getMobileToastDisplayDurationMs(runtime) {
    let backlog = runtime.state.mobileToastQueue.length;
    return Math.max(650, 1700 - (backlog * 180));
}

export function showNextMobileToast(runtime) {
    if (runtime.state.mobileToastQueue.length <= 0) return;
    let entry = runtime.state.mobileToastQueue.shift();
    runtime.state.mobileToastActiveCount++;
    let root = getMobileToastRoot(runtime);
    let toast = runtime.deps.document.createElement('div');
    toast.textContent = entry.msg;
    toast.className = entry.cls === 'attack-monster' ? 'mobile-log-toast mobile-log-toast--error' : 'mobile-log-toast';
    toast.style.opacity = '0';
    toast.style.transition = 'opacity .2s ease';
    root.appendChild(toast);
    runtime.toasts.add(toast);
    queueCombatLogFrame(runtime, () => { toast.style.opacity = '1'; });
    // A tap clears it at once and the next one follows; otherwise it fades out on its own.
    listenView(runtime, toast, 'click', () => {
        syncCombatLogOwner(runtime);
        if (runtime.toasts.has(toast)) releaseMobileToast(runtime, toast, 90);
    });
    queueCombatLogTimer(runtime, () => releaseMobileToast(runtime, toast, 220), getMobileToastDisplayDurationMs(runtime));
}

/** Frees a phone toast's slot once: fade out, remove, then let the next queued toast in. */
export function releaseMobileToast(runtime, toast, fadeMs) {
    if (toast.dataset.released) return;
    toast.dataset.released = '1';
    toast.style.transition = `opacity ${fadeMs}ms ease`;
    toast.style.opacity = '0';
    queueCombatLogTimer(runtime, () => {
        releaseViewTarget(runtime, toast);
        runtime.toasts.delete(toast);
        toast.remove();
        runtime.state.mobileToastActiveCount = Math.max(0, runtime.state.mobileToastActiveCount - 1);
        queueCombatLogTimer(runtime, runtime.handlers.pumpMobileToastQueue, 0);
    }, fadeMs);
}
