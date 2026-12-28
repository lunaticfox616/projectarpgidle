  const VERSION = "gothic-pixel-20261208-1";
  const SHEET_PATH = "assets/enemies/gothic-pixel/";
  const MANIFEST_ACTORS = {
    "guardian-trunk":{"w":89,"h":68,"feet":[40,65],"width":76,"height":62,"stride":50,"dotScale":2.9091},
    "guardian-garden":{"w":83,"h":61,"feet":[38,58],"width":74,"height":59,"stride":47,"dotScale":2.9492},
    "league_breach":{"w":79,"h":72,"feet":[40,70],"width":65,"height":63,"stride":44,"dotScale":2.9714},
    "league_treasure":{"w":78,"h":81,"feet":[40,79],"width":72,"height":55,"stride":44,"dotScale":2.962},
    "league_ember":{"w":84,"h":71,"feet":[40,68],"width":72,"height":66,"stride":52,"dotScale":2.9275},
    "league_sap":{"w":89,"h":66,"feet":[46,61],"width":85,"height":60,"stride":48,"dotScale":2.9688},
    "league_withered":{"w":60,"h":67,"feet":[28,65],"width":55,"height":63,"stride":37,"dotScale":2.9231},
    "breach-venom":{"w":60,"h":39,"feet":[28,36],"width":50,"height":35,"stride":27,"dotScale":2.8919},
    "famine_beast":{"w":80,"h":50,"feet":[41,47],"width":70,"height":47,"stride":48,"dotScale":2.9792},
    "league_nursery":{"w":84,"h":65,"feet":[43,63],"width":70,"height":53,"stride":48,"dotScale":2.9365},
    "league_nursery-stage2":{"w":77,"h":62,"feet":[37,60],"width":68,"height":58,"stride":46,"dotScale":2.9667},
    "underworld-hound":{"w":53,"h":30,"feet":[28,28],"width":47,"height":29,"stride":31,"dotScale":2.9643},
    "sky-griffin":{"w":70,"h":41,"feet":[35,38],"width":64,"height":38,"stride":43,"dotScale":4.2564},
    "s6_beast_cerberus":{"w":234,"h":145,"feet":[129,142],"width":197,"height":140,"stride":138,"dotScale":1,"keepOrig":true},
    "guardian-roots":{"w":73,"h":49,"feet":[35,47],"width":64,"height":44,"stride":43,"dotScale":2.7234},
    "planet-45":{"w":71,"h":60,"feet":[37,57],"width":69,"height":53,"stride":47,"dotScale":2.931},
    "planet-46":{"w":83,"h":50,"feet":[45,48],"width":73,"height":48,"stride":49,"dotScale":2.9583},
    "atlas-roots-3":{"w":70,"h":46,"feet":[33,44],"width":63,"height":44,"stride":43,"dotScale":2.8864},
    "atlas-trunk-0":{"w":114,"h":51,"feet":[55,48],"width":109,"height":44,"stride":75,"dotScale":2.6327},
    "apex_compost":{"w":95,"h":77,"feet":[49,75],"width":75,"height":44,"stride":51,"dotScale":2.784},
    "apex_devourer":{"w":76,"h":56,"feet":[33,54],"width":64,"height":46,"stride":43,"dotScale":2.963},
    "apex_compost-stage3":{"w":116,"h":86,"feet":[60,84],"width":97,"height":67,"stride":66,"dotScale":2.9405},
    "apex_devourer-stage1":{"w":76,"h":56,"feet":[33,54],"width":64,"height":46,"stride":43,"dotScale":2.963},
    "apex_devourer-stage3":{"w":120,"h":89,"feet":[61,86],"width":101,"height":74,"stride":69,"dotScale":2.931},
    "sky-imp":{"w":41,"h":34,"feet":[21,39],"width":31,"height":38,"stride":20,"dotScale":2.9062},
    "ocean-oracle":{"w":48,"h":39,"feet":[25,40],"width":33,"height":38,"stride":21,"dotScale":3.6486},
    "atlas-roots-6":{"w":72,"h":57,"feet":[38,55],"width":63,"height":50,"stride":43,"dotScale":2.9091},
    "atlas-trunk-6":{"w":102,"h":55,"feet":[45,53],"width":55,"height":53,"stride":37,"dotScale":2.9434},
    "underworld-beetle":{"w":46,"h":25,"feet":[22,23],"width":39,"height":22,"stride":26,"dotScale":3},
    "cosmos-star":{"w":39,"h":32,"feet":[22,36],"width":32,"height":34,"stride":21,"dotScale":2.9},
    "cosmos-ooze":{"w":48,"h":31,"feet":[31,32],"width":36,"height":29,"stride":24,"dotScale":2.8621},
    "cosmos-sentinel":{"w":33,"h":33,"feet":[17,39],"width":29,"height":38,"stride":19,"dotScale":3.5161},
    "ocean-angler":{"w":50,"h":34,"feet":[28,40],"width":44,"height":38,"stride":30,"dotScale":3.0313},
    "ocean-crab":{"w":50,"h":35,"feet":[22,33],"width":43,"height":23,"stride":29,"dotScale":2.9394},
    "ocean-shell":{"w":46,"h":24,"feet":[24,22],"width":43,"height":22,"stride":29,"dotScale":2.8182},
    "ocean-leviathan":{"w":109,"h":77,"feet":[50,72],"width":95,"height":63,"stride":65,"dotScale":2.92},
    "sky-roc":{"w":41,"h":37,"feet":[22,39],"width":36,"height":38,"stride":24,"dotScale":3.4857},
    "sky-harpy":{"w":42,"h":40,"feet":[18,44],"width":29,"height":38,"stride":19,"dotScale":3.2105},
    "cosmos_astra":{"w":74,"h":65,"feet":[38,73],"width":67,"height":63,"stride":46,"dotScale":2.9524},
    "pinnacle_leviathan":{"w":72,"h":60,"feet":[34,65],"width":61,"height":60,"stride":41,"dotScale":2.9483},
    "guardian-canopy":{"w":68,"h":59,"feet":[36,65],"width":54,"height":62,"stride":36,"dotScale":2.9298},
    "guardian-sanctum":{"w":74,"h":53,"feet":[40,58],"width":64,"height":54,"stride":44,"dotScale":2.9216},
    "planet-47":{"w":80,"h":50,"feet":[40,55],"width":72,"height":51,"stride":49,"dotScale":2.9792},
    "meteor-heart":{"w":56,"h":52,"feet":[28,56],"width":47,"height":53,"stride":31,"dotScale":2.96},
    "atlas-roots-1":{"w":125,"h":57,"feet":[59,54],"width":104,"height":44,"stride":71,"dotScale":2.3636},
    "atlas-roots-7":{"w":75,"h":57,"feet":[37,54],"width":71,"height":46,"stride":48,"dotScale":2.9455},
    "atlas-trunk-4":{"w":81,"h":50,"feet":[39,47],"width":74,"height":46,"stride":50,"dotScale":2.9167},
    "atlas-trunk-7":{"w":66,"h":60,"feet":[32,64],"width":55,"height":63,"stride":37,"dotScale":2.931},
    "atlas-canopy-0":{"w":66,"h":53,"feet":[32,59],"width":56,"height":59,"stride":38,"dotScale":2.902},
    "atlas-canopy-4":{"w":77,"h":64,"feet":[40,67],"width":61,"height":53,"stride":41,"dotScale":2.9032},
    "atlas-canopy-7":{"w":97,"h":64,"feet":[47,66],"width":53,"height":66,"stride":36,"dotScale":2.9032},
    "atlas-sanctum-7":{"w":77,"h":70,"feet":[42,73],"width":63,"height":67,"stride":43,"dotScale":2.9559},
    "apex_devourer-stage2":{"w":104,"h":71,"feet":[47,69],"width":87,"height":60,"stride":60,"dotScale":2.971},
    "league_meteor":{"w":56,"h":52,"feet":[28,61],"width":47,"height":58,"stride":31,"dotScale":2.96},
    "league_meteor-stage2":{"w":64,"h":62,"feet":[35,71],"width":57,"height":66,"stride":39,"dotScale":2.9167},
    "atlas-sanctum-0":{"w":76,"h":66,"feet":[32,64],"width":60,"height":58,"stride":40,"dotScale":2.9219},
    "atlas-garden-7":{"w":84,"h":64,"feet":[43,60],"width":74,"height":56,"stride":50,"dotScale":2.9516},
    "apex_gardener":{"w":59,"h":54,"feet":[28,52],"width":46,"height":48,"stride":31,"dotScale":4.1192},
    "apex_weaver":{"w":58,"h":50,"feet":[27,52],"width":50,"height":50,"stride":34,"dotScale":3.55},
    "apex_archbishop":{"w":46,"h":55,"feet":[29,56],"width":41,"height":55,"stride":27,"dotScale":4.0943},
    "woodsman":{"w":78,"h":72,"feet":[37,67],"width":62,"height":51,"stride":45,"dotScale":2.9714},
    "woodsman_echo":{"w":74,"h":64,"feet":[35,66],"width":58,"height":58,"stride":39,"dotScale":2.9194},
    "s2_boss_flame":{"w":79,"h":62,"feet":[34,60],"width":62,"height":58,"stride":46,"dotScale":3.3925,"death":{"w":82,"h":57,"feet":[41,55]}},
    "s2_boss_frost":{"w":62,"h":62,"feet":[37,63],"width":56,"height":61,"stride":38,"dotScale":3.8133},
    "s2_boss_storm":{"w":76,"h":60,"feet":[28,58],"width":62,"height":58,"stride":47,"dotScale":3.5172,"death":{"w":73,"h":57,"feet":[29,55]}},
    "rival_overheat":{"w":65,"h":47,"feet":[32,45],"width":48,"height":45,"stride":36,"dotScale":3.6667},
    "rival_dull":{"w":76,"h":63,"feet":[39,57],"width":63,"height":44,"stride":35,"dotScale":3.9934},
    "rival_glutton":{"w":67,"h":59,"feet":[31,55],"width":50,"height":46,"stride":37,"dotScale":3.5579},
    "rival_afterimage":{"w":72,"h":52,"feet":[34,53],"width":39,"height":53,"stride":26,"dotScale":4.144},
    "rival_backedge":{"w":63,"h":57,"feet":[31,55],"width":49,"height":50,"stride":41,"dotScale":3.3245},
    "rival_masterwork":{"w":71,"h":62,"feet":[34,60],"width":59,"height":53,"stride":42,"dotScale":3.19},
    "pinnacle_observer":{"w":192,"h":159,"feet":[99,167],"width":147,"height":162,"stride":103,"dotScale":1,"keepOrig":true},
    "trial_1":{"w":79,"h":61,"feet":[40,58],"width":66,"height":49,"stride":45,"dotScale":2.9492},
    "trial_2":{"w":73,"h":70,"feet":[37,67],"width":68,"height":54,"stride":46,"dotScale":2.9559},
    "trial_3":{"w":69,"h":57,"feet":[33,54],"width":58,"height":48,"stride":39,"dotScale":2.8909},
    "trial_4":{"w":65,"h":62,"feet":[32,63],"width":54,"height":59,"stride":36,"dotScale":2.95},
    "trial_5":{"w":72,"h":56,"feet":[37,53],"width":64,"height":46,"stride":44,"dotScale":2.9444},
    "labyrinth_guardian":{"w":90,"h":76,"feet":[46,73],"width":85,"height":53,"stride":58,"dotScale":2.9189},
    "time_rift_guardian":{"w":99,"h":71,"feet":[41,69],"width":74,"height":64,"stride":50,"dotScale":2.9565},
    "grand_breach_guardian":{"w":96,"h":60,"feet":[40,56],"width":54,"height":49,"stride":36,"dotScale":2.9483},
    "realm_underking":{"w":77,"h":61,"feet":[38,58],"width":65,"height":48,"stride":44,"dotScale":2.8983},
    "pinnacle_underking":{"w":78,"h":70,"feet":[38,65],"width":68,"height":57,"stride":46,"dotScale":2.9853},
    "realm_colossus":{"w":76,"h":66,"feet":[37,64],"width":60,"height":56,"stride":41,"dotScale":2.9531},
    "realm_titan":{"w":86,"h":69,"feet":[46,67],"width":69,"height":51,"stride":47,"dotScale":2.9254},
    "pinnacle_sky":{"w":85,"h":75,"feet":[43,75],"width":68,"height":64,"stride":46,"dotScale":2.9315},
    "atlas-roots-8":{"w":79,"h":52,"feet":[34,48],"width":61,"height":48,"stride":41,"dotScale":2.92},
    "atlas-trunk-8":{"w":75,"h":71,"feet":[43,69],"width":64,"height":56,"stride":43,"dotScale":2.913},
    "atlas-canopy-8":{"w":73,"h":60,"feet":[38,61],"width":57,"height":62,"stride":38,"dotScale":2.9483},
    "atlas-garden-8":{"w":84,"h":72,"feet":[44,70],"width":76,"height":59,"stride":51,"dotScale":2.9714},
    "atlas-sanctum-8":{"w":74,"h":59,"feet":[37,56],"width":70,"height":46,"stride":48,"dotScale":2.9474},
    "atlas_pinnacle":{"w":64,"h":63,"feet":[36,65],"width":48,"height":64,"stride":32,"dotScale":2.9344},
    "underworld-obsidian-centipede":{"w":59,"h":30,"feet":[29,28],"width":49,"height":24,"stride":33,"dotScale":2.9286},
    "colony-borer-grub":{"w":58,"h":28,"feet":[29,26],"width":49,"height":22,"stride":33,"dotScale":2.7308},
    "colony-carapace-beetle":{"w":61,"h":42,"feet":[31,39],"width":56,"height":32,"stride":38,"dotScale":2.95},
    "atlas-garden-1":{"w":93,"h":63,"feet":[43,60],"width":80,"height":60,"stride":54,"dotScale":2.9508},
    "atlas-garden-2":{"w":61,"h":63,"feet":[27,61],"width":52,"height":62,"stride":35,"dotScale":2.9672},
    "atlas-sanctum-5":{"w":61,"h":69,"feet":[29,67],"width":57,"height":67,"stride":38,"dotScale":2.9701},
    "atlas-sanctum-4":{"w":86,"h":79,"feet":[36,76],"width":60,"height":60,"stride":40,"dotScale":2.974},
    "colony-boss":{"w":109,"h":71,"feet":[55,68],"width":100,"height":54,"stride":69,"dotScale":2.913},
    "rift-oath-warden":{"w":52,"h":51,"feet":[22,49],"width":36,"height":38,"stride":24,"dotScale":3},
    "rift-ashen-hound":{"w":58,"h":30,"feet":[27,28],"width":50,"height":29,"stride":33,"dotScale":2.9643},
    "rift-seed-lantern":{"w":27,"h":30,"feet":[13,27],"width":21,"height":28,"stride":14,"dotScale":2.8929},
    "rift-archive-moth":{"w":44,"h":43,"feet":[21,41],"width":40,"height":37,"stride":27,"dotScale":2.9268},
    "breach-scout":{"w":45,"h":29,"feet":[22,27],"width":42,"height":25,"stride":28,"dotScale":2.963},
    "breach-reflux":{"w":41,"h":37,"feet":[16,35],"width":37,"height":36,"stride":24,"dotScale":3},
    "breach-veil":{"w":35,"h":38,"feet":[12,38],"width":27,"height":38,"stride":18,"dotScale":3.7222},
    "root-grinder":{"w":95,"h":65,"feet":[25,63],"width":69,"height":63,"stride":50,"dotScale":2.9524},
    "atlas-trunk-5":{"w":67,"h":60,"feet":[29,58],"width":52,"height":57,"stride":43,"dotScale":2.931},
    "atlas-canopy-6":{"w":46,"h":52,"feet":[20,50],"width":40,"height":50,"stride":39,"dotScale":2.92},
    "atlas-roots-0":{"w":75,"h":46,"feet":[38,44],"width":64,"height":44,"stride":34,"dotScale":2.75},
    "atlas-roots-2":{"w":52,"h":50,"feet":[27,48],"width":58,"height":48,"stride":38,"dotScale":2.9375},
    "atlas-roots-4":{"w":73,"h":47,"feet":[35,45],"width":75,"height":44,"stride":34,"dotScale":2.8},
    "atlas-roots-5":{"w":49,"h":51,"feet":[20,49],"width":65,"height":48,"stride":37,"dotScale":2.9388},
    "atlas-trunk-1":{"w":53,"h":53,"feet":[28,55],"width":50,"height":50,"stride":34,"dotScale":3.5059},
    "atlas-trunk-2":{"w":79,"h":62,"feet":[40,60],"width":86,"height":53,"stride":42,"dotScale":2.9333},
    "atlas-trunk-3":{"w":49,"h":60,"feet":[19,58],"width":61,"height":56,"stride":44,"dotScale":2.9655},
    "atlas-canopy-1":{"w":75,"h":58,"feet":[42,56],"width":91,"height":54,"stride":42,"dotScale":2.9643},
    "atlas-canopy-2":{"w":67,"h":62,"feet":[33,64],"width":54,"height":59,"stride":36,"dotScale":2.9667},
    "atlas-canopy-3":{"w":64,"h":60,"feet":[36,62],"width":57,"height":58,"stride":38,"dotScale":2.9483},
    "atlas-canopy-5":{"w":61,"h":53,"feet":[27,51],"width":69,"height":51,"stride":40,"dotScale":2.9608},
    "atlas-garden-0":{"w":51,"h":50,"feet":[19,48],"width":46,"height":48,"stride":37,"dotScale":4.0833},
    "atlas-garden-3":{"w":58,"h":63,"feet":[28,61],"width":62,"height":58,"stride":45,"dotScale":3.3934},
    "atlas-garden-4":{"w":76,"h":52,"feet":[40,50],"width":66,"height":49,"stride":38,"dotScale":2.98},
    "atlas-garden-5":{"w":76,"h":48,"feet":[38,46],"width":64,"height":46,"stride":35,"dotScale":2.9783},
    "atlas-garden-6":{"w":52,"h":60,"feet":[27,62],"width":52,"height":57,"stride":35,"dotScale":2.931},
    "atlas-sanctum-1":{"w":70,"h":64,"feet":[32,66],"width":56,"height":61,"stride":38,"dotScale":3.8371},
    "atlas-sanctum-2":{"w":52,"h":58,"feet":[24,60],"width":41,"height":55,"stride":28,"dotScale":4.1},
    "atlas-sanctum-3":{"w":81,"h":67,"feet":[31,65],"width":75,"height":64,"stride":50,"dotScale":2.9538},
    "atlas-sanctum-6":{"w":87,"h":57,"feet":[50,55],"width":68,"height":54,"stride":42,"dotScale":2.9455}
  };


