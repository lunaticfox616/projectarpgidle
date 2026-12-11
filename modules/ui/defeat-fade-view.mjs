import { listenView, releaseViewEvents, releaseViewTarget } from './view-events.mjs';

const COUNTDOWN_POLL_MS = 100;

/** Presentation only. The combat domain owns defeat, respawn and the movement hold. */
export function createDefeatFadeView(deps) {
    const runtime = { active: true, listeners: [], fade: null };
    const countdown = createDefeatCountdown(deps);
    const clear = () => {
        releaseViewTarget(runtime, runtime.fade);
        runtime.fade?.remove();
        runtime.fade = null;
    };
    const show = event => {
        if (!runtime.active || event.detail?.background) return;
        countdown.start();
        if (deps.uiDisplay.reducedEffects()) return;
        const wrap = deps.document.getElementById('battlefield-wrap');
        const canvas = deps.document.getElementById('battlefield-canvas');
        if (!wrap || !canvas || !canvas.width || !canvas.height) return;
        clear();
        const fade = deps.document.createElement('div'), dark = deps.document.createElement('div');
        fade.className = 'battle-defeat-fade';
        fade.setAttribute('aria-hidden', 'true');
        dark.className = 'battle-defeat-dark';
        fade.append(stillOf(deps.document, canvas), dark);
        runtime.fade = fade;
        listenView(runtime, fade, 'animationend', end => { if (end.target === fade) clear(); });
        wrap.append(fade);
    };
    listenView(runtime, deps.window, 'project-idle:player-defeated', show);
    return Object.freeze({ dispose() { clear(); countdown.stop(); releaseViewEvents(runtime); } });
}

/** The revive wait (game.defeatWaiting, 15 s without the noDeathWait feature) counted down on the battlefield: the travel bar that
 * also shows it is hidden in the battle layouts. The defeat event comes before the hold is set, so the badge follows the game
 * clock and leaves when the wait ends, the next area starts or a save is loaded. Reduced effects keep it: it is information. */
function createDefeatCountdown(deps) {
    let badge = null, seconds = null, timer = 0;
    const stop = () => {
        if (timer) deps.window.clearInterval(timer);
        timer = 0;
        badge?.remove();
        badge = null;
        seconds = null;
    };
    const render = () => {
        const game = deps.game;
        if (!game?.defeatWaiting || !(game.moveTimer > 0)) { stop(); return; }   // the hold is set in the same call as the event
        const wrap = deps.document.getElementById('battlefield-wrap');
        if (!wrap) return;
        if (!badge || !badge.isConnected) { badge = createCountdownBadge(deps, wrap); seconds = null; }
        const left = Math.ceil(game.moveTimer);
        if (left === seconds) return;
        seconds = left;
        badge.querySelector('.battle-revive-seconds').textContent = deps._t('{max}초', { max: left });
    };
    const start = () => {
        if (!timer) timer = deps.window.setInterval(render, COUNTDOWN_POLL_MS);
    };
    return Object.freeze({ start, stop });
}

function createCountdownBadge(deps, wrap) {
    const badge = deps.document.createElement('div');
    badge.className = 'battle-revive-countdown';
    badge.setAttribute('role', 'timer');
    const label = deps.document.createElement('span');
    label.className = 'battle-revive-label';
    label.textContent = deps._t('☠️ 부활까지');
    const value = deps.document.createElement('strong');
    value.className = 'battle-revive-seconds';
    badge.append(label, value);
    wrap.append(badge);
    return badge;
}

function stillOf(document, canvas) {
    const still = document.createElement('canvas');
    still.width = canvas.width;
    still.height = canvas.height;
    still.className = 'battle-defeat-still';
    Object.assign(still.style, { left: `${canvas.offsetLeft}px`, top: `${canvas.offsetTop}px`,
        width: `${canvas.offsetWidth}px`, height: `${canvas.offsetHeight}px` });
    still.getContext('2d').drawImage(canvas, 0, 0);
    return still;
}
