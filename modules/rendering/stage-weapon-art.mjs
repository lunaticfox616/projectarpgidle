/** @typedef {{stance:string, baseKey?:string, rarity?:string, tier?:number, element?:string}} WeaponAppearance */
/** @typedef {{x:number, y:number, angle:number, glow?:number, stringPull?:number}} WeaponPose 오른쪽을 보는 손 위치, 시계 방향 회전(라디안), 발광량(0~1), 활시위 당김(-1~1) */
/** @typedef {{file:string, grip:number[], angle?:number, scale?:number, head?:number[], trim?:number[], accent?:number[], outline?:number, halo?:string, bowstring?:{x:number, top:number, bottom:number, preserveOutline?:boolean}}} SpriteSpec */
/** @typedef {{rgb:number[], role:string}} SpriteInk */
/** @typedef {SpriteSpec & {rows:string[][], inks:Map<string, SpriteInk>, palettes:Map<string, Map<string,string>>}} WeaponSprite */

/** @typedef {SpriteSpec & {source:CanvasImageSource, frame:number, scale:number}} CenserSprite */
/** @typedef {{idle:string, attack:string, head:number[], hitFrame:?number, idleMs:number, motion?:string, shaftEnd?:number}} CenserArt */

/** 무기 한 도트는 16px 몸체의 한 도트와 같다. 원점은 손잡이, x는 앞쪽, y는 아래쪽이다.
 * K는 어두운 윤곽, W는 가죽·나무, M/L은 금속·유리, R은 장식, E/H는 속성색, T는 활시위다.
 * @type {Record<string, {grip:number[], head?:number[], angle?:number, rows:string[]}>} */
const WEAPONS = {
    greatsword: { grip: [2, 2], rows: [
        '....KKKKKKKK..', '....KLLLLLLLKK', 'KWWRKMEEEEEEHK', '....KMMMMMMMKK', '....KKKKKKKK..'
    ] },
    sword: { grip: [1, 2], rows: [
        '...R......K', '...RKKKKKKL', 'KWWRLEEEEKK', '...RKKKKK..', '...R.......'
    ] },
    bow: { grip: [3, 5], rows: [
        'ML....', 'TKL...', 'T.KL..', 'T..KL.', 'T..EM.', 'T..RKM',
        'T..EM.', 'T..KL.', 'T.KL..', 'TKL...', 'ML....'
    ] },
    orb: { grip: [2, 3], rows: [
        '..KKK..', '.KMLHK.', 'KMEHHMK', 'RMEEMMK', 'KMEEMKK', '.KMMKK.', '..KKK..'
    ] },
    flask: { grip: [2, 1], rows: [
        '.KRK.', '..LM.', '..LM.', '.KLMK', 'KLEMK', 'KHEEK', 'KMEKK', '.KKK.'
    ] },
    spear: { grip: [3, 2], rows: [
        '...........KK..', '........KLLHHKK', 'KWWWWWRRLMEEEEK', '........KMMKKK.', '...........K...'
    ] },
    maul: { grip: [2, 3], head: [11, 3], rows: [
        '.........KKKK.', '........KMLLKK', '........KMHMKK', 'KWWWWWWRKMEEMK', '........KMEEMK', '........KMMMMK', '.........KKKK.'
    ] },
    kris: { grip: [1, 2], rows: [
        '......K.K', '...R.KLKK', 'KWWRKMEK.', '...RKHK..', '....KK...'
    ] },
    longbow: { grip: [4, 7], rows: [
        'ML.....', 'TKL....', 'T.KL...', 'T..KL..', 'T...KL.', 'T...KL.', 'T...EM.', 'T...RKM',
        'T...EM.', 'T...KL.', 'T...KL.', 'T..KL..', 'T.KL...', 'TKL....', 'ML.....'
    ] },
    launcher: { grip: [2, 3], rows: [
        '......KL..', '.....KL...', 'KLLRKLHK..', 'KWWMEEMKKK', '..KWKKK...', '.....KL...', '......KL..'
    ] },
    staff: { grip: [3, 2], rows: [
        '........KKK.', '.......KLHHK', 'KWWWWRKHEEMK', '.......KMMKK', '........KKK.'
    ] },
    retort: { grip: [2, 1], rows: [
        '.KRK...', '..LM...', '..LM...', '..KMLKK', '.KLEKHK', 'KLEEMMK', 'KMEEMKK', '.KKKKK.'
    ] }
};

