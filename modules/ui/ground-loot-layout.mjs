// Placement stays on the presentation side. Every name remains inside the marker that owns pickup.
const EDGE = 5;
const GAP = 1;

function setStyle(node, name, value) {
    if (node.style.getPropertyValue(name) !== value) node.style.setProperty(name, value);
}

function originFor(cell, projection) {
    const point = projection.cellToScreen(cell.gx, cell.gy);
    return { x: point.x, y: point.y + projection.actorGroundOffsetY };
}

function place(marker, point) {
    const left = Math.round(point.x) + 'px', top = Math.round(point.y) + 'px';
    if (marker.style.left === left && marker.style.top === top) return false;
    marker.style.left = left;
    marker.style.top = top;
    return true;
}

function projectEntries(entries, projection, box) {
    let changed = false;
    for (const entry of entries.values()) {
        const point = originFor(entry.cell, projection), marker = entry.marker;
        const off = point.x < -64 || point.y < -64 || point.x > box.width + 64 || point.y > box.height + 64;
        if (marker.hidden !== off) {
            marker.hidden = off;
            changed = true;
            if (!off) entry.labels = null;
        }
        if (place(marker, point) && !entry.flightAnimations) changed = true;
    }
    return changed;
}

/** Read the entire landing batch before writing any positions. Camera movement only changes anchors. */
function visibleNames(entries) {
    const first = [], leads = [], rest = [];
    for (const entry of entries.values()) {
        const { marker } = entry;
        if (marker.hidden || marker.inert || entry.flightAnimations || marker.classList.contains('collected')) continue;
        if (!entry.labels) {
            entry.labels = Array.from(marker.querySelectorAll('.battle-loot-name'), (node, i) => ({
                node, key: entry.labelRows?.[i] ?? node, w: node.offsetWidth, h: node.offsetHeight, priority: node.classList.contains('is-priority')
            }));
        }
        for (const label of entry.labels) {
            label.x = parseFloat(marker.style.left);
            label.y = parseFloat(marker.style.top);
            if (label.priority) first.push(label);
            else if (label === entry.labels[0]) leads.push(label);
            else rest.push(label);
        }
    }
    return first.concat(leads, rest);
}

/** CSS pixels relative to the combat surface. Read fixed UI together with label sizes, never on every camera step. */
function labelArea(ground, view) {
    const doc = ground.ownerDocument;
    const area = { width: view.width, bottom: view.height - EDGE, top: 43, occupied: [] };
    if (!doc.body.classList.contains('desktop-windowed-ui')) return area;
    const layer = ground.getBoundingClientRect();
    const scale = view.width / layer.width;
    area.top = 64;
    const hud = doc.querySelector('.player-hud-shell')?.getBoundingClientRect();
    if (hud?.height && hud.top > layer.top) area.bottom = Math.min(area.bottom, Math.floor((hud.top - layer.top) * scale - EDGE));
    for (const panel of doc.querySelectorAll('.ui-goal-panel, .message-frame-bar')) {
        const r = panel.getBoundingClientRect();
        if (!r.height || !r.width) continue;
        area.occupied.push({
            left: (r.left - layer.left) * scale - EDGE, right: (r.right - layer.left) * scale + EDGE,
            top: (r.top - layer.top) * scale - EDGE, bottom: (r.bottom - layer.top) * scale + EDGE
        });
    }
    area.occupied.sort((a, b) => a.left - b.left);
    return area;
}

function blocked(occupied, x, y, w, h) {
    return occupied.some(b => x < b.right && x + w > b.left && y < b.bottom && y + h > b.top);
}

// Test the actual open spans at this height. A short label can fit beside a long one.
function nearestLeft(row, name, bounds, target) {
    let start = EDGE, best, distance = Infinity;
    for (const b of bounds.taken) {
        if (b.bottom <= row || b.top >= row + name.h) continue;
        if (b.left >= bounds.width) break;
        const end = b.left - name.w;
        if (end >= start) {
            const left = Math.min(end, Math.max(start, target));
            const delta = Math.abs(left - target);
            if (delta < distance) { best = left; distance = delta; }
            if (end >= target) return best;
        }
        start = Math.max(start, b.right);
    }
    const left = Math.max(start, target);
    if (left + name.w <= bounds.width - EDGE && left - target < distance) return left;
    return best;
}

