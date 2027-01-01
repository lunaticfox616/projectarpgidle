import { isSacredRelic } from '../data/sacred-relics.mjs';
import { craftBeamColors } from '../data/loot-beams.mjs';
import { equipmentPickupOptions } from '../domain/exploration-ground-loot.mjs';
import { runeRole } from './rune-name.mjs';
import { applyLootInk } from './loot-name-ink.mjs';

const LEAF_ART = 'pixel:leaf';
const YARN_ART = 'assets/ui/currency/yarn.png';

// Special bases borrow the colour of the craft or find the player will recognise.
const FIND_CURRENCY = Object.freeze({
    labyrinth: 'fossil', underworld: 'underCopper', oceanDepth: 'reefFragment', chaosRealm: 'catalystChaos',
    beehive: 'enchantedHoney', colony: 'colonyShard', crossGrain: 'interlockedRings',
    votive: 'myrrh', remembrance: 'reversedRing', chaos: 'catalystChaos', cosmos: 'cosmosSovereignKey',
    trial: 'trialKey3', meteor: 'awakenedEcho', grand_breach_run: 'abyssCatalyst', act: 'rootIron', storyHunt: 'wardCord'
});

function limitedBaseAccents(deps) {
    const tones = new Map();
    for (const base of deps.BASE_ITEM_DB) {
        const source = base.realmBase || base.dropOnly?.type || base.dropOnly?.id;
        if (Object.hasOwn(FIND_CURRENCY, source)) tones.set(base.id, deps.getCurrencyTone(FIND_CURRENCY[source]));
    }
    return tones;
}

function equipmentAccent(item, tone) {
    if (isSacredRelic(item)) return tone('goldenRule');
    if (item.voidSocket) return tone('voidChisel');
    if (item.encroached || item.chaosInfusion) return '#b084ff';
    return craftingAccent(item, tone);
}

function craftingAccent(item, tone) {
    if (Object.hasOwn(FIND_CURRENCY, item.regionFind)) return tone(FIND_CURRENCY[item.regionFind]);
    if (item.latent?.length) return tone('skyDew');
    if (item.blankBase) return tone('sapElbow');
    if (item.dualBirth) return tone('firstPalm');
    if (item.stats?.some(stat => stat?.lockedByHoney)) return tone('enchantedHoney');
    return null;
}

export class GroundLootPresentation {
    constructor(deps) {
        this.deps = deps;
        this.baseAccents = limitedBaseAccents(deps);
        for (const name of ['isMajor', 'importance', 'priorityName']) this[name] = this[name].bind(this);
        this.floorReceipt = {
            currency: row => ({ currency: row.currency, count: row.count }),
            equipment: row => ({ item: row.item, itemKind: 'equipment', highlight: row.highlight, target: this.deps.policy.targetTone(row.item), unidentified: row.item.rarity === 'unique' }),
            jewel: row => ({ item: row.item, itemKind: 'jewel', target: this.deps.policy.targetTone(row.item), color: this.deps.getJewelLootColor(row.item) }),
            core: row => ({ item: row.item, itemKind: 'core' }),
            talisman: row => ({ item: row.item, itemKind: 'talisman', color: this.deps.TALISMAN_RARITY_TONES[row.item.rarity] }),
            stump: row => ({ stump: row.item, itemKind: 'stump', color: this.deps.STUMP_BOX_COLORS[row.item.color].tone }),
            leaf: row => ({ leaf: row.leaf, itemKind: 'leaf', color: this.deps.MEMORY_LEAVES.tone }),
            yarn: row => ({ yarn: row.yarn, itemKind: 'yarn', color: this.deps.floorLoot.hasThreadBeam(row) ? '#ffe9a8' : '#d7bb82' }),
            gem: row => ({ gem: row.gem, itemKind: 'gem' }),
            rune: row => ({ gem: row.gem.name, itemKind: 'gem', support: row.gem.kind === 'support' })
        };
    }