// 바탕 id로 다른 실루엣을 고른다. 전투 자세나 룬의 무기 범주에는 영향을 주지 않는다.
const SHAPE_BY_BASE = new Map(Object.entries({
    spear: { stance: 'greatsword', bases: ['abyss_spear', 'gale_fang_spear', 'echo_lance', 'tempest_pike', 'cyclone_glaive', 'tempestlord_lance', 'cosmos_prism_lance'] },
    maul: { stance: 'greatsword', bases: ['bigtree_maul', 'oak_maul', 'worldbreaker_maul'] },
    kris: { stance: 'sword', bases: ['fang_kris', 'venom_kris', 'serpent_kris'] },
    longbow: { stance: 'bow', bases: ['hunting_longbow', 'hawk_longbow', 'skyhunter_longbow'] },
    launcher: { stance: 'bow', bases: ['stormbolt_launcher', 'seeker_railgun', 'starfall_ballista', 'tempest_volley', 'meteor_repeater'] },
    retort: { stance: 'flask', bases: ['alchemist_retort'] }
}).flatMap(([shape, { stance, bases }]) => bases.map(base => [base, { stance, shape }])));

// 외주 무기의 손잡이와 발색 위치. 대검·활대는 투명 여백 없이 32도트다.
const QUARTER = Math.PI / 2;
const deliveryFile = name => `delivery/${name}.png`;
/** @type {Record<string, SpriteSpec>} */
const DELIVERY_BLADES = {
    slender: { file: deliveryFile('sword-01'), grip: [15, 28], angle: QUARTER, trim: [10, 24, 20, 26], accent: [0, 0, 31, 23] },
    iron: { file: deliveryFile('sword-02'), grip: [15, 27], angle: QUARTER, trim: [11, 21, 19, 22], accent: [13, 0, 17, 20] },
    heavy: { file: deliveryFile('sword-03'), grip: [15, 27], angle: QUARTER, trim: [11, 21, 19, 23], accent: [13, 0, 17, 20] },
    executioner: { file: deliveryFile('sword-04'), grip: [15, 27], angle: QUARTER, trim: [12, 22, 19, 23], accent: [14, 0, 17, 21] },
    short: { file: deliveryFile('sword-05'), grip: [15, 24], angle: QUARTER, trim: [11, 21, 19, 22], accent: [0, 4, 31, 20] },
    dagger: { file: deliveryFile('dagger-01'), grip: [15, 20], angle: QUARTER, trim: [12, 16, 19, 18], accent: [14, 8, 17, 15] },
    longDagger: { file: deliveryFile('dagger-02'), grip: [15, 22], angle: QUARTER, trim: [13, 18, 18, 19], accent: [14, 6, 16, 17] },
    bow: { file: deliveryFile('bow-01'), grip: [21, 16], scale: 0.75, trim: [19, 15, 22, 17], accent: [18, 0, 22, 31], bowstring: { x: 12, top: 5, bottom: 26, preserveOutline: true } },
    shortBow: { file: deliveryFile('bow-02'), grip: [18, 15], trim: [17, 13, 19, 17], accent: [16, 4, 19, 26], bowstring: { x: 13, top: 7, bottom: 22, preserveOutline: true } },
    narrowBow: { file: deliveryFile('bow-02-16'), grip: [9, 8], trim: [8, 7, 9, 9], accent: [7, 0, 9, 15], bowstring: { x: 5, top: 2, bottom: 13 } }
};
const CENSER_STAFF = { file: deliveryFile('staff-01'), grip: [15, 25], angle: QUARTER,
    trim: [14, 14, 16, 19], accent: [12, 1, 18, 11], head: [15, 8] };

