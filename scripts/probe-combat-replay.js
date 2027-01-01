// Run with npm run probe -- --save <fixture> --size 390x844 --script scripts/probe-combat-replay.js
// Run within one browser task so the real game cannot advance between the two snapshots.
const api = window.GameModules.combat.replay;
const live = () => JSON.stringify([game, captureCombatRuntime(), localStorage.getItem(LOCAL_SAVE_KEY)]);
const before = live(), random = Math.random;
const recording = api.capture(60000, 17);
const input = JSON.stringify(recording);
const whole = api.play(recording);
const session = api.start(recording);
let steps = 0, pending;
do {
    pending = api.step(session);
    steps++;
    if (Math.random !== random) throw new Error('Replay leaked its random stream');
} while (pending);
const result = api.finish(session);
function differences(a, b, path, out) {
    if (a === b || out.length >= 10) return;
    if (a && b && typeof a === 'object' && typeof b === 'object') {
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
            differences(a[key], b[key], path + '.' + key, out);
        }
    } else out.push(path);
}
const changes = [];
differences(whole, result, 'result', changes);
differences(JSON.parse(before), JSON.parse(live()), 'live', changes);
if (changes.length || input !== JSON.stringify(recording) || result.steps !== steps) {
    throw new Error('Divergent replay ' + JSON.stringify({changes, inputChanged: input !== JSON.stringify(recording), steps, actual: result.steps}));
}
return { steps, kills: result.metrics.kills, deaths: result.metrics.deaths, elapsedMs: result.processedMs,
    splitSkills: !!result.runtime.splitSkills, liveUnchanged: live() === before, sameResult: true };
