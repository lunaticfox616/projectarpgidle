import { fieldChoices, fieldPlays } from '../data/field-plays.mjs';
import { createSeededRng } from './numbers.mjs';
import { encounterRoll } from './encounter-roll.mjs';
import { fieldGroups, fieldProcessions } from '../data/field-incidents.mjs';

export function chooseFieldPlay(seed,row) {
    if (encounterRoll(row)?.unique) return row.kind==='nest'?'devour':undefined;
    const options=fieldChoices[row.kind];
    const rng=createSeededRng('field/'+row.kind+'/'+row.id+'/'+seed);
    return options[Math.floor(rng()*options.length)];
}

export function fieldPlay(row) {
    if (row.procession!==1 || !row.play) return;
    const choices=fieldPlays[row.kind];
    if (choices && Object.hasOwn(choices,row.play)) return choices[row.play];
}

export function fieldProcession(row) {
    if(row.procession!==1)return;
    const roll=encounterRoll(row);
    if(!roll?.profile || roll.unique)return;
    const base=roll.base.id;
    return fieldProcessions[row.kind]?.[base==='currency'?0:base==='gear'?1:2];
}

export function incidentGroups(row) {
    const play=fieldPlay(row);
    if (play) return play.groups;
    const plans=fieldGroups[row.kind];
    if (!plans)return;
    return fieldProcession(row)?.[0] || plans[encounterRoll(row)?.slot ?? 0];
}

export function objectWaveCount(row) {
    return incidentGroups(row)?.length ?? 1;
}

export function hatchSide(row) {
    const index=row.phase==='active'?row.wave-1:row.wave;
    return index%2 ? 1 : -1;
}

export function quenchedForge(row) {
    const waveIndex=row.phase==='active'?row.wave-1:row.wave;
    return row.kind==='forge' && row.lastEcho==='cold' && waveIndex===objectWaveCount(row)-1;
}

// The last entry in this bell's ledger is the visitor itself.
export function bellBossPending(row) {
    const chime = row.chime;
    return chime?.boss === true && chime.entered === chime.total - 1;
}