/** @returns {SpriteSpec} */
const assembledSword = (base, gripY, bladeY) => ({
    file: deliveryFile(`swords/${base}`), grip: [15, gripY], angle: QUARTER,
    accent: [0, 0, 31, bladeY], trim: [0, bladeY + 1, 31, gripY - 1]
});

const DELIVERY_SPRITE_BY_BASE = {
    greatsword: new Map(Object.entries({
        dull_greatsword: DELIVERY_BLADES.iron, iron_greatsword: DELIVERY_BLADES.slender,
        warden_greatsword: assembledSword('warden_greatsword', 27, 22),
        executioner_blade: DELIVERY_BLADES.executioner, doomcleaver_blade: DELIVERY_BLADES.heavy,
        apocalypse_greatblade: assembledSword('apocalypse_greatblade', 25, 20)
    })),
    sword: new Map(Object.entries({
        rusted_blade: DELIVERY_BLADES.short,
        hunter_axe: assembledSword('hunter_axe', 20, 16),
        root_blade_fang: assembledSword('root_blade_fang', 22, 16),
        bloodletter_blade: assembledSword('bloodletter_blade', 20, 16),
        chaos_realm_fang: assembledSword('chaos_realm_fang', 19, 15),
        crescent_scimitar: assembledSword('crescent_scimitar', 22, 17),
        blackiron_scimitar: assembledSword('blackiron_scimitar', 20, 14),
        eclipse_scimitar: assembledSword('eclipse_scimitar', 22, 17)
    })),
    kris: new Map(Object.entries({
        fang_kris: DELIVERY_BLADES.dagger, venom_kris: DELIVERY_BLADES.longDagger,
        serpent_kris: assembledSword('serpent_kris', 17, 12)
    })),
    bow: new Map([['needle_recurve', DELIVERY_BLADES.shortBow]])
};

/** @type {Record<string, SpriteSpec>} */
const SPRITES = {
    greatsword: DELIVERY_BLADES.iron,
    sword: DELIVERY_BLADES.longDagger,
    kris: DELIVERY_BLADES.dagger,
    maul: { file: 'mace-censer-outlined32.png', grip: [15, 25], angle: QUARTER, head: [15, 7], trim: [14, 22, 16, 22], accent: [9, 1, 21, 16], outline: 0x191312 },
    censer: CENSER_STAFF,
    bow: DELIVERY_BLADES.narrowBow,
    longbow: DELIVERY_BLADES.bow,
    staff: CENSER_STAFF
};

