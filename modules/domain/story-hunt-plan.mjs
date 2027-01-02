import { storyFocusChance } from '../data/story-materials.mjs';
import { encounterSeed } from '../common/encounter-roll.mjs';
const types = ['sap','birth','sky'];
const storyProfiles={sap:'storySap',birth:'storyBirth',sky:'storySky'};
const secondBirths = ['overheat','dull','glutton','afterimage','backedge'];
const relationNames = ['feed','resonance','discipline'];

function emptyBoard() {return {forms:[null,null,null,'flower','fruit','flower',null,null,null],cells:[null,null,null,'physical','physical','physical',null,null,null], links:[], demo:true};}

function localLinks(groups,area) {
    const rows={};
    for (const key of relationNames) {
        rows[key]=groups[key].map(group=>group.cells||group)
            .filter(line=>line.filter(i=>area.includes(i)).length>=Math.min(3,line.length));
    }
    return rows;
}

function skyPattern(plants,center,rows) {
    const pivot=plants[center];
    if (pivot.ripe && pivot.albino) return 'white';
    if (rows.discipline.length) return 'cycle';
    const flowers=rows.resonance.some(line=>line.every(i=>plants[i]?.path==='flower' && plants[i].color==='fire'));
    if (flowers) return 'blaze';
    if (rows.feed.some(line=>frozenPair(line.map(i=>plants[i])))) return 'storm';
    const plant=pivot.ripe?pivot:plants[rows.feed[0]?.[0]];
    return plant?.ripe?plant.color:'';
}

function frozenPair(pair) {
    return pair.every(p=>p?.ripe) && pair.some(p=>p.color==='cold' && p.path==='root') &&
        pair.some(p=>p.color==='lightning' && p.path==='vine');
}

function skyWindow(sorted,box,connections,size) {
    const pivot = sorted.find(row => row.i === box.storyCenter) ||
        sorted.find(row => connections.some(group => group.includes(row.i))) || sorted[0];
    const clamp = v => Math.max(1, Math.min(size-2,v));
    const corner = (clamp(Math.floor(pivot.i/size))-1)*size + clamp(pivot.i%size)-1;
    return {center:pivot.i,area:Array.from({length:9},(_,i)=>corner+Math.floor(i/3)*size+i%3)};
}

// Snapshot the actual connections at departure. Rearranging plants cannot rewrite a hunt.
export function skyImprint(owner,stump) {
    const box=owner.stumpBox;
    if (!box?.acquired || !stump) return emptyBoard();
    const plants=box.board.map(id=>box.items.find(item=>item.id===id && item.color && !item.talisman));
    const sorted=plants.map((item,i)=>({item,i})).filter(row=>row.item)
        .sort((a,b)=>Number(!!b.item.ripe)-Number(!!a.item.ripe) || a.i-b.i);
    if (!sorted.length) return emptyBoard();
    const groups=stump.evaluate(owner).groups;
    const connections=relationNames.flatMap(key=>groups[key].map(group=>group.cells||group));
    const {area,center}=skyWindow(sorted,box,connections,Math.sqrt(box.board.length));
    const rows=localLinks(groups,area);
    const links=relationNames.filter(key=>rows[key].length);
    const pattern=skyPattern(plants,center,rows);
    return {forms:area.map(i=>plants[i]?.path||null),cells:area.map(i=>plants[i]?.color||null),links,pattern,
        focus:plants[center].color};
}

function rarePattern(board) {
    return ['white','blaze','storm','cycle'].includes(board.pattern);
}

export function mayWeave(board) {
    return !!board.pattern && (rarePattern(board) || board.links.length>0);
}

export function rescueKinds(hunt) {
    const {board}=hunt;
    const forms=board.forms || [];
    const rescued=new Set(hunt.colors);
    const slots=board.cells.map((color,i)=>rescued.has(color)?i:-1).filter(i=>i>=0);
    return {
        shades:slots.filter(i=>['flower','fruit'].includes(forms[i])).map(i=>board.cells[i]),
        ring:(board.links.length>0 && slots.some(i=>['root','vine'].includes(forms[i]))) ||
            (rarePattern(board) && rescued.has(board.focus))
    };
}