// Both modes use the same painted bosses. Only the six ancients change sheet geometry.
// Keep the original animation clocks, impact frame and combat data.
const ANCIENT_POSES = {
  apex_archbishop: { width: 76, height: 82, gait: 'legs', idleMs: [450, 220, 240, 320, 260, 220] },
  apex_devourer: { width: 58, height: 82, gait: 'legs', idleMs: [340, 160, 180, 220, 150, 230] },
  pinnacle_underking: { width: 51, height: 82, gait: 'legs', idleMs: [480, 220, 320, 370, 260, 260] },
  pinnacle_leviathan: { width: 98, height: 60, gait: 'swim', idleMs: [210, 180, 210, 220, 180, 200] },
  pinnacle_sky: { width: 72, height: 82, gait: 'legs', idleMs: [340, 160, 220, 290, 190, 160] },
  cosmos_astra: { width: 55, height: 82, gait: 'float', idleMs: [280, 200, 240, 340, 210, 230] }
};
const PAINTED_BOSSES = [
  ...Object.keys(ANCIENT_POSES), 'apex_weaver', 'apex_gardener', 'apex_compost', 'apex_compost-stage3',
  'pinnacle_observer', 'atlas_pinnacle', 'league_breach', 'league_treasure', 'league_ember', 'league_sap',
  'league_withered', 'league_nursery', 'league_nursery-stage2', 'league_meteor', 'league_meteor-stage2',
  'league_hive-stage2', 's6_beast_cerberus'
];

