import { npcQuests } from '../data/npc-quests.mjs';

export function newQuestBook() {
    return { accepted:[], claimed:[], tracked:'', resume:'', lastStar:false, deepStone:false, lap:false };
}
export function questPaid(owner,id) {
    return recorded(owner.npcQuests?.claimed,id);
}

function hasStar(owner) {
    const atlas=owner.cosmosAtlas || {};
    return recorded(atlas.bossClears,'planet-45') || recorded(atlas.cleared,'planet-45')
        || recorded(owner.loopProgressCurrent?.cosmosPlanets,'planet-45') || owner.journalEntries.includes('cosmos_astra');
}

function restoreRecords(owner,book) {
    const underworld=owner.underworldProgress || {};
    book.lastStar ||= hasStar(owner);
    book.deepStone ||= underworld.floor10Cleared===true || Number(underworld.highestFloor)>10;
    book.lap ||= Number(owner.atlas?.board?.lap)>0;
}

function trackingKey(value) {
    return typeof value==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) ? value : '';
}

function recorded(list,id) {
    return Array.isArray(list) && list.includes(id);
}

// A legacy save already received these two rewards on discovery. Never withdraw them.
function inherited(owner,q) {
    return (q.id==='doors' || q.id==='hive') && owner.journalEntries.includes(q.steps[0][0]);
}

export function restoreQuestBook(owner, raw) {
    const book=newQuestBook();
    const source=raw||{};
    for(const q of npcQuests) {
        if ((raw===undefined && inherited(owner,q)) || recorded(source.claimed,q.id)) book.claimed.push(q.id);
        else if(recorded(source.accepted,q.id)) book.accepted.push(q.id);
    }
    for (const id of ['lastStar','deepStone','lap']) book[id]=source[id]===true;
    restoreRecords(owner,book);
    book.tracked=trackingKey(source.tracked);
    book.resume=trackingKey(source.resume);
    owner.npcQuests=book;
}
