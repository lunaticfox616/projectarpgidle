import { ancientTrials, npcQuests } from '../data/npc-quests.mjs';
import { questPaid } from '../state/npc-quests.mjs';
import { applyCommissionStat } from './journal-bonuses.mjs';

/** Reads the same permanent history for a late acceptance, a live kill and a replay. */
function earned(owner, key) {
    if (key === 'lap' || key === 'deepStone' || key === 'lastStar') return owner.npcQuests[key];
    if (owner.journalEntries.includes(key)) return true;
    return ancientTrials.includes(key) && owner.journalEntries.includes('atlas_chapter_' + key);
}

function canOffer(owner, progress, q) {
    if (q.loop && owner.season < q.loop) return false;
    if (q.discover && !owner.journalEntries.includes(q.discover)) return false;
    if (q.id === 'flame') return progress.canOpen('map-explore-worldtree',owner);
    if (q.id === 'weight' && !progress.isUnlocked('sky',owner)) return false;
    return !q.requires || progress.isUnlocked(q.requires,owner);
}

export function questStatus(owner, progress, q) {
    if (!owner.npcQuests || !owner.npcMet?.[q.npc]) return null;
    const claimed=questPaid(owner,q.id);
    const taken=owner.npcQuests.accepted.includes(q.id);
    if (!claimed && !taken && !canOffer(owner,progress,q)) return null;
    const done=q.steps.map(([key])=>!!earned(owner,key));
    const index=done.indexOf(false);
    const stage=claimed ? 'paid' : !taken ? 'offer' : index<0 ? 'report' : 'active';
    return { q, stage, done, count:done.filter(Boolean).length, next:q.steps[index] };
}

export function questList(owner,progress,npcId='') {
    const rows=[];
    for (const q of npcQuests) {
        if (npcId && q.npc!==npcId) continue;
        const row=questStatus(owner,progress,q);
        if (row) rows.push(row);
    }
    return rows;
}

export function questStage(owner,progress,id,npcId) {
    const q=npcQuests.find(row=>row.id===id && row.npc===npcId);
    return q ? questStatus(owner,progress,q) : null;
}

// Only a deliberate click in the correct NPC's dialog can mutate the book.
export function decideQuest(owner,progress,request) {
    if (owner.isBackgroundCalculation || owner.woodsmanBuildLock) return false;
    const row=questStage(owner,progress,request.id,request.npc);
    if (!row) return false;
    const { q, stage }=row, book=owner.npcQuests;
    if (stage==='offer' && request.kind==='accept') {
        book.accepted.push(q.id);
        beginTracking(book,q.id);
        return true;
    }
    if (stage==='active' && request.kind==='track') {
        beginTracking(book,q.id);
        return true;
    }
    return claimQuest(owner,request.kind,row);
}

function beginTracking(book,id) {
    if (!book.tracked.startsWith('quest-')) book.resume=book.tracked;
    book.tracked='quest-'+id;
}

function claimQuest(owner,kind,{q,stage}) {
    const book=owner.npcQuests;
    if (stage!=='report' || kind!=='claim') return false;
    applyCommissionStat(owner,q);
    book.claimed.push(q.id);
    book.accepted.splice(book.accepted.indexOf(q.id),1);
    if (book.tracked==='quest-'+q.id) {
        book.tracked=book.resume;
        book.resume='';
    }
    return true;
}
