import { encounterRoll } from './encounter-roll.mjs';
import { fieldGroups, fieldProcessions } from '../data/field-incidents.mjs';

export function fieldProcession(row) {
    if(row.procession!==1)return;
    const roll=encounterRoll(row);
    if(!roll?.profile || roll.unique)return;
    const base=roll.base.id;
    return fieldProcessions[row.kind]?.[base==='currency'?0:base==='gear'?1:2];
}

export function incidentGroups(row) {
    const plans=fieldGroups[row.kind];
    if (!plans)return;
    return fieldProcession(row)?.[0] || plans[encounterRoll(row)?.slot ?? 0];
}

export function objectWaveCount(row) {
    return incidentGroups(row)?.length ?? 1;
}
