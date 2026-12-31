import { seasonTools } from './season-forge.mjs';
import { storyKeepsakes } from './story-materials.mjs';
import { sacredFinds } from './sacred-relics.mjs';
import { incidentEquipment } from './incident-equipment.mjs';
import { gearReactions } from './gear-reactions.mjs';
// 처치 한 번의 장비 기대 개수(몬스터 등급별 기본값). 지역 · 아틀라스 수량 · 특성 배율이 곱해지고(js/loot.js getEquipmentDropChances),
// 1을 넘으면 정수 부분은 확정, 소수 부분은 확률로 한 개 더 떨어진다(2026-10-05 사용자 결정, rollEquipmentDrop).
// 떨어진 장비마다 희귀도는 EQUIPMENT_DROP_RARITY_THRESHOLDS(등급별) × 아틀라스 희귀도로 따로 정한다.
const EQUIPMENT_BASE_DROP_CHANCES = Object.freeze({
    regular: 0.00765,
    elite: 0.034,
    boss: 0.13175
});
const BASIC_CURRENCY_DROP_CHANCES = Object.freeze({
    regular: { mixed: 0.00765 },
    elite: { mixed: 0.068, sapBud: 0.0068, formlessDew: 0.01275 },
    boss: { magicBud: 0.204, formlessDew: 0.1275, sapBud: 0.034 }
});
const LABYRINTH_FOSSIL_DROP_RATE_MULTIPLIER = 0.75;
// 미궁 깊은 층(2026-10-09, 루프 50 이후 레벨 디자인): 원시와 고대 화석 확률은 115층에서 상한에 닿는다. 그 아래로는 층마다 심연 화석
// 확률이 abyssalPerFloor씩 더 붙는다(215층에서 2배, 315층에서 3배, js/loot.js getLabyrinthFossilDropChances).
const LABYRINTH_DEEP_FOSSIL = Object.freeze({ fromFloor: 115, abyssalPerFloor: 0.01 });

const UNDERWORLD_ORE_DROP_CHANCES = Object.freeze({ copper: 0.0032, silver: 0.0018, gold: 0.0009 });

const EQUIPMENT_DROUGHT_RULES = Object.freeze({ threshold: 160, credit: { regular: 1, elite: 4, boss: 16 } });
const EQUIPMENT_DROP_RARITY_THRESHOLDS = Object.freeze({
    regular: { unique: 0.006, rare: 0.09, magic: 0.30 },
    elite: { unique: 0.02, rare: 0.24, magic: 0.62 },
    boss: { unique: 0.04, rare: 0.36, magic: 0.80 }
});

// 장비 드랍 변형(2026-10-05 사용자 요청, js/loot.js equipmentDropVariants): 고유가 아닌 장비 한 개가 떨어질 때 한 번 추첨한다.
// duplicate: 똑같은 장비가 한 개 더. bundle: 같은 베이스 · 같은 희귀도 장비가 extra개 더(옵션은 따로). corrupted: 타락(제작 불가) 대신
// 추가 옵션 값 × boost(장비의 옵션 티어 상한 안에서) — 오를 줄이 있는 마법 · 희귀만. odds는 앞에서부터 누적한 한 번의 추첨, fromLoop 전에는 나오지 않는다.
// 수치는 초기 가설이며 드롭 경제 플레이테스트 대상이다.
const EQUIPMENT_DROP_VARIANTS = Object.freeze({
    fromLoop: 2,
    odds: Object.freeze([['corrupted', 0.03], ['bundle', 0.02], ['duplicate', 0.012]]),
    bundle: Object.freeze({ min: 2, max: 3 }),
    corruptedBoost: 1.15
});

// 잿불가지(타락) 제작 결과(2026-10-05 사용자 요청, js/item-rolls.js corruptCraftedItem): [결과, 비중]에서 한 번 고른다.
// socket: 타락 소켓을 하나 연다(어느 부위나 장비당 1개). 장신구가 아닌 부위에는 이것이 유일한 소켓이고, 주얼을 해금한 뒤에만
// 나온다(2026-10-07 사용자 요청, js/equipment-sockets.js).
// 그 장비에 쓸 수 없는 결과(넣을 옵션 없음 · 품질 상한 · 바꿀 줄 없음 · 타락 소켓이 이미 있음 · 주얼 미해금)는 빼고 남은 비중으로 나눈다.
// quality: min~max%를 더하고 cap%에서 멈춘다(타락 장비는 품질을 cap%까지 반영). 수치는 초기 가설이다.
const TAINTED_CRAFT_OUTCOMES = Object.freeze({
    weights: Object.freeze([['addMod', 25], ['quality', 20], ['rerollMod', 20], ['socket', 15], ['nothing', 20]]),
    quality: Object.freeze({ min: 6, max: 10, cap: 30 })
});

// 공허 소켓이 뚫린 채 떨어지는 장신구(반지, 목걸이, 허리띠, 고유 제외)의 비율. 주얼을 해금한 뒤에만 굴린다(2026-10-07 사용자 요청:
// 장신구에는 늘 뚫려 있던 소켓을 드물게, 나머지는 공허의 끌로). js/equipment-sockets.js rollDropSocket.
const SOCKETED_ACCESSORY_DROP_CHANCE = 0.05;

// 장비 베이스 드랍 가중치(2026-10-07 드랍 풀 1단계, js/item-rolls.js getBaseDropWeight). 드랍 티어보다 windowTiers 단계 넘게 낮은
// 일반 베이스는 belowWindow, 승급 체인 맨 위(6단계 체인의 6단계 또는 20단계)는 chainTop, 둘 다면 곱한다. 나머지는 1.
// 콘텐츠 전용 · 계 전용 베이스(dropOnly, realmBase)는 창을 쓰지 않고, 20단계 이상만 contentTop(예전 그대로).
// 수평 베이스(2026-10-09, js/state.js family)는 horizontal배로 덜 나온다. 장신구는 베이스가 적어 따로 낮게 둔다(아니면 높은 등급
// 목걸이 드랍의 절반 넘게 수평 베이스가 되어 룬 레벨 목걸이가 드물어진다). 측정: 부위별 희귀 드랍의 약 10~25%.
const BASE_DROP_WEIGHTS = Object.freeze({ windowTiers: 4, belowWindow: 0.15, chainTop: 0.25, contentTop: 0.04,
    horizontal: Object.freeze({ default: 0.6, 목걸이: 0.3, 반지: 0.45, 허리띠: 0.4 }) });

// 추가 옵션 종류 한도(2026-10-07 드랍 풀 2단계, js/equipment-crafting.js affixRoom): 마법은 접두 1과 접미 1, 희귀는 접두 3과 접미 3.
// 줄 수(마법 1~2, 희귀 4~5, 제작 상한 6)는 그대로다. 잿불가지의 옵션 추가만 한도를 넘는다(지도석 타락과 같다).
const EXPLICIT_AFFIX_RULES = Object.freeze({ magic: Object.freeze({ prefix: 1, suffix: 1 }), rare: Object.freeze({ prefix: 3, suffix: 3 }) });
// 추가 옵션 줄 상한(혼돈 주입, 화석 전용 줄, 균열 표식 포함). 잿불가지의 옵션 추가만 넘는다.
const EXPLICIT_AFFIX_LINE_CAP = 6;
// 화석 재련에서 확정 줄 밖의 나머지 줄은 화석 태그(data/affix-tags.js AFFIX_TAG_LISTS.fossil의 any, none)가 맞는 옵션의 가중치를
// 이만큼 곱해 굴린다(2026-10-08, C). 방패 화석과 오래된 화석, 균열 화석은 태그가 없어 그대로다.
const FOSSIL_TAG_WEIGHT = 3;

// 장비 희귀도 표기의 단일 출처(2026-09 결정: rare = '희귀'). 모든 UI는 이 표를 쓴다.
const ITEM_RARITY_LABELS = Object.freeze({ normal: '일반', magic: '마법', rare: '희귀', unique: '고유' });

// 습득 조건 빠른 설정(2026-10-08, 드랍 풀 2단계 D, 휴대폰). 누르면 습득 조건을 켜고 아래 값으로 바꾼다(티어 개수 조건은 끈다).
// late.tierBelowZoneCap: 지금 지역 일반 몬스터가 떨구는 가장 높은 장비 티어보다 이만큼 낮은 티어부터 줍는다. 실측(혼돈 10, 20,
// 40)으로 희귀의 약 40%가 남고, 액트에서는 티어 폭이 좁아 모두 남는다.
const ITEM_PICKUP_PRESETS = Object.freeze({
    growth: Object.freeze({ label: '성장', note: '기본 조건에서 일반 장비를 거릅니다.', rarities: Object.freeze({ normal: false, magic: true, rare: true, unique: true }) }),
    late: Object.freeze({ label: '후반', note: '기본 조건을 희귀와 고유 가운데 지금 지역 티어에 가까운 장비로 설정합니다.',
        rarities: Object.freeze({ normal: false, magic: false, rare: true, unique: true }), tierBelowZoneCap: 2 }),
    collect: Object.freeze({ label: '수집', note: '기본 조건을 도감에 없는 고유 장비로 설정합니다.',
        rarities: Object.freeze({ normal: false, magic: false, rare: false, unique: true }), onlyNewCodexUnique: true })
});





