// A cue follows one visible cast, including casts that miss. Per-enemy hit effects
// still carry damage and particles but must not start the same clip a second time.
const swings = new Map([
    ['내려베기', 'cleave'], ['회오리', 'whirl'], ['관통 사격', 'pierce'],
    ['공허 가르기', 'voidCut'], ['난타 눈보라', 'blizzard'], ['빙결 침식', 'freeze'],
    ['서리 파동', 'frostWave'], ['천뢰 분기', 'fork'], ['유성 낙화', 'meteor']
]);

// Time from the start of the recording to its first impact, in ms.
// A projectile is instead anchored to the release of its bowstring.
const leadMs = {cleave: 150, whirl: 75, meteor: 180};

export function swingDelay(cue, fx, now) {
    const contact = cue === 'pierce' ? fx.start + (fx.releaseDelayMs ?? 0) : fx.impactAt;
    if (!Number.isFinite(contact)) return 0;
    return Math.max(0, Math.min(500, contact - now - (leadMs[cue] ?? 0)));
}

// Match the native gem's visual stage rather than the weapon pose or number of targets.
const stages = {
    46: ['timePhase', 'clock', 'timeWarp'],
    48: ['supercooledPhase', 'wave', 'iceFlask'],
    50: ['holyMistPhase', 'mist', 'holyMist'],
    55: ['smokePhase', 'move', 'incense'],
    80: ['timeSlashPhase', 'field', 'timeSlash'],
    82: ['frozenOrbPhase', 'orb', 'absoluteZero'],
    84: ['singularityPhase', 'rift', 'singularity'],
    93: ['pendulumPhase', 'swing', 'baptism'],
    94: ['viperPhase', 'swirl', 'viper'],
    95: ['descentPhase', 'leap', 'descent'],
    96: ['pactPhase', 'pact', 'pact'],
    97: ['soulPhase', 'soul', 'spirit']
};

export function castSound(name, skill) {
    if (skill?.nativeCastId === 89) return 'bellToll'; // A separate contact event per toll.
    return stages[skill?.nativeCastId]?.[2] || swings.get(name);
}

export function nativeCastSound(event, skill, play) {
    const stage = stages[skill?.nativeCastId];
    if (!stage || event[stage[0]] !== stage[1]) return;
    const air = event.descend;
    let speed = 1;
    if (air) speed = 660 / (air.wind + air.up + air.hang + air.fall);
    else if (event.ringInterval) speed = 260 / event.ringInterval;
    else if (event.pendulumSweep) speed = 640 / event.pendulumSweep;
    else if (event.timeSpeed) speed = event.timeSpeed;
    play(stage[2], Math.min(2, Math.max(.65, speed)));
}