    momentOf(receipt) {
        if (isSacredRelic(receipt.item)) return 'jackpot';
        const moment = this.deps.lootMoments.ofReceipt(receipt);
        return Object.hasOwn(craftBeamColors, receipt.currency) ? this.deps.lootMoments.higher(moment, 'great') : moment;
    }

    isMajor(receipt) { return this.deps.lootMoments.rank(this.momentOf(receipt)) >= 2; }

    importance(receipt) { return (receipt.target ? 400 : 0) + this.deps.lootMoments.rank(this.momentOf(receipt)) * 100 + this.deps.getRarityRank(receipt.item?.rarity || 'normal'); }

    markTarget(label, tone) {
        if (!tone) return;
        label.classList.add('is-target');
        label.style.setProperty('--loot-target', tone);
    }

    willSalvage({ row, item, itemKind }) {
        if (!row || !item || !this.deps.viewSettings().autoSalvageEnabled) return false;
        if (itemKind === 'jewel') return !item.reservedRing && this.deps.bagItems.salvagedOnDrop(item, this.deps.stateIdentity());
        return itemKind === 'equipment' && this.deps.previewEquipmentPickup(item, { ...equipmentPickupOptions(row), onFloor: true }) === 'salvaged';
    }

    pileTier(lead, rarity) {
        const rank = this.deps.lootMoments.rank(this.momentOf(lead));
        if (rank >= 3) return 'jackpot';
        if (rank === 2) return 'major';
        return (rank === 1 && this.fxOn('beams', 'good')) || this.deps.getRarityRank(rarity) >= 2 ? 'rare' : 'plain';
    }

    fxOn(group, key) { return !(this.deps.viewSettings().lootFx && this.deps.viewSettings().lootFx[group] && this.deps.viewSettings().lootFx[group][key] === false); }

    notice(kind, text, tone, duration, receipt = true) {
        if (!this.fxOn('notices', kind)) return;
        if (receipt) this.deps.rewardToast(text, { tone, duration });
        else this.deps.showGameToast(text, { tone, duration });
    }

    pileKind(lead, currency) { return currency ? 'currency' : lead.leaf ? 'leaf' : 'equipment'; }

    leadArt(lead) { return lead.yarn ? YARN_ART : lead.leaf ? LEAF_ART : lead.stump ? this.deps.stumpBox.dropIcon(lead.stump) : lead.gem ? this.deps.getSkillGemArtPath(lead.gem) : this.deps.getInventoryItemVisualAsset(lead.item, lead.itemKind); }

    leadName(lead) { return lead.stump ? this.deps.stumpBox.dropName(lead.stump) : lead.yarn ? this.deps._t('실타래 {name}', { name: this.deps.knitting.row(lead.yarn).name }) : lead.leaf ? this.deps.memoryLeaves.leaf(lead.leaf).name : lead.gem ? this.deps._t('[{gem}] 룬', { gem: lead.gem }) : this.shownName(lead); }

    shownName(receipt) { return this.deps._t(receipt.item.name); }

    currencyRow(label, receipt) {
        const name = this.deps._t(this.deps.getCurrencyInfo(receipt.currency).name);
        label.textContent = name + (receipt.count > 1 ? ' ×' + receipt.count : '');
        if (receipt.currency === 'ouroboros') label.classList.add('woodsman-touch-name');
        label.dataset.currency = receipt.currency;
        label.style.setProperty('--loot-color', this.deps.getCurrencyTone(receipt.currency, 'name'));
    }

    itemFrame(label, { item, itemKind }) {
        this.deps.itemInfluencesUi.markFrame(label, item);
        if (item.corrupted) label.classList.add('is-corrupted');
        if (itemKind && itemKind !== 'equipment') return;
        this.gearInk(label, item);
        const accent = equipmentAccent(item, this.deps.getCurrencyTone) || this.baseAccents.get(item.baseId);
        if (!accent) return;
        label.classList.add('is-special');
        label.style.setProperty('--loot-accent', accent);
    }

    exceptional(item) {
        return item && (item.exceptionalAllLines || item.exceptionalBase || item.baseStats?.some(stat => stat?.exceptional));
    }

