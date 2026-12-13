import { cycle, nurse, healCompanion } from './gear-combo-tools.mjs';

function firstCompanion(s,e) {
    const ids=e.gearCompanions ??= [];
    if (ids.includes(s.id)) return false;
    ids.push(s.id);
    return true;
}

function followPack(s,e) {
    const previous=e.gearLastCompanion;
    e.gearLastCompanion=s.id;
    return previous!=null && previous!==s.id ? .15 : 0;
}

function focus(s,e) {
    if (s.gearFocusId!==e.id) {
        s.gearFocusId=e.id;
        s.gearFocusCount=0;
    }
    s.gearFocusCount=(s.gearFocusCount+1)%4;
    return s.gearFocusCount===0;
}

function muster(s,e) {
    const ids=e.gearMuster ??= [];
    if (!ids.includes(s.id)) ids.push(s.id);
    if (ids.length<3) return 0;
    ids.length=0;
    return 1;
}

function nurseCompanion(s,ctx) {
    if (ctx.hit.crit) nurse(ctx.owner,s,.06);
    return 0;
}

function mendCompanion(s) {
    if (s.hp<s.maxHp*.5) healCompanion(s,.04);
    return 0;
}

const attacks={
    bloodPact: (s,e) => firstCompanion(s,e) ? .25 : 0,
    packPact: (s,e) => followPack(s,e),
    archon: (s,e) => focus(s,e) ? .6 : 0,
    familiar: (s,e,ctx) => nurseCompanion(s,ctx),
    rightHand: (s,e) => (e.isBoss || e.isElite || e.elite) && cycle(s,'rightHand',5) ? 1 : 0,
    rally: (s,e) => muster(s,e),
    loyalty: s => mendCompanion(s),
};

// Sum the bonuses on the same contact. No additional casts, leech rolls or death events.
export function companionContact(owner,s,target,hit,keys) {
    const ctx={owner,hit};
    let bonus=0;
    for (const id of keys) bonus+=attacks[id](s,target,ctx);
    return 1+bonus;
}
