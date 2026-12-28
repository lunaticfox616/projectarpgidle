import { atlasCoreBonusOf } from './atlas-bonuses.mjs';
import { atlasCoreActiveFragments } from './atlas-loadout.mjs';
import { atlasCoreMapGameTier, atlasCoreChartRun } from './atlas-graph.mjs';
import { seedScaling, selectedSeeds } from './atlas-seeds.mjs';
import { atlasChallenges } from '../data/atlas-challenges.mjs';
import { atlasExpeditions } from '../data/atlas-expeditions.mjs';
import { doubleBloom, passageName } from '../common/encounter-roll.mjs';

// ---------------------------------------------------------------- the combat zone of the open map
export function atlasCoreEquivalentDepth(env, tier) {
    const difficulty = env.deps.ATLAS.difficulty;
    return difficulty.entryDepths[tier - 1] ?? difficulty.baseDepth + (tier - 1) * difficulty.depthPerTier;
}

/** The zone getZone(ATLAS.zoneId) returns while a map is open (memoized per run: its map and bonus never change). */
export function atlasCoreZone(env, state) {
    const run = state.atlas && state.atlas.run;
    if (!run) return null;
    if (!env.zones.has(run)) env.zones.set(run, atlasCoreBuildZone(env, state, run));
    const base = env.zones.get(run), type = state.actExploration?.source?.pocket;
    if (!type || !Object.hasOwn(atlasExpeditions, type)) return base;
    const scene = state.actExploration;
    if (!env.zones.has(scene)) env.zones.set(scene, expeditionZone(env, base, type, state));
    return env.zones.get(scene);
}

function activeCrown(env,state,site) {
    const {map,fragments}=state.atlas.run;
    if (!site?.crown || map.tier!==10 || map.rarity!=='rare') return null;
    const active=fragments.map(id=>env.deps.ATLAS.fragments.find(f=>f.id===id)?.encounter);
    return site.crown.every(id=>active.includes(id) && env.deps.atlasEncounters.isOpen(id,state.season,state)) ? site.crown : null;
}

function expeditionZone(env, base, type, state) {
    const [region, captain, , body] = atlasChallenges[type], rule = env.deps.ATLAS.encounters[type];
    const site=state.atlas.run.passages?.sites.find(row=>row.used && row.type===type);
    const donor=site?.graft, crown=activeCrown(env,state,site);
    const graft=donor && env.deps.atlasEncounters.isOpen(donor,state.season,state) ? donor : null;
    const bloom=graft && doubleBloom(state.atlas.run,site);
    const name=crown || bloom ? passageName(state.atlas.run,site,rule.name) : rule.name;
    return { ...base, name, pocket: type, graft, crown, bloom, expeditionRegion: region, atlasKind: 'expedition',
        bossName: captain, bossVisualId: body, atlasStages: null, atlasApostle: null, memoryTier: 0,
        atlasEncounters: [], atlasCleared: [], trialHazard: null,
        exploration: { style: 'act', act: base.exploration.act, seed: base.exploration.seed + '/' + type,
            chain: atlasExpeditions[type].length, bossStages: type === 'convergence' ? 3 : 1, pocket: type } };
}

/** A node's boss rules: late fights carry their own (stages, life, damage). */
export function atlasCoreRulesOf(env, node) { return node.rules || env.BOSS_RULES[node.kind]; }

/** The wide-map spec of a map item (js/exploration-layouts.js): its node's painted act map — guardians and the pinnacle start
 * at their arena's boss gate — the same map for every entry through its portals. */
export function atlasCoreExplorationSpec(env, map) {
    const node = env.BY_ID.get(map.node), spec = { style: 'act', act: node.act, seed: `atlas:${map.uid}`, bossStages: atlasCoreRulesOf(env, node).stages };
    // 기억 던전의 싸움(map.memory)은 어느 노드든 그 보스만 있는 투기장이다.
    return node.arena || map.memory ? { ...spec, arena: true } : spec;
}

/** Ordinary rooms of the map's layout: how many content rooms it can hold. */
export function atlasCoreEncounterRooms(env, map) { return env.deps.atlasEncounters.hostRooms(env.deps.actExplorationMap.forRun({ source: atlasCoreExplorationSpec(env, map) })).length; }

/** The supply chests of a map (js/exploration-objects.js chestGrade): silver and gold odds up by chestGrade %, chestExtra more
 * chests and, with chestMinGrade (보급 각인), no wooden ones. */
export function atlasCoreChestRules(bonus) { return { grade: Number(bonus.chestGrade) || 0, extra: Number(bonus.chestExtra) || 0, min: Number(bonus.chestMinGrade) > 0 ? 1 : 0 }; }

function runExplorationSpec(env, run) {
    const spec = atlasCoreExplorationSpec(env, run.map);
    return run.challengeDoors ? { ...spec, challenges: run.encounters.filter(type => Object.hasOwn(atlasChallenges, type)) } : spec;
}

