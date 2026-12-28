import { ancientFights } from '../data/ancient-fights.mjs';
import { bossRollShare } from './boss-special-plan.mjs';
import { isProgressionBoss } from '../common/boss-role.mjs';

const variations = {
    kiln: (field,phase,roll) => field.marks.length >= 3 ? 1 : (phase && roll < .52 ? 2 : 0),
    blood: (field,phase,roll) => field.pack ? 1 : (field.power || (phase && roll < .36) ? 2 : 0),
    eclipse: (field,phase,roll) => phase && field.variant!==2 && roll < .38 ? 2 : Number(field.variant === 0 || roll < .6),
    ebb: (field,phase,roll) => phase && field.level === 2 ? 2 : Number(field.level === 2 || (field.level > 0 && roll < .43)),
    storm: (field,phase,roll) => field.marks.length < 2 ? 0 : (phase && roll < .55 ? 2 : 1),
    moon: (field,phase,roll) => field.echo.length ? (phase && roll < .5 ? 2 : 1) : 0
};

function transitionDue(enemy,rule) {
    return rule.transition && enemy.atlasPhase > (enemy.ancientField?.phase ?? 0);
}

function pickCast(rule, enemy, phase, attackNumber) {
    const field = enemy.ancientField;
    if (transitionDue(enemy,rule)) return rule.transition;
    if (!field) return attackNumber >= 2 ? 0 : null;
    if (!castReady(enemy,attackNumber,field.attack,phase)) return null;
    return variations[rule.kind](field,phase,bossRollShare(enemy,attackNumber,'ancient'));
}

function castReady(enemy,attackNumber,last,phase) {
    const gap = attackNumber - last;
    return gap>=3 || (gap===2 && bossRollShare(enemy,attackNumber,'cadence') <= (phase ? .72 : .43));
}

// Preview is pure. Cast timing and shape stay identical across save/load and repeated HUD reads.
export function ancientPreview(enemy, plan, translate) {
    const rule = ancientFights[enemy.bossLifeId];
    if (!rule || !plan || !isProgressionBoss(enemy)) return plan;
    if (plan.mode !== enemy.apexMechanic && !transitionDue(enemy,rule)) return plan;
    const phase = enemy.atlasPhase || 0;
    const variant = pickCast(rule,enemy,phase,plan.attackNumber);
    if (variant === null) return { ...plan, isSpecial:false, damageMul:1, recoveryMs:0, signature:undefined, beat:undefined };
    return castCue({enemy,plan,rule,phase,variant},translate);
}

function castCue({enemy,plan,rule,phase,variant},translate) {
    const strong = variant === 2;
    return { ...plan, mode:enemy.apexMechanic, ancient:rule.kind, variant, phase, isSpecial:true, telegraphKind:'impact',
        label:translate(rule.moves[variant]), beat:undefined, rewind:false, strikeId:enemy.bossLifeId,
        warningMs:strong ? 2150 : 1650, recoveryMs:strong ? 1050 : 640,
        damageMul:strong ? 1.55 : 1.4 };
}