const FLASK_COLORS_BY_ELEMENT = new Map(Object.entries({ fire: 'orange', cold: 'teal', light: 'purple', chaos: 'magenta', poison: 'green' }));
const FLASK_COLORS_BY_BASE = new Map(Object.entries({
    catalyst_flask: 'teal', volatile_flask: 'orange', philosopher_flask: 'purple',
    herb_toxin_flask: 'green', toxin_flask: 'green', plague_flask: 'green'
}));
const ORB_GEOMETRY = {
    purple: { halo: '#c8a0ff', count: 0 }, fire: { halo: '#f88a4f', count: 5, grip: [11, 16] },
    cold: { halo: '#a5deff', count: 4, grip: [11, 15] }, light: { halo: '#ffe6a3', count: 4, grip: [11, 15] },
    chaos: { halo: '#d989ee', count: 4, grip: [11, 15] },
    poison: { halo: '#91d476', count: 4, grip: [11, 15] }
};
const ORB_ART = new Map(Object.entries(ORB_GEOMETRY).map(([element, { halo, count, grip }]) => [element, {
    still: { file: deliveryFile(`orb-${element}`), grip: [3, 7], halo },
    cast: Array.from({ length: count }, (_, index) => ({ file: deliveryFile(`orb-${element}-0${index + 1}`), grip, halo }))
}]));
const ORB_CAST_FRAME_MS = 36;
const SKULL_ORBS = ['broken', 'fragmented', 'whole', 'perfect', 'hardened'].map(name => ({
    still: { file: deliveryFile(`skulls/${name}`), grip: [3, 7], halo: '#a3baac' }, cast: []
}));
const SKULL_ORB_BY_BASE = new Map([
    ['apprentice_familiar_wand', SKULL_ORBS[0]], ['pact_familiar_wand', SKULL_ORBS[1]],
    ['spirit_call_wand', SKULL_ORBS[2]], ['spiritbound_wand', SKULL_ORBS[2]],
    ['gravebind_scepter', SKULL_ORBS[3]], ['ritual_familiar_staff', SKULL_ORBS[3]],
    ['astral_familiar_staff', SKULL_ORBS[4]], ['archon_familiar_staff', SKULL_ORBS[4]]
]);
const ORB_DEFAULT_ELEMENT = new Map([
    ['ember_wand', 'fire'], ['spark_rod', 'light'], ['storm_rod', 'light'], ['tempest_scepter', 'light'],
    ['void_archon_staff', 'chaos'], ['abyss_chant_staff', 'chaos'], ['genesis_void_staff', 'chaos']
]);

const MATERIALS = [
    ['#8b8684', '#beb3a1'], ['#8494a4', '#c7d3d7'], ['#a5927b', '#e9dcb6']
];
const TRIM = { normal: '#967459', magic: '#63a8e4', rare: '#e8c25c', unique: '#f79b5a' };
const ELEMENT = {
    fire: ['#ed724e', '#ffbe78'], cold: ['#78c8ed', '#d1f5fc'], light: ['#d6b85b', '#fff599'],
    chaos: ['#b269cc', '#f5b2ef'], poison: ['#79b953', '#dded8b']
};
const CORE = { orb: ['#8078bf', '#d6befe'], flask: ['#4eabab', '#93ead4'], censer: ['#987a53', '#e6b979'] };
const ANGLE_STEPS = 32;
const RASTERS = new WeakMap();
/** @type {WeakMap<object, WeaponSprite>} */
const DECODED_SPRITES = new WeakMap();
export const STAGE_WEAPON_SPRITE_DIR = 'weapons-32/';
const CENSER_CELL = 64;
const CENSER_GRIP = [32, 48];
const CENSER_SCALE = 0.5;
/** @type {CenserArt} */
const DEFAULT_CENSER_ART = {
    idle: 'censer-rework/idle.png', attack: 'censer-rework/attack.png', head: [32, 23], hitFrame: 3, idleMs: 110
};
/** @returns {CenserArt} */
const censerStrip = (file, headY, hitFrame, idleMs = 0) => {
    const path = `censer-rework/${file}.png`;
    return { idle: path, attack: path, head: [32, headY], hitFrame, idleMs };
};
const CUP_CENSER_ART = censerStrip('bell-04', 18, 3);
// The bottom edge of the last opaque row, measured from the grip in equipped dots.
const BELL_CENSER_ART = { ...censerStrip('bell-06', 19, 5), motion: 'censerPlant', shaftEnd: (55.5 - CENSER_GRIP[1]) * CENSER_SCALE };
const SAW_CENSER_ART = { ...censerStrip('saw', 18, null, 80), motion: 'censerPush' };
const CENSER_ART_BY_BASE = new Map([
    ['rod_censer', CUP_CENSER_ART], ['ironbolt_censer', CUP_CENSER_ART], ['thunderiron_censer', CUP_CENSER_ART],
    ['stone_censer', BELL_CENSER_ART], ['bronze_censer', BELL_CENSER_ART], ['iron_censer', BELL_CENSER_ART],
    ['steel_censer', BELL_CENSER_ART], ['bellringer_censer', BELL_CENSER_ART], ['flail_censer', SAW_CENSER_ART]
]);

