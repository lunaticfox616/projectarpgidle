import { storyRoll } from '../common/encounter-roll.mjs';

// A damaged optional encounter is disposable. The map, equipment and banked rewards are not.
const colors = ['physical','lightning','fire','cold','chaos'];
const elements = ['phys','fire','cold','light','chaos'];
const count = n=>Number.isInteger(n) && n>=0 && n<=3;
const list = (rows,allowed,max)=>Array.isArray(rows) && rows.length<=max && rows.every(v=>allowed.includes(v));

function boardValid(h) {
    const b=h.board;
    if (!b || !list(b.cells,[...colors,null],9) || !b.cells.some(Boolean)) return false;
    if (!list(b.links,['resonance','feed','discipline'],3)) return false;
    return knotsValid(h);
}

function knotsValid(h) {
    if (new Set(h.marks).size!==3 || h.saved+h.lost!==h.step) return false;
    if (!h.active) return !h.step;
    if (!list(h.spent,h.marks,h.step) || new Set(h.spent).size!==h.spent.length) return false;
    return list(h.colors,colors,3) && h.colors.length===h.saved;
}

function shapesValid(h) {
    if (!Array.isArray(h.casts) || h.casts.length>3 || !Array.isArray(h.known)) return false;
    if (!h.casts.every(c=>c && elements.includes(c.ele) && ['single','area','line'].includes(c.shape))) return false;
    if (h.kind==='sky') return boardValid(h);
    if (h.kind!=='birth') return h.kind==='sap';
    const valid=[2,3,4,5,6];
    return list(h.variants,valid,2) && h.variants[0]===h.variant && (!h.active || h.casts.length>0);
}

function validProgress(h,pack) {
    if (!pack || h.room!==pack.roomId || !Array.isArray(h.left) || !h.left.length) return false;
    if (h.left.length!==pack.aliveIds.length || !list(h.left,pack.aliveIds,pack.aliveIds.length)) return false;
    if (new Set(h.left).size!==h.left.length || !Array.isArray(h.marks) || h.marks.length!==3) return false;
    return pulseCounts(h);
}

function pulseCounts(h) {
    return count(h.step) && count(h.saved) && count(h.lost) && h.saved+h.lost<=3;
}

function timingValid(h) {
    if (!h.active) return true;
    if (!Array.isArray(h.spent) || h.spent.length>3) return false;
    return Number.isFinite(h.since) && Number.isFinite(h.due) && h.due>=h.since;
}

function pendingRemnant(h) { return h.paid===true && h.kind==='sky' && colors.includes(h.remnant) && Number.isFinite(h.finish); }

function restoreHuntMode(h) {
    if (!storyRoll(h)) delete h.encounterRoll;
    if (typeof h.pursuit!=='boolean') delete h.pursuit;
    if (h.pursuit && h.kind!=='birth' && ![0,1,2].includes(h.variant)) h.variant=0;
    if (!Number.isFinite(h.severed?.at)) delete h.severed;
}

export function resumeStoryHunt(env,run) {
    const h=run.storyHunt;
    if (h==null) return;
    restoreHuntMode(h);
    const pack=run.packs.find(p=>p.key===h.pack && p.stage===null);
    if (h.paid===true && !h.remnant) { delete run.storyHunt; return; }
    if (pendingRemnant(h)) return;
    if (h.paid===false && validProgress(h,pack) && shapesValid(h) && timingValid(h)) return;
    env.deps.reportWarning('Discarded invalid story encounter on load',run.zoneId);
    delete run.storyHunt;
}
