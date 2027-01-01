import { GroundLootPresentation } from './ground-loot-presentation.mjs';
import { GroundLootEffects } from './ground-loot-effects.mjs';
import { LootWave } from '../common/loot-wave.mjs';
import { isSacredRelic } from '../data/sacred-relics.mjs';
import { place, projectEntries, originFor, GroundLootLayout } from './ground-loot-layout.mjs';
import { fly, landingPop } from './ground-loot-motion.mjs';
import { listenView, releaseViewEvents } from './view-events.mjs';

/** Owns loot DOM, animations and subscriptions; never grants or mutates loot. */
class GroundLootView {
    constructor(deps) {
        this.deps = deps;
        this.active = true;
        this.listeners = [];
        this.presentation = new GroundLootPresentation(deps);
        this.ground = undefined;
        this.air = undefined;
        this.edge = undefined;
        this.foreground = undefined;
        this.canvas = undefined;
        this.geometry = '';
        this.zone = undefined;
        this.epoch = undefined;
        this.seen = new WeakSet();
        this.entries = new Map();
        this.motes = new Set();
        this.dropQueue = [];
        this.effects = new GroundLootEffects(this);
        this.motionPreference = deps.window?.matchMedia?.('(prefers-reduced-motion: reduce)');
        this.flightSerial = 0;
        this.floorPiles = new Map();
        this.landedFloorIds = new Set();
        this.talismanKeys = new WeakMap();
        this.nextTalismanKey = 0;
        this.flyers = new Map();
        this.reported = new Set();
        this.reveals = new Map();
        this.pendingReveals = [];
        this.collectedRows = new WeakSet();
        this.salvagedRows = new WeakSet();
        this.stateIdentity = undefined;
        this.runIdentity = undefined;
        this.namesShown = true;
        for (const name of ["reduced","narrow","displayLimit","later","remove","clear","mount","canvasBox","resize","room","spawn","launch","land","absorb","absorbMote","receive","pendingDrops","consume","revealUnique","floorRowKey","pickFloor","drawPile","floorMarker","launchFlyer","syncFlyers","addFloorPile","syncFloor","visible","prepare","hasPresentation","prepared","actorContext","onIncident","onAtlasFind","onFloorCollected","noteCell"]) this[name] = this[name].bind(this);
    }

    start() {
        listenView(this, this.deps.eventTarget, 'project-idle:incident', this.onIncident);
        listenView(this, this.deps.eventTarget, 'project-idle:atlas-find', this.onAtlasFind);
        listenView(this, this.deps.eventTarget, 'project-idle:floor-loot-collected', this.onFloorCollected);
        listenView(this, this.deps.eventTarget, 'project-idle:unique-hunt-changed', () => { this.labelsDirty = true; });
        listenView(this, this.deps.document, 'visibilitychange', () => {
            if (this.deps.document.hidden) this.clear();
        });
    }

    dispose() {
        if (!this.active) return;
        releaseViewEvents(this);
        this.unmount();
        this.landedFloorIds.clear();
        this.talismanKeys = new WeakMap();
        this.seen = new WeakSet();
        this.reported.clear();
        this.stateIdentity = this.runIdentity = undefined;
    }

    unmount() {
        this.clear();
        for (const node of [this.ground, this.air, this.edge, this.foreground]) node?.remove();
        this.ground = this.air = this.edge = this.foreground = this.canvas = undefined;
        this.nameLayout = undefined;
        this.geometry = '';
    }

    refreshContext(run) {
        const state = this.deps.stateIdentity(), zone = this.deps.viewRegion();
        const epoch = this.deps.battleVisualState.lootEpoch;
        if (this.stateIdentity === state && this.runIdentity === run && this.zone === zone && this.epoch === epoch) return;
        const replaced = this.stateIdentity !== state || this.runIdentity !== run;
        this.clear();
        this.stateIdentity = state; this.runIdentity = run; this.zone = zone; this.epoch = epoch;
        this.seen = new WeakSet();
        // A visual backlog/tab reset must not replay the landings of rows still on this run's floor.
        if (replaced) {
            this.talismanKeys = new WeakMap();
            this.nextTalismanKey = 0;
            this.landedFloorIds.clear();
        }
    }

