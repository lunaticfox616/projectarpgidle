import { ancientFights } from '../data/ancient-fights.mjs';
import { retiredWispReplacement } from '../data/wisp-monster-visuals.mjs';

// Old outside duels stored a giant, its blocked cells and summons. Resume
// against the same opponent at the saved HP without transferring any rewards.
export function restoreWoodsmanDuel(deps, owner) {
    if (owner.currentZoneId !== deps.OUTSIDE_CHAOS_ZONE_ID || !Array.isArray(owner.enemies)) return;
    const duel = owner.enemies.find(e => e?.isWoodsman && e.patternMode === 'woodsman');
    if (!duel) return;
    owner.enemies = owner.enemies.filter(e => e?.woodsmanAdd == null || e.woodsmanAdd !== duel.id);
    delete duel.woodsmanStumps;
    delete duel.woodsmanStumpsPlaced;
    delete duel.woodsmanStumpsDue;
    Object.assign(duel, { patternMode: 'burst', footprint: { columns: 1, rows: 1 },
        atkMul: 1, attackSpeedVar: 1.5, penetration: 0 });
}

// These are inputs to the next cast, not queued hits. Never restore nested unit data.
function restoreCastMemory(enemy) {
    const { previousThread, observedSkill } = enemy;
    if (previousThread === undefined && observedSkill === undefined) return;
    const cells = enemy.bossLifeId === 'apex_weaver' && Array.isArray(previousThread)
        ? previousThread.slice(0, 49).map(savedCell).filter(Boolean) : [];
    if (cells.length) enemy.previousThread = cells;
    else delete enemy.previousThread;
    const spell = enemy.bossLifeId === 'pinnacle_observer' && observedSkill && savedSpell(observedSkill);
    if (spell) enemy.observedSkill = spell;
    else delete enemy.observedSkill;
}

function savedSpell(observedSkill) {
    const { element, shape, offsets } = observedSkill;
    if (!['phys', 'fire', 'cold', 'light', 'chaos'].includes(element) || !['ray', 'burst', 'blade'].includes(shape)) return;
    const valid = n => Number.isInteger(n) && Math.abs(n) < 999;
    const sample = Array.isArray(offsets) ? offsets.slice(0, 25).filter(p => p && valid(p.x) && valid(p.y)) : [];
    return { element, shape, offsets: sample.map(({ x, y }) => ({ x, y })) };
}

/** 보스 특수 공격의 예고 상태는 저장에 싣지 않는다(다음 틱에 다시 계산한다). 예전 저장은 예고 영역의 중심에 보스 전체 사본이
 * 겹겹이 들어가 특수 공격마다 커졌다(검토 5차: 20분 보스전에서 저장 1MB · 직렬화 실패) — 중심은 칸 좌표로 줄인다. 두 번 불러와도 같다. */
export function stripBossPatternRuntime(deps, enemy) {
    if (!enemy || typeof enemy !== 'object') return;
    // 다음 예고 미리보기(nextPatternState)는 영역이 없어 겹치지 않으니 그대로 둔다 — 지우면 불러온 탐험이 저장 전과 달라졌다.
    delete enemy.lastPatternState;
    restoreCastMemory(enemy);
    restoreAncient(enemy);
    delete enemy.counterUntil;
    restoreBossWarning(deps, enemy);
    const center = enemy.patternArea && enemy.patternArea.center;
    const nested = center && typeof center === 'object' && ['hp', 'patternArea', 'lastPatternState'].some(key => key in center);
    if (nested) enemy.patternArea.center = { gx: Math.floor(Number(center.gx) || 0), gy: Math.floor(Number(center.gy) || 0) };
}

function restoreAncient(enemy) {
    const field=enemy.ancientField;
    if (!field) return;
    const small=(n,max)=>Number.isInteger(n) && n>=0 && n<=max ? n : 0;
    const points=(arr,n)=>Array.isArray(arr) ? arr.slice(0,n).map(savedCell).filter(Boolean) : [];
    const attack=small(field.attack,enemy.patternAttackCount);
    if (!attack || !Object.hasOwn(ancientFights,enemy.bossLifeId)) {
        delete enemy.ancientField;
        return;
    }
    enemy.ancientField={attack,phase:small(field.phase,2),variant:small(field.variant,2),marks:points(field.marks,3),
        echo:points(field.echo,49),level:small(field.level,2),power:small(field.power,3),pack:field.pack===true};
}

