// 무기 대분류 여섯 (docs/weapon-categories-20261001.md): 대검 · 한손검 · 단궁 · 오브 · 플라스크 · 향로.
// id는 주인공 그림의 무기(data/hana-weapon-combos.js weapons)와 같다. 무기 이름은 대분류의 이름(대검, 한손검, 단궁, 오브, 플라스크,
// 향로)을 따른다(2026-10-23 사용자 결정, 2026-10-26 곡도는 한손검으로, 옛 이름은 data/items.js WEAPON_BASE_LEGACY_NAMES). 직업과 묶지 않는다: 요구 능력치만 맞으면
// 어느 직업이든 끼고, 주인공 그림은 낀 무기의 대분류를 든다.
// root: 그 대분류를 든 뿌리 촉수 몬스터(assets/enemies/roots/{root}-*.png, data/bosses.js ROOT_MONSTER_VISUALS).
const WEAPON_CATEGORIES = /* @__PURE__ */ Object.freeze({
    greatsword: /* @__PURE__ */ Object.freeze({ name: '대검', root: 'greatsword' }),
    scimitar: /* @__PURE__ */ Object.freeze({ name: '한손검', root: 'curvedblade' }),
    shortbow: /* @__PURE__ */ Object.freeze({ name: '단궁', root: 'shortbow' }),
    orb: /* @__PURE__ */ Object.freeze({ name: '오브', root: 'orb' }),
    flask: /* @__PURE__ */ Object.freeze({ name: '플라스크', root: 'flask' }),
    censer: /* @__PURE__ */ Object.freeze({ name: '향로', root: 'censer' })
});

// 무기 바탕(js/state.js BASE_ITEM_DB, slot '무기') → 대분류. 새 무기 바탕은 반드시 여기에 넣는다.
// 대검: 양손 대검(예전의 창, 글레이브, 랜스, 망치 바탕 포함). 한손검(id scimitar): 한손 검(힘과 민첩). 단궁: 활.
// 바탕 승급은 같은 대분류 안에서만 한다(js/items.js getBaseUpgradeCandidates).
// 오브: 주문 무기와 소환 무기 전부(예전의 완드, 로드, 홀, 초점봉, 지팡이, 사역봉 바탕 포함).
const WEAPON_BASE_CATEGORIES = /* @__PURE__ */ Object.freeze({
    cocoon_greatsword: 'greatsword',
    cocoon_scimitar: 'scimitar',
    cocoon_shortbow: 'shortbow',
    cocoon_censer: 'censer',
    cocoon_orb: 'orb',
    cocoon_flask: 'flask',
    palm_greatsword: 'greatsword',
    palm_scimitar: 'scimitar',
    palm_shortbow: 'shortbow',
    palm_censer: 'censer',
    palm_orb: 'orb',
    palm_flask: 'flask',
    dull_greatsword: 'greatsword', iron_greatsword: 'greatsword', warden_greatsword: 'greatsword',
    executioner_blade: 'greatsword', doomcleaver_blade: 'greatsword', apocalypse_greatblade: 'greatsword',
    abyss_spear: 'greatsword', gale_fang_spear: 'greatsword', echo_lance: 'greatsword', tempest_pike: 'greatsword',
    cyclone_glaive: 'greatsword', tempestlord_lance: 'greatsword', cosmos_prism_lance: 'greatsword',
    rusted_blade: 'scimitar', hunter_axe: 'scimitar', root_blade_fang: 'scimitar', bloodletter_blade: 'scimitar', chaos_realm_fang: 'scimitar',
    crescent_scimitar: 'scimitar', blackiron_scimitar: 'scimitar', eclipse_scimitar: 'scimitar',
    hunting_shortbow: 'shortbow', windlash_bow: 'shortbow', needle_recurve: 'shortbow', stormbolt_launcher: 'shortbow', seeker_railgun: 'shortbow',
    starfall_ballista: 'shortbow', tempest_volley: 'shortbow', meteor_repeater: 'shortbow',
    apprentice_familiar_wand: 'orb', pact_familiar_wand: 'orb', nova_rod: 'orb', spirit_call_wand: 'orb', ember_wand: 'orb',
    spiritbound_wand: 'orb', rift_scepter: 'orb', gravebind_scepter: 'orb', echo_focus: 'orb', ritual_familiar_staff: 'orb',
    void_archon_staff: 'orb', abyss_chant_staff: 'orb', astral_familiar_staff: 'orb', archon_familiar_staff: 'orb', genesis_void_staff: 'orb',
    cracked_flask: 'flask', catalyst_flask: 'flask', volatile_flask: 'flask', alchemist_retort: 'flask', philosopher_flask: 'flask',
    tin_censer: 'censer', incense_censer: 'censer', ember_censer: 'censer', chapel_censer: 'censer', sunrise_censer: 'censer',
    // 수평 베이스(2026-10-09, js/state.js family): 같은 대분류의 다른 정체성.
    bigtree_maul: 'greatsword', oak_maul: 'greatsword', worldbreaker_maul: 'greatsword', fang_kris: 'scimitar', venom_kris: 'scimitar', serpent_kris: 'scimitar',
    hunting_longbow: 'shortbow', hawk_longbow: 'shortbow', skyhunter_longbow: 'shortbow', spark_rod: 'orb', storm_rod: 'orb', tempest_scepter: 'orb',
    herb_toxin_flask: 'flask', toxin_flask: 'flask', plague_flask: 'flask', coal_censer: 'censer', pyre_censer: 'censer', phoenix_censer: 'censer',
    // 향로 속성 줄(2026-11-11): 번개 바탕 체인의 12, 17과 화염, 물리, 복합 줄
    thundercloud_censer: 'censer', thunder_censer: 'censer', kindling_censer: 'censer', bonfire_censer: 'censer', beacon_censer: 'censer', stone_censer: 'censer', bronze_censer: 'censer', iron_censer: 'censer', steel_censer: 'censer', flail_censer: 'censer', bellringer_censer: 'censer', candle_censer: 'censer', chandelier_censer: 'censer', relic_censer: 'censer', rod_censer: 'censer', ironbolt_censer: 'censer', thunderiron_censer: 'censer', firebolt_censer: 'censer', firestorm_censer: 'censer', skyfire_censer: 'censer'
});