    gearInk(label, item) {
        label.classList.add('is-gear');
        if (isSacredRelic(item)) label.classList.add('is-relic');
        if (this.exceptional(item)) label.classList.add('is-exceptional');
        if (item.rarity === 'rare' && this.deps.lootMoments.fineLines(item) >= this.deps.LOOT_OMENS.fineRare.good) {
            label.classList.add('is-fine');
        }
        const ink = this.deps.policy.nameColor(item, this.deps.viewSettings());
        if (ink) applyLootInk(label, ink);
    }

    nameContent(label, receipt) {
        if (receipt.currency) return this.currencyRow(label, receipt);
        const color = receipt.itemKind === 'core' ? this.deps.getCurrencyTone(receipt.item.perfect ? 'goldenRule' : 'bossCore') : receipt.color;
        label.style.setProperty('--loot-color', color || this.deps.getRarityColor(label.dataset.rarity));
        label.textContent = this.leadName(receipt);
        if (receipt.leaf) label.dataset.rarity = 'leaf';
        if (receipt.gem) label.classList.add('rune-name-' + runeRole(this.deps, receipt.gem, receipt.support));
        if (receipt.item) this.itemFrame(label, receipt);
    }

    nameRow(receipt, index) {
        const label = this.deps.document.createElement('span'); label.className = 'battle-loot-name';
        const moment = this.momentOf(receipt);
        if (this.deps.lootMoments.rank(moment) >= 2) label.classList.add('is-major');
        if (receipt.settled) label.classList.add('is-settled');
        label.style.setProperty('--row', String(receipt.settled === false ? 0 : index));
        label.dataset.rarity = receipt.item?.rarity || 'normal';
        label.dataset.moment = moment || '';
        this.nameContent(label, receipt);
        this.markTarget(label, receipt.target);
        if (this.willSalvage(receipt)) label.classList.add('is-salvage');
        return label;
    }

    priorityName(receipt) { return !!receipt.target || !!receipt.highlight || receipt.item?.rarity === 'unique'; }

    /** Keep one clickable name per receipt under its own pile, even when names flow into other columns. */
    labelBlock(receipts, floor = false) {
        const block = this.deps.document.createElement('div');
        block.className = 'battle-loot-labels';
        receipts.forEach((receipt, index) => {
            const row = this.nameRow(receipt, index);
            if (floor && this.priorityName(receipt)) row.classList.add('is-priority');
            block.append(row);
        });
        return block;
    }

    material(lead) {
        if (lead.yarn) return 'thread';
        if (lead.currency) return 'coin';
        return ['무기', '갑옷'].includes(lead.item?.slot) ? 'heavy' : 'light';
    }

    prepareFlight(marker, lead) {
        const currency = lead.currency && this.deps.getCurrencyInfo(lead.currency);
        marker.dataset.kind = this.pileKind(lead, currency);
        marker.dataset.material = this.material(lead);
        marker.style.setProperty('--rest-angle', this.restAngle(lead));
        const flight = this.deps.document.createElement('div'); flight.className = 'battle-loot-flight';
        flight.append(this.lootArt(currency ? currency.icon : this.leadArt(lead), lead.item));
        marker.append(flight);
        return flight;
    }

    appearance(marker, receipts) {
        const lead = receipts[0], item = lead.item, currency = lead.currency && this.deps.getCurrencyInfo(lead.currency);
        marker.dataset.rarity = item?.rarity || 'normal';
        marker.dataset.tier = this.pileTier(lead, marker.dataset.rarity);
        marker.dataset.lead = currency ? currency.name : this.leadName(lead);
        marker.classList.toggle('is-unidentified', !!lead.unidentified);
        marker.style.removeProperty('--beam-color');
        marker.style.removeProperty('--beam-core');
        delete marker.dataset.beam;
        delete marker.dataset.light;
        delete marker.dataset.currency;
        if (currency) marker.dataset.currency = lead.currency;
        const names = this.labelBlock(receipts, marker.classList.contains('is-floor'));
        const tone = names.querySelector('.battle-loot-name').style.getPropertyValue('--loot-color') || '#c8b384';
        marker.style.setProperty('--loot-color', tone);
        const flight = this.prepareFlight(marker, lead);
        marker.append(names);
        return flight;
    }