    reduced() { return this.motionPreference?.matches || this.deps.uiDisplay.reducedEffects(); }

    narrow() { return this.canvasBox(this.canvas).width < 600; }

    displayLimit() { return this.narrow() ? 16 : 24; }

    later(entry, action, delay) {
        const state = this.deps.stateIdentity(), run = this.deps.viewRun();
        const timer = this.deps.setTimeout(() => {
            entry.timers.delete(timer);
            if (this.active && this.deps.stateIdentity() === state && this.deps.viewRun() === run) action();
        }, delay);
        entry.timers.add(timer);
    }

    remove(entry) {
        if (!entry.flightAnimations) this.floorChanged = true;
        entry.timers.forEach(this.deps.clearTimeout);
        entry.timers.clear();
        // In-flight floor pictures have only the two animations started by fly. Looking them up
        // from the DOM after each preceding removal forces a new style pass for the whole batch.
        const animations = entry.flightAnimations ?? entry.marker.getAnimations({ subtree: true });
        animations.forEach(animation => animation.cancel());
        entry.marker.remove();
        this.entries.delete(entry.marker);
    }

    clear() {
        this.effects.clear();
        this.entries.forEach(this.remove);
        this.nameLayout?.reset();
        this.floorPiles.clear();
        this.flyers.clear();
        this.dropQueue.length = 0;
        this.motes.forEach(mote => { mote.getAnimations().forEach(animation => animation.cancel()); mote.remove(); });
        this.motes.clear();
        this.reveals.forEach((timer, label) => { this.deps.clearTimeout(timer); label.remove(); });
        this.reveals.clear();
        this.pendingReveals.length = 0;
        if (this.foreground) { this.foreground.width = 1; this.foreground.height = 1; this.foreground.hidden = true; }
    }

    mount(source) {
        this.canvas = source;
        this.ground = this.deps.document.createElement('div'); this.ground.className = 'battle-loot-layer';
        this.nameLayout = new GroundLootLayout(this.ground);
        this.namesShown = true; // a new layer starts with its names shown (syncNames)
        this.air = this.deps.document.createElement('div'); this.air.className = 'battle-loot-air';
        this.air.style.transformOrigin = '0 0';
        this.foreground = this.deps.document.createElement('canvas'); this.foreground.className = 'battle-loot-foreground';
        // The edge glint hugs the screen's edges: its layer is never moved by the stage camera (the air layer is, 2026-11-19).
        this.edge = this.deps.document.createElement('div'); this.edge.className = 'battle-loot-edge';
        this.revealStack = this.deps.document.createElement('div');
        this.revealStack.className = 'battle-loot-reveals';
        this.edge.append(this.revealStack);
        [this.ground, this.foreground, this.air, this.edge].forEach(node => this.canvas.parentElement.append(node));
        [this.foreground, this.air, this.edge].forEach(node => node.setAttribute('aria-hidden', 'true'));
    }

    canvasBox(source) {
        if (source.id === 'battlefield-canvas' && typeof this.deps.battleCanvasBox === 'object') return this.deps.battleCanvasBox.read(source);
        const hidden = source.offsetParent === null;
        return { width: hidden ? 0 : source.clientWidth, height: hidden ? 0 : source.clientHeight, left: source.offsetLeft, top: source.offsetTop };
    }

