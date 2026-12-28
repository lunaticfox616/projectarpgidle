// Multipliers are relative to ONE body after its map, encounter and monster modifiers.
// The stage tables still describe attacks and artwork, never extra lives for these fights.
const fights = /* @__PURE__ */ (() => {
    const three = Object.freeze([.70, .35]);
    const two = Object.freeze([.50]);
    const life = (hp, cuts) => Object.freeze({ hp, cuts });
    return Object.freeze({
        pinnacle: life(1.65, three),
        apex_gardener: life(1.85, three),
        apex_compost: life(1.95, three),
        apex_weaver: life(2.15, Object.freeze([.70, .50, .30])),
        apex_archbishop: life(1.94, three),
        apex_devourer: life(2.05, three),
        pinnacle_underking: life(1.55, two),
        pinnacle_leviathan: life(1.48, two),
        pinnacle_sky: life(1.45, two),
        cosmos_astra: life(1.60, two),
        woodsman: life(2.20, three),
        pinnacle_observer: life(2.32, three),
        league_breach: life(1.30, two),
        league_hive: life(1.35, two),
        league_treasure: life(1.40, two),
        league_meteor: life(1.32, two),
        league_ember: life(1.36, two),
        league_sap: life(1.45, two),
        league_withered: life(1.30, two),
        league_nursery: life(1.38, two),
        s6_beast_cerberus: life(1.75, three)
    });
})();

export const bossLifeIdFor = zone => zone.pocket || zone.boardBoss ? null : zone.atlasNode || zone.id;
export const bossLifeRule = id => Object.hasOwn(fights, id) ? fights[id] : null;
export const shadowMoves = /* @__PURE__ */ Object.freeze(['prune', 'rootSnare', 'verdict']);
export const beastForms = /* @__PURE__ */ Object.freeze(['cerberus-head', 'cerberus-fang', 's6_beast_cerberus']);