    lootArt(src, item) {
        if (src === LEAF_ART) {
            const leaf = this.deps.document.createElement('span'); leaf.className = 'battle-loot-item battle-loot-leaf';
            leaf.innerHTML = this.deps.renderPixelIcon('leaf', 'battle-loot-leaf-icon');
            return leaf;
        }
        if (!src) {
            const glyph = this.deps.document.createElement('span'); glyph.className = 'battle-loot-item battle-loot-glyph';
            return glyph;
        }
        const art = this.deps.document.createElement('img'); art.className = 'battle-loot-item'; art.alt = '';
        art.src = src;
        if (item?.slot === '무기') art.classList.add('weapon');
        return art;
    }

    lightKind(receipt) {
        if (isSacredRelic(receipt.item)) return 'relic';
        if (receipt.target) return 'target';
        if (receipt.currency) return receipt.currency === 'goldenRule' ? 'gold' : 'craft';
        return receipt.item?.rarity === 'unique' ? 'unique' : 'major';
    }

    beam(marker, receipt) {
        if (!this.isMajor(receipt) || !this.fxOn('beams', marker.dataset.tier === 'jackpot' ? 'jackpot' : 'great')) return;
        const kind = this.lightKind(receipt);
        marker.dataset.beam = 'true';
        marker.dataset.light = kind;
        const color = { relic: '#ffc34e', target: '#7fffd2', gold: '#ffdc79', unique: '#ff8939',
            craft: craftBeamColors[receipt.currency] || marker.style.getPropertyValue('--loot-color'), major: '#efaf61' };
        marker.style.setProperty('--beam-color', color[kind]);
        marker.style.setProperty('--beam-core', kind === 'unique' ? '#ffdfa4' : '#fffef5');
        const pillar = this.deps.document.createElement('div');
        pillar.className = 'battle-loot-beam';
        if (receipt.settled) pillar.classList.add('is-resting');
        marker.prepend(pillar);
    }

    // One light per occupied cell. Rebuilding the pile or restoring a save must not replay its arrival.
    threadLight(marker, rows) {
        const thread = rows.find(this.deps.floorLoot.hasThreadBeam);
        if (!thread) {
            marker.removeAttribute('data-thread-light');
            return;
        }
        if (marker.hasAttribute('data-thread-light')) return;
        const timing = this.deps.GROUND_LOOT_DROP;
        const age = this.deps.getCombatTime() - thread.dropAt - timing.flightMs - timing.flightSpreadMs;
        marker.dataset.threadLight = Number.isFinite(age) ? 'landed' : 'resting';
        if (Number.isFinite(age)) marker.style.setProperty('--thread-light-delay', -Math.max(0, age) + 'ms');
    }

    floorReceipts(pile, fresh) {
        const receipts=[],coins=new Map();
        for (const row of pile.rows) {
            const receipt={...this.floorReceipt[this.deps.floorLoot.kindOf(row)](row),row,settled:!fresh.includes(row)};
            const same=coins.get(row.currency);
            if (same) {same.count+=receipt.count;same.settled&&=receipt.settled;continue;}
            if (row.currency) coins.set(row.currency,receipt);
            receipts.push(receipt);
        }
        for (const receipt of receipts) receipt.order = this.importance(receipt);
        return receipts.sort((a,b)=>b.order-a.order);
    }

    restAngle(receipt) { return (receipt.item?.slot === '무기' ? 54 : -16) + 'deg'; }

    fineNote(item) {
        const reason=this.deps.policy.rareRoll(item);
        if(reason)return this.deps._t(', {reason}',{reason});
        const lines = item.rarity === 'rare' ? this.deps.lootMoments.fineLines(item) : 0;
        return lines >= this.deps.LOOT_OMENS.fineRare.good ? this.deps._t(', 좋은 옵션 {lines}줄', { lines }) : '';
    }
}
