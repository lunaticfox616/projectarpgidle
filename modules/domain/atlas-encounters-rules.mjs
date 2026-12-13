import { encounterRoll } from '../common/encounter-roll.mjs';


/** Forced rooms (fragments) first, then the other types — in a random order, so none is starved by the list order — roll
 * their chance (× the map region's share) up to the map's limit; never more rooms than the map has ordinary
 * rooms for. context = { awake, loop, region } (a bare boolean is awake): a type with minLoop waits for that loop. */
import { atlasChallenges } from '../data/atlas-challenges.mjs';
export function atlasEncounterRoll(env, bonus, forced, random, ...selection) {
    const [capacity = Infinity, context = false, owner] = selection;
    const { awake = false, loop = Infinity, region = null } = context && typeof context === 'object' ? context : { awake: !!context };
    const pool = initialEncounterPool(env,context);
    const fixed = [...new Set(forced)].filter(type => pool.includes(type) && atlasEncounterIsOpen(env, type, loop, owner));
    const limit = atlasEncounterRoomLimit(env, bonus, loop, owner);
    const passing = late => atlasEncounterShuffledTypes(pool.filter(type => !fixed.includes(type) && !!env.deps.ATLAS.encounters[type].late === late && atlasEncounterIsOpen(env, type, loop, owner)), random)
        .filter(type => random() * 100 < atlasEncounterChance(env, type, region));
    // 제단(late)은 아틀라스가 깨어난 뒤에만, 콘텐츠 방 자리와 따로 굴린다(js/atlas-endgame.js): 깨어나도 기존 방이 줄지 않는다.
    const altars = awake ? passing(true).slice(0, env.deps.ATLAS.altarLimit) : [];
    return [...fixed, ...passing(false).slice(0, limit), ...altars].slice(0, capacity);
}

function initialEncounterPool(env,context) {
    return context?.fieldDiscoveries ? env.TYPES.filter(type => !Object.hasOwn(atlasChallenges, type)) : env.TYPES;
}

/** Content rooms a map may hold: the base, a map omen's extra and one more for each 콘텐츠 방 unlock (data/atlas.js encounterLoopBonus). */
export function atlasEncounterRoomLimit(env, bonus, loop, owner) {
    const deepening = env.deps.ATLAS.encounterLoopBonus.filter(row => env.deps.contentProgression.holds(row.unlock, owner, loop)).reduce((sum, row) => sum + row.extra, 0);
    return env.deps.ATLAS.encounterLimit + (Number(bonus.encounterExtra) || 0) + deepening;
}

/** A type's room chance in %: its rule's chance × the map region's share (잿불 터 in the garden). */
export function atlasEncounterChance(env, type, region) {
    const rule = env.deps.ATLAS.encounters[type];
    return rule.chance * ((rule.regionChance && rule.regionChance[region]) || 1);
}

/** Whether the type can appear now: a late room waits for its unlock (data/atlas.js encounters unlock: 잿불 터 and the rest). */
export function atlasEncounterIsOpen(env, type, loop, owner) {
    const rule = env.deps.ATLAS.encounters[type];
    if (rule.exclusive) return false;
    if (rule.unlock && Array.isArray(owner?.contentProgression?.automatic)) return env.deps.contentProgression.isUnlocked(rule.unlock, owner);
    return (rule.minLoop || 0) <= loop && (!rule.unlock || env.deps.contentProgression.holds(rule.unlock, owner, loop));
}

export function atlasEncounterShuffledTypes(list, random) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** Rooms that can hold content: ordinary ones (not the entry, paths, elite gates or the boss). */
export function atlasEncounterHostRooms(map) { return map.rooms.filter(room => !room.host && (room.role === 'optional' || room.role === 'battle')); }

export function atlasEncounterScore(env, zone, type, room) { return Math.abs(env.deps.hashSeed(`${zone.atlasSeed}:${type}:${room.id}`)); }

/** @returns {Object<string,string>} room id → content, fixed per map: ordinary rooms only (not the entry, paths, elite gates, boss). */
export function atlasEncounterRooms(env, zone, map) {
    const out = {};
    if (!zone || zone.type !== 'atlasMap') return out;
    const pool = atlasEncounterHostRooms(map);
    for (const type of zone.atlasEncounters) {
        if (zone.exploration?.challenges?.includes(type) && map.stage) {
            out['bonus-' + type] = type;
            continue;
        }
        const free = pool.filter(room => !out[room.id]);
        if (free.length) out[free.reduce((best, room) => (atlasEncounterScore(env, zone, type, room) > atlasEncounterScore(env, zone, type, best) ? room : best)).id] = type;
    }
    return out;
}

