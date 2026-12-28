import { compactHudValue, formatSettingNumber, setElementText, setTextById } from './combat-hud-values.mjs';

export function paintPlayerHpText(runtime, hp, maxHp) {
    const current = formatSettingNumber(runtime, hp, 'showHpComma');
    const maximum = formatSettingNumber(runtime, maxHp, 'showHpComma');
    const mobile = runtime.deps.document.body.classList.contains('mobile-battle-tab');
    setTextById(runtime, 'ui-hp', mobile ? compactHudValue(runtime, hp) : current);
    setTextById(runtime, 'ui-maxhp', mobile ? compactHudValue(runtime, maxHp) : maximum);
    if (mobile) setTextById(runtime, 'player-life-exact', current + ' / ' + maximum);
}

export const paintPortraitShieldText = (runtime, active, current, maximum) => {
    const value = Math.max(0, Number(current) || 0);
    setTextById(runtime, 'ui-es-portrait-current', active ? compactHudValue(runtime, value) : '');
    setTextById(runtime, 'ui-es-portrait-max', active ? '/' + compactHudValue(runtime, maximum) : '');
};

function remainingPercent(hp, maxHp) {
    if (hp >= maxHp) return '100%';
    const percent = Math.floor(100 * (hp / maxHp));
    return hp > 0 && percent < 1 ? '<1%' : percent + '%';
}

function shieldPrefix(runtime, enemy) {
    if (!(enemy.energyShield > 0)) return '';
    return runtime.deps._t('보호막 {energyShield}, ', {
        energyShield: formatSettingNumber(runtime, enemy.energyShield, 'showEnemyHpComma')
    });
}

function mobileEnemyHp(runtime, enemy, echo, value) {
    if (echo) return compactHudValue(runtime, value) + ' / ?';
    return remainingPercent(value, enemy.maxHp);
}

export function paintEnemyHpText(runtime, label, enemy, zone, tier) {
    if (!label) return;
    // The echo measures damage dealt and conceals its life total in every view.
    const echo = zone?.type === 'woodsmanEcho';
    const hp = Math.max(0, enemy.hp);
    const value = echo ? Math.max(0, (enemy.echoStartHp || enemy.maxHp) - hp) : hp;
    const current = formatSettingNumber(runtime, value, 'showEnemyHpComma');
    const maximum = echo ? '?' : formatSettingNumber(runtime, enemy.maxHp, 'showEnemyHpComma');
    const shield = shieldPrefix(runtime, enemy);
    if (tier === 'boss' && runtime.deps.document.body.classList.contains('mobile-battle-tab')) {
        setTextById(runtime, 'boss-life-exact', shield + current + ' / ' + maximum);
        setElementText(runtime, label, mobileEnemyHp(runtime, enemy, echo, value));
        return;
    }
    const prefix = runtime.deps.woodsmanBattle.owns(enemy) ? remainingPercent(hp, enemy.maxHp) + '  ' : '';
    setElementText(runtime, label, prefix + shield + current + (echo ? ' / ' : '/') + maximum);
}
