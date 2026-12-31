import { getInspectorPosition } from './equipment-inventory-inspector.mjs';
import { listenView } from './view-events.mjs';

const CELL = '.equipment-grid-item[data-equipment-grid-key], #ui-equip-list .equipment-slot[data-slot]';
const HOLD_MS = 230;
const SLOP = 10;

/** Short taps keep the inspector or craft selection. A stationary hold borrows
 * the existing item tooltip until release. Never capture scrolling up front. */
export function bindTouchPreview(runtime) {
    const { document, window } = runtime.deps;
    const state = { timer: null, origin: null, card: null, tip: null };
    const release = () => clearPreview(runtime, state);
    const down = event => {
        release();
        if (event.touches.length !== 1 || runtime.state.touchArrange || runtime.state.carryState) return;
        const card = event.target.closest?.(CELL);
        if (!card || event.target.closest('.equipment-slot button, .equipment-slot-empty')) return;
        const touch = event.touches[0];
        state.origin = touch;
        state.timer = runtime.deps.setTimeout(() => {
            state.timer = null;
            if (!runtime.active || !card.isConnected || !card.getClientRects().length) return;
            paint(runtime, state, card, touch);
        }, HOLD_MS);
    };
    const move = event => moveFinger(runtime, state, event);
    // Chromium can count a prevented long press as the first click of a double tap.
    // Keep the next inspection tap, but don't let the synthetic double click equip or remove gear.
    let afterPreview = false;
    const up = event => {
        if (state.tip) {
            afterPreview = true;
            if (event.cancelable) event.preventDefault();
        }
        release();
    };
    const checkClick = event => {
        if (event.detail < 2) afterPreview = false;
    };
    const checkDoubleClick = event => {
        if (!afterPreview) return;
        afterPreview = false;
        event.preventDefault();
        event.stopPropagation();
    };
    const menu = event => {
        if (state.tip || state.timer !== null) event.preventDefault();
    };
    // Only bind blocking listeners inside the two grids. The same elements
    // travel with the equipment picker when it moves to the crafting window.
    for (const id of ['ui-inventory-list', 'ui-equip-list']) {
        const grid = document.getElementById(id);
        if (!grid) continue;
        listenView(runtime, grid, 'touchstart', down, { passive: true, capture: true });
        listenView(runtime, grid, 'touchmove', move, { passive: false, capture: true });
        listenView(runtime, grid, 'touchend', up, { passive: false, capture: true });
        listenView(runtime, grid, 'touchcancel', release, true);
        listenView(runtime, grid, 'contextmenu', menu, true);
        listenView(runtime, grid, 'click', checkClick, true);
        listenView(runtime, grid, 'dblclick', checkDoubleClick, true);
    }
    listenView(runtime, document, 'visibilitychange', release);
    listenView(runtime, window, 'blur', release);
    listenView(runtime, window, 'resize', release);
    runtime.state.releasePreview = release;
}

function moveFinger(runtime, state, event) {
    if (!state.origin) return;
    if (event.touches.length !== 1) return clearPreview(runtime, state);
    const touch = event.touches[0];
    if (!state.tip) {
        const distance = Math.hypot(touch.clientX - state.origin.clientX, touch.clientY - state.origin.clientY);
        if (distance > SLOP) clearPreview(runtime, state);
        return;
    }
    if (event.cancelable) event.preventDefault();
    const target = runtime.deps.document.elementFromPoint(touch.clientX, touch.clientY);
    const card = target?.closest(CELL);
    if (card && card !== state.card) paint(runtime, state, card, touch);
}

function paint(runtime, state, card, touch) {
    const { deps } = runtime;
    const slot = card.dataset.slot;
    const item = slot ? deps.game.equipment[slot] : deps.game.inventory.find(entry =>
        deps.equipmentInventoryGridRuntime.getItemKey(entry) === card.dataset.equipmentGridKey);
    if (!item) return;
    if (!state.tip) {
        deps.hideInfoTooltip();
        deps.dismissItemTooltipNow();
        state.tip = deps.document.getElementById('item-tooltip-box');
        runtime.state.previewing = true;
    }
    state.card?.classList.remove('is-touch-inspected');
    state.card = card;
    card.classList.add('is-touch-inspected');
    const tip = state.tip;
    tip.classList.remove('item-compare-tooltip', 'dual-compare-tooltip');
    tip.dataset.rarity = item.rarity || 'normal';
    deps.showItemTooltip(null, slot, !!slot, item, { target: tip, compact: true });
    placePreview(runtime, tip, card, touch);
}

// Read the two rectangles together, only when entering a different item.
// Phone previews stay by the slot; a wide window can put them to its side.
function placePreview(runtime, tip, card, touch) {
    const { innerWidth: width, innerHeight: height, uiDisplay } = runtime.deps;
    tip.dataset.touchPeek = 'active';
    tip.style.display = 'block';
    tip.style.transform = 'none';
    if (typeof tip.showPopover === 'function' && !tip.hasAttribute('popover')) {
        tip.setAttribute('popover', 'manual');
        tip.showPopover();
    }
    tip.scrollTop = 0;
    const rect = card.getBoundingClientRect();
    const size = tip.getBoundingClientRect();
    const wide = width >= 600 && width > height;
    const pos = wide && getInspectorPosition(runtime, rect, size, height);
    const { x, y } = pos || verticalPreview(rect, size, touch, width, height);
    const factor = uiDisplay.factor;
    tip.style.left = `clamp(env(safe-area-inset-left), ${Math.round(x) / factor}px, calc(${(width - size.width) / factor}px - env(safe-area-inset-right)))`;
    tip.style.top = `clamp(env(safe-area-inset-top), ${Math.round(y) / factor}px, calc(${(height - size.height) / factor}px - env(safe-area-inset-bottom)))`;
}

function verticalPreview(rect, size, touch, width, height) {
    const gap = 8;
    const above = Math.min(rect.top - gap, touch.clientY - 28);
    const below = Math.max(rect.bottom + gap, touch.clientY + 28);
    const center = (rect.left + rect.right - size.width) / 2;
    const top = above >= size.height + gap || above >= height - below;
    const y = top ? above - size.height : below;
    return {
        x: Math.max(gap, Math.min(center, width - size.width - gap)),
        y: Math.max(gap, Math.min(y, height - size.height - gap))
    };
}

function clearPreview(runtime, state) {
    if (state.timer !== null) runtime.deps.clearTimeout(state.timer);
    state.timer = state.origin = null;
    if (!state.tip) return;
    state.card.classList.remove('is-touch-inspected');
    const tip = state.tip;
    tip.style.removeProperty('left');
    tip.style.removeProperty('top');
    tip.hidePopover?.();
    tip.removeAttribute('popover');
    delete tip.dataset.touchPeek;
    tip.style.display = 'none';
    state.card = state.tip = null;
    runtime.state.previewing = false;
}