export function atlasEncounterTuneEnemy(env, enemy, type, zone = null) {
    const rule = env.deps.ATLAS.encounters[type], mul = rule.enemy;
    enemy.maxHp = Math.max(1, Math.floor(enemy.maxHp * mul.hp));
    enemy.hp = enemy.maxHp;
    enemy.damageMul = (Number(enemy.damageMul) || 1) * mul.damage;
    enemy.atkMul = (Number(enemy.atkMul) || 1) * mul.attack;
    enemy.expMul = (Number(enemy.expMul) || 1) * mul.exp;
    if (rule.roster) atlasEncounterDressRosterMember(env, enemy, type, zone);
    else enemy.name = `${rule.prefix} ${enemy.name}`;
    // 잿불 터: 속성 몫을 화염으로 치고, 잿불 테와 불씨로 보인다(modules/rendering/enemy-outline.mjs, js/canvas-battlefield.js).
    if (rule.ele) enemy.ele = rule.ele;
    if (rule.outline) Object.assign(enemy, { encounterOutline: rule.outline, encounterSparks: rule.sparks || null });
    enemy.atlasEncounter = type;
    atlasEncounterDressGolden(env, enemy, zone, type);
    return enemy;
}

/** A content pack cycles its own species from a fixed map/room offset, without consuming combat randomness. The combat
 * caller reapplies assignEnemyGridCombatProfile after this final look; an old profile must not survive a changed body. */
export function atlasEncounterDressRosterMember(env, enemy, type, zone) {
    const roster = env.deps.ATLAS.encounters[type].roster, pool = roster[enemy.isElite ? 'elite' : 'normal'];
    const offset = Math.abs(env.deps.hashSeed(`${zone?.atlasSeed || zone?.id || 'atlas'}:${type}:${enemy.spawnAt}`));
    const id = pool[(offset + enemy.groupIndex) % pool.length], visual = env.deps.getRealmMonsterVisualDefinitionById(id);
    if (!visual) throw new Error(`Unknown atlas encounter monster: ${type}/${id}`);
    Object.assign(enemy, { name: atlasEncounterRosterName(enemy, visual.name), baseMonsterName: visual.name, monsterVisualSetId: null, monsterVisualId: id,
        spriteVariantId: null, monsterArchetype: null });
}

/** Spawn already marked reward carriers before choosing this body. Preserve their labels and the elite trait; golden
 * dressing adds its prefix last. Reward flags remain owned by atlasBoard and atlasEndgame. */
export function atlasEncounterRosterName(enemy, name) {
    return [enemy.craftOmen ? '뿌리를 품은' : '',
        enemy.isElite ? enemy.traitName : '', name].filter(Boolean).join(' ');
}

/** Golden rooms of a new map: each ordinary content room by goldenRoom.chance + a map omen's goldenRoom (%), fixed by the map uid
 * and the type (a hash, no random draw). A late altar never is. */
export function atlasEncounterGolden(env, types, bonus, seed) {
    const chance = env.deps.ATLAS.goldenRoom.chance + (Number(bonus.goldenRoom) || 0);
    return types.filter(type => !env.deps.ATLAS.encounters[type].late && Math.abs(env.deps.hashSeed(`golden:${seed}:${type}`)) % 1000 < chance * 10);
}

export function atlasEncounterIsGolden(zone, type) { return !!zone && Array.isArray(zone.atlasGolden) && zone.atlasGolden.includes(type); }

/** A golden room's monsters (data/atlas.js goldenRoom): tougher, '황금' before the name, the gold rim and sparks. */
export function atlasEncounterDressGolden(env, enemy, zone, type) {
    if (!atlasEncounterIsGolden(zone, type)) return;
    const gold = env.deps.ATLAS.goldenRoom;
    enemy.maxHp = Math.max(1, Math.floor(enemy.maxHp * gold.hpMul));
    enemy.hp = enemy.maxHp;
    enemy.damageMul = (Number(enemy.damageMul) || 1) * gold.damageMul;
    Object.assign(enemy, { name: `${gold.prefix} ${enemy.name}`, encounterOutline: gold.outline, encounterSparks: gold.sparks, atlasGolden: true });
}

/** A content roster rolls no unrelated act monster, root or wisp beneath its final body. In particular, wisp defenses must
 * not stay on a bee drawn over it. Read by createEnemy through its spawn marker. */
export function atlasEncounterHasOwnLook(env, type) {
    return !!(type && env.deps.ATLAS.encounters[type] && env.deps.ATLAS.encounters[type].roster);
}

/** The pack a kill empties (checked before the engine removes the enemy from its pack), or null. A golden sap slime
 * (js/combat-incidents.js) is in its pack but not counted: its death empties nothing, and the last other monster's does. */