/** @param {?WeaponAppearance} appearance */
export const stageCenserArt = appearance => appearance?.stance === 'censer'
    ? CENSER_ART_BY_BASE.get(appearance.baseKey) ?? DEFAULT_CENSER_ART : null;


/** @param {?WeaponAppearance} appearance */
export const stageWeaponShape = (appearance) => {
    if (!appearance) return null;
    if (appearance.stance === 'censer') return 'maul';
    const variant = SHAPE_BY_BASE.get(appearance.baseKey);
    if (variant?.stance === appearance.stance) return variant.shape;
    return Object.hasOwn(WEAPONS, appearance.stance) ? appearance.stance : null;
};

const orbArt = appearance => SKULL_ORB_BY_BASE.get(appearance.baseKey)
    ?? ORB_ART.get(appearance.element || ORB_DEFAULT_ELEMENT.get(appearance.baseKey))
    ?? ORB_ART.get('purple');
const orbSpriteSpec = (appearance, elapsed) => {
    const { still, cast } = orbArt(appearance);
    return cast[Math.floor(elapsed / ORB_CAST_FRAME_MS)] || still;
};
const flaskSpriteSpec = (shape, appearance) => {
    const color = FLASK_COLORS_BY_ELEMENT.get(appearance.element) || FLASK_COLORS_BY_BASE.get(appearance.baseKey) || 'red';
    return { file: deliveryFile(`${shape}-${color}`), grip: [7, 4] };
};

/** @param {?WeaponAppearance} appearance @param {number} [orbCastElapsed] 타격 뒤 지난 시간(ms) */
export const stageWeaponSpriteSpec = (appearance, orbCastElapsed = -1) => {
    const shape = appearance?.stance === 'censer' ? 'censer' : stageWeaponShape(appearance);
    if (shape === 'orb') return orbSpriteSpec(appearance, orbCastElapsed);
    if (shape === 'flask' || shape === 'retort') return flaskSpriteSpec(shape, appearance);
    return DELIVERY_SPRITE_BY_BASE[shape]?.get(appearance.baseKey) || SPRITES[shape] || null;
};

/** @param {?WeaponAppearance} appearance */
export const stageWeaponSpriteFiles = appearance => {
    const spec = stageWeaponSpriteSpec(appearance);
    if (!spec) return [];
    const censer = stageCenserArt(appearance);
    if (censer) return [...new Set([censer.idle, censer.attack, spec.file])];
    if (stageWeaponShape(appearance) !== 'orb') return [spec.file];
    return [spec.file, ...orbArt(appearance).cast.map(frame => frame.file)];
};

/** @param {?number[]} box */
const inWeaponBox = (box, x, y) => !!box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3];

/** @param {Document} document @param {{ready:boolean, width:number, height:number, source:?CanvasImageSource}} picture @param {SpriteSpec} spec */
export const stageWeaponSprite = (document, picture, spec) => {
    if (!picture.ready || !picture.source || picture.width < 1 || picture.height < 1 || picture.width > 32 || picture.height > 32) return null;
    if (DECODED_SPRITES.has(picture)) return DECODED_SPRITES.get(picture);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(picture.source, 0, 0);
    const rgba = ctx.getImageData(0, 0, 32, 32).data;
    /** @type {Map<string,SpriteInk>} */
    const inks = new Map();
    const rows = Array.from({ length: 32 }, (_, y) => Array.from({ length: 32 }, (_, x) => {
        const offset = (y * 32 + x) * 4;
        if (!rgba[offset + 3]) return '.';
        const rgb = [rgba[offset], rgba[offset + 1], rgba[offset + 2]];
        const color = (rgb[0] << 16) | (rgb[1] << 8) | rgb[2];
        const role = inWeaponBox(spec.trim, x, y) ? 'trim' : inWeaponBox(spec.accent, x, y) && color !== spec.outline ? 'accent' : 'base';
        const key = `${role}:${rgb.join(',')}`;
        if (!inks.has(key)) inks.set(key, { rgb, role });
        return key;
    }));
    const sprite = { ...spec, rows, inks, palettes: new Map() };
    DECODED_SPRITES.set(picture, sprite);
    return sprite;
};

