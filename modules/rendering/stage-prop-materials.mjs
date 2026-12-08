// Supplied PixelLab cells in rows of eight. Each material has an intact jar, broken jar, intact crate and broken crate.
const MATERIAL_INDEX = Object.freeze({ rotten: 0, ivory: 1, drought: 2, sapwood: 3, druidic: 4,
    depleted: 5, corrupted: 6, veiled: 7, flowering: 8, convergence: 9 });
const ACT_MATERIALS = Object.freeze(Object.keys(MATERIAL_INDEX));
const PROP_INDEX = Object.freeze({ pot: 0, potBroken: 1, crate: 2, crateBroken: 3 });
const GOLD_CHEST_INDEX = Object.freeze({ chest: 40, chestOpen: 41 });

// Keep the finished content terrain's palette even when its room layout was borrowed from a story act.
const CONTENT_MATERIALS = Object.freeze({
    root: 'rotten', chaos: 'depleted', 'deep-chaos': 'veiled', 'chaos-realm': 'convergence',
    colony: 'corrupted', void: 'veiled', meteor: 'depleted', beehive: 'flowering',
    'ocean-shallow': 'ivory', ocean: 'druidic', 'ocean-lightless': 'corrupted', 'ocean-trench': 'veiled',
    sky: 'ivory', underworld: 'rotten', cosmos: 'convergence', labyrinth: 'depleted', beyond: 'convergence',
    'rift-past': 'druidic', 'rift-future': 'depleted',
    'trial-01': 'ivory', 'trial-02': 'convergence', 'trial-03': 'corrupted', 'trial-04': 'sapwood', 'trial-05': 'veiled'
});

const BIOME_MATERIALS = Object.freeze({ root: 'rotten', courtyard: 'ivory', aerial: 'drought', maze: 'sapwood',
    sanctum: 'druidic', ruins: 'depleted', trunk: 'corrupted', veil: 'veiled', canopy: 'flowering', crown: 'convergence' });

const propMaterial = (map, run) => {
    const { region, act, biome } = map ?? {};
    return CONTENT_MATERIALS[region] ?? ACT_MATERIALS[(act ?? run?.act) - 1] ?? BIOME_MATERIALS[biome] ?? 'rotten';
};

export const suppliedStagePropCell = (map, run, look) => {
    if (look.tint === 'gold' && Object.hasOwn(GOLD_CHEST_INDEX, look.name)) return GOLD_CHEST_INDEX[look.name];
    if (!Object.hasOwn(PROP_INDEX, look.name)) return null;
    return MATERIAL_INDEX[propMaterial(map, run)] * 4 + PROP_INDEX[look.name];
};
