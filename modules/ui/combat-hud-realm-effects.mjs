import { renderCombatEffectIcon } from './combat-hud-effect-icons.mjs';
import { buildPlayerAilmentEffectIcons, buildPlayerConditionEffectIcons, buildPlayerUniqueEffectIcons, buildPlayerRecoveryEffectIcons } from './combat-hud-player-effects.mjs';
import { buildPlayerAscendStackEffectIcons, buildPlayerAscendReadyEffectIcons, buildPlayerTalentAndSummonEffectIcons } from './combat-hud-ascend-effects.mjs';

export function buildPlayerRealmEffectIcons(runtime, pStats, now) {
    let icons = [];
    appendRealmDeathWardIcon(runtime, pStats, icons);
    if ((runtime.deps.game.realmInvulnerableBarrierUntil || 0) > now) {
        let remain = Math.ceil((runtime.deps.game.realmInvulnerableBarrierUntil - now) / 1000);
        icons.push(renderCombatEffectIcon(runtime, { key: 'invulnerableBarrier', tooltip: `showPlayerRuntimeEffectTooltip(event,'invulnerableBarrier',0,0,${remain})`, remainingSec: remain, durationSec: 1.5 }));
    }
    if (typeof runtime.deps.hasKeystone === 'function' && (0, runtime.deps.hasKeystone)('w5')) {
        let stacks = typeof runtime.deps.getWarriorRageStacks === 'function' ? (0, runtime.deps.getWarriorRageStacks)(now) : 0;
        if (stacks > 0) {
            let remain = Math.ceil(Math.max(0, (runtime.deps.game.warriorRageExpiresAt - now) / 1000));
            icons.push(renderCombatEffectIcon(runtime, { key: 'warriorRage', tooltip: `showPlayerRuntimeEffectTooltip(event,'warriorRage',${stacks},5,${remain})`, badge: `${stacks}`, remainingSec: remain, durationSec: 5 }));
        }
    }
    return icons.join('');
}

export function buildPlayerCombatEffectIcons(runtime, pStats, now, split) {
    const ailments = buildPlayerAilmentEffectIcons(runtime);
    const { curse, buffs, debuffs } = buildPlayerConditionEffectIcons(runtime, now);
    const benefits = buildPlayerUniqueEffectIcons(runtime, pStats, now)
        + buildPlayerRecoveryEffectIcons(runtime, pStats)
        + buildPlayerAscendStackEffectIcons(runtime, now)
        + buildPlayerAscendReadyEffectIcons(runtime, now);
    const { charges, suppression, summons } = buildPlayerTalentAndSummonEffectIcons(runtime, now);
    const realm = buildPlayerRealmEffectIcons(runtime, pStats, now);
    if (!split) return ailments + curse + buffs + debuffs + benefits + charges + suppression + summons + realm;
    return playerEffectGroup(runtime, 'beneficial', runtime.deps._t('이로운 효과'), buffs + benefits + charges + summons + realm)
        + playerEffectGroup(runtime, 'harmful', runtime.deps._t('해로운 효과'), ailments + curse + debuffs + suppression);
}

function playerEffectGroup(runtime, kind, label, icons) {
    if (!icons) return '';
    return `<div class="combat-effect-group is-${kind}" role="group" aria-label="${runtime.deps.escapeHTML(label)}" tabindex="0">${icons}</div>`;
}


function appendRealmDeathWardIcon(runtime, pStats, icons) {
    if (pStats.uniqueDeathWard && runtime.deps.game.realmDeathWard && Number(runtime.deps.game.realmDeathWard.amount) > 0) {
        let amount = Math.max(0, Math.floor(Number(runtime.deps.game.realmDeathWard.amount) || 0));
        let maximum = Math.max(amount, Math.floor(Number(runtime.deps.game.realmDeathWard.maxAmount) || 0));
        icons.push(renderCombatEffectIcon(runtime, { key: 'deathWard', tooltip: `showPlayerRuntimeEffectTooltip(event,'deathWard',${amount},${maximum},0)` }));
    }
}