// The pending-hit queue is runtime-only. Rebuild the floor from the saved rotation on reload.
function restoreBossWarning(deps, enemy) {
    const giant = enemy.patternMode === 'woodsman';
    if (giant) normalizeWoodsmanStumps(deps, enemy);
    if (!giant && !ancientFights[enemy.bossLifeId] && enemy.patternArea?.strikeGapMs == null && !enemy.patternArea?.response) {
        if (enemy.nextPatternState?.strikeId) enemy.nextPatternState = null;
        return;
    }
    Object.assign(enemy, { patternArea: null, patternTelegraphKey: null, patternTelegraphStartedAt: 0,
        nextPatternState: null, attackCast: null, attackTimer: 0, apexRecoveryUntil: 0 });
}

/** Keep only the bounded, non-transient summon anchors when loading a Woodsman encounter. */
export function normalizeWoodsmanStumps(deps, enemy) {
        enemy.woodsmanStumpsDue = !!enemy.woodsmanStumpsDue;
        enemy.woodsmanStumpsPlaced = !!enemy.woodsmanStumpsPlaced;
        const rows = Array.isArray(enemy.woodsmanStumps) ? enemy.woodsmanStumps : [];
        enemy.woodsmanStumps = rows.filter(c => c && Number.isInteger(c.gx) && Number.isInteger(c.gy)
            && c.gx >= 0 && c.gy >= 0 && c.gx < 999 && c.gy < 999).slice(0, 1)
            .map(((...args) => normalizeWoodsmanStumpAnchor(deps, ...args)));
}

export function normalizeWoodsmanStumpAnchor(deps, c) {
    const time = value => Number.isFinite(value) ? Math.max(0, value) : 0;
    // Old 1-cell chests retain their footprint: never enlarge a restored obstacle underneath a player.
    const large = c.footprint?.columns === 3 && c.footprint?.rows === 2;
    const footprint = large ? { columns: 3, rows: 2 } : { columns: 1, rows: 1 };
    const { phase, target } = normalizeWoodsmanCycle(c);
    const cap = deps.WOODSMAN_BATTLE.stumps.maxAdds, count = Number.isFinite(c.absorbedCount) ? Math.floor(c.absorbedCount) : 0;
    return { gx: c.gx, gy: c.gy, footprint, plantedAt: time(c.plantedAt), nextSpawnAt: time(c.nextSpawnAt),
        suppressedUntil: Math.min(time(c.suppressedUntil), time(c.nextSpawnAt)),
        phase, phaseAt: time(c.phaseAt), target, lastSpawnAt: time(c.lastSpawnAt), healAt: time(c.healAt),
        spawnSerial: Math.floor(time(c.spawnSerial)) % deps.WOODSMAN_BATTLE.stumps.summons.length,
        absorbedCount: phase === 'absorbing' ? Math.max(0, Math.min(cap, count)) : 0,
        echoes: phase === 'absorbing' ? normalizeWoodsmanEchoes(deps, c.echoes) : [] };
}

export function normalizeWoodsmanCycle(c) {
    let phase = ['idle', 'rising', 'absorbing', 'seeking', 'moving'].includes(c.phase) ? c.phase : 'idle';
    const target = phase === 'moving' ? savedCell(c.target) : null;
    if (phase === 'moving' && !target) phase = 'seeking';
    return { phase, target };
}

function savedCell(cell) {
    return cell && Number.isInteger(cell.gx) && Number.isInteger(cell.gy)
        && cell.gx >= 0 && cell.gy >= 0 && cell.gx < 999 && cell.gy < 999 ? { gx: cell.gx, gy: cell.gy } : null;
}

export function normalizeWoodsmanEchoes(deps, value) {
    const looks = new Set(deps.WOODSMAN_BATTLE.stumps.summons.map(row => row.look));
    const echoLook = echo => retiredWispReplacement(echo.spriteVariantId)?.id ?? echo.spriteVariantId;
    return (Array.isArray(value) ? value : []).filter(e => savedCell(e) && looks.has(echoLook(e)))
        .slice(0, deps.WOODSMAN_BATTLE.stumps.maxAdds).map((e, index) => ({
            ...savedCell(e), id: Number.isFinite(e.id) ? e.id : -3000 - index,
            spriteVariantId: echoLook(e), hp: 1, maxHp: 1, isBoss: false,
            ele: deps.WOODSMAN_BATTLE.elements.includes(e.ele) ? e.ele : 'chaos' }));
}
