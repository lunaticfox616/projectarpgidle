const KEY = 'rignin-hide-navigation';
const BAR = { bar: 'NavigationBar' };
const KEYBOARD_GAP = 120; // CSS pixels, larger than the navigation strip.
const TEXT_INPUT = 'textarea,[contenteditable="true"],input:not([type]),input:is([type="text"],[type="search"],[type="email"],[type="tel"],[type="number"],[type="password"],[type="url"])';

// A preference of this Android installation. It must also work before selecting
// a character and must not travel with a guest or cloud save.
export class AndroidNavigation {
    static from(win, capacitor) {
        // The bundled Capacitor runtime already registered SystemBars.
        if (capacitor.getPlatform?.() !== 'android' || capacitor.isPluginAvailable?.('SystemBars') === false) return null;
        const bars = capacitor.Plugins?.SystemBars;
        return bars ? new AndroidNavigation(win, bars) : null;
    }

    constructor(win, bars) {
        this.win = win;
        this.bars = bars;
        this.enabled = true;
        this.active = false;
        this.editing = false;
        this.pending = Promise.resolve(true);
        this.focus = this.focus.bind(this);
        this.resize = this.resize.bind(this);
        try { this.enabled = win.localStorage.getItem(KEY) !== '0'; }
        catch (error) { win.console.warn('[android] Cannot read navigation preference', error); }
    }

    start() {
        const { document } = this.win;
        document.addEventListener('focusin', this.focus);
        document.addEventListener('focusout', this.focus);
        this.win.addEventListener('resize', this.resize);
        this.win.visualViewport?.addEventListener('resize', this.resize);
        this.observeInset();
        this.setActive(true);
    }

    // Edge-to-edge WebViews can change only Capacitor's safe area on a swipe.
    observeInset() {
        const { document, MutationObserver } = this.win;
        if (!MutationObserver) return;
        const root = document.documentElement;
        const bottom = () => parseInt(root.style.getPropertyValue('--safe-area-inset-bottom'), 10) || 0;
        let previous = bottom();
        this.insets = new MutationObserver(() => {
            const current = bottom();
            if (current > previous) this.restoreAfterSwipe(0, current - previous);
            previous = current;
        });
        this.insets.observe(root, { attributeFilter: ['style'] });
    }

    setActive(active) {
        this.active = active;
        this.clearTimer();
        if (!active) return;
        if (this.width !== this.win.innerWidth) this.fullHeight = this.viewportHeight();
        this.width = this.win.innerWidth;
        this.height = this.viewportHeight();
        this.editing = this.isEditing();
        this.apply();
    }

    isEditing() {
        const field = this.win.document.activeElement;
        return !!field?.matches(TEXT_INPUT) && !field.readOnly && field.inputMode !== 'none';
    }

    focus() {
        // Moving between login fields fires focusout and focusin in one turn.
        Promise.resolve().then(() => {
            if (!this.active || !this.enabled) return;
            const editing = this.isEditing();
            if (this.editing === editing) return;
            this.clearTimer();
            this.editing = editing;
            this.apply();
        });
    }

    clearTimer() {
        this.win.clearTimeout(this.timer);
        this.timer = undefined;
    }

    viewportHeight() {
        return Math.round(this.win.visualViewport?.height ?? this.win.innerHeight);
    }

    resize() {
        const height = this.viewportHeight();
        const dx = this.width - this.win.innerWidth, dy = this.height - height;
        this.width = this.win.innerWidth;
        this.height = height;
        const focused = this.isEditing();
        if (dx || !focused) {
            this.fullHeight = height;
            this.keyboardOpen = false;
        }
        if (!this.active || !this.enabled) return;
        if (focused) this.syncKeyboard(height, dy);
        this.restoreAfterSwipe(dx, dy);
    }

    // Back can dismiss the IME without blurring a field. Count the full
    // change in height even if the keyboard slides away in small increments.
    syncKeyboard(height, dy) {
        this.fullHeight = Math.max(this.fullHeight, height);
        const gap = this.fullHeight - height;
        if (gap > KEYBOARD_GAP) this.keyboardOpen = true;
        else if ((this.keyboardOpen && gap < KEYBOARD_GAP / 2) || dy < -KEYBOARD_GAP) this.keyboardOpen = false;
        else return;
        if (this.editing === this.keyboardOpen) return;
        this.editing = this.keyboardOpen;
        this.clearTimer();
        this.apply();
    }

    restoreAfterSwipe(dx, dy) {
        if (!this.active || !this.enabled) return;
        const shrink = dx === 0 ? dy : (dy === 0 ? dx : 0);
        if (this.editing || shrink <= 0 || shrink >= KEYBOARD_GAP) return;
        // A swipe may leave a non-transient bar occupying part of the window.
        this.clearTimer();
        this.timer = this.win.setTimeout(() => this.apply(), 3000);
    }

    apply() {
        // Serialize bridge calls so a late resume cannot override a newer choice.
        this.pending = this.pending.then(async () => {
            if (!this.active) return true;
            try {
                if (this.enabled && !this.editing) await this.bars.hide(BAR);
                else await this.bars.show(BAR);
                return true;
            } catch (error) {
                this.win.console.warn('[android] Cannot change navigation bar', error);
                return false;
            }
        });
        return this.pending;
    }

    async setEnabled(enabled) {
        const previous = this.enabled;
        this.enabled = enabled;
        this.editing = this.isEditing();
        this.clearTimer();
        if (await this.apply()) {
            try {
                this.win.localStorage.setItem(KEY, enabled ? '1' : '0');
                return true;
            } catch (error) {
                this.win.console.warn('[android] Cannot save navigation preference', error);
            }
        }
        this.enabled = previous;
        await this.apply();
        return false;
    }

    dispose() {
        this.setActive(false);
        this.insets?.disconnect();
        this.win.document.removeEventListener('focusin', this.focus);
        this.win.document.removeEventListener('focusout', this.focus);
        this.win.removeEventListener('resize', this.resize);
        this.win.visualViewport?.removeEventListener('resize', this.resize);
    }
}