export function atlasEncounterEmptiedPack(env, state, enemy) {
    const run = env.deps.actExplorationState.current(state);
    const pack = !enemy.critter && run && run.packs.find(row => row.key === enemy.explorationPack);
    if (!pack || pack.waiting.some(row => !row.critter)) return null;
    const slimes = new Set((state.enemies || []).filter(row => row && row.critter).map(row => row.id).concat(pack.waiting.map(row => row.id)));
    const others = pack.aliveIds.filter(id => !slimes.has(id));
    return others.length === 1 && others[0] === enemy.id ? pack : null;
}

/** One key of a list reward (수액 상처's catalysts, 시든 정원's oils): the map region's own (regionKeys) for encounterRegionShare
 * of the picks, else any key at random. */
export function atlasEncounterPickKey(env, key, rule, zone, random) {
    if (!Array.isArray(key)) return key;
    const own = rule.regionKeys && zone ? rule.regionKeys[zone.atlasRegion] : null;
    if (own && random() < env.deps.ATLAS.encounterRegionShare) return own;
    return key[Math.min(key.length - 1, Math.floor(random() * key.length))];
}

// Preview and settlement share the unlock check. No guaranteed endgame material before its system opens.
export function atlasIncidentCache(env,roll,owner) {
    if(!roll?.special?.cache)return [];
    const open=key=>env.deps.contentProgression.canDropCurrency(key,owner);
    const rows=roll.special.cache.filter(([key])=>open(key));
    if(rows.length)return rows;
    return open('formlessDew') ? [['formlessDew',1]] : [];
}

function combineSpoils(rows,extra) {
    if(!extra.length)return rows;
    const totals=new Map();
    for(const [key,n] of [...rows,...extra])totals.set(key,(totals.get(key) || 0)+n);
    return [...totals];
}

/** Room rewards: expected (base + perTier × tier), in a golden room × rewardMul plus its golden rows; the
 * fraction rolls one more. A list row gives one key of it (pickKey). Locked currencies are skipped. */
export function atlasEncounterRewards(env, zone, type, ...selection) {
    const [random, owner, pack] = selection;
    const rule = env.deps.ATLAS.encounters[type], gold = atlasEncounterIsGolden(zone, type);
    const mul = gold ? env.deps.ATLAS.goldenRoom.rewardMul : 1;
    const rows = rule.rewards.map(([key, base, perTier]) => [key, (base + perTier * zone.atlasTier) * mul]).concat(gold ? rule.golden || [] : []);
    // A separate low-value find, never a second roll of a rare regional currency.
    const roll = encounterRoll(pack), money = roll?.money;
    if (money) rows.push(['formlessDew', money * .36]);
    const minimum = zone.pocket === type || zone.exploration?.challenges?.includes(type) ? 1 : 0;
    const ordinary=rows.map(([key, expected], index) => {
        const amount = Math.floor(expected) + Number(random() < expected % 1);
        return [atlasEncounterPickKey(env, key, rule, zone, random), Math.max(index === 0 ? minimum : 0, amount)];
    }).filter(([key, amount]) => amount > 0 && env.deps.contentProgression.canDropCurrency(key, owner));
    const extra=atlasIncidentCache(env,roll,owner);
    return combineSpoils(ordinary,extra.concat(graftSpoils(env,zone,type,owner,random)));
}

// Only a primary material. A guest never repeats its unique reward or its map-clear hooks.
function graftSpoils(env,zone,type,owner,random) {
    if (zone.pocket!==type) return [];
    const partners=zone.crown || (zone.graft ? [zone.graft] : []);
    const count=zone.crown || zone.expeditionStars?.twinRoots ? 2 : 1;
    return partners.flatMap(id=>{
        if (!atlasEncounterIsOpen(env,id,owner.season,owner)) return [];
        const donor=env.deps.ATLAS.encounters[id];
        const key=atlasEncounterPickKey(env,donor.rewards[0][0],donor,zone,random);
        if (!env.deps.contentProgression.canDropCurrency(key,owner)) return [];
        return [[key,count]];
    });
}

/** One find of the map's content rooms for an atlas map's golden supply chest (data/atlas.js encounters[].chest), or null. */
export function atlasEncounterChestReward(env, zone, random, owner) {
    const rooms = (zone && Array.isArray(zone.atlasEncounters) ? zone.atlasEncounters : []).filter(type => env.deps.ATLAS.encounters[type].chest);
    if (!rooms.length) return null;
    const type = rooms[Math.min(rooms.length - 1, Math.floor(random() * rooms.length))], rule = env.deps.ATLAS.encounters[type];
    const key = atlasEncounterPickKey(env, rule.chest[0], rule, zone, random);
    return env.deps.contentProgression.canDropCurrency(key, owner) ? [key, rule.chest[1]] : null;
}

/** Seeds an emptied nursery gives (js/stump-nursery.js clearGift): one, and one more in a golden room. */
export function atlasEncounterNurseryGifts(zone) {
    return 1 + Number(atlasEncounterIsGolden(zone, 'nursery'));
}