const ITEM_VISUAL_ASSET_DB = Object.freeze({
    equipment: Object.freeze({
        "default": "assets/items/pixel-32/weapon/sword/e14_basic.png",
        "무기": "assets/items/pixel-32/weapon/sword/e14_basic.png",
        "방패": "assets/items/pixel-32/armor/bracer/arm_t1.png",
        "투구": "assets/items/pixel-32/armor/helm/cloth_hood_t1.png",
        "갑옷": "assets/items/pixel-32/armor/chest/stalker_leather_t1.png",
        "장갑": "assets/items/pixel-32/armor/gloves/stalker_gloves_t1.png",
        "신발": "assets/items/pixel-32/armor/boots/cloth_boots_t1.png",
        "허리띠": "assets/items/pixel-v1/base/base-rope_belt.png",
        "반지": "assets/items/pixel-v1/base/base-copper_ring.png",
        "목걸이": "assets/items/pixel-v1/base/base-bone_amulet.png"
    }),
    weaponKeywords: Object.freeze([
        { terms: ["석궁","crossbow","발사","launcher","발리스타","ballista","레일건","railgun","repeater"], asset: "assets/items/pixel-v1/base/base-stormbolt_launcher.png" },
        { terms: ["활","궁","bow"], asset: "assets/items/illustrated/windlash_bow.webp" },
        { terms: ["도끼","axe"], asset: "assets/items/pixel-32/weapon/sword/e12_basic.png" },
        { terms: ["지팡이","staff"], asset: "assets/items/pixel-32/weapon/orb/summon_t5.png" },
        { terms: ["장창","창","spear","pike","lance","glaive"], asset: "assets/items/pixel-32/weapon/greatsword/a05_slim_01.png" },
        { terms: ["완드","wand","scepter","셉터","초점","focus","로드","rod","봉","홀"], asset: "assets/items/pixel-32/weapon/orb/summon_t1.png" },
        { terms: ["대검","great"], asset: "assets/items/pixel-32/weapon/greatsword/e06_short.png" }
    ]),
    jewel: "assets/items/pixel-v2/jewel/jewel-94c8c21d0874.png",
    uniqueJewelAssets: Object.freeze({
        "uj_crown_empty": "assets/items/pixel-v2/jewel/unique-jewel-3ee43f990c65.png",
        "uj_mirror_heart": "assets/items/pixel-v2/jewel/unique-jewel-72f31039a868.png",
        "uj_old_box": "assets/items/pixel-v2/jewel/unique-jewel-daf4ef1f43c3.png",
        "uj_hurried_mind": "assets/items/pixel-v2/jewel/unique-jewel-9d7c3babdd8d.png",
        "uj_condensed_curse": "assets/items/pixel-v2/jewel/unique-jewel-7ecd47a1ca0b.png",
        "uj_burning_will": "assets/items/pixel-v2/jewel/unique-jewel-cecf4753c501.png",
        "uj_closed_eyes": "assets/items/pixel-v2/jewel/unique-jewel-ec64f13273b3.png",
        "uj_spark_ember": "assets/items/pixel-v2/jewel/unique-jewel-3f6937459096.png",
        "uj_frost_nail": "assets/items/pixel-v2/jewel/unique-jewel-2dcbfbc69847.png",
        "uj_storm_shard": "assets/items/pixel-v2/jewel/unique-jewel-7144bad30f8a.png",
        "uj_venom_eye": "assets/items/pixel-v2/jewel/unique-jewel-5aafd6e13547.png",
        "uj_blood_tine": "assets/items/pixel-v2/jewel/unique-jewel-566e3bb62f44.png",
        "uj_iron_husk": "assets/items/pixel-v2/jewel/unique-jewel-9e72e594fe5b.png",
        "uj_windstep": "assets/items/pixel-v2/jewel/unique-jewel-0fabbe5255a8.png",
        "uj_null_seed": "assets/items/pixel-v2/jewel/unique-jewel-351cde518205.png",
        "uj_root_charm": "assets/items/pixel-v2/jewel/unique-jewel-3254d5dfbc9b.png",
        "uj_tide_mark": "assets/items/pixel-v2/jewel/unique-jewel-2ac3183609ed.png",
        "uj_ash_loop": "assets/items/pixel-v2/jewel/unique-jewel-a0c82ad60517.png",
        "uj_horizon_pin": "assets/items/pixel-v2/jewel/unique-jewel-871f119601ee.png",
        "uj_stone_beat": "assets/items/pixel-v2/jewel/unique-jewel-8e3b05ddca45.png",
        "uj_lattice": "assets/items/pixel-v2/jewel/unique-jewel-e1b7177f5a37.png",
        "uj_bramble": "assets/items/pixel-v2/jewel/unique-jewel-ebc50175f847.png",
        "uj_dawn_chip": "assets/items/pixel-v2/jewel/unique-jewel-56610f695e50.png",
        "uj_judgment_mark": "assets/items/pixel-v2/jewel/unique-jewel-68705e9d2cd9.png",
        "uj_hex_burst": "assets/items/pixel-v2/jewel/unique-jewel-2cc1c9aa4d7e.png",
        "uj_stinger": "assets/items/pixel-v2/jewel/unique-jewel-2931f611b6c8.png",
        "uj_crowd_roar": "assets/items/pixel-v2/jewel/unique-jewel-c15054acdf3f.png",
        "uj_moon_shadow": "assets/items/pixel-v2/jewel/unique-jewel-377660254713.png",
        "uj_forest_ring": "assets/items/pixel-v2/jewel/unique-jewel-3a79ca3b7ff3.png",
        "uj_defiant_bolt": "assets/items/pixel-v2/jewel/unique-jewel-ad8c883aaeae.png",
        "uj_pilgrim_spark": "assets/items/pixel-v2/jewel/unique-jewel-3cc4127f4974.png",
        "uj_endless_night": "assets/items/pixel-v2/jewel/unique-jewel-e2e23889bb9b.png",
        "uj_marksman_eye": "assets/items/pixel-v2/jewel/unique-jewel-18b1f669bcd0.png",
        "uj_three_way": "assets/items/pixel-v2/jewel/unique-jewel-58e347f29bf6.png",
        "uj_elemental_oath": "assets/items/pixel-v2/jewel/unique-jewel-f38097438e94.png",
        "uj_root_bond": "assets/items/pixel-v2/jewel/unique-jewel-70066b3ef53b.png",
        "uj_blue_judgment": "assets/items/pixel-v2/jewel/unique-jewel-bd71dce64c13.png"
    }),
    coreAssets: Object.freeze({
        "defense": "assets/px/cores/core-defense.png",
        "resist": "assets/px/cores/core-resist.png",
        "mitigation": "assets/px/cores/core-mitigation.png",
        "offense": "assets/px/cores/core-offense.png",
        "utility": "assets/px/cores/core-utility.png",
        "empty": "assets/px/cores/core-empty.png"
    }),
    talisman: "assets/items/seed-talisman-v3.png",
    equipmentGrid: Object.freeze({
        basePath: undefined,
        defaultFallback: undefined,
        uniqueAssets: Object.freeze({
            ...Object.fromEntries(sacredFinds.map(item => [item.name, 'assets/items/pixel-32/unique/'+item.icon+'.png'])),
            '가장 낮은 가지': 'assets/items/pixel-32/stories/14.png',
            '놓지 않은 손': 'assets/items/pixel-32/stories/15.png',
            ...Object.fromEntries(incidentEquipment.map(({name, dropOnly}) =>
                [name, 'assets/items/pixel-32/unique/incident/' + dropOnly.id + '.png'])),
            "첫 계약": "assets/items/pixel-32/unique/001.png",
            "무리의 서약": "assets/items/pixel-32/unique/002.png",
            "묘지종 사령 오브": "assets/items/pixel-32/unique/003.png",
            "칼날폭풍 오브": "assets/items/pixel-32/unique/004.png",
            "뭉툭한 사역 오브": "assets/items/pixel-32/unique/005.png",
            "효율적인 아콘 사역마 오브": "assets/items/pixel-32/unique/006.png",
            "새끼 사역마의 인장": "assets/items/pixel-32/unique/007.png",
            "군주의 오른손 고리": "assets/items/pixel-32/unique/008.png",
            "찌그러진 생존 완갑": "assets/items/pixel-32/unique/009.png",
            "철벽의 팔고리": "assets/items/pixel-32/unique/010.png",
            "접이식 완갑": "assets/items/pixel-32/unique/011.png",
            "흰 가시의 반월": "assets/items/pixel-32/unique/012.png",
            "별빛 응축기": "assets/items/pixel-32/unique/013.png",
            "용비늘의 완갑": "assets/items/pixel-32/unique/014.png",
            "성소의 맹세": "assets/items/pixel-32/unique/015.png",
            "달그림자": "assets/items/pixel-32/unique/016.png",
            "아스트랄 수호성": "assets/items/pixel-32/unique/017.png",
            "마지막 기도의 결속": "assets/items/pixel-32/unique/018.png",
            "새벽 현자 후드": "assets/items/pixel-32/unique/019.png",
            "맹세의 바르부트": "assets/items/pixel-32/unique/020.png",
            "사제의 왕관": "assets/items/pixel-32/unique/021.png",
            "철면피": "assets/items/pixel-32/unique/022.png",
            "생존자의 외투": "assets/items/pixel-32/unique/023.png",
            "종탑지기의 낡은 갑옷": "assets/items/pixel-32/unique/024.png",
            "별무리": "assets/items/pixel-32/unique/025.png",
            "맹독 외투": "assets/items/pixel-32/unique/026.png",
            "조류의 수호흉갑": "assets/items/pixel-32/unique/027.png",
            "숨은 칼날 장갑": "assets/items/pixel-32/unique/028.png",
            "보호장갑": "assets/items/pixel-32/unique/029.png",
            "잔류전류": "assets/items/pixel-32/unique/030.png",
            "번개 강타": "assets/items/pixel-32/unique/031.png",
            "헝겊 순례자": "assets/items/pixel-32/unique/032.png",
            "추적자": "assets/items/pixel-32/unique/033.png",
            "명사수의 경보": "assets/items/pixel-32/unique/034.png",
            "태양의 불길": "assets/items/pixel-32/unique/035.png",
            "핏빛 톱날": "assets/items/pixel-32/unique/036.png",
            "순풍의 장화": "assets/items/pixel-32/unique/037.png",
            "도둑의 반지": "assets/items/pixel-32/unique/038.png",
            "군단 지휘관의 투구": "assets/items/pixel-32/unique/039.png",
            "사냥개의 발톱": "assets/items/pixel-32/unique/040.png",
            "현자의 시선": "assets/items/pixel-32/unique/041.png",
            "분광 고리": "assets/items/pixel-32/unique/042.png",
            "백목의 심갑": "assets/items/pixel-32/unique/043.png",
            "절단자의 송곳니": "assets/items/pixel-32/unique/044.png",
            "불멸의 띠": "assets/items/pixel-32/unique/045.png",
            "분광 천칭": "assets/items/pixel-32/unique/046.png",
            "광전사의 손길": "assets/items/pixel-32/unique/047.png",
            "별의 파괴자": "assets/items/pixel-32/unique/048.png",
            "균열 사냥꾼": "assets/items/pixel-32/unique/049.png",
            "장례지기의 관": "assets/items/pixel-32/unique/050.png",
            "심연의 굴레": "assets/items/pixel-32/unique/051.png",
            "공허의 첨탑": "assets/items/pixel-32/unique/052.png",
            "무명의 맹세": "assets/items/pixel-32/unique/053.png",
            "균열추": "assets/items/pixel-32/unique/054.png",
            "여명의 결속": "assets/items/pixel-32/unique/055.png",
            "화염 군주의 숨결": "assets/items/pixel-32/unique/056.png",
            "서리 여제의 인장": "assets/items/pixel-32/unique/057.png",
            "폭풍 군단장의 칼날": "assets/items/pixel-32/unique/058.png",
            "창공의 사슬": "assets/items/pixel-32/unique/059.png",
            "타락한 심장석": "assets/items/pixel-32/unique/060.png",
            "파편비 시위": "assets/items/pixel-32/unique/061.png",
            "일점 관통기": "assets/items/pixel-32/unique/062.png",
            "귀로를 새긴 활": "assets/items/pixel-32/unique/063.png",
            "군무의 베일": "assets/items/pixel-32/unique/064.png",
            "고독한 잔상": "assets/items/pixel-32/unique/065.png",
            "영점 장갑": "assets/items/pixel-32/unique/066.png",
            "별을 품은 살갗": "assets/items/pixel-32/unique/067.png",
            "초월자 파쇄검": "assets/items/pixel-32/unique/068.png",
            "새벽의 약속": "assets/items/pixel-32/unique/069.png",
            "묘근의 흉갑": "assets/items/pixel-32/unique/070.png",
            "폭풍 추적자": "assets/items/pixel-32/unique/071.png",
            "종말의 논리": "assets/items/pixel-32/unique/072.png",
            "공허 제국의 인장": "assets/items/pixel-32/unique/073.png",
            "수액을 머금은 띠": "assets/items/pixel-32/unique/074.png",
            "세계파쇄자": "assets/items/pixel-32/unique/075.png",
            "만상 관통석": "assets/items/pixel-32/unique/076.png",
            "천공 붕괴자": "assets/items/pixel-32/unique/077.png",
            "폭우의 단궁": "assets/items/pixel-32/unique/078.png",
            "칠흑의 단궁": "assets/items/pixel-32/unique/079.png",
            "성좌의 주문핵": "assets/items/pixel-32/unique/080.png",
            "영겁의 오브": "assets/items/pixel-32/unique/081.png",
            "영겁의 손아귀": "assets/items/pixel-32/unique/082.png",
            "황혼의 왕관": "assets/items/pixel-32/unique/083.png",
            "기수의 나침반": "assets/items/pixel-32/unique/084.png",
            "쐐기 파편": "assets/items/pixel-32/unique/085.png",
            "절대 하한": "assets/items/pixel-32/unique/086.png",
            "천정 파쇄": "assets/items/pixel-32/unique/087.png",
            "가호의 갑피": "assets/items/pixel-32/unique/088.png",
            "굶주린 톱니": "assets/items/pixel-32/unique/089.png",
            "거인의 지지대": "assets/items/pixel-32/unique/090.png",
            "지평선 분할자": "assets/items/pixel-32/unique/091.png",
            "용맥 수호": "assets/items/pixel-32/unique/092.png",
            "운명의 쌍현": "assets/items/pixel-32/unique/093.png",
            "불씨 군주의 보행": "assets/items/pixel-32/unique/094.png",
            "빙결파수 장화": "assets/items/pixel-32/unique/095.png",
            "감전추적 경갑": "assets/items/pixel-32/unique/096.png",
            "독기 유영화": "assets/items/pixel-32/unique/097.png",
            "출혈 봉쇄 투구": "assets/items/pixel-32/unique/098.png",
            "저주의 관": "assets/items/pixel-32/unique/099.png",
            "수호 성갑": "assets/items/pixel-32/unique/100.png",
            "함성 공명 허리띠": "assets/items/pixel-32/unique/101.png",
            "천 개의 유리병": "assets/items/pixel-32/unique/102.png",
            "저항 잠식 반지": "assets/items/pixel-32/unique/103.png",
            "컨디션 교본": "assets/items/pixel-32/unique/104.png",
            "벌집 여왕의 명령": "assets/items/pixel-32/unique/105.png",
            "시련 심판자의 장갑": "assets/items/pixel-32/unique/106.png",
            "대균열의 왕관": "assets/items/pixel-32/unique/107.png",
            "미궁 군주의 족쇄": "assets/items/pixel-32/unique/108.png",
            "낙성의 발자취": "assets/items/pixel-32/unique/109.png",
            "영원": "assets/items/pixel-32/unique/110.png",
            "폭풍의 눈": "assets/items/pixel-32/unique/111.png",
            "대지의 태동": "assets/items/pixel-32/unique/112.png",
            "사건의 지평선": "assets/items/pixel-32/unique/113.png",
            "만화경": "assets/items/pixel-32/unique/114.png",
            "무한한 허기": "assets/items/pixel-32/unique/115.png",
            "거울 반지": "assets/items/pixel-32/unique/116.png",
            "아리안로드의 파편": "assets/items/pixel-32/unique/117.png",
            "정원사의 가지 왕관": "assets/items/pixel-32/unique/118.png",
            "장로의 썩은 심장": "assets/items/pixel-32/unique/119.png",
            "엮인 나이테": "assets/items/pixel-32/unique/120.png",
            "괴브니우의 성화 장갑": "assets/items/pixel-32/unique/121.png",
            "케르눈노스의 이빨띠": "assets/items/pixel-32/unique/122.png",
            "금고지기의 열쇠꾸러미": "assets/items/pixel-32/unique/123.png",
            "넘치는 시약병": "assets/items/pixel-32/unique/124.png",
            "갈라지는 증류병": "assets/items/pixel-32/unique/125.png",
            "현자의 불꽃 플라스크": "assets/items/pixel-32/unique/126.png",
            "순례자의 향로": "assets/items/pixel-32/unique/127.png",
            "성가대의 사슬": "assets/items/pixel-32/unique/128.png",
            "새벽 성화의 향로": "assets/items/pixel-32/unique/129.png",
            "달을 벤 초승달": "assets/items/pixel-32/unique/130.png",
            "세계수의 첫 껍질": "assets/items/pixel-32/unique/131.png",
            "고요한 맹세": "assets/items/pixel-32/unique/132.png",
            "수액 냄새 밴 장화": "assets/items/pixel-32/unique/133.png",
            "일곱 번째 행운의 병": "assets/items/pixel-32/unique/134.png",
            "꿈결의 향로": "assets/items/pixel-32/unique/135.png",
            "황금을 빚는 손": "assets/items/pixel-32/unique/136.png",
            "비워 둔 자리": "assets/items/pixel-32/unique/137.png",
            "편린을 꿴 허리띠": "assets/items/pixel-32/unique/138.png",
            "왕을 베는 고목": "assets/items/pixel-32/unique/139.png",
            "쫓는 자의 발자국": "assets/items/pixel-32/unique/140.png",
            "질풍의 손목": "assets/items/pixel-32/unique/141.png",
            "나이테 심장": "assets/items/pixel-32/unique/142.png",
            "약탈자의 가면": "assets/items/pixel-32/unique/143.png",
            "균열 매듭": "assets/items/pixel-32/unique/144.png",
            "심재의 수액": "assets/items/pixel-32/unique/145.png",
            "성채의 팔고리": "assets/items/pixel-32/unique/146.png",
            "보물 사냥꾼의 띠": "assets/items/pixel-32/unique/147.png",
            "망자의 등불": "assets/items/pixel-32/unique/148.png",
            "부식의 손아귀": "assets/items/pixel-32/unique/149.png",
            "보루의 행진": "assets/items/pixel-32/unique/150.png",
            "등대지기의 눈": "assets/items/pixel-32/unique/151.png",
            "맹세를 지킨 자": "assets/items/pixel-32/unique/152.png",
            "수평선 인장": "assets/items/pixel-32/unique/153.png",
            "성약의 방벽": "assets/items/pixel-32/unique/154.png",
            "백전노장의 띠": "assets/items/pixel-32/unique/155.png",
            "큰뱀의 송곳니": "assets/items/pixel-32/unique/156.png",
            "잿불 군주의 심장": "assets/items/pixel-32/unique/157.png",
            "뿌리에 얽힌 시간": "assets/items/pixel-32/unique/158.png",
            "마른 꽃잎 고리": "assets/items/pixel-32/unique/159.png",
            "어미나무의 손길": "assets/items/pixel-32/unique/160.png",
            "떨어지지 않는 열매": "assets/items/pixel-32/unique/161.png",
            "감기는 덩굴손": "assets/items/pixel-32/unique/162.png",
            "풍작의 갑주": "assets/items/pixel-32/unique/163.png",
            "야수왕의 세 목줄": "assets/items/pixel-32/unique/164.png",
            "벨라-루의 용광로 흉갑": "assets/items/pixel-32/unique/165.png",
            "비포르네우스의 해구 이빨": "assets/items/pixel-32/unique/166.png",
            "엘라하의 왕관": "assets/items/pixel-32/unique/167.png",
            "관측자의 마지막 기록": "assets/items/pixel-32/unique/168.png",
            "창공 사서의 두건": "assets/items/pixel-32/unique/169.png",
            "별을 엮는 손": "assets/items/pixel-32/unique/170.png",
            "구름을 딛는 걸음": "assets/items/pixel-32/unique/171.png",
            "벌꿀술 투척병": "assets/items/pixel-32/unique/172.png",
            "여왕벌의 독침 시약": "assets/items/pixel-32/unique/173.png",
            "끓어넘치는 밀랍병": "assets/items/pixel-32/unique/174.png",
            "액막이 향로": "assets/items/pixel-32/unique/175.png",
            "군락을 사르는 향": "assets/items/pixel-32/unique/176.png",
            "미궁 수문장의 관": "assets/items/pixel-32/unique/177.png",
            "층계참의 반지": "assets/items/pixel-32/unique/178.png",
            "도전자의 증표": "assets/items/pixel-32/unique/179.png",
            "불똥 맺힌 손마디": "assets/items/pixel-32/unique/180.png",
            "독침 엮은 흉갑": "assets/items/pixel-32/unique/181.png",
            "균열유리 장의": "assets/items/pixel-32/unique/182.png",
            "해구의 대검": "assets/items/pixel-32/unique/183.png",
            "천리안": "assets/items/pixel-32/unique/184.png",
            "파수탑 감시 투구": "assets/items/pixel-32/unique/185.png",
            "구름 서고의 고리": "assets/items/pixel-32/unique/186.png",
            "끝을 넘은 손": "assets/items/pixel-32/unique/187.png",
            "관측 너머의 대검": "assets/items/pixel-32/unique/188.png",
            "칼이 된 발걸음": "assets/items/pixel-32/unique/189.png",
            "되감긴 모래시계": "assets/items/pixel-32/unique/190.png",
            "나이테의 파수": "assets/items/pixel-32/unique/191.png",
            "산맥의 단면": "assets/items/pixel-32/unique/192.png",
            "매복자의 접칼": "assets/items/pixel-32/unique/193.png",
            "가시의 서명": "assets/items/pixel-32/unique/194.png",
            "되짚는 제비": "assets/items/pixel-32/unique/195.png",
            "천둥의 표적": "assets/items/pixel-32/unique/196.png",
            "빈 둥지의 울림": "assets/items/pixel-32/unique/197.png",
            "뇌운의 굴절": "assets/items/pixel-32/unique/198.png",
            "벌지기의 연막병": "assets/items/pixel-32/unique/199.png",
            "역병의 마개": "assets/items/pixel-32/unique/200.png",
            "잔불의 기도": "assets/items/pixel-32/unique/201.png",
            "조종을 울리는 자": "assets/items/pixel-32/unique/202.png",
            "마지막 수호의 향로": "assets/items/pixel-32/unique/203.png",
            "파열의 언약": "assets/items/pixel-32/unique/204.png",
            "균열의 정수": "assets/items/pixel-32/unique/205.png",
            "공허의 갈고리": "assets/items/pixel-32/unique/206.png",
            "타락각 투구": "assets/items/pixel-32/unique/207.png",
            "균열군주의 피부": "assets/items/pixel-32/unique/208.png",
            "독성 심연갑": "assets/items/pixel-32/unique/209.png",
            "침식 장갑": "assets/items/pixel-32/unique/210.png",
            "망각 추적화": "assets/items/pixel-32/unique/211.png",
            "잠식 목걸이": "assets/items/pixel-32/unique/212.png",
            "절단 반지": "assets/items/pixel-32/unique/213.png",
            "심층 제련검": "assets/items/pixel-32/unique/214.png",
            "암반 분쇄검": "assets/items/pixel-32/unique/215.png",
            "망자 감시투구": "assets/items/pixel-32/unique/216.png",
            "지하 성채갑": "assets/items/pixel-32/unique/217.png",
            "대지 구속장갑": "assets/items/pixel-32/unique/218.png",
            "철벽 척력화": "assets/items/pixel-32/unique/219.png",
            "룬 심장 목걸이": "assets/items/pixel-32/unique/220.png",
            "지맥 반지": "assets/items/pixel-32/unique/221.png",
            "골렘 허리띠": "assets/items/pixel-32/unique/222.png",
            "중핵 결속대": "assets/items/pixel-32/unique/223.png",
            "잿불의 인장": "assets/items/pixel-32/unique/224.png",
            "빗발치는 화살": "assets/items/pixel-32/unique/225.png",
            "무너지지 않는 둑": "assets/items/pixel-32/unique/226.png",
            "뒤바뀐 운명": "assets/items/pixel-32/unique/227.png",
            "흐르는 잔상": "assets/items/pixel-32/unique/228.png",
            "공명하는 핵": "assets/items/pixel-32/unique/229.png",
            "빛을 두른 살갗": "assets/items/pixel-32/unique/230.png",
            "되돌아오는 빚": "assets/items/pixel-32/unique/231.png",
            "새겨진 낙인": "assets/items/pixel-32/unique/232.png",
            "저주받은 왕관": "assets/items/pixel-32/unique/233.png",
            "질주의 발자국": "assets/items/pixel-32/unique/234.png",
            "우주 먼지": "assets/items/pixel-32/unique/235.png",
            "언더독": "assets/items/pixel-32/unique/236.png",
            "길잡이 나침반": "assets/items/pixel-32/unique/237.png",
            "떨어지는 별똥": "assets/items/pixel-32/unique/238.png",
            "뒤집힌 전류": "assets/items/pixel-32/unique/239.png",
            "갈래 화살": "assets/items/pixel-32/unique/240.png",
            "번개를 쫓는 자": "assets/items/pixel-32/unique/241.png",
            "최대 이윤": "assets/items/pixel-32/unique/242.png",
            "균형의 결정": "assets/items/pixel-32/unique/243.png",
            "부식의 장막": "assets/items/pixel-32/unique/244.png",
            "좀먹는 독니": "assets/items/pixel-32/unique/245.png",
            "피를 마시는 고리": "assets/items/pixel-32/unique/246.png",
            "시체밭": "assets/items/pixel-32/unique/247.png",
            "끊어진 회복": "assets/items/pixel-32/unique/248.png",
            "메아리의 오브": "assets/items/pixel-32/unique/249.png",
            "거인의 심장": "assets/items/pixel-32/unique/250.png",
            "깜빡이는 보호막": "assets/items/pixel-32/unique/251.png",
            "외로운 사냥": "assets/items/pixel-32/unique/252.png",
            "덧나는 상처": "assets/items/pixel-32/unique/253.png",
            "짓누르는 중력": "assets/items/pixel-32/unique/254.png",
            "용맥의 수호": "assets/items/pixel-32/unique/255.png",
            "저주의 표적": "assets/items/pixel-32/unique/256.png",
            "성장의 증표": "assets/items/pixel-32/unique/257.png",
            "파수꾼의 갑주": "assets/items/pixel-32/unique/258.png",
            "깨우침의 등불": "assets/items/pixel-32/unique/259.png",
            "망령의 분노": "assets/items/pixel-32/unique/260.png",
            "깨어난 보석": "assets/items/pixel-32/unique/261.png",
            "사냥개의 송곳니": "assets/items/pixel-32/unique/262.png",
            "마르지 않는 샘": "assets/items/pixel-32/unique/263.png",
            "비껴내는 손목": "assets/items/pixel-32/unique/264.png",
            "독보의 자취": "assets/items/pixel-32/unique/265.png",
            "깨지지 않는 비늘": "assets/items/pixel-32/unique/266.png",
            "스쳐가는 그림자": "assets/items/pixel-32/unique/267.png",
            "신성한 맹세": "assets/items/pixel-32/unique/268.png",
            "군세의 부름": "assets/items/pixel-32/unique/269.png",
            "감전된 표적": "assets/items/pixel-32/unique/270.png",
            "충직한 군대": "assets/items/pixel-32/unique/271.png",
            "응수의 보답": "assets/items/pixel-32/unique/272.png",
            "갑주를 두른 독": "assets/items/pixel-32/unique/273.png",
            "우연한 충돌": "assets/items/pixel-32/unique/274.png",
            "하말리스의 균열": "assets/items/pixel-32/unique/275.png",
            "궤도": "assets/items/pixel-32/unique/276.png",
            "디프다르의 대검": "assets/items/pixel-32/unique/277.png",
            "심해": "assets/items/pixel-32/unique/278.png",
            "조수": "assets/items/pixel-32/unique/279.png",
            "완벽한 균형": "assets/items/pixel-32/unique/280.png",
            "주베누비아의 천칭": "assets/items/pixel-32/unique/281.png",
            "쌍성": "assets/items/pixel-32/unique/282.png",
            "주벤샤말의 심판하는 검": "assets/items/pixel-32/unique/283.png",
            "최종 관문": "assets/items/pixel-32/unique/284.png",
            "판결문": "assets/items/pixel-32/unique/285.png",
            "인력": "assets/items/pixel-32/unique/286.png",
            "태초의 대폭발": "assets/items/pixel-32/unique/287.png",
            "에니프론의 혜성": "assets/items/pixel-32/unique/288.png",
            "충돌 없는 궤도": "assets/items/pixel-32/unique/289.png",
            "두 번째 심장": "assets/items/pixel-32/unique/290.png",
            "오차 없는 천칭": "assets/items/pixel-32/unique/291.png",
            "최후통첩": "assets/items/pixel-32/unique/292.png",
            "빛보다 먼저": "assets/items/pixel-32/unique/293.png",
            "메아리 매듭": "assets/items/pixel-v2/ward/unique-ward-a414302b4b3b.png",
            "사건을 부르는 방울": "assets/items/pixel-v2/ward/unique-ward-94750f81d036.png",
            "두 번 맨 매듭": "assets/items/pixel-v2/ward/unique-ward-240bd6edec6a.png"
        }),
        baseAssets: Object.freeze({
            cocoon_greatsword: 'assets/items/pixel-32/stories/0.png',
            cocoon_scimitar: 'assets/items/pixel-32/stories/1.png',
            cocoon_shortbow: 'assets/items/pixel-32/stories/2.png',
            cocoon_censer: 'assets/items/pixel-32/stories/3.png',
            cocoon_orb: 'assets/items/pixel-32/stories/4.png',
            cocoon_flask: 'assets/items/pixel-32/stories/5.png',
            palm_greatsword: 'assets/items/pixel-32/stories/6.png',
            palm_scimitar: 'assets/items/pixel-32/stories/7.png',
            palm_shortbow: 'assets/items/pixel-32/stories/8.png',
            palm_censer: 'assets/items/pixel-32/stories/9.png',
            palm_orb: 'assets/items/pixel-32/stories/10.png',
            palm_flask: 'assets/items/pixel-32/stories/11.png',
            sap_conduit: 'assets/items/pixel-32/stories/12.png',
            sap_gate: 'assets/items/pixel-32/stories/13.png',
            "sap_vest": "assets/items/pixel-32/armor/chest/duelist_vest_t3.png",
            "oath_plate": "assets/items/pixel-32/armor/chest/guardian_cuirass_t5.png",
            "covenant_plate": "assets/items/pixel-32/armor/chest/guardian_cuirass_t6_alt.png",
            "sapweave_jerkin": "assets/items/pixel-32/armor/chest/duelist_vest_t5.png",
            "storm_rod": "assets/items/pixel-32/weapon/orb/lightning_t5.png",
            "tempest_scepter": "assets/items/pixel-32/weapon/orb/lightning_t6.png",
            "phoenix_censer": "assets/items/pixel-32/weapon/censer/censer_t6.png",
            "spark_rod": "assets/items/pixel-32/weapon/orb/lightning_t4.png",
            "coal_censer": "assets/items/pixel-32/weapon/censer/censer_t4.png",
            "hawk_longbow": "assets/items/pixel-v2/base/base-hawk_longbow.png",
            "skyhunter_longbow": "assets/items/pixel-v2/base/base-skyhunter_longbow.png",
            "pyre_censer": "assets/items/pixel-32/weapon/censer/saw_t5.png",
            "hunting_longbow": "assets/items/pixel-v2/base/base-hunting_longbow.png",
            "bigtree_maul": "assets/items/pixel-32/weapon/greatsword/e05_short.png",
            "oak_maul": "assets/items/pixel-32/weapon/greatsword/a03_broad_03.png",
            "worldbreaker_maul": "assets/items/pixel-32/weapon/greatsword/e02_broad.png",
            "herb_toxin_flask": "assets/items/pixel-32/weapon/flask/poison_t4.png",
            "toxin_flask": "assets/items/pixel-32/weapon/flask/poison_t5.png",
            "plague_flask": "assets/items/pixel-32/weapon/flask/chaos_t6.png",
            "fang_kris": "assets/items/pixel-32/weapon/sword/e19_pointed.png",
            "venom_kris": "assets/items/pixel-32/weapon/sword/e18_pointed.png",
            "serpent_kris": "assets/items/pixel-32/weapon/sword/e25_curved.png",
            "spellbook_shield": "assets/items/pixel-32/armor/bracer/es_blk_t3_alt.png",
            "spellward_tome": "assets/items/pixel-32/armor/bracer/eva_es_t4_alt.png",
            "arcane_bulwark_tome": "assets/items/pixel-32/armor/bracer/es_blk_t6_alt.png",
            "vow_shield": "assets/items/pixel-32/armor/bracer/blk_t4.png",
            "oath_shield": "assets/items/pixel-32/armor/bracer/arm_blk_t5.png",
            "covenant_shield": "assets/items/pixel-32/armor/bracer/arm_blk_t6.png",
            "moss_shield": "assets/items/pixel-32/armor/bracer/blk_t3.png",
            "lifewall_shield": "assets/items/pixel-32/armor/bracer/blk_t5.png",
            "lifecitadel_shield": "assets/items/pixel-32/armor/bracer/blk_t6.png",
            "colony_ward": "assets/items/pixel-v2/ward/ward-bdfcc9fd9190.png",
            "gen__armor_t1": "assets/items/pixel-32/armor/helm/heavy_helm_t1.png",
            "gen__armor_t16": "assets/items/pixel-32/armor/helm/heavy_helm_t5.png",
            "gen__armor_t20": "assets/items/pixel-32/armor/helm/heavy_helm_t6.png",
            "gen__evasion_t1": "assets/items/pixel-32/armor/helm/leather_cap_t1.png",
            "gen__evasion_t4": "assets/items/pixel-32/armor/helm/leather_cap_t2.png",
            "gen__evasion_t16": "assets/items/pixel-32/armor/helm/leather_cap_t5.png",
            "gen__evasion_t20": "assets/items/pixel-32/armor/helm/leather_cap_t6.png",
            "gen__energyShield_t4": "assets/items/pixel-32/armor/helm/cloth_hood_t2.png",
            "gen__energyShield_t16": "assets/items/pixel-32/armor/helm/cloth_hood_t5.png",
            "gen__energyShield_t20": "assets/items/pixel-32/armor/helm/ritual_crown_t6.png",
            "gen__armor_evasion_t20": "assets/items/pixel-32/armor/helm/scout_helm_t6.png",
            "gen__armor_energyShield_t20": "assets/items/pixel-32/armor/helm/barbute_t6.png",
            "gen__evasion_energyShield_t20": "assets/items/pixel-32/armor/helm/halfmask_helm_t6.png",
            "gen__armor_t1_1": "assets/items/pixel-32/armor/chest/heavy_cuirass_t1.png",
            "gen__armor_t12": "assets/items/pixel-32/armor/chest/heavy_cuirass_t4.png",
            "gen__armor_t20_1": "assets/items/pixel-32/armor/chest/heavy_cuirass_t6.png",
            "gen__evasion_t4_1": "assets/items/pixel-32/armor/chest/stalker_leather_t2.png",
            "gen__evasion_t12": "assets/items/pixel-32/armor/chest/stalker_leather_t4.png",
            "gen__evasion_t20_1": "assets/items/pixel-32/armor/chest/stalker_leather_t6.png",
            "gen__energyShield_t1": "assets/items/pixel-32/armor/chest/cloth_garb_t1.png",
            "gen__energyShield_t4_1": "assets/items/pixel-32/armor/chest/cloth_garb_t2.png",
            "gen__energyShield_t8": "assets/items/pixel-32/armor/chest/mage_coat_t3.png",
            "gen__energyShield_t20_1": "assets/items/pixel-32/armor/chest/mage_coat_t6.png",
            "gen__armor_evasion_t20_1": "assets/items/pixel-32/armor/chest/scout_scale_t6.png",
            "gen__armor_energyShield_t20_1": "assets/items/pixel-32/armor/chest/guardian_cuirass_t6.png",
            "gen__evasion_energyShield_t20_1": "assets/items/pixel-32/armor/chest/cloth_garb_t6.png",
            "gen__armor_t1_2": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t1.png",
            "gen__armor_t8": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t3.png",
            "gen__armor_t16_1": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t5.png",
            "gen__armor_t20_2": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t6.png",
            "gen__evasion_t4_2": "assets/items/pixel-32/armor/gloves/stalker_gloves_t2.png",
            "gen__evasion_t8": "assets/items/pixel-32/armor/gloves/stalker_gloves_t3.png",
            "gen__evasion_t16_1": "assets/items/pixel-32/armor/gloves/stalker_gloves_t5.png",
            "gen__evasion_t20_2": "assets/items/pixel-32/armor/gloves/stalker_gloves_t6.png",
            "gen__energyShield_t1_1": "assets/items/pixel-32/armor/gloves/cloth_gloves_t1.png",
            "gen__energyShield_t4_2": "assets/items/pixel-32/armor/gloves/cloth_gloves_t2.png",
            "gen__energyShield_t8_1": "assets/items/pixel-32/armor/gloves/cloth_gloves_t3.png",
            "gen__energyShield_t16_1": "assets/items/pixel-32/armor/gloves/mage_gloves_t5.png",
            "gen__energyShield_t20_2": "assets/items/pixel-32/armor/gloves/ritual_gloves_t6.png",
            "gen__armor_evasion_t20_2": "assets/items/pixel-32/armor/gloves/scout_gloves_t6.png",
            "gen__armor_energyShield_t20_2": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t6.png",
            "gen__evasion_energyShield_t20_2": "assets/items/pixel-32/armor/gloves/mage_gloves_t6.png",
            "gen__armor_t1_3": "assets/items/pixel-32/armor/boots/steel_boots_t1.png",
            "gen__armor_t4": "assets/items/pixel-32/armor/boots/steel_boots_t2.png",
            "gen__armor_t8_1": "assets/items/pixel-32/armor/boots/steel_boots_t3.png",
            "gen__armor_t20_3": "assets/items/pixel-32/armor/boots/steel_boots_t6.png",
            "gen__evasion_t1_1": "assets/items/pixel-32/armor/boots/stalker_boots_t1.png",
            "gen__evasion_t20_3": "assets/items/pixel-32/armor/boots/riding_boots_t6.png",
            "gen__energyShield_t4_3": "assets/items/pixel-32/armor/boots/cloth_boots_t2.png",
            "gen__energyShield_t12": "assets/items/pixel-32/armor/boots/cloth_boots_t4.png",
            "gen__energyShield_t20_3": "assets/items/pixel-32/armor/boots/ritual_boots_t6.png",
            "gen__armor_evasion_t20_3": "assets/items/pixel-32/armor/boots/scout_greaves_t6.png",
            "gen__armor_energyShield_t20_3": "assets/items/pixel-32/armor/boots/guardian_greaves_t6.png",
            "gen__evasion_energyShield_t20_3": "assets/items/pixel-32/armor/boots/moon_boots_t6.png",
            "gen__armor_t20_4": "assets/items/pixel-32/armor/bracer/arm_t6.png",
            "gen__evasion_t1_2": "assets/items/pixel-32/armor/bracer/eva_def_t1.png",
            "gen__evasion_t20_4": "assets/items/pixel-32/armor/bracer/eva_def_t6.png",
            "gen__energyShield_t1_2": "assets/items/pixel-32/armor/bracer/es_blk_t1.png",
            "gen__energyShield_t20_4": "assets/items/pixel-32/armor/bracer/es_blk_t6.png",
            "gen__armor_evasion_t20_4": "assets/items/pixel-32/armor/bracer/arm_eva_t6.png",
            "gen__armor_energyShield_t20_4": "assets/items/pixel-32/armor/bracer/arm_es_t6.png",
            "gen__evasion_energyShield_t20_4": "assets/items/pixel-32/armor/bracer/eva_es_t6.png",
            "beehive_stinger_mail": "assets/items/pixel-32/armor/chest/stalker_leather_t4_alt.png",
            "grand_breach_shard_helm": "assets/items/pixel-32/armor/helm/ritual_crown_t5.png",
            "laby_1_greaves": "assets/items/pixel-32/armor/boots/guardian_greaves_t2.png",
            "laby_10_crown": "assets/items/pixel-32/armor/helm/ritual_crown_t4.png",
            "laby_20_robe": "assets/items/pixel-32/armor/chest/cloth_garb_t5.png",
            "laby_30_ring": "assets/items/pixel-v2/base/base-laby_30_ring.png",
            "trial_emblem_gloves": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t4.png",
            "beehive_queen_veil": "assets/items/pixel-32/armor/helm/stalker_hood_t4.png",
            "trial_warden_boots": "assets/items/pixel-32/armor/boots/steel_boots_t4.png",
            "riftglass_robe": "assets/items/pixel-32/armor/chest/cloth_garb_t4.png",
            "meteor_trace_greaves": "assets/items/pixel-32/armor/boots/stalker_boots_t4.png",
            "runic_bastion_helm": "assets/items/pixel-32/armor/helm/barbute_t2.png",
            "thornweave_coat": "assets/items/pixel-32/armor/chest/climber_coat_t3.png",
            "stormbind_mitts": "assets/items/pixel-32/armor/gloves/ritual_gloves_t4.png",
            "sunstride_boots": "assets/items/pixel-32/armor/boots/riding_boots_t4_alt.png",
            "moonbound_ring": "assets/items/pixel-v2/base/base-moonbound_ring.png",
            "nightveil_hood": "assets/items/pixel-32/armor/helm/leather_cap_t3.png",
            "spirit_weave_robe": "assets/items/pixel-32/armor/chest/ritual_robe_t4.png",
            "ironclad_treads": "assets/items/pixel-32/armor/boots/steel_boots_t4.png",
            "warding_sash": "assets/items/pixel-v2/base/base-warding_sash.png",
            "familiar_loop": "assets/items/pixel-v2/base/base-familiar_loop.png",
            "beastcall_band": "assets/items/pixel-v2/base/base-beastcall_band.png",
            "overlord_ring": "assets/items/pixel-v2/base/base-overlord_ring.png",
            "graveknot_belt": "assets/items/pixel-v2/base/base-graveknot_belt.png",
            "ember_circlet": "assets/items/pixel-32/armor/helm/circlet_t4.png",
            "tidal_vest": "assets/items/pixel-32/armor/chest/climber_coat_t4.png",
            "gale_treads": "assets/items/pixel-32/armor/boots/riding_boots_t4.png",
            "adamant_wall": "assets/items/pixel-32/armor/bracer/arm_t5.png",
            "nightveil_guard": "assets/items/pixel-32/armor/bracer/eva_def_t5.png",
            "archon_focus": "assets/items/pixel-32/armor/bracer/es_blk_t5.png",
            "bastion_aegis": "assets/items/pixel-32/armor/bracer/arm_eva_t5.png",
            "sanctum_aegis": "assets/items/pixel-32/armor/bracer/arm_es_t5.png",
            "astral_barrier": "assets/items/pixel-32/armor/bracer/eva_es_t5.png",
            "parry_round_t1": "assets/items/pixel-32/armor/bracer/arm_blk_t1.png",
            "parry_iron_t4": "assets/items/pixel-32/armor/bracer/arm_blk_t2.png",
            "parry_rune_t8": "assets/items/pixel-32/armor/bracer/arm_blk_t3.png",
            "parry_sentinel_t12": "assets/items/pixel-32/armor/bracer/arm_blk_t4.png",
            "parry_seraph_t16": "assets/items/pixel-32/armor/bracer/arm_blk_t5_alt.png",
            "parry_astral_t20": "assets/items/pixel-32/armor/bracer/blk_t6_alt.png",
            "chaos_realm_coil": "assets/items/pixel-v2/base/base-chaos_realm_coil.png",
            "underworld_bastion": "assets/items/pixel-32/armor/chest/heavy_cuirass_t5_alt.png",
            "underworld_chain": "assets/items/pixel-v2/base/base-underworld_chain.png",
            "cosmos_core_amulet": "assets/items/pixel-v2/base/base-cosmos_core_amulet.png",
            "summoner_loop": "assets/items/pixel-v2/base/base-summoner_loop.png",
            "opal_ring": "assets/items/pixel-v2/base/base-opal_ring.png",
            "sapphire_band": "assets/items/pixel-v2/base/base-sapphire_band.png",
            "void_loop_ring": "assets/items/pixel-v2/base/base-void_loop_ring.png",
            "eclipse_ring": "assets/items/pixel-v2/base/base-eclipse_ring.png",
            "mirror_ring": "assets/items/pixel-v2/base/base-mirror_ring.png",
            "engraved_ring": "assets/items/pixel-v2/base/base-engraved_ring.png",
            "judgment_signet": "assets/items/pixel-v2/base/base-judgment_signet.png",
            "beastlord_ring": "assets/items/pixel-v2/base/base-beastlord_ring.png",
            "war_belt": "assets/items/pixel-v2/base/base-war_belt.png",
            "stygian_vise": "assets/items/pixel-v2/base/base-stygian_vise.png",
            "blood_girdle": "assets/items/pixel-v2/base/base-blood_girdle.png",
            "warlord_girdle": "assets/items/pixel-v2/base/base-warlord_girdle.png",
            "nightmare_bind": "assets/items/pixel-v2/base/base-nightmare_bind.png",
            "iron_buckler": "assets/items/pixel-32/armor/bracer/arm_t2.png",
            "woven_guard": "assets/items/pixel-32/armor/bracer/eva_def_t2.png",
            "aegis_focus": "assets/items/pixel-32/armor/bracer/es_blk_t2.png",
            "scale_guard": "assets/items/pixel-32/armor/bracer/arm_t3_alt.png",
            "ward_kite": "assets/items/pixel-32/armor/bracer/arm_es_t2.png",
            "mist_guard": "assets/items/pixel-32/armor/bracer/eva_es_t3.png",
            "tower_wall": "assets/items/pixel-32/armor/bracer/arm_t3.png",
            "mirage_guard": "assets/items/pixel-32/armor/bracer/eva_def_t3.png",
            "ether_focus": "assets/items/pixel-32/armor/bracer/es_blk_t3.png",
            "drake_scale_guard": "assets/items/pixel-32/armor/bracer/arm_eva_t3.png",
            "temple_kite": "assets/items/pixel-32/armor/bracer/arm_es_t3.png",
            "veil_guard": "assets/items/pixel-32/armor/bracer/eva_es_t2_alt.png",
            "citadel_wall": "assets/items/pixel-32/armor/bracer/arm_t4.png",
            "phase_bulwark": "assets/items/pixel-32/armor/bracer/eva_def_t4.png",
            "starlit_focus": "assets/items/pixel-32/armor/bracer/es_blk_t4.png",
            "runic_scale_guard": "assets/items/pixel-32/armor/bracer/arm_eva_t4.png",
            "relic_kite": "assets/items/pixel-32/armor/bracer/arm_es_t4.png",
            "moon_barrier": "assets/items/pixel-32/armor/bracer/eva_es_t4.png",
            "moonphase_mitts": "assets/items/pixel-32/armor/gloves/mage_gloves_t4_alt.png",
            "starlight_grips": "assets/items/pixel-32/armor/gloves/climber_gloves_t5.png",
            "skirmish_greaves": "assets/items/pixel-32/armor/boots/scout_greaves_t3.png",
            "windguard_boots": "assets/items/pixel-32/armor/boots/scout_greaves_t2_alt.png",
            "sentinel_stride": "assets/items/pixel-32/armor/boots/scout_greaves_t4.png",
            "nightwatch_steps": "assets/items/pixel-32/armor/boots/scout_greaves_t5.png",
            "phase_treader": "assets/items/pixel-32/armor/boots/leather_shoes_t3_alt.png",
            "mistwalk_boots": "assets/items/pixel-32/armor/boots/moon_boots_t3.png",
            "moonstride_boots": "assets/items/pixel-32/armor/boots/moon_boots_t4.png",
            "starseeker_steps": "assets/items/pixel-32/armor/boots/moon_boots_t5.png",
            "saint_steps": "assets/items/pixel-32/armor/boots/guardian_greaves_t4.png",
            "archon_fists": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t5.png",
            "archon_strides": "assets/items/pixel-32/armor/boots/guardian_greaves_t5.png",
            "sage_amulet": "assets/items/pixel-v2/base/base-sage_amulet.png",
            "star_pendant": "assets/items/pixel-v2/base/base-star_pendant.png",
            "valor_amulet": "assets/items/pixel-v2/base/base-valor_amulet.png",
            "sageking_charm": "assets/items/pixel-v2/base/base-sageking_charm.png",
            "constellation_core": "assets/items/pixel-v2/base/base-constellation_core.png",
            "phase_boots": "assets/items/pixel-32/armor/boots/ritual_boots_t3.png",
            "warded_greaves": "assets/items/pixel-32/armor/boots/ritual_boots_t2.png",
            "bastion_striders": "assets/items/pixel-32/armor/boots/guardian_greaves_t3.png",
            "shadewrap_grips": "assets/items/pixel-32/armor/gloves/stalker_gloves_t4.png",
            "arcane_mitts": "assets/items/pixel-32/armor/gloves/mage_gloves_t4.png",
            "saint_mitts": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t4.png",
            "iron_tread": "assets/items/pixel-32/armor/boots/steel_boots_t5.png",
            "hawkstride_boots": "assets/items/pixel-32/armor/boots/leather_shoes_t4.png",
            "ghost_stride": "assets/items/pixel-32/armor/boots/leather_shoes_t5.png",
            "ether_steps": "assets/items/pixel-32/armor/boots/ritual_boots_t5.png",
            "ranger_bulwark_gloves": "assets/items/pixel-32/armor/gloves/scout_gloves_t3.png",
            "windguard_grips": "assets/items/pixel-32/armor/gloves/scout_gloves_t2_alt.png",
            "sentinel_claws": "assets/items/pixel-32/armor/gloves/scout_gloves_t4.png",
            "nightwatch_grasps": "assets/items/pixel-32/armor/gloves/scout_gloves_t5.png",
            "phasebound_gloves": "assets/items/pixel-32/armor/gloves/climber_gloves_t3.png",
            "mist_bind_mitts": "assets/items/pixel-32/armor/gloves/mage_gloves_t3.png",
            "saint_circlet": "assets/items/pixel-32/armor/helm/circlet_t2.png",
            "archon_barbute": "assets/items/pixel-32/armor/helm/barbute_t5.png",
            "dread_plate": "assets/items/pixel-32/armor/chest/heavy_cuirass_t5.png",
            "windrunner_coat": "assets/items/pixel-32/armor/chest/climber_coat_t5.png",
            "astral_robe": "assets/items/pixel-32/armor/chest/ritual_robe_t5.png",
            "cathedral_plate": "assets/items/pixel-32/armor/chest/guardian_cuirass_t4.png",
            "seraphim_aegis": "assets/items/pixel-32/armor/chest/heavy_cuirass_t5_alt.png",
            "skirmish_mail": "assets/items/pixel-32/armor/chest/stalker_leather_t3.png",
            "windplate_coat": "assets/items/pixel-32/armor/chest/climber_coat_t2.png",
            "sentinel_scale": "assets/items/pixel-32/armor/chest/scout_scale_t4.png",
            "nightwatch_harness": "assets/items/pixel-32/armor/chest/scout_scale_t5.png",
            "veilwoven_vest": "assets/items/pixel-32/armor/chest/duelist_vest_t3_alt.png",
            "mirage_link_robe": "assets/items/pixel-32/armor/chest/ritual_robe_t3.png",
            "moonlace_raiment": "assets/items/pixel-32/armor/chest/mage_coat_t4.png",
            "starseam_dress": "assets/items/pixel-32/armor/chest/mage_coat_t5.png",
            "warhands": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t4.png",
            "ranger_guard_helm": "assets/items/pixel-32/armor/helm/scout_helm_t2_alt.png",
            "mistwatch_hood": "assets/items/pixel-32/armor/helm/stalker_hood_t3.png",
            "phantom_guard_helm": "assets/items/pixel-32/armor/helm/scout_helm_t4.png",
            "nightward_crown": "assets/items/pixel-32/armor/helm/ritual_crown_t5_alt.png",
            "phase_sentinel_helm": "assets/items/pixel-32/armor/helm/halfmask_helm_t3.png",
            "mistweave_circlet": "assets/items/pixel-32/armor/helm/circlet_t3.png",
            "moonphase_visor": "assets/items/pixel-32/armor/helm/halfmask_helm_t4.png",
            "starlit_mask": "assets/items/pixel-32/armor/helm/halfmask_helm_t5.png",
            "obsidian_helm": "assets/items/pixel-32/armor/helm/barbute_t4.png",
            "guardian_helm": "assets/items/pixel-32/armor/helm/heavy_helm_t4.png",
            "moonveil_hood": "assets/items/pixel-32/armor/helm/leather_cap_t4.png",
            "oracle_circlet": "assets/items/pixel-32/armor/helm/circlet_t4_alt.png",
            "root_blade_fang": "assets/items/pixel-32/weapon/sword/e20_dagger.png",
            "echo_lance": "assets/items/pixel-32/weapon/greatsword/a07_slim_03.png",
            "spirit_call_wand": "assets/items/pixel-32/weapon/orb/summon_t3.png",
            "gravebind_scepter": "assets/items/pixel-32/weapon/orb/summon_t4.png",
            "astral_familiar_staff": "assets/items/pixel-32/weapon/orb/summon_t6.png",
            "chaos_realm_fang": "assets/items/pixel-32/weapon/sword/e16_pointed.png",
            "cosmos_prism_lance": "assets/items/pixel-32/weapon/greatsword/e11_zweihander.png",
            "templar_mail": "assets/items/pixel-32/armor/chest/guardian_cuirass_t3_alt.png",
            "consecrated_cuirass": "assets/items/pixel-32/armor/chest/guardian_cuirass_t3.png",
            "grip_gauntlets": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t2.png",
            "storm_touch": "assets/items/pixel-32/armor/gloves/mage_gloves_t2.png",
            "ward_gauntlets": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t2.png",
            "bastion_grips": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t3.png",
            "ranger_boots": "assets/items/pixel-32/armor/boots/stalker_boots_t2.png",
            "deadeye_boots": "assets/items/pixel-32/armor/boots/stalker_boots_t3.png",
            "war_helm": "assets/items/pixel-32/armor/helm/heavy_helm_t2.png",
            "bastion_helm": "assets/items/pixel-32/armor/helm/heavy_helm_t3.png",
            "void_crown": "assets/items/pixel-32/armor/helm/ritual_crown_t3.png",
            "gilded_barbute": "assets/items/pixel-32/armor/helm/barbute_t3_alt.png",
            "warded_sallet": "assets/items/pixel-32/armor/helm/ritual_crown_t2.png",
            "plate_mail": "assets/items/pixel-32/armor/chest/heavy_cuirass_t2.png",
            "fortress_plate": "assets/items/pixel-32/armor/chest/heavy_cuirass_t3.png",
            "astral_plate": "assets/items/pixel-32/armor/chest/scout_scale_t3.png",
            "archon_familiar_staff": "assets/items/pixel-32/weapon/orb/summon_t6_alt.png",
            "doomcleaver_blade": "assets/items/pixel-32/weapon/greatsword/e08_short.png",
            "apocalypse_greatblade": "assets/items/pixel-32/weapon/greatsword/e10_zweihander.png",
            "cyclone_glaive": "assets/items/pixel-32/weapon/greatsword/e04_slim.png",
            "tempestlord_lance": "assets/items/pixel-32/weapon/greatsword/e09_zweihander.png",
            "meteor_repeater": "assets/items/pixel-v2/base/base-meteor_repeater.png",
            "genesis_void_staff": "assets/items/pixel-32/weapon/orb/prism_t6.png",
            "cracked_flask": "assets/items/pixel-32/weapon/flask/blood_t1.png",
            "catalyst_flask": "assets/items/pixel-32/weapon/flask/poison_t2.png",
            "volatile_flask": "assets/items/pixel-32/weapon/flask/fire_t3.png",
            "alchemist_retort": "assets/items/pixel-32/weapon/flask/lightning_t5.png",
            "philosopher_flask": "assets/items/pixel-32/weapon/flask/blood_t6.png",
            "tin_censer": "assets/items/pixel-32/weapon/censer/censer_t1.png",
            "thundercloud_censer": "assets/items/pixel-32/weapon/censer/staff_t2_alt.png",
            "thunder_censer": "assets/items/pixel-32/weapon/censer/staff_t5_alt.png",
            "kindling_censer": "assets/items/pixel-32/weapon/censer/censer_t2.png",
            "bonfire_censer": "assets/items/pixel-32/weapon/censer/censer_t2_alt.png",
            "beacon_censer": "assets/items/pixel-32/weapon/censer/censer_t5.png",
            "stone_censer": "assets/items/pixel-32/weapon/censer/bell_t1.png",
            "bronze_censer": "assets/items/pixel-32/weapon/censer/bell_t2.png",
            "iron_censer": "assets/items/pixel-32/weapon/censer/bell_t3.png",
            "steel_censer": "assets/items/pixel-32/weapon/censer/bell_t4.png",
            "flail_censer": "assets/items/pixel-32/weapon/censer/bell_t5.png",
            "bellringer_censer": "assets/items/pixel-32/weapon/censer/bell_t6.png",
            "candle_censer": "assets/items/pixel-32/weapon/censer/censer_t3.png",
            "chandelier_censer": "assets/items/pixel-32/weapon/censer/censer_t5_alt.png",
            "relic_censer": "assets/items/pixel-32/weapon/censer/bell_t6_alt.png",
            "rod_censer": "assets/items/pixel-32/weapon/censer/staff_t3.png",
            "ironbolt_censer": "assets/items/pixel-32/weapon/censer/staff_t5.png",
            "thunderiron_censer": "assets/items/pixel-32/weapon/censer/saw_t6_alt.png",
            "firebolt_censer": "assets/items/pixel-32/weapon/censer/saw_t3.png",
            "firestorm_censer": "assets/items/pixel-32/weapon/censer/saw_t4.png",
            "skyfire_censer": "assets/items/pixel-32/weapon/censer/saw_t6.png",
            "incense_censer": "assets/items/pixel-32/weapon/censer/staff_t1.png",
            "ember_censer": "assets/items/pixel-32/weapon/censer/staff_t2.png",
            "chapel_censer": "assets/items/pixel-32/weapon/censer/staff_t4.png",
            "sunrise_censer": "assets/items/pixel-32/weapon/censer/staff_t6.png",
            "crescent_scimitar": "assets/items/pixel-32/weapon/sword/e24_curved.png",
            "blackiron_scimitar": "assets/items/pixel-32/weapon/sword/e26_curved.png",
            "eclipse_scimitar": "assets/items/pixel-32/weapon/sword/e17_pointed.png",
            "dull_greatsword": "assets/items/pixel-32/weapon/greatsword/a09_short_01.png",
            "iron_greatsword": "assets/items/pixel-32/weapon/greatsword/a10_short_02.png",
            "warden_greatsword": "assets/items/pixel-32/weapon/greatsword/e01_broad.png",
            "hunting_shortbow": "assets/items/pixel-v1/base/base-hunting_shortbow.png",
            "tempest_volley": "assets/items/pixel-v2/base/base-tempest_volley.png",
            "nova_rod": "assets/items/pixel-32/weapon/orb/arcane_t2.png",
            "rift_scepter": "assets/items/pixel-32/weapon/orb/chaos_t3.png",
            "void_archon_staff": "assets/items/pixel-32/weapon/orb/arcane_t5.png",
            "ember_wand": "assets/items/pixel-32/weapon/orb/fire_t3.png",
            "echo_focus": "assets/items/pixel-32/weapon/orb/cold_t4.png",
            "abyss_chant_staff": "assets/items/pixel-32/weapon/orb/chaos_t5.png",
            "needle_recurve": "assets/items/pixel-v2/base/base-needle_recurve.png",
            "spiritbound_wand": "assets/items/pixel-32/weapon/orb/summon_t3_alt.png",
            "seeker_railgun": "assets/items/pixel-v2/base/base-seeker_railgun.png",
            "ritual_familiar_staff": "assets/items/pixel-32/weapon/orb/summon_t5.png",
            "cloth_hood": "assets/items/pixel-32/armor/helm/cloth_hood_t1.png",
            "leather_vest": "assets/items/pixel-32/armor/chest/stalker_leather_t1.png",
            "hide_gloves": "assets/items/pixel-32/armor/gloves/stalker_gloves_t1.png",
            "rag_boots": "assets/items/pixel-32/armor/boots/cloth_boots_t1.png",
            "bone_amulet": "assets/items/pixel-v1/base/base-bone_amulet.png",
            "copper_ring": "assets/items/pixel-v1/base/base-copper_ring.png",
            "rope_belt": "assets/items/pixel-v1/base/base-rope_belt.png",
            "buckler_scrap": "assets/items/pixel-32/armor/bracer/arm_t1.png",
            "rusted_blade": "assets/items/pixel-32/weapon/sword/e14_basic.png",
            "apprentice_familiar_wand": "assets/items/pixel-32/weapon/orb/summon_t1.png",
            "hunter_axe": "assets/items/pixel-32/weapon/sword/e12_basic.png",
            "pact_familiar_wand": "assets/items/pixel-32/weapon/orb/summon_t2.png",
            "abyss_spear": "assets/items/pixel-32/weapon/greatsword/a05_slim_01.png",
            "bloodletter_blade": "assets/items/pixel-32/weapon/sword/e15_basic.png",
            "gale_fang_spear": "assets/items/pixel-32/weapon/greatsword/a06_slim_02.png",
            "executioner_blade": "assets/items/pixel-32/weapon/greatsword/e06_short.png",
            "tempest_pike": "assets/items/pixel-32/weapon/greatsword/e03_slim.png",
            "windlash_bow": "assets/items/pixel-v2/base/base-windlash_bow.png",
            "stormbolt_launcher": "assets/items/pixel-v2/base/base-stormbolt_launcher.png",
            "starfall_ballista": "assets/items/pixel-v2/base/base-starfall_ballista.png",
            "amber_amulet": "assets/items/pixel-v2/base/base-amber_amulet.png",
            "jade_amulet": "assets/items/pixel-v2/base/base-jade_amulet.png",
            "lapis_amulet": "assets/items/pixel-v2/base/base-lapis_amulet.png",
            "tree_ring_amulet": "assets/items/pixel-v2/base/base-tree_ring_amulet.png",
            "resin_amulet": "assets/items/pixel-v2/base/base-resin_amulet.png",
            "world_tree_leaf_amulet": "assets/items/pixel-v2/base/base-world_tree_leaf_amulet.png",
            "leather_knot_belt": "assets/items/pixel-v2/base/base-leather_knot_belt.png",
            "root_knot_sash": "assets/items/pixel-v2/base/base-root_knot_sash.png",
            "vine_chain_belt": "assets/items/pixel-v2/base/base-vine_chain_belt.png",
            "knot_ornament_belt": "assets/items/pixel-v2/base/base-knot_ornament_belt.png",
            "ruby_ring": "assets/items/pixel-v2/base/base-ruby_ring.png",
            "topaz_ring": "assets/items/pixel-v2/base/base-topaz_ring.png",
            "twin_stone_ring": "assets/items/pixel-v2/base/base-twin_stone_ring.png",
            "diamond_ring": "assets/items/pixel-v2/base/base-diamond_ring.png",
            "hunting_gauntlets": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t3_alt.png",
            "swift_wraps": "assets/items/pixel-32/armor/gloves/duelist_gloves_t3.png",
            "leech_grips": "assets/items/pixel-32/armor/gloves/ritual_gloves_t3.png",
            "rune_gloves": "assets/items/pixel-32/armor/gloves/ritual_gloves_t2.png",
            "sentry_greaves": "assets/items/pixel-32/armor/boots/guardian_greaves_t3_alt.png",
            "shade_treads": "assets/items/pixel-32/armor/boots/leather_shoes_t3.png",
            "sprout_boots": "assets/items/pixel-32/armor/boots/riding_boots_t3.png",
            "strongman_amulet": "assets/items/pixel-v2/base/base-strongman_amulet.png",
            "breeze_amulet": "assets/items/pixel-v2/base/base-breeze_amulet.png",
            "lore_amulet": "assets/items/pixel-v2/base/base-lore_amulet.png",
            "summoning_amulet": "assets/items/pixel-v2/base/base-summoning_amulet.png",
            "hawkeye_amulet": "assets/items/pixel-v2/base/base-hawkeye_amulet.png",
            "fireice_ring": "assets/items/pixel-v2/base/base-fireice_ring.png",
            "snowbolt_ring": "assets/items/pixel-v2/base/base-snowbolt_ring.png",
            "shade_ring": "assets/items/pixel-v2/base/base-shade_ring.png",
            "bloodstone_ring": "assets/items/pixel-v2/base/base-bloodstone_ring.png",
            "hide_rampart_belt": "assets/items/pixel-v2/base/base-hide_rampart_belt.png",
            "guard_sash": "assets/items/pixel-v2/base/base-guard_sash.png",
            "strongman_belt": "assets/items/pixel-v2/base/base-strongman_belt.png",
            "herbalist_sash": "assets/items/pixel-v2/base/base-herbalist_sash.png",
            "tracker_baldric": "assets/items/pixel-v2/base/base-tracker_baldric.png",
            "scholar_sash": "assets/items/pixel-v2/base/base-scholar_sash.png",
            "slayer_gauntlets": "assets/items/pixel-32/armor/gloves/guardian_gauntlets_t4.png",
            "executioner_gauntlets": "assets/items/pixel-32/armor/gloves/steel_gauntlets_t6_alt.png",
            "flurry_wraps": "assets/items/pixel-32/armor/gloves/duelist_gloves_t5.png",
            "tempest_wraps": "assets/items/pixel-32/armor/gloves/duelist_gloves_t6.png",
            "vampire_grips": "assets/items/pixel-32/armor/gloves/ritual_gloves_t5_alt.png",
            "nightfang_grips": "assets/items/pixel-32/armor/gloves/ritual_gloves_t5_alt.png",
            "runebound_gloves": "assets/items/pixel-32/armor/gloves/ritual_gloves_t5.png",
            "runeseared_gloves": "assets/items/pixel-32/armor/gloves/cloth_gloves_t6.png",
            "warden_greaves": "assets/items/pixel-32/armor/boots/guardian_greaves_t4.png",
            "bastion_greaves": "assets/items/pixel-32/armor/boots/steel_boots_t6_alt.png",
            "phantom_treads": "assets/items/pixel-32/armor/boots/stalker_boots_t5.png",
            "wraith_treads": "assets/items/pixel-32/armor/boots/leather_shoes_t6.png",
            "vigor_boots": "assets/items/pixel-32/armor/boots/riding_boots_t5.png",
            "lifebloom_boots": "assets/items/pixel-32/armor/boots/stalker_boots_t6.png",
            "giant_amulet": "assets/items/pixel-v2/base/base-giant_amulet.png",
            "titan_amulet": "assets/items/pixel-v2/base/base-titan_amulet.png",
            "gale_amulet": "assets/items/pixel-v2/base/base-gale_amulet.png",
            "tempest_amulet": "assets/items/pixel-v2/base/base-tempest_amulet.png",
            "wisdom_amulet": "assets/items/pixel-v2/base/base-wisdom_amulet.png",
            "abyss_wisdom_amulet": "assets/items/pixel-v2/base/base-abyss_wisdom_amulet.png",
            "pact_amulet": "assets/items/pixel-v2/base/base-pact_amulet.png",
            "covenant_pact_amulet": "assets/items/pixel-v2/base/base-covenant_pact_amulet.png",
            "eagle_amulet": "assets/items/pixel-v2/base/base-eagle_amulet.png",
            "flame_frost_ring": "assets/items/pixel-v2/base/base-flame_frost_ring.png",
            "frost_storm_ring": "assets/items/pixel-v2/base/base-frost_storm_ring.png",
            "tricolor_ring": "assets/items/pixel-v2/base/base-tricolor_ring.png",
            "void_ring": "assets/items/pixel-v2/base/base-void_ring.png",
            "blood_ring": "assets/items/pixel-v2/base/base-blood_ring.png",
            "prism_ring": "assets/items/pixel-v2/base/base-prism_ring.png",
            "rampart_belt": "assets/items/pixel-v2/base/base-rampart_belt.png",
            "warded_sash": "assets/items/pixel-v2/base/base-warded_sash.png",
            "champion_belt": "assets/items/pixel-v2/base/base-champion_belt.png",
            "alchemist_sash": "assets/items/pixel-v2/base/base-alchemist_sash.png",
            "hunter_baldric": "assets/items/pixel-v2/base/base-hunter_baldric.png",
            "archsage_sash": "assets/items/pixel-v2/base/base-archsage_sash.png",
            "centurion_helm": "assets/items/pixel-32/armor/helm/barbute_t3.png",
            "outpost_helm": "assets/items/pixel-32/armor/helm/scout_helm_t3.png",
            "sage_circlet": "assets/items/pixel-32/armor/helm/circlet_t5.png",
            "watchtower_helm": "assets/items/pixel-32/armor/helm/scout_helm_t5.png",
            "archsage_circlet": "assets/items/pixel-32/armor/helm/circlet_t6.png",
            "scholar_circlet": "assets/items/pixel-32/armor/helm/cloth_hood_t3.png",
            "conqueror_helm": "assets/items/pixel-32/armor/helm/heavy_helm_t6_alt.png",
            "skywatch_helm": "assets/items/pixel-32/armor/helm/stalker_hood_t6.png",
            "warlord_helm": "assets/items/pixel-32/armor/helm/barbute_t4.png",
            "galaxy_robe": "assets/items/pixel-32/armor/chest/ritual_robe_t6.png",
            "heartwood_jerkin": "assets/items/pixel-32/armor/chest/duelist_vest_t6.png",
            "stormrunner_coat": "assets/items/pixel-32/armor/chest/climber_coat_t6.png",
            "vow_mail": "assets/items/pixel-32/armor/chest/scout_scale_t5_alt.png",
            "doom_plate": "assets/items/pixel-32/armor/chest/heavy_cuirass_t5_alt.png"
        })
    })
});

