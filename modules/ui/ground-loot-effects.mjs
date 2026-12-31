// Short-lived accents stay in the item's coordinate space. Never hold a pickup open for an effect.
export class GroundLootEffects {
    constructor(view) {
        this.view = view;
        this.spare = [];
        this.live = new Map();
        this.lastImpact = -Infinity;
    }

    clear() {
        for (const [node, animation] of this.live) {
            animation.cancel();
            this.recycle(node, animation);
        }
        this.lastImpact = -Infinity;
    }

    recycle(node, animation) {
        if (this.live.get(node) !== animation) return;
        animation.oncancel = animation.onfinish = null;
        this.live.delete(node);
        node.remove();
        this.spare.push(node);
    }

    play(parent, name, frames, timing) {
        if (this.live.size >= 36) return;
        const node = this.spare.pop() || this.view.deps.document.createElement('span');
        node.className = 'battle-loot-' + name;
        parent.append(node);
        const animation = node.animate(frames, timing);
        this.live.set(node, animation);
        animation.oncancel = animation.onfinish = () => this.recycle(node, animation);
    }

    sparks(marker, type, count) {
        const rise = ['target','unique'].includes(type);
        const bits = type === 'shard';
        const span = bits ? 22 : 32;
        const duration = bits ? 310 : rise ? 670 : 430;
        const limit = this.view.narrow() ? 16 : 26;
        for (let i = 0; i < count && this.live.size < limit; i++) {
            const frames = this.trajectory(i, span, rise);
            this.play(marker, bits ? 'shard' : 'spark', frames, {duration, delay:rise ? i * 56 : i * 11, fill:'backwards'});
        }
    }

    trajectory(i, span, rise) {
        const angle = i * 2.4 + .5;
        const x = Math.round(Math.cos(angle) * span * (rise ? .55 : 1));
        const y = rise ? -40 - i * 8 : Math.round(Math.sin(angle) * span * .42);
        const h = rise ? y * .32 : -16 - i % 3 * 6;
        return [
            {opacity:0, transform:'translate(0,0) scale(.5)'},
            {opacity:1, transform:'translate(' + x * .6 + 'px,' + h + 'px)', offset:.31},
            {opacity:0, transform:'translate(' + x + 'px,' + y + 'px) scale(.52)'}
        ];
    }

    impact(marker, relic) {
        const now = this.view.deps.window.performance.now();
        if (now - this.lastImpact < 540) return;
        this.lastImpact = now;
        this.play(this.view.ground, 'shade', [{opacity:0}, {opacity:.15,offset:.13}, {opacity:0}], 470);
        this.play(marker, 'flash', [{opacity:1,transform:'scale(.25)'},{opacity:0,transform:'scale(1)'}], 235);
        if (relic) this.play(marker, 'seal', [
            {opacity:0,transform:'scale(.48)'}, {opacity:1,transform:'scale(.96)',offset:.26},
            {opacity:.92,transform:'scale(1)',offset:.66}, {opacity:0,transform:'scale(1.09)'}
        ], 820);
    }

    mark(marker, tier, receipt) {
        if (this.view.reduced()) return;
        const major = tier === 'major' || tier === 'jackpot';
        if (!major && this.live.size > 15) return;
        this.play(marker, 'contact', [
            {opacity:0,transform:'scale(.45)'},{opacity:.86,transform:'scale(1)',offset:.23},{opacity:0,transform:'scale(1.5)'}
        ], 340);
        if (!this.view.deps.uiDisplay.richPresentation()) return;
        this.smallFind(marker, receipt);
        if (!major) return;
        this.majorFind(marker, tier, receipt);
    }

    majorFind(marker, tier, receipt) {
        if (marker.dataset.beam !== 'true') return;
        const kind = this.view.presentation.lightKind(receipt);
        if (kind === 'relic' || (tier === 'jackpot' && receipt.item?.rarity === 'unique')) this.impact(marker, kind === 'relic');
        this.play(marker, 'ring', [
            {transform:'scale(.14)',opacity:1},{transform:'scale(.8)',opacity:.52,offset:.51},{transform:'scale(1)',opacity:0}
        ], tier === 'jackpot' ? 490 : 342);
        this.sparks(marker, kind, tier === 'jackpot' ? 8 : 4);
    }

    smallFind(marker, receipt) {
        if (!this.view.presentation.fxOn('beams','good')) return;
        if (this.view.presentation.exceptional(receipt.item)) {
            this.play(marker, 'silver', [{opacity:1, transform:'scaleX(.1)'}, {opacity:0, transform:'scaleX(1)'}], 355);
        } else if (receipt.item?.rarity === 'rare' && this.view.presentation.momentOf(receipt) === 'good') {
            this.sparks(marker, 'fine', 4);
        }
    }
}