const weaponRotation = (angle) => {
    const step = ((Math.round(angle * ANGLE_STEPS / (Math.PI * 2)) % ANGLE_STEPS) + ANGLE_STEPS) % ANGLE_STEPS;
    const radians = step * Math.PI * 2 / ANGLE_STEPS;
    return { step, c: Math.cos(radians), s: Math.sin(radians) };
};

/** @param {CanvasRenderingContext2D} ctx @param {WeaponPose} pose @param {number} dot @param {CenserSprite} sprite */
export const drawStageCenser = (ctx, pose, dot, sprite) => {
    const { c, s } = weaponRotation(pose.angle + sprite.angle);
    const [x, y] = sprite.grip;
    const scaledDot = dot * sprite.scale;
    ctx.save();
    ctx.transform(c, s, -s, c, Math.round(pose.x), Math.round(pose.y));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite.source, sprite.frame * CENSER_CELL, 0, CENSER_CELL, CENSER_CELL,
        (-x - 0.5) * scaledDot, (-y - 0.5) * scaledDot, CENSER_CELL * scaledDot, CENSER_CELL * scaledDot);
    ctx.restore();
};

/** @param {{ready:boolean, width:number, height:number, source:?CanvasImageSource}} picture
 * @param {CenserArt} art @param {'idle'|'attack'} clip @param {number} frame @returns {?CenserSprite} */
export const stageCenserSprite = (picture, art, clip, frame) => {
    if (!picture.ready || !picture.source || picture.width !== 8 * CENSER_CELL || picture.height !== CENSER_CELL) return null;
    return { file: art[clip], frame, source: picture.source, grip: CENSER_GRIP, head: art.head, angle: QUARTER, scale: CENSER_SCALE };
};

const weaponPalette = (appearance) => {
    const tier = Math.max(1, Number(appearance.tier) || 1);
    const [M, L] = MATERIALS[tier >= 14 ? 2 : tier >= 6 ? 1 : 0];
    const [E, H] = (Object.hasOwn(ELEMENT, appearance.element) && ELEMENT[appearance.element])
        || (Object.hasOwn(CORE, appearance.stance) && CORE[appearance.stance]) || [M, L];
    const R = Object.hasOwn(TRIM, appearance.rarity) ? TRIM[appearance.rarity] : TRIM.normal;
    return { K: '#28232a', W: '#6a4a3b', T: '#b5a48c', M, L, R, E, H };
};

/** @param {SpriteInk} ink @param {Record<string, [string,string,number]>} shades */
const spriteInkPaint = ({ rgb, role }, shades) => {
    const shade = shades[role], light = Math.max(...rgb);
    if (!shade?.[2] || light < 42) return `rgb(${rgb.join(',')})`;
    const [highlight, midtone, mix] = shade;
    const target = Number.parseInt((light >= 156 ? highlight : midtone).slice(1), 16);
    const paint = rgb.map((channel, i) => Math.round(channel + (((target >>> (16 - i * 8)) & 255) - channel) * mix));
    return `rgb(${paint.join(',')})`;
};

/** 어두운 픽셀은 원화 명암을 지킨다. 원소는 날·핵에, 등급은 손잡이 장식에만 입힌다. 일반 1~5티어는 전달된 원화 색 그대로다.
 * @param {WeaponSprite} sprite @param {WeaponAppearance} appearance */