const occupied=['objectId','ambush','encounter','anchor','alert','rescue','sleep','invader','treasure','wave'];
function storyPack(pack) {
    return pack.stage === null && pack.encounterRoll===undefined && !occupied.some(key=>pack[key]) &&
        pack.waiting.length >= 3 && !pack.waiting.some(enemy => enemy.isBoss || enemy.incident);
}

function hasPlant(box) {return box.items.some(item=>item.color && box.board.includes(item.id));}

export function hasSkySeason(box) {
    return box?.acquired && (box.storyPlanted || hasPlant(box));
}

export function unlockedStoryHunts(owner) {
    const journal = owner.journalEntries || [];
    const eligible = [journal.includes('act_4'), journal.includes('act_10'),
        journal.includes('woodsman_echo') && hasSkySeason(owner.stumpBox)];
    return types.filter((kind, index) => eligible[index]);
}

function eligibleKinds(c,zone) {
    if (zone.pocket || !['act','abyss','atlasMap'].includes(zone.type)) return;
    const eligible = unlockedStoryHunts(c.owner);
    if (!eligible.length || c.deps.random() >= 0.21) return;
    return {eligible, journal:c.owner.journalEntries, focus:c.owner.craftingWorkspace?.huntFocus};
}

function choosePacks(c,rooms,eligible,preview,focus) {
    const possible=[rooms.some(row=>row.waiting.length>=4),rooms.some(row=>row.roomId!==rooms[0].roomId),true];
    const pool=types.filter((key,i)=>eligible.includes(key) && possible[i]);
    if (!pool.length || !rooms.length) return;
    const pick = rows => rows[Math.floor(c.deps.random()*rows.length)];
    const preferred = pool.length > 1 && pool.includes(focus) && c.deps.random() < storyFocusChance;
    const kind = preferred ? focus : pick(pool), record = kind === 'birth' ? rooms[0] : null;
    const candidates=rooms.filter(row=>row.roomId!==record?.roomId && (kind!=='sap' || row.waiting.length>=4));
    const pack=preview?candidates[0]:pick(candidates);
    if (!pack) return;
    return {record,kind,pack,pick};
}

function uniqueRoll(c,record,journal) {return c.deps.random()<0.1 && (!record || journal.includes('rival_masterwork'));}

function recordKey(pack) { return pack?.key; }

export function planStoryHunt(c,run,zone) {
    const unlocked=eligibleKinds(c,zone);
    if (!unlocked) return;
    placeStoryEncounter(c,run,unlocked);
}

function planAffixes(run,hunt) {
    if (hunt.unique) return;
    hunt.encounterRoll=encounterSeed(run.objects?.seed ?? hunt.lead,storyProfiles[hunt.kind]+'/'+hunt.pack);
}

export function placeStoryEncounter(c,run,unlocked) {
    const eligible=unlocked.eligible || [unlocked.kind];
    const selected=choosePacks(c,run.packs.filter(storyPack),eligible,!!unlocked.kind,unlocked.focus);
    if (!selected) return;
    const {record,kind,pack,pick}=selected, {journal}=unlocked;
    const unique=unlocked.unique ?? uniqueRoll(c,record,journal);
    const variant = record ? pick([2,3,4,5,6]) : pick([0,1,2]);
    const others = [2,3,4,5,6].filter(n => n!==variant);
    const ids = pack.waiting.map(e => e.id);
    run.storyHunt = {
        kind, variant, unique, pursuit:!!run.rooms, focused:kind===unlocked.focus, pack:pack.key, room:pack.roomId, record:recordKey(record), casts:[],
        variants:unique && record ? [variant,pick(others)] : [variant],
        known:secondBirths.map(key => journal.includes('rival_'+key)),
        board:kind==='sky' ? skyImprint(c.owner,c.deps.stumpBox) : null,
        left:ids, lead:ids[0], marks:kind==='sap' ? ids.slice(1,4) : ids.slice(0,3),
        step:0, saved:0, lost:0, paid:false, active:false
    };
    planAffixes(run,run.storyHunt);
    return run.storyHunt;
}
