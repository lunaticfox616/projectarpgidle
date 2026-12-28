import { listenView, releaseViewEvents } from './view-events.mjs';

/** Owns transient controls and listeners; current saves are read through deps. */
class BossVariantsView {
    constructor(deps) {
        this.deps = deps;
        this.active = true;
        this.listeners = [];
        this.esc = value => this.deps.escapeHTML(String(value));
        for (const name of ["announce","recordHtml"]) this[name] = this[name].bind(this);
        listenView(this, this.deps.window, 'project-idle:boss-variant', event => this.announce(event.detail || {}));
    }

    announce(detail) {
        const kind = this.deps.bossVariants.kind(detail.variant);
        const variant = this.deps._t(kind.name);
        // The HP bar already names the boss. Prefer the short variant name while the entrance plays.
        if (detail.kind === 'spawn') {
            const how = detail.recalled ? this.deps._t('기억 속의 {name}', { name: variant }) : this.deps._t('{name} 출현', { name: variant });
            this.deps.addLog(this.esc(how), 'loot-unique', { toast: true });
            return;
        }
        // A first kill already announces the currency. Only mark the new record and the memory here.
        const first = detail.first ? this.deps._t('{name} 첫 처치', { name: variant }) : '';
        const memory = detail.memory ? this.deps._t('{boss}의 기억 {tier}단계', {
            boss: this.deps._t(this.deps.atlas.node(detail.memory.node).boss), tier: detail.memory.tier
        }) : '';
        const gift = detail.gift.map(([key, amount]) => this.deps._t(this.deps.ORB_DB[key].name) + ' +' + amount);
        const record = this.deps._t('{name} 처치. 전리품 증가', { name: this.deps._t(detail.name) });
        const log = [record, ...gift, memory].filter(Boolean).join(', ');
        this.deps.addLog(this.esc(log), 'loot-unique', { noToast: true, rewardToast: [first, memory].filter(Boolean).join(', ') });
    }

    recordHtml() {
        if (!this.active) return '';
        const rows = this.deps.bossVariants.records(this.deps.game);
        if (!this.deps.bossVariants.open(this.deps.game) && !rows.some(row => row.kills > 0)) return '';
        const chips = rows.map(row => `<span class="${row.kills ? 'is-on' : ''}" style="--tint:${row.kind.outline}"><i></i>${this.esc(this.deps._t(row.kind.name))} ${row.kills}</span>`).join('');
        return `<section class="atlas-late-group boss-variant-records"><h3>${this.deps._t('변이체 기록')}</h3><p class="atlas-muted">${this.deps._t("보스 변이체 해금 뒤에 보스가 드물게 변이체로 나옵니다.\n            처음 잡은 변이마다 황금률, 아틀라스의 보스였다면 그 보스의 기억 {memoryTier}단계.", { memoryTier: this.deps.BOSS_VARIANTS.reward.memoryTier })}</p><div class="atlas-late-blight">${chips}</div></section>`;
    }

    api() { return Object.freeze({ recordHtml: this.recordHtml }); }

    dispose() {
        releaseViewEvents(this);

    }
}

export function createBossVariantsView(deps) {
    const view = new BossVariantsView(deps);
    return Object.freeze({ ...view.api(), dispose: () => view.dispose() });
}