const spritePalette = (sprite, appearance) => {
    const tier = appearance.tier >= 14 ? 2 : appearance.tier >= 6 ? 1 : 0;
    const key = `${tier}|${appearance.rarity}|${appearance.element || ''}`;
    if (sprite.palettes.has(key)) return sprite.palettes.get(key);
    const { R, H, E, L, M } = weaponPalette(appearance);
    /** @type {Record<string, [string,string,number]>} */
    const shades = {
        trim: [R, R, appearance.rarity === 'normal' ? 0 : 0.68],
        accent: appearance.element ? [H, E, 0.56] : [L, M, tier * 0.14]
    };
    const palette = new Map([...sprite.inks].map(([key, ink]) => [key, spriteInkPaint(ink, shades)]));
    sprite.palettes.set(key, palette);
    return palette;
};

const sourcePixel = (shape, x, y, rotation) => {
    const sourceX = Math.round(x * rotation.c + y * rotation.s) + shape.grip[0];
    const sourceY = Math.round(-x * rotation.s + y * rotation.c) + shape.grip[1];
    return shape.rows[sourceY]?.[sourceX] || '.';
};

const rasterizeRow = (shape, rotation, radius, y, groups) => {
    let last = '.', start = -radius;
    for (let x = -radius; x <= radius + 1; x++) {
        const pixel = sourcePixel(shape, x, y, rotation);
        if (pixel === last) continue;
        if (last !== '.') {
            if (!groups.has(last)) groups.set(last, []);
            groups.get(last).push([start, y, x]);
        }
        last = pixel;
        start = x;
    }
};

/** 작은 정수 도트 마스크를 방향별로 한 번만 계산하고, 같은 색의 연속 도트를 묶어 그린다. */
const rasterize = (shape, rotation) => {
    const [gx, gy] = shape.grip;
    const width = Math.max(...shape.rows.map(row => row.length));
    const radius = Math.ceil(Math.hypot(Math.max(gx, width - gx), Math.max(gy, shape.rows.length - gy)));
    const groups = new Map();
    for (let y = -radius; y <= radius; y++) rasterizeRow(shape, rotation, radius, y, groups);
    return groups;
};

/** 활끝 두 곳은 고정하고, 그 사이의 원화 시위만 가운데에서 뒤로 당긴다. */
const pullBowstring = (shape, pull) => {
    const { x, top, bottom, preserveOutline } = shape.bowstring;
    const rows = shape.rows.map(row => row.slice());
    const half = (bottom - top) / 2, centre = top + half;
    const width = preserveOutline ? 1 : 0;
    let previousX = x;
    for (let y = top + 1; y < bottom; y++) {
        const row = rows[y], ink = row.slice(x - width, x + width + 1);
        const knotX = x - Math.round(pull * (1 - Math.abs(y - centre) / half));
        row.fill('.', x - 1, x + 2);
        ink.forEach((pixel, index) => {
            row[knotX + index - width] = pixel;
            row[previousX + index - width] = pixel;
        });
        previousX = knotX;
    }
    return { ...shape, rows };
};

const weaponRaster = (shape, angle, stringPull = 0) => {
    const rotation = weaponRotation(angle + (shape.angle || 0));
    const pull = shape.bowstring ? Math.round(Math.max(-1, Math.min(3, stringPull * 3))) : 0;
    const key = rotation.step + pull * ANGLE_STEPS;
    if (!RASTERS.has(shape)) RASTERS.set(shape, new Map());
    const cached = RASTERS.get(shape);
    const animateString = shape.bowstring && (pull !== 0 || !shape.bowstring.preserveOutline);
    if (!cached.has(key)) cached.set(key, rasterize(animateString ? pullBowstring(shape, pull) : shape, rotation));
    return cached.get(key);
};

/** 오른쪽을 보는 캔버스 좌표에서 계산한 향로 몸통 중심. 연기 연출이 같은 도트를 따라간다.
 * @param {?WeaponAppearance} appearance @param {?WeaponPose} pose @param {number} dot @param {?WeaponSprite|CenserSprite} [sprite] */