function nextOutside(row, name, bounds) {
    let left = -EDGE, right = bounds.width + EDGE;
    for (const b of bounds.taken) {
        if (b.bottom <= row || b.top >= row + name.h) continue;
        left = Math.min(left, b.left);
        right = Math.max(right, b.right);
    }
    return name.x - left < right - name.x ? left - name.w : right;
}

function candidateRows(name, bounds, ideal) {
    const first = bounds.top, last = bounds.bottom - name.h;
    const rows = new Set([ideal, first, last]);
    for (const b of bounds.taken) {
        if (b.top - name.h >= first && b.top - name.h <= last) rows.add(b.top - name.h);
        if (b.bottom >= first && b.bottom <= last) rows.add(b.bottom);
    }
    return rows;
}

function placementCost(name, bounds, dx, top, ideal) {
    const span = bounds.bottom - bounds.top;
    const icon = top < name.y + 16 && top + name.h > name.y - 16 && dx < name.w / 2 + 12;
    // Keep the drop's x until its stack fills. Then hug the closest neighbour on either side.
    const drift = dx > 0 ? span + dx : 0;
    return drift + Math.abs(top - ideal) * (dx ? .65 : 1) + (icon ? 60 : 0);
}

function findPlace(name, bounds) {
    const target = Math.round(Math.max(EDGE, Math.min(name.x - name.w / 2, bounds.width - EDGE - name.w)));
    const ideal = Math.max(bounds.top, Math.min(name.y - name.h - 22, bounds.bottom - name.h));
    let best, cost = Infinity;
    for (const top of candidateRows(name, bounds, ideal)) {
        const free = nearestLeft(top, name, bounds, target);
        const left = free ?? nextOutside(top, name, bounds);
        const outside = free === undefined ? bounds.width * 2 + bounds.bottom : 0;
        const score = outside + placementCost(name, bounds, Math.abs(left - target), top, ideal);
        if (score < cost) { best = { left, top }; cost = score; }
        if (!cost) break;
    }
    return best;
}

function reserve(name, rect, bounds) {
    const { left, top } = rect;
    const right = left + name.w, bottom = top + name.h;
    const taken = bounds.taken;
    const index = taken.findIndex(b => b.left > left - GAP);
    taken.splice(index < 0 ? taken.length : index, 0, { left: left - GAP, top: top - GAP, right: right + GAP, bottom: bottom + GAP });
    bounds.min = Math.min(bounds.min, bounds.width - EDGE - right);
    bounds.max = Math.max(bounds.max, EDGE - left);
    const dx = left - name.x, dy = top - name.y;
    setStyle(name.node, 'left', dx + 'px');
    setStyle(name.node, 'top', dy + 'px');
    bounds.positions.set(name.key, { dx, dy, outside: right <= 0 || left >= bounds.width });
}

function fitsWidth(left, right, bounds, wasOutside) {
    // Do not let a small camera adjustment expose a sliver of the next off-screen label.
    if (left >= EDGE && right <= bounds.width - EDGE) return true;
    return wasOutside && bounds.keepOverflow && (right <= -GAP || left >= bounds.width + GAP);
}

function retain(name, bounds) {
    const saved = bounds.positions.get(name.key);
    if (!saved) return false;
    const left = name.x + saved.dx, top = name.y + saved.dy;
    if (top < bounds.top || top + name.h > bounds.bottom) return false;
    if (!fitsWidth(left, left + name.w, bounds, saved.outside)) return false;
    if (blocked(bounds.taken, left, top, name.w, name.h)) return false;
    reserve(name, { left, top }, bounds);
    return true;
}