// 날이 가는 대검(2026-10-26 새 그림, 창 · 장창 · 글레이브 · 랜스 바탕): 진열대에서 1×4, 나머지 대검은 2×4.
const SLENDER_GREATSWORD_BASES = /* @__PURE__ */ Object.freeze(['gale_fang_spear', 'echo_lance', 'tempest_pike', 'cyclone_glaive', 'tempestlord_lance', 'cosmos_prism_lance']);



// 대분류에 어울리지 않는 무기 추가 옵션(js/state.js MOD_DB id): 그 대분류 무기에서는 weight배로 덜 붙는다(2026-10-07 드랍 풀 1단계,
// js/item-rolls.js getAvailableMods). 스킬은 무기를 가리지 않으므로 막지 않고 줄이기만 한다. 대분류 전용 줄은 MOD_DB weaponCategories.
const WEAPON_CATEGORY_OFF_MODS = /* @__PURE__ */ Object.freeze({
    weight: 0.25,
    byCategory: /* @__PURE__ */ Object.freeze({
        greatsword: ['projectilePctDmg', 'targetProjectile', 'projectileExtraShots', 'spellFlatDmg', 'spellFlatPct', 'spellPctDmg', 'spellLeech'],
        scimitar: ['projectilePctDmg', 'targetProjectile', 'projectileExtraShots', 'spellFlatDmg', 'spellFlatPct', 'spellPctDmg', 'spellLeech'],
        censer: ['projectilePctDmg', 'targetProjectile', 'projectileExtraShots'],
        shortbow: ['meleePctDmg', 'targetSlam', 'spellFlatDmg', 'spellFlatPct', 'spellPctDmg', 'spellLeech'],
        orb: ['meleePctDmg', 'targetSlam', 'attackPctDmg', 'leech'],
        flask: ['meleePctDmg', 'targetSlam']
    })
});
export { WEAPON_CATEGORIES, WEAPON_BASE_CATEGORIES, SLENDER_GREATSWORD_BASES, WEAPON_CATEGORY_OFF_MODS };