export const stageWeaponHead = (appearance, pose, dot, sprite = null) => {
    if (appearance?.stance !== 'censer') return null;
    const shape = sprite || WEAPONS[stageWeaponShape(appearance)];
    if (!shape?.head || !pose) return null;
    const x = shape.head[0] - shape.grip[0], y = shape.head[1] - shape.grip[1];
    const { c, s } = weaponRotation(pose.angle + (shape.angle || 0));
    return { x: pose.x + (x * c - y * s) * dot, y: pose.y + (x * s + y * c) * dot };
};

/** @param {CanvasRenderingContext2D} ctx @param {number[][]} runs @param {WeaponPose} pose @param {number} dot */
const drawWeaponRuns = (ctx, runs, pose, dot) => {
    for (const [x, y, end] of runs) {
        const left = Math.round(pose.x + (x - 0.5) * dot), right = Math.round(pose.x + (end - 0.5) * dot);
        const top = Math.round(pose.y + (y - 0.5) * dot), bottom = Math.round(pose.y + (y + 0.5) * dot);
        ctx.fillRect(left, top, right - left, bottom - top);
    }
};

/** @param {Map<string, number[][]>} raster @param {WeaponPose} pose @param {number} dot @param {number} padding */
const weaponLightPath = (raster, pose, dot, padding) => {
    const path = new globalThis.Path2D();
    for (const runs of raster.values()) {
        for (const [x, y, end] of runs) {
            const left = Math.round(pose.x + (x - 0.5 - padding) * dot);
            const right = Math.round(pose.x + (end - 0.5 + padding) * dot);
            const top = Math.round(pose.y + (y - 0.5 - padding) * dot);
            const bottom = Math.round(pose.y + (y + 0.5 + padding) * dot);
            path.rect(left, top, right - left, bottom - top);
        }
    }
    return path;
};

/** 캐릭터 뒤에 오브 윤곽을 한 도트와 두 도트 넓혀 빛을 그린다.
 * @param {CanvasRenderingContext2D} ctx @param {WeaponPose} pose @param {number} dot @param {?WeaponSprite} sprite */
export const drawStageWeaponGlow = (ctx, pose, dot, sprite) => {
    if (!sprite || !pose.glow) return;
    const raster = weaponRaster(sprite, pose.angle), alpha = ctx.globalAlpha;
    ctx.save();
    ctx.fillStyle = sprite.halo || '#c8a0ff';
    ctx.globalAlpha = alpha * pose.glow * 0.16;
    ctx.fill(weaponLightPath(raster, pose, dot, 2));
    ctx.globalAlpha = alpha * pose.glow * 0.34;
    ctx.fill(weaponLightPath(raster, pose, dot, 1));
    ctx.restore();
};

/** 손잡이 위치와 회전을 받아 무기 도트만 그린다. 반전은 몸체와 함께 호출자에서 적용한다.
 * @param {CanvasRenderingContext2D} ctx @param {?WeaponAppearance} appearance @param {?WeaponPose} pose @param {number} dot @param {?WeaponSprite} [sprite] */
export const drawStageWeapon = (ctx, appearance, pose, dot, sprite = null) => {
    const shape = sprite || WEAPONS[stageWeaponShape(appearance)];
    if (!shape || !pose || !(dot > 0)) return;
    const raster = weaponRaster(shape, pose.angle, pose.stringPull);
    const palette = sprite ? spritePalette(sprite, appearance) : weaponPalette(appearance);
    ctx.save();
    for (const [pixel, runs] of raster) {
        ctx.fillStyle = palette instanceof Map ? palette.get(pixel) : palette[pixel];
        drawWeaponRuns(ctx, runs, pose, dot);
    }
    if (pose.glow) {
        ctx.globalAlpha *= pose.glow * 0.34;
        ctx.fillStyle = '#f5ebff';
        ctx.fill(weaponLightPath(raster, pose, dot, 0));
    }
    ctx.restore();
};