/** The capped tier for loot. Seeded boss difficulty can exceed this tier without raising gear limits. */
export function atlasCoreRunGameTier(env, state, run) { return run.board ? run.map.tier : atlasCoreMapGameTier(env, state, run.map); }

function boardZoneFields(env, board, node) {
    if (!board) return {};
    const text = env.deps.ATLAS_BOARD.text;
    return { name: `${text.title}: ${board.name}`, boardBoss: board.boss, boardMoves: board.moves,
        bossName: board.boss ? text.boss.name : node.boss,
        mapHpMul: 1 + board.risk * .12, mapDamageMul: 1 + board.risk * .05,
        atlasLootQuantity: 0, atlasLootRarity: 0 };
}

export function atlasCoreBuildZone(env, state, run, tier = atlasCoreRunGameTier(env, state, run)) {
    const { map, bonus } = run, node = env.BY_ID.get(map.node);
    const seeds = seedScaling(env, node, run, tier);
    const fx = env.deps.atlasMaps.effects({ ...map, tier }), depth = atlasCoreEquivalentDepth(env, seeds.combatTier);
    const more = key => 1 + bonus[key] / 100, boss = atlasCoreRulesOf(env, node), boost = env.deps.atlasEndgame.bossBoost(run), memory = env.deps.memoryDungeon.boost(map);
    return {
        id: env.deps.ATLAS.zoneId, name: env.deps.memoryDungeon.zoneName(map, node), type: 'atlasMap', tier: env.deps.getAbyssZoneTier(depth), maxKills: 1, ele: node.ele,
        areaLevel: env.deps.ATLAS.areaLevel.base + (seeds.combatTier - 1) * env.deps.ATLAS.areaLevel.perTier,
        // 루프 인플레이션 대신 등급이 정한 고정 루프 · 깊이 (combat getLoopDifficultyInputs · state getAbyssMonsterScales).
        fixedSeason: Math.max(env.deps.ATLAS.unlockLoop, depth - env.deps.ATLAS.difficulty.loopBehindDepth), equivalentDepth: depth, equivalentChaosDepth: depth,
        mapHpMul: fx.hp, mapDamageMul: fx.damage,
        bossMods: { hpMul: fx.bossHp * more('bossLife') * boss.hpMul * boost.hp * memory.hp * seeds.life,
            damageMul: fx.bossDamage * more('bossLife') * boss.damageMul * boost.damage * memory.damage },
        // 불타는 땅: 불길 웅덩이(옵션 문구 그대로 불 원소로 터진다).
        ...(fx.hazard ? { trialHazard: { ...env.deps.ATLAS.burningGround, persistent: true }, trapElements: fx.groundElements } : {}),
        atlasNode: node.id, atlasRegion: node.region, atlasTier: tier, atlasCombatTier: seeds.combatTier, atlasChartTier: map.tier,
        atlasMapRarity: map.rarity, atlasEnemyMods: fx.enemy, atlasEncounters: run.encounters,
        ...atlasCoreRewardFields(env, run),
        atlasLootQuantity: fx.quantity + bonus.quantity + seeds.quantity, atlasLootRarity: fx.rarity + bonus.rarity, atlasBossRarity: bonus.bossRarity,
        packExtra: fx.packExtra + bonus.packSize, atlasExtraElite: fx.extraElite + bonus.extraElite / 100,
        atlasSeed: map.uid, expeditionStars:run.stars, bossName: node.boss, bossAct: node.bossAct, bossVisualId: run.board ? null : node.bossVisualId,
        atlasCleared: run.cleared,
        atlasKind: node.kind, memoryTier: map.memory || 0, exploration: runExplorationSpec(env, run), ...env.deps.atlasEndgame.zoneExtras(run, node),
        ...env.deps.lootOmens.zoneFields(map),
        ...boardZoneFields(env, run.board, node)
    };
}

/** 황금 방(data/atlas.js goldenRoom), 보급 상자 규칙(보급 각인, 기운), 장비 상자를 여는 런인지(천문도 일반 지도: 그 보스의 보상은 첫 장비 상자다). */
export function atlasCoreRewardFields(env, run) {
    return { atlasGolden: run.golden, atlasChest: atlasCoreChestRules(run.bonus), atlasGearBoxes: atlasCoreChartRun(env, run) };
}

/** What a stash map would be on a node (its own by default) with the current loadout and epoch perks (the device card). */
export function atlasCorePreview(env, state, map, nodeId = map.node, tier = undefined) {
    const appliedSeeds = map.memory ? 0 : selectedSeeds(state);
    return atlasCoreBuildZone(env, state, { map: { ...map, node: nodeId }, appliedSeeds, bonus: atlasCoreBonusOf(env, state, atlasCoreActiveFragments(env, state)), encounters: [], golden: [] }, tier);
}

/** Equipment base tier from the map tier: T15 at 1~3등급, one more every three tiers, T20 at 16등급. */
export function atlasCoreLootTier(tier) { return Math.min(20, 14 + Math.ceil(tier / 3)); }