// 바뀐 고유 이름(옛 이름 → 새 이름). 저장된 장비, 도감, 사냥 목표, 체이싱 기록은 불러올 때 새 이름으로 옮긴다(js/save-migrations.js
// renameRetiredUniques). 2026-10-10 사용자: 붉은 제단, 푸른 제단 최종 보스 이름을 바꾸며 그 고유도 바꿨다.
/** Weapon bases renamed to their category's noun (2026-10-23 사용자 "알맞은 이름 대검으로 바꿔", "무기 6종에 맞지 않는 분류도
 * 다 바꿀 필요가 있음"; 2026-10-26 곡도 → 한손검): old name → base id, for saved gear that has only its old base name. Ids stay. */
const WEAPON_BASE_LEGACY_NAMES = Object.freeze({
    '처형자의 검': 'executioner_blade',
    '잉걸 향로': 'ember_censer', // 2026-11-11 번개 향로가 화염처럼 읽혀 섬광 향로로
    '심연의 창': 'abyss_spear',
    '질풍 송곳창': 'gale_fang_spear',
    '메아리 창': 'echo_lance',
    '폭풍 장창': 'tempest_pike',
    '회오리 글레이브': 'cyclone_glaive',
    '태풍군주 창': 'tempestlord_lance',
    '우주계 프리즘 랜스': 'cosmos_prism_lance',
    '거목 망치': 'bigtree_maul',
    '고목 대망치': 'oak_maul',
    '세계파쇄 대망치': 'worldbreaker_maul',
    '녹슨 검': 'rusted_blade',
    '사냥꾼의 도끼': 'hunter_axe',
    '뿌리 송곳': 'root_blade_fang',
    '혈각 검': 'bloodletter_blade',
    '혼돈계 균열 송곳': 'chaos_realm_fang',
    '뱀이빨 크리스': 'fang_kris',
    '독니 크리스': 'venom_kris',
    '대사 크리스': 'serpent_kris',
    '녹슨 곡도': 'rusted_blade',
    '사냥꾼의 곡도': 'hunter_axe',
    '혈각 곡도': 'bloodletter_blade',
    '초승 곡도': 'crescent_scimitar',
    '흑철 곡도': 'blackiron_scimitar',
    '월식 곡도': 'eclipse_scimitar',
    '뿌리 곡도': 'root_blade_fang',
    '뱀이빨 곡도': 'fang_kris',
    '독니 곡도': 'venom_kris',
    '왕뱀 곡도': 'serpent_kris',
    '혼돈계 균열 곡도': 'chaos_realm_fang',
    '돌풍 장궁': 'windlash_bow',
    '바늘 리커브': 'needle_recurve',
    '폭전 발사기': 'stormbolt_launcher',
    '추적 레일건': 'seeker_railgun',
    '유성 발리스타': 'starfall_ballista',
    '폭풍 연사궁': 'tempest_volley',
    '유성 연사 발리스타': 'meteor_repeater',
    '사냥 장궁': 'hunting_longbow',
    '매의 장궁': 'hawk_longbow',
    '하늘사냥 장궁': 'skyhunter_longbow',
    '견습 사역봉': 'apprentice_familiar_wand',
    '계약 사역봉': 'pact_familiar_wand',
    '노바 로드': 'nova_rod',
    '정령 소환봉': 'spirit_call_wand',
    '잿불 완드': 'ember_wand',
    '영혼 결속봉': 'spiritbound_wand',
    '균열 홀': 'rift_scepter',
    '묘지 결속 홀': 'gravebind_scepter',
    '메아리 초점봉': 'echo_focus',
    '의식 사역마 지팡이': 'ritual_familiar_staff',
    '공허 대현자 지팡이': 'void_archon_staff',
    '심연 창가 지팡이': 'abyss_chant_staff',
    '성운 사역마 지팡이': 'astral_familiar_staff',
    '아콘 사역마 지팡이': 'archon_familiar_staff',
    '창세 공허 지팡이': 'genesis_void_staff',
    '번개 로드': 'spark_rod',
    '폭풍 로드': 'storm_rod',
    '뇌우 셉터': 'tempest_scepter',
});
// Saved base and slot IDs stay stable when shield equipment becomes arm guards (2026-10-23).
const ARM_GUARD_BASE_LEGACY_NAMES = Object.freeze({
    '고철 버클러': 'buckler_scrap',
    '철 버클러': 'iron_buckler',
    '직조 가드': 'woven_guard',
    '아이기스 포커스': 'aegis_focus',
    '비늘 방패': 'scale_guard',
    '수호 카이트': 'ward_kite',
    '안개 수호패': 'mist_guard',
    '타워 월': 'tower_wall',
    '신기루 가드': 'mirage_guard',
    '에테르 초점패': 'ether_focus',
    '용비늘 방패': 'drake_scale_guard',
    '사원 카이트': 'temple_kite',
    '장막 수호패': 'veil_guard',
    '성채 방벽': 'citadel_wall',
    '위상 불워크': 'phase_bulwark',
    '성광 초점패': 'starlit_focus',
    '룬비늘 방패': 'runic_scale_guard',
    '유물 카이트': 'relic_kite',
    '월영 배리어': 'moon_barrier',
    '금강 방벽': 'adamant_wall',
    '밤장막 가드': 'nightveil_guard',
    '아콘 초점패': 'archon_focus',
    '보루 이지스': 'bastion_aegis',
    '성소 이지스': 'sanctum_aegis',
    '성운 배리어': 'astral_barrier',
    '결투 원형방패': 'parry_round_t1',
    '응수 철방패': 'parry_iron_t4',
    '파수 룬방패': 'parry_rune_t8',
    '감시자의 방패': 'parry_sentinel_t12',
    '세라프 방패': 'parry_seraph_t16',
    '성계 응수방패': 'parry_astral_t20',
    '주문서 방패': 'spellbook_shield',
    '서약 방패': 'vow_shield',
    '이끼 방패': 'moss_shield',
    '주문 수호서': 'spellward_tome',
    '비전 방벽서': 'arcane_bulwark_tome',
    '맹세 방패': 'oath_shield',
    '성약 방패': 'covenant_shield',
    '생명벽 방패': 'lifewall_shield',
    '생명성벽 방패': 'lifecitadel_shield',
    '불멸 방패': 'gen__armor_t20_4',
    '들바람 방패': 'gen__evasion_t1_2',
    '표풍 방패': 'gen__evasion_t20_4',
    '수정 방패': 'gen__energyShield_t1_2',
    '천상 방패': 'gen__energyShield_t20_4',
    '신월 방패': 'gen__armor_evasion_t20_4',
    '성왕 방패': 'gen__armor_energyShield_t20_4',
    '월식 방패': 'gen__evasion_energyShield_t20_4'
});
const RENAMED_UNIQUES = Object.freeze({
    '아스트라의 파편': '아리안로드의 파편',
    '모르그란의 용광로 흉갑': '벨라-루의 용광로 흉갑',
    '탈라사의 해구 이빨': '비포르네우스의 해구 이빨',
    '빈 왕좌의 관': '엘라하의 왕관',
    // 2026-11-04 호박석이 뿌리가 되어(그루터기 함) 그 소켓의 허리띠 이름도 바꿨다. 효과 키 amberTime은 그대로다.
    '호박에 갇힌 시간': '뿌리에 얽힌 시간',
    // 2026-10-23 무기 이름을 대분류에 맞춤(사용자 "무기 6종에 맞지 않는 분류도 다 바꿀 필요가 있음")
    '폭풍 군단장의 창끝': '폭풍 군단장의 칼날',
    '해구 작살': '해구의 대검',
    '디프다르의 낫': '디프다르의 대검',
    '주벤샤말의 심판하는 창': '주벤샤말의 심판하는 검',
    '암반 분쇄기': '암반 분쇄검',
    '폭우의 석궁': '폭우의 단궁',
    '칠흑의 연사기': '칠흑의 단궁',
    '묘지종 사령홀': '묘지종 사령 오브',
    '칼날폭풍 지휘봉': '칼날폭풍 오브',
    '뭉툭한 사역 지팡이': '뭉툭한 사역 오브',
    '효율적인 아콘 사역마 지팡이': '효율적인 아콘 사역마 오브',
    '영겁의 마도서': '영겁의 오브',
    '메아리의 주문서': '메아리의 오브',
    '현자의 불꽃 증류기': '현자의 불꽃 플라스크',
    '총주교의 성화 장갑': '괴브니우의 성화 장갑', '포식자의 이빨띠': '케르눈노스의 이빨띠',
    '대사제의 성화 장갑': '괴브니우의 성화 장갑', '갉는 자의 이빨띠': '케르눈노스의 이빨띠',
    '찌그러진 생존 방패': '찌그러진 생존 완갑',
    '철벽의 심장판': '철벽의 팔고리',
    '접이식 방패': '접이식 완갑',
    '용비늘 방패': '용비늘의 완갑',
    '마지막 기도의 문': '마지막 기도의 결속',
    '성채의 문': '성채의 팔고리',
    '방패의 보답': '응수의 보답'
});

// Phase-1 extracted data (global compatibility).
/** @typedef {{name: string, slots: string[], reqTier: number, uniqueEffect: string, uniqueEffectKey: string,
 * uniqueEffectParams?: Record<string, number|string|boolean>, stats: {id:string,min:number,max:number}[],
 * syncEffectOnLoad?:boolean, ultraRare?:boolean, realmCodexOnly?:boolean, cosmosChase?:boolean, realm?:string, contentUnlock?:string,
 * dropOnly?:{type?:string,id?:string,bossId?:string,minFloor?:number,minTier?:number,bossDropChance?:number}}} UniqueEquipmentDefinition */