function arrange(names, bounds) {
    // Keep settled labels still during pickups. A newly highlighted drop gets first claim on visible space.
    for (const priority of [true, false]) {
        const pending = names.filter(name => name.priority === priority && !retain(name, bounds));
        for (const name of pending) reserve(name, findPlace(name, bounds), bounds);
    }
}

/** A single continuous strip. Only overflowing names pan, never the floor or pickup coordinates. */
export class GroundLootLayout {
    constructor(layer) {
        this.layer = layer;
        this.reset();
        layer.addEventListener('pointerdown', e => this.begin(e));
        layer.addEventListener('pointermove', e => this.move(e));
        layer.addEventListener('pointercancel', () => { this.releasePress(); this.drag = null; this.touch = null; });
        layer.addEventListener('pointerup', () => { this.releasePress(); this.drag = null; });
        layer.addEventListener('touchend', e => this.finishTouch(e), { passive: false });
        layer.addEventListener('click', e => {
            if (this.dragged && e.detail) { e.preventDefault(); e.stopPropagation(); }
        }, true);
        layer.addEventListener('wheel', e => {
            if (e.ctrlKey || !e.target.closest('.battle-loot-name') || this.min === this.max) return;
            e.preventDefault();
            this.shift(this.pan - (e.deltaX || e.deltaY) * (e.deltaMode ? 18 : 1));
        }, { passive: false });
    }

    reset() {
        this.releasePress();
        this.positions = new WeakMap();
        this.area = this.drag = this.touch = null;
        this.min = this.max = 0;
        this.shift(0);
        this.layer.classList.remove('can-pan');
    }

    releasePress() {
        this.pressed?.classList.remove('is-pressed');
        this.pressed = null;
    }

    begin(e) {
        this.releasePress();
        this.touch = null;
        this.dragged = false;
        if (!e.isPrimary || e.button) return;
        const label = e.target.closest('.is-floor .battle-loot-name');
        if (!label) return;
        if (e.pointerType === 'touch') {
            this.pressed = label;
            label.classList.add('is-pressed');
        }
        if (this.min === this.max) return;
        if (e.pointerType === 'touch') this.touch = label;
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, pan: this.pan };
        e.target.setPointerCapture(e.pointerId);
    }

    // Some touch browsers swallow the first synthetic click after a swipe.
    // Consume the touch once and use the same pickup handler as mouse and keyboard.
    finishTouch(e) {
        const label = this.touch;
        this.touch = null;
        if (!label || !label.contains(e.target) || e.touches.length) return;
        e.preventDefault();
        if (!this.dragged && label.isConnected) label.click();
    }

    move(e) {
        if (this.drag?.id !== e.pointerId) return;
        const delta = e.clientX - this.drag.x;
        if (!this.dragged && Math.max(Math.abs(delta), Math.abs(e.clientY - this.drag.y)) < 6) return;
        if (!this.dragged) this.releasePress();
        this.dragged = true;
        this.shift(this.drag.pan + delta);
    }

    shift(next) {
        this.pan = Math.max(this.min, Math.min(this.max, Math.round(next)));
        setStyle(this.layer, '--loot-pan', this.pan + 'px');
    }

    update(entries, view, cleared, changed) {
        const names = visibleNames(entries);
        if (!names.length) { this.reset(); return; }
        if (changed || !this.area) this.area = labelArea(this.layer, view);
        const caption = view.width < 350 ? 207 : (view.width < 600 ? 186 : 145);
        const { width, bottom, occupied } = this.area;
        const top = Math.min(Math.floor(bottom / 2), cleared ? caption : this.area.top);
        const bounds = { width, bottom, top, taken: occupied.slice(), positions: this.positions,
            keepOverflow: !changed || !!this.pan, min: 0, max: 0 };
        arrange(names, bounds);
        this.min = bounds.min;
        this.max = bounds.max;
        this.layer.classList.toggle('can-pan', this.min !== this.max);
        this.shift(this.pan);
    }
}

export { place, projectEntries, originFor };