function paintedBoss(orig) {
  const id = orig.id;
  const art = { ...orig, sheetPath: 'assets/enemies/atlas-pixel/', version: 'atlas-ink-1' };
  const pose = ANCIENT_POSES[id];
  if (!pose) return Object.freeze(art);
  const meta = MANIFEST_ACTORS[id];
  return Object.freeze({
    ...art, ...pose, w: 144, h: 112, feet: Object.freeze([72, 100]),
    version: 'atlas-ink-2', still: false, idleCols: pose.idleMs.length, idleMs: Object.freeze(pose.idleMs),
    dotScale: meta.height * meta.dotScale / pose.height
  });
}

export function stageArtRoster(origRoster, simplified) {
  const nextActors = { ...origRoster.actors };

  for (const [id, meta] of Object.entries(simplified ? MANIFEST_ACTORS : {})) {
    const orig = nextActors[id];
    if (!orig) continue;

    nextActors[id] = Object.freeze({
      ...orig,
      w: meta.w,
      h: meta.h,
      feet: Object.freeze([meta.feet[0], meta.feet[1]]),
      width: meta.width,
      height: meta.height,
      stride: meta.stride,
      dotScale: meta.dotScale,
      sheetPath: SHEET_PATH,
      version: VERSION,
      death: (orig.death && meta.death)
        ? Object.freeze({
            ...orig.death,
            w: meta.death.w,
            h: meta.death.h,
            feet: Object.freeze([meta.death.feet[0], meta.death.feet[1]])
          })
        : orig.death
    });

  }

  for (const id of PAINTED_BOSSES) {
    if (origRoster.actors[id]) nextActors[id] = paintedBoss(origRoster.actors[id]);
  }
  return Object.freeze({ ...origRoster, actors: Object.freeze(nextActors) });
}