    resize() {
        const box = this.canvasBox(this.canvas), next = [box.left, box.top, box.width, box.height].join(':');
        if (this.geometry === next) return;
        this.geometry = next;
        this.nameLayout.reset();
        this.entries.forEach(entry => { entry.labels = null; });
        this.floorChanged = true;
        const rect = { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' };
        [this.ground, this.foreground, this.air, this.edge].forEach(node => Object.assign(node.style, rect));
        this.ground.style.setProperty('--loot-width', box.width + 'px');
        this.ground.style.setProperty('--loot-beam-reach', (box.height + 24) + 'px');
    }

    /** The floor item name switch (settings.showFloorLootNames, its hotkey Z): off hides every name and keeps the piles, which a walk
     * or a tap on the picture still picks up. Shown again, the names are measured anew (a hidden name measured zero). */
    syncNames() {
        const shown = this.deps.viewSettings().showFloorLootNames !== false;
        if (this.namesShown === shown) return;
        this.namesShown = shown;
        this.ground.classList.toggle('hides-names', !shown);
        this.entries.forEach(entry => { entry.labels = null; });
        this.nameLayout.reset();
        this.floorChanged = true;
    }

    room(important) {
        if (this.entries.size < this.displayLimit()) return true;
        const oldest = [...this.entries.values()].find(entry => !entry.floor && entry.marker.dataset.beam !== 'true');
        const evict = oldest || (important && [...this.entries.values()].find(entry => !entry.floor));
        if (!evict) return false;
        this.remove(evict);
        return true;
    }

    spawn(receipts, cell, projection) {
        const important = receipts.some(this.presentation.isMajor);
        if (!this.room(important)) return;
        const marker = this.deps.document.createElement('div'); marker.className = 'battle-loot-drop';
        marker.setAttribute('aria-hidden', 'true');
        const point = originFor(cell, projection);
        marker.dataset.gx = String(cell.gx); marker.dataset.gy = String(cell.gy);
        const flight = this.presentation.appearance(marker, receipts);
        this.presentation.beam(marker, receipts[0]);
        this.ground.append(marker);
        place(marker, point);
        this.floorChanged = true;
        const entry = { marker, cell: { gx: cell.gx, gy: cell.gy }, timers: new Set() }; this.entries.set(marker, entry);
        this.launch(entry, flight, point, receipts[0]);
        this.later(entry, () => this.absorb(entry), important ? 3300 : 2400);
    }

    launch(entry, flight, point, receipt) {
        const { duration } = fly(flight, entry.marker, point, {
            reduced: this.reduced(), drop: this.deps.GROUND_LOOT_DROP, serial: this.flightSerial++
        });
        this.later(entry, () => this.land(entry, receipt), duration);
    }

    land(entry, receipt) {
        const marker = entry.marker;
        marker.classList.add('landed');
        const tier = this.presentation.pileTier(receipt, receipt.item?.rarity || 'normal');
        const unique = receipt.item?.rarity === 'unique';
        const accent = unique && tier === 'jackpot' ? 'relicImpact' : '';
        if (tier === 'major' || tier === 'jackpot') this.deps.playLootDropSound?.(true, unique, accent);
        if (!this.reduced()) landingPop(marker.querySelector('.battle-loot-item'), marker.dataset.material);
        this.effects.mark(marker, tier, receipt);
    }

    absorb(entry, lift = true) {
        const marker = entry.marker;
        marker.classList.add('collected');
        if (!this.reduced() && lift) {
            const from = originFor(entry.cell, this.worldProjection);
            const to = { x: this.deps.battleVisualState.playerPos.x, y: this.deps.battleVisualState.playerPos.y - 24 };
            const color = marker.style.getPropertyValue('--beam-color') || marker.style.getPropertyValue('--loot-color');
            const trails = marker.dataset.beam ? 3 : 1;
            for (let trail = 0; trail < trails; trail++) this.absorbMote(from, to, color, trail);
            if (marker.dataset.kind === 'equipment') marker.classList.add('is-lifted');
        }
        this.later(entry, () => this.remove(entry), this.reduced() ? 80 : 400);
    }

    absorbMote(from, to, color, trail) {
        if (this.motes.size >= 48) return;
        const mote = this.deps.document.createElement('span'); mote.className = 'battle-loot-mote';
        mote.style.setProperty('--loot-color', color); mote.style.left = from.x + 'px'; mote.style.top = from.y + 'px';
        this.air.append(mote); this.motes.add(mote);
        const dx = to.x - from.x, dy = to.y - from.y;
        const frames = [0, .125, .25, .375, .5, .625, .75, .875, 1].map(t => ({ offset: t,
            transform: `translate(${dx * t}px,${dy * t - Math.sin(t * Math.PI) * 24}px) rotate(${Math.atan2(dy - Math.cos(t * Math.PI) * 24 * Math.PI, dx) * 180 / Math.PI}deg) scale(${(1 - .7 * t) * (1 - trail * .18)})`,
            opacity: (1 - .35 * t) * (1 - trail * .28) }));
        const animation = mote.animate(frames, { duration: 540, delay: trail * 32, fill: 'both', easing: 'cubic-bezier(.42,0,.76,.5)' });
        const state = this.deps.stateIdentity(), run = this.deps.viewRun();
        animation.onfinish = () => {
            const shown = this.motes.delete(mote);
            mote.remove();
            if (shown && this.active && trail === 0 && this.deps.stateIdentity() === state && this.deps.viewRun() === run) this.receive(to, color);
        };
    }

    receive(to, color) {
        if (this.motes.size >= 48 || this.reduced()) return;
        const flash = this.deps.document.createElement('span'); flash.className = 'battle-loot-receive';
        flash.style.left = to.x + 'px'; flash.style.top = to.y + 'px'; flash.style.setProperty('--loot-color', color);
        this.air.append(flash); this.motes.add(flash);
        flash.addEventListener('animationend', () => { flash.remove(); this.motes.delete(flash); }, { once: true });
    }

    pendingDrops(now) {
        return this.deps.battleFx.filter(fx => {
            if (!fx.loot || this.seen.has(fx) || fx.start > now) return false;
            this.seen.add(fx);
            return now - fx.start <= 500 && fx.loot.zoneId === this.deps.viewRegion();
        });
    }

    consume(now, projection) {
        const pending = this.pendingDrops(now);
        if (pending.length) {
            const wave = new LootWave(now, this.deps.GROUND_LOOT_DROP);
            for (const { loot } of pending) {
                if (!this.deps.hasGridCell(loot.sourceCell) || (loot.currency && !(loot.count > 0))) continue;
                wave.add({receipt:loot}, this.presentation.importance(loot));
            }
            this.dropQueue.push(...wave.order.map(entry => entry.row));
            this.dropQueue.sort((a, b) => a.dropAt - b.dropAt);
        }
        while (this.dropQueue.length && this.dropQueue[0].dropAt <= now) {
            const { receipt } = this.dropQueue.shift();
            this.spawn([receipt], receipt.sourceCell, projection);
        }
    }

    revealUnique(item, fresh, target) {
        const jackpot = this.deps.lootMoments.ofItem(item) === 'jackpot';
        const name = this.deps._t(item.name);
        if (!this.edge || this.edge.hidden) {
            if (jackpot) this.presentation.notice('chase', this.deps._t('체이싱 고유 장비를 획득했습니다. 「{name}」', { name }), 'chase', 6000);
            else if (fresh) this.presentation.notice('codex', this.deps._t('도감에 고유 장비를 등록했습니다. 「{name}」', { name }), 'unique', 4500);
            return;
        }
        const relic = isSacredRelic(item);
        this.pendingReveals.push({ name, fresh, jackpot, target, relic });
        this.showNextReveal();
    }

    showNextReveal() {
        if (!this.pendingReveals.length || this.reveals.size >= 3) return;
        const { name, fresh, jackpot, target, relic } = this.pendingReveals.shift();
        const label = this.deps.document.createElement('span');
        label.className = 'battle-loot-reveal';
        label.classList.toggle('is-jackpot', jackpot);
        label.classList.toggle('is-new', fresh);
        label.classList.toggle('is-relic', relic);
        this.presentation.markTarget(label, target);
        label.textContent = `「${name}」`;
        if (relic) label.prepend(Object.assign(this.deps.document.createElement('strong'), { textContent: this.deps._t('성유물') }));
        if (fresh && this.presentation.fxOn('notices', 'codex')) label.prepend(Object.assign(this.deps.document.createElement('b'), { textContent: this.deps._t('새 고유') }));
        this.revealStack.append(label);
        const timer = this.deps.setTimeout(() => {
            this.reveals.delete(label);
            label.remove();
            this.showNextReveal();
        }, 2400);
        this.reveals.set(label, timer);
    }

    floorRowKey(row) {
        if (['talisman', 'stump', 'leaf', 'yarn', 'gem', 'rune'].includes(row.kind)) {
            if (!this.talismanKeys.has(row)) this.talismanKeys.set(row, `talisman#${++this.nextTalismanKey}`);
            return this.talismanKeys.get(row);
        }
        return row.item ? `item#${row.item.id}` : `${row.currency}@${row.gx},${row.gy}#${row.dropAt??''}`;
    }

    pickFloor(event, entry) {
        event.preventDefault(); event.stopPropagation();
        if (!this.active || !entry.floor || !entry.marker.isConnected) return;
        if (entry.run !== this.deps.viewRun() || entry.state !== this.deps.stateIdentity()) return;
        const label = event.target.closest('.battle-loot-name');
        const index = label ? Array.prototype.indexOf.call(label.parentElement.children, label) : 0;
        this.deps.actExplorationProgress.collectPile(entry.cell, entry.labelRows[index]);
    }

    drawPile(entry, receipts) {
        const marker = entry.marker, lead = this.floorRowKey(receipts[0].row) + (receipts[0].target || '');
        if (entry.lead === lead) {
            marker.querySelector(':scope > .battle-loot-labels')?.remove();
            marker.append(this.presentation.labelBlock(receipts, true));
            return;
        }
        entry.lead = lead;
        marker.replaceChildren();
        this.presentation.appearance(marker, receipts); this.presentation.beam(marker, receipts[0]);
    }

    floorMarker(entry, pile, fresh) {
        const marker = entry.marker, receipts = this.presentation.floorReceipts(pile, fresh);
        this.floorChanged = true;
        entry.labels = null;
        this.presentation.threadLight(marker, pile.rows);
        entry.labelRows = receipts.map(receipt => receipt.row);
        this.drawPile(entry, receipts);
        const names = receipts.map(receipt => (receipt.currency ? `${this.deps.getCurrencyInfo(receipt.currency).name} ×${receipt.count}` : this.presentation.leadName(receipt)));
        const pickup = marker.querySelector('.battle-loot-flight');
        pickup.setAttribute('role', 'button'); pickup.tabIndex = 0;
        const rest = names.length > 3 ? this.deps._t(' 외 {value}개', { value: names.length - 3 }) : '';
        pickup.setAttribute('aria-label', this.deps._t('이 칸 줍기') + ' ' + names.slice(0, 3).join(', ') + rest);
        // The permanent marker shows the best item in the pile, but only newly landed rows choose the landing sound/pop.
        if (fresh.length) {
            const lead = this.presentation.floorReceipts({ rows: fresh }, fresh)[0];
            this.land(entry, lead);
        }
        else marker.classList.add('landed');
    }

    launchFlyer(key, row, projection) {
        const marker = this.deps.document.createElement('div'); marker.className = 'battle-loot-drop';
        marker.setAttribute('aria-hidden', 'true');
        const receipt = this.presentation.floorReceipts({ rows: [row] }, [row])[0];
        const flight = this.presentation.prepareFlight(marker, receipt);
        this.ground.append(marker);
        const point = originFor(this.deps.floorLoot.launchOrigin(row) || row, projection);
        place(marker, originFor(row, projection));
        const entry = { marker, cell: { gx: row.gx, gy: row.gy }, timers: new Set(), floor: true };
        this.entries.set(marker, entry); this.flyers.set(key, entry);
        entry.flightAnimations = fly(flight, marker, point, {
            ageMs: Math.max(0, this.deps.getCombatTime() - row.dropAt), reduced: this.reduced(), drop: this.deps.GROUND_LOOT_DROP,
            serial: this.flightSerial++
        }).animations;
    }

    syncFlyers(run, now, projection) {
        if (this.reduced()) {
            this.flyers.forEach(this.remove);
            this.flyers.clear();
            return;
        }
        const airborne = new Map((run ? this.deps.floorLoot.inAir(run, now) : []).map(row => [this.floorRowKey(row), row]));
        this.flyers.forEach((entry, key) => { if (!airborne.has(key)) { this.flyers.delete(key); this.remove(entry); } });
        if (!airborne.size) return;
        const limit = this.displayLimit();
        airborne.forEach((row, key) => {
            if (this.flyers.size < limit && !this.flyers.has(key)) this.launchFlyer(key, row, projection);
        });
    }

    addFloorPile(key, pile) {
        const marker = this.deps.document.createElement('div'); marker.className = 'battle-loot-drop is-floor';
        marker.setAttribute('role', 'group');
        marker.dataset.gx = String(pile.gx); marker.dataset.gy = String(pile.gy);
        const entry = { marker, cell: { gx: pile.gx, gy: pile.gy }, timers: new Set(), floor: true, ids: '',
            run: this.deps.viewRun(), state: this.deps.stateIdentity() };
        marker.addEventListener('click', event => this.pickFloor(event, entry));
        marker.addEventListener('keydown', event => {
            if (event.target.matches('.battle-loot-flight') && (event.key === 'Enter' || event.key === ' ')) this.pickFloor(event, entry);
        });
        this.ground.append(marker); this.entries.set(marker, entry); this.floorPiles.set(key, entry);
        return entry;
    }

    // Settings can change while the same loot stays on the ground. Re-evaluate labels only on a change.
    salvageFlags(settings) {
        const rates = settings.autoSalvageRarities || {};
        return settings.autoSalvageEnabled ? 1 + (rates.normal ? 2 : 0) + (rates.magic ? 4 : 0)
            + (rates.rare ? 8 : 0) + (rates.unique ? 16 : 0) + (settings.autoEquipEmptySlots ? 32 : 0) : 0;
    }

    refreshPickupHints() {
        const settings = this.deps.viewSettings(), mask = this.salvageFlags(settings);
        const changed = this.labelsDirty || this.salvageMask !== mask || this.targetRules !== settings.equipmentTargets
            || this.nameColors !== settings.lootNameColors;
        this.nameColors = settings.lootNameColors;
        this.salvageMask = mask;
        this.targetRules = settings.equipmentTargets;
        this.labelsDirty = false;
        return changed;
    }

    syncFloor(projection, run) {
        const now = this.deps.getCombatTime();
        this.syncFlyers(run, now, projection);
        const piles = run ? this.deps.floorLoot.piles(run, now) : [];
        const refresh = piles.length && this.refreshPickupHints();
        const live = new Set(), liveRows = new Set();
        for (const pile of piles) {
            pile.rows.forEach(row => liveRows.add(this.floorRowKey(row)));
            const key = `${pile.gx},${pile.gy}`, ids = pile.rows.map(row => `${this.floorRowKey(row)}:${row.count || 1}`).join(',');
            live.add(key);
            const existing = this.floorPiles.get(key), entry = existing || this.addFloorPile(key, pile);
            if (!refresh && entry.ids === ids) continue;
            const fresh = pile.rows.filter(row => now - row.dropAt < this.deps.GROUND_LOOT_DROP.readyMs
                && !this.landedFloorIds.has(this.floorRowKey(row)));
            this.floorMarker(entry, pile, fresh);
            place(entry.marker, originFor(entry.cell, projection));
            // Remembered only once the marker is built: a failed build is tried again instead of leaving an empty marker.
            entry.ids = ids;
            pile.rows.forEach(row => this.landedFloorIds.add(this.floorRowKey(row)));
        }
        for (const id of this.landedFloorIds) if (!liveRows.has(id)) this.landedFloorIds.delete(id);
        this.retireFloorPiles(live);
    }

    /** A pile leaves the floor only by pickup or with its run: the boss fight never takes rows that already lie there. */
    retireFloorPiles(live) {
        for (const [key, entry] of this.floorPiles) {
            if (live.has(key)) continue;
            this.floorChanged = true;
            this.floorPiles.delete(key); entry.floor = false; entry.marker.inert = true;
            this.retire(entry);
        }
    }

    retire(entry) {
        const kept = entry.labelRows.some(row => this.collectedRows.has(row));
        const broken = entry.labelRows.some(row => this.salvagedRows.has(row));
        if (!kept && !broken) return this.remove(entry);
        if (broken && !this.reduced()) this.effects.sparks(entry.marker, 'shard', 6);
        this.deps.playLootDropSound?.(false, false, kept ? 'lootGather' : 'lootBreak');
        this.absorb(entry, kept && !this.salvagedRows.has(entry.labelRows[0]));
    }

    visible(source) {
        const box = this.canvasBox(source);
        return box.width > 0 && box.height > 0 && !this.deps.document.hidden && !this.deps.viewBackground();
    }

    hasIncomingDrops(run) {
        return this.deps.battleFx.some(fx => fx.loot) || !!(run && run.groundLoot && run.groundLoot.length);
    }

    prepare(source, frame) {
        if (!this.active) return false;
        if (!this.visible(source)) { this.clear(); return false; }
        const run = this.deps.viewRun();
        this.refreshContext(run);
        if (this.canvas && this.canvas !== source) this.unmount();
        if (!this.canvas && !this.hasIncomingDrops(run)) return false;
        if (!this.canvas) this.mount(source);
        frame.transform = frame.ctx.getTransform();
        this.projectLoot(frame);
        return this.hasPresentation();
    }

    projectLoot({ now, projection, transform, quiet }) {
        // No floating pickup, beam or landing accent over the actor's last line. Ground
        // items remain in the run. Reconcile against that same floor when play resumes.
        if (this.ground.hidden !== quiet) {
            this.ground.hidden = quiet;
            this.air.hidden = quiet;
            this.edge.hidden = quiet;
            this.floorChanged = true;
        }
        if (quiet) return;
        this.resize(); this.syncNames();
        const view = this.canvasBox(this.canvas);
        // The actor canvas already includes shake, the observer close-up and the director shot.
        // Convert that same frame from backing pixels to CSS pixels. Only the names' anchors move.
        const camera = new this.deps.document.defaultView.DOMMatrix().scaleSelf(view.width / this.canvas.width, view.height / this.canvas.height).multiplySelf(transform);
        this.worldProjection = projection;
        const floor = camera.isIdentity ? projection : { ...projection, actorGroundOffsetY: 0,
            cellToScreen: (gx, gy) => camera.transformPoint(originFor({ gx, gy }, projection)) };
        const airTransform = camera.isIdentity ? '' : camera.toString();
        if (this.air.style.transform !== airTransform) this.air.style.transform = airTransform;
        this.noteCell(floor);
        const moved = projectEntries(this.entries, floor, view);
        this.consume(now, floor);
        const run = this.deps.viewRun();
        this.syncFloor(floor, run);
        this.arrangeNames(view, moved, run?.status === 'cleared');
    }

    arrangeNames(view, moved, cleared) {
        if (this.namesShown && (moved || this.floorChanged || this.cleared !== cleared)) {
            this.nameLayout.update(this.entries, view, cleared, this.floorChanged);
        }
        this.cleared = cleared;
        this.floorChanged = false;
    }

    /** One stage cell (px) for the landing rings, kept on the ground layer. */
    noteCell(projection) {
        const cell = Math.round(projection.tileW) + 'px';
        if (this.ground.style.getPropertyValue('--loot-cell') !== cell) this.ground.style.setProperty('--loot-cell', cell);
    }

    hasPresentation() {
        if (this.entries.size || this.motes.size) return true;
        if (!this.foreground.hidden) { this.foreground.hidden = true; this.foreground.width = 1; this.foreground.height = 1; }
        return false;
    }

    prepared(source, frame) {
        try {
            return this.prepare(source, frame);
        } catch (error) {
            const message = String(error && error.message);
            if (!this.reported.has(message)) { this.reported.add(message); this.deps.console.error('ground loot layer failed:', error); }
            this.clear();
            return false;
        }
    }

    actorContext(source, ctx, now, projection, quiet = false) {
        const frame = { ctx, now, projection, quiet, transform: null };
        if (!this.prepared(source, frame)) return ctx;
        this.foreground.hidden = false;
        if (this.foreground.width !== this.canvas.width || this.foreground.height !== this.canvas.height) {
            this.foreground.width = this.canvas.width; this.foreground.height = this.canvas.height;
        }
        const next = this.foreground.getContext('2d');
        next.resetTransform(); next.clearRect(0, 0, this.foreground.width, this.foreground.height);
        next.setTransform(frame.transform); next.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
        next.imageSmoothingQuality = ctx.imageSmoothingQuality;
        return next;
    }

    onIncident({ detail }) {
        // Timed challenges and warnings need their full lead time. Only receipts wait for the story.
        const { chase, text, tone, receipt } = detail;
        this.presentation.notice(chase ? 'chase' : 'treasure', text, tone, chase ? 6000 : 3200, !!receipt);
    }

    onAtlasFind({ detail }) {
        if (detail.kind !== 'treasure') return;
        if (detail.golden) this.presentation.notice('chase', '황금 보물을 발견했습니다.', 'chase', 6000);
        else this.presentation.notice('treasure', '보물을 발견했습니다.', 'reward', 3600);
        if (this.deps.viewSettings().showLootLog) this.deps.addLog(this.deps._t('💰 {name}: 보물 {count}개', { name: this.deps._t(detail.name), count: detail.count }), detail.golden ? 'loot-unique' : 'loot-rare');
    }

    onFloorCollected({ detail }) {
        for (const row of detail.collected) this.collectedRows.add(row);
        for (const row of detail.salvaged || []) this.salvagedRows.add(row);
        if (detail.items.length && this.deps.viewSettings().autoEquipEmptySlots && this.salvageMask) this.labelsDirty = true;
        this.revealCollectedUniques(detail);
        this.revealRareRoll(detail.items);
        if (!this.deps.viewSettings().showLootLog) return;
        // The same lines a drop picked up at once writes (js/combat-kill-rewards.js rollLootForEnemy).
        detail.currencies.forEach(({ key, count }) => this.deps.addLog(`🪙 ${this.deps.styledCurrency(key)} +${count}`,
            this.deps.lootMoments.rank(this.deps.lootMoments.ofCurrency(key)) >= 1 ? 'loot-unique' : 'loot-magic'));
        detail.items.forEach(item => this.deps.addLog(this.deps._t("🛡️ <span class='loot-{rarity}'>[{name}]</span> 획득!{item}", { rarity: item.rarity, name: this.deps._t(item.name), item: this.presentation.fineNote(item) }), '', { item }));
    }

    revealRareRoll(items) {
        if (!this.presentation.fxOn('notices','treasure'))return;
        for(const item of items) {
            const reason=this.deps.policy.rareRoll(item);
            if(!reason)continue;
            const now=this.deps.document.defaultView.performance.now();
            if(now<this.nextRareAt)return;
            this.nextRareAt=now+2400;
            this.presentation.notice('treasure',this.deps._t('{item}  {reason}',{item:this.deps._t(item.name),reason}),'reward',2300);
            return;
        }
    }

    revealCollectedUniques({ items, fresh, targets }) {
        const discovered = new Set(fresh || []), shown = new Set();
        for (const item of items) {
            if (item.rarity !== 'unique') continue;
            const key = this.deps.getUniqueCodexKeyByItem(item) || item.id;
            if (shown.has(key)) continue;
            shown.add(key);
            this.revealUnique(item, discovered.has(item.id), targets.get(item.id));
        }
    }
}

export function createGroundLootView(deps) {
    const owner = new GroundLootView(deps);
    owner.start();
    return Object.freeze({ actorContext: owner.actorContext, dispose: () => owner.dispose() });
}
