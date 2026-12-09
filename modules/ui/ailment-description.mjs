import { HIT_AILMENT_RULES } from '../data/skill-combat-values.mjs';

export function ailmentRuleText(t, type) {
    const rule = HIT_AILMENT_RULES[type];
    if (type === 'ignite') return t('점화는 {seconds}초 동안 매초 원천 타격의 {pct}%를 화염 피해로 줍니다. 더 약한 점화는 불길을 갱신하지 않습니다.', { seconds: rule.seconds, pct: rule.share * 100 });
    if (type === 'poison') return t('중독은 {seconds}초 동안 매초 원천 타격의 {pct}%를 카오스 피해로 줍니다. 기본 {cap}중첩이며 각각 만료됩니다. 한도에서는 먼저 끝날 독을 교체합니다.', { seconds: rule.seconds, pct: rule.share * 100, cap: rule.cap });
    return '';
}

/** Keep a single badge while retaining each dose for the tooltip's remaining damage. */
export function groupAilmentIcons(rows) {
    const active = (rows || []).filter(row => row && row.time > 0);
    const doses = active.filter(row => row.type === 'poison');
    if (!doses.length) return active;
    const longest = doses.reduce((a, b) => a.time >= b.time ? a : b);
    return active.filter(row => row.type !== 'poison' || row === longest)
        .map(row => row === longest ? { ...row, stacks: doses.length, doses } : row);
}
