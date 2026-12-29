const DEVICE_KEY = 'rignin-auto-rest';

/** Stop foreground work without manufacturing a visibilitychange or a second combat clock.
 * A single deadline consults the display's input clock, even on a busy pointer stream. */
export class AutoRest {
    constructor(deps, timers, events) {
        this.deps = deps;
        this.timers = timers;
        this.events = events;
        this.timeout = null;
        this.armedAt = 0;
        this.expire = this.expire.bind(this);
        this.wake = this.wake.bind(this);
    }

    install() {
        const { document, window } = this.deps;
        const screen = document.getElementById('game-rest');
        if (!screen || typeof screen.showModal !== 'function') return;
        this.screen = screen;
        this.events.listen(screen, 'click', this.wake);
        this.events.listen(screen, 'cancel', this.wake);
        this.events.listen(window, 'keydown', event => {
            if (!screen.open) return;
            event.stopImmediatePropagation();
            if (!event.repeat && ['Enter',' ','Escape'].includes(event.key)) this.wake(event);
        }, true);
        this.installPreference(document.getElementById('sel-auto-rest'));
    }

    // A phone and PC sharing an account need independent settings, even before signing in.
    installPreference(control) {
        if (!control) return;
        this.preference = control;
        try {
            const value = this.deps.window.localStorage.getItem(DEVICE_KEY);
            control.value = [...control.options].some(row => row.value === value) ? value : 'device';
        } catch (error) {
            this.deps.console.warn('Could not read auto-rest preference', error);
        }
        this.events.listen(control, 'change', () => {
            this.arm();
            try {
                this.deps.window.localStorage.setItem(DEVICE_KEY, control.value);
            } catch (error) {
                this.deps.console.warn('Auto-rest applies to this session only', error);
            }
        });
    }

    get suspended() {
        const { document, backgroundCombatRuntime: rt } = this.deps;
        return !!(document.hidden || rt.appInactive || rt.rest?.waiting);
    }

    sync() {
        const { document, window } = this.deps;
        const paused = this.suspended;
        this.timers.sync();
        if (paused) this.deps.presentation.stopGameLoop();
        else this.deps.scheduleGameLoop();
        this.deps.startMobilePipRefreshLoop();
        if (paused !== this.previous) {
            this.previous = paused;
            document.documentElement.toggleAttribute('data-game-suspended', paused);
            window.dispatchEvent(new window.Event('project-idle:power'));
        }
        this.arm();
    }

    delay() {
        const { uiDisplay, window } = this.deps;
        const mode = this.preference?.value;
        if (mode === 'device') return uiDisplay.mobileDevice || window.matchMedia('(pointer: coarse)').matches ? 180000 : 0;
        return ['1','3','5','10'].includes(mode) ? Number(mode) * 60000 : 0;
    }

    clear() {
        if (this.timeout !== null) this.deps.clearTimeout(this.timeout);
        this.timeout = null;
    }

    arm() {
        this.clear();
        if (!this.screen || this.deps.isStartupOverlayOpen() || this.suspended) return;
        this.armedAt = this.deps.performance.now();
        const delay = this.delay();
        if (delay) this.timeout = this.deps.setTimeout(this.expire, delay);
    }

    canSleep() {
        const { document, game, bossMoves } = this.deps;
        if (game.isGuideReplay || game.actExploration?.mode === 'manual' || bossMoves.observer.sceneActive()) return false;
        if (document.activeElement?.matches('input, textarea, [contenteditable=true]')) return false;
        return !document.querySelector('dialog[open], #background-combat-result-overlay, .tutorial-overlay.active, #game-dialog-overlay.active');
    }

    expire() {
        this.timeout = null;
        const delay = this.delay();
        if (!delay || !this.events.active || this.suspended || this.deps.isStartupOverlayOpen()) return;
        const elapsed = Math.min(this.deps.uiDisplay.inputIdleMs, this.deps.performance.now() - this.armedAt);
        if (elapsed < delay) { this.timeout = this.deps.setTimeout(this.expire, delay - elapsed); return; }
        if (!this.canSleep() || !this.deps.away.sleep(Date.now())) { this.arm(); return; }
        if (!this.deps.saveGame({ skipCloudSync: true })) {
            this.deps.away.cancelRest();
            this.arm();
            return;
        }
        this.screen.showModal();
        this.sync();
    }

    wake(event) {
        event.preventDefault();
        event.stopPropagation();
        const rt = this.deps.backgroundCombatRuntime;
        if (!rt.rest?.waiting || this.deps.document.hidden || rt.appInactive) return;
        this.screen.close();
        this.deps.away.wake(Date.now());
        this.sync();
    }

    dispose() {
        this.clear();
        if (this.screen?.open) this.screen.close();
    }
}
