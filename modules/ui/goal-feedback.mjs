// Compare the last presented snapshot with actual progress, not a rounded bar,
// a change of selection or an offer accepted after the work was already done.
function newReport(before,after) {
    if (before.stage==='active' && after.stage==='report' && before.requestId===after.requestId) return after;
    return after.options?.find(row=>row.stage==='report' &&
        before.options?.some(old=>old.requestId===row.requestId && old.stage==='active'));
}

function cosmosAdvanced(old,next) {
    if (!next?.stage || old.stage===next.stage) return false;
    if (!old.stage) return next.stage!=='unlock-0';
    return /^(entry|stabilize|boss)-/.test(old.stage) && next.stage!=='unlock-0';
}

function journeyCompleted(old,after,game) {
    switch (old.track) {
        case 'story-progress': return game.maxZoneId>old.frontier;
        case 'pinnacle': return game.clearedRootBosses.includes(old.stage);
        case 'first-weapon-equip': return game.equipment['무기']?.id===old.weaponId;
        case 'unlock': return game.contentProgression?.unlocked?.length>old.unlockCount;
        default: return advancedTrack(old,after);
    }
}

function advancedTrack(old,after) {
    const next=after.options?.find(row=>row.track===old.track);
    if (!next) return false;
    switch (old.track) {
        case 'loop-requirement': return old.id!==next.id && next.id==='loop-requirement-met';
        case 'endless-chaos-record': return next.current>=old.target;
        case 'cosmos': return cosmosAdvanced(old,next);
        default: return false;
    }
}

function gleam(element) {
    element?.animate?.([
        {filter:'brightness(1)'},
        {filter:'brightness(1.32) drop-shadow(0 0 4px var(--px-gold-bright))',offset:.28},
        {filter:'brightness(1)'}
    ],{duration:670,easing:'ease-out'});
}

function lightGoal(doc,drawer,key,goal) {
    if (!doc.defaultView || doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const menu=doc.getElementById('ui-goal-menu');
    if (!drawer.classList.contains('expanded')) return gleam(doc.getElementById('btn-combat-goal-toggle'));
    if (!menu.hidden) {
        const page=key.startsWith('quest-') ? 'quests' : 'journey';
        return gleam(menu.querySelector(`[data-goal-page="${page}"]`));
    }
    if (key!==goal.track) {
        const index=goal.notices.findIndex(row=>row.track===key);
        return gleam(drawer.querySelectorAll('.ui-goal-notice-action')[index] || doc.getElementById('ui-goal-emblem'));
    }
    lightMeter(doc);
}

function lightMeter(doc) {
    const bar=doc.getElementById('ui-goal-bar');
    gleam(doc.getElementById('ui-goal-emblem'));
    if (!bar || bar.style.display==='none') return;
    gleam(bar);
    bar.querySelector('.goal-sheen').animate?.([
        {transform:'translateX(-110%)'}, {transform:'translateX(320%)'}
    ],{duration:500,delay:90,easing:'ease-out'});
}

export function signalGoalCompletion(runtime,drawer,before,after) {
    if (!before || before.season!==after.season) return;
    const {game,document:doc}=runtime.deps;
    if (game.isBackgroundCalculation || doc.hidden) return;
    const report=newReport(before,after);
    if (!report && !journeyCompleted(before,after,game)) return;
    runtime.deps.playUiFeedbackSound('goalComplete');
    lightGoal(doc,drawer,report?.track || before.track,after);
}
