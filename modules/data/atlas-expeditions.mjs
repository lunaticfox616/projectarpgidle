// Each battle room has a total population, a second wave and a response to a kill.
// No interaction timer. The reserve is part of the original population and pays only once.
export const atlasExpeditions = /* @__PURE__ */ Object.freeze({
    convergence: [[3,0,'flare'], [4,2,'fracture']],
    hive: [[4,2,'swarm'], [6,4,'swarm']],
    meteor: [[3,0,'fracture'], [4,1,'flare']],
    breach: [[4,1,'siphon'], [5,2,'rush']],
    underworld: [[5,2,'vein']],
    ocean: [[3,0,'ebb'], [5,2,'ebb'], [3,1,'rush']],
    colony: [[4,0,'rally'], [6,3,'rally']],
    labyrinth: [[3,1,'rush'], [4,2,'fracture'], [3,0,'drain']],
    sky: [[3,1,'swarm'], [4,0,'rush']],
    cosmos: [[4,0,'flare'], [4,2,'fracture']],
    timerift: [[2,0,'reverse'], [3,1,'rush'], [4,2,'reverse']],
    trials: [[3,0,'flare'], [4,2,'rally']],
    fossil: [[3,1,'fracture'], [4,0,'fracture']],
    memoryDungeon: [[4,2,'drain'], [4,2,'rush']],
    ringRoute: [[3,0,'regrow'], [5,2,'regrow']],
    fishing: [[3,1,'ebb'], [5,3,'swarm']],
    duel: [[1,0,'rally']],
    battleTrials: [[3,0,'rally'], [3,1,'fracture'], [4,2,'rally']],
    chaosRealm: [[4,1,'drain'], [4,2,'flare']],
    beyond: [[3,0,'rush'], [5,2,'fracture']],
    deepChaos: [[5,2,'drain'], [4,1,'drain']],
    emberField: [[5,2,'flare']],
    sapWound: [[5,0,'drain'], [5,3,'regrow']],
    nursery: [[3,0,'regrow'], [5,2,'swarm']],
    witheredGarden: [[4,1,'fracture'], [4,2,'regrow']]
});

// Two regional attack families. The prefix picks the aggressive or defensive signature.
export const expeditionSignatures = /* @__PURE__ */ Object.freeze({
    hive:['sting','swarm'], meteor:['starfall','cinderRain'], breach:['rift','gnaw'],
    underworld:['vault','amberSeal'], ocean:['ashTide','tendril'], colony:['swarm','saplingRush'],
    labyrinth:['weave','rootSnare'], sky:['hymn','verdict'], cosmos:['memory','starfall'],
    timerift:['echo','memory'], trials:['verdict','pyre'], fossil:['amberSeal','thornLash'],
    memoryDungeon:['memory','echo'], ringRoute:['rootSnare','tendril'], fishing:['tendril','gnaw'],
    duel:['verdict','prune'], battleTrials:['vault','verdict'], chaosRealm:['rift','hunger'],
    beyond:['echo','rift'], deepChaos:['hunger','gnaw'], emberField:['pyre','cinderRain'],
    sapWound:['decay','sapBurst'], nursery:['graft','saplingRush'], witheredGarden:['witherBloom','thornLash']
});

export const triadBodies = /* @__PURE__ */ Object.freeze({
    solar: ['태양의 수호자','atlas-canopy-8','blackSun'],
    lunar: ['달의 수호자','cosmos-sentinel','starfall'],
    interior: ['세계수의 수호자','atlas-trunk-1','rootSnare']
});