/** @type {UniqueEquipmentDefinition[]} */
const UNIQUE_DB = [
    { name: "첫 계약", slots: ["무기"], reqTier: 1, uniqueEffect: "소환수 최대 한도 +1", uniqueEffectKey: "summonCapBonus", uniqueEffectParams: { cap: 1 }, stats: [{ id: "summonFlatDmg", min: 4, max: 8 }, { id: "summonPctDmg", min: 12, max: 18 }, { id: "summonEfficiency", min: 6, max: 10 }, { id: 'summonResPen', min: 14.7, max: 16.8 }, { id: 'critDmg', min: 46.7, max: 53.1 }] },
    { name: "무리의 서약", slots: ["무기"], reqTier: 6, uniqueEffect: "소환수 최대 한도 +1", uniqueEffectKey: "summonCapBonus", uniqueEffectParams: { cap: 1 }, stats: [{ id: "summonPctDmg", min: 18, max: 28 }, { id: "summonHpPct", min: 16, max: 24 }, { id: "summonAspd", min: 8, max: 14 }, { id: "resAll", min: 6, max: 10 }, { id: 'elementalPctDmg', min: 30, max: 34.3 }, { id: 'minDmgRoll', min: 16, max: 18.1 }] },
    { name: "묘지종 사령 오브", slots: ["무기"], reqTier: 10, uniqueEffect: "소환수 사망 시 4초 동안 소환수 피해 +40%", uniqueEffectKey: "summonDeathDamageBuff", uniqueEffectParams: { pct: 40, duration: 4 }, stats: [{ id: "summonHpPct", min: 28, max: 42 }, { id: "summonPctDmg", min: 24, max: 36 }, { id: "summonEfficiency", min: 10, max: 16 }, { id: "resChaos", min: 10, max: 16 }, { id: 'summonCritDmg', min: 32, max: 36.3 }, { id: 'elementalPctDmg', min: 30, max: 34.3 }] },
    { name: "칼날폭풍 오브", slots: ["무기"], reqTier: 12, uniqueEffect: "소환수가 치명타 적중 시 4초 동안 소환수 공격 속도 +10% (3중첩)", uniqueEffectKey: "summonCritAspdStacks", uniqueEffectParams: { aspd: 10, maxStacks: 3, duration: 4 }, stats: [{ id: "summonAspd", min: 16, max: 24 }, { id: "summonCrit", min: 5, max: 8 }, { id: "summonCritDmg", min: 28, max: 45 }, { id: "summonPctDmg", min: 24, max: 36 }, { id: "summonResPen", min: 4, max: 7 }] },
    { name: "뭉툭한 사역 오브", slots: ["무기"], reqTier: 15, uniqueEffect: "소환수의 비-치명타 피해 없음", uniqueEffectKey: "summonNonCritNoDamage", stats: [{ id: "summonPctDmg", min: 38, max: 56 }, { id: "summonCritDmg", min: 50, max: 80 }, { id: "summonCrit", min: 40, max: 60 }, { id: "summonEfficiency", min: 14, max: 22 }, { id: "resAll", min: 8, max: 14 }] },
    { name: "효율적인 아콘 사역마 오브", slots: ["무기"], reqTier: 16, uniqueEffect: "소환수 최대 한도 +2", uniqueEffectKey: "summonCapBonus", uniqueEffectParams: { cap: 2 }, stats: [{ id: "summonPctDmg", min: 45, max: 68 }, { id: "summonEfficiency", min: 18, max: 30 }, { id: "summonHpPct", min: 24, max: 38 }, { id: "summonAspd", min: 12, max: 20 }, { id: "summonCritDmg", min: 35, max: 60 }, { id: "resAll", min: 10, max: 16 }] },
    { name: "새끼 사역마의 인장", slots: ["반지"], reqTier: 6, uniqueEffect: "소환수 효율 +10%", uniqueEffectKey: "summonEfficiencyBonus", uniqueEffectParams: { pct: 10 }, stats: [{ id: "summonPctDmg", min: 16, max: 24 }, { id: "summonHpPct", min: 16, max: 24 }, { id: "resAll", min: 6, max: 10 }, { id: "leech", min: 0.4, max: 0.8 }, { id: 'summonFlatDmg', min: 29.3, max: 33.6 }, { id: 'summonEfficiency', min: 22.7, max: 25.9 }] },
    { name: "군주의 오른손 고리", slots: ["반지"], reqTier: 15, uniqueEffect: "오른쪽에 장착 시 소환수 최대 한도 +1", uniqueEffectKey: "rightRingSummonCap", uniqueEffectParams: { cap: 1 }, stats: [{ id: "summonPctDmg", min: 26, max: 40 }, { id: "summonEfficiency", min: 14, max: 22 }, { id: "summonCrit", min: 5, max: 8 }, { id: "summonCritDmg", min: 25, max: 45 }, { id: "crit", min: 4, max: 7 }, { id: "resAll", min: 8, max: 14 }] },
    { name: "찌그러진 생존 완갑", slots: ["방패"], reqTier: 1, uniqueEffect: "받는 피해 감소 +2%", uniqueEffectKey: "genericTakenDamageReducePct", uniqueEffectParams: { pct: 2 }, stats: [{ id: "armor", min: 50, max: 80 }, { id: "flatHp", min: 25, max: 40 }, { id: "resAll", min: 3, max: 6 }, { id: 'energyShieldPct', min: 30.7, max: 34.9 }, { id: 'regen', min: 0.73, max: 0.84 }] },
    { name: "철벽의 팔고리", slots: ["방패"], reqTier: 8, uniqueEffect: "막기 확률 +5%", uniqueEffectKey: "uniqueBlockChance", uniqueEffectParams: { chance: 5 }, stats: [{ id: "armor", min: 150, max: 220 }, { id: "armorPct", min: 20, max: 30 }, { id: "flatHp", min: 60, max: 90 }, { id: "dr", min: 5, max: 8 }, { id: 'evasionPct', min: 30.7, max: 34.9 }, { id: 'regen', min: 0.73, max: 0.84 }] },
    { name: "접이식 완갑", slots: ["방패"], reqTier: 8, uniqueEffect: "비껴내기 피해 감소 +5%", uniqueEffectKey: "uniqueDeflectDamageReduce", uniqueEffectParams: { pct: 5 }, stats: [{ id: "evasion", min: 120, max: 200 }, { id: "evasionPct", min: 20, max: 30 }, { id: "deflectChance", min: 5, max: 10 }, { id: "move", min: 6, max: 10 }, { id: 'resAll', min: 15.3, max: 17.5 }, { id: 'flatHp', min: 76.7, max: 87.3 }] },
    { name: "흰 가시의 반월", slots: ["방패"], reqTier: 8, uniqueEffect: "막기 확률 +6%", uniqueEffectKey: "uniqueBlockChance", uniqueEffectParams: { chance: 6 }, stats: [{ id: "blockChanceMax", min: 2, max: 2 }, { id: "aspd", min: 6, max: 10 }, { id: "move", min: 5, max: 8 }, { id: "flatHp", min: 35, max: 55 }] },
    { name: "별빛 응축기", slots: ["방패"], reqTier: 12, uniqueEffect: "막아낼 시 에너지 보호막의 2% 회복", uniqueEffectKey: "blockRecoverEnergyShieldPct", uniqueEffectParams: { pct: 2 }, stats: [{ id: "energyShield", min: 140, max: 220 }, { id: "energyShieldPct", min: 24, max: 36 }, { id: "energyShieldRegen", min: 12, max: 20 }, { id: "blockChanceMax", min: 3, max: 3 }, { id: "resAll", min: 8, max: 14 }] },
    { name: "용비늘의 완갑", slots: ["방패"], reqTier: 12, uniqueEffect: "적 2명 이상일 때 받는 피해 감소 +10%", uniqueEffectKey: "uniqueTakenReduceWhen2Enemies", uniqueEffectParams: { pct: 10 }, stats: [{ id: "armor", min: 120, max: 180 }, { id: "evasion", min: 110, max: 170 }, { id: "dr", min: 4, max: 7 }, { id: "ds", min: 5, max: 8 }, { id: "meleePctDmg", min: 18, max: 28 }] },
    { name: "성소의 맹세", slots: ["방패"], reqTier: 12, uniqueEffect: "최대 원소 저항 +2%", uniqueEffectKey: "uniqueMaxResAll", uniqueEffectParams: { pct: 2 }, stats: [{ id: "armor", min: 120, max: 180 }, { id: "energyShield", min: 100, max: 160 }, { id: "flatHp", min: 70, max: 110 }, { id: "resAll", min: 10, max: 16 }, { id: "regen", min: 1.0, max: 1.6 }] },
    { name: "달그림자", slots: ["방패"], reqTier: 12, uniqueEffect: "비껴내기 성공 시 3초 동안 은신 상태 부여, 은신 상태는 이동 속도 +20%, 회피 +20%, 치명타 피해 배율 +20%", uniqueEffectKey: "deflectGrantShadowStealth", uniqueEffectParams: { duration: 3, move: 20, evasionPct: 20, critDmg: 20 }, stats: [{ id: "evasion", min: 120, max: 180 }, { id: "energyShield", min: 100, max: 160 }, { id: "crit", min: 5, max: 8 }, { id: "resPen", min: 5, max: 8 }, { id: "deflectChance", min: 8, max: 14 }] },
    { name: "아스트랄 수호성", slots: ["방패"], reqTier: 16, uniqueEffect: "받는 카오스 피해 감소 +15%", uniqueEffectKey: "chaosTakenDamageReducePct", uniqueEffectParams: { pct: 15 }, stats: [{ id: "evasion", min: 180, max: 260 }, { id: "energyShield", min: 160, max: 240 }, { id: "evasionPct", min: 22, max: 34 }, { id: "energyShieldPct", min: 22, max: 34 }, { id: "resAll", min: 12, max: 18 }, { id: "dotTakenDamageReducePct", min: 8, max: 12 }] },
    { name: "마지막 기도의 결속", slots: ["방패"], reqTier: 16, uniqueEffect: "막아낼 시 에너지 보호막의 4% 회복", uniqueEffectKey: "blockRecoverEnergyShieldPct", uniqueEffectParams: { pct: 4 }, stats: [{ id: "blockChanceMax", min: 4, max: 4 }, { id: "energyShield", min: 100, max: 150 }, { id: "resAll", min: 8, max: 12 }, { id: "energyShieldRegen", min: 8, max: 14 }] },
    { name: "새벽 현자 후드", slots: ["투구"], reqTier: 1, uniqueEffect: "모든 스킬룬 레벨 +1", uniqueEffectKey: "uniqueGemLevelBonus", uniqueEffectParams: { level: 1 }, stats: [{ id: "energyShield", min: 45, max: 70 }, { id: "spellFlatPct", min: 8, max: 14 }, { id: "resAll", min: 4, max: 8 }, { id: 'dr', min: 14.7, max: 16.8 }, { id: 'energyShieldPct', min: 30.7, max: 34.9 }] },
    { name: "맹세의 바르부트", slots: ["투구"], reqTier: 4, uniqueEffect: "받는 피해 감소 +3%", uniqueEffectKey: "genericTakenDamageReducePct", uniqueEffectParams: { pct: 3 }, stats: [{ id: "armor", min: 70, max: 110 }, { id: "energyShield", min: 60, max: 100 }, { id: "flatHp", min: 35, max: 55 }, { id: "resAll", min: 6, max: 10 }, { id: 'evasionPct', min: 30.7, max: 34.9 }, { id: 'pctHp', min: 22.7, max: 25.9 }] },
    { name: "사제의 왕관", slots: ["투구"], reqTier: 8, uniqueEffect: "받은 피해의 25%를 4초에 걸쳐 생명력으로 회생", uniqueEffectKey: "lifeRecoupTakenDamage", uniqueEffectParams: { pct: 25, duration: 4 }, stats: [{ id: "energyShield", min: 100, max: 150 }, { id: "resAll", min: 12, max: 20 }, { id: "elementalPctDmg", min: 18, max: 28 }, { id: "resPen", min: 4, max: 7 }, { id: "critDmg", min: 20, max: 35 }] },
    { name: "철면피", slots: ["투구"], reqTier: 9, uniqueEffect: "출혈에 면역", uniqueEffectKey: "immuneBleed", stats: [{ id: "armor", min: 130, max: 190 }, { id: "armorPct", min: 18, max: 28 }, { id: "flatHp", min: 50, max: 80 }, { id: "dr", min: 4, max: 7 }, { id: 'critDmg', min: 46.7, max: 53.1 }, { id: 'evasionPct', min: 30.7, max: 34.9 }] },
    { name: "생존자의 외투", slots: ["갑옷"], reqTier: 1, uniqueEffect: "적 1명일 때 받는 피해 감소 +4%", uniqueEffectKey: "uniqueTakenReduceWhen1Enemy", uniqueEffectParams: { pct: 4 }, stats: [{ id: "evasion", min: 40, max: 100 }, { id: "flatHp", min: 40, max: 65 }, { id: "move", min: 4, max: 7 }, { id: 'resAll', min: 15.3, max: 17.5 }, { id: 'pctHp', min: 22.7, max: 25.9 }] },
    { name: "종탑지기의 낡은 갑옷", slots: ["갑옷"], reqTier: 4, uniqueEffect: "생명력의 10%만큼을 에너지 보호막으로 획득", uniqueEffectKey: "lifePctAsEnergyShield", uniqueEffectParams: { pct: 10 }, stats: [{ id: "armor", min: 120, max: 180 }, { id: "energyShield", min: 90, max: 140 }, { id: "resAll", min: 7, max: 12 }, { id: "dr", min: 3, max: 5 }, { id: 'energyShieldPct', min: 30.7, max: 34.9 }, { id: 'armorPct', min: 30.7, max: 34.9 }] },
    { name: "별무리", slots: ["갑옷"], reqTier: 8, uniqueEffect: "연속 타격 +8%, 스킬 타겟 수 +1", uniqueEffectKey: "dsAndTargetAnyBonus", uniqueEffectParams: { ds: 8, target: 1 }, stats: [{ id: "armor", min: 120, max: 180 }, { id: "evasion", min: 120, max: 180 }, { id: "resAll", min: 10, max: 16 }, { id: "critDmg", min: 18, max: 30 }, { id: "aspd", min: 6, max: 10 }] },
    { name: "맹독 외투", slots: ["갑옷"], reqTier: 9, syncEffectOnLoad: true, uniqueEffect: "중독 피해 25% 증폭" + "\n화염 적중 시 중독 1개를 소모해 남은 피해 중 최대 1초분을 대상과 2칸 내 다른 적 둘에게 화염으로 줍니다.", uniqueEffectKey: "poisonDamageMorePct", uniqueEffectParams: { reaction: 'combust', pct: 25 }, stats: [{ id: "evasion", min: 130, max: 200 }, { id: "poisonChance", min: 12, max: 20 }, { id: "chaosPctDmg", min: 18, max: 28 }, { id: "resChaos", min: 10, max: 16 }, { id: "dotPctDmg", min: 10, max: 18 }] },
    { name: "조류의 수호흉갑", slots: ["갑옷"], reqTier: 11, uniqueEffect: "동결에 면역", uniqueEffectKey: "immuneFreeze", stats: [{ id: "flatHp", min: 90, max: 135 }, { id: "resC", min: 16, max: 24 }, { id: "dotTakenDamageReducePct", min: 8, max: 12 }, { id: "regen", min: 1.0, max: 1.6 }, { id: "resAll", min: 8, max: 14 }] },
    { name: "숨은 칼날 장갑", slots: ["장갑"], reqTier: 1, uniqueEffect: "최소 피해 보정 +5%", uniqueEffectKey: "uniqueMinDmgRoll", uniqueEffectParams: { pct: 5 }, stats: [{ id: "aspd", min: 8, max: 12 }, { id: "evasion", min: 35, max: 60 }, { id: "crit", min: 2, max: 4 }, { id: 'ds', min: 23.3, max: 26.5 }, { id: 'regen', min: 0.73, max: 0.84 }] },
    { name: "보호장갑", slots: ["장갑"], reqTier: 4, uniqueEffect: "막기 확률 +4%", uniqueEffectKey: "uniqueBlockChance", uniqueEffectParams: { chance: 4 }, stats: [{ id: "armor", min: 55, max: 90 }, { id: "energyShield", min: 45, max: 80 }, { id: "resAll", min: 5, max: 9 }, { id: "dr", min: 2, max: 4 }, { id: 'pctHp', min: 22.7, max: 25.9 }, { id: 'energyShieldPct', min: 30.7, max: 34.9 }] },
    { name: "잔류전류", slots: ["장갑"], reqTier: 8, uniqueEffect: "타격이 항상 감전 부여", uniqueEffectKey: "alwaysShock", stats: [{ id: "aspd", min: 12, max: 18 }, { id: "crit", min: 5, max: 8 }, { id: "lightPctDmg", min: 18, max: 28 }, { id: "shockEffect", min: 20, max: 35 }, { id: "resL", min: 10, max: 16 }] },
    { name: "번개 강타", slots: ["장갑"], reqTier: 10, uniqueEffect: "감전된 적 타격 시 피해 +50%", uniqueEffectKey: "hitShockedEnemyDamageMorePct", uniqueEffectParams: { pct: 50 }, stats: [{ id: "aspd", min: 12, max: 18 }, { id: "resL", min: 12, max: 20 }, { id: "lightPctDmg", min: 20, max: 32 }, { id: "ds", min: 6, max: 10 }, { id: "critDmg", min: 20, max: 34 }] },
    { name: "헝겊 순례자", slots: ["신발"], reqTier: 1, uniqueEffect: "경험치 획득 +5%", uniqueEffectKey: "xpGainPct", uniqueEffectParams: { pct: 5 }, stats: [{ id: "move", min: 12, max: 16 }, { id: "energyShield", min: 35, max: 60 }, { id: "regen", min: 0.5, max: 0.9 }, { id: 'evasionPct', min: 30.7, max: 34.9 }, { id: 'flatHp', min: 76.7, max: 87.3 }] },
    { name: "추적자", slots: ["신발"], reqTier: 4, uniqueEffect: "적에게 다가가는 동안 이동 속도 +40%", uniqueEffectKey: "pursuitMoveSpeed", uniqueEffectParams: { pct: 40 }, syncEffectOnLoad: true, stats: [{ id: "move", min: 14, max: 20 }, { id: "evasion", min: 70, max: 110 }, { id: "energyShield", min: 60, max: 100 }, { id: "resPen", min: 3, max: 5 }, { id: 'evasionPct', min: 30.7, max: 34.9 }, { id: 'flatHp', min: 76.7, max: 87.3 }] },
    { name: "명사수의 경보", slots: ["신발"], reqTier: 8, uniqueEffect: "투사체 스킬 타겟 수 +1", uniqueEffectKey: "projectileTargetBonus", uniqueEffectParams: { target: 1 }, stats: [{ id: "move", min: 16, max: 22 }, { id: "evasion", min: 100, max: 160 }, { id: "crit", min: 5, max: 8 }, { id: "projectilePctDmg", min: 18, max: 28 }, { id: 'projectileExtraChance', min: 50, max: 50 }] },
    { name: "태양의 불길", slots: ["신발"], reqTier: 10, uniqueEffect: "점화 피해 25% 증폭", uniqueEffectKey: "igniteDamageMorePct", uniqueEffectParams: { pct: 25 }, stats: [{ id: "move", min: 18, max: 24 }, { id: "resF", min: 14, max: 22 }, { id: "firePctDmg", min: 20, max: 32 }, { id: "igniteChance", min: 10, max: 18 }, { id: "aspd", min: 8, max: 12 }] },
    { name: "핏빛 톱날", slots: ["무기"], reqTier: 1, syncEffectOnLoad: true, uniqueEffect: "출혈 중인 적에게 주는 피해 +10%" + "\n물리 주요 스킬 적중 시 출혈의 남은 시간 중 최대 1초를 소모해 그 피해를 즉시 줍니다.", uniqueEffectKey: "realmBleedingEnemyDamageMore", uniqueEffectParams: { reaction: 'harvest', morePct: 10 }, stats: [{ id: "flatDmg", min: 12, max: 18 }, { id: "leech", min: 0.8, max: 1.2 }, { id: "minDmgRoll", min: 4, max: 7 }, { id: "aspd", min: 4, max: 7 }, { id: 'elementalPctDmg', min: 30, max: 34.3 }, { id: 'physPctDmg', min: 30, max: 34.3 }] },
    { name: "순풍의 장화", slots: ["신발"], reqTier: 1, syncEffectOnLoad: true, uniqueEffect: "투사체 공격 시 8% 확률로 투사체 +1" + "\n감전된 적에게 투사체 적중 시 3칸 내 감전된 다른 적에게 적중 피해의 35%가 최대 두 번 연쇄합니다.", uniqueEffectKey: "projectileExtraShotChance", uniqueEffectParams: { reaction: 'relay', chance: 8, shots: 1 }, stats: [{ id: "move", min: 14, max: 18 }, { id: "projectilePctDmg", min: 8, max: 12 }, { id: "aspd", min: 3, max: 6 }, { id: "evasionPct", min: 6, max: 10 }, { id: 'resPen', min: 6, max: 6.9 }, { id: 'energyShieldPct', min: 30.7, max: 34.9 }] },
    { name: "도둑의 반지", slots: ["반지"], reqTier: 2, uniqueEffect: "카오스 피해의 4%를 즉시 생명력으로 흡수", uniqueEffectKey: "realmChaosDamageInstantLeech", uniqueEffectParams: { pct: 4 }, stats: [{ id: "leech", min: 1.4, max: 2.0 }, { id: "chaosPctDmg", min: 14, max: 22 }, { id: "resAll", min: 5, max: 9 }, { id: "move", min: 4, max: 7 }, { id: "crit", min: 1, max: 3 }] },
    { name: "군단 지휘관의 투구", slots: ["투구"], reqTier: 3, uniqueEffect: "연속 타격 +3%, 스킬 대상 수 +1", uniqueEffectKey: "dsAndTargetAnyBonus", uniqueEffectParams: { ds: 3, target: 1 }, stats: [{ id: "flatHp", min: 38, max: 50 }, { id: "aoePctDmg", min: 10, max: 16 }, { id: "dr", min: 3, max: 5 }, { id: "resAll", min: 5, max: 8 }, { id: 'regen', min: 0.73, max: 0.84 }, { id: 'crit', min: 3.7, max: 4.2 }] },
    { name: "사냥개의 발톱", slots: ["장갑"], reqTier: 4, uniqueEffect: "최소 피해 보정 +5%", uniqueEffectKey: "uniqueMinDmgRoll", uniqueEffectParams: { pct: 5 }, stats: [{ id: "aspd", min: 12, max: 18 }, { id: "ds", min: 8, max: 12 }, { id: "minDmgRoll", min: 3, max: 6 }, { id: "crit", min: 2, max: 4 }, { id: 'flatHp', min: 76.7, max: 87.3 }, { id: 'meleePctDmg', min: 30, max: 34.3 }] },
    { name: "현자의 시선", slots: ["목걸이"], reqTier: 5, uniqueEffect: "부적 저주 지속시간 +25%, 저주 간격 −5%", uniqueEffectKey: "conditionManual", uniqueEffectParams: { durationPct: 25, cdrPct: 5 }, stats: [{ id: "gemLevel", min: 1, max: 1 }, { id: "suppCap", min: 1, max: 1 }, { id: "elementalPctDmg", min: 12, max: 18 }, { id: "resAll", min: 6, max: 10 }, { id: 'resPen', min: 6, max: 6.9 }, { id: 'firePctDmg', min: 22.7, max: 25.9 }] },
    { name: "분광 고리", slots: ["반지"], reqTier: 6, uniqueEffect: "연속 타격 시 적 원소 저항 -1% (최대 -8%)", uniqueEffectKey: "stackingElementalResDownOnHit", uniqueEffectParams: { perHit: 1, max: 8 }, stats: [{ id: "resAll", min: 10, max: 14 }, { id: "crit", min: 4, max: 6 }, { id: "elementalPctDmg", min: 10, max: 16 }, { id: "resPen", min: 3, max: 5 }, { id: 'flatHp', min: 76.7, max: 87.3 }, { id: 'chaosPctDmg', min: 22.7, max: 25.9 }] },
    { name: "백목의 심갑", slots: ["갑옷"], reqTier: 7, uniqueEffect: "최대 생명력 +10%", uniqueEffectKey: "realmMaxHpPct", uniqueEffectParams: { pctHp: 10 }, stats: [{ id: "flatHp", min: 150, max: 205 }, { id: "pctHp", min: 14, max: 22 }, { id: "regen", min: 1.0, max: 1.5 }, { id: "dr", min: 4, max: 6 }, { id: "resF", min: 10, max: 16 }] },
    { name: "절단자의 송곳니", slots: ["무기"], reqTier: 7, uniqueEffect: "최대 피해 롤 130% 이상 타격 시 피해 50% 추가 타격 1회", uniqueEffectKey: "maxRollBonusHit", stats: [{ id: "flatDmg", min: 22, max: 30 }, { id: "physIgnore", min: 8, max: 12 }, { id: "physPctDmg", min: 18, max: 26 }, { id: "critDmg", min: 14, max: 20 }, { id: 'elementalPctDmg', min: 30, max: 34.3 }, { id: 'maxDmgRoll', min: 16, max: 18.1 }] },
    { name: "불멸의 띠", slots: ["허리띠"], reqTier: 8, uniqueEffect: "받은 피해의 15%를 4초에 걸쳐 생명력으로 회생", uniqueEffectKey: "lifeRecoupTakenDamage", uniqueEffectParams: { pct: 15, duration: 4 }, stats: [{ id: "dr", min: 6, max: 9 }, { id: "flatHp", min: 70, max: 95 }, { id: "resChaos", min: 8, max: 12 }, { id: "regen", min: 0.7, max: 1.2 }, { id: 'evasionPct', min: 30.7, max: 34.9 }, { id: 'resAll', min: 15.3, max: 17.5 }] },
    { name: "분광 천칭", slots: ["목걸이"], reqTier: 8, uniqueEffect: "최소/최대 피해 보정 차이만큼 피해 증가", uniqueEffectKey: "rollGapDamagePct", stats: [{ id: "resPen", min: 8, max: 12 }, { id: "elementalPctDmg", min: 18, max: 26 }, { id: "resAll", min: 8, max: 12 }, { id: "crit", min: 3, max: 5 }, { id: 'flatHp', min: 76.7, max: 87.3 }, { id: 'critDmg', min: 46.7, max: 53.1 }] },
    { name: "광전사의 손길", slots: ["장갑"], reqTier: 9, uniqueEffect: "최대 피해가 아닌 공격의 피해 +12%", uniqueEffectKey: "underdogNonMaxRollMorePct", uniqueEffectParams: { pct: 12 }, stats: [{ id: "aspd", min: 14, max: 20 }, { id: "ds", min: 10, max: 14 }, { id: "meleePctDmg", min: 18, max: 26 }, { id: "flatHp", min: 40, max: 65 }, { id: 'armorPct', min: 30.7, max: 34.9 }, { id: 'pctHp', min: 22.7, max: 25.9 }] },
    { name: "별의 파괴자", slots: ["무기"], reqTier: 10, uniqueEffect: "최대 피해 롤 140% 이상 시 15% 확률로 2배 피해", uniqueEffectKey: "ceilingSmashDouble", stats: [{ id: "flatDmg", min: 40, max: 56 }, { id: "physPctDmg", min: 46, max: 62 }, { id: "critDmg", min: 36, max: 48 }, { id: "physIgnore", min: 8, max: 12 }, { id: "maxDmgRoll", min: 6, max: 10 }] },
    { name: "균열 사냥꾼", slots: ["장갑"], reqTier: 11, uniqueEffect: "최소/최대 피해 보정 차이만큼 치명타 피해와 연속 타격 증가", uniqueEffectKey: "rollGapCritAndDs", stats: [{ id: "physIgnore", min: 8, max: 12 }, { id: "aspd", min: 12, max: 18 }, { id: "meleePctDmg", min: 20, max: 30 }, { id: "maxDmgRoll", min: 4, max: 8 }, { id: 'flatHp', min: 83.3, max: 94 }, { id: 'crit', min: 4, max: 4.5 }] },
    { name: "장례지기의 관", slots: ["투구"], reqTier: 11, uniqueEffect: "적 처치 시 8% 확률로 생명력 12% 시체 폭발", uniqueEffectKey: "corpseExplodeOnKill", uniqueEffectParams: { chance: 8, lifePct: 12 }, stats: [{ id: "aoePctDmg", min: 24, max: 34 }, { id: "critDmg", min: 30, max: 45 }, { id: "flatHp", min: 60, max: 82 }, { id: 'evasionPct', min: 33.3, max: 37.6 }, { id: 'dr', min: 16, max: 18.1 }] },
    { name: "심연의 굴레", slots: ["목걸이"], reqTier: 12, uniqueEffect: "적 처치 후 6초간 흡혈 효율 +60%", uniqueEffectKey: "leechEfficiencyOnKill", uniqueEffectParams: { duration: 6, efficiencyPct: 60 }, stats: [{ id: "chaosPctDmg", min: 24, max: 34 }, { id: "resChaos", min: 12, max: 18 }, { id: "leech", min: 1.0, max: 1.4 }, { id: 'dotPctDmg', min: 26.7, max: 29.9 }, { id: 'resAll', min: 18, max: 20.1 }] },
    { name: "공허의 첨탑", slots: ["반지"], reqTier: 12, uniqueEffect: "타격 시 적 카오스 저항 -1% (최대 10중첩)", uniqueEffectKey: "hitApplyChaosResDown", uniqueEffectParams: { perHit: 1, maxStacks: 10 }, stats: [{ id: "resPen", min: 7, max: 11 }, { id: "chaosPctDmg", min: 18, max: 28 }, { id: "crit", min: 4, max: 7 }, { id: 'dotPctDmg', min: 26.7, max: 29.9 }, { id: 'resChaos', min: 22.7, max: 25.3 }] },
    { name: "무명의 맹세", slots: ["갑옷"], reqTier: 13, uniqueEffect: "받는 피해 5% 감소 (보스에게는 8%)", uniqueEffectKey: "guardianArmor", uniqueEffectParams: { takenLessPct: 5, bossTakenLessPct: 8 }, stats: [{ id: "flatHp", min: 185, max: 250 }, { id: "resAll", min: 14, max: 20 }, { id: "dr", min: 10, max: 14 }, { id: "regen", min: 1.2, max: 2.0 }, { id: "resChaos", min: 10, max: 16 }] },
    { name: "균열추", slots: ["무기"], reqTier: 14, uniqueEffect: "적 처치 시 초과 피해를 주변 적에게 전달", uniqueEffectKey: "overkillSplash", stats: [{ id: "flatDmg", min: 34, max: 44 }, { id: "aoePctDmg", min: 24, max: 32 }, { id: "crit", min: 6, max: 10 }, { id: 'resPen', min: 7.1, max: 7.9 }, { id: 'elementalPctDmg', min: 35.3, max: 39.6 }] },
    { name: "여명의 결속", slots: ["허리띠"], reqTier: 15, uniqueEffect: "생명력 재생 속도 +15%, 생명력 재생 +1%", uniqueEffectKey: "realmRegenRateAndRegen", uniqueEffectParams: { regenRatePct: 15, regen: 1 }, stats: [{ id: "pctHp", min: 16, max: 24 }, { id: "regen", min: 1.0, max: 1.6 }, { id: "resAll", min: 8, max: 12 }, { id: 'evasionPct', min: 36, max: 40.3 }, { id: 'dr', min: 17.3, max: 19.5 }] },
    { name: "화염 군주의 숨결", slots: ["목걸이"], reqTier: 12, uniqueEffect: "점화 피해 20% 증폭", uniqueEffectKey: "igniteDamageMorePct", uniqueEffectParams: { pct: 20 }, stats: [{ id: "firePctDmg", min: 20, max: 30 }, { id: "resF", min: 18, max: 26 }] },
    { name: "서리 여제의 인장", slots: ["반지"], reqTier: 12, syncEffectOnLoad: true, uniqueEffect: "동결에 면역" + "\n내려베기로 동결을 깨면 2칸 내 다른 적 최대 넷에게 적중 피해의 55%를 냉기로 줍니다.", uniqueEffectKey: "immuneFreeze", uniqueEffectParams: { reaction: 'shatter' }, stats: [{ id: "coldPctDmg", min: 20, max: 30 }, { id: "resC", min: 18, max: 26 }] },
    { name: "폭풍 군단장의 칼날", slots: ["무기"], reqTier: 13, uniqueEffect: "타격이 항상 감전을 부여", uniqueEffectKey: "alwaysShock", stats: [{ id: "lightPctDmg", min: 24, max: 34 }, { id: "crit", min: 8, max: 12 }] },
    { name: "창공의 사슬", slots: ["허리띠"], reqTier: 14, uniqueEffect: "이동 속도 +8%, 공격/시전 속도 +6%", uniqueEffectKey: "cosmosSpeedBurst", uniqueEffectParams: { move: 8, aspd: 6 }, stats: [{ id: "move", min: 14, max: 20 }, { id: "elementalPctDmg", min: 20, max: 30 }] },
    { name: "타락한 심장석", slots: ["갑옷"], reqTier: 15, uniqueEffect: "받는 카오스 피해 10% 감소", uniqueEffectKey: "chaosTakenDamageReducePct", uniqueEffectParams: { pct: 10 }, stats: [{ id: "pctHp", min: 20, max: 30 }, { id: "chaosPctDmg", min: 28, max: 40 }, { id: "resChaos", min: 18, max: 26 }, { id: "flatHp", min: 90, max: 130 }, { id: 'resPen', min: 7.1, max: 7.9 }, { id: 'resAll', min: 18, max: 20.1 }] },
    { name: "파편비 시위", slots: ["무기"], reqTier: 8, uniqueEffect: "투사체 룬을 삼갈래로 분산. 스킬 피해 10% 감폭, 보조 방향은 45% 피해 (창공 각인 우선)", uniqueEffectKey: "projectilePatternMode", uniqueEffectParams: { mode: "split", damageMultiplier: 0.9 }, stats: [{ id: "flatDmg", min: 28, max: 38 }, { id: "projectilePctDmg", min: 24, max: 34 }, { id: 'projectileExtraChance', min: 50, max: 50 }, { id: "aspd", min: 6, max: 10 }, { id: "crit", min: 4, max: 7 }] },
    { name: "일점 관통기", slots: ["무기"], reqTier: 12, uniqueEffect: "투사체 룬을 대상 1명에게 집속. 타격 피해 75% 증폭 (창공 각인 우선)", uniqueEffectKey: "projectilePatternMode", uniqueEffectParams: { mode: "focus", damageMultiplier: 1.75 }, stats: [{ id: "flatDmg", min: 48, max: 66 }, { id: "projectilePctDmg", min: 34, max: 48 }, { id: "crit", min: 6, max: 10 }, { id: "critDmg", min: 30, max: 45 }, { id: "resPen", min: 7, max: 11 }] },
    { name: "귀로를 새긴 활", slots: ["무기"], reqTier: 16, uniqueEffect: "투사체 룬이 관통 후 귀환. 왕복 타격은 각각 50% 피해 (창공 각인 우선)", uniqueEffectKey: "projectilePatternMode", uniqueEffectParams: { mode: "return", damageMultiplier: 1 }, stats: [{ id: "flatDmg", min: 72, max: 96 }, { id: "projectilePctDmg", min: 45, max: 62 }, { id: 'projectileExtraChance', min: 50, max: 100 }, { id: "leech", min: 1.0, max: 1.6 }, { id: "resPen", min: 8, max: 13 }] },
    { name: "군무의 베일", slots: ["투구"], reqTier: 10, syncEffectOnLoad: true, uniqueEffect: "회피 시 4초간 군무 획득 (최대 4중첩), 중첩당 회피 +4%, 이동 속도 +2%", uniqueEffectKey: "evasionDanceOnEvade", uniqueEffectParams: { maxStacks: 4, evasionPctPerStack: 4, movePerStack: 2, duration: 4 }, stats: [{ id: "evasion", min: 160, max: 240 }, { id: "evasionPct", min: 28, max: 40 }, { id: "move", min: 10, max: 16 }, { id: "deflectChance", min: 5, max: 8 }, { id: "resAll", min: 10, max: 16 }] },
    { name: "고독한 잔상", slots: ["갑옷"], reqTier: 14, syncEffectOnLoad: true, uniqueEffect: "적이 1~2명일 때 회피하면 잔상 반격 준비, 3초 내 다음 스킬 피해 20% 증폭", uniqueEffectKey: "loneEvasionCounter", uniqueEffectParams: { maxEnemies: 2, damageMorePct: 20, duration: 3 }, stats: [{ id: "evasion", min: 260, max: 380 }, { id: "evasionPct", min: 34, max: 48 }, { id: "move", min: 12, max: 18 }, { id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 12, max: 18 }] },
    { name: "영점 장갑", slots: ["장갑"], reqTier: 12, syncEffectOnLoad: true, uniqueEffect: "치명타 적중 시 에너지 보호막 재충전 대기시간을 0.25초 앞당김 (재사용 대기시간 0.6초)", uniqueEffectKey: "critAdvanceEnergyShieldRecharge", uniqueEffectParams: { advanceSec: 0.25, cooldownSec: 0.6 }, stats: [{ id: "energyShield", min: 110, max: 160 }, { id: "energyShieldPct", min: 24, max: 36 }, { id: "energyShieldRegen", min: 8, max: 14 }, { id: "crit", min: 6, max: 10 }, { id: "critDmg", min: 20, max: 32 }] },
    { name: "별을 품은 살갗", slots: ["갑옷"], reqTier: 16, syncEffectOnLoad: true, uniqueEffect: "에너지 보호막이 소진되면 3초간 피격에도 재충전이 중단되지 않음 (재사용 대기시간 12초)", uniqueEffectKey: "energyShieldBreakRecharge", uniqueEffectParams: { duration: 3, cooldown: 12 }, stats: [{ id: "energyShield", min: 220, max: 320 }, { id: "energyShieldPct", min: 34, max: 48 }, { id: "pctHp", min: 12, max: 18 }, { id: "resAll", min: 12, max: 18 }, { id: "resChaos", min: 12, max: 18 }] },
    { name: "초월자 파쇄검", slots: ["무기"], reqTier: 1, ultraRare: true, uniqueEffect: "플레이어 레벨 1당 기본 피해 +10", uniqueEffectKey: "flatDmgPerLevel", uniqueEffectParams: { perLevel: 10 }, stats: [{ id: "flatDmg", min: 32, max: 42 }, { id: "critDmg", min: 55, max: 75 }, { id: "aspd", min: 11, max: 15 }, { id: 'maxDmgRoll', min: 16, max: 18.1 }, { id: 'minDmgRoll', min: 16, max: 18.1 }] },
    { name: "새벽의 약속", slots: ["투구"], reqTier: 6, ultraRare: true, uniqueEffect: "경험치 획득량 +10%", uniqueEffectKey: "xpGainPct", uniqueEffectParams: { pct: 10 }, stats: [{ id: "flatHp", min: 90, max: 120 }, { id: "resAll", min: 12, max: 17 }, { id: "resChaos", min: 12, max: 17 }, { id: "regen", min: 1.0, max: 1.5 }, { id: 'critDmg', min: 46.7, max: 53.1 }, { id: 'evasionPct', min: 30.7, max: 34.9 }] },
    { name: "묘근의 흉갑", slots: ["갑옷"], reqTier: 6, uniqueEffect: "홈 1~2개", uniqueEffectKey: "abyssSocketOnItem", uniqueEffectParams: { min: 1, max: 2 }, stats: [{ id: "flatHp", min: 260, max: 340 }, { id: "dr", min: 12, max: 18 }, { id: "resChaos", min: 20, max: 28 }, { id: 'dotPctDmg', min: 22.7, max: 25.9 }, { id: 'armorPct', min: 30.7, max: 34.9 }] },
    { name: "폭풍 추적자", slots: ["신발"], reqTier: 6, ultraRare: true, uniqueEffect: "플레이어가 받는 감전 효과 반전 (피해 증가 → 피해 감소)", uniqueEffectKey: "invertShockTaken", stats: [{ id: "move", min: 17, max: 22 }, { id: "aspd", min: 9, max: 12 }, { id: "resL", min: 14, max: 19 }, { id: 'evasionPct', min: 30.7, max: 34.9 }, { id: 'coldPctDmg', min: 22.7, max: 25.9 }] },
    { name: "종말의 논리", slots: ["목걸이"], reqTier: 10, ultraRare: true, uniqueEffect: "적 처치 시 15% 확률로 생명력 25% 시체 폭발", uniqueEffectKey: "corpseExplodeOnKill", uniqueEffectParams: { chance: 15, lifePct: 25 }, stats: [{ id: "gemLevel", min: 3, max: 3 }, { id: "suppCap", min: 2, max: 2 }, { id: "elementalPctDmg", min: 50, max: 70 }, { id: "resPen", min: 12, max: 20 }, { id: "crit", min: 10, max: 16 }] },
    { name: "공허 제국의 인장", slots: ["반지"], reqTier: 10, ultraRare: true, uniqueEffect: "타격 시 적 카오스 저항 -3% (최대 10중첩)", uniqueEffectKey: "hitApplyChaosResDown", uniqueEffectParams: { perHit: 3, maxStacks: 10 }, stats: [{ id: "resAll", min: 8, max: 11 }, { id: "crit", min: 4, max: 6 }, { id: "chaosPctDmg", min: 22, max: 32 }, { id: "leech", min: 0.45, max: 0.7 }, { id: "resPen", min: 4, max: 7 }] },
    { name: "수액을 머금은 띠", slots: ["허리띠"], reqTier: 10, uniqueEffect: "홈 1~2개, 장착 주얼 효과 1~100% 증가", uniqueEffectKey: "abyssSocketAndJewelAmp", uniqueEffectParams: { socketsMin: 1, socketsMax: 2, ampMin: 1, ampMax: 100 }, stats: [{ id: "flatHp", min: 130, max: 175 }, { id: "pctHp", min: 14, max: 19 }, { id: "dr", min: 6, max: 9 }, { id: "resAll", min: 7, max: 10 }, { id: 'elementalPctDmg', min: 30, max: 34.3 }, { id: 'dotPctDmg', min: 22.7, max: 25.9 }] },
    { name: "세계파쇄자", slots: ["무기"], reqTier: 10, ultraRare: true, uniqueEffect: "적 처치 시 초과 피해를 주변 적에게 전달", uniqueEffectKey: "overkillSplash", stats: [{ id: "physIgnore", min: 9, max: 13 }, { id: "flatDmg", min: 45, max: 60 }, { id: "critDmg", min: 45, max: 65 }, { id: "targetCount", min: 1, max: 1 }, { id: "aspd", min: 7, max: 7 }] },
    { name: "만상 관통석", slots: ["목걸이"], reqTier: 10, ultraRare: true, uniqueEffect: "연속 타격 시 적 원소 저항 -2% (최대 -12%)", uniqueEffectKey: "stackingElementalResDownOnHit", uniqueEffectParams: { perHit: 2, max: 12 }, stats: [{ id: "resPen", min: 9, max: 13 }, { id: "elementalPctDmg", min: 20, max: 29 }, { id: "resAll", min: 10, max: 10 }, { id: "gemLevel", min: 1, max: 2 }, { id: 'critDmg', min: 46.7, max: 53.1 }, { id: 'chaosPctDmg', min: 22.7, max: 25.9 }] },
    { name: "천공 붕괴자", slots: ["무기"], reqTier: 10, ultraRare: true, uniqueEffect: "이 무기는 항상 감전 부여", uniqueEffectKey: "alwaysShock", stats: [{ id: "flatDmg", min: 55, max: 72 }, { id: "lightPctDmg", min: 24, max: 33 }, { id: "critDmg", min: 60, max: 80 }, { id: "shockEffect", min: 50, max: 50 }, { id: 'elementalPctDmg', min: 30, max: 34.3 }, { id: 'resAll', min: 15.3, max: 17.5 }] },
    { name: "폭우의 단궁", slots: ["무기"], reqTier: 11, ultraRare: true, uniqueEffect: "투사체 공격 시 20% 확률로 투사체 +1", uniqueEffectKey: "projectileExtraShotChance", uniqueEffectParams: { chance: 20, shots: 1 }, stats: [{ id: "flatDmg", min: 44, max: 59 }, { id: "projectilePctDmg", min: 31, max: 43 }, { id: 'projectileExtraChance', min: 100, max: 200 }, { id: 'critDmg', min: 50.7, max: 57.1 }, { id: 'minDmgRoll', min: 17.3, max: 19.5 }] },
    { name: "칠흑의 단궁", slots: ["무기"], reqTier: 14, ultraRare: true, uniqueEffect: "투사체 스킬 연속타격 +100%", uniqueEffectKey: "projectileDoubleStrikePct", uniqueEffectParams: { pct: 100 }, stats: [{ id: "flatDmg", min: 120, max: 155 }, { id: "projectilePctDmg", min: 74, max: 98 }, { id: 'projectileExtraChance', min: 150, max: 250 }, { id: 'critDmg', min: 54.7, max: 61.1 }, { id: 'minDmgRoll', min: 18.7, max: 20.8 }] },
    { name: "성좌의 주문핵", slots: ["무기"], reqTier: 11, ultraRare: true, uniqueEffect: "모든 피해 +10%", uniqueEffectKey: "cosmosFinalDmg", uniqueEffectParams: { pct: 10 }, stats: [{ id: "spellFlatDmg", min: 36, max: 54 }, { id: "spellFlatPct", min: 14, max: 21 }, { id: "spellCritDmg", min: 35, max: 35 }, { id: "gemLevel", min: 1, max: 1 }, { id: 'physPctDmg', min: 32.7, max: 36.9 }, { id: 'maxDmgRoll', min: 17.3, max: 19.5 }] },
    { name: "영겁의 오브", slots: ["무기"], reqTier: 14, ultraRare: true, uniqueEffect: "부적 저주 지속시간 +60%, 저주 간격 −12%", uniqueEffectKey: "conditionManual", uniqueEffectParams: { durationPct: 60, cdrPct: 12 }, stats: [{ id: "spellFlatDmg", min: 96, max: 138 }, { id: "spellFlatPct", min: 36, max: 54 }, { id: "gemLevel", min: 1, max: 5 }, { id: "spellLeech", min: 1.0, max: 2.5 }, { id: 'aspd', min: 17.3, max: 19.5 }, { id: 'resPen', min: 7.1, max: 7.9 }] },
    { name: "영겁의 손아귀", slots: ["장갑"], reqTier: 10, ultraRare: true, uniqueEffect: "흡혈의 10% 즉시 적용, 5% 확률로 2배 피해", uniqueEffectKey: "instantLeechAndDoubleDamage", uniqueEffectParams: { instantLeechPct: 10, doubleDamageChance: 5 }, stats: [{ id: "aspd", min: 12, max: 16 }, { id: "ds", min: 12, max: 17 }, { id: "meleePctDmg", min: 22, max: 30 }, { id: "leech", min: 0.6, max: 1.2 }, { id: "leechRateCap", min: 20, max: 40 }] },
    { name: "황혼의 왕관", slots: ["투구"], reqTier: 10, ultraRare: true, uniqueEffect: "에너지 보호막 50% 전역 증폭, 치명타 시 최대 ES의 2% 즉시 회복", uniqueEffectKey: "esAmpAndRecoverOnCrit", uniqueEffectParams: { ampPct: 50, recoverPctOnCrit: 2 }, stats: [{ id: "crit", min: 10, max: 14 }, { id: "critDmg", min: 45, max: 62 }, { id: "resAll", min: 10, max: 14 }, { id: 'armorPct', min: 30.7, max: 34.9 }, { id: 'dr', min: 14.7, max: 16.8 }] },
    { name: "기수의 나침반", slots: ["목걸이"], reqTier: 9, uniqueEffect: "이동 후 첫 타격 피해 +100%, 이동 속도 200% 이상 시 회피 20% 증폭", uniqueEffectKey: "riderCompass", stats: [{ id: "move", min: 12, max: 18 }, { id: "minDmgRoll", min: 5, max: 9 }, { id: "aspd", min: 8, max: 12 }, { id: 'resAll', min: 15.3, max: 17.5 }, { id: 'chaosPctDmg', min: 22.7, max: 25.9 }] },
    { name: "쐐기 파편", slots: ["무기"], reqTier: 9, uniqueEffect: "최대 피해 롤 130% 이상 타격 시 피해 50% 추가 타격 1회", uniqueEffectKey: "maxRollBonusHit", stats: [{ id: "maxDmgRoll", min: 8, max: 14 }, { id: "flatDmg", min: 28, max: 40 }] },
    { name: "절대 하한", slots: ["장갑"], reqTier: 10, uniqueEffect: "최대 피해 보정 15% 감폭, 최소 피해 보정이 최대 피해 보정과 동일", uniqueEffectKey: "minRollEqualsMaxRoll", stats: [{ id: "minDmgRoll", min: 10, max: 16 }, { id: "aspd", min: 10, max: 14 }, { id: "flatHp", min: 55, max: 80 }, { id: 'resAll', min: 15.3, max: 17.5 }, { id: 'meleePctDmg', min: 30, max: 34.3 }] },
    { name: "천정 파쇄", slots: ["무기"], reqTier: 11, uniqueEffect: "최대 피해 롤 140% 이상 시 15% 확률 2배 피해", uniqueEffectKey: "ceilingSmashDouble", stats: [{ id: "maxDmgRoll", min: 12, max: 18 }, { id: "critDmg", min: 30, max: 44 }, { id: "physPctDmg", min: 24, max: 34 }, { id: 'resPen', min: 6.5, max: 7.4 }, { id: 'aspd', min: 16, max: 18.1 }] },
    { name: "가호의 갑피", slots: ["갑옷"], reqTier: 11, uniqueEffect: "받는 피해 6% 감소 (보스에게는 10%)", uniqueEffectKey: "guardianArmor", uniqueEffectParams: { takenLessPct: 6, bossTakenLessPct: 10 }, stats: [{ id: "armor", min: 500, max: 500 }, { id: "armorPct", min: 20, max: 20 }, { id: "dr", min: 6, max: 6 }, { id: 'evasionPct', min: 33.3, max: 37.6 }, { id: 'regen', min: 0.8, max: 0.91 }] },
    { name: "굶주린 톱니", slots: ["반지"], reqTier: 12, uniqueEffect: "적 처치 시 8초간 모든 흡혈 효율 +100% (중첩 불가, 갱신형)", uniqueEffectKey: "leechEfficiencyOnKill", uniqueEffectParams: { duration: 8, efficiencyPct: 100 }, stats: [{ id: "leech", min: 1.2, max: 1.8 }, { id: "minDmgRoll", min: 4, max: 7 }, { id: "chaosPctDmg", min: 20, max: 30 }, { id: 'crit', min: 4.3, max: 4.9 }, { id: 'resChaos', min: 22.7, max: 25.3 }] },
    { name: "거인의 지지대", slots: ["허리띠"], reqTier: 12, uniqueEffect: "최대 생명력 100당 물리 피해 +1%", uniqueEffectKey: "hpToPhysPct", stats: [{ id: "flatHp", min: 100, max: 145 }, { id: "regenFlat", min: 50, max: 200 }, { id: "maxDmgRoll", min: 3, max: 6 }, { id: 'elementalPctDmg', min: 35.3, max: 39.6 }, { id: 'resAll', min: 18, max: 20.1 }] },
    { name: "지평선 분할자", slots: ["무기"], reqTier: 13, uniqueEffect: "적 처치 시 초과 피해를 주변 적에게 전달", uniqueEffectKey: "overkillSplash", stats: [{ id: "flatDmg", min: 44, max: 60 }, { id: "minDmgRoll", min: 8, max: 12 }, { id: "maxDmgRoll", min: 8, max: 12 }, { id: 'resPen', min: 7.1, max: 7.9 }, { id: 'aspd', min: 17.3, max: 19.5 }] },
    { name: "용맥 수호", slots: ["장갑"], reqTier: 13, uniqueEffect: "타격 시 20% 확률로 2초간 수호(최대생명력 8% 보호막, 중첩 불가)", uniqueEffectKey: "dragonVeinGuard", uniqueEffectParams: { chance: 20, duration: 2, hpPct: 8 }, stats: [{ id: "flatHp", min: 70, max: 100 }, { id: "regen", min: 0.9, max: 1.4 }, { id: "minDmgRoll", min: 5, max: 9 }, { id: 'meleePctDmg', min: 35.3, max: 39.6 }, { id: 'dr', min: 17.3, max: 19.5 }] },
    { name: "운명의 쌍현", slots: ["목걸이"], reqTier: 14, dropOnly: { type: 'cosmos' }, uniqueEffect: "최소/최대 피해 보정을 높은 값으로 통일, 치확의 20%만큼 추가 상승", uniqueEffectKey: "fateTwinRollSync", uniqueEffectParams: { critToRollPct: 20 }, stats: [{ id: "minDmgRoll", min: 7, max: 11 }, { id: "maxDmgRoll", min: 7, max: 11 }, { id: "crit", min: 8, max: 12 }, { id: 'critDmg', min: 54.7, max: 61.1 }, { id: 'resAll', min: 18, max: 20.1 }] },

    { name: "불씨 군주의 보행", slots: ["신발"], reqTier: 11, syncEffectOnLoad: true, uniqueEffect: "점화 피해를 받지 않음" + "\n화염 적중 위치에 3초 동안 불씨를 남깁니다. 1칸 안에 적중한 회오리는 불씨를 소모해 대상과 주변 두 적에게 적중 피해의 60%를 화염으로 줍니다.", uniqueEffectKey: "immuneIgnite", uniqueEffectParams: { reaction: 'whorl' }, stats: [{ id: "move", min: 16, max: 22 }, { id: "resF", min: 18, max: 26 }, { id: "igniteDamageMultiplierPct", min: 30, max: 30 }, { id: "dr", min: 4, max: 7 }, { id: 'aspd', min: 16, max: 18.1 }, { id: 'regen', min: 0.8, max: 0.91 }] },
    { name: "빙결파수 장화", slots: ["신발"], reqTier: 12, uniqueEffect: "냉각/동결 면역, 냉각 효율 +50%", uniqueEffectKey: "frostSentinelBoots", uniqueEffectParams: { chillEffectPct: 50 }, stats: [{ id: "move", min: 15, max: 21 }, { id: "resC", min: 20, max: 28 }, { id: "energyShield", min: 80, max: 130 }, { id: "regen", min: 0.8, max: 1.3 }, { id: 'armorPct', min: 36, max: 40.3 }, { id: 'crit', min: 4.3, max: 4.9 }] },
    { name: "감전추적 경갑", slots: ["신발"], reqTier: 13, uniqueEffect: "감전 면역, 감전 효율 +25%, 감전 적 타격 시 번개 낙뢰(내부쿨 0.5초)", uniqueEffectKey: "shockTracerGreaves", uniqueEffectParams: { shockEffectPct: 25, strikeDamagePct: 500, icdSec: 0.5 }, stats: [{ id: "move", min: 18, max: 24 }, { id: "resL", min: 20, max: 30 }, { id: "aspd", min: 10, max: 15 }, { id: "crit", min: 6, max: 10 }, { id: 'coldPctDmg', min: 26.7, max: 29.9 }, { id: 'flatHp', min: 90, max: 100.7 }] },
    { name: "독기 유영화", slots: ["신발"], reqTier: 14, uniqueEffect: "중독 피해 배율 +30%, 중독 최대 중첩 +1", uniqueEffectKey: "venomStride", uniqueEffectParams: { poisonMorePct: 30, poisonExtraStack: 1 }, stats: [{ id: "move", min: 16, max: 22 }, { id: "resChaos", min: 18, max: 28 }, { id: "leech", min: 1.0, max: 1.6 }, { id: "chaosPctDmg", min: 20, max: 30 }, { id: 'armorPct', min: 36, max: 40.3 }, { id: 'dotPctDmg', min: 26.7, max: 29.9 }] },
    { name: "출혈 봉쇄 투구", slots: ["투구"], reqTier: 12, uniqueEffect: "출혈 면역, 받는 물리 피해의 15%를 카오스 피해로 전환", uniqueEffectKey: "bleedBlockHelm", uniqueEffectParams: { physToChaosTakenPct: 15 }, stats: [{ id: "flatHp", min: 72, max: 98 }, { id: "dr", min: 7, max: 11 }, { id: "resAll", min: 10, max: 16 }, { id: "regen", min: 1.0, max: 1.5 }, { id: 'crit', min: 4.3, max: 4.9 }, { id: 'resPen', min: 7.1, max: 7.9 }] },
    { name: "저주의 관", slots: ["투구"], reqTier: 13, uniqueEffect: "저주 최대치 +1, 적에게 걸린 저주 1개당 최종 피해 +6%", uniqueEffectKey: "curseCrown", uniqueEffectParams: { extraCurseCap: 1, finalDmgPerCursePct: 6 }, stats: [{ id: "chaosPctDmg", min: 20, max: 30 }, { id: "resPen", min: 8, max: 14 }, { id: "crit", min: 6, max: 10 }, { id: "resChaos", min: 10, max: 16 }, { id: 'resAll', min: 18, max: 20.1 }, { id: 'energyShieldPct', min: 36, max: 40.3 }] },
    { name: "수호 성갑", slots: ["갑옷"], reqTier: 14, uniqueEffect: "받는 피해 -8%, 보스에게 받는 피해 -12%", uniqueEffectKey: "guardianArmor", uniqueEffectParams: { takenLessPct: 8, bossTakenLessPct: 12 }, stats: [{ id: "flatHp", min: 140, max: 200 }, { id: "dr", min: 10, max: 14 }, { id: "resAll", min: 14, max: 20 }, { id: "regen", min: 1.4, max: 2.2 }, { id: 'armorPct', min: 36, max: 40.3 }, { id: 'evasionPct', min: 36, max: 40.3 }] },
    { name: "함성 공명 허리띠", slots: ["허리띠"], reqTier: 13, uniqueEffect: "플레이어에게 적용된 함성 1개당 피해 20% 증폭", uniqueEffectKey: "warcryResonanceBelt", uniqueEffectParams: { perWarcryAmpPct: 20 }, stats: [{ id: "flatHp", min: 90, max: 130 }, { id: "move", min: 8, max: 14 }, { id: "aspd", min: 8, max: 12 }, { id: "resAll", min: 8, max: 14 }, { id: 'dr', min: 17.3, max: 19.5 }, { id: 'energyShieldPct', min: 36, max: 40.3 }] },
    { name: "천 개의 유리병", slots: ["허리띠"], reqTier: 16, ultraRare: true, syncEffectOnLoad: true, uniqueEffect: "방어도 +25%, 모든 저항 +12%, 공격 속도 +8%, 피해 +10%, 액막이 칸 +1", uniqueEffectKey: "thousandBottles", stats: [{ id: "flatHp", min: 130, max: 190 }, { id: "regen", min: 1.3, max: 2.0 }, { id: "resAll", min: 14, max: 20 }, { id: "dr", min: 12, max: 16 }, { id: "leech", min: 0.8, max: 1.2 }] },
    { name: "저항 잠식 반지", slots: ["반지"], reqTier: 12, uniqueEffect: "동일 대상 연속 타격 시 원소저항 -2% 누적 (최대 -20%)", uniqueEffectKey: "stackingElementalResDownOnHit", uniqueEffectParams: { perHit: 2, max: 20 }, stats: [{ id: "resPen", min: 10, max: 16 }, { id: "elementalPctDmg", min: 18, max: 28 }, { id: "resAll", min: 8, max: 14 }, { id: "leech", min: 0.8, max: 1.3 }, { id: 'flatHp', min: 90, max: 100.7 }, { id: 'crit', min: 4.3, max: 4.9 }] },
    { name: "컨디션 교본", slots: ["목걸이"], reqTier: 14, uniqueEffect: "부적 저주 지속시간 +100%, 저주 간격 −20%", uniqueEffectKey: "conditionManual", uniqueEffectParams: { durationPct: 100, cdrPct: 20 }, stats: [{ id: "gemLevel", min: 2, max: 2 }, { id: "suppCap", min: 1, max: 1 }, { id: "regen", min: 1.1, max: 1.7 }, { id: "resAll", min: 10, max: 16 }, { id: 'resPen', min: 7.1, max: 7.9 }, { id: 'flatHp', min: 90, max: 100.7 }] },

    { name: "벌집 여왕의 명령", slots: ["투구"], reqTier: 12, dropOnly: { type: 'beehive' }, uniqueEffect: "타격 시 8% 확률로 벌 소환(최대 10마리)", uniqueEffectKey: "queenBeeSummonOnHit", uniqueEffectParams: { chance: 8, hitPct: 125, intervalSec: 1, attacks: 3, maxBees: 10 }, stats: [{ id: "flatHp", min: 68, max: 96 }, { id: "evasion", min: 90, max: 140 }, { id: "poisonDamageMultiplierPct", min: 8, max: 14 }, { id: "resChaos", min: 12, max: 18 }, { id: 'crit', min: 4.3, max: 4.9 }, { id: 'regen', min: 0.87, max: 0.97 }] },
    { name: "시련 심판자의 장갑", slots: ["장갑"], reqTier: 15, dropOnly: { type: 'trial' }, uniqueEffect: "출혈 중인 적 타격 시 출혈 피해 2배", uniqueEffectKey: "bleedWeightOnBleedingHit", stats: [{ id: "aspd", min: 12, max: 18 }, { id: "dr", min: 4, max: 7 }, { id: "armor", min: 70, max: 120 }, { id: "critDmg", min: 20, max: 34 }, { id: 'pctHp', min: 26.7, max: 29.9 }, { id: 'evasionPct', min: 36, max: 40.3 }] },
    { name: "대균열의 왕관", slots: ["투구"], reqTier: 17, dropOnly: { id: 'grand_breach_run' }, uniqueEffect: "주문 내장 피해 +최대ES의 10%, 에너지 보호막 +30%", uniqueEffectKey: "grandBreachCrown", uniqueEffectParams: { spellFromEsPct: 10, esPct: 30 }, stats: [{ id: "energyShield", min: 110, max: 170 }, { id: "resPen", min: 8, max: 14 }, { id: "resAll", min: 10, max: 16 }, { id: 'pctHp', min: 26.7, max: 29.9 }, { id: 'evasionPct', min: 36, max: 40.3 }] },
    { name: "미궁 군주의 족쇄", slots: ["신발"], reqTier: 20, dropOnly: { type: 'labyrinth', minFloor: 30, minTier: 15 }, uniqueEffect: "이동 속도 100% 고정, 감소된 이속의 50%만큼 피해 증가", uniqueEffectKey: "labyrinthShackles", stats: [{ id: "move", min: 18, max: 24 }, { id: "armor", min: 110, max: 160 }, { id: "dr", min: 4, max: 8 }, { id: "resAll", min: 10, max: 16 }, { id: 'crit', min: 4.3, max: 4.9 }, { id: 'armorPct', min: 36, max: 40.3 }] },
    { name: "낙성의 발자취", slots: ["신발"], reqTier: 19, dropOnly: { type: 'meteor', minTier: 15 }, uniqueEffect: "치명타 적중 시 20% 확률로 소형 운석 낙하", uniqueEffectKey: "meteorFootsteps", uniqueEffectParams: { chance: 20, damagePct: 180 }, stats: [{ id: "move", min: 18, max: 24 }, { id: "evasion", min: 120, max: 180 }, { id: "crit", min: 6, max: 10 }, { id: "lightPctDmg", min: 16, max: 26 }, { id: 'aspd', min: 17.3, max: 19.5 }, { id: 'resPen', min: 7.1, max: 7.9 }] },
    { name: "영원", slots: ["무기"], reqTier: 15, ultraRare: true, uniqueEffect: "흡혈의 25% 즉시 흡수, 20% 확률로 2배 피해", uniqueEffectKey: "instantLeechAndDoubleDamage", uniqueEffectParams: { instantLeechPct: 25, doubleDamageChance: 20 }, stats: [{ id: "flatDmg", min: 95, max: 130 }, { id: "minDmgRoll", min: 14, max: 20 }, { id: "maxDmgRoll", min: 14, max: 20 }, { id: "critDmg", min: 90, max: 130 }, { id: 'physPctDmg', min: 35.3, max: 39.6 }, { id: 'elementalPctDmg', min: 35.3, max: 39.6 }] },
    { name: "폭풍의 눈", slots: ["투구"], reqTier: 16, ultraRare: true, dropOnly: { type: 'chaosRealm' }, uniqueEffect: "피격 시 22% 확률로 2초간 최대 생명력의 8% 수호막 생성", uniqueEffectKey: "dragonVeinGuard", uniqueEffectParams: { chance: 22, duration: 2, hpPct: 8 }, stats: [{ id: "evasion", min: 260, max: 380 }, { id: "energyShield", min: 210, max: 320 }, { id: "evasionPct", min: 48, max: 72 }, { id: "energyShieldPct", min: 48, max: 72 }, { id: "crit", min: 9, max: 14 }, { id: "move", min: 12, max: 18 }] },
    { name: "대지의 태동", slots: ["갑옷"], reqTier: 18, ultraRare: true, dropOnly: { type: 'underworld' }, uniqueEffect: "모든 저항 최대치가 82%로 고정", uniqueEffectKey: "fixedAllMaxRes", uniqueEffectParams: { max: 82 }, stats: [{ id: "flatHp", min: 210, max: 310 }, { id: "armor", min: 460, max: 680 }, { id: "armorPct", min: 52, max: 78 }, { id: "dr", min: 14, max: 22 }, { id: "resAll", min: 22, max: 34 }, { id: "regen", min: 1.6, max: 2.4 }] },
    { name: "사건의 지평선", slots: ["목걸이"], reqTier: 20, ultraRare: true, dropOnly: { type: 'cosmos' }, uniqueEffect: "모든 룬 레벨 +5", uniqueEffectKey: "uniqueGemLevelBonus", uniqueEffectParams: { level: 5 }, stats: [{ id: "gemLevel", min: 5, max: 5 }, { id: "suppCap", min: 2, max: 2 }, { id: "resPen", min: 14, max: 22 }, { id: "critDmg", min: 80, max: 110 }, { id: "resAll", min: 18, max: 28 }, { id: "energyShield", min: 180, max: 260 }] },
    { name: "만화경", slots: ["방패"], reqTier: 20, ultraRare: true, dropOnly: { type: 'chaosRealm' }, uniqueEffect: "추가 옵션 0개로 드랍, 모든 부위 옵션 등장 가능, 추가 옵션 6개 이하이면 잿불가지 계속 사용 가능, 모든 추가 옵션 효과 2배", uniqueEffectKey: "kaleidoscopeShield", uniqueEffectParams: { explicitStatMultiplier: 2, allowAllSlotMods: true, taintedMaxOptions: 6 }, stats: [] },
    { name: "무한한 허기", slots: ["허리띠"], reqTier: 20, ultraRare: true, dropOnly: { type: 'underworld' }, syncEffectOnLoad: true, uniqueEffect: "정예 처치 시 특성을 30초간 획득. 서로 다른 특성은 함께 유지하고 같은 특성은 시간 갱신", uniqueEffectKey: "stealEliteTrait", uniqueEffectParams: { duration: 30, collect: true }, stats: [{ id: "flatHp", min: 140, max: 210 }, { id: "pctHp", min: 24, max: 36 }, { id: "dr", min: 10, max: 16 }, { id: "resAll", min: 16, max: 24 }, { id: "move", min: 10, max: 16 }, { id: "aspd", min: 12, max: 18 }] },
    { name: "거울 반지", slots: ["반지"], reqTier: 20, ultraRare: true, dropOnly: { type: 'cosmos' }, uniqueEffect: "반대편 반지의 모든 효과를 복사", uniqueEffectKey: "mirrorOppositeRing", stats: [] },
    { name: "아리안로드의 파편", slots: ["목걸이"], reqTier: 30, ultraRare: true, dropOnly: { type: 'seasonBoss', id: 'cosmos_astra', bossDropChance: 0.08 }, uniqueEffect: "장착한 다른 고유(유니크) 장비 1개당 모든 피해 +5% (최대 8개)", uniqueEffectKey: "astraUniqueConvergence", uniqueEffectParams: { pctPerUnique: 5, capCount: 8 }, stats: [{ id: "flatHp", min: 150, max: 220 }, { id: "resAll", min: 16, max: 24 }, { id: "critDmg", min: 50, max: 75 }, { id: "resPen", min: 10, max: 16 }, { id: "energyShield", min: 100, max: 160 }] },
    // 아틀라스 후반부 최종 보스와 금고지기의 보상(data/atlas-endgame.js): 자연 드롭은 없고 그 보스가 준다(첫 처치는 반드시).
    { name: "정원사의 가지 왕관", slots: ["투구"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "모든 스킬룬 레벨 +2", uniqueEffectKey: "uniqueGemLevelBonus", uniqueEffectParams: { level: 2 }, stats: [{ id: "flatHp", min: 120, max: 180 }, { id: "resAll", min: 14, max: 20 }, { id: "energyShieldPct", min: 28, max: 40 }, { id: "critDmg", min: 40, max: 60 }] },
    { name: "장로의 썩은 심장", slots: ["목걸이"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "타격 시 적 카오스 저항 -3% (최대 12중첩)", uniqueEffectKey: "hitApplyChaosResDown", uniqueEffectParams: { perHit: 3, maxStacks: 12 }, stats: [{ id: "chaosPctDmg", min: 30, max: 45 }, { id: "resChaos", min: 20, max: 30 }, { id: "flatHp", min: 100, max: 150 }, { id: "leech", min: 0.8, max: 1.4 }] },
    { name: "엮인 나이테", slots: ["반지"], reqTier: 22, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "반대편 반지의 기본 옵션만 3배로 복사. 신성 옵션 포함", uniqueEffectKey: "weaveOppositeBase", stats: [] },
    { name: "괴브니우의 성화 장갑", slots: ["장갑"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "점화 피해 40% 증폭", uniqueEffectKey: "igniteDamageMorePct", uniqueEffectParams: { pct: 40 }, stats: [{ id: "firePctDmg", min: 30, max: 45 }, { id: "resF", min: 20, max: 30 }, { id: "aspd", min: 8, max: 12 }, { id: "flatHp", min: 80, max: 120 }] },
    { name: "케르눈노스의 이빨띠", slots: ["허리띠"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "흡혈의 15% 즉시 적용, 8% 확률로 2배 피해", uniqueEffectKey: "instantLeechAndDoubleDamage", uniqueEffectParams: { instantLeechPct: 15, doubleDamageChance: 8 }, stats: [{ id: "flatHp", min: 120, max: 180 }, { id: "leech", min: 1, max: 1.6 }, { id: "resChaos", min: 15, max: 25 }, { id: "armorPct", min: 20, max: 30 }] },
    { name: "금고지기의 열쇠꾸러미", slots: ["반지"], reqTier: 16, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "연속 타격 +10%, 스킬 타겟 수 +1", uniqueEffectKey: "dsAndTargetAnyBonus", uniqueEffectParams: { ds: 10, target: 1 }, stats: [{ id: "resAll", min: 12, max: 18 }, { id: "critDmg", min: 30, max: 45 }, { id: "flatHp", min: 60, max: 90 }] },
    // 플라스크 · 향로 고유 장비(2026-10-03).
    { name: "넘치는 시약병", slots: ["무기"], reqTier: 5, uniqueEffect: "적 처치 시 초과 피해를 주변 적에게 전달", uniqueEffectKey: "overkillSplash", stats: [{ id: "flatDmg", min: 18, max: 26 }, { id: "potionPctDmg", min: 20, max: 30 }, { id: "aoePctDmg", min: 15, max: 22 }, { id: "poisonChance", min: 8, max: 12 }] },
    { name: "갈라지는 증류병", slots: ["무기"], reqTier: 13, uniqueEffect: "투사체 공격 시 25% 확률로 투사체 +1", uniqueEffectKey: "projectileExtraShotChance", uniqueEffectParams: { chance: 25, shots: 1 }, stats: [{ id: "flatDmg", min: 60, max: 80 }, { id: "potionPctDmg", min: 30, max: 45 }, { id: "projectilePctDmg", min: 20, max: 30 }, { id: "critDmg", min: 40, max: 55 }] },
    { name: "현자의 불꽃 플라스크", slots: ["무기"], reqTier: 20, ultraRare: true, uniqueEffect: "점화 피해 40% 증폭", uniqueEffectKey: "igniteDamageMorePct", uniqueEffectParams: { pct: 40 }, stats: [{ id: "flatDmg", min: 110, max: 150 }, { id: "potionPctDmg", min: 40, max: 60 }, { id: "firePctDmg", min: 30, max: 45 }, { id: "igniteChance", min: 15, max: 25 }, { id: "aoePctDmg", min: 20, max: 30 }] },
    { name: "순례자의 향로", slots: ["무기"], reqTier: 4, uniqueEffect: "이 무기는 항상 감전 부여", uniqueEffectKey: "alwaysShock", stats: [{ id: "flatDmg", min: 16, max: 24 }, { id: "lightPctDmg", min: 18, max: 26 }, { id: "regen", min: 0.4, max: 0.7 }, { id: "shockEffect", min: 20, max: 30 }] },
    { name: "성가대의 사슬", slots: ["무기"], reqTier: 12, uniqueEffect: "연속 타격 +10%, 스킬 타겟 수 +1", uniqueEffectKey: "dsAndTargetAnyBonus", uniqueEffectParams: { ds: 10, target: 1 }, stats: [{ id: "flatDmg", min: 55, max: 75 }, { id: "lightPctDmg", min: 28, max: 40 }, { id: "regen", min: 0.8, max: 1.2 }, { id: "resAll", min: 12, max: 18 }] },
    { name: "새벽 성화의 향로", slots: ["무기"], reqTier: 20, ultraRare: true, uniqueEffect: "원소 타격마다 적의 원소 저항 −2%(최대 −20%)", uniqueEffectKey: "stackingElementalResDownOnHit", uniqueEffectParams: { perHit: 2, max: 20 }, stats: [{ id: "flatDmg", min: 120, max: 160 }, { id: "firePctDmg", min: 40, max: 55 }, { id: "elementalPctDmg", min: 30, max: 40 }, { id: "regen", min: 1.2, max: 1.8 }, { id: "flatHp", min: 80, max: 120 }] },
    // 체이싱 고유 아홉(2026-10-20 사용자: "체이싱 아이템들을 지금 그런 컨텐츠가 없는 장비 종류들 위주(약간 밸런스 파괴급이라도 괜찮아)"): 어디서나
    // 떨어지는 체이싱 고유가 없던 한손검, 갑옷, 방패와 하나뿐이던 신발, 플라스크, 향로, 장갑, 반지, 허리띠. 넷은 착용한 장비나 빈 칸의 수만큼
    // 자라고(js/combat-build-stats.js), 넷은 잔잔한 사건을 바꾸고(js/combat-incidents.js), 허리띠는 액막이를 키운다(js/colony-wards.js).
    { name: "달을 벤 초승달", slots: ["무기"], reqTier: 14, ultraRare: true, uniqueEffect: "착용한 고유 장비 하나마다 피해 +6%, 공격 속도 +2%(최대 9개)", uniqueEffectKey: "uniqueChorus", uniqueEffectParams: { dmgPer: 6, aspdPer: 2, max: 9 }, stats: [{ id: "flatDmg", min: 85, max: 115 }, { id: "aspd", min: 10, max: 14 }, { id: "crit", min: 6, max: 9 }, { id: "bleedChance", min: 15, max: 25 }, { id: "critDmg", min: 40, max: 60 }] },
    { name: "세계수의 첫 껍질", slots: ["갑옷"], reqTier: 14, ultraRare: true, uniqueEffect: "착용한 희귀 장비 하나마다 생명력 +4%, 모든 원소 저항 +2%(최대 10개)", uniqueEffectKey: "rareBark", uniqueEffectParams: { hpPer: 4, resPer: 2, max: 10 }, stats: [{ id: "flatHp", min: 120, max: 170 }, { id: "armorPct", min: 40, max: 60 }, { id: "dr", min: 10, max: 14 }, { id: "regen", min: 1.0, max: 1.6 }] },
    { name: "고요한 맹세", slots: ["방패"], reqTier: 15, ultraRare: true, uniqueEffect: "장착한 액막이 하나마다 막기 확률 +3%p, 물리 피해 감소 +3%(최대 5개)", uniqueEffectKey: "wardVow", uniqueEffectParams: { blockPer: 3, drPer: 3, max: 5 }, stats: [{ id: "blockChance", min: 2, max: 3 }, { id: "maxResAll", min: 2, max: 3 }, { id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 12, max: 16 }] },
    { name: "수액 냄새 밴 장화", slots: ["신발"], reqTier: 12, ultraRare: true, uniqueEffect: "금빛 수액 슬라임을 세 배 자주 만나고, 잡으면 재화를 두 배로 받습니다", uniqueEffectKey: "critterLure", uniqueEffectParams: { chanceMul: 3, rewardMul: 2 }, stats: [{ id: "move", min: 15, max: 20 }, { id: "evasionPct", min: 25, max: 35 }, { id: "resC", min: 15, max: 20 }, { id: "flatHp", min: 60, max: 90 }] },
    { name: "일곱 번째 행운의 병", slots: ["무기"], reqTier: 15, ultraRare: true, uniqueEffect: "행운의 숫자가 같은 숫자로만 된 피해(111, 2,222 같은)에도 나오고, 그 재화를 두 배로 받습니다", uniqueEffectKey: "repdigitLuck", uniqueEffectParams: { rewardMul: 2 }, stats: [{ id: "flatDmg", min: 90, max: 120 }, { id: "potionPctDmg", min: 35, max: 50 }, { id: "poisonChance", min: 15, max: 25 }, { id: "chaosPctDmg", min: 25, max: 35 }, { id: "aspd", min: 6, max: 10 }] },
    { name: "꿈결의 향로", slots: ["무기"], reqTier: 15, ultraRare: true, uniqueEffect: "처음 들어선 전투 방의 10%에서 세계수가 하품을 하고, 그 방의 몬스터가 10초 동안 잠듭니다", uniqueEffectKey: "drowsyIncense", uniqueEffectParams: { chance: 0.1, sleepMs: 10000 }, stats: [{ id: "flatDmg", min: 95, max: 125 }, { id: "physPctDmg", min: 35, max: 45 }, { id: "regen", min: 1.0, max: 1.5 }, { id: "flatHp", min: 70, max: 100 }] },
    { name: "황금을 빚는 손", slots: ["장갑"], reqTier: 13, ultraRare: true, uniqueEffect: "몬스터를 쓰러뜨리면 1% 확률로 그 자리에서 금빛 수액 슬라임이 일어납니다", uniqueEffectKey: "goldenTouch", uniqueEffectParams: { chance: 0.01 }, stats: [{ id: "aspd", min: 10, max: 14 }, { id: "crit", min: 4, max: 6 }, { id: "flatHp", min: 60, max: 90 }, { id: "resL", min: 15, max: 20 }] },
    { name: "비워 둔 자리", slots: ["반지"], reqTier: 12, ultraRare: true, uniqueEffect: "비어 있는 장비 칸 하나마다 피해 +15%, 최대 생명력 +5%(최대 6칸)", uniqueEffectKey: "emptyPlaces", uniqueEffectParams: { dmgPer: 15, hpPer: 5, max: 6 }, stats: [{ id: "resAll", min: 8, max: 12 }, { id: "evasionPct", min: 15, max: 25 }, { id: "move", min: 4, max: 6 }, { id: "flatHp", min: 50, max: 80 }] },
    { name: "편린을 꿴 허리띠", slots: ["허리띠"], reqTier: 14, ultraRare: true, uniqueEffect: "액막이 칸 +2, 끼운 액막이의 효과가 두 배가 됩니다", uniqueEffectKey: "wardString", uniqueEffectParams: { slots: 2, mul: 2 }, stats: [{ id: "flatHp", min: 110, max: 160 }, { id: "resAll", min: 12, max: 16 }, { id: "armorPct", min: 25, max: 40 }, { id: "regen", min: 1.0, max: 1.6 }] },
    // 등급 17~20 일반 고유(2026-10-09): 아틀라스 지도 7등급(T17)부터 한 단계마다 새 고유가 열린다. 부위마다 둘, 수평 베이스 위.
    // 새 효과: implicitAmp(기본 옵션 배율, js/equipment-stat-resolution.js), loopGrowth, familyBond, sightBeyond, chestLuck
    // (능력치 줄, js/combat-build-stats.js UNIQUE_EFFECT_STAT_LINES). 나머지는 이미 있는 효과를 일반 드롭에 처음 연다.
    { name: "왕을 베는 고목", slots: ["무기"], reqTier: 17, uniqueEffect: "보스에게 주는 피해 30% 증폭", uniqueEffectKey: "cosmosBossDamageMore", uniqueEffectParams: { morePct: 30 }, stats: [{ id: "flatDmg", min: 96, max: 130 }, { id: "physPctDmg", min: 30, max: 44 }, { id: "critDmg", min: 34, max: 50 }, { id: "aspd", min: 6, max: 10 }, { id: "flatHp", min: 60, max: 90 }] },
    { name: "쫓는 자의 발자국", slots: ["신발"], reqTier: 17, uniqueEffect: "적 처치 시 10초 동안 이동 속도 +4% (최대 10중첩)", uniqueEffectKey: "realmKillMoveStacks", uniqueEffectParams: { movePerStack: 4, maxStacks: 10, duration: 10, cooldownSec: 0.5 }, stats: [{ id: "move", min: 18, max: 24 }, { id: "evasion", min: 140, max: 200 }, { id: "aspd", min: 8, max: 12 }, { id: "critDmg", min: 24, max: 36 }, { id: "resAll", min: 10, max: 16 }] },
    { name: "질풍의 손목", slots: ["장갑"], reqTier: 17, uniqueEffect: "이 장비의 기본 옵션 효과 2배", uniqueEffectKey: "implicitAmp", uniqueEffectParams: { mul: 2 }, stats: [{ id: "aspd", min: 8, max: 12 }, { id: "crit", min: 4, max: 7 }, { id: "meleePctDmg", min: 22, max: 32 }, { id: "flatHp", min: 60, max: 90 }, { id: "resAll", min: 10, max: 16 }] },
    { name: "나이테 심장", slots: ["목걸이"], reqTier: 17, uniqueEffect: "루프 1당 최대 생명력 +0.3%, 피해 +0.3% (루프 100까지)", uniqueEffectKey: "loopGrowth", uniqueEffectParams: { hpPerLoop: 0.3, dmgPerLoop: 0.3, maxLoops: 100 }, stats: [{ id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 12, max: 18 }, { id: "resChaos", min: 12, max: 20 }, { id: "critDmg", min: 24, max: 36 }] },
    { name: "약탈자의 가면", slots: ["투구"], reqTier: 18, uniqueEffect: "정예 몬스터 처치 시 해당 적의 특성 중 하나를 20초간 획득", uniqueEffectKey: "stealEliteTrait", uniqueEffectParams: { duration: 20 }, stats: [{ id: "flatHp", min: 90, max: 130 }, { id: "armorPct", min: 30, max: 44 }, { id: "critDmg", min: 26, max: 38 }, { id: "resAll", min: 12, max: 18 }, { id: "eliteDamagePct", min: 20, max: 30 }] },
    { name: "균열 매듭", slots: ["반지"], reqTier: 18, uniqueEffect: "타격 시 8% 확률로 공격 피해 60%의 균열파 발동", uniqueEffectKey: "realmRiftWaveOnHit", uniqueEffectParams: { chance: 8, damagePct: 60 }, stats: [{ id: "chaosPctDmg", min: 24, max: 34 }, { id: "resChaos", min: 14, max: 22 }, { id: "crit", min: 4, max: 6 }, { id: "flatHp", min: 50, max: 80 }] },
    { name: "심재의 수액", slots: ["갑옷"], reqTier: 18, uniqueEffect: "생명력 재생 속도 +30%, 생명력 재생 +1.5%", uniqueEffectKey: "realmRegenRateAndRegen", uniqueEffectParams: { regenRatePct: 30, regen: 1.5 }, stats: [{ id: "pctHp", min: 18, max: 26 }, { id: "evasionPct", min: 30, max: 44 }, { id: "flatHp", min: 110, max: 160 }, { id: "resAll", min: 14, max: 20 }, { id: "resChaos", min: 12, max: 18 }] },
    { name: "성채의 팔고리", slots: ["방패"], reqTier: 18, uniqueEffect: "방어도의 물리 피해 감소가 모든 지속 피해에도 적용", uniqueEffectKey: "realmArmorAppliesToDot", uniqueEffectParams: {}, stats: [{ id: "armor", min: 200, max: 300 }, { id: "armorPct", min: 34, max: 48 }, { id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 12, max: 18 }, { id: "dotTakenDamageReducePct", min: 6, max: 10 }] },
    { name: "보물 사냥꾼의 띠", slots: ["허리띠"], reqTier: 18, uniqueEffect: "보급 상자가 은빛이나 황금으로 나올 확률 +60%", uniqueEffectKey: "chestLuck", uniqueEffectParams: { gradePct: 60 }, stats: [{ id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 12, max: 18 }, { id: "move", min: 8, max: 12 }, { id: "regen", min: 0.8, max: 1.2 }] },
    { name: "망자의 등불", slots: ["목걸이"], reqTier: 19, uniqueEffect: "사망 방지 보호막(최대 생명력 15%) 25초마다 재생성", uniqueEffectKey: "realmDeathWard", uniqueEffectParams: { hpPct: 15, cooldown: 25 }, stats: [{ id: "flatHp", min: 110, max: 160 }, { id: "pctHp", min: 10, max: 16 }, { id: "resAll", min: 14, max: 20 }, { id: "critDmg", min: 30, max: 44 }] },
    { name: "부식의 손아귀", slots: ["장갑"], reqTier: 19, uniqueEffect: "타격마다 적의 모든 저항 -4% (최대 4중첩, 5초 지속)", uniqueEffectKey: "realmAllResDownOnHit", uniqueEffectParams: { perHit: 4, max: 4, duration: 5 }, stats: [{ id: "elementalPctDmg", min: 26, max: 38 }, { id: "aspd", min: 8, max: 12 }, { id: "energyShield", min: 90, max: 140 }, { id: "resPen", min: 6, max: 10 }, { id: "flatHp", min: 60, max: 90 }] },
    { name: "보루의 행진", slots: ["신발"], reqTier: 19, uniqueEffect: "적 2명 이상일 때 받는 피해 감소 +12%", uniqueEffectKey: "uniqueTakenReduceWhen2Enemies", uniqueEffectParams: { pct: 12 }, stats: [{ id: "move", min: 18, max: 24 }, { id: "armor", min: 140, max: 200 }, { id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 12, max: 18 }, { id: "dr", min: 4, max: 7 }] },
    { name: "등대지기의 눈", slots: ["투구"], reqTier: 20, uniqueEffect: "탐험 지도의 시야 상한 +2칸", uniqueEffectKey: "sightBeyond", uniqueEffectParams: { cap: 2 }, stats: [{ id: "sight", min: 2, max: 3 }, { id: "flatHp", min: 100, max: 150 }, { id: "evasionPct", min: 30, max: 44 }, { id: "resAll", min: 14, max: 20 }, { id: "critDmg", min: 30, max: 44 }] },
    { name: "맹세를 지킨 자", slots: ["갑옷"], reqTier: 20, uniqueEffect: "이 장비의 기본 옵션 효과 2배", uniqueEffectKey: "implicitAmp", uniqueEffectParams: { mul: 2 }, stats: [{ id: "pctHp", min: 14, max: 20 }, { id: "armorPct", min: 30, max: 44 }, { id: "resAll", min: 14, max: 20 }, { id: "resChaos", min: 14, max: 20 }, { id: "regen", min: 0.8, max: 1.2 }] },
    { name: "수평선 인장", slots: ["반지"], reqTier: 20, uniqueEffect: "장착한 수평 베이스 장비 1개당 피해 +4%, 모든 저항 +3% (최대 6개)", uniqueEffectKey: "familyBond", uniqueEffectParams: { dmgPer: 4, resPer: 3, maxPieces: 6 }, stats: [{ id: "resAll", min: 10, max: 16 }, { id: "flatHp", min: 50, max: 80 }, { id: "crit", min: 4, max: 6 }, { id: "critDmg", min: 22, max: 34 }] },
    { name: "성약의 방벽", slots: ["방패"], reqTier: 20, uniqueEffect: "이 장비의 기본 옵션 효과 2배", uniqueEffectKey: "implicitAmp", uniqueEffectParams: { mul: 2 }, stats: [{ id: "flatHp", min: 90, max: 130 }, { id: "armorPct", min: 30, max: 44 }, { id: "resAll", min: 14, max: 20 }, { id: "dr", min: 4, max: 7 }] },
    { name: "백전노장의 띠", slots: ["허리띠"], reqTier: 20, uniqueEffect: "이 장비의 기본 옵션 효과 2배", uniqueEffectKey: "implicitAmp", uniqueEffectParams: { mul: 2 }, stats: [{ id: "pctHp", min: 12, max: 18 }, { id: "resAll", min: 14, max: 20 }, { id: "aspd", min: 6, max: 10 }, { id: "meleePctDmg", min: 18, max: 26 }, { id: "dr", min: 4, max: 7 }] },
    { name: "큰뱀의 송곳니", slots: ["무기"], reqTier: 20, uniqueEffect: "중독 지속시간 +50%", uniqueEffectKey: "realmPoisonDuration", uniqueEffectParams: { durationPct: 50 }, stats: [{ id: "flatDmg", min: 110, max: 150 }, { id: "chaosPctDmg", min: 34, max: 48 }, { id: "poisonChance", min: 20, max: 30 }, { id: "dotPctDmg", min: 24, max: 36 }, { id: "aspd", min: 8, max: 12 }] },
    // 루프 30 뒤 아틀라스 방 넷의 리그 우두머리(2026-10-09, data/atlas-endgame.js leagues): 자연 드롭은 없고 그 우두머리가 준다. 효과는 그
    // 방의 시스템을 센다(타락, 품질, 목걸이 기름, 그루터기 함; js/combat-build-stats.js UNIQUE_EFFECT_STAT_LINES).
    { name: "잿불 군주의 심장", slots: ["목걸이"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "타락한 장비 1개당 피해 +5%, 화염 저항 +4% (최대 6개)", uniqueEffectKey: "emberHeart", uniqueEffectParams: { dmgPer: 5, resPer: 4, max: 6 }, stats: [{ id: "flatHp", min: 120, max: 170 }, { id: "firePctDmg", min: 30, max: 44 }, { id: "resAll", min: 14, max: 20 }, { id: "critDmg", min: 30, max: 44 }] },
    { name: "뿌리에 얽힌 시간", slots: ["허리띠"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "장착 장비 품질 합 10%당 피해 +1%, 최대 생명력 +1% (최대 30번)", uniqueEffectKey: "amberTime", uniqueEffectParams: { qualityStep: 10, dmgPer: 1, hpPer: 1, max: 30 }, stats: [{ id: "flatHp", min: 120, max: 170 }, { id: "resAll", min: 14, max: 20 }, { id: "dr", min: 5, max: 8 }, { id: "regen", min: 1, max: 1.5 }] },
    { name: "마른 꽃잎 고리", slots: ["반지"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "목걸이에 새긴 노드 1개당 피해 +8%, 카오스 저항 +10% (최대 2개)", uniqueEffectKey: "witheredEcho", uniqueEffectParams: { dmgPer: 8, resPer: 10, max: 2 }, stats: [{ id: "chaosPctDmg", min: 26, max: 38 }, { id: "resAll", min: 10, max: 16 }, { id: "flatHp", min: 60, max: 90 }, { id: "crit", min: 4, max: 6 }] },
    { name: "어미나무의 손길", slots: ["장갑"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "그루터기 함의 성장 완료된 꽃, 열매, 덩굴, 뿌리 1개당 최대 생명력 +1%, 피해 +1% (최대 25개)", uniqueEffectKey: "nurseryBloom", uniqueEffectParams: { hpPer: 1, dmgPer: 1, max: 25 }, stats: [{ id: "aspd", min: 8, max: 12 }, { id: "flatHp", min: 80, max: 120 }, { id: "resAll", min: 14, max: 20 }, { id: "critDmg", min: 26, max: 38 }] },
    // 수확물 소켓(2026-11-03 사용자, HARVEST_SOCKET_UNIQUES): 열매를 받는 목걸이는 묘목장 우두머리가 어미나무의 손길과 나눠 준다.
    // 덩굴을 받는 장갑(2026-11-04 사용자: 덩굴 소켓 고유 하나 더)은 시든 정원 우두머리가 마른 꽃잎 고리와 나눠 준다.
    // 풍작의 갑주는 떨어지지 않고 조합창의 히든 조합(data/stump-cube.js equip_harvest_armour)으로만 만든다(stumpCube는 지역이 아니다).
    { name: "떨어지지 않는 열매", slots: ["목걸이"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "공허 소켓에 열매를 넣을 수 있습니다", uniqueEffectKey: "fruitSocket", stats: [{ id: "flatHp", min: 120, max: 170 }, { id: "pctHp", min: 6, max: 10 }, { id: "resAll", min: 14, max: 20 }, { id: "critDmg", min: 30, max: 44 }] },
    { name: "감기는 덩굴손", slots: ["장갑"], reqTier: 20, ultraRare: true, dropOnly: { type: 'atlasLate' }, uniqueEffect: "덩굴 소켓이 하나 있습니다", uniqueEffectKey: "vineSocket", stats: [{ id: "aspd", min: 8, max: 12 }, { id: "move", min: 6, max: 10 }, { id: "flatHp", min: 60, max: 90 }, { id: "resAll", min: 10, max: 16 }] },
    { name: "풍작의 갑주", slots: ["갑옷"], reqTier: 20, ultraRare: true, dropOnly: { type: 'stumpCube' }, uniqueEffect: "꽃, 열매, 덩굴, 뿌리 소켓이 하나씩 있습니다", uniqueEffectKey: "harvestSockets", stats: [{ id: "pctHp", min: 14, max: 20 }, { id: "armorPct", min: 30, max: 44 }, { id: "resAll", min: 14, max: 20 }, { id: "regen", min: 0.8, max: 1.2 }] },
    // 뿌리 보스와 최종 관문의 대표 고유(2026-10-19, data/maps.js signatureUnique). 원소 군주 셋은 이름이 같은 고유(위)가 대표다.
    // 뿌리 보스는 고유 굴림의 절반(ROOT_BOSS_UNIQUE_RULES), 최종 관문은 첫 격파에 확정이고 그 뒤 bossDropChance.
    { name: "야수왕의 세 목줄", slots: ["목걸이"], reqTier: 18, dropOnly: { type: 'seasonBoss', id: 's6_beast_cerberus' }, uniqueEffect: "타격 시 적 카오스 저항 -2% (최대 10중첩)", uniqueEffectKey: "hitApplyChaosResDown", uniqueEffectParams: { perHit: 2, maxStacks: 10 }, stats: [{ id: "chaosPctDmg", min: 30, max: 45 }, { id: "targetAny", min: 1, max: 1 }, { id: "resChaos", min: 18, max: 26 }, { id: "flatHp", min: 70, max: 100 }] },
    { name: "벨라-루의 용광로 흉갑", slots: ["갑옷"], reqTier: 22, ultraRare: true, dropOnly: { type: 'seasonBoss', id: 'pinnacle_underking', bossDropChance: 0.25 }, uniqueEffect: "방어도 1000당 물리 피해 +4%", uniqueEffectKey: "realmArmorToPhysicalDamage", uniqueEffectParams: { pctPer1000: 4 }, stats: [{ id: "armor", min: 300, max: 420 }, { id: "flatHp", min: 140, max: 200 }, { id: "physPctDmg", min: 30, max: 45 }, { id: "resF", min: 24, max: 32 }, { id: "dr", min: 8, max: 12 }] },
    { name: "비포르네우스의 해구 이빨", slots: ["장갑"], reqTier: 22, ultraRare: true, dropOnly: { type: 'seasonBoss', id: 'pinnacle_leviathan', bossDropChance: 0.25 }, uniqueEffect: "적 처치 후 8초간 흡혈 효율 +80%", uniqueEffectKey: "leechEfficiencyOnKill", uniqueEffectParams: { duration: 8, efficiencyPct: 80 }, stats: [{ id: "coldFlatDmg", min: 70, max: 100 }, { id: "coldPctDmg", min: 30, max: 45 }, { id: "leech", min: 1, max: 1.5 }, { id: "aspd", min: 10, max: 14 }, { id: "resC", min: 24, max: 32 }] },
    { name: "엘라하의 왕관", slots: ["투구"], reqTier: 22, ultraRare: true, dropOnly: { type: 'seasonBoss', id: 'pinnacle_sky', bossDropChance: 0.25 }, uniqueEffect: "장착한 보조스킬룬 하나당 적에게 주는 피해 3% 증폭", uniqueEffectKey: "cosmosVerdictSupportDamage", uniqueEffectParams: { morePerSupportPct: 3 }, stats: [{ id: "lightPctDmg", min: 30, max: 45 }, { id: "spellPctDmg", min: 30, max: 45 }, { id: "energyShield", min: 150, max: 220 }, { id: "crit", min: 4, max: 6 }, { id: "intelligence", min: 30, max: 45 }] },
    { name: "관측자의 마지막 기록", slots: ["반지"], reqTier: 24, ultraRare: true, dropOnly: { type: 'seasonBoss', id: 'pinnacle_observer', bossDropChance: 0.25 }, uniqueEffect: "죽음에 이르는 공격을 받을 시 20% 확률로 죽음에 저항하여 그 피해를 무효화", uniqueEffectKey: "cosmosDeathResist", uniqueEffectParams: { chance: 20 }, stats: [{ id: "resAll", min: 15, max: 22 }, { id: "resChaos", min: 18, max: 26 }, { id: "crit", min: 5, max: 8 }, { id: "critDmg", min: 30, max: 45 }, { id: "flatHp", min: 100, max: 150 }] },
    // 콘텐츠 보스의 고유(2026-10-19, js/loot.js generateRealmBossUniqueDrop): 창공의 탑은 주문, 벌집은 플라스크, 군락지는 향로 고유를 보스 처치 때 준다.
    { name: "창공 사서의 두건", slots: ["투구"], reqTier: 12, dropOnly: { type: 'skyTower' }, uniqueEffect: "치명타 적중 시 에너지 보호막 재충전 대기시간을 0.25초 앞당김 (재사용 대기시간 0.6초)", uniqueEffectKey: "critAdvanceEnergyShieldRecharge", uniqueEffectParams: { advanceSec: 0.25, cooldownSec: 0.6 }, stats: [{ id: "spellPctDmg", min: 25, max: 35 }, { id: "spellFlatPct", min: 12, max: 18 }, { id: "energyShield", min: 90, max: 130 }, { id: "intelligence", min: 25, max: 35 }, { id: "crit", min: 3, max: 5 }] },
    { name: "별을 엮는 손", slots: ["장갑"], reqTier: 13, dropOnly: { type: 'skyTower' }, uniqueEffect: "번개 스킬의 기본 피해가 최대 에너지 보호막 100당 +1% 증가", uniqueEffectKey: "esToLightPct", stats: [{ id: "lightPctDmg", min: 25, max: 35 }, { id: "spellFlatDmg", min: 30, max: 45 }, { id: "energyShieldPct", min: 25, max: 35 }, { id: "resL", min: 20, max: 28 }] },
    { name: "구름을 딛는 걸음", slots: ["신발"], reqTier: 15, dropOnly: { type: 'skyTower' }, uniqueEffect: "원소 타격마다 적의 원소 저항 -1% (최대 -10%)", uniqueEffectKey: "stackingElementalResDownOnHit", uniqueEffectParams: { perHit: 1, max: 10 }, stats: [{ id: "move", min: 20, max: 28 }, { id: "spellPctDmg", min: 20, max: 30 }, { id: "energyShield", min: 70, max: 100 }, { id: "resAll", min: 8, max: 12 }] },
    { name: "벌꿀술 투척병", slots: ["무기"], reqTier: 10, dropOnly: { type: 'beehive' }, uniqueEffect: "중독 피해 30% 증폭", uniqueEffectKey: "poisonDamageMorePct", uniqueEffectParams: { pct: 30 }, stats: [{ id: "flatDmg", min: 40, max: 60 }, { id: "potionPctDmg", min: 25, max: 35 }, { id: "poisonChance", min: 15, max: 25 }, { id: "chaosPctDmg", min: 15, max: 25 }] },
    { name: "여왕벌의 독침 시약", slots: ["무기"], reqTier: 13, dropOnly: { type: 'beehive' }, uniqueEffect: "중독 지속시간 +50%", uniqueEffectKey: "realmPoisonDuration", uniqueEffectParams: { durationPct: 50 }, stats: [{ id: "flatDmg", min: 55, max: 80 }, { id: "potionPctDmg", min: 30, max: 40 }, { id: "chaosFlatDmg", min: 30, max: 45 }, { id: "dotPctDmg", min: 15, max: 22 }] },
    { name: "끓어넘치는 밀랍병", slots: ["무기"], reqTier: 15, dropOnly: { type: 'beehive' }, uniqueEffect: "투사체 공격 시 12% 확률로 투사체 +1", uniqueEffectKey: "projectileExtraShotChance", uniqueEffectParams: { chance: 12, shots: 1 }, stats: [{ id: "flatDmg", min: 70, max: 100 }, { id: "potionPctDmg", min: 35, max: 45 }, { id: "fireFlatDmg", min: 30, max: 45 }, { id: "aoePctDmg", min: 15, max: 25 }] },
    { name: "액막이 향로", slots: ["무기"], reqTier: 10, dropOnly: { type: 'colony' }, uniqueEffect: "타격 시 20% 확률로 2초간 수호(최대생명력 8% 보호막, 중첩 불가)", uniqueEffectKey: "dragonVeinGuard", uniqueEffectParams: { chance: 20, duration: 2, hpPct: 8 }, stats: [{ id: "flatDmg", min: 40, max: 60 }, { id: "lightPctDmg", min: 20, max: 30 }, { id: "regen", min: 0.6, max: 0.9 }, { id: "flatHp", min: 50, max: 70 }] },
    { name: "군락을 사르는 향", slots: ["무기"], reqTier: 13, dropOnly: { type: 'colony' }, uniqueEffect: "점화 피해 25% 증폭", uniqueEffectKey: "igniteDamageMorePct", uniqueEffectParams: { pct: 25 }, stats: [{ id: "flatDmg", min: 55, max: 80 }, { id: "firePctDmg", min: 25, max: 35 }, { id: "igniteChance", min: 15, max: 20 }, { id: "regen", min: 0.7, max: 1 }] },
    // 콘텐츠 해금 이후 해당 장소에서만 드롭되는 초·중·후반 고유(2026-10-22).
    { name: "미궁 수문장의 관", slots: ["투구"], reqTier: 8, contentUnlock: 'labyrinth', dropOnly: { type: 'labyrinth', minFloor: 5, minTier: 6 }, uniqueEffect: "생명력 재생 속도 +12%, 생명력 재생 +0.6%", uniqueEffectKey: "realmRegenRateAndRegen", uniqueEffectParams: { regenRatePct: 12, regen: 0.6 }, stats: [{ id: "flatHp", min: 45, max: 65 }, { id: "armor", min: 70, max: 110 }, { id: "dr", min: 3, max: 5 }, { id: "resAll", min: 6, max: 10 }, { id: "regen", min: 0.4, max: 0.7 }] },
    { name: "층계참의 반지", slots: ["반지"], reqTier: 6, contentUnlock: 'labyrinth', dropOnly: { type: 'labyrinth', minFloor: 10, minTier: 6 }, uniqueEffect: "경험치 획득 +6%", uniqueEffectKey: "xpGainPct", uniqueEffectParams: { pct: 6 }, stats: [{ id: "crit", min: 2, max: 4 }, { id: "aspd", min: 3, max: 5 }, { id: "flatHp", min: 30, max: 50 }, { id: "resAll", min: 6, max: 10 }] },
    { name: "도전자의 증표", slots: ["목걸이"], reqTier: 9, contentUnlock: 'battleTrials', dropOnly: { type: 'trial', minTier: 6 }, uniqueEffect: "보스에게 주는 피해 10% 증폭", uniqueEffectKey: "cosmosBossDamageMore", uniqueEffectParams: { morePct: 10 }, stats: [{ id: "critDmg", min: 18, max: 26 }, { id: "aspd", min: 4, max: 6 }, { id: "flatHp", min: 40, max: 60 }, { id: "resAll", min: 6, max: 10 }] },
    { name: "불똥 맺힌 손마디", slots: ["장갑"], reqTier: 11, contentUnlock: 'meteorSite', dropOnly: { type: 'meteor', minTier: 10 }, uniqueEffect: "적 처치 시 10% 확률로 생명력 14% 시체 폭발", uniqueEffectKey: "corpseExplodeOnKill", uniqueEffectParams: { chance: 10, lifePct: 14 }, stats: [{ id: "aoePctDmg", min: 18, max: 26 }, { id: "crit", min: 4, max: 6 }, { id: "critDmg", min: 20, max: 30 }, { id: "aspd", min: 6, max: 9 }, { id: "flatHp", min: 50, max: 75 }] },
    { name: "독침 엮은 흉갑", slots: ["갑옷"], reqTier: 12, contentUnlock: 'beehive', dropOnly: { type: 'beehive' }, uniqueEffect: "받은 피해의 18%를 4초에 걸쳐 생명력으로 회생", uniqueEffectKey: "lifeRecoupTakenDamage", uniqueEffectParams: { pct: 18, duration: 4 }, stats: [{ id: "armor", min: 140, max: 200 }, { id: "flatHp", min: 90, max: 130 }, { id: "poisonChance", min: 10, max: 16 }, { id: "resChaos", min: 14, max: 20 }, { id: "dotTakenDamageReducePct", min: 6, max: 9 }] },
    { name: "균열유리 장의", slots: ["갑옷"], reqTier: 14, contentUnlock: 'voidrift', dropOnly: { type: 'grandBreach', id: 'grand_breach_run' }, uniqueEffect: "부적 저주 지속시간 +30%, 저주 간격 −6%", uniqueEffectKey: "conditionManual", uniqueEffectParams: { durationPct: 30, cdrPct: 6 }, stats: [{ id: "energyShield", min: 120, max: 170 }, { id: "energyShieldPct", min: 20, max: 30 }, { id: "chaosPctDmg", min: 18, max: 26 }, { id: "resChaos", min: 12, max: 18 }, { id: "resPen", min: 4, max: 6 }] },
    { name: "해구의 대검", slots: ["무기"], reqTier: 13, contentUnlock: 'ocean', dropOnly: { type: 'oceanDepth' }, uniqueEffect: "적 처치 후 6초간 흡혈 효율 +50%", uniqueEffectKey: "leechEfficiencyOnKill", uniqueEffectParams: { duration: 6, efficiencyPct: 50 }, stats: [{ id: "flatDmg", min: 50, max: 70 }, { id: "coldPctDmg", min: 22, max: 32 }, { id: "leech", min: 0.8, max: 1.2 }, { id: "aspd", min: 6, max: 9 }, { id: "critDmg", min: 20, max: 30 }] },
    { name: "천리안", slots: ["투구"], reqTier: 12, uniqueEffect: "원거리 스킬의 첫 조준 거리 및 투사체 비행 거리 +1칸 (같은 거리 보너스)", uniqueEffectKey: "rangeFirstAim", stats: [{ id: "evasion", min: 110, max: 160 }, { id: "energyShield", min: 110, max: 160 }, { id: "flatHp", min: 55, max: 80 }, { id: "accuracy", min: 20, max: 35 }] },
    { name: "파수탑 감시 투구", slots: ["투구"], reqTier: 17, contentUnlock: 'colony', syncEffectOnLoad: true, dropOnly: { type: 'colony', minTier: 15 }, uniqueEffect: "적이 8명 이상인 경우 회피 60% 증폭", uniqueEffectKey: "crowdEvasionMore", uniqueEffectParams: { minEnemies: 8, morePct: 60 }, stats: [{ id: "evasion", min: 200, max: 280 }, { id: "evasionPct", min: 30, max: 42 }, { id: "flatHp", min: 100, max: 140 }, { id: "resAll", min: 14, max: 18 }, { id: "move", min: 8, max: 12 }] },
    { name: "구름 서고의 고리", slots: ["반지"], reqTier: 18, contentUnlock: 'sky', dropOnly: { type: 'skyTower', minTier: 15 }, uniqueEffect: "장착한 보조스킬룬 하나당 적에게 주는 피해 2% 증폭", uniqueEffectKey: "cosmosVerdictSupportDamage", uniqueEffectParams: { morePerSupportPct: 2 }, stats: [{ id: "spellPctDmg", min: 20, max: 28 }, { id: "energyShield", min: 70, max: 100 }, { id: "resAll", min: 12, max: 16 }, { id: "crit", min: 3, max: 5 }] },
    { name: "끝을 넘은 손", slots: ["장갑"], reqTier: 22, contentUnlock: 'beyond', syncEffectOnLoad: true, dropOnly: { type: 'beyondBoundary', minTier: 15 }, uniqueEffect: "공격 시 2% 확률로 일반 적 즉사", uniqueEffectKey: "instakillNormalOnHitPct", uniqueEffectParams: { pct: 2 }, stats: [{ id: "aspd", min: 12, max: 16 }, { id: "crit", min: 6, max: 8 }, { id: "critDmg", min: 40, max: 55 }, { id: "flatHp", min: 80, max: 110 }, { id: "resAll", min: 14, max: 18 }] },
    { name: "관측 너머의 대검", slots: ["무기"], reqTier: 24, contentUnlock: 'beyond', dropOnly: { type: 'beyondBoundary', minTier: 15 }, uniqueEffect: "최대 생명력 100당 물리 피해 +1%", uniqueEffectKey: "hpToPhysPct", stats: [{ id: "flatDmg", min: 120, max: 160 }, { id: "physPctDmg", min: 34, max: 48 }, { id: "flatHp", min: 100, max: 140 }, { id: "critDmg", min: 40, max: 60 }, { id: "aspd", min: 8, max: 12 }] },
    // 재사용 대기시간 세팅(2026-10-21 사용자: 전도성 난격 같은 이동 룬을 세팅이 갖춰지면 난사). 칼이 된 발걸음은 공격 룬 대신 이동 룬을
    // 공격 칸에 두고(js/skills.js isAttackRuneBlockedByMobilityBoots), 되감긴 모래시계는 재사용 대기시간 감소 상한을 올린다.
    { name: "칼이 된 발걸음", slots: ["신발"], reqTier: 14, uniqueEffect: "공격 스킬룬을 쓸 수 없음. 이동 스킬룬을 공격 스킬룬 칸에 둘 수 있고, 그 룬은 공격 속도대로 나가며 보조스킬룬을 받음", uniqueEffectKey: "mobilityRuneAsAttack", stats: [{ id: "move", min: 12, max: 18 }, { id: "aspd", min: 6, max: 10 }, { id: "evasion", min: 90, max: 140 }, { id: "mobilityCooldownRecovery", min: 10, max: 20 }, { id: "resAll", min: 8, max: 12 }] },
    { name: "되감긴 모래시계", slots: ["목걸이"], reqTier: 16, uniqueEffect: "재사용 대기시간 감소 상한 +10%p", uniqueEffectKey: "cooldownReductionCap", uniqueEffectParams: { pct: 10 }, stats: [{ id: "cooldownRecovery", min: 15, max: 25 }, { id: "cooldownReduction", min: 6, max: 10 }, { id: "pctHp", min: 6, max: 10 }, { id: "resAll", min: 10, max: 16 }, { id: "aspd", min: 4, max: 8 }] },
    {"name": "나이테의 파수", "slots": ["무기"], "reqTier": 10, "uniqueEffect": "막기 성공 시 에너지 보호막 3% 회복", "uniqueEffectKey": "blockRecoverEnergyShieldPct", "uniqueEffectParams": {"pct": 3}, "stats": [{"id": "flatDmg", "min": 25, "max": 38},{"id": "energyShield", "min": 35, "max": 50},{"id": "armorPct", "min": 12, "max": 18}]},
    {"name": "산맥의 단면", "slots": ["무기"], "reqTier": 12, "uniqueEffect": "타격 시 12% 확률로 공격 피해 80%의 균열파 발동", "uniqueEffectKey": "realmRiftWaveOnHit", "uniqueEffectParams": {"chance": 12, "damagePct": 80}, "stats": [{"id": "flatDmg", "min": 38, "max": 52},{"id": "slamPctDmg", "min": 20, "max": 28},{"id": "aoePctDmg", "min": 12, "max": 16}]},
    {"name": "매복자의 접칼", "slots": ["무기"], "reqTier": 3, "uniqueEffect": "비껴내기 성공 시 3초간 그림자 은신(이동속도/회피/치명타 피해 +20%)", "uniqueEffectKey": "deflectGrantShadowStealth", "uniqueEffectParams": {"duration": 3, "move": 20, "evasionPct": 20, "critDmg": 20}, "stats": [{"id": "flatDmg", "min": 8, "max": 14},{"id": "aspd", "min": 4, "max": 8},{"id": "evasion", "min": 12, "max": 20}]},
    {"name": "가시의 서명", "slots": ["무기"], "reqTier": 17, "uniqueEffect": "타격마다 적의 카오스 저항 −2%(최대 6중첩)", "uniqueEffectKey": "hitApplyChaosResDown", "uniqueEffectParams": {"perHit": 2, "maxStacks": 6}, "stats": [{"id": "flatDmg", "min": 42, "max": 58},{"id": "poisonChance", "min": 12, "max": 18},{"id": "dotPctDmg", "min": 20, "max": 30}]},
    {"name": "되짚는 제비", "slots": ["무기"], "reqTier": 5, "uniqueEffect": "투사체 룬이 관통 후 귀환. 왕복 타격은 각각 50% 피해 (창공 각인 우선)", "uniqueEffectKey": "projectilePatternMode", "uniqueEffectParams": {"mode": "return", "damageMultiplier": 1}, "stats": [{"id": "flatDmg", "min": 12, "max": 20},{"id": "aspd", "min": 5, "max": 8},{"id": "move", "min": 4, "max": 6}]},
    {"name": "천둥의 표적", "slots": ["무기"], "reqTier": 17, "uniqueEffect": "감전된 적에게 주는 피해 +25%", "uniqueEffectKey": "hitShockedEnemyDamageMorePct", "uniqueEffectParams": {"pct": 25}, "stats": [{"id": "flatDmg", "min": 45, "max": 60},{"id": "shockChance", "min": 12, "max": 18},{"id": "critDmg", "min": 22, "max": 32}]},
    {"name": "빈 둥지의 울림", "slots": ["무기"], "reqTier": 4, "uniqueEffect": "소환수가 죽으면 4초간 피해 +20%", "uniqueEffectKey": "summonDeathDamageBuff", "uniqueEffectParams": {"pct": 20, "duration": 4}, "stats": [{"id": "summonPctDmg", "min": 12, "max": 20},{"id": "flatHp", "min": 18, "max": 28},{"id": "aspd", "min": 3, "max": 6}]},
    {"name": "뇌운의 굴절", "slots": ["무기"], "reqTier": 17, "uniqueEffect": "원소 타격마다 적의 원소 저항 −2%(최대 −12%)", "uniqueEffectKey": "stackingElementalResDownOnHit", "uniqueEffectParams": {"perHit": 2, "max": 12}, "stats": [{"id": "spellFlatDmg", "min": 30, "max": 48},{"id": "lightPctDmg", "min": 20, "max": 30},{"id": "crit", "min": 5, "max": 8}]},
    {"name": "벌지기의 연막병", "slots": ["무기"], "reqTier": 4, "uniqueEffect": "타격 시 6% 확률로 벌 소환(최대 3마리)", "uniqueEffectKey": "queenBeeSummonOnHit", "uniqueEffectParams": {"chance": 6, "hitPct": 65, "intervalSec": 1, "attacks": 2, "maxBees": 3}, "stats": [{"id": "flatDmg", "min": 8, "max": 14},{"id": "potionPctDmg", "min": 10, "max": 16},{"id": "poisonChance", "min": 4, "max": 8}]},
    {"name": "역병의 마개", "slots": ["무기"], "reqTier": 17, "uniqueEffect": "적 처치 시 10% 확률로 생명력 14% 시체 폭발", "uniqueEffectKey": "corpseExplodeOnKill", "uniqueEffectParams": {"chance": 10, "lifePct": 14}, "stats": [{"id": "flatDmg", "min": 40, "max": 54},{"id": "chaosPctDmg", "min": 18, "max": 28},{"id": "potionPctDmg", "min": 20, "max": 32}]},
    {"name": "잔불의 기도", "slots": ["무기"], "reqTier": 5, "uniqueEffect": "치명타 적중 시 에너지 보호막 재충전 대기시간을 0.25초 앞당김 (재사용 대기시간 0.6초)", "uniqueEffectKey": "critAdvanceEnergyShieldRecharge", "uniqueEffectParams": {"advanceSec": 0.25, "cooldownSec": 0.6}, "stats": [{"id": "firePctDmg", "min": 12, "max": 18},{"id": "crit", "min": 4, "max": 7},{"id": "energyShield", "min": 14, "max": 22}]},
    {"name": "조종을 울리는 자", "slots": ["무기"], "reqTier": 20, "uniqueEffect": "저주 한도 +1, 적용된 저주 1개당 최종 피해 +5%", "uniqueEffectKey": "curseCrown", "uniqueEffectParams": {"extraCurseCap": 1, "finalDmgPerCursePct": 5}, "stats": [{"id": "flatDmg", "min": 54, "max": 72},{"id": "lightPctDmg", "min": 24, "max": 36},{"id": "regen", "min": 0.6, "max": 1}]},
    { name: "마지막 수호의 향로", slots: ["무기"], reqTier: 15, dropOnly: { type: 'colony' }, uniqueEffect: "사망 방지 보호막(최대 생명력 15%) 25초마다 재생성", uniqueEffectKey: "realmDeathWard", uniqueEffectParams: { hpPct: 15, cooldown: 25 }, stats: [{ id: "flatDmg", min: 95, max: 140 }, { id: "physPctDmg", min: 30, max: 40 }, { id: "resAll", min: 8, max: 12 }] }
];

// 수확물 소켓(2026-11-03 사용자): 이 고유들의 소켓에는 그루터기 함의 다 자란 꽃, 열매, 덩굴, 뿌리(STUMP_BOX_KINDS)를 넣는다.
// 효과 키 → 받는 종류. 장신구는 늘 뚫린 공허 소켓 하나가 주얼이나 그 종류를 받고, 갑옷은 종류마다 소켓이 하나씩이다(js/equipment-sockets.js).
const HARVEST_SOCKET_UNIQUES = Object.freeze({
    witheredEcho: Object.freeze(['flower']),    // 마른 꽃잎 고리(반지)
    fruitSocket: Object.freeze(['fruit']),      // 떨어지지 않는 열매(목걸이)
    vineSocket: Object.freeze(['vine']),        // 감기는 덩굴손(장갑)
    amberTime: Object.freeze(['root']),         // 뿌리에 얽힌 시간(허리띠, 키는 옛 이름 호박에 갇힌 시간의 것)
    harvestSockets: Object.freeze(['flower', 'fruit', 'vine', 'root'])   // 풍작의 갑주(갑옷)
});

// 칼이 된 발걸음의 효과 키와 이름: 저장(js/save-migrations.js), 장착 규칙(js/skills.js), 전투(js/mobility-skill.js)가 함께 본다.
const MOBILITY_RUNE_ATTACK_KEY = 'mobilityRuneAsAttack';
const MOBILITY_RUNE_ATTACK_UNIQUE = '칼이 된 발걸음';
/** 그 신발을 신었는가(state.equipment의 고유 효과 키). */
function isMobilityRuneAttackWorn(state) {
    return Object.values((state && state.equipment) || {}).some(item => item && item.rarity === 'unique' && item.uniqueEffectKey === MOBILITY_RUNE_ATTACK_KEY);
}

const REALM_UNIQUE_SLOTS = ['무기', '투구', '갑옷', '장갑', '신발', '목걸이', '반지', '허리띠'];
const CHAOS_REALM_ENTRIES = [
    { name: '파열의 언약', effect: '출혈 중인 적에게 주는 피해 22% 증폭' },
    { name: '균열의 정수', effect: '타격 시 12% 확률로 공격 피해 80%의 균열파 발동' },
    { name: '공허의 갈고리', effect: '카오스 피해의 8%를 즉시 생명력으로 흡수' },
    { name: '타락각 투구', effect: '중독 최대 중첩 +1' },
    { name: '균열군주의 피부', effect: '피격 시 10% 확률로 1.5초 무적 장막' },
    { name: '독성 심연갑', effect: '중독 지속시간 +35%' },
    { name: '침식 장갑', effect: '공격 시 적의 모든 저항이 5% 감소 (최대 4중첩)' },
    { name: '망각 추적화', effect: '처치 후 20초간 이동 속도 +10% (쿨타임 1초, 최대 20중첩, 새로운 맵 진입 시 초기화)' },
    { name: '잠식 목걸이', effect: '저주가 걸린 적이 받는 피해 +10%, 공격 적중 시 적에게 걸린 저주의 지속시간이 갱신됨' },
    { name: '절단 반지', effect: '적의 모든 재생 효율 50% 감소, 최소 피해 보정 +10%' }
];
const UNDERWORLD_REALM_ENTRIES = [
    { name: '심층 제련검', effect: '방어도 1000당 물리 피해 +3%' },
    { name: '암반 분쇄검', effect: '적의 원래 물리 피해 감소의 절반만큼 적이 받는 피해 증가.' },
    { name: '망자 감시투구', effect: '사망 방지 보호막(최대생명력 12%) 20초마다 재생성' },
    { name: '지하 성채갑', effect: '방어도의 물리 피해 감소가 모든 지속 피해에도 적용' },
    { name: '대지 구속장갑', effect: '근접 타격 시 2초간 방어도 5% 증폭 (최대 3중첩)' },
    { name: '철벽 척력화', effect: '적이 근접 공격으로 닿으면 그 적을 1칸 밀어냄 (보스 제외, 같은 적은 1.5초에 한 번)', syncEffectOnLoad: true },
    { name: '룬 심장 목걸이', effect: '공명력 +150, 보조스킬룬 한도 +3' },
    { name: '지맥 반지', effect: '생명력 재생 속도 25% 증폭, 생명력 재생 +2%' },
    { name: '골렘 허리띠', effect: '최대 생명력 +35%' },
    { name: '중핵 결속대', effect: '모든 최대 저항 +3%' }
];
// 우주계 전용 도감 고유 — 단일 소스(이름 ↔ 실제 구현된 고유효과 ↔ 설명이 항상 일치)
// 모든 key 는 getPlayerStats 의 고유효과 파이프라인에 실제 구현된 효과만 사용한다.
const COSMOS_CODEX = [
    { name: '잿불의 인장', key: 'realmAllResDownOnHit', params: { perHit: 3, max: 4, duration: 5 }, desc: '타격마다 적의 모든 저항 −3%(최대 4중첩, 5초 지속)' },
    { name: '빗발치는 화살', key: 'projectileDoubleStrikePct', params: { pct: 10 }, desc: '투사체가 10% 확률로 한 번 더 적중' },
    { name: '무너지지 않는 둑', key: 'genericTakenDamageReducePct', params: { pct: 10 }, desc: '받는 모든 피해 10% 추가 감소' },
    { name: '뒤바뀐 운명', key: 'rollGapDamagePct', params: {}, desc: '최소 피해 보정과 최대 피해 보정의 차이만큼 피해 증가(%)' },
    { name: '흐르는 잔상', key: 'deflectGrantShadowStealth', params: { duration: 3, move: 20, evasionPct: 20, critDmg: 20 }, desc: '비껴내기 성공 시 3초간 그림자 은신(이동속도/회피/치명타 피해 +20%)' },
    { name: '공명하는 핵', key: 'realmResonanceAndSuppCap', params: { resonancePower: 150, suppCap: 3 }, desc: '공명력 +150, 보조스킬룬 한도 +3' },
    { name: '빛을 두른 살갗', key: 'lifePctAsEnergyShield', params: { pct: 15 }, desc: '최대 생명력의 15%만큼 에너지 보호막을 추가로 부여' },
    { name: '되돌아오는 빚', key: 'lifeRecoupTakenDamage', params: { pct: 25, duration: 4 }, desc: '받은 피해의 25%를 4초에 걸쳐 생명력으로 재차 회복' },
    { name: '새겨진 낙인', key: 'stackingElementalResDownOnHit', params: { perHit: 2, max: 22 }, desc: '원소 타격마다 적의 원소 저항 −2%(최대 −22%)' },
    { name: '저주받은 왕관', key: 'curseCrown', params: { extraCurseCap: 1, finalDmgPerCursePct: 5 }, desc: '저주 한도 +1, 적용된 저주 1개당 최종 피해 +5%' },
    { name: '질주의 발자국', key: 'realmKillMoveStacks', params: { movePerStack: 5, maxStacks: 20, duration: 20, cooldownSec: 1 }, desc: '적 처치 시 이동 속도 +5%(최대 20중첩, 20초)' },
    { name: '우주 먼지', key: 'instakillNormalOnHitPct', params: { pct: 5 }, desc: '공격 시 5% 확률로 일반 적 즉사' },
    { name: '언더독', key: 'underdogNonMaxRollMorePct', params: { pct: 20 }, desc: '공격 시 해당 공격 피해가 최대 피해 보정값이 아닌 경우 피해 20% 증폭' },
    { name: '길잡이 나침반', key: 'riderCompass', params: {}, desc: '이동 직후 각 몬스터에게 가하는 첫 타격 피해 2배(몬스터별 1회)' },
    { name: '떨어지는 별똥', key: 'meteorFootsteps', params: { chance: 18, damagePct: 180 }, desc: '이동 중 18% 확률로 유성이 낙하(공격력의 180%)' },
    { name: '뒤집힌 전류', key: 'invertShockTaken', params: {}, desc: '자신이 받는 감전이 반대로 적용되어 이로운 효과가 됨' },
    { name: '갈래 화살', key: 'projectileExtraShotChance', params: { chance: 10, shots: 2 }, desc: '투사체가 추가로 발사될 때 10% 확률로 2발이 추가됨' },
    { name: '번개를 쫓는 자', key: 'shockTracerGreaves', params: { shockEffectPct: 20, strikeDamagePct: 420, icdSec: 0.6 }, desc: '감전 효과 +20%, 0.6초마다 추적 번개 발사(공격력의 420%)' },
    { name: '최대 이윤', key: 'rollGapCritAndDs', params: {}, desc: '최소 피해 보정값과 최대 피해 보정값의 차이만큼 치명타 피해 배율과 연속 타격 확률 증가' },
    { name: '균형의 결정', key: 'uniqueMaxResAll', params: { pct: 4 }, desc: '모든 원소 저항 최대치 +4%' },
    { name: '부식의 장막', key: 'chaosTakenDamageReducePct', params: { pct: 15 }, desc: '받는 카오스 피해 15% 감소' },
    { name: '좀먹는 독니', key: 'hitApplyChaosResDown', params: { perHit: 2, maxStacks: 12 }, desc: '타격마다 적의 카오스 저항 −2%(최대 12중첩)' },
    { name: '피를 마시는 고리', key: 'leechEfficiencyOnKill', params: { duration: 8, efficiencyPct: 90 }, desc: '적 처치 후 8초간 흡혈 효율 +90%' },
    { name: '시체밭', key: 'corpseExplodeOnKill', params: { chance: 16, lifePct: 16 }, desc: '처치 시 16% 확률로 시체 폭발(최대 생명력의 16%)' },
    { name: '끊어진 회복', key: 'realmEnemyRegenCutAndMinRoll', params: { enemyRegenRateMul: 0.5, minRoll: 15 }, desc: '적의 생명력 재생 50% 감소, 최소 피해 보정 +15%' },
    { name: '메아리의 오브', key: 'conditionManual', params: { durationPct: 80, cdrPct: 16 }, desc: '부적 저주 지속시간 +80%, 저주 간격 −16%' },
    { name: '거인의 심장', key: 'realmMaxHpPct', params: { pctHp: 35 }, desc: '최대 생명력 +35%' },
    { name: '깜빡이는 보호막', key: 'esAmpAndRecoverOnCrit', params: { ampPct: 0, recoverPctOnCrit: 2 }, desc: '치명타 적중 시 에너지 보호막 2% 회복' },
    { name: '외로운 사냥', key: 'uniqueTakenReduceWhen1Enemy', params: { pct: 10 }, desc: '적이 1명일 때 받는 피해 10% 감소' },
    { name: '덧나는 상처', key: 'bleedWeightOnBleedingHit', params: {}, desc: '이미 출혈 중인 적을 타격하면 출혈 피해 가중치가 증가' },
    { name: '짓누르는 중력', key: 'uniqueTakenReduceWhen2Enemies', params: { pct: 15 }, desc: '주변 적이 2명 이상일 때 받는 피해 15% 감소' },
    { name: '용맥의 수호', key: 'dragonVeinGuard', params: { chance: 22, duration: 2, hpPct: 8 }, desc: '피격 시 22% 확률로 2초간 보호막 생성(최대 생명력의 8%)' },
    { name: '저주의 표적', key: 'realmCursedTakenAndRefresh', params: { takenMul: 1.10, refreshSec: 4 }, desc: '저주받은 적이 받는 피해 +10%, 적의 저주를 4초마다 갱신' },
    { name: '성장의 증표', key: 'flatDmgPerLevel', params: { perLevel: 2 }, desc: '레벨당 추가 공격 피해 +2' },
    { name: '파수꾼의 갑주', key: 'guardianArmor', params: { takenLessPct: 8, bossTakenLessPct: 12 }, desc: '받는 피해 8% 감소(보스에게는 12%)' },
    { name: '깨우침의 등불', key: 'xpGainPct', params: { pct: 10 }, desc: '경험치 획득량 +10%' },
    { name: '망령의 분노', key: 'summonDeathDamageBuff', params: { pct: 40, duration: 4 }, desc: '소환수가 죽으면 4초간 피해 +40%' },
    { name: '깨어난 보석', key: 'uniqueGemLevelBonus', params: { level: 2 }, desc: '모든 스킬룬 레벨 +2' },
    { name: '사냥개의 송곳니', key: 'summonCritAspdStacks', params: { aspd: 10, maxStacks: 6, duration: 4 }, desc: '소환수가 치명타 적중 시 공격 속도 +10%(최대 6중첩, 4초)' },
    { name: '마르지 않는 샘', key: 'realmRegenRateAndRegen', params: { regenRatePct: 25, regen: 2.5 }, desc: '생명력 재생 속도 +25%, 생명력 재생 +2.5%' },
    { name: '비껴내는 손목', key: 'uniqueDeflectDamageReduce', params: { pct: 10 }, desc: '비껴내기 시 받는 피해 −10%' },
    { name: '독보의 자취', key: 'venomStride', params: { poisonMorePct: 25, poisonExtraStack: 1 }, desc: '중독 피해 +25%, 중독 중첩 +1' },
    { name: '깨지지 않는 비늘', key: 'realmMeleeArmorAmp', params: { ampPct: 5, maxStacks: 3, duration: 2 }, desc: '근접 타격 시 방어도 +5% 증폭(최대 3중첩, 2초)' },
    { name: '스쳐가는 그림자', key: 'crowdEvasionMore', params: { minEnemies: 10, morePct: 100 }, desc: '적이 10명 이상인 경우 회피 100% 증폭' },
    { name: '신성한 맹세', key: 'esToLightPct', params: {}, desc: '번개 스킬의 기본 피해가 최대 에너지 보호막 100당 +1% 증가' },
    { name: '군세의 부름', key: 'summonCapBonus', params: { cap: 3 }, desc: '소환수 한도 +3' },
    { name: '감전된 표적', key: 'hitShockedEnemyDamageMorePct', params: { pct: 50 }, desc: '감전된 적에게 주는 피해 +50%' },
    { name: '충직한 군대', key: 'summonEfficiencyBonus', params: { pct: 25 }, desc: '소환 효율 +25%' },
    { name: '응수의 보답', key: 'blockRecoverEnergyShieldPct', params: { pct: 3 }, desc: '막기 성공 시 에너지 보호막 3% 회복' },
    { name: '갑주를 두른 독', key: 'realmArmorAppliesToDot', params: {}, desc: '방어도가 지속 피해(도트)에도 적용됨' }
];
const COSMOS_REALM_ENTRIES = COSMOS_CODEX.map(entry => ({
    name: entry.name,
    effect: entry.desc,
    uniqueEffectKey: entry.key,
    uniqueEffectParams: entry.params
}));
const REALM_STAT_PACKS = {
    chaos: [
        [{ id: 'chaosPctDmg', min: 26, max: 44 }, { id: 'resChaos', min: 15, max: 24 }, { id: 'leech', min: 1.0, max: 1.8 }, { id: 'dotPctDmg', min: 22.7, max: 25.9 }, { id: 'resPen', min: 7.3, max: 8.2 }],
        [{ id: 'flatDmg', min: 38, max: 58 }, { id: 'critDmg', min: 20, max: 40 }, { id: 'physIgnore', min: 7, max: 13 }, { id: 'physPctDmg', min: 30, max: 34.3 }, { id: 'aspd', min: 14.7, max: 16.8 }],
        [{ id: 'flatHp', min: 80, max: 132 }, { id: 'dr', min: 7, max: 12 }, { id: 'resAll', min: 8, max: 14 }, { id: 'pctHp', min: 22.7, max: 25.9 }, { id: 'regen', min: 0.73, max: 0.84 }]
    ],
    underworld: [
        [{ id: 'armorPct', min: 20, max: 34 }, { id: 'evasionPct', min: 20, max: 34 }, { id: 'energyShieldPct', min: 20, max: 34 }, { id: 'flatHp', min: 83.3, max: 94 }, { id: 'resAll', min: 16.7, max: 18.8 }],
        [{ id: 'flatHp', min: 90, max: 145 }, { id: 'dr', min: 8, max: 14 }, { id: 'regen', min: 1.0, max: 1.8 }, { id: 'pctHp', min: 26.7, max: 29.9 }, { id: 'resAll', min: 18, max: 20.1 }],
        [{ id: 'resF', min: 13, max: 22 }, { id: 'resC', min: 13, max: 22 }, { id: 'resL', min: 13, max: 22 }, { id: 'flatHp', min: 90, max: 100.7 }, { id: 'dr', min: 17.3, max: 19.5 }]
    ],
    cosmos: [
        [{ id: 'resPen', min: 8, max: 16 }, { id: 'elementalPctDmg', min: 24, max: 42 }, { id: 'crit', min: 6, max: 11 }, { id: 'critDmg', min: 54.7, max: 61.1 }, { id: 'resAll', min: 18, max: 20.1 }],
        [{ id: 'gemLevel', min: 1, max: 1 }, { id: 'suppCap', min: 1, max: 1 }, { id: 'resAll', min: 9, max: 15 }, { id: 'flatHp', min: 90, max: 100.7 }, { id: 'elementalPctDmg', min: 35.3, max: 39.6 }],
        [{ id: 'flatDmg', min: 40, max: 62 }, { id: 'aspd', min: 10, max: 17 }, { id: 'maxDmgRoll', min: 7, max: 13 }, { id: 'critDmg', min: 54.7, max: 61.1 }, { id: 'resPen', min: 7.1, max: 8 }],
        [{ id: 'move', min: 14, max: 22 }, { id: 'critDmg', min: 22, max: 42 }, { id: 'resChaos', min: 10, max: 18 }, { id: 'flatHp', min: 90, max: 100.7 }, { id: 'resAll', min: 18, max: 20.1 }]
    ]
};
const REALM_UNIQUE_DROP_TIER_RANGES = {
    chaos: { min: 12, max: 15 },
    underworld: { min: 13, max: 15 },
    cosmos: { min: 16, max: 20 }
};
function pushRealmUniqueSet(realm, entries, tierStart) {
    let packs = REALM_STAT_PACKS[realm] || REALM_STAT_PACKS.cosmos;
    let dropTypeByRealm = { chaos: 'chaosRealm', underworld: 'underworld', cosmos: 'cosmos' };
    let dropTierRange = REALM_UNIQUE_DROP_TIER_RANGES[realm] || REALM_UNIQUE_DROP_TIER_RANGES.cosmos;
    entries.forEach((entry, i) => {
        let cosmosEffect = (realm === 'cosmos' && entry.uniqueEffectKey) ? { key: entry.uniqueEffectKey, params: entry.uniqueEffectParams } : null;
        let realmEffectMap = {
            '파열의 언약': { key: 'realmBleedingEnemyDamageMore', params: { morePct: 22 } },
            '균열의 정수': { key: 'realmRiftWaveOnHit', params: { chance: 12, damagePct: 80 } },
            '공허의 갈고리': { key: 'realmChaosDamageInstantLeech', params: { pct: 8 } },
            '타락각 투구': { key: 'venomStride', params: { poisonMorePct: 0, poisonExtraStack: 1 } },
            '균열군주의 피부': { key: 'realmInvulnerableBarrierOnHit', params: { chance: 10, duration: 1.5 } },
            '독성 심연갑': { key: 'realmPoisonDuration', params: { durationPct: 35 } },
            '침식 장갑': { key: 'realmAllResDownOnHit', params: { perHit: 5, max: 4, duration: 5 } },
            '망각 추적화': { key: 'realmKillMoveStacks', params: { movePerStack: 10, maxStacks: 20, duration: 20, cooldownSec: 1 } },
            '잠식 목걸이': { key: 'realmCursedTakenAndRefresh', params: { takenMul: 1.10, refreshSec: 4 } },
            '절단 반지': { key: 'realmEnemyRegenCutAndMinRoll', params: { enemyRegenRateMul: 0.5, minRoll: 10 } },
            '심층 제련검': { key: 'realmArmorToPhysicalDamage', params: { pctPer1000: 3 } },
            '암반 분쇄검': { key: 'realmPhysDrHalfTakenAsMore', params: { ratio: 0.5 } },
            '망자 감시투구': { key: 'realmDeathWard', params: { hpPct: 12, cooldown: 20 } },
            '지하 성채갑': { key: 'realmArmorAppliesToDot', params: {} },
            '대지 구속장갑': { key: 'realmMeleeArmorAmp', params: { ampPct: 5, maxStacks: 3, duration: 2 } },
            '철벽 척력화': { key: 'realmRepelMelee', params: { cells: 1, cooldownSec: 1.5 } },
            '룬 심장 목걸이': { key: 'realmResonanceAndSuppCap', params: { resonancePower: 150, suppCap: 3 } },
            '지맥 반지': { key: 'realmRegenRateAndRegen', params: { regenRatePct: 25, regen: 2 } },
            '골렘 허리띠': { key: 'realmMaxHpPct', params: { pctHp: 35 } },
            '중핵 결속대': { key: 'realmAllMaxRes', params: { maxRes: 3 } }
        };
        let realmNamed = realmEffectMap[entry.name] || null;
        let dropTier = dropTierRange.min + Math.floor((i * (dropTierRange.max - dropTierRange.min + 1)) / entries.length);
        UNIQUE_DB.push({
            name: entry.name,
            slots: [REALM_UNIQUE_SLOTS[i % REALM_UNIQUE_SLOTS.length]],
            reqTier: tierStart + Math.floor(i / 4),
            realmCodexOnly: true,
            syncEffectOnLoad: realm === 'cosmos' || !!entry.syncEffectOnLoad,
            realm,
            dropOnly: { type: dropTypeByRealm[realm] || 'cosmos', minTier: dropTier },
            uniqueEffect: entry.effect,
            uniqueEffectKey: realmNamed ? realmNamed.key : (cosmosEffect ? cosmosEffect.key : undefined),
            uniqueEffectParams: realmNamed ? realmNamed.params : (cosmosEffect ? cosmosEffect.params : undefined),
            stats: JSON.parse(JSON.stringify(packs[i % packs.length]))
        });
    });
}
pushRealmUniqueSet('chaos', CHAOS_REALM_ENTRIES, 12);
pushRealmUniqueSet('underworld', UNDERWORLD_REALM_ENTRIES, 16);
pushRealmUniqueSet('cosmos', COSMOS_REALM_ENTRIES, 18);


const COSMOS_BOSS_REWARD_DB = {
    'planet-46': {
        equipment: ['우연한 충돌', '하말리스의 균열', '궤도', '충돌 없는 궤도'],
        jewel: { id: 'cbj_hamalis_meteor_shard', name: '운석 파편', uniqueEffect: '스킬 타겟 수 +(1~3), 투사체 피해 +20%', stats: [{ id: 'targetAny', val: 2 }, { id: 'projectilePctDmg', val: 20 }] },
        talisman: { id: 'cbt_hamalis_collision', name: '하말리스의 충돌', uniqueEffect: '투사체 추가 발사 +2, 몬스터에게 가하는 첫 공격의 피해 1.1배', stats: [{ stat: 'projectileExtraShots', value: 2, label: '투사체 추가 발사' }, { stat: 'firstHitDamageMorePct', value: 10, label: '첫 공격 피해 증폭(%)' }] }
    },
    'planet-47': {
        equipment: ['디프다르의 대검', '심해', '조수', '두 번째 심장'],
        jewel: { id: 'cbj_diphdar_bloodstone', name: '디프다르의 혈석', uniqueEffect: '흡수가 생명력이 최대가 되어도 사라지지 않음', stats: [{ id: 'leech', val: 1.2 }, { id: 'leechKeepFullLife', val: 1 }] },
        talisman: { id: 'cbt_diphdar_current', name: '디프다르의 조류', uniqueEffect: '생명력 흡수 캡 없음', stats: [{ stat: 'leechRateCap', value: 1000, label: '흡수 속도 캡 추가' }, { stat: 'leechTotalCap', value: 1000, label: '흡수 전체 캡 추가' }, { stat: 'leechInstanceCap', value: 1000, label: '흡수 타격당 캡 추가' }] }
    },
    'planet-48': {
        equipment: ['완벽한 균형', '주베누비아의 천칭', '쌍성', '오차 없는 천칭'],
        jewel: { id: 'cbj_zubenubia_balance', name: '주베누비아의 균형', uniqueEffect: '장비 소켓에 주벤샤말의 심판 주얼과 함께 끼우고 두 주얼의 키스톤이 같으면 해당 키스톤 할당', cosmosKeystoneJewel: true, stats: [{ id: 'resAll', val: 12 }, { id: 'dr', val: 4 }] },
        talisman: { id: 'cbt_zubenubia_choice', name: '주베누비아의 선택', special: 'cosmosChoice', uniqueEffect: '표식이 가로면 모든 스킬룬 레벨 +2 / 세로면 모든 스킬룬 레벨 -2, 보조스킬룬 한도 +2', stats: [] }
    },
    'planet-49': {
        equipment: ['주벤샤말의 심판하는 검', '최종 관문', '판결문', '최후통첩'],
        jewel: { id: 'cbj_zubenshamali_judgment', name: '주벤샤말의 심판', uniqueEffect: '장비 소켓에 주베누비아의 균형 주얼과 함께 끼우고 두 주얼의 키스톤이 같으면 해당 키스톤 할당', cosmosKeystoneJewel: true, stats: [{ id: 'lightPctDmg', val: 18 }, { id: 'resPen', val: 6 }] },
        talisman: { id: 'cbt_zubenshamali_verdict', name: '주벤샤말의 판결', special: 'cosmosLightningVariance', uniqueEffect: '번개 피해의 최종 피해가 0.8배~1.5배 사이에서 무작위로 결정됨', stats: [] }
    },
    'planet-45': {
        equipment: ['인력', '태초의 대폭발', '에니프론의 혜성', '빛보다 먼저'],
        jewel: { id: 'cbj_enifron_faded_stone', name: '바래진 우주석', uniqueEffect: '우주석 공격 옵션의 보수적인 증폭을 보조함', stats: [{ id: 'pctDmg', val: 8 }, { id: 'coldPctDmg', val: 6 }] },
        talisman: { id: 'cbt_enifron_repulsion', name: '척력', special: 'cosmosRepulsion', uniqueEffect: '맞닿은 부적의 효과 무효화, 그 밖의 모든 부적 효과 25% 증가', stats: [] }
    }
};

const COSMOS_BOSS_RELIC_DB = {
    'planet-46': { id: 'cbr_hamalis_impact', bossId: 'planet-46', name: '하말리스의 충돌 유물', desc: '하말리스 우주석의 무작위 옵션 1줄을 보스 옵션으로 리롤합니다.' },
    'planet-47': { id: 'cbr_diphdar_tide', bossId: 'planet-47', name: '디프다르의 조수 유물', desc: '디프다르 우주석의 무작위 옵션 1줄을 보스 옵션으로 리롤합니다.' },
    'planet-48': { id: 'cbr_zubenubia_balance', bossId: 'planet-48', name: '주베누비아의 균형 유물', desc: '주베누비아 우주석의 무작위 옵션 1줄을 보스 옵션으로 리롤합니다.' },
    'planet-49': { id: 'cbr_zubenshamali_judgment', bossId: 'planet-49', name: '주벤샤말의 심판 유물', desc: '주벤샤말 우주석의 무작위 옵션 1줄을 보스 옵션으로 리롤합니다.' },
    'planet-45': { id: 'cbr_enifron_charge', bossId: 'planet-45', name: '에니프론의 돌진 유물', desc: '에니프론 우주석의 무작위 옵션 1줄을 보스 옵션으로 리롤합니다.' }
};


const COSMOS_BOSS_STONE_COMMON_OPTIONS = [
    { stat: 'pctDmg', min: 2, max: 6, label: '피해 증가(%)' },
    { stat: 'flatDmg', min: 4, max: 12, label: '공격 피해 추가' },
    { stat: 'crit', min: 1, max: 3, label: '치명타 확률(%)' },
    { stat: 'critDmg', min: 5, max: 12, label: '치명타 피해(%)' },
    { stat: 'aspd', min: 1, max: 4, label: '공격 속도(%)' },
    { stat: 'resPen', min: 1, max: 4, label: '저항 관통(%)' },
    { stat: 'minDmgRoll', min: 1, max: 4, label: '최소 피해 보정(%)' },
    { stat: 'maxDmgRoll', min: 1, max: 4, label: '최대 피해 보정(%)' }
];

const COSMOS_BOSS_STONE_DEFENSE_OPTIONS = [
    { stat: 'flatHp', min: 80, max: 150, label: '최대 생명력' },
    { stat: 'pctHp', min: 5, max: 9, label: '최대 생명력 증가(%)' },
    { stat: 'regen', min: 0.5, max: 1.0, label: '생명력 재생(%)' },
    { stat: 'resAll', min: 4, max: 7, label: '모든 저항(%)' },
    { stat: 'armorPct', min: 10, max: 18, label: '방어도 증가(%)' },
    { stat: 'evasionPct', min: 10, max: 18, label: '회피 증가(%)' },
    { stat: 'energyShieldPct', min: 10, max: 18, label: '에너지 보호막 증가(%)' }
];

const COSMOS_BOSS_STONE_OPTION_POOLS = {
    '1': {
        name: '하말리스 우주석',
        options: [
            { stat: 'physPctDmg', min: 3, max: 8, label: '물리 피해 증가(%)' },
            { stat: 'projectilePctDmg', min: 4, max: 10, label: '투사체 피해 증가(%)' },
            { stat: 'firstHitDamageMorePct', min: 2, max: 6, label: '첫 공격 피해 증폭(%)' },
            { stat: 'flatDmg', min: 6, max: 16, label: '공격 피해 추가' },
            { stat: 'slamPctDmg', min: 3, max: 8, label: '강타 피해 증가(%)' },
            { stat: 'slamEchoChance', min: 1, max: 4, label: '강타 여진 확률(%)' },
            ...COSMOS_BOSS_STONE_COMMON_OPTIONS,
            ...COSMOS_BOSS_STONE_DEFENSE_OPTIONS
        ],
        bossOptions: [
            { stat: 'cosmosAlwaysFirstHitChancePct', min: 5, max: 12, label: '첫 공격 취급 확률(%)' },
            { stat: 'projectileExtraShots', min: 1, max: 1, label: '투사체 추가 발사' },
            { stat: 'maxDmgRoll', min: 3, max: 8, label: '최대 피해 보정(%)' }
        ]
    },
    '2': {
        name: '디프다르 우주석',
        options: [
            { stat: 'chaosPctDmg', min: 3, max: 8, label: '카오스 피해 증가(%)' },
            { stat: 'poisonChance', min: 4, max: 10, label: '중독 확률(%)' },
            { stat: 'critDmg', min: 6, max: 14, label: '치명타 피해(%)' },
            { stat: 'leech', min: 0.2, max: 0.6, label: '생명력 흡수(%)' },
            { stat: 'dotPctDmg', min: 3, max: 8, label: '지속 피해 배율(%)' },
            { stat: 'summonResPen', min: 1, max: 3, label: '소환수 저항 관통(%)' },
            ...COSMOS_BOSS_STONE_COMMON_OPTIONS,
            ...COSMOS_BOSS_STONE_DEFENSE_OPTIONS
        ],
        bossOptions: [
            { stat: 'uniqueInstantLeechPct', min: 3, max: 8, label: '즉시 흡수 비율(%)' },
            { stat: 'chaosPctDmg', min: 7, max: 14, label: '카오스 피해 증가(%)' },
            { stat: 'crit', min: 1, max: 3, label: '치명타 확률(%)' }
        ]
    },
    '3': {
        name: '주베누비아 우주석',
        options: [
            { stat: 'firePctDmg', min: 3, max: 7, label: '화염 피해 증가(%)' },
            { stat: 'coldPctDmg', min: 3, max: 7, label: '냉기 피해 증가(%)' },
            { stat: 'lightPctDmg', min: 3, max: 7, label: '번개 피해 증가(%)' },
            { stat: 'elementalPctDmg', min: 3, max: 8, label: '원소 피해 증가(%)' },
            { stat: 'summonPctDmg', min: 3, max: 8, label: '소환수 피해 증가(%)' },
            { stat: 'summonFlatDmg', min: 3, max: 9, label: '소환수 추가 피해' },
            ...COSMOS_BOSS_STONE_COMMON_OPTIONS,
            ...COSMOS_BOSS_STONE_DEFENSE_OPTIONS
        ],
        bossOptions: [
            { stat: 'gemLevel', min: 1, max: 1, label: '모든 스킬룬 레벨' },
            { stat: 'runeResonancePower', min: 3, max: 8, label: '공명력' },
            { stat: 'pctDmg', min: 6, max: 12, label: '피해 증가(%)' }
        ]
    },
    '4': {
        name: '주벤샤말 우주석',
        options: [
            { stat: 'lightPctDmg', min: 3, max: 8, label: '번개 피해 증가(%)' },
            { stat: 'crit', min: 1, max: 4, label: '치명타 확률(%)' },
            { stat: 'critDmg', min: 6, max: 16, label: '치명타 피해(%)' },
            { stat: 'shockEffect', min: 5, max: 12, label: '감전 효과(%)' },
            { stat: 'dotPctDmg', min: 3, max: 8, label: '지속 피해 배율(%)' },
            { stat: 'slamPctDmg', min: 3, max: 8, label: '강타 피해 증가(%)' },
            ...COSMOS_BOSS_STONE_COMMON_OPTIONS,
            ...COSMOS_BOSS_STONE_DEFENSE_OPTIONS
        ],
        bossOptions: [
            { stat: 'resPen', min: 3, max: 8, label: '저항 관통(%)' },
            { stat: 'cosmosLightningVariance', min: 1, max: 1, label: '번개 최종 피해 변동 활성' },
            { stat: 'lightPctDmg', min: 7, max: 14, label: '번개 피해 증가(%)' }
        ]
    },
    '5': {
        name: '에니프론 우주석',
        options: [
            { stat: 'coldPctDmg', min: 3, max: 8, label: '냉기 피해 증가(%)' },
            { stat: 'chillChance', min: 5, max: 12, label: '냉각 확률(%)' },
            { stat: 'freezeChance', min: 2, max: 6, label: '동결 확률(%)' },
            { stat: 'minDmgRoll', min: 2, max: 6, label: '최소 피해 보정(%)' },
            { stat: 'summonAspd', min: 1, max: 4, label: '소환수 공격 속도(%)' },
            { stat: 'summonCritDmg', min: 5, max: 12, label: '소환수 치명타 피해(%)' },
            ...COSMOS_BOSS_STONE_COMMON_OPTIONS,
            ...COSMOS_BOSS_STONE_DEFENSE_OPTIONS
        ],
        bossOptions: [
            { stat: 'cosmosBossDamageMorePct', min: 5, max: 12, label: '보스 피해 증폭(%)' },
            { stat: 'coldPctDmg', min: 7, max: 14, label: '냉기 피해 증가(%)' },
            { stat: 'aspd', min: 5, max: 10, label: '공격 속도(%)' }
        ]
    },
    '6': {
        name: '바래진 우주석',
        options: [
            { stat: 'pctDmg', min: 5, max: 12, label: '피해 증가(%)' },
            { stat: 'flatDmg', min: 10, max: 22, label: '공격 피해 추가' },
            { stat: 'elementalPctDmg', min: 5, max: 12, label: '원소 피해 증가(%)' },
            { stat: 'firePctDmg', min: 5, max: 12, label: '화염 피해 증가(%)' },
            { stat: 'coldPctDmg', min: 5, max: 12, label: '냉기 피해 증가(%)' },
            { stat: 'lightPctDmg', min: 5, max: 12, label: '번개 피해 증가(%)' },
            { stat: 'critDmg', min: 10, max: 22, label: '치명타 피해(%)' },
            { stat: 'resPen', min: 2, max: 6, label: '저항 관통(%)' }
        ],
        bossOptions: [
            { stat: 'cosmosBossDamageMorePct', min: 7, max: 15, label: '보스 피해 증폭(%)' },
            { stat: 'gemLevel', min: 1, max: 1, label: '모든 스킬룬 레벨' },
            { stat: 'runeResonancePower', min: 5, max: 10, label: '공명력' }
        ]
    }
};

const COSMOS_BOSS_UNIQUE_EQUIPMENT = [
    { name: '우연한 충돌', slots: ['무기'], reqTier: 10, dropOnly: { type: 'cosmosBoss', bossId: 'planet-46' }, uniqueEffect: '모든 공격이 항상 해당 몬스터에게 가하는 첫 공격으로 간주됨', uniqueEffectKey: 'cosmosAlwaysFirstHit', stats: [{ id: 'flatDmg', min: 48, max: 72 }, { id: 'physPctDmg', min: 34, max: 48 }, { id: 'resPen', min: 8, max: 12 }, { id: 'maxDmgRoll', min: 8, max: 13 }, { id: 'critDmg', min: 35, max: 52 }] },
    { name: '하말리스의 균열', slots: ['갑옷'], reqTier: 10, dropOnly: { type: 'cosmosBoss', bossId: 'planet-46' }, uniqueEffect: '에너지보호막 25% 증폭, 적의 공격피해 중 25%가 에너지 보호막을 무시하고 생명력에 직접적인 피해를 줌', uniqueEffectKey: 'cosmosEnergyShieldAmpBypass', uniqueEffectParams: { ampPct: 25, bypassPct: 25 }, stats: [{ id: 'energyShield', min: 180, max: 260 }, { id: 'energyShieldPct', min: 28, max: 42 }, { id: 'flatHp', min: 110, max: 160 }, { id: 'dr', min: 8, max: 12 }, { id: 'resAll', min: 12, max: 18 }] },
    { name: '궤도', slots: ['반지'], reqTier: 10, dropOnly: { type: 'cosmosBoss', bossId: 'planet-46' }, uniqueEffect: '공격 피해 배율이 몬스터별로 1.3배↔0.7배 사이를 왕복', uniqueEffectKey: 'cosmosOrbitCycle', uniqueEffectParams: { high: 1.3, low: 0.7, step: 0.2 }, stats: [{ id: 'crit', min: 6, max: 10 }, { id: 'critDmg', min: 34, max: 52 }, { id: 'physPctDmg', min: 24, max: 38 }, { id: 'resPen', min: 6, max: 10 }, { id: 'resAll', min: 10, max: 16 }] },
    { name: '디프다르의 대검', slots: ['무기'], reqTier: 10, dropOnly: { type: 'cosmosBoss', bossId: 'planet-47' }, uniqueEffect: '흡수의 20%가 즉시 적용됨', uniqueEffectKey: 'instantLeechAndDoubleDamage', uniqueEffectParams: { instantLeechPct: 20, doubleDamageChance: 0 }, stats: [{ id: 'flatDmg', min: 42, max: 66 }, { id: 'chaosPctDmg', min: 28, max: 44 }, { id: 'leech', min: 1.2, max: 1.8 }, { id: 'dotPctDmg', min: 24, max: 36 }, { id: 'resChaos', min: 14, max: 22 }] },
    { name: '심해', slots: ['갑옷'], reqTier: 10, dropOnly: { type: 'cosmosBoss', bossId: 'planet-47' }, uniqueEffect: '흡수 속도가 20% 감폭하는 대신 모든 흡수 캡 2배', uniqueEffectKey: 'cosmosDeepSeaLeechCaps', uniqueEffectParams: { rateLessPct: 20, capMul: 2 }, stats: [{ id: 'energyShield', min: 150, max: 230 }, { id: 'flatHp', min: 95, max: 145 }, { id: 'regen', min: 1.1, max: 1.7 }, { id: 'resChaos', min: 16, max: 24 }, { id: 'dotTakenDamageReducePct', min: 8, max: 12 }] },
    { name: '조수', slots: ['목걸이'], reqTier: 10, dropOnly: { type: 'cosmosBoss', bossId: 'planet-47' }, uniqueEffect: '에너지 보호막 회복속도 증가가 에너지 보호막 대신 생명력 재생에 적용됨', uniqueEffectKey: 'cosmosTideEsRegenToLife', stats: [{ id: 'gemLevel', min: 1, max: 1 }, { id: 'chaosPctDmg', min: 26, max: 40 }, { id: 'leech', min: 1.0, max: 1.6 }, { id: 'resPen', min: 7, max: 11 }, { id: 'energyShieldRegen', min: 12, max: 20 }] },
    { name: '완벽한 균형', slots: ['무기'], reqTier: 20, dropOnly: { type: 'cosmosBoss', bossId: 'planet-48' }, uniqueEffect: '받는 피해가 항상 물리, 화염, 냉기, 번개, 카오스로 동등하게 나눠짐', uniqueEffectKey: 'cosmosEqualDamageSplit', stats: [{ id: 'flatDmg', min: 54, max: 78 }, { id: 'minDmgRoll', min: 8, max: 12 }, { id: 'maxDmgRoll', min: 8, max: 12 }, { id: 'resAll', min: 14, max: 22 }, { id: 'dr', min: 5, max: 8 }] },
    { name: '주베누비아의 천칭', slots: ['방패'], reqTier: 20, dropOnly: { type: 'cosmosBoss', bossId: 'planet-48' }, uniqueEffect: '화염, 냉기, 번개, 카오스 저항과 물리 피해 감소를 모두 더한 뒤 적절히 분배', uniqueEffectKey: 'cosmosBalanceMitigation', stats: [{ id: 'armor', min: 170, max: 250 }, { id: 'energyShield', min: 150, max: 230 }, { id: 'resAll', min: 16, max: 24 }, { id: 'blockChanceMax', min: 3, max: 3 }, { id: 'dr', min: 7, max: 11 }] },
    { name: '쌍성', slots: ['허리띠'], reqTier: 20, dropOnly: { type: 'cosmosBoss', bossId: 'planet-48' }, uniqueEffect: '공명력 1.5배, 보조스킬룬 한도 절반', uniqueEffectKey: 'cosmosTwinStarResonance', uniqueEffectParams: { resonanceMul: 1.5, supportCapMul: 0.5 }, stats: [{ id: 'pctHp', min: 18, max: 28 }, { id: 'flatHp', min: 110, max: 170 }, { id: 'resAll', min: 14, max: 22 }, { id: 'minDmgRoll', min: 6, max: 10 }, { id: 'maxDmgRoll', min: 6, max: 10 }] },
    { name: '주벤샤말의 심판하는 검', slots: ['무기'], reqTier: 20, dropOnly: { type: 'cosmosBoss', bossId: 'planet-49' }, uniqueEffect: '번개 피해가 감전 대신 심판 상태를 부여하여 적의 모든 저항을 감소시킴', uniqueEffectKey: 'cosmosJudgmentLightning', uniqueEffectParams: { resDown: 15, duration: 4 }, stats: [{ id: 'flatDmg', min: 58, max: 84 }, { id: 'lightPctDmg', min: 32, max: 48 }, { id: 'crit', min: 8, max: 12 }, { id: 'critDmg', min: 56, max: 78 }, { id: 'resPen', min: 9, max: 13 }] },
    { name: '최종 관문', slots: ['방패'], reqTier: 20, dropOnly: { type: 'cosmosBoss', bossId: 'planet-49' }, uniqueEffect: '죽음에 이르는 공격을 받을 시 12% 확률로 죽음에 저항하여 그 피해를 무효화', uniqueEffectKey: 'cosmosDeathResist', uniqueEffectParams: { chance: 12 }, stats: [{ id: 'energyShield', min: 180, max: 280 }, { id: 'energyShieldPct', min: 28, max: 42 }, { id: 'resAll', min: 16, max: 25 }, { id: 'blockChanceMax', min: 3, max: 3 }, { id: 'dotTakenDamageReducePct', min: 10, max: 14 }] },
    { name: '판결문', slots: ['투구'], reqTier: 20, dropOnly: { type: 'cosmosBoss', bossId: 'planet-49' }, uniqueEffect: '장착한 보조스킬룬 하나당 적에게 주는 피해 2% 증폭', uniqueEffectKey: 'cosmosVerdictSupportDamage', uniqueEffectParams: { morePerSupportPct: 2 }, stats: [{ id: 'crit', min: 7, max: 11 }, { id: 'critDmg', min: 48, max: 70 }, { id: 'resPen', min: 8, max: 12 }, { id: 'energyShield', min: 120, max: 190 }, { id: 'resAll', min: 14, max: 22 }] },
    { name: '인력', slots: ['신발'], reqTier: 28, dropOnly: { type: 'cosmosBoss', bossId: 'planet-45' }, uniqueEffect: '부적의 수호 줄이 생명력과 상관없이 늘 켜짐', uniqueEffectKey: 'cosmosGuardianConditionInstant', stats: [{ id: 'move', min: 22, max: 30 }, { id: 'aspd', min: 16, max: 24 }, { id: 'evasion', min: 160, max: 240 }, { id: 'resPen', min: 8, max: 12 }, { id: 'critDmg', min: 36, max: 56 }] },
    { name: '태초의 대폭발', slots: ['장갑'], reqTier: 28, dropOnly: { type: 'cosmosBoss', bossId: 'planet-45' }, uniqueEffect: '보스에게 주는 피해 25% 증폭', uniqueEffectKey: 'cosmosBossDamageMore', uniqueEffectParams: { morePct: 25 }, stats: [{ id: 'aspd', min: 16, max: 24 }, { id: 'crit', min: 7, max: 11 }, { id: 'critDmg', min: 54, max: 76 }, { id: 'physPctDmg', min: 32, max: 46 }, { id: 'resPen', min: 9, max: 13 }] },
    { name: '에니프론의 혜성', slots: ['반지'], reqTier: 28, dropOnly: { type: 'cosmosBoss', bossId: 'planet-45' }, uniqueEffect: '모든 피해가 냉각 유발, 플레이어는 적에게 동결을 유발할 수 없음', uniqueEffectKey: 'cosmosCometChillNoFreeze', stats: [{ id: 'coldPctDmg', min: 26, max: 40 }, { id: 'chillChance', min: 100, max: 100 }, { id: 'move', min: 12, max: 18 }, { id: 'aspd', min: 12, max: 18 }, { id: 'resAll', min: 14, max: 22 }] },
    { name: '충돌 없는 궤도', slots: ['신발'], reqTier: 10, cosmosChase: true, dropOnly: { type: 'cosmosBoss', bossId: 'planet-46' }, uniqueEffect: '적이 하나뿐일 때 받는 피해 16% 감폭', uniqueEffectKey: 'uniqueTakenReduceWhen1Enemy', uniqueEffectParams: { pct: 16 }, stats: [{ id: 'move', min: 24, max: 32 }, { id: 'armor', min: 150, max: 230 }, { id: 'evasion', min: 150, max: 230 }, { id: 'flatHp', min: 90, max: 140 }, { id: 'resAll', min: 12, max: 18 }] },
    { name: '두 번째 심장', slots: ['허리띠'], reqTier: 14, cosmosChase: true, dropOnly: { type: 'cosmosBoss', bossId: 'planet-47' }, uniqueEffect: '최대 생명력의 25%를 에너지 보호막으로 추가', uniqueEffectKey: 'lifePctAsEnergyShield', uniqueEffectParams: { pct: 25 }, stats: [{ id: 'pctHp', min: 20, max: 30 }, { id: 'flatHp', min: 130, max: 190 }, { id: 'leech', min: 1.2, max: 1.8 }, { id: 'resChaos', min: 18, max: 28 }, { id: 'energyShieldRegen', min: 14, max: 22 }] },
    { name: '오차 없는 천칭', slots: ['갑옷'], reqTier: 20, cosmosChase: true, dropOnly: { type: 'cosmosBoss', bossId: 'planet-48' }, uniqueEffect: '모든 저항 최대치가 80%로 고정', uniqueEffectKey: 'fixedAllMaxRes', uniqueEffectParams: { max: 80 }, stats: [{ id: 'flatHp', min: 170, max: 250 }, { id: 'energyShield', min: 170, max: 250 }, { id: 'armor', min: 210, max: 310 }, { id: 'evasion', min: 210, max: 310 }, { id: 'resAll', min: 20, max: 30 }] },
    { name: '최후통첩', slots: ['목걸이'], reqTier: 24, cosmosChase: true, dropOnly: { type: 'cosmosBoss', bossId: 'planet-49' }, uniqueEffect: '죽음에 이르는 공격을 받을 시 25% 확률로 판결을 유예', uniqueEffectKey: 'cosmosDeathResist', uniqueEffectParams: { chance: 25 }, stats: [{ id: 'gemLevel', min: 1, max: 1 }, { id: 'critDmg', min: 58, max: 86 }, { id: 'resPen', min: 10, max: 15 }, { id: 'resAll', min: 16, max: 24 }, { id: 'flatHp', min: 90, max: 140 }] },
    { name: '빛보다 먼저', slots: ['장갑'], reqTier: 28, cosmosChase: true, dropOnly: { type: 'cosmosBoss', bossId: 'planet-45' }, uniqueEffect: '보스에게 주는 피해 35% 증폭', uniqueEffectKey: 'cosmosBossDamageMore', uniqueEffectParams: { morePct: 35 }, stats: [{ id: 'aspd', min: 20, max: 28 }, { id: 'move', min: 18, max: 26 }, { id: 'crit', min: 8, max: 12 }, { id: 'critDmg', min: 62, max: 88 }, { id: 'resPen', min: 10, max: 15 }] }
]
COSMOS_BOSS_UNIQUE_EQUIPMENT.forEach(unique => UNIQUE_DB.push(unique));
UNIQUE_DB.push(...incidentEquipment);
UNIQUE_DB.push(
    { ...storyKeepsakes.sap, slots: ['방패'], reqTier: 5,
      uniqueEffectKey: 'sapBranch', syncEffectOnLoad: true,
      uniqueEffect: '초과 회복을 가장 위태로운 아군에게 전달. 소환수가 받으면 다음 적중에 회복량만큼 물리 피해 추가. 최대 생명력 6% 한도, 재사용 1초',
      stats: [{id:'flatHp',min:24,max:50},{id:'regen',min:1,max:2},{id:'resAll',min:4,max:9}] },
    { ...storyKeepsakes.birth, slots: ['장갑'], reqTier: 12,
      uniqueEffectKey: 'palmEcho', syncEffectOnLoad: true,
      uniqueEffect: '낙과 무기 동작을 다음 적합한 시전에 50% 위력으로 한 번 더 발동. 재사용 8초 동안 장갑의 공격 속도 12%를 잃음',
      stats: [{id:'aspd',min:12,max:12},{id:'crit',min:2,max:4},{id:'flatHp',min:35,max:60}] }
);

for (const { source, name, slots, reqTier, uniqueEffectKey, uniqueEffect, stats } of sacredFinds) {
    UNIQUE_DB.push({ name, slots, reqTier, uniqueEffectKey, uniqueEffect, stats,
        dropOnly:{type:'atlasLate', bossId:source}, ultraRare:true, syncEffectOnLoad:true });
}
// Acquisition realm is presentation metadata, not an effect activation condition.
// Keep realmCodexOnly unchanged: existing main-codex rewards and hunt targets retain their contract.
UNIQUE_DB.forEach(unique => {
    const action = gearReactions.get(unique.name);
    if (action && action.key === unique.uniqueEffectKey) {
        unique.syncEffectOnLoad = true;
        unique.uniqueEffect += '\n' + action.text;
        unique.uniqueEffectParams = { ...unique.uniqueEffectParams, reaction:action.id };
    }
    const drop = unique.dropOnly;
    if (!drop) return;
    const realm = { chaosRealm: 'chaos', underworld: 'underworld', cosmos: 'cosmos', cosmosBoss: 'cosmos' }[drop.type]
        || (drop.id === 'cosmos_astra' ? 'cosmos' : null);
    if (!realm) return;
    unique.realm = realm;
    // High-tier fixed bases must not make their identities unreachable below the realm's loot cap.
    if (unique.ultraRare && (realm === 'chaos' || realm === 'underworld')) {
        drop.minTier = Math.min(unique.reqTier, REALM_UNIQUE_DROP_TIER_RANGES[realm].max);
    }
});

// An extra boss roll independent of ordinary equipment/rarity rolls and underworld's loot reduction: per content, the chance a boss
// drops a unique only that content has (dropOnly.type). 창공의 탑, 벌집 and 군락지 joined on 2026-10-19 (주문, 플라스크, 향로 고유).
const REALM_BOSS_UNIQUE_DROP_RULES = Object.freeze({
    chance: Object.freeze({ chaosRealm: 0.03, underworld: 0.03, cosmos: 0.03, skyTower: 0.08, beehive: 0.2, colony: 0.05, labyrinth: 0.06, trial: 0.08, meteor: 0.08, grandBreach: 0.06, oceanDepth: 0.06, beyondBoundary: 0.08 }), ultraRareShare: 0.01 });
// Root bosses (js/combat-kill-rewards.js grantSeasonBossRewards): the share of kills that drop a unique, and of those the boss's own
// (data/maps.js signatureUnique).
const ROOT_BOSS_UNIQUE_RULES = Object.freeze({ chance: 0.4, signatureShare: 0.5 });

const CURRENCY_LEGACY_MERGE = Object.freeze({
    magicBud: ['transmute', 'augment', 'alteration'],
    sapBud: ['regal', 'exalted'],
    formlessDew: ['alchemy', 'chaos'],
    goldenRule: ['divine'],
    emberBranch: ['tainted'],
    ouroboros: ['woodsmanTouch'],
    blightSpore: ['scour'],
    pruningShears: ['annulment'],
    fairyRing: ['chance']
});

function getCanonicalCurrencyKey(currencyKey) {
    let key = String(currencyKey || '');
    let merged = Object.entries(CURRENCY_LEGACY_MERGE).find(([, legacyKeys]) => legacyKeys.includes(key));
    return merged ? merged[0] : key;
}

const ORB_DB = {
    ...Object.fromEntries(Object.entries(seasonTools).map(([key,{name,desc,guide}])=>[key,{name,desc,guide}])),
    sapElbow: { name:'황금 관절', desc:'희귀 방어구의 방어 접두어를 수로로 변환하거나 효율 재설정', guide:'황금 길의 끝에서 지킨 방울당 5%, 마지막 공납에서는 10%씩 합산합니다. 최대 1개. 수로가 접두어 한 칸을 차지합니다. T1~7은 1단계, T8~14는 2단계, T15 이상은 3단계입니다. 나이테 원정과 방어구 승급에도 쓰입니다.' },
    sapHeart: { name:'고동치는 심재', desc:'3단계 수로 연결 또는 황금 관절 3개와 함께 일반 옵션 1줄을 빈 기본 옵션 칸으로 이동', guide:'마지막 공납에서 수액을 차단하면 6%, 집중 사냥 중에는 12% 확률로 얻습니다. 3단계 수로의 저장과 회귀를 연결하거나, 황금 관절 3개와 함께 빈 기본 옵션에 일반 옵션 한 줄을 옮깁니다.' },
    firstPalm: { name:'최초의 손자국', desc:'무기 손금에 후속 동작 추가 또는 두 얼굴의 무기에 보스전 접미어 새김', guide:'빈손을 완료하면 6%, 집중 사냥 중에는 12% 확률로 얻습니다. 손금 발동 시 무기에 맞는 후속 동작을 일으키거나, 두 얼굴의 무기에 보스용 접미어를 새깁니다.' },
    skyDew: { name:'하늘 이슬', desc:'주얼에 무작위 나이테 새김, 관계 교체와 강화', guide:'함 안의 하늘에서 지킨 매듭당 5%, 누가 뚜껑을 닫는가에서는 10%씩 합산합니다. 최대 1개. 나이테 원정에서도 얻습니다. 원래 관계만 3단계까지 강화됩니다. 장신구 승급에도 씁니다.' },
    skySeed: { name:'하늘을 품은 씨앗', desc:'장신구의 일반 홈을 겹나이테 홈으로 변경. 다른 나이테 2종 동시 발동', guide:'‘누가 뚜껑을 닫는가’에서 가지를 지키면 6%, 집중 사냥 중에는 12% 확률로 얻습니다. 장신구에 열린 홈을 겹나이테 홈으로 바꿔 서로 다른 나이테 두 가지를 발동합니다.' },
    palmTrace2: { name:'과열의 손금', desc:'선택한 줄에 유리하게 같은 쪽 두 줄의 등급 재분배. 10%로 합계 −1', guide:'여섯 번의 탄생에서 2%, 빈손에서 4%입니다. 나이테 원정에서도 얻습니다. 접두어 또는 접미어 한 줄을 고르면 같은 쪽에서 짝을 뽑습니다. 두 번 굴려 선택한 줄이 높은 결과를 적용합니다. 무기 승급 효과는 공격 속도입니다.' },
    palmTrace3: { name:'응고의 손금', desc:'접두어 또는 접미어의 등급을 유지하고 종류 교체. 10%로 대상 전체 −1', guide:'여섯 번의 탄생에서 2%, 빈손에서 4%입니다. 나이테 원정에서도 얻습니다. 선택한 쪽의 일반 옵션을 모두 다른 종류로 바꿉니다. 등급 하락은 한 번에 판정합니다. 무기 승급 효과는 물리 피해 감소 무시입니다.' },
    palmTrace4: { name:'탐식의 손금', desc:'같은 쪽 두 줄 중 하나만 남겨 높은 등급 계승. 10%로 계승 등급 −1', guide:'여섯 번의 탄생에서 2%, 빈손에서 4%입니다. 나이테 원정에서도 얻습니다. 접두어 두 줄 또는 접미어 두 줄을 고릅니다. 각 50%로 한 줄만 남고 나머지는 사라집니다. 무기 승급 효과는 생명력 흡수입니다.' },
    palmTrace5: { name:'허상의 손금', desc:'선택한 줄과 같은 계열의 다른 옵션을 빈칸에 추가', guide:'여섯 번의 탄생에서 2%, 빈손에서 4%입니다. 나이테 원정에서도 얻습니다. 장비에 붙을 수 있는 같은 계열 옵션 중 하나를 무작위 등급으로 추가합니다. 무기 승급 효과는 치명타 확률입니다.' },
    palmTrace6: { name:'역류의 손금', desc:'접두어 또는 접미어의 종류를 유지하고 등급과 수치 재설정', guide:'여섯 번의 탄생에서 2%, 빈손에서 4%입니다. 나이테 원정에서도 얻습니다. 선택한 쪽의 일반 옵션을 무기 제작 등급 범위에서 다시 굴립니다. 무기 승급 효과는 지속 피해 배율입니다.' },
    transferStone: { name:'전이석', desc:'일반 접미어 한 줄을 빈 접두어 칸으로 옮깁니다. 등급과 수치는 유지됩니다.', icon:'assets/ui/currency/strong-seal-shard.png', dropUnlocks:['fossilRestore'] },
    artManual: { name:'비전서', desc:'무기의 일반 접두어 한 줄을 지정한 룬의 특정 타격을 강화하는 옵션으로 교체합니다.', icon:'assets/ui/grove/recipe-book.png', dropUnlocks:['gemForge'] },
    balanceWeight: { name:'천칭의 추', desc:'최저 등급 옵션을 선택 계열로 바꾸고 최고 등급 옵션을 한 등급 낮춰 다시 굴립니다.', icon:'assets/items/pixel-refresh-20261108/unique_exact_scales.png', dropUnlocks:['underworld'] },
    wardCord: { name:'금줄', desc:'일반 옵션 한 줄을 금줄로 바꿉니다. 이후 기본 재화로 옵션을 추가할 때 지정 속성을 제외합니다.', icon:'assets/ui/currency/omen-weave-v4.png', dropUnlocks:['stump'] },
    magicBud: { name: '마법의 새싹', desc: '일반 아이템을 마법 아이템으로 만들고 옵션을 부여합니다. 마법 아이템의 옵션은 1~2줄로 다시 굴립니다.' },
    sapBud: { name: '수액 봉오리', desc: '마법 아이템을 희귀로 승급하며 옵션 1줄을 추가합니다. 희귀 아이템에는 옵션 1줄을 추가합니다.' },
    formlessDew: { name: '형체 없는 이슬', desc: '일반 아이템을 희귀로 만들거나, 희귀 아이템의 옵션을 모두 다시 굴립니다.' },
    goldenRule: { name: '황금률', desc: '아이템 옵션 수치를 다시 굴립니다.' },
    fairyRing: { name: '요정의 고리', desc: '일반 장비를 25% 확률로 파괴하거나 같은 부위의 고유 장비로 진화시킵니다. 공허 패시브에는 초월 시도에 사용합니다.' },
    pruningShears: { name: '전정 가위', desc: '우주계 전용 희귀 재화. 제거할 수 없는 옵션을 제외한 추가 옵션 1개를 무작위로 제거합니다.' },
    blightSpore: { name: '마름병 포자', desc: '유니크를 제외한 아이템을 일반 상태로 되돌립니다.' },
    bossKeyFlame: { name: '열쇠: 화염 군주', desc: '루프2 뿌리 보스 [이그니스] 도전권입니다.', source: '혼돈 진입 이후 정예/보스 사냥 (시련/입장권 보스 제외)' },
    bossKeyFrost: { name: '열쇠: 서리 여제', desc: '루프2 뿌리 보스 [글라시아] 도전권입니다.', source: '혼돈 진입 이후 정예/보스 사냥 (시련/입장권 보스 제외)' },
    bossKeyStorm: { name: '열쇠: 폭풍 군단장', desc: '루프2 뿌리 보스 [볼타] 도전권입니다.', source: '혼돈 진입 이후 정예/보스 사냥 (시련/입장권 보스 제외)' },
    beastKeyCerberus: { name: '열쇠: 케르베로스', desc: '루프6 야수 뿌리 보스 [케르베로스] 도전권입니다.', source: '루프 6부터 혼돈 10층 이상 보스 사냥' },
    trialKey3: { name: '시련의 증표', desc: '3차/4차 전직 시련 재도전권입니다.' },
    chaosKey: { name: '카오스 키', desc: '혼돈계에서 드물게 드랍됩니다. 코어 키와 함께 재능 개화 시련을 여는 열쇠입니다.' },
    coreKey: { name: '코어 키', desc: '지하계에서 드물게 드랍됩니다. 카오스 키와 함께 재능 개화 시련을 여는 열쇠입니다.' },
    ouroboros: { name: '우로보로스', desc: '극히 드물게 발견되는 신비한 재화입니다. 장비 하나를 봉인하여 루프(환생)가 진행되어도 초기화되지 않게 합니다.' },
    rivalKey: { name: '표식: 버려진 낙과', desc: '루프31+ 심층(혼돈 심화 21+/혼돈계/지하계/창공의 탑) 보스가 드랍합니다. 버려진 낙과 결투 도전권입니다.' },
    cosmosSovereignKey: { name: '표식: 잔향', desc: '루프31+ 우주계 은하 보스가 드물게 드랍합니다. 아리안로드 도전권입니다.' },
    blessing: { name: '축복의 꽃잎', desc: '장비의 베이스 옵션 값을 80%~120% 구간에서 다시 굴립니다. 허리띠는 액막이 칸 수(1~3)도 다시 굴립니다.' },
    bossCore: { name: '군주의 핵', desc: '루프2 뿌리 보스를 처치하면 얻습니다. 룬 강화의 성공 확률을 올리고 룬 퀄리티 강화에 사용합니다.' },
    fossil: { name: '미궁 화석', desc: '기본 화석 조각입니다. 미궁에서 다양한 타입의 화석으로 정제됩니다.' },
    fossilPrimal: { name: '원시 화석', desc: '화석 복원을 해금하면 미궁에서 발견되고, 남는 화석을 정제해도 얻는 복원 전용 화석입니다. 복원하면 화석과 재화를 얻습니다.' },
    fossilAncientPrimal: { name: '원시 고대 화석', desc: '화석 복원을 해금하면 미궁에서 낮은 확률로 발견되는 복원 전용 화석입니다. 복원하면 전용 화석과 고급 재화 확률이 높습니다.' },
    fossilPrimordial: { name: '태고 화석', desc: '원시 고대 화석 복원으로 얻습니다. 관통/카오스 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilJagged: { name: '톱니 화석', desc: '물리/근접 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilBound: { name: '속박 화석', desc: '생명/방어 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilGale: { name: '돌풍 화석', desc: '속도/치명 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilPrismatic: { name: '프리즘 화석', desc: '저항/원소 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilAbyssal: { name: '심연 화석', desc: '카오스/흡혈/재생 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilBulwark: { name: '방패 화석', desc: '최대 화염/냉기/번개 저항 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다. 방어구 전용: 투구/갑옷/장갑/신발/완갑.' },
    fossilWedge: { name: '쐐기 화석', desc: '투사체/치명 계열 옵션 하나를 확정하여 희귀 아이템의 옵션을 다시 굴립니다.' },
    fossilOld: { name: '오래된 화석', desc: '장비를 희귀 등급으로 재련하며 화석 전용 옵션 한 줄을 확정합니다. 기존 일반 옵션 한 줄을 보존하면 결과 옵션 수가 한 줄 줄어듭니다(최대 4~5줄에서 3~4줄).' },
    fossilRift: { name: '균열 화석', desc: '희귀 아이템의 옵션을 다시 굴리고, 제거할 수 없는 균열 표식과 나머지 추가 옵션 50% 증폭 효과를 부여합니다.' },
    deepWhetstone: { name: '심층 숫돌', desc: '무기와 지침의 퀄리티 재화. 무기는 퀄리티 1%당 베이스 옵션 효과가 1%, 지침은 5%씩 올라 아이템 수량이 늘어납니다.' },
    rootIron: { name: '뿌리철', desc: '방어구 전용 퀄리티 재화. 장비 퀄리티 1%당 베이스 옵션 효과가 1% 증가합니다.' },
    jewelPolish: { name: '보석연마제', desc: '장신구 전용 퀄리티 재화. 장비 퀄리티 1%당 베이스 옵션 효과가 1% 증가합니다.' },
    abyssCatalyst: { name: '심연 촉매', desc: '장비 퀄리티 속성을 순환 변경합니다. 기본 퀄리티는 베이스 옵션을, 속성 퀄리티는 해당 추가 옵션 수치를 증가시킵니다.' },
    catalystFire: { name: '화염 기폭제', desc:'품질 속성을 화염으로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 화염으로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 화염 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다, 그루터기 함 화염 뿌리 둘로도 만듭니다.' },
    catalystCold: { name: '냉기 기폭제', desc:'품질 속성을 냉기로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 냉기로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 냉기 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다, 그루터기 함 냉기 뿌리 둘로도 만듭니다.' },
    catalystLight: { name: '번개 기폭제', desc:'품질 속성을 번개으로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 번개로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 번개 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다, 그루터기 함 번개 뿌리 둘로도 만듭니다.' },
    catalystChaos: { name: '카오스 기폭제', desc:'품질 속성을 카오스로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 카오스로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 카오스 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다, 그루터기 함 카오스 뿌리 둘로도 만듭니다.' },
    catalystPhys: { name: '물리 기폭제', desc:'품질 속성을 물리로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 물리로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 물리 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다, 그루터기 함 물리 뿌리 둘로도 만듭니다.' },
    catalystCrit: { name: '치명 기폭제', desc:'품질 속성을 치명으로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 치명으로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 치명 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다.' },
    catalystSummon: { name: '소환 기폭제', desc:'품질 속성을 소환으로 변경. 품질 +2% (최대 20%, 타락 제외)', guide:'장비의 품질 속성을 소환으로 바꾸고 품질을 2% 올립니다(20%까지, 타락한 장비 제외). 품질은 소환 태그 옵션을 그만큼 키웁니다. 아틀라스의 수액 상처에서 얻습니다.' },
    oilFire: { name: '불씨 기름', desc:'화염 기름. 기름 3개를 조합해 목걸이에 패시브 1개 새김', guide:'목걸이에 바르는 정원 기름(화염). 기름 셋을 바르면 그 조합이 이번 루프에 부르는 패시브 노드 셋 가운데 하나가 새겨집니다. 아틀라스의 시든 정원에서 얻고, 그루터기 함 화염 열매 둘로도 만듭니다.' },
    oilCold: { name: '서리 기름', desc:'냉기 기름. 기름 3개를 조합해 목걸이에 패시브 1개 새김', guide:'목걸이에 바르는 정원 기름(냉기). 기름 셋을 바르면 그 조합이 이번 루프에 부르는 패시브 노드 셋 가운데 하나가 새겨집니다. 아틀라스의 시든 정원에서 얻고, 그루터기 함 냉기 열매 둘로도 만듭니다.' },
    oilLight: { name: '뇌우 기름', desc:'번개 기름. 기름 3개를 조합해 목걸이에 패시브 1개 새김', guide:'목걸이에 바르는 정원 기름(번개). 기름 셋을 바르면 그 조합이 이번 루프에 부르는 패시브 노드 셋 가운데 하나가 새겨집니다. 아틀라스의 시든 정원에서 얻고, 그루터기 함 번개 열매 둘로도 만듭니다.' },
    oilChaos: { name: '그늘 기름', desc:'카오스 기름. 기름 3개를 조합해 목걸이에 패시브 1개 새김', guide:'목걸이에 바르는 정원 기름(카오스). 기름 셋을 바르면 그 조합이 이번 루프에 부르는 패시브 노드 셋 가운데 하나가 새겨집니다. 아틀라스의 시든 정원에서 얻고, 그루터기 함 카오스 열매 둘로도 만듭니다.' },
    uberRootTicketFlame: { name: '그림자 뿌리 입장권: 화염', desc: '지하계 보스가 드물게, 아틀라스 지역 수호자가 처치마다 떨어뜨립니다. 네 속성을 하나씩 바쳐 세계수의 그림자에 도전합니다.' },
    uberRootTicketFrost: { name: '그림자 뿌리 입장권: 냉기', desc: '지하계 보스가 드물게, 아틀라스 지역 수호자가 처치마다 떨어뜨립니다. 네 속성을 하나씩 바쳐 세계수의 그림자에 도전합니다.' },
    uberRootTicketStorm: { name: '그림자 뿌리 입장권: 번개', desc: '지하계 보스가 드물게, 아틀라스 지역 수호자가 처치마다 떨어뜨립니다. 네 속성을 하나씩 바쳐 세계수의 그림자에 도전합니다.' },
    uberRootTicketChaos: { name: '그림자 뿌리 입장권: 카오스', desc: '지하계 보스가 드물게, 아틀라스 지역 수호자가 처치마다 떨어뜨립니다. 네 속성을 하나씩 바쳐 세계수의 그림자에 도전합니다.' },
    runeShard: { name: '지하석 조각', desc: '지하계 전용 지하석 가공 재료입니다. 해금된 번호 중 1개를 확률로 가공해 지하석을 획득합니다.' },
    underCopper: { name: '지하계 구리', desc: '지하계 전용 재화. 인챈트/한계돌파/지하석 강화의 기본 재료입니다.' },
    underSilver: { name: '지하계 은', desc: '지하계 전용 희귀 재화. 중~고급 인챈트 및 한계돌파에 사용됩니다.' },
    underGold: { name: '지하계 금', desc: '지하계 전용 초희귀 재화. 강력한 인챈트, 고급 한계돌파, 지하석 강화에 사용됩니다.' },
    skyEssence: { name: '창공의 정수', desc: '루프4 창공 몬스터에게서 얻습니다. 룬 강화와 창공 각인에 사용합니다.' },
    condensedSkyPower: { name: '응축된 창공의 힘', desc: '창공의 탑에서 얻는 영구 재료입니다. 재화 목록에는 표시되지 않으며 창공석과 영구 룬 강화에 사용됩니다.' },
    emberBranch: { name: '잿불가지', desc: '아이템을 타락시킵니다. 추가 옵션 부여(가득 차 있어도 초과), 품질 +6~10%(최대 30%), 옵션 1줄 무작위 변경, 타락 소켓 추가(주얼 해금 뒤), 변화 없음 중 하나가 일어납니다. 타락 후 제작 불가.' },
    burningEmberBranch: { name: '타오른 잿불가지', desc: '장비를 한 번 더 타락시킵니다(장비 하나에 한 번). 이미 타락한 장비와 고유 장비에도 씁니다. 25% 확률로 장비가 타서 사라지고(재는 그루터기 함 거름), 아니면 타락 전용 줄 2개, 옵션 수치 다시 굽기(줄마다 80~120%), 품질 30% 가운데 하나가 일어나거나 변화가 없습니다. 아틀라스의 잿불 터에서 얻습니다.' },
    jewelCore: { name: '주얼 핵(구)', desc: '이전 버전 재화입니다. 로드 시 주얼 결정으로 자동 통합됩니다.' },
    jewelShard: { name: '주얼 결정', desc: '주얼을 해체하면 얻습니다. 주얼 보관함 뽑기와 조합창의 주얼 융합에 씁니다.' },
    hiveKey: { name: '벌집 열쇠', desc: '벌집 원정 해금 후 혼돈 지역의 적에게서 드물게 발견됩니다. 벌집 원정 입장에 씁니다.' },
    enchantedHoney: { name: '마력 깃든 벌꿀', desc: '장비 옵션 1개를 영구 고정하는 매우 희귀 재화입니다.' },
    venomStinger: { name: '독벌침', desc: '무기에 랜덤 공격 옵션 한 줄을 추가/재설정합니다.' },
    pollen: { name: '꽃가루', desc: '벌집에서 모으는 벌 재화입니다. 벌집 원정의 불리한 선택지가 가져가기도 합니다.' },
    beeswax: { name: '밀랍', desc:'그루터기 함 부적 옵션 1줄의 일부를 복사. 부적당 1회', guide:'벌집 원정을 연 뒤 혼돈 사냥과 벌집 원정에서 얻는 벌 재화입니다. 그루터기 함의 부적에 발라 옵션 한 줄을 일부 복사해 붙입니다(부적마다 한 번).' },
    awakenedEcho: { name: '각성 잔향', desc:'Lv.20 이상 공격 룬을 각성시켜 고유 보너스 부여', guide:'‘해금’의 룬 각성을 열면 정예, 보스에게서 발견되는 각성 재료입니다. Lv.20 이상의 공격 룬을 각성 룬으로 변환해 룬 자체 보너스를 부여할 때 사용됩니다. 각성 각인은 각성 룬이 아니어도 모든 공격 룬에 부여할 수 있습니다.' },
    voidChisel: { name: '공허의 끌', desc: '반지, 목걸이, 허리띠에 주얼을 끼울 홈을 하나 뚫습니다. 다른 부위에는 잿불가지로 타락시켜 홈을 뚫습니다.' },
    sealShard: { name: '봉인편린', desc: '고대 미궁에서 떨어집니다. 그루터기 함에서 하나로 부적 하나를 풉니다.' },
    strongSealShard: { name: '강력한 기운의 봉인편린', desc: '희귀한 고급 봉인편린입니다. 줄이 둘인 더 강한 부적을 풉니다.' },
    radiantSealShard: { name: '찬란한 봉인편린', desc: '극도로 희귀한 최상급 봉인편린입니다. 줄이 둘~셋인 부적을 풀고, 고유 부적 확률이 높습니다.' },
    reefFragment: { name: '암초 조각', desc: '심해에서 발견되는 암초 조각입니다. 심해 거점에 설치하면 낚시 게이지 충전 속도가 증가합니다.' },
    oceanRerollShard: { name: '심해의 파편', desc: '봉인되지 않은 무작위 추가 옵션 1줄의 종류와 수치를 교체하는 심해 전용 재화입니다.' },
    // 붉은 제단, 푸른 제단의 재료(2026-10-10 지갑 재화로): 최종 보스 입장 10개, 제작실에서 하나로 영향 줄 새기기(data/item-influences.js).
    altarEmber: { name: '성화 잉걸', desc:'방어구 기본 옵션 1줄을 태양 줄로 교체. 10개로 괴브니우에게 도전', guide:'붉은 제단에서 얻습니다. 투구, 갑옷, 장갑, 신발, 완갑, 허리띠의 베이스 옵션 한 줄을 태양 줄로 바꿉니다(수호자, 마름 아이템 제외). 10개를 모으면 화로의 괴브니우에게 도전합니다.' },
    altarIchor: { name: '허기의 즙', desc:'방어구 기본 옵션 1줄을 허기 줄로 교체. 10개로 케르눈노스에게 도전', guide:'푸른 제단에서 얻습니다. 투구, 갑옷, 장갑, 신발, 완갑, 허리띠의 베이스 옵션 한 줄을 허기 줄로 바꿉니다(수호자, 마름 아이템 제외). 10개를 모으면 혈맥의 케르눈노스에게 도전합니다.' },
    // 제작 뿌리: 제작실에서 하나를 걸어 두면
    // 그 뿌리가 바꾸는 다음 제작 한 번에 쓰인다(CRAFT_OMENS).
    omenPruning: { name: '가지치기의 뿌리', desc: '다음 전정 가위 사용 시 가장 낮은 등급의 옵션을 제거' },
    omenCompost: { name: '거름의 뿌리', desc: '다음 재련의 새 옵션 등급이 아이템 등급의 절반보다 낮아질 수 없음' },
    omenWeave: { name: '엮음의 뿌리', desc: '다음 제작 시 이미 가지고 있는 옵션들과 비슷한 옵션이 나올 확률이 4배' },
    omenPyre: { name: '성화의 뿌리', desc: '다음 제작 시 세 개의 결과 중 하나를 선택' },
    omenHunger: { name: '허기의 뿌리', desc: '다음 기본 재화 제작 시 결과가 접두어나 접미어에만 적용' },
    // 기억 조각칼: 장비의 제작 칸을 새겨 두고(그 장비는 '기억 새겨짐') 한 번
    // 되돌린다(js/equipment-crafting.js engrave). 체이싱 티어(data/loot-omens.js moments).
    memoryImprint: { name: '기억 조각칼', desc:'장비 등급과 추가 옵션을 기록하고 한 번 복원. 타락, 고유, 융합 유물 제외', guide:'제작실에서 장비의 지금 추가 옵션을 새겨 둡니다(기억 새겨짐). 뒤에 제작이 마음에 들지 않으면 새긴 때의 추가 옵션과 등급으로 한 번 되돌립니다. 베이스 옵션, 퀄리티, 소켓은 그대로이고, 타락한 장비, 고유, 융합 유물에는 쓸 수 없습니다. 기억 싸움에서 드물게 얻습니다.' }
};

/** 제작 뿌리: 걸어 둔 하나(game.craftOmen { key, side })가 actions에 드는 다음 제작 한 번을 바꾸고 하나 줄어든다(js/equipment-crafting.js).
 * effect: prune 가장 낮은 등급 줄을 자름, floor 새 줄 등급 하한 = 아이템 등급 × floorShare, weave 이미 있는 태그를 weaveMul배,
 * choice 제작을 choices번 굴려 하나를 고름(game.craftChoice), side 고른 접두/접미만 재련·추가·수치 변경·제거. boss: 처치마다 그 뿌리 하나(data/atlas-endgame.js rewards).
 * bearer: 늦은 지도(아틀라스 minAtlasTier 등급 이상, 혼돈 minChaosDepth층 이상)의 몬스터가 드물게 뿌리를 품는다(정예 elite, 그 밖 normal 확률).
 * 깨어난 아틀라스에서, 쓰러뜨린 최종 보스의 뿌리만(js/atlas-endgame.js markOmenBearer). 지도 기운 뿌리의 메아리가 늘린다(data/loot-omens.js). */
const CRAFT_OMENS = Object.freeze({
    keys: Object.freeze(['omenPruning', 'omenCompost', 'omenWeave', 'omenPyre', 'omenHunger']),
    effects: Object.freeze({
        omenPruning: Object.freeze({ effect: 'prune', actions: Object.freeze(['annulment']), boss: 'apex_gardener' }),
        omenCompost: Object.freeze({ effect: 'floor', actions: Object.freeze(['transmute', 'alteration', 'alchemy', 'chaos']), boss: 'apex_compost' }),
        omenWeave: Object.freeze({ effect: 'weave', actions: Object.freeze(['transmute', 'alteration', 'alchemy', 'chaos', 'regal', 'exalted']), boss: 'apex_weaver' }),
        omenPyre: Object.freeze({ effect: 'choice', actions: Object.freeze(['transmute', 'alteration', 'alchemy', 'chaos', 'regal', 'exalted']), boss: 'apex_archbishop' }),
        omenHunger: Object.freeze({ effect: 'side', actions: Object.freeze(['alchemy', 'chaos', 'regal', 'exalted', 'divine', 'scour', 'annulment']), boss: 'apex_devourer' })
    }),
    floorShare: 0.5, weaveMul: 4, choices: 3,
    // 지도 한 장에 보통 22~25, 정예 2.5~3마리(2026-10-18 실측, 드랍 시뮬레이터 16등급): 지도 20~25장에 하나.
    bearer: Object.freeze({ minAtlasTier: 10, minChaosDepth: 15, elite: 0.012, normal: 0.0005 })
});
/** The armed omen as saved (game.craftOmen): a known key with its side (허기 only, prefix by default), or null. */
function normalizeCraftOmen(value) {
    const key = value && CRAFT_OMENS.keys.includes(value.key) ? value.key : '';
    if (!key) return null;
    return { key, side: CRAFT_OMENS.effects[key].effect === 'side' && ['prefix', 'suffix'].includes(value.side) ? value.side : 'prefix' };
}
const isCraftResult = row => Boolean(row && typeof row === 'object' && Array.isArray(row.stats) && typeof row.rarity === 'string');
/** A 성화의 뿌리 pick waiting as saved (game.craftChoice { itemId, options }, js/equipment-crafting.js craftBasic): the craft results of
 * one item, the first of which it holds now, or null. */
function normalizeCraftChoice(value) {
    const options = value && Array.isArray(value.options) ? value.options : [];
    return options.length === CRAFT_OMENS.choices && options.every(isCraftResult) && value.itemId != null ? { itemId: value.itemId, options, ...(value.cocoon===true?{cocoon:true}:{}) } : null;
}

// Wallet counters that are not ORB_DB items (no crafting use): the wide-map escrow can hold them, so loot lists name them too.
const WALLET_CURRENCY_INFO = Object.freeze({
    colonyShard: Object.freeze({ icon: 'assets/ui/currency/colony-shard.png', name: '군락지 편린', desc: '군락지에서 얻고 액막이를 해체해도 나옵니다. 30개로 군락지 화면에서 액막이를 만듭니다.' }),
    colonyTrace: Object.freeze({ icon: 'assets/ui/currency/colony-trace.png', name: '군락지 흔적', desc: '군락지 해금 후 심화 혼돈, 벌집 원정, 대균열에서 발견됩니다. 군락지 입장에 씁니다.', dropUnlocks: ['colony'] })
});
/** Name and description of any wallet currency: ORB_DB items first, then the wallet-only counters. */
function getCurrencyInfo(key) {
    if (Object.hasOwn(ORB_DB, key)) return ORB_DB[key];
    return Object.hasOwn(WALLET_CURRENCY_INFO, key) ? WALLET_CURRENCY_INFO[key] : { name: String(key || ''), desc: '' };
}
/** 이름에 색이 있는 재화: [색, 이름에 더 거는 꾸밈] (getStyledOrbName). */
const CURRENCY_NAME_TONES = Object.freeze({
    magicBud: ['#9fd3ff'], sapBud: ['#ffe07a'], blightSpore: ['#ffe07a'], blessing: ['#ffe07a'],
    formlessDew: ['#ffbc8a'], pruningShears: ['#ffbc8a'],
    jewelShard: ['#97dbd8'], colonyShard: ['#b4dba0'], colonyTrace: ['#c2a8e8'],
    goldenRule: ['#ffffff', ' border:1px solid #7a1f1f; border-radius:4px; padding:0 4px; background:#0f1116;'],
    emberBranch: ['#8a2f3f'], burningEmberBranch: ['#ff8a3d', ' text-shadow:0 0 7px rgba(255,138,61,.45);'],
    fairyRing: ['#82dc8b', ' text-shadow:0 0 7px rgba(105,238,143,.35);'], voidChisel: ['#d7a6ff', ' text-shadow:0 0 7px rgba(192,125,255,.4);'],
    memoryImprint: ['#ece0ff', ' border:1px solid #6b4fa0; border-radius:4px; padding:0 4px; background:#120f1a; text-shadow:0 0 7px rgba(201,178,240,.5);']
});
/** 바닥 이름표와 정산 결과의 어두운 배경에 쓰는 재화 색. 속성 재화는 옵션 색과 맞춘다. */
const CURRENCY_CARD_TONES = Object.freeze({
    goldenRule: '#ffe9a8', emberBranch: '#d4596f', ouroboros: '#8fe0a8',
    bossKeyFlame: '#ff9a76', bossKeyFrost: '#8fd3ff', bossKeyStorm: '#ffe083', beastKeyCerberus: '#ff8fa3', trialKey3: '#e9c46a', chaosKey: '#c7a6ff', coreKey: '#e9c46a', rivalKey: '#d8cfc0', cosmosSovereignKey: '#c2a8e8',
    bossCore: '#e4ba79', skyEssence: '#8cd8ef', condensedSkyPower: '#bfeaff', awakenedEcho: '#c7a0ff',
    fossil: '#d9c08a', fossilPrimal: '#e8c98a', fossilAncientPrimal: '#f0d59a', fossilPrimordial: '#f7e2b0', fossilJagged: '#d9c08a', fossilBound: '#d9c08a', fossilGale: '#d9c08a', fossilPrismatic: '#d9c08a', fossilAbyssal: '#c7a6ff', fossilBulwark: '#d9c08a', fossilWedge: '#d9c08a', fossilOld: '#d9c08a', fossilRift: '#c7a6ff',
    deepWhetstone: '#aeb6c2', rootIron: '#c49a78', jewelPolish: '#97dbd8', jewelCore: '#97dbd8', abyssCatalyst: '#b48cff',
    catalystPhys: '#c9a27a', catalystFire: '#ff9a76', catalystCold: '#8fd3ff', catalystLight: '#ffe083', catalystChaos: '#c7a6ff', catalystCrit: '#ffd6f2', catalystSummon: '#a8e6cf',
    oilFire: '#ff9a76', oilCold: '#8fd3ff', oilLight: '#ffe083', oilChaos: '#c7a6ff',
    uberRootTicketFlame: '#ff9a76', uberRootTicketFrost: '#8fd3ff', uberRootTicketStorm: '#ffe083', uberRootTicketChaos: '#c7a6ff',
    runeShard: '#b9a8e0', underCopper: '#d0926a', underSilver: '#cfd6e0', underGold: '#ffd56a',
    hiveKey: '#ffd56a', enchantedHoney: '#ffc24d', venomStinger: '#b8e05a', pollen: '#f0e27a', beeswax: '#e8cf8a',
    sealShard: '#d8c8a0', strongSealShard: '#e9c46a', radiantSealShard: '#fff0b0',
    reefFragment: '#7fd8c8', oceanRerollShard: '#6fb8e8', altarEmber: '#ff9a55', altarIchor: '#e07a8f',
    secondBark: '#d9c08a', rootInvasion: '#a8e08a', unfinishedCocoon: '#c2a8e8', emptyGrace: '#ece0ff',
    reversedRing: '#9fd3ff', twistedEmber: '#ff8a3d', twinSeed: '#a8e6cf', interlockedRings: '#e9c46a',
    myrrh: '#ffbc8a', sapElbow: '#ffd56a', sapHeart: '#ff8fa3', firstPalm: '#ffe9a8', skyDew: '#8cd8ef', skySeed: '#bfeaff',
    palmTrace2: '#ff9a76', palmTrace3: '#8fd3ff', palmTrace4: '#b8e05a', palmTrace5: '#c7a6ff', palmTrace6: '#ff8fa3',
    transferStone: '#7fd8c8', artManual: '#b9a8e0', balanceWeight: '#e8cf8a', wardCord: '#ffc24d',
    omenPruning: '#a8e08a', omenCompost: '#c9a36a', omenWeave: '#9fd3ff', omenPyre: '#ff9a55', omenHunger: '#e07a8f'
});
/** 바닥 이름표는 이름색을 우선한다. 정산 칸과 장식은 기존 칸 색을 유지한다. */
function getCurrencyTone(key, surface = 'card') {
    const nameTone = CURRENCY_NAME_TONES[key]?.[0];
    if (surface === 'name' && nameTone) return nameTone;
    return CURRENCY_CARD_TONES[key] || nameTone || '#d8cfc0';
}
/** Inline currency names for logs and panels. Floor labels use getCurrencyTone directly, including on the first draw of a save. */
function getStyledOrbName(orbKey, name = getCurrencyInfo(orbKey).name) {
    if (orbKey === 'ouroboros') return `<span class="woodsman-touch-name">${name}</span>`;
    if (!Object.hasOwn(CURRENCY_NAME_TONES, orbKey)) return name;
    const [tone, extra = ''] = CURRENCY_NAME_TONES[orbKey];
    return `<span class="orb-tone" style="--orb-tone:${tone};${extra}">${name}</span>`;
}
// Natural drops require at least one usable content branch. Exchanges, refunds and entry rewards keep their own contracts.
for (const [unlock, keys] of [
    ['ringRoute', ['interlockedRings']],
    ['craft', ['omenPruning','omenCompost','omenWeave','omenPyre','omenHunger','memoryImprint','magicBud','sapBud','formlessDew','goldenRule','fairyRing','pruningShears','blightSpore','ouroboros','blessing','emberBranch','burningEmberBranch','deepWhetstone','rootIron','jewelPolish','abyssCatalyst','catalystPhys','catalystFire','catalystCold','catalystLight','catalystChaos','catalystCrit','catalystSummon','oilFire','oilCold','oilLight','oilChaos','enchantedHoney','venomStinger','oceanRerollShard']],
    ['fossil', ['fossil','fossilPrimal','fossilAncientPrimal','fossilPrimordial','fossilJagged','fossilBound','fossilGale','fossilPrismatic','fossilAbyssal','fossilBulwark','fossilWedge','fossilOld','fossilRift']],
    ['gemForge', ['bossCore','skyEssence','awakenedEcho']],
    ['jewel', ['jewelShard','voidChisel']],
    ['beehive', ['hiveKey']],
    ['talisman', ['sealShard','strongSealShard','radiantSealShard']]
]) {
    for (const key of keys) ORB_DB[key].dropUnlocks = [unlock];
}
const CURRENCY_ICON_PATHS = Object.freeze({
    ...Object.fromEntries(Object.entries(seasonTools).map(([key,row])=>[key,'assets/ui/currency/season/'+row.icon+'.png'])),
    sapElbow: 'assets/ui/currency/season/golden-joint.png',
    sapHeart: 'assets/ui/currency/season/heartwood.png',
    firstPalm: 'assets/ui/currency/season/first-palm.png',
    skyDew: 'assets/ui/currency/season/sky-dew.png',
    skySeed: 'assets/ui/currency/season/sky-seed.png',
    palmTrace2: 'assets/ui/currency/season/palm-overheat.png',
    palmTrace3: 'assets/ui/currency/season/palm-congeal.png',
    palmTrace4: 'assets/ui/currency/season/palm-hunger.png',
    palmTrace5: 'assets/ui/currency/season/palm-afterimage.png',
    palmTrace6: 'assets/ui/currency/season/palm-reflux.png',
    magicBud: 'assets/ui/currency/magic-bud.png',
    sapBud: 'assets/ui/currency/sap-bud.png',
    formlessDew: 'assets/ui/currency/formless-dew.png',
    goldenRule: 'assets/ui/currency/golden-rule.png',
    emberBranch: 'assets/ui/currency/ember-branch.png',
    burningEmberBranch: 'assets/ui/currency/burning-ember-branch.png',
    ouroboros: 'assets/ui/currency/ouroboros.png',
    blightSpore: 'assets/ui/currency/blight-spore.png',
    pruningShears: 'assets/ui/currency/pruning-shears.png',
    fairyRing: 'assets/ui/currency/fairy-ring.png',
    blessing: 'assets/ui/currency/blessing-petal.png',
    // 제작 재화 v4: 보스별 색상, 작은 표시 크기에 맞춘 형태와 명암. 제작 원본·검수: artifacts/crafting-currency-20261018.
    omenPruning: 'assets/ui/currency/omen-pruning-v4.png',
    omenCompost: 'assets/ui/currency/omen-compost-v4.png',
    omenWeave: 'assets/ui/currency/omen-weave-v4.png',
    omenPyre: 'assets/ui/currency/omen-pyre-v4.png',
    omenHunger: 'assets/ui/currency/omen-hunger-v4.png',
    memoryImprint: 'assets/ui/currency/memory-imprint-v4.png',
    // 바닥 드랍 그림(Codex, 2026-11-04, artifacts/ground-loot-icons-20261104): 48px, 바닥 더미와 지갑과 상점에 같은 그림이 나온다.
    skyEssence: 'assets/ui/currency/sky-essence.png',
    condensedSkyPower: 'assets/ui/currency/condensed-sky-power.png',
    awakenedEcho: 'assets/ui/currency/awakened-echo.png',
    bossCore: 'assets/ui/currency/boss-core.png',
    jewelShard: 'assets/ui/currency/jewel-shard.png',
    runeShard: 'assets/ui/currency/rune-shard.png',
    underCopper: 'assets/ui/currency/under-copper.png',
    underSilver: 'assets/ui/currency/under-silver.png',
    underGold: 'assets/ui/currency/under-gold.png',
    reefFragment: 'assets/ui/currency/reef-fragment.png',
    oceanRerollShard: 'assets/ui/currency/ocean-reroll-shard.png',
    pollen: 'assets/ui/currency/pollen.png',
    beeswax: 'assets/ui/currency/beeswax.png',
    venomStinger: 'assets/ui/currency/venom-stinger.png',
    enchantedHoney: 'assets/ui/currency/enchanted-honey.png',
    sporeFire: 'assets/ui/currency/spore-fire.png',
    sporeCold: 'assets/ui/currency/spore-cold.png',
    sporeLight: 'assets/ui/currency/spore-light.png',
    voidChisel: 'assets/ui/currency/void-chisel.png',
    deepWhetstone: 'assets/ui/currency/deep-whetstone.png',
    rootIron: 'assets/ui/currency/root-iron.png',
    jewelPolish: 'assets/ui/currency/jewel-polish.png',
    abyssCatalyst: 'assets/ui/currency/abyss-catalyst.png',
    catalystFire: 'assets/ui/currency/catalyst-fire.png',
    catalystCold: 'assets/ui/currency/catalyst-cold.png',
    catalystLight: 'assets/ui/currency/catalyst-light.png',
    catalystChaos: 'assets/ui/currency/catalyst-chaos.png',
    catalystPhys: 'assets/ui/currency/catalyst-phys.png',
    catalystCrit: 'assets/ui/currency/catalyst-crit.png',
    catalystSummon: 'assets/ui/currency/catalyst-summon.png',
    bossKeyFlame: 'assets/ui/currency/boss-key-flame.png',
    bossKeyFrost: 'assets/ui/currency/boss-key-frost.png',
    bossKeyStorm: 'assets/ui/currency/boss-key-storm.png',
    beastKeyCerberus: 'assets/ui/currency/beast-key-cerberus.png',
    trialKey3: 'assets/ui/currency/trial-key3.png',
    chaosKey: 'assets/ui/currency/chaos-key.png',
    coreKey: 'assets/ui/currency/core-key.png',
    rivalKey: 'assets/ui/currency/rival-key.png',
    cosmosSovereignKey: 'assets/ui/currency/cosmos-sovereign-key.png',
    hiveKey: 'assets/ui/currency/hive-key.png',
    uberRootTicketFlame: 'assets/ui/currency/uber-root-ticket-flame.png',
    uberRootTicketFrost: 'assets/ui/currency/uber-root-ticket-frost.png',
    uberRootTicketStorm: 'assets/ui/currency/uber-root-ticket-storm.png',
    uberRootTicketChaos: 'assets/ui/currency/uber-root-ticket-chaos.png',
    altarEmber: 'assets/ui/currency/altar-ember.png',
    altarIchor: 'assets/ui/currency/altar-ichor.png',
    fossil: 'assets/ui/currency/fossil.png',
    fossilJagged: 'assets/ui/currency/fossil-jagged.png',
    fossilBound: 'assets/ui/currency/fossil-bound.png',
    fossilGale: 'assets/ui/currency/fossil-gale.png',
    fossilPrismatic: 'assets/ui/currency/fossil-prismatic.png',
    fossilBulwark: 'assets/ui/currency/fossil-bulwark.png',
    fossilWedge: 'assets/ui/currency/fossil-wedge.png',
    fossilOld: 'assets/ui/currency/fossil-old.png',
    fossilRift: 'assets/ui/currency/fossil-rift.png',
    fossilPrimal: 'assets/ui/currency/fossil-primal.png',
    fossilAncientPrimal: 'assets/ui/currency/fossil-ancient-primal.png',
    fossilPrimordial: 'assets/ui/currency/fossil-primordial.png',
    fossilAbyssal: 'assets/ui/currency/fossil-abyssal.png',
    sealShard: 'assets/ui/currency/seal-shard.png',
    strongSealShard: 'assets/ui/currency/strong-seal-shard.png',
    radiantSealShard: 'assets/ui/currency/radiant-seal-shard.png',
    oilFire: 'assets/ui/currency/oil-fire.png',
    oilCold: 'assets/ui/currency/oil-cold.png',
    oilLight: 'assets/ui/currency/oil-light.png',
    oilChaos: 'assets/ui/currency/oil-chaos.png'
});
Object.entries(CURRENCY_ICON_PATHS).forEach(([key, icon]) => {
    if (ORB_DB[key]) ORB_DB[key].icon = icon;
});
const OCEAN_FISH_DB = {
    shallowSilverfin: { name: '은빛 비늘치', desc: '얕은 바다에서 흔히 잡히는 물고기입니다.', depthTier: 0, rarity: 'common' },
    tidalEel: { name: '조류 장어', desc: '조류가 흐르는 100m 안팎에서 자주 보입니다.', depthTier: 1, rarity: 'common' },
    glowfinTrout: { name: '발광 송어', desc: '빛이 옅어지는 중층에서 발견되는 물고기입니다.', depthTier: 2, rarity: 'uncommon' },
    abyssAngler: { name: '심연 등불고기', desc: '깊은 심해에서만 출현하는 희귀 어종입니다.', depthTier: 4, rarity: 'rare', rareWeight: 0.35 },
    voidLeviathanSpawn: { name: '공허 리바이어던 새끼', desc: '극심한 수압 구간에서만 모습을 드러내는 전설의 새끼 괴어입니다.', depthTier: 7, rarity: 'epic', rareWeight: 0.12 },
    tidelordKoi: { name: '해류군주 비단잉어', desc: '가장 깊은 해류가 휘몰아치는 구간에서만 모습을 드러내는 군주급 어종입니다.', depthTier: 10, rarity: 'legendary', rareWeight: 0.05 },
    prismaticHorror: { name: '무지갯빛 공포', desc: '빛조차 닿지 않는 압사 구간 깊숙이서 발견되는 변종 심해어입니다.', depthTier: 13, rarity: 'legendary', rareWeight: 0.03 },
    kingLeviathan: { name: '리바이어던 본체', desc: '새끼가 아닌 리바이어던의 본체. 가장 깊은 곳에서도 낚일 확률이 극히 낮은 최상위 어종입니다.', depthTier: 16, rarity: 'mythic', rareWeight: 0.012 }
};
const OCEAN_FISH_RARITY_META = {
    common: { label: '일반', rank: 0 },
    uncommon: { label: '고급', rank: 1 },
    rare: { label: '희귀', rank: 2 },
    epic: { label: '영웅', rank: 3 },
    legendary: { label: '전설', rank: 4 },
    mythic: { label: '신화', rank: 5 }
};
const OCEAN_FISHING_STRATEGIES = {
    balanced: { name: '균형 채집', icon: '⚓', desc: '속도와 희귀 어종 확률을 바꾸지 않는 안정적인 방식입니다.', gaugeGainMul: 1, rareWeightMul: 1, oxygenDrainMul: 1, pityGain: 8 },
    shoal: { name: '어군 추적', icon: '🐟', desc: '흔한 어종을 빠르게 모으지만 희귀 어종을 만날 확률이 낮아집니다.', gaugeGainMul: 1.35, rareWeightMul: 0.65, oxygenDrainMul: 1, pityGain: 5 },
    abyss: { name: '심연 투망', icon: '🕸️', desc: '산소를 더 소모하며 천천히 낚는 대신 희귀 어종을 강하게 추적합니다.', gaugeGainMul: 0.8, rareWeightMul: 2.2, oxygenDrainMul: 1.2, pityGain: 12 }
};
const OCEAN_FISH_COLLECTION_MILESTONES = [
    { required: 2, label: '연안 조사', reward: { reefFragment: 4 }, bonus: { gaugeGainPct: 5 } },
    { required: 4, label: '중층 생태 기록', reward: { oceanRerollShard: 4 }, bonus: { rareChancePct: 10 } },
    { required: 6, label: '심연 표본실', reward: { bossCore: 1 }, bonus: { gaugeGainPct: 10 } },
    { required: 8, label: '무광해 도감 완성', reward: { goldenRule: 1 }, bonus: { rareChancePct: 20 } }
];
const MARKET_EXCHANGES = [
    { id: 'm1', from: 'magicBud', to: 'formlessDew', need: 8, gain: 1 },
    { id: 'm2', from: 'formlessDew', to: 'sapBud', need: 15, gain: 1 },
    { id: 'm3', from: 'formlessDew', to: 'goldenRule', need: 100, gain: 1 },
    { id: 'm4', from: 'formlessDew', to: 'blightSpore', need: 4, gain: 1 },
    { id: 'm5', from: 'sapBud', to: 'goldenRule', need: 5, gain: 1 },
    { id: 'm6', from: 'goldenRule', to: 'formlessDew', need: 1, gain: 30 },
    { id: 'm7', from: 'formlessDew', to: 'blessing', need: 5, gain: 1 },
    { id: 'm8', from: 'blessing', to: 'formlessDew', need: 3, gain: 1 },
    // 2026-11-02 사용자: 황금률을 거치지 않고 한 번에. 값은 m5와 m6을 거친 값과 같다(봉오리 5개 → 황금률 1개 → 이슬 30개).
    { id: 'm9', from: 'sapBud', to: 'formlessDew', need: 1, gain: 6 }
];
export { EQUIPMENT_BASE_DROP_CHANCES, BASIC_CURRENCY_DROP_CHANCES, LABYRINTH_FOSSIL_DROP_RATE_MULTIPLIER, LABYRINTH_DEEP_FOSSIL, UNDERWORLD_ORE_DROP_CHANCES, EQUIPMENT_DROUGHT_RULES, EQUIPMENT_DROP_RARITY_THRESHOLDS, EQUIPMENT_DROP_VARIANTS, TAINTED_CRAFT_OUTCOMES, SOCKETED_ACCESSORY_DROP_CHANCE, BASE_DROP_WEIGHTS, EXPLICIT_AFFIX_RULES, EXPLICIT_AFFIX_LINE_CAP, FOSSIL_TAG_WEIGHT, ITEM_RARITY_LABELS, ITEM_PICKUP_PRESETS, ITEM_VISUAL_ASSET_DB, WEAPON_BASE_LEGACY_NAMES, ARM_GUARD_BASE_LEGACY_NAMES, RENAMED_UNIQUES, UNIQUE_DB, HARVEST_SOCKET_UNIQUES, MOBILITY_RUNE_ATTACK_KEY, MOBILITY_RUNE_ATTACK_UNIQUE, isMobilityRuneAttackWorn, REALM_UNIQUE_SLOTS, CHAOS_REALM_ENTRIES, UNDERWORLD_REALM_ENTRIES, COSMOS_CODEX, COSMOS_REALM_ENTRIES, REALM_STAT_PACKS, REALM_UNIQUE_DROP_TIER_RANGES, pushRealmUniqueSet, COSMOS_BOSS_REWARD_DB, COSMOS_BOSS_RELIC_DB, COSMOS_BOSS_STONE_COMMON_OPTIONS, COSMOS_BOSS_STONE_DEFENSE_OPTIONS, COSMOS_BOSS_STONE_OPTION_POOLS, COSMOS_BOSS_UNIQUE_EQUIPMENT, REALM_BOSS_UNIQUE_DROP_RULES, ROOT_BOSS_UNIQUE_RULES, CURRENCY_LEGACY_MERGE, getCanonicalCurrencyKey, ORB_DB, CRAFT_OMENS, normalizeCraftOmen, isCraftResult, normalizeCraftChoice, WALLET_CURRENCY_INFO, getCurrencyInfo, CURRENCY_NAME_TONES, CURRENCY_CARD_TONES, getCurrencyTone, getStyledOrbName, CURRENCY_ICON_PATHS, OCEAN_FISH_DB, OCEAN_FISH_RARITY_META, OCEAN_FISHING_STRATEGIES, OCEAN_FISH_COLLECTION_MILESTONES, MARKET_EXCHANGES };
