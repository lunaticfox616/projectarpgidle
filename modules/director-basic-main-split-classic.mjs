(() => {
    'use strict';
    const w = window;
    if (typeof w.runFightTick !== 'function' || typeof w.performPlayerAttack !== 'function' ||
        !w.SKILL_DB || typeof w.getCombatTime !== 'function' || typeof w.getSkillCooldownMs !== 'function' ||
        w.BasicMainSplit) return;

    const state = {
        ownerRef: null, mainCooldownUntil: 0, mainCooldownTotalMs: 0,
        mainLastCastAt: -1e9, basicLastCastAt: -1e9,
        manualMainQueued: false, manualMainUntil: 0, manualBasicQueued: false, manualBasicUntil: 0,
        lastRoomKey: '', lastOutOfCombatCheckAt: 0,
        stats: { mainCasts: 0, basicCasts: 0, roomResets: 0, manualMainCasts: 0, manualBasicCasts: 0, impactElevatedHits: 0 }
    };
    const liveOwner = () => w.GameModules?.state?.game || w.game;
    const SCALED_SKILL_RANGES = Object.freeze({
        '일섬': 5, '불의 세례': 5, '탄성 플라스크': 5, '추적 사격': 6,
        '화살비': 5, '폭열 창탄': 5, '연발 사격': 5, '유성 낙화': 5, '절대 영도': 5, '시간의 사선': 5,
        '빙결 침식': 4, '뇌운 낙뢰': 4, '천뢰 분기': 4, '화염 부패': 4,
        '연금 가마솥': 4, '거둬 가는 종': 4, '계약': 4, '심연 전염': 4, '중력 붕괴': 4,
        '화염 폭풍핵': 4, '난타 눈보라': 4, '번개 각인': 4, '병에 담긴 번개': 4, '탐욕 파문': 4,
        '겨냥 사격': 5, '화염 겨냥 사격': 5, '냉기 겨냥 사격': 5, '번개 겨냥 사격': 5, '카오스 겨냥 사격': 5,
        '관통 사격': 5, '얼음 창': 5, '빙결 파열창': 5, '번개 창': 5, '독창 투척': 4, '부싯돌 베기': 4, '기공파': 4,
        '마력탄': 4, '화염 마력탄': 4, '냉기 마력탄': 4, '번개 마력탄': 4, '카오스 마력탄': 4,
        '암흑 파열': 4, '서리 파동': 4, '영혼 흡수': 4,
        '약병 던지기': 4, '화염 약병 던지기': 4, '냉기 약병 던지기': 4, '번개 약병 던지기': 4, '카오스 약병 던지기': 4
    });
    function installSkillRangeScaling() {
        const nextGridDb = { ...w.SKILL_GRID_DB };
        const NATIVE_ID_TO_SCALED_RANGE = new Map();
        for (const [name, limit] of Object.entries(SCALED_SKILL_RANGES)) {
            const entry = nextGridDb[name];
            if (!entry) continue;
            const range = Math.min(entry.range, limit);
            const next = { ...entry, range };
            // Numeric bands are row widths. The engine derives their reach from range.
            if (entry.band && typeof entry.band === 'object') {
                next.band = { ...entry.band, reach: Math.min(entry.band.reach ?? range, range) };
            }
            if (entry.kind === 'nova' && entry.radius === entry.range) next.radius = range;
            nextGridDb[name] = next;
            const id = w.SKILL_DB[name]?.nativeCastId;
            if (id != null) NATIVE_ID_TO_SCALED_RANGE.set(id, range);
        }
        w.SKILL_GRID_DB = Object.freeze(nextGridDb);
        function withinNativeReach(id, source, enemies, grow, skill) {
            if (!NATIVE_ID_TO_SCALED_RANGE.has(id) || !Array.isArray(enemies) || !enemies.length) return enemies;
            const bonus = Math.max(0, Number(grow?.extra ?? grow) || 0)
                + Math.max(0, Number(grow?.reach ?? skill?.supportEffects?.range) || 0)
                + Math.max(0, Number(grow?.aim) || 0) + Math.max(0, Number(skill?.firstAimBonus) || 0);
            const cap = NATIVE_ID_TO_SCALED_RANGE.get(id) + bonus;
            return enemies.filter(enemy => (w.getGridUnitDistance?.(source, enemy) ??
                Math.max(Math.abs((enemy.gx ?? 0) - (source.gx ?? 0)), Math.abs((enemy.gy ?? 0) - (source.gy ?? 0)))) <= cap);
        }
        const origGemCasts = w.skillGemCasts;
        if (origGemCasts?.targets) w.skillGemCasts = Object.freeze({
            ...origGemCasts,
            targets(id, source, enemies, grow, skill) {
                const found = origGemCasts.targets(id, source, enemies, grow, skill);
                return withinNativeReach(id, source, found, grow, skill);
            },
            start(state, input) {
                // The scheduler picks its launch target again, including any locked enemy.
                const skill = input.stats?.sSkill;
                const enemies = withinNativeReach(input.id, input.source, input.enemies, skill?.effectExpansion, skill);
                return origGemCasts.start(state, enemies === input.enemies ? input : { ...input, enemies });
            }
        });
        const describe = w.describeSkillGridProfile;
        if (describe) w.describeSkillGridProfile = function (name, skill = w.SKILL_DB[name]) {
            if (!Object.hasOwn(SCALED_SKILL_RANGES, name) || !skill?.rangeText) return describe.call(this, name, skill);
            const range = w.getSkillGridProfile(name, skill).range;
            const distance = /(사거리|앞뒤|주변) \d+칸/u;
            const rangeText = distance.test(skill.rangeText) ? skill.rangeText.replace(distance, `$1 ${range}칸`) :
                `사거리 ${range}칸, ${skill.rangeText}`;
            return describe.call(this, name, { ...skill, rangeText });
        };
    }
    installSkillRangeScaling();

    const stanceOf = () => (typeof w.getEquippedWeaponStance === 'function' && w.getEquippedWeaponStance()) || 'unarmed';
    const BASIC_DAMAGE_MUL = 0.80;
    const WARRIOR_BASIC_DAMAGE_MUL = 0.96;
    function isWarriorBasic(owner, basicSkillName) {
        if (owner?.selectedClassId === 'warrior') return true;
        const row = basicSkillName && w.BASIC_SKILL_ROWS?.find(r => r.name === basicSkillName);
        return row?.family === 'greatsword' || String(basicSkillName || '').includes('내려베기');
    }
    function getBasicDamageMul(owner, basicSkillName) {
        return isWarriorBasic(owner, basicSkillName) ? WARRIOR_BASIC_DAMAGE_MUL : BASIC_DAMAGE_MUL;
    }
    const PROMOTED_BASIC_SKILLS = Object.freeze(new Set([
        '이중 베기', '흡혈 관통', '기습 공격', '화염 참격', '서리베기', '올려 베기', '부싯돌 베기',
        '얼음 창', '독창 투척', '번개 창', '관통 사격', '암흑 파열', '서리 파동', '빙결 파열창', '영혼 흡수', '빈 플라스크', '기공파'
    ]));
    const isPromotedBasicRune = name => PROMOTED_BASIC_SKILLS.has(name);
    const isBasicRune = name => name === '기본 공격' || !!w.SKILL_DB?.[name]?.basicSkill || PROMOTED_BASIC_SKILLS.has(name);
    const CLASS_STARTER_MAIN_POOLS = Object.freeze({
        warrior: Object.freeze(['강타', '참격파', '회오리', '불사르기', '대지의 함성', '불씨의 함성']),
        wanderer: Object.freeze(['번개 타격', '얼어붙은 고리', '폭발성 타격', '서리바람 내지르기', '독사의 춤', '공허 가르기']),
        archer: Object.freeze(['연발 사격', '폭열 창탄', '추적 사격', '화살비', '서리바람 내지르기']),
        occultist: Object.freeze(['중력 붕괴', '화염 폭풍핵', '뇌운 낙뢰', '천뢰 분기', '빙결 침식', '심연 전염']),
        alchemist: Object.freeze(['탄성 플라스크', '폭발 혼합물', '과냉각 혼합물', '석화 혼합물', '병에 담긴 번개']),
        cleric: Object.freeze(['신성한 안개', '파문심판', '피뢰침', '거둬 가는 종', '판결-유죄', '불씨의 함성'])
    });
    const FAMILY_TO_CLASS = Object.freeze({
        greatsword: 'warrior', sword: 'wanderer', bow: 'archer', orb: 'occultist', flask: 'alchemist', censer: 'cleric'
    });
    const levelWaived = name => isPromotedBasicRune(name) || (!!name && name === liveOwner()?.starterMainSkill);
    if (w.SKILL_RUNE_LEVEL_REQ) {
        // Native requirements are frozen. A configurable copy lets the proxy hide waived keys.
        w.SKILL_RUNE_LEVEL_REQ = new Proxy({ ...w.SKILL_RUNE_LEVEL_REQ }, {
            get: (target, prop) => levelWaived(prop) ? undefined : Reflect.get(target, prop),
            has: (target, prop) => !levelWaived(prop) && Reflect.has(target, prop)
        });
    }
    const canUseEquipment = w.canUseSkillWithCurrentEquipment;
    const blockedLine = w.getSkillRuneBlockedLine;
    function isPreStarterWeaponGrace(owner) {
        return !!(owner && !owner.equipment?.['무기'] && !owner.loopStarterWeaponGranted && (owner.loopKills || 0) === 0);
    }
    function hasStarterStanceGrace(name, stance, owner) {
        return !!name && name === owner?.starterMainSkill && stance === 'unarmed' && isPreStarterWeaponGrace(owner);
    }
    const nativeStanceCheck = w.isSkillRuneUsableWithStance;
    if (nativeStanceCheck) w.isSkillRuneUsableWithStance = function (name, stance, ...args) {
        return hasStarterStanceGrace(name, stance, liveOwner()) || nativeStanceCheck.call(this, name, stance, ...args);
    };
    // Both native entry points call a private fitter that reads the family table directly.
    // Waive only the chosen rune's family during that synchronous call, including on load.
    for (const key of ['fitActiveSkillToWeapon', 'getActiveSkillStats']) {
        const original = w[key];
        if (!original) continue;
        w[key] = function (...args) {
            const owner = liveOwner(), name = owner?.starterMainSkill, families = w.SKILL_RUNE_FAMILY;
            if (!families?.[name] || !isPreStarterWeaponGrace(owner) || stanceOf() !== 'unarmed') return original.apply(this, args);
            w.SKILL_RUNE_FAMILY = Object.create(families, { [name]: { value: undefined } });
            try {
                return original.apply(this, args);
            } finally {
                w.SKILL_RUNE_FAMILY = families;
            }
        };
    }
    function fitsWaivedRune(name) {
        const stance = stanceOf();
        const allowed = w.SKILL_RUNE_WEAPONS?.[w.SKILL_RUNE_FAMILY?.[name]];
        const fits = hasStarterStanceGrace(name, stance, liveOwner()) ||
            (nativeStanceCheck?.call(w, name, stance) ?? (!allowed || allowed.includes(stance)));
        return fits &&
            (!w.SKILL_DB[name]?.requiresShield || w.hasEquippedShield?.()) && !w.isAttackRuneBlockedByMobilityBoots?.(name);
    }
    if (canUseEquipment) w.canUseSkillWithCurrentEquipment = function (name, ...args) {
        return levelWaived(name) ? fitsWaivedRune(name) : canUseEquipment.call(this, name, ...args);
    };
    if (blockedLine) w.getSkillRuneBlockedLine = function (name, ...args) {
        if (levelWaived(name)) return fitsWaivedRune(name) ? '' : w.getSkillRuneWeaponNote?.(name) || '현재 장비로 사용할 수 없습니다.';
        return blockedLine.call(this, name, ...args);
    };
    const STAT_SUPPORT_KINDS = new Set(['common', 'tag', 'conversion']);
    const cdrRunes = {
        '재사용 가속': { kind: 'common', requireTags: [], baseVal: 12, scale: 0.35, stat: 'cooldownRecovery', name: '재사용 대기시간 회복 속도', isPct: true, resonanceCosts: [6, 12, 21], glyph: 'star', desc: '주요 스킬과 이동 스킬의 재사용 대기시간 회복 속도를 높입니다.' },
        '연계 가속': { kind: 'common', requireTags: [], nonDps: true, baseVal: 110, scale: 3.5, stat: 'basicAttackCooldownCutMs', name: '기본 스킬 시전 시 쿨타임 단축(ms)', isPct: false, resonanceCosts: [9, 18, 30], glyph: 'twin', desc: '특수 옵션: 기본 스킬을 사용할 때마다 주요 스킬의 남은 재사용 대기시간을 단축합니다.' },
        '처치 순환': { kind: 'common', requireTags: [], nonDps: true, baseVal: 10, scale: 0.3, stat: 'onKillCooldownRefundPct', name: '처치 시 쿨타임 반환', isPct: true, resonanceCosts: [6, 15, 24], glyph: 'split', desc: '특수 옵션: 적을 처치할 때마다 주요 스킬의 남은 재사용 대기시간을 비율만큼 즉시 반환합니다.' }
    };
    const roundNice = (value, decimals) => Number(value.toFixed(decimals));

    function normalizeRuneCurves() {
        const supports = w.SUPPORT_GEM_DB || {};
        for (const [name, definition] of Object.entries(cdrRunes)) {
            Object.assign(supports[name] ??= {}, definition);
        }
        for (const [name, def] of Object.entries(supports)) {
            if (!def || def.__splitCurveNormalized || Object.hasOwn(cdrRunes, name) || name === '카오스 잠식' ||
                Array.isArray(def.tierValues) || !(def.baseVal > 0 && def.scale > 0)) continue;
            const anchored = def.baseVal + def.scale * 5;
            def.baseVal = roundNice(anchored, anchored < 2 ? 2 : 1);
            // Sharpness uses the specified 0.05-point precision for its critical chance.
            const decimals = def.baseVal < 2 && name !== '날카로움' ? 3 : 2;
            def.scale = roundNice(Math.min(def.scale, def.baseVal * 0.028), decimals);
            def.__splitCurveNormalized = true;
        }
        for (const def of Object.values(w.SKILL_DB)) {
            if (!def || def.__splitCurveNormalized) continue;
            if (!def.mainCooldownMs && def.baseDmg > 0 && def.dmgScale > 0) {
                def.baseDmg = roundNice(def.baseDmg + def.dmgScale * 3, 3);
                def.dmgScale = roundNice(Math.min(def.dmgScale, def.baseDmg * 0.022), 4);
            }
            if (def.baseSpd > 0 && def.spdScale > 0) {
                def.spdScale = roundNice(Math.min(def.spdScale, def.baseSpd * 0.008), 4);
            }
            if (!def.mainCooldownMs && def.spellFlatBase > 0 && def.spellFlatScale > 0) {
                def.spellFlatBase = roundNice(def.spellFlatBase * 1.25, 2);
                def.spellFlatScale = roundNice(Math.min(def.spellFlatScale, def.spellFlatBase * 0.06), 2);
            }
            if (def.critScale > 0) {
                def.crit = roundNice((Number(def.crit) || 0) + def.critScale * 4, 1);
                def.critScale = roundNice(def.critScale * 0.35, 2);
            }
            const aura = def.aura;
            if (aura?.flatBase > 0 && aura.flatScale > 0) {
                aura.flatBase = roundNice(aura.flatBase + aura.flatScale * 4, 1);
                aura.flatScale = roundNice(Math.min(aura.flatScale, aura.flatBase * 0.03), 2);
            }
            if (Array.isArray(aura?.stats)) {
                for (const row of aura.stats) {
                    if (!(row?.base > 0 && row.scale > 0)) continue;
                    row.base = roundNice(row.base + row.scale * 4, 2);
                    row.scale = roundNice(Math.min(row.scale, row.base * 0.03), 3);
                }
            }
            def.__splitCurveNormalized = true;
        }
        if (w.SKILL_DB['기본 공격']) {
            w.SKILL_DB['기본 공격'].desc = '가장 가까운 적 하나를 가격합니다. 레벨이 오를수록 피해와 공격 속도가 완만하게 증가합니다.';
        }
    }
    normalizeRuneCurves();
    w.playerStatCache?.invalidate?.();

    function isMainSkillRune(name, owner) {
        const def = w.SKILL_DB?.[name];
        if (!def || !def.isGem || isBasicRune(name)) return false;
        const tags = Array.isArray(def.tags) ? def.tags : [];
        if (tags.includes('summon') || tags.includes('summon_attack') || tags.includes('summon_buff')) return false;
        if (tags.includes('mobility')) {
            return typeof w.isMobilityRuneAttackWorn === 'function' && w.isMobilityRuneAttackWorn(owner || liveOwner());
        }
        return true;
    }

    function getMainSkillCooldownInfo(name, pStats, owner) {
        if (!isMainSkillRune(name, owner)) return { isMain: false, baseMs: 0, effectiveMs: 0 };
        const baseMs = w.SKILL_DB[name].mainCooldownMs;
        return { isMain: true, baseMs, effectiveMs: w.getSkillCooldownMs(baseMs, pStats) };
    }

    function canUseBasicWithStance(name, stance, owner) {
        if (!isBasicRune(name)) return false;
        if (name === '기본 공격') return true;
        const family = w.SKILL_RUNE_FAMILY?.[name];
        const allowed = family && w.SKILL_RUNE_WEAPONS?.[family];
        return !allowed || allowed.includes(stance);
    }

    function defaultWeaponBasicSkill(owner, stance) {
        const rows = w.BASIC_SKILL_ROWS || [];
        const ele = owner?.basicSkillElement || 'phys';
        return rows.find(row => row.family === stance && row.ele === ele)?.name ||
            rows.find(row => row.family === stance && row.ele === 'phys')?.name || '기본 공격';
    }

    function resolveBasicAttackSkill(owner = liveOwner()) {
        const stance = stanceOf(), fallback = defaultWeaponBasicSkill(owner, stance);
        const name = owner?.equippedBasicSkill;
        if (name && (name === fallback || name === '기본 공격' || owner.skills?.includes(name)) &&
            canUseBasicWithStance(name, stance, owner)) return name;
        return fallback;
    }

    function getOwnedUsableBasicSkills(owner) {
        if (!owner) return [];
        const stance = stanceOf();
        const names = new Set([defaultWeaponBasicSkill(owner, stance), ...(owner.skills || []).filter(isBasicRune)]);
        const usable = [...names].filter(name => canUseBasicWithStance(name, stance, owner));
        return usable.filter(name => name !== '기본 공격' || stance === 'unarmed' || usable.length === 1);
    }

    function improvedMultiTargetMult(mode, idx, skill) {
        if (idx <= 0 || mode === 'all') return 1;
        if (skill?.combatPattern?.kind === 'radialBurst' || (mode === 'cleave' && skill?.tags?.includes('aoe'))) {
            return idx < 3 ? 1 : 0.90;
        }
        if (mode === 'cleave') return idx < 2 ? 1 : 0.90;
        if (mode === 'whirl') return idx < 3 ? 0.95 : (idx < 5 ? 0.90 : 0.85);
        if (mode === 'pierce') return idx === 1 ? 0.88 : 0.82;
        if (mode === 'chain') return Math.max(0.78, roundNice(1 - idx * 0.08, 2));
        if (mode === 'spread') return 0.70;
        return 0.85;
    }

    w.getGridSkillTargetMult = (mode, idx) => improvedMultiTargetMult(mode, idx, null);
    const origSelectGridSkillTargets = w.selectGridSkillTargets;
    if (origSelectGridSkillTargets) w.selectGridSkillTargets = function (...args) {
        const hits = origSelectGridSkillTargets.apply(this, args);
        if (!Array.isArray(hits) || hits.length <= 1) return hits;
        const skill = args[1], fan = skill?.projectilePattern?.kind === 'fan';
        return hits.map((entry, idx) => {
            const floor = fan ? 0.70 : improvedMultiTargetMult(skill?.targetMode || 'single', idx, skill);
            return { ...entry, mult: fan && idx === 0 ? 1 : Math.max(Number(entry.mult) || 0, floor) };
        });
    };
    const origDistMul = w.getGridDirectHitDistanceMultiplier;
    if (origDistMul) w.getGridDirectHitDistanceMultiplier = function (first, second) {
        const mult = origDistMul.call(this, first, second), owner = liveOwner();
        if (first && first === owner?.gridPlayer) {
            const skill = w.SKILL_DB[owner.activeSkill];
            if (skill?.tags?.includes('aoe') || skill?.combatPattern?.kind === 'radialBurst' ||
                ['cleave', 'all', 'whirl', 'pierce'].includes(skill?.targetMode)) return 1;
        }
        return mult;
    };

    function withBasicSkill(owner, skillName, fn) {
        const hadActive = Object.hasOwn(owner, 'activeSkill'), hadBlocked = Object.hasOwn(owner, 'weaponBlockedSkill');
        const hadSupports = Object.hasOwn(owner, 'equippedSupports');
        let active = skillName, blocked = '';
        let supports = (owner.equippedSupports || []).filter(name =>
            STAT_SUPPORT_KINDS.has(w.SUPPORT_GEM_DB?.[name]?.kind) && !Object.hasOwn(cdrRunes, name));
        function swapLoadout() {
            [owner.activeSkill, active] = [active, owner.activeSkill];
            [owner.weaponBlockedSkill, blocked] = [blocked, owner.weaponBlockedSkill];
            [owner.equippedSupports, supports] = [supports, owner.equippedSupports];
        }
        swapLoadout();
        try {
            return fn(swapLoadout);
        } finally {
            swapLoadout();
            if (!hadActive) delete owner.activeSkill;
            if (!hadBlocked) delete owner.weaponBlockedSkill;
            if (!hadSupports) delete owner.equippedSupports;
        }
    }

    function getBasicAttackStats(owner, basicSkillName, mainStats) {
        const gems = owner.gemData, basic = gems?.[basicSkillName];
        const targetLevel = Math.max(1, Number(owner.gemData?.[basicSkillName]?.level) || 1);
        const hadGems = Object.hasOwn(owner, 'gemData');
        try {
            owner.gemData = { ...gems, [basicSkillName]: { ...basic, level: targetLevel } };
            const calc = withBasicSkill(owner, basicSkillName, () => w.equipmentStatCalculator(false, false, true));
            if (!(calc.aspd > 0)) calc.aspd = Math.max(0.5, Number(mainStats?.aspd) || 1);
            return calc;
        } finally {
            if (hadGems) owner.gemData = gems;
            else delete owner.gemData;
        }
    }

    function equippedSupportValue(owner, name, mainStats) {
        if (!owner?.equippedSupports?.includes(name)) return 0;
        const def = w.SUPPORT_GEM_DB[name], gem = owner.supportGemData?.[name] || {};
        const { tierMul } = w.getSupportGemTier(name, gem, null);
        const bonus = w.getTargetGemBonusSources?.(name, mainStats?.gemBonusSources)?.total || 0;
        const level = Math.max(1, (Number(gem.level) || 1) + bonus);
        return (def.baseVal + def.scale * w.getGemLevelGrowthSteps(level)) * tierMul;
    }

    function getEquippedBasicCooldownCutMs(owner, mainStats) {
        return Math.max(0, equippedSupportValue(owner, '연계 가속', mainStats) +
            (Number(mainStats?.basicAttackCooldownCutMs) || 0));
    }

    function getEquippedKillCooldownRefundPct(owner, mainStats) {
        return Math.min(100, Math.max(0, equippedSupportValue(owner, '처치 순환', mainStats) + (Number(mainStats?.onKillCooldownRefundPct) || 0)));
    }

    // Pair the two snapshots for this combat tick without changing the native stat cache.
    const basicByCombinedStats = new WeakMap();
    const origGetPlayerStats = w.getPlayerStats;
    let computingDps = false;
    w.getPlayerStats = function (includeBreakdowns, attributesOnly, equipmentView, tick) {
        const stats = origGetPlayerStats.call(this, includeBreakdowns, attributesOnly, equipmentView, tick);
        const owner = liveOwner();
        if (!stats || attributesOnly || computingDps || !owner || owner.isBackgroundCalculation ||
            !isMainSkillRune(owner.activeSkill, owner) || stats.dps === undefined) return stats;
        computingDps = true;
        try {
            const cdInfo = getMainSkillCooldownInfo(owner.activeSkill, stats, owner);
            const name = resolveBasicAttackSkill(owner), basicStats = getBasicAttackStats(owner, name, stats);
            const mainAspd = Math.max(0.1, Number(stats.aspd) || 1);
            const basicAspd = Math.max(0.1, Number(basicStats.aspd) || 1);
            const cutMs = getEquippedBasicCooldownCutMs(owner, stats);
            const mainRate = Math.min(mainAspd, 1000 / Math.max(250, cdInfo.effectiveMs / (1 + cutMs * basicAspd / 1000)));
            const basicRate = basicAspd * Math.max(0, 1 - mainRate / mainAspd);
            const mainDps = (Number(stats.dps) || 0) / mainAspd * mainRate;
            const basicMul = getBasicDamageMul(owner, name);
            const basicDps = (Number(basicStats.dps) || 0) / basicAspd * basicRate * basicMul;
            const combined = { ...stats, rawMainSpamDps: stats.dps, dps: Math.max(1, Math.round(mainDps + basicDps)),
                splitDpsBreakdown: { mainDps: Math.round(mainDps), basicDps: Math.round(basicDps),
                    effectiveCdMs: cdInfo.effectiveMs, basicDamageMul: basicMul } };
            basicByCombinedStats.set(combined, { name, basicStats });
            return combined;
        } finally {
            computingDps = false;
        }
    };

    function computeRoomKey(owner) {
        const run = owner && w.actExplorationState?.current?.(owner);
        const room = run && w.actExplorationDoors?.room?.(run);
        return `${owner?.currentZoneId}|${room?.id || ''}|${owner?.encounterIndex || 0}|${run?.status || ''}`;
    }

    const isAutoBasic = owner => owner?.settings?.splitAutoBasic !== false;
    const isAutoMain = owner => owner?.settings?.splitAutoMain !== false;

    function clearManualMain() {
        state.manualMainQueued = false;
        state.manualMainUntil = 0;
    }

    function clearManualBasic() {
        state.manualBasicQueued = false;
        state.manualBasicUntil = 0;
    }

    function expireManualRequests(now) {
        if (state.manualMainQueued && now > state.manualMainUntil) clearManualMain();
        if (state.manualBasicQueued && now > state.manualBasicUntil) clearManualBasic();
    }

    function resetMainCooldown() {
        state.mainCooldownUntil = 0;
        state.mainCooldownTotalMs = 0;
    }

    function syncRoomAndClock(owner, now) {
        if (owner !== state.ownerRef) {
            state.ownerRef = owner;
            resetMainCooldown();
            clearManualMain();
            clearManualBasic();
            state.mainLastCastAt = state.basicLastCastAt = -1e9;
            state.lastRoomKey = computeRoomKey(owner);
            state.lastOutOfCombatCheckAt = now;
            return;
        }
        if (!owner) return;
        if (state.mainCooldownUntil > now + 60000) resetMainCooldown();
        const key = computeRoomKey(owner);
        if (key !== state.lastRoomKey) {
            state.lastRoomKey = key;
            resetMainCooldown();
            clearManualMain();
            clearManualBasic();
            state.stats.roomResets++;
        }
        if (!(owner.enemies || []).length && state.mainCooldownUntil > now) {
            const elapsed = Math.max(0, now - state.lastOutOfCombatCheckAt);
            state.mainCooldownUntil = Math.max(now, state.mainCooldownUntil - elapsed * 4);
        }
        state.lastOutOfCombatCheckAt = now;
    }

    const doors = w.actExplorationDoors;
    if (doors) {
        const wrapped = { ...doors };
        for (const method of ['cross', 'startAtGate']) {
            if (typeof doors[method] !== 'function') continue;
            wrapped[method] = (...args) => {
                const crossed = doors[method](...args);
                if (crossed) resetMainCooldown();
                return crossed;
            };
        }
        w.actExplorationDoors = Object.freeze(wrapped);
    }

    // The combat cycle skips runFightTick entirely between packs, including during background settlement.
    const applyConditions = w.applyTickConditions;
    if (applyConditions) w.applyTickConditions = function (...args) {
        const owner = liveOwner();
        if (state.mainCooldownUntil && owner && !owner.enemies?.length) syncRoomAndClock(owner, w.getCombatTime());
        return applyConditions.apply(this, args);
    };

    // Let 강타's delayed aftershock reach one adjacent enemy.
    const buildHitSequence = w.buildSkillHitSequence;
    if (buildHitSequence) w.buildSkillHitSequence = function (name, skill, targets) {
        const stages = buildHitSequence.call(this, name, skill, targets);
        if (name !== '강타' || liveOwner()?.activeSkill !== name) return stages;
        const shock = stages.find(stage => stage.kind === 'slamAftershock');
        if (!shock || shock.targets.length !== 1) return stages;
        const primary = shock.targets[0].enemy;
        const nearby = liveOwner().enemies.find(enemy => enemy.id !== primary.id && enemy.hp > 0 &&
            w.getGridUnitDistance(primary, enemy) <= 1);
        if (nearby) shock.targets = [...shock.targets, { enemy: nearby, mult: 1 }];
        return stages;
    };

    const basicSkills = w.basicSkills;
    const immuneFor = owner => w.loopMutation?.of?.(owner?.season || 1)?.immune;
    const offerKey = (owner, classId, elements) => `${owner.season || 1}:${classId}:${elements.join(',')}`;

    function getValidStarterMainPool(classId, immune) {
        const pool = CLASS_STARTER_MAIN_POOLS[classId] || CLASS_STARTER_MAIN_POOLS[FAMILY_TO_CLASS[classId]] || CLASS_STARTER_MAIN_POOLS.warrior;
        const valid = pool.filter(name => w.SKILL_DB[name] && !isPromotedBasicRune(name));
        const usable = valid.filter(name => !immune || w.SKILL_DB[name].ele !== immune);
        return usable.length ? usable : valid;
    }

    function getOrRollStarterSets(owner, classId, offeredElements) {
        if (!owner || !Array.isArray(offeredElements) || !offeredElements.length) return [];
        const family = basicSkills?.familyOf(classId) || (FAMILY_TO_CLASS[classId] && classId);
        if (!family) return [];
        const basics = offeredElements.map(ele => basicSkills.nameOf(family, ele));
        const pool = getValidStarterMainPool(classId, immuneFor(owner));
        if (!pool.length || basics.some(name => !w.SKILL_DB[name])) return [];
        const key = offerKey(owner, classId, offeredElements);
        const offers = owner.starterSetOffers ||= {};
        const cached = offers[key];
        if (Array.isArray(cached) && cached.length === basics.length && cached.every((set, i) =>
            set?.ele === offeredElements[i] && set.basicSkill === basics[i] && pool.includes(set.mainSkill) &&
            (i >= pool.length ? set.mainSkill === cached[i % pool.length]?.mainSkill :
                !cached.slice(0, i).some(other => other?.mainSkill === set.mainSkill)))) return cached;
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        return offers[key] = offeredElements.map((ele, i) => ({ ele, basicSkill: basics[i], mainSkill: pool[i % pool.length] }));
    }

    function skillIcon(name) {
        const path = w.SKILL_GEM_ART_PATHS?.[name];
        return path ? `<img src="${w.escapeHTML(path)}" alt="" draggable="false">` : w.renderSkillGemArt(name, 'basic-skill-icon');
    }
    const elementLabel = ele => w.escapeHTML(w.DAMAGE_ELEMENT_LABELS?.[ele] || ele || '');

    function formatCompactMainSummary(main) {
        const words = { melee: '근접', projectile: '투사체', pierce: '관통', chain: '연쇄',
            aoe: '범위', blast: '범위', cleave: '범위', channeling: '집중', summon: '소환',
            summon_attack: '소환', summon_buff: '소환', dot: '지속', spell: '주문' };
        const keys = new Set([...(main.tags || []), main.grid?.kind, main.grid?.mode, main.targetMode]);
        if (main.dot) keys.add('dot');
        const summary = Object.keys(words).filter(key => keys.has(key)).map(key => words[key]);
        return [...new Set(summary)].slice(0, 3).join(' / ') || '공격';
    }

    let pendingSetSelection = null;
    function bindStarterPicker() {
        const grid = document.getElementById('loop-hero-select-grid');
        if (!grid) return;
        function renderOffers() {
            if (!grid.classList.contains('is-basic-pick')) {
                if (grid.classList.contains('is-starter-set-pick')) grid.classList.remove('is-starter-set-pick');
                delete grid.dataset.starterSetsRendered;
                return;
            }
            const cards = [...grid.querySelectorAll('button[data-basic-element]')];
            if (!cards.length || (grid.dataset.starterSetsRendered && cards.every(card => card.matches('.starter-set-choice')))) return;
            const owner = liveOwner(), firstName = cards[0].querySelector('strong')?.textContent;
            const family = w.BASIC_SKILL_ROWS?.find(row => row.name === firstName || w._t?.(row.name) === firstName)?.family;
            const classId = owner?.selectedClassId || FAMILY_TO_CLASS[family];
            const elements = cards.map(card => card.dataset.basicElement).filter(Boolean);
            const sets = getOrRollStarterSets(owner, classId, elements);
            if (!sets.length) return;
            const rule = w.loopMutation?.of?.(owner.season), esc = w.escapeHTML;
            const label = w.PLAYER_CLASS_DEFS?.[classId]?.label || classId;
            const body = document.getElementById('loop-hero-select-body');
            const mutation = body.querySelector('.loop-hero-mutation');
            document.getElementById('loop-hero-select-title').textContent = '시작 스킬 세트';
            body.textContent = (w._t?.(label) || label) + ' / 스킬 세트 선택';
            if (mutation) body.append(mutation);
            grid.innerHTML = sets.map(({ ele, basicSkill, mainSkill }, idx) => {
                const main = w.SKILL_DB[mainSkill];
                const basicColor = w.getElementColor?.(ele) || '#d9b56c';
                const mainColor = w.getElementColor?.(main.ele) || basicColor;
                const weakBadge = rule?.weak && [ele, main.ele].includes(rule.weak)
                    ? `<span class="starter-set-weak">${elementLabel(rule.weak)} 약점</span>` : '';
                return `<button type="button" class="basic-skill-choice starter-set-choice" style="--basic-ele:${esc(basicColor)};--main-ele:${esc(mainColor)}" data-basic-element="${esc(ele)}" data-starter-main="${esc(mainSkill)}" data-class-id-set="${esc(classId)}">
                    <div class="starter-set-head"><span class="starter-set-index">세트 ${idx + 1}</span>${weakBadge}</div>
                    <div class="starter-set-row is-basic">${skillIcon(basicSkill)}<div><strong>${esc(basicSkill)}</strong><span class="starter-set-meta"><em class="starter-set-tag">기본</em><span class="starter-set-element">${elementLabel(ele)}</span></span></div></div>
                    <div class="starter-set-row is-main">${skillIcon(mainSkill)}<div><strong>${esc(mainSkill)}</strong><span class="starter-set-meta"><em class="starter-set-tag is-main">주요 ${main.mainCooldownMs / 1000}초</em><span class="starter-set-element">${elementLabel(main.ele)}</span></span></div></div>
                    <small class="starter-set-desc">${esc(formatCompactMainSummary(main))}</small></button>`;
            }).join('');
            grid.classList.add('is-starter-set-pick');
            grid.dataset.starterSetsRendered = offerKey(owner, classId, elements);
        }
        document.getElementById('loop-hero-select-overlay')?.addEventListener('click', event => {
            const card = event.target.closest?.('button.starter-set-choice[data-basic-element][data-starter-main]');
            if (card) pendingSetSelection = { classId: card.dataset.classIdSet, ele: card.dataset.basicElement,
                mainSkill: card.dataset.starterMain, at: performance.now() };
        }, true);
        new MutationObserver(renderOffers).observe(grid, { attributes: true, attributeFilter: ['class'], childList: true });
        renderOffers();
    }

    function grantMain(owner, name) {
        if (!name || !w.SKILL_DB[name]) return false;
        owner.skills ??= [];
        owner.gemData ??= {};
        if (!owner.skills.includes(name)) owner.skills.push(name);
        owner.gemData[name] ||= { level: 1, exp: 0 };
        owner.weaponBlockedSkill = '';
        owner.activeSkill = name;
        owner.starterMainSkillGrantedLoop = owner.season || 1;
        w.fitActiveSkillToWeapon?.();
        w.playerStatCache?.invalidate?.();
        resetMainCooldown();
        return true;
    }

    function grantStarterCdrSupports(owner) {
        if (!owner?.heroSelectionInitialized || owner.starterCdrSupportsGrantedLoop === (owner.season || 1)) return;
        owner.supports ??= [];
        owner.supportGemData ??= {};
        for (const name of ['재사용 가속', '연계 가속']) {
            if (!owner.supports.includes(name) && !owner.sealedSupports?.includes(name)) owner.supports.push(name);
            owner.supportGemData[name] ??= { level: 1, exp: 0 };
        }
        owner.starterCdrSupportsGrantedLoop = owner.season || 1;
    }

    if (basicSkills) w.basicSkills = Object.freeze({
        ...basicSkills,
        grant(owner, classId, ele) {
            const offered = owner?.basicSkillOffer?.elements;
            const result = basicSkills.grant(owner, classId, ele);
            grantStarterCdrSupports(owner);
            if (!owner) return result;
            const pick = owner.basicSkillElement || ele;
            const pool = getValidStarterMainPool(classId, immuneFor(owner));
            const pending = pendingSetSelection;
            pendingSetSelection = null;
            let chosenMain;
            if (pending?.classId === classId && pending.ele === pick && performance.now() - pending.at <= 5000 &&
                pool.includes(pending.mainSkill)) chosenMain = pending.mainSkill;
            if (!chosenMain) {
                const prefix = `${owner.season || 1}:${classId}:`;
                const offers = owner.starterSetOffers || {};
                const exact = offered && offers[offerKey(owner, classId, offered)];
                const lists = exact ? [exact] : Object.entries(offers).filter(([key]) => key.startsWith(prefix)).map(([, list]) => list);
                for (const list of lists) {
                    chosenMain = Array.isArray(list) && list.find(set => set?.ele === pick && pool.includes(set.mainSkill))?.mainSkill;
                    if (chosenMain) break;
                }
            }
            owner.starterMainSkill = chosenMain || pool[Math.floor(Math.random() * pool.length)];
            owner.equippedBasicSkill = '';
            grantMain(owner, owner.starterMainSkill);
            return result;
        }
    });

    function ensureStarterMainSkillForLiveSave(owner) {
        grantStarterCdrSupports(owner);
        if (!owner?.heroSelectionInitialized || !isBasicRune(owner.activeSkill)) return false;
        if (owner.activeSkill === '기본 공격' && isMainSkillRune(owner.weaponBlockedSkill, owner)) return false;
        const promoted = [owner.activeSkill, owner.weaponBlockedSkill].find(isPromotedBasicRune);
        // A current starter may be intentionally unequipped. Older saves have only the loop marker.
        if (!promoted && (owner.starterMainSkillUnequippedLoop === (owner.season || 1) ||
            (owner.starterMainSkill && owner.starterMainSkillGrantedLoop === (owner.season || 1)))) return false;
        const pool = getValidStarterMainPool(owner.selectedClassId || stanceOf(), immuneFor(owner));
        if (!pool.length) return false;
        if (promoted) owner.equippedBasicSkill = promoted;
        const main = pool[Math.floor(Math.random() * pool.length)];
        owner.starterMainSkill = main;
        grantMain(owner, main);
        w.queueImportantSave?.({ skipCloudSync: true });
        w.addLog?.('입문 주요 스킬 [' + main + ']을 장착했습니다. 재사용 대기 중에는 기본 스킬을 사용합니다.', 'system');
        return true;
    }

    let inspectedStarterOwner = null;
    function syncSavedLoadout(owner) {
        if (owner?.heroSelectionInitialized && owner !== inspectedStarterOwner && !swapBasicCastLoadout) {
            inspectedStarterOwner = owner;
            return ensureStarterMainSkillForLiveSave(owner);
        }
        grantStarterCdrSupports(owner);
        return false;
    }

    function stackRhythm(owner, prefix, cap, durationMs) {
        const now = w.getCombatTime(), count = prefix + 'Stacks', until = prefix + 'ExpiresAt';
        const stacks = (owner[until] || 0) > now ? Math.max(0, Math.floor(owner[count] || 0)) : 0;
        owner[count] = Math.min(cap, stacks + 1);
        owner[until] = now + durationMs;
    }

    function doubleStrikes(owner, stats, options) {
        const chance = Math.max(0, stats.ds || 0);
        const extraHits = Math.floor(chance / 100) + (Math.random() * 100 < chance % 100 ? 1 : 0);
        for (let chain = 0; chain < extraHits && owner.enemies.length; chain++) {
            const repeat = { ...options, repeatChannelCast: true };
            if (w.hasKeystone('bd4')) repeat.forcedCrit = true;
            w.performPlayerAttack(stats, repeat);
            if (w.hasKeystone('g2')) stackRhythm(owner, 'gladiatorFlurry', 12, 3000);
            if (w.hasKeystone('w2')) stackRhythm(owner, 'warriorRhythmDouble', 5, 2000);
        }
    }

    const pulseTimers = new WeakMap();
    function flash(element, className, duration) {
        if (!element?.isConnected) return;
        let timers = pulseTimers.get(element);
        if (!timers) pulseTimers.set(element, timers = new Map());
        clearTimeout(timers.get(className));
        if (element.classList.contains(className)) {
            element.classList.remove(className);
            void element.offsetWidth;
        }
        element.classList.add(className);
        timers.set(className, setTimeout(() => {
            element.classList.remove(className);
            timers.delete(className);
        }, duration));
    }

    const punchNotes = {
        heavy: [150, 42, 0.095, 0.20], main: [130, 38, 0.075, 0.14],
        crit: [130, 38, 0.075, 0.11], ready: [660, 880, 0.090, 0.06]
    };
    const crunchBuffers = new WeakMap();
    function connectTransient(ctx, source, peak, duration, filter) {
        const amp = ctx.createGain(), start = ctx.currentTime, end = start + duration;
        amp.gain.setValueAtTime(0.0001, start);
        amp.gain.linearRampToValueAtTime(Math.max(0.0001, peak), start + 0.004);
        amp.gain.exponentialRampToValueAtTime(0.0001, end);
        if (filter) source.connect(filter).connect(amp);
        else source.connect(amp);
        amp.connect(ctx.destination);
        source.onended = () => { source.disconnect(); filter?.disconnect(); amp.disconnect(); };
        source.start(start);
        source.stop(end);
    }

    let lastImpactSound = -Infinity, lastReadySound = -Infinity;
    function playImpactPunch(kind, crit = false) {
        const owner = liveOwner(), settings = owner?.settings;
        const volume = Math.min(1, (settings?.soundVolume ?? 100) / 100);
        if (!owner || settings?.uiSounds === false || !(volume > 0) || document.hidden ||
            owner.isBackgroundCalculation || (w.navigator?.userActivation && !w.navigator.userActivation.hasBeenActive)) return;
        const now = performance.now(), ready = kind === 'ready', heavy = kind === 'heavy';
        if (ready ? now - lastReadySound < 450 : now - lastImpactSound < 260) return;
        const ctx = w.playUiFeedbackSound?.context?.();
        if (ctx?.state !== 'running') return;
        if (ready) lastReadySound = now;
        else lastImpactSound = now;
        const [from, to, duration, gain] = punchNotes[kind], start = ctx.currentTime;
        const bass = ctx.createOscillator();
        bass.frequency.setValueAtTime(from, start);
        if (ready) bass.frequency.setValueAtTime(to, start + duration / 2);
        else bass.frequency.exponentialRampToValueAtTime(to, start + duration);
        connectTransient(ctx, bass, gain * volume, duration);
        if (ready) return;
        let buffer = crunchBuffers.get(ctx);
        if (!buffer) {
            buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.08), ctx.sampleRate);
            const samples = buffer.getChannelData(0);
            for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
            crunchBuffers.set(ctx, buffer);
        }
        const crunch = ctx.createBufferSource(), band = ctx.createBiquadFilter();
        crunch.buffer = buffer;
        band.type = 'bandpass';
        band.frequency.value = heavy ? 1750 : 2250;
        band.Q.value = 1.4;
        connectTransient(ctx, crunch, 0.16 * volume, heavy ? 0.045 : 0.032, band);
        if (heavy || crit) {
            const ping = ctx.createOscillator();
            ping.frequency.setValueAtTime(980, start);
            ping.frequency.exponentialRampToValueAtTime(1480, start + 0.055);
            connectTransient(ctx, ping, 0.045 * volume, 0.055);
        }
    }

    const origAddBattleFx = w.addBattleFx;
    if (origAddBattleFx) w.addBattleFx = function (type, data) {
        if (type !== 'hit' || !data || data.dot || !(Number(data.damage) > 0)) return origAddBattleFx.call(this, type, data);
        const owner = liveOwner(), payload = { ...data };
        if (isMainSkillRune(payload.skillName, owner)) {
            const heavy = payload.splitImpact === 'main-heavy' || w.SKILL_DB[payload.skillName].mainCooldownMs >= 7500;
            payload.splitImpact = heavy ? 'main-heavy' : 'main';
            if (payload.impactTier !== 'annihilate') payload.impactTier = payload.crit && heavy ? 'annihilate' : 'heavy';
            state.stats.impactElevatedHits++;
        }
        const result = origAddBattleFx.call(this, type, payload);
        const main = payload.splitImpact === 'main' || payload.splitImpact === 'main-heavy';
        const heavy = payload.splitImpact === 'main-heavy' || payload.impactTier === 'annihilate';
        if (document.hidden || owner?.isBackgroundCalculation || w.battleFxSuppressed) return result;
        if (main || payload.crit || heavy) playImpactPunch(heavy ? 'heavy' : main ? 'main' : 'crit', !!payload.crit);
        return result;
    };

    const damageFont = "'Galmuri11', 'Galmuri14', sans-serif";
    const cueFont = "'Galmuri11', 'Galmuri14', sans-serif";
    const damageStyles = {
        cue: { layer: 1, weight: '800', size: 14.5, stroke: 3.6, colors: ['#e4e9ef', '#b6bfc9'], peak: 1.10, settle: 1 },
        incoming: { layer: 1, weight: '700', size: 15, stroke: 3, colors: ['#ff9c9c', '#ff4b4b', '#c92228'] },
        dot: { layer: 0, weight: '600', size: 12.5, stroke: 2.4 },
        normal: { layer: 1, weight: '700', size: 15.5, stroke: 3, colors: ['#ffffff', '#e6dfd3'], peak: 1.18, settle: 1 },
        crit: { layer: 2, weight: 'italic 800', size: 20, stroke: 3.6, colors: ['#fffde6', '#ffd65c', '#f08e24'], peak: 1.44, settle: 1.04 },
        heavy: { layer: 3, weight: '800', size: 22, stroke: 4, peak: 1.52, settle: 1.06 },
        annihilate: { layer: 4, weight: 'italic 900', size: 26, stroke: 4.5, colors: ['#ffffff', '#ffe678', '#ff8030'], peak: 1.66, settle: 1.08 }
    };
    const dotTints = { fire: '#ffb07a', cold: '#8be8ff', light: '#ffe97d', chaos: '#d79cff', phys: '#dcd6cc' };
    const unitInterval = value => Math.min(1, Math.max(0, value));
    const labelSizeCache = new Map();
    document.fonts?.addEventListener('loadingdone', () => labelSizeCache.clear());
    function measureLabel(ctx, font, label) {
        const key = font + '|' + label;
        if (!labelSizeCache.has(key)) {
            ctx.font = font;
            const m = ctx.measureText(label);
            if (labelSizeCache.size >= 512) labelSizeCache.clear();
            labelSizeCache.set(key, Math.ceil(Math.max(m.width, m.actualBoundingBoxRight || 0) + Math.max(0, m.actualBoundingBoxLeft || 0)));
        }
        return labelSizeCache.get(key);
    }

    const koreanUnits = [[1e12, '조'], [1e8, '억'], [1e4, '만']];
    const englishUnits = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
    function damageLabel(text, format) {
        if (text.miss || text.bodyCue) return String(w._t?.(String(text.value)) || text.value);
        const cached = text.labelCache;
        if (cached && cached.value === text.value && cached.format === format) return cached.label;
        let value = Math.max(0, Math.floor(Number(text.value) || 0)), digits;
        if (format === 'korean') {
            digits = '';
            for (const [unit, name] of koreanUnits) {
                if (value < unit) continue;
                digits += Math.floor(value / unit) + name;
                value %= unit;
            }
            if (value || !digits) digits += value;
        } else if (format === 'english' || format === 'korean_short') {
            const unit = (format === 'english' ? englishUnits : koreanUnits).find(([size]) => value >= size);
            const precision = format === 'english' ? 1000 : 10;
            digits = unit ? Math.floor(value / unit[0] * precision) / precision + unit[1] : String(value);
        } else digits = format === 'comma' ? value.toLocaleString() : (w.formatNumberKR?.(value) ?? String(text.value));
        const label = (text.enemyHit && !text.deflected ? '-' : '') + digits;
        text.labelCache = { value: text.value, format, label };
        return label;
    }

    function damageStyleOf(text) {
        if (text.bodyCue || text.miss) return damageStyles.cue;
        if (text.enemyHit) return damageStyles.incoming;
        if (text.dot) return damageStyles.dot;
        return damageStyles[text.impactTier === 'annihilate' ? 'annihilate' : text.impactTier === 'heavy' ? 'heavy' : text.crit ? 'crit' : 'normal'];
    }

    function endingAlpha(text, wallNow) {
        return text.finishAt ? unitInterval((text.finishAt - wallNow) / 170) : 1;
    }

    function isDefenseCue(text, label) {
        return text.miss || /회피|막아|막음|방어|빗나|무효|흘림|evade|dodge|block|miss|deflect/i.test(label);
    }

    function initDamageFan(text, index, list, now, wallNow) {
        // Spawn order breaks ties when a whole volley arrives on the same combat tick.
        let count = 0;
        for (let i = 0; i < list.length; i++) {
            const peer = list[i], age = text.start - peer.start;
            if (age < 0 || age > 280 || (age === 0 && i >= index)) continue;
            if (now - peer.start >= peer.duration || !endingAlpha(peer, wallNow)) continue;
            if (Math.hypot(text.x - peer.x, text.y - peer.y) <= 34) count++;
        }
        const slotIdx = count % 5;
        text.__fanX = [0, -11, 11, -19, 19][slotIdx];
        text.__staggerY = [0, -10, -6, -16, -12][slotIdx];
        text.__driftX = text.__fanX * 0.18;
        text.__naturalInit = true;
    }

    function makeDamageRow(ctx, text, index, list, now, wallNow, bounds, reduced, format) {
        const elapsed = now - Number(text.start);
        if (!Number.isFinite(elapsed) || elapsed < 0 || !(text.duration > 0) || elapsed > text.duration ||
            !Number.isFinite(text.x) || !Number.isFinite(text.y)) return null;
        const t = elapsed / text.duration, style = damageStyleOf(text);
        const alpha = endingAlpha(text, wallNow) * unitInterval((1 - t) / 0.28);
        if (!alpha) return null;
        if (text.__naturalInit !== true) initDamageFan(text, index, list, now, wallNow);
        let size = style.size, weight = style.weight;
        if (style === damageStyles.incoming && text.crit) size = 17;
        if (style === damageStyles.heavy && text.crit) { size = 23; weight = 'italic 800'; }
        if (style === damageStyles.annihilate && bounds) size = 23;
        const font = weight + ' ' + size + 'px ' + (style === damageStyles.cue ? cueFont : damageFont);
        const label = damageLabel(text, format);
        const width = measureLabel(ctx, font, label);
        const count = !text.miss && !text.bodyCue && text.hitCount > 1 ? Math.floor(text.hitCount) + '타' : '';
        const spark = style === damageStyles.crit;
        const extra = [spark && '✦', count].filter(Boolean).join(' ');
        const tagFont = '700 10px ' + damageFont;
        const contentWidth = width + (extra ? 5 + measureLabel(ctx, tagFont, extra) : 0);
        let scale = 1;
        if (!reduced && style.peak) {
            const spring = (1 - unitInterval(t / 0.13)) ** 2;
            scale = 1 + (style.settle - 1) * (1 - unitInterval(t / 0.32)) + (style.peak - style.settle) * spring;
        }
        const rise = text.miss || text.bodyCue ? 20 : text.dot ? 22 : style === damageStyles.annihilate ? 38
            : style === damageStyles.heavy || style === damageStyles.crit ? 32 : 26;
        const ease = 1 - (1 - t) ** 2.4;
        const x = text.x + text.__fanX + text.__driftX * ease;
        const y = text.y + text.__staggerY - (text.finishAt ? 0 : rise * ease);
        return { text, t, style, size, font, label, width, tagFont, extra, contentWidth, alpha, scale, x, y };
    }

    function placeDamageRow(row, viewport) {
        const pad = row.style.stroke / 2 + 3;
        const labelWidth = row.contentWidth + pad * 2, labelHeight = row.size * 1.25 + pad * 2;
        const scale = Math.min(row.scale, (viewport.right - viewport.left) / labelWidth,
            (viewport.bottom - viewport.top) / labelHeight);
        if (!(scale > 0)) return false;
        const width = labelWidth * scale, height = labelHeight * scale;
        const left = Math.max(viewport.left, Math.min(row.x - width / 2, viewport.right - width));
        const top = Math.max(viewport.top, Math.min(row.y - (row.size + pad) * scale, viewport.bottom - height));
        row.scale = scale;
        row.x = left + pad * scale;
        row.y = top + (row.size + pad) * scale;
        if (Math.abs(scale - 1) < 0.02) {
            row.x = Math.round(row.x);
            row.y = Math.round(row.y);
        }
        return true;
    }

    function paintDamageRow(ctx, row, reduced) {
        const { text, style, size, t, width } = row;
        const heavy = style === damageStyles.heavy, slam = style === damageStyles.annihilate;
        let colors = style.colors;
        if (heavy) colors = ['#fffdef', text.elementColor || '#ffb84d'];
        if (style === damageStyles.dot) colors = [dotTints[text.dotType] || dotTints.phys];
        const cue = style === damageStyles.cue;
        if (cue) colors = isDefenseCue(text, row.label) ? ['#e3e8ee', '#b5bec8'] : [text.color || '#ffe4a8'];
        ctx.save();
        ctx.translate(row.x, row.y);
        ctx.scale(row.scale, row.scale);
        ctx.globalAlpha = row.alpha;
        if (slam && !reduced && t < 0.28) {
            const slash = ctx.createLinearGradient(0, 0, width || 1, 0);
            slash.addColorStop(0, 'transparent');
            slash.addColorStop(0.5, '#ffde83');
            slash.addColorStop(1, 'transparent');
            ctx.globalAlpha *= (1 - t / 0.28) * 0.65;
            ctx.fillStyle = slash;
            ctx.beginPath();
            ctx.moveTo(-2, -size * 0.2);
            ctx.lineTo(width * 0.54, -size * 0.46);
            ctx.lineTo(width + 2, -size * 0.54);
            ctx.lineTo(width * 0.46, -size * 0.28);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = row.alpha;
        }
        ctx.font = row.font;
        ctx.lineWidth = style.stroke;
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.strokeStyle = style === damageStyles.incoming ? 'rgba(8, 4, 6, 0.94)' : 'rgba(10, 12, 18, 0.94)';
        if (cue) {
            ctx.strokeStyle = 'rgba(5, 6, 9, 0.98)';
            ctx.lineWidth = 3.8;
            ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = ctx.shadowBlur = 1.5;
        } else if (!reduced && (heavy || slam || style === damageStyles.crit || style === damageStyles.normal)) {
            ctx.shadowColor = heavy ? colors[1] : style === damageStyles.normal ? '#16161b' : '#ffbf51';
            ctx.shadowBlur = heavy || slam ? 4 : style === damageStyles.crit ? 3 : 0;
            ctx.shadowOffsetY = style === damageStyles.normal ? 1 : 0;
        }
        ctx.strokeText(row.label, 0, 0);
        ctx.shadowBlur = ctx.shadowOffsetY = 0;
        ctx.shadowColor = 'transparent';
        if (colors.length > 1) {
            const gradient = ctx.createLinearGradient(0, -size * 0.8, 0, 1);
            colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
            ctx.fillStyle = gradient;
        } else ctx.fillStyle = colors[0];
        ctx.fillText(row.label, 0, 0);
        if (row.extra) {
            ctx.font = row.tagFont;
            ctx.lineWidth = 2.4;
            ctx.strokeText(row.extra, width + 5, -2);
            ctx.fillStyle = style === damageStyles.crit ? '#ffe58c' : '#f4ead7';
            ctx.fillText(row.extra, width + 5, -2);
        }
        ctx.restore();
    }

    w.drawDamageTexts = function (ctx, now, protectedBoxes = [], bounds = null) {
        const scene = w.battleVisualState, list = scene?.damageTexts || [];
        if (!list.length) return;
        const reduced = bounds?.reduced || w.uiDisplay?.reducedEffects?.();
        ctx.save();
        try {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            const format = liveOwner()?.settings?.damageNumberFormat;
            const wallNow = scene.lastWallNow || performance.now();
            const rows = list.map((text, index) => makeDamageRow(ctx, text, index, list, now, wallNow, bounds, reduced, format)).filter(Boolean);
            rows.sort((a, b) => a.style.layer - b.style.layer ||
                (a.text.readabilityUpdatedAt ?? a.text.start) - (b.text.readabilityUpdatedAt ?? b.text.start));
            const matrix = ctx.getTransform(), { a, d, e, f } = matrix;
            const viewport = { left: (bounds?.left ?? -e / a) + 3, right: (bounds?.right ?? (ctx.canvas.width - e) / a) - 3,
                top: (bounds?.top ?? -f / d) + 3, bottom: (bounds?.bottom ?? (ctx.canvas.height - f) / d) - 3 };
            for (const row of rows) {
                if (placeDamageRow(row, viewport)) paintDamageRow(ctx, row, reduced);
            }
        } finally {
            ctx.restore();
        }
    };

    const origFeedbackProfile = w.getBattleFeedbackProfile;
    if (origFeedbackProfile) w.getBattleFeedbackProfile = function (fx) {
        const profile = origFeedbackProfile.call(this, fx);
        if (w.uiDisplay?.reducedEffects?.() || liveOwner()?.settings?.hitEmphasis === 'mild') return profile;
        switch (fx?.splitImpact) {
            case 'main-heavy': return { hitStopMs: fx.crit ? 66 : 52, shake: fx.crit ? 8.2 : 6.5, duration: 255 };
            case 'main': return { hitStopMs: fx.crit ? 50 : 36, shake: fx.crit ? 6.4 : 5.0, duration: 215 };
            default: return profile;
        }
    };

    function castMain(owner, stats, now, channelLocked, isChannel, tactics) {
        const name = owner.activeSkill, cd = getMainSkillCooldownInfo(name, stats, owner);
        if (!channelLocked) {
            const hold = isChannel ? (w.getCombatChannelCycleMs?.(stats.aspd) || 0) : 0;
            state.mainCooldownTotalMs = Math.max(250, cd.effectiveMs + hold);
            state.mainCooldownUntil = now + state.mainCooldownTotalMs;
            state.mainLastCastAt = now;
        }
        if (!owner.isBackgroundCalculation && !document.hidden && !w.uiDisplay?.reducedEffects?.()) {
            flash(hud?.main, 'just-cast', 180);
            if (owner.settings?.cameraShake !== false) {
                const stage = document.querySelector('.battle-canvas-box, #battle-canvas-wrap, #battlefield-wrap');
                stage?.style.setProperty('--impact-color', w.getElementColor?.(w.SKILL_DB[name]?.ele) || '#f3c66a');
                flash(stage, 'split-stage-impact', 180);
            }
        }
        w.performPlayerAttack(stats);
        tactics.recoverUntil = Math.max(tactics.recoverUntil || 0, now + w.getPlayerAttackRecoveryMs(stats.aspd));
        doubleStrikes(owner, stats);
        owner.lastLoopMainSkill = name;
        state.stats.mainCasts++;
    }

    let basicCastRefundPct = null;
    let swapBasicCastLoadout = null;
    function castBasic(owner, name, stats, mainStats, now, tactics) {
        state.basicLastCastAt = now;
        const cut = getEquippedBasicCooldownCutMs(owner, mainStats);
        basicCastRefundPct = getEquippedKillCooldownRefundPct(owner, mainStats);
        try {
            withBasicSkill(owner, name, swapLoadout => {
                swapBasicCastLoadout = swapLoadout;
                const options = { skillName: name, attackDamageMultiplier: getBasicDamageMul(owner, name) };
                w.performPlayerAttack(stats, options);
                tactics.recoverUntil = Math.max(tactics.recoverUntil || 0, now + w.getPlayerAttackRecoveryMs(stats.aspd));
                doubleStrikes(owner, stats, options);
            });
        } finally {
            swapBasicCastLoadout = null;
            basicCastRefundPct = null;
        }
        if (cut > 0 && state.mainCooldownUntil > now) state.mainCooldownUntil = Math.max(now, state.mainCooldownUntil - cut);
        state.stats.basicCasts++;
    }

    const origRunFightTick = w.runFightTick;
    w.runFightTick = function (pStats, hazardEvasion, walkedMs) {
        const owner = liveOwner();
        syncRoomAndClock(owner, w.getCombatTime());
        const granted = ensureStarterMainSkillForLiveSave(owner);
        const hasMain = isMainSkillRune(owner?.activeSkill, owner);
        if (!owner || (!hasMain && !isBasicRune(owner.activeSkill)) ||
            (hasMain && typeof w.canUseSkillWithCurrentEquipment === 'function' && !w.canUseSkillWithCurrentEquipment(owner.activeSkill))) {
            return origRunFightTick.call(this, pStats, hazardEvasion, walkedMs);
        }
        // On the migration tick the cycle already calculated pStats for the former basic rune.
        if (granted) pStats = w.getPlayerStats(false);
        w.tickEnemyDotEffects(pStats, 0.1);
        w.tickEnemyAilments(pStats, 0.1);
        const now = w.getCombatTime(), gate = w.getCombatChannelGate(pStats, now);
        const { combat, session } = w.GameModules.state;
        const tactics = combat.combatTacticsRuntime;
        const delay = Math.max(0, Number(tactics.attackDelayUntil) || 0);
        const castBlocked = now < (delay > now + 5000 ? now + 500 : delay) || !!hazardEvasion.avoiding;
        const isChannel = Array.isArray(pStats.sSkill?.tags) && pStats.sSkill.tags.includes('channeling');
        const channelLocked = hasMain && isChannel && gate.locked;
        const mainReady = hasMain && (now >= state.mainCooldownUntil || channelLocked);
        const basicName = resolveBasicAttackSkill(owner), paired = basicByCombinedStats.get(pStats);
        const basicStats = paired?.name === basicName ? paired.basicStats : getBasicAttackStats(owner, basicName, pStats);
        const holdPosition = w.actExplorationProgress.holdPosition(hazardEvasion.holdPosition);
        const engageOpts = { holdPosition, avoidCells: hazardEvasion.avoidCells };
        expireManualRequests(now);
        const autoMain = isAutoMain(owner), autoBasic = isAutoBasic(owner);
        const manualMainPending = !autoMain && state.manualMainQueued && now <= state.manualMainUntil;
        const manualBasicPending = !autoBasic && state.manualBasicQueued && now <= state.manualBasicUntil;
        const wantMain = channelLocked || (mainReady && (autoMain || manualMainPending));
        const wantBasic = autoBasic || manualBasicPending;
        const mainTargets = wantMain ? w.getSkillTargets(pStats) || [] : [];
        const basicTargets = () => withBasicSkill(owner, basicName, () => w.getSkillTargets(basicStats) || []);
        const basicInReach = wantBasic && basicTargets().length > 0;
        const mainRange = w.getSkillGridProfile?.(owner.activeSkill, pStats.sSkill)?.range || 1;
        const basicRange = w.getSkillGridProfile?.(basicName, basicStats.sSkill)?.range || 1;
        let inSkillRange = false, mode = 'basic';
        if (!hazardEvasion.avoiding) {
            if (hasMain && gate.locked) {
                mode = 'main';
                inSkillRange = !!gate.hasTargets;
            } else if (wantMain && (mainTargets.length || !wantBasic || !basicInReach || mainRange < basicRange)) {
                mode = 'main';
                inSkillRange = !!w.updatePlayerGridEngagement(pStats, engageOpts);
            } else if (wantBasic) {
                inSkillRange = !!withBasicSkill(owner, basicName, () => w.updatePlayerGridEngagement(basicStats, engageOpts));
            } else {
                w.updatePlayerGridEngagement(pStats, engageOpts);
            }
        }
        const activeAspd = Math.max(0.2, Number(mode === 'main' ? pStats.aspd : basicStats.aspd) || 1);
        if (!castBlocked) session.pTimer += 0.1 * activeAspd * w.getWalkingChargeScale(pStats, walkedMs);
        if (!inSkillRange) session.pTimer = Math.min(session.pTimer, 1);
        function executeMain() {
            castMain(owner, pStats, now, channelLocked, isChannel, tactics);
            if (manualMainPending && state.manualMainQueued) {
                clearManualMain();
                state.stats.manualMainCasts++;
            }
        }
        function executeBasic() {
            castBasic(owner, basicName, basicStats, pStats, now, tactics);
            if (manualBasicPending && state.manualBasicQueued) {
                clearManualBasic();
                state.stats.manualBasicCasts++;
            }
        }
        if (!castBlocked && manualMainPending && mainReady && owner.enemies.length && (w.getSkillTargets(pStats) || []).length) {
            executeMain();
            session.pTimer = Math.min(session.pTimer, 0.25);
        }
        if (!castBlocked && manualBasicPending && owner.enemies.length && basicTargets().length) {
            executeBasic();
            session.pTimer = Math.min(session.pTimer, 0.25);
        }
        while (!castBlocked && inSkillRange && session.pTimer >= 1 && owner.enemies.length) {
            if (!wantMain && !wantBasic) {
                session.pTimer = Math.min(session.pTimer, 1);
                break;
            }
            const canMainNow = hasMain && (channelLocked || (now >= state.mainCooldownUntil && (autoMain || state.manualMainQueued))) &&
                (w.getSkillTargets(pStats) || []).length > 0;
            if (canMainNow) executeMain();
            else if ((autoBasic || state.manualBasicQueued) && basicTargets().length) executeBasic();
            else {
                session.pTimer = Math.min(session.pTimer, 1);
                break;
            }
            session.pTimer -= 1;
        }
        w.mobilitySkill.cast({ blocked: castBlocked, inRange: inSkillRange,
            auto: !w.actExplorationProgress.holdPosition(hazardEvasion.holdPosition || hazardEvasion.warning), stats: pStats });
        w.runSummonAttackTick(pStats);
        w.performMonsterAttacks(pStats);
    };

    const handleDeath = w.handleEnemyDeath;
    let settlingKills = false;
    if (handleDeath) w.handleEnemyDeath = function (enemy, pStats, ...rest) {
        const owner = liveOwner();
        const pct = basicCastRefundPct ?? getEquippedKillCooldownRefundPct(owner, pStats);
        if (!owner || settlingKills) return handleDeath.call(this, enemy, pStats, ...rest);
        // XP, loot, loadout changes and saves during a kill belong to the equipped runes.
        const swap = swapBasicCastLoadout;
        const before = owner.loopKills || 0;
        settlingKills = true;
        swap?.();
        try {
            const result = handleDeath.call(this, enemy, pStats, ...rest);
            const now = w.getCombatTime();
            const kills = (owner.loopKills || 0) - before;
            if (pct && kills > 0 && state.mainCooldownUntil > now && owner === state.ownerRef && owner === liveOwner()) {
                state.mainCooldownUntil = now + (state.mainCooldownUntil - now) * (1 - pct / 100) ** kills;
            }
            return result;
        } finally {
            swap?.();
            settlingKills = false;
        }
    };

    const labels = { basic: '기본 스킬', primary: '주요 스킬', mobility: '이동 스킬', summon: '소환수' };
    // Native board, slot dialogs and tooltip templates share these translated role labels.
    const translate = w._t;
    if (translate) w._t = function (...args) {
        const value = translate.apply(this, args);
        return typeof value === 'string' && (args[0] === '적용: {roles}' || /주 공격|주 스킬|평타/.test(args[0]))
            ? value.replace(/주 공격|주 스킬/g, labels.primary).replaceAll('평타', labels.basic) : value;
    };
    const selection = w.gemSelectionUi;
    if (selection?.indicators) w.gemSelectionUi = Object.freeze({ ...selection, indicators(...args) {
        return selection.indicators(...args).replaceAll('</i>주</span>', '</i>주요 스킬</span>')
            .replaceAll('</i>이</span>', '</i>이동</span>');
    } });
    const cooldownText = cd => `⏱ ${(cd.baseMs / 1000).toFixed(1)}초 (현재 ${(cd.effectiveMs / 1000).toFixed(1)}초)`;

    function setLine(parent, className, message, tag = 'span') {
        let line = parent.querySelector('.' + className);
        if (!message) { line?.remove(); return; }
        if (!line) {
            line = document.createElement(tag);
            line.className = className;
            parent.append(line);
        }
        if (line.textContent !== message) line.textContent = message;
    }

    const showGemTooltip = w.showGemTooltip;
    if (showGemTooltip) w.showGemTooltip = function (event, kind, name, ...rest) {
        const result = showGemTooltip.call(this, event, kind, name, ...rest);
        const anchor = event?.target?.closest?.('#tab-skills') || event?.currentTarget?.closest?.('#tab-skills') || rest[0]?.closest?.('#tab-skills');
        if (!anchor) return result;
        const tip = rest[0] || document.getElementById('info-tooltip');
        if (!tip) return result;
        const owner = liveOwner(), main = kind === 'active' && isMainSkillRune(name, owner);
        const basic = kind === 'active' && isBasicRune(name) ? (owner?.gemData?.[name] || {}) : null;
        const stats = (main || basic) && w.getPlayerStats(false);
        const cd = main && getMainSkillCooldownInfo(name, stats, owner);
        setLine(tip, 'split-cd-tooltip-line', main ? '주요 스킬 / ' + cooldownText(cd) :
            basic ? `기본 스킬 / Lv.${basic?.level || 1} / 피해 배율 ${Math.round(getBasicDamageMul(owner, name) * 100)}% / 재사용 대기시간 없음` : '', 'div');
        setLine(tip, 'split-aftershock-line', main && name === '강타' && '여진은 대상에 인접한 적 1명에게도 적중합니다.', 'div');
        setLine(tip, 'split-basic-support-note', basic && '능력치 보조 룬 자동 적용 / 쿨타임 보조 룬은 주요 스킬 전용', 'div');
        const dps = stats?.splitDpsBreakdown;
        setLine(tip, 'split-dps-tooltip-line', dps && `장착 중 실전 DPS ${stats.dps.toLocaleString()}\n기본 스킬 ${dps.basicDps.toLocaleString()} / 주요 스킬 ${dps.mainDps.toLocaleString()}`, 'div');
        return result;
    };

    function equipBasicSkill(owner, name) {
        if (!owner || !isBasicRune(name) || (w.assertBuildEditable && !w.assertBuildEditable())) return false;
        const stance = stanceOf();
        if (!canUseBasicWithStance(name, stance, owner)) {
            const allowed = w.SKILL_RUNE_WEAPONS?.[w.SKILL_RUNE_FAMILY?.[name]] || [];
            const required = allowed.map(stance => w.SKILL_RUNE_STANCE_LABELS?.[stance] || stance).join(', ');
            w.showGameToast?.(`[${name}] 장착에 필요한 무기: ${required}`, { tone: 'info' });
            return false;
        }
        if (name !== '기본 공격' && name !== defaultWeaponBasicSkill(owner, stance) && !owner.skills?.includes(name)) return false;
        owner.gemData ||= {};
        owner.gemData[name] ||= { level: 1, exp: 0 };
        owner.equippedBasicSkill = name;
        w.playerStatCache?.invalidate?.();
        syncSkillsTabSplitUi();
        syncSplitSkillHud();
        w.queueImportantSave?.({ skipCloudSync: true });
        w.showGameToast?.(`[${w._t?.(name) || name}]을(를) 기본 스킬로 장착했습니다.`, { tone: 'info' });
        return true;
    }

    function openBasicPicker() {
        const owner = liveOwner();
        if (!owner || document.getElementById('split-basic-picker-overlay')) return;
        w.hideInfoTooltip?.();
        const dialog = document.createElement('dialog'), esc = w.escapeHTML;
        const current = resolveBasicAttackSkill(owner);
        dialog.id = 'split-basic-picker-overlay';
        dialog.setAttribute('aria-labelledby', 'split-basic-picker-title');
        const rows = getOwnedUsableBasicSkills(owner).map(name => {
            const def = w.SKILL_DB[name] || {}, active = name === current;
            return `<button type="button" class="split-basic-option" data-basic-name="${esc(name)}" aria-pressed="${active}">
                ${skillIcon(name)}<span class="split-basic-copy"><strong>${esc(name)}</strong>
                <span class="split-basic-meta">Lv.${Number(owner.gemData?.[name]?.level) || 1} <span>${elementLabel(def.ele || 'phys')}</span></span>
                <small>${esc(def.desc || '')}</small></span>${active ? '<span class="split-equipped-pill">장착 중</span>' : ''}</button>`;
        });
        dialog.innerHTML = `<header><h2 id="split-basic-picker-title">기본 스킬 선택</h2><button type="button" data-close>닫기</button></header>
            <p class="split-basic-picker-note">장착한 능력치 보조 룬 효과가 기본 스킬에도 함께 적용됩니다. (쿨타임 보조 룬은 주요 스킬 전용)</p>
            <div class="split-basic-options">${rows.join('')}</div>`;
        dialog.addEventListener('close', () => {
            dialog.remove();
            document.querySelector('#ui-skill-board .skill-board-basic-tile')?.focus({ preventScroll: true });
        }, { once: true });
        dialog.addEventListener('click', event => {
            const row = event.target.closest('[data-basic-name]');
            if (row && liveOwner() === owner) {
                if (equipBasicSkill(owner, row.dataset.basicName)) dialog.close();
            } else if (event.target === dialog || event.target.closest('[data-close]') || liveOwner() !== owner) dialog.close();
        });
        document.body.append(dialog);
        dialog.showModal();
    }

    let attackRoleFilter = 'all';
    const runeLibrary = document.getElementById('rune-library');
    let roleObserver, syncingRoles = false;

    function createRoleFilter(list) {
        const bar = document.createElement('div');
        bar.id = 'split-attack-role-filter';
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', '스킬 역할 필터');
        for (const [role, label] of Object.entries({ all: '전체', main: '주요 스킬', basic: '기본 스킬' })) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.roleFilter = role;
            button.append(label + ' ', document.createElement('b'));
            button.addEventListener('click', () => {
                attackRoleFilter = role;
                syncAttackRoleFilter();
            });
            bar.append(button);
        }
        list.before(bar);
        return bar;
    }

    function syncAttackRoleFilter() {
        const list = document.getElementById('ui-skills-list');
        if (!list || !runeLibrary || syncingRoles) return;
        syncingRoles = true;
        try {
            const bar = document.getElementById('split-attack-role-filter') || createRoleFilter(list);
            const cards = list.querySelectorAll('article[data-attack-rune], article.sealed-gem-card');
            const tab = runeLibrary.querySelector('#ui-skill-picker-tabs [data-picker-kind]:is([aria-selected="true"], .is-active, .active)');
            const kind = tab?.dataset.pickerKind;
            const show = !list.hidden && (kind ? kind === 'active' || kind === 'attack' : cards.length > 0);
            if (bar.hidden === show) bar.hidden = !show;
            const counts = { all: cards.length, main: 0, basic: 0 };
            for (const card of cards) {
                const name = card.dataset.attackRune || card.querySelector('[data-tile-unseal]')?.dataset.gemName;
                const role = isBasicRune(name) ? 'basic' : 'main';
                counts[role]++;
                const hide = show && attackRoleFilter !== 'all' && role !== attackRoleFilter;
                if (card.classList.contains('split-role-hidden') !== hide) card.classList.toggle('split-role-hidden', hide);
            }
            for (const button of bar.children) {
                const role = button.dataset.roleFilter, count = String(counts[role]), active = String(role === attackRoleFilter);
                if (button.lastElementChild.textContent !== count) button.lastElementChild.textContent = count;
                if (button.getAttribute('aria-pressed') !== active) button.setAttribute('aria-pressed', active);
            }
        } finally {
            roleObserver?.takeRecords?.();
            syncingRoles = false;
        }
    }
    if (runeLibrary) {
        roleObserver = new MutationObserver(syncAttackRoleFilter);
        roleObserver.observe(runeLibrary, { childList: true, subtree: true, attributes: true,
            attributeFilter: ['class', 'hidden', 'aria-selected', 'data-attack-rune', 'data-gem-name'] });
        syncAttackRoleFilter();
    }

    function syncSkillsTabSplitUi(stats) {
        syncAttackRoleFilter();
        const owner = liveOwner(), board = document.getElementById('ui-skill-board');
        if (!owner || !board) return;
        if (syncSavedLoadout(owner)) stats = null;
        const head = board.querySelector('.skill-board-head');
        if (!head) return;
        stats ??= w.getPlayerStats(false);
        const main = isMainSkillRune(owner.activeSkill, owner);
        const heading = head.querySelector(':scope > span');
        if (heading && heading.textContent !== labels.primary) heading.textContent = labels.primary;
        const equipped = head.querySelector(':scope > b');
        const mainName = main ? (w._t?.(owner.activeSkill) || owner.activeSkill) : '미장착';
        if (equipped && equipped.textContent !== mainName) equipped.textContent = mainName;
        const core = board.querySelector('.skill-board-core');
        if (core) {
            const aria = labels.primary + ', ' + mainName + ', 바꿀 룬 고르기';
            if (core.getAttribute('aria-label') !== aria) core.setAttribute('aria-label', aria);
        }
        setLine(head, 'skill-board-cd-pill', main && cooldownText(getMainSkillCooldownInfo(owner.activeSkill, stats, owner)));
        let remove = head.querySelector('.split-unequip-main');
        if (!main) remove?.remove();
        else if (!remove) {
            remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'split-unequip-main';
            remove.textContent = '해제';
            remove.setAttribute('aria-label', '주요 스킬 장착 해제');
            remove.addEventListener('click', () => {
                const current = liveOwner();
                if (!isMainSkillRune(current?.activeSkill, current)) return;
                changeSkill.call(w, '기본 공격');
                if (current.activeSkill === '기본 공격') {
                    current.starterMainSkillUnequippedLoop = current.season || 1;
                    current.starterMainSkillGrantedLoop = current.season || 1;
                    resetMainCooldown();
                }
            });
            head.append(remove);
        }
        const side = board.querySelector('.skill-board-mobility'), basicName = resolveBasicAttackSkill(owner);
        let tile = side?.querySelector('.skill-board-basic-tile');
        if (side && tile?.dataset.gemName !== basicName) {
            tile?.remove();
            tile = document.createElement('button');
            tile.type = 'button';
            tile.setAttribute('aria-haspopup', 'dialog');
            tile.className = 'skill-board-satellite skill-board-basic-tile';
            tile.dataset.gemName = basicName;
            tile.dataset.infoTooltipAnchor = '1';
            tile.innerHTML = w.renderSkillGemArt(basicName, 'skill-board-satellite-art') + '<small>기본 스킬 / 자동</small><b></b><span class="split-basic-change">변경</span>';
            tile.querySelector('b').textContent = basicName;
            tile.addEventListener('click', openBasicPicker);
            tile.addEventListener('pointerenter', event => w.showGemTooltip(event, 'active', basicName));
            tile.addEventListener('pointerleave', () => w.hideInfoTooltip?.());
            side.prepend(tile);
        }
        const modeLabel = isAutoBasic(owner) ? '자동' : '수동';
        const basicLabel = side?.querySelector('.skill-board-basic-tile small');
        if (basicLabel && basicLabel.textContent !== '기본 스킬 / ' + modeLabel) basicLabel.textContent = '기본 스킬 / ' + modeLabel;
        for (const card of document.querySelectorAll('#ui-skills-list article[data-attack-rune], #ui-skills-list article.sealed-gem-card')) {
            const name = card.dataset.attackRune || card.querySelector('[data-tile-unseal]')?.dataset.gemName;
            const basic = isBasicRune(name), cd = getMainSkillCooldownInfo(name, stats, owner);
            const active = basic && name === basicName && !card.matches('.sealed-gem-card');
            if (card.classList.contains('is-equipped-basic') !== active) card.classList.toggle('is-equipped-basic', active);
            if (card.classList.contains('is-auto-basic-card') !== (basic && !active)) card.classList.toggle('is-auto-basic-card', basic && !active);
            setLine(card, 'split-card-cd-badge', basic ? (active ? '기본 / 장착 중' : '기본 스킬') :
                cd.isMain ? (cd.effectiveMs / 1000).toFixed(1) + '초' : '');
        }
    }

    const boardUi = w.skillGemBoardUi;
    if (boardUi?.render) w.skillGemBoardUi = Object.freeze({ ...boardUi, render(stats, ...args) {
        const result = boardUi.render(stats, ...args);
        syncSkillsTabSplitUi(stats);
        return result;
    } });
    const renderScreen = w.renderSkillGemScreen;
    if (renderScreen) w.renderSkillGemScreen = function (context, ...args) {
        grantStarterCdrSupports(liveOwner());
        const result = renderScreen.call(this, context, ...args);
        syncSkillsTabSplitUi(context?.pStats);
        return result;
    };
    // A slot click can also call the native board's private renderer directly.
    const boardHost = document.getElementById('ui-skill-board');
    if (boardHost) new MutationObserver(() => {
        if (boardHost.querySelector('.skill-board-head') && !boardHost.querySelector('.skill-board-cd-pill')) {
            syncSkillsTabSplitUi();
        }
    }).observe(boardHost, { childList: true });

    function hudSlots(owner) {
        const slots = [{ kind: 'basic', name: resolveBasicAttackSkill(owner) }];
        if (isMainSkillRune(owner.activeSkill, owner)) slots.push({ kind: 'primary', name: owner.activeSkill });
        if (owner.mobilitySkill && w.SKILL_DB[owner.mobilitySkill]) {
            const keys = w.hotkeyBindings;
            const hotkey = keys?.label(keys.codeFor(owner.settings?.hotkeyOverrides, 'combat:mobility')) || '';
            slots.push({ kind: 'mobility', name: owner.mobilitySkill, hotkey });
        }
        const orientation = '(orientation: portrait)';
        const portrait = w.uiDisplay?.matches?.(orientation) ?? w.matchMedia(orientation).matches;
        if (!portrait && Array.isArray(owner.equippedSummonSkills)) {
            for (const name of new Set(owner.equippedSummonSkills)) {
                if (w.SKILL_DB[name]?.tags?.includes('summon_attack')) slots.push({ kind: 'summon', name });
                if (slots.length === 6) break;
            }
        }
        return slots;
    }

    let hoverSnapshot = null;
    function showCompactHudTooltip(event, kind, name) {
        const owner = liveOwner();
        if (event.pointerType !== 'mouse' || !owner) return;
        const basic = kind === 'basic', main = kind === 'primary', mobility = kind === 'mobility';
        // Pointer moves can arrive much faster than the combat tick.
        const now = performance.now();
        if (kind !== 'summon' && (event.type === 'pointerenter' || hoverSnapshot?.owner !== owner ||
            hoverSnapshot?.activeSkill !== owner.activeSkill || now - hoverSnapshot.at >= 100)) {
            hoverSnapshot = { owner, activeSkill: owner.activeSkill, at: now, stats: w.getPlayerStats(false) };
        }
        const stats = hoverSnapshot?.stats;
        const level = Math.max(1, Number(owner.gemData?.[name]?.level) || 1);
        const role = basic ? '기본 Lv.' + level : main ? '주요 Lv.' + level : mobility ? '이동' : '소환';
        let stat = '소환 스킬';
        if (main) {
            const cd = getMainSkillCooldownInfo(name, stats, owner);
            stat = cooldownText(cd);
        } else if (basic) stat = stanceOf() === 'unarmed' && !owner.equipment?.['무기']
            ? '기본 연타 / 첫 무기 장착 시 무기 기본 스킬 해금' : '기본 연타 / 상시 사용';
        else if (mobility) stat = `⏱ ${roundNice(w.mobilitySkill.cooldownMs(name, stats) / 1000, 2)}초 / 이동/회피`;
        const enabled = main ? isAutoMain(owner) : isAutoBasic(owner);
        const auto = basic || main ? '<div class="split-mini-auto">' + (enabled
            ? '<span class="is-on">자동 ON</span> / 꾹 눌러 끄기'
            : '<span class="is-off">자동 OFF</span> / 클릭해 수동 ' + (basic ? '공격' : '시전')) + '</div>' : '';
        const dps = main ? stats?.splitDpsBreakdown?.mainDps : basic ? stats?.splitDpsBreakdown?.basicDps : null;
        const foot = (Number.isFinite(dps) ? '실전 DPS ' + dps.toLocaleString() + ' / ' : '') + '상세 정보는 룬 탭';
        const displayName = w.escapeHTML(w._t?.(name) || name);
        const html = `<div class="split-mini-tip"><div class="split-mini-head"><strong>${displayName}</strong><small>${role}</small></div><div class="split-mini-stat">${stat}</div>${auto}<div class="split-mini-foot">${foot}</div></div>`;
        const color = main ? '#dfa94a' : basic ? '#786c5c' : mobility ? '#5c8256' : '#856e8c';
        w.showInfoTooltipHtml?.(event.clientX, event.clientY, html, color, 'split-hud:' + kind + ':' + name);
    }

    function setAutoMode(kind, enabled, { announce = false } = {}) {
        const owner = liveOwner();
        if (!owner) return;
        const main = kind === 'primary';
        owner.settings ||= {};
        owner.settings[main ? 'splitAutoMain' : 'splitAutoBasic'] = !!enabled;
        if (main) clearManualMain();
        else clearManualBasic();
        w.queueImportantSave?.({ skipCloudSync: true });
        paintHud();
        if (announce) {
            w.showGameToast?.(labels[kind] + ' 자동: ' + (enabled ? '켜짐' : '꺼짐'), { tone: 'info' });
            w.playUiFeedbackSound?.(enabled ? 'uiConfirm' : 'uiCancel');
            flash(main ? hud?.main : hud?.basic, 'auto-toggled', 260);
        }
    }

    function requestManualMainCast(btn) {
        const owner = liveOwner(), now = w.getCombatTime();
        if (isAutoMain(owner) || !isMainSkillRune(owner?.activeSkill, owner)) return false;
        syncRoomAndClock(owner, now);
        if (now < state.mainCooldownUntil) {
            flash(btn, 'manual-deny', 220);
            w.playUiFeedbackSound?.('uiCancel');
            return false;
        }
        state.manualMainUntil = now + 1500;
        state.manualMainQueued = true;
        flash(btn, 'manual-queued', 200);
        return true;
    }

    function requestManualBasicCast(btn) {
        const owner = liveOwner(), now = w.getCombatTime();
        if (!owner || isAutoBasic(owner)) return false;
        syncRoomAndClock(owner, now);
        state.manualBasicUntil = now + 900;
        state.manualBasicQueued = true;
        flash(btn, 'manual-queued', 200);
        return true;
    }

    function bindHudInput(btn, kind, name) {
        const toggleable = kind === 'basic' || kind === 'primary';
        let hold = null, suppressClickUntil = -Infinity, swallowRelease = false;
        function cancelHold() {
            if (!hold) return;
            clearTimeout(hold.timer);
            w.cancelAnimationFrame(hold.frame);
            hold = null;
            btn.classList.remove('is-holding');
            btn.style.removeProperty('--hold-progress');
        }
        if (toggleable) {
            btn.addEventListener('contextmenu', event => event.preventDefault());
            btn.addEventListener('pointerdown', event => {
                if (hold || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
                w.hideInfoTooltip?.();
                swallowRelease = false;
                const owner = liveOwner();
                hold = { id: event.pointerId, x: event.clientX, y: event.clientY, startAt: performance.now() };
                btn.classList.add('is-holding');
                function progress() {
                    if (!btn.isConnected || liveOwner() !== owner) { cancelHold(); return; }
                    btn.style.setProperty('--hold-progress', String(Math.min(1, (performance.now() - hold.startAt) / 420)));
                    hold.frame = w.requestAnimationFrame(progress);
                }
                hold.frame = w.requestAnimationFrame(progress);
                hold.timer = setTimeout(() => {
                    cancelHold();
                    if (!btn.isConnected || liveOwner() !== owner) return;
                    swallowRelease = true;
                    suppressClickUntil = performance.now() + 400;
                    setAutoMode(kind, !(kind === 'basic' ? isAutoBasic(owner) : isAutoMain(owner)), { announce: true });
                }, 420);
            });
            for (const type of ['pointerup', 'pointercancel', 'pointerleave']) {
                btn.addEventListener(type, event => {
                    if (hold?.id !== event.pointerId) return;
                    if (type !== 'pointerup') swallowRelease = true;
                    cancelHold();
                });
            }
        }
        const show = event => {
            if (event.pointerType === 'mouse' && !hold && !event.buttons) showCompactHudTooltip(event, kind, name);
        };
        btn.addEventListener('pointerenter', show);
        btn.addEventListener('pointermove', event => {
            if (hold?.id === event.pointerId && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 12) {
                swallowRelease = true;
                cancelHold();
            }
            show(event);
        });
        btn.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') w.hideInfoTooltip?.(); });
        btn.addEventListener('click', event => {
            if (performance.now() < suppressClickUntil || (swallowRelease && event.detail !== 0)) {
                swallowRelease = false;
                event.preventDefault();
                event.stopPropagation();
                return;
            }
            w.hideInfoTooltip?.();
            if (kind === 'mobility') w.hotkeysUi.useMobility(btn);
            else if (kind === 'primary' && !isAutoMain(liveOwner())) requestManualMainCast(btn);
            else if (kind === 'basic' && !isAutoBasic(liveOwner())) requestManualBasicCast(btn);
            else w.openTabPane('tab-skills');
        });
    }

    function makeSlot({ kind, name, hotkey }) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'player-hud-skill-slot ' + (kind === 'primary' ? 'primary split-main' : kind);
        btn.dataset.slotKind = kind;
        btn.dataset.gemName = name;
        btn.dataset.element = w.SKILL_DB?.[name]?.ele || 'phys';
        btn.dataset.infoTooltipAnchor = '1';
        btn.setAttribute('aria-label', labels[kind] + ', ' + (w._t?.(name) || name));
        if (kind !== 'mobility') btn.setAttribute('aria-controls', 'tab-skills');
        const icon = document.createElement('span');
        icon.className = 'split-slot-icon';
        icon.innerHTML = w.renderSkillGemArt(name, 'combat-skill-gem-art', { eager: true, plain: true });
        btn.append(icon);
        if (kind === 'primary' || kind === 'mobility') {
            const badge = document.createElement('span');
            badge.className = 'player-hud-skill-cooldown';
            badge.setAttribute('aria-hidden', 'true');
            badge.hidden = true;
            icon.append(badge);
            const bar = document.createElement('span');
            bar.className = 'split-slot-cdbar';
            bar.setAttribute('aria-hidden', 'true');
            bar.append(document.createElement('i'));
            icon.append(bar);
        }
        if (hotkey) {
            const cap = document.createElement('i');
            cap.className = 'combat-hud-key';
            cap.setAttribute('aria-hidden', 'true');
            cap.textContent = hotkey;
            btn.setAttribute('aria-keyshortcuts', hotkey);
            icon.append(cap);
        }
        if (kind === 'basic' || kind === 'primary') {
            const decor = kind === 'primary' ? '<i class="split-main-crest"></i>' : '';
            btn.insertAdjacentHTML('beforeend', '<span aria-hidden="true" class="split-slot-trim">' + decor +
                '<i class="split-auto-dot"></i><i class="split-hold-ring"></i></span>');
        }
        bindHudInput(btn, kind, name);
        return btn;
    }

    let hud = null, frame = null;
    function paintCooldown(btn, remaining, total, fractions) {
        const ratio = remaining > 0 ? Math.min(1, remaining / total) : 0;
        const value = ratio.toFixed(3);
        if (btn.style.getPropertyValue('--cooldown') !== value) btn.style.setProperty('--cooldown', value);
        const ready = (1 - ratio).toFixed(3);
        if (btn.style.getPropertyValue('--cd-ready') !== ready) btn.style.setProperty('--cd-ready', ready);
        btn.classList.toggle('cooling', remaining > 0);
        const badge = btn.querySelector('.player-hud-skill-cooldown');
        const seconds = remaining <= 0 ? '' : fractions && remaining < 1000 ? (remaining / 1000).toFixed(1) : String(Math.ceil(remaining / 1000));
        if (badge.textContent !== seconds) badge.textContent = seconds;
        if (badge.hidden !== !seconds) badge.hidden = !seconds;
    }

    function paintAutoMode(btn, enabled) {
        if (!btn || btn.dataset.auto === (enabled ? 'on' : 'off')) return;
        btn.dataset.auto = enabled ? 'on' : 'off';
        btn.setAttribute('aria-pressed', String(enabled));
        btn.setAttribute('aria-label', labels[btn.dataset.slotKind] + ', ' + (w._t?.(btn.dataset.gemName) || btn.dataset.gemName) +
            ', 자동 ' + (enabled ? '켜짐, 길게 눌러 끄기' : '꺼짐, 클릭해 수동 사용, 길게 눌러 켜기'));
        if (enabled) btn.setAttribute('aria-controls', 'tab-skills');
        else btn.removeAttribute('aria-controls');
    }

    function paintHud() {
        if (!hud || !hud.basic.isConnected || state.ownerRef !== liveOwner() || document.body.classList.contains('startup-active')) return;
        const now = w.getCombatTime(), remaining = hud.main ? Math.max(0, state.mainCooldownUntil - now) : 0;
        if (hud.main) paintCooldown(hud.main, remaining, Math.max(1, state.mainCooldownTotalMs || remaining || 1), true);
        const owner = liveOwner();
        if (hud.wasCooling && !remaining) {
            if (!w.uiDisplay?.reducedEffects?.()) flash(hud.main, 'just-ready', 420);
            if (!isAutoMain(owner)) playImpactPunch('ready');
        }
        hud.wasCooling = remaining > 0;
        const swing = now >= state.basicLastCastAt && now - state.basicLastCastAt <= 180;
        paintAutoMode(hud.main, isAutoMain(owner));
        paintAutoMode(hud.basic, isAutoBasic(owner));
        hud.main?.classList.toggle('manual-ready', !remaining && !isAutoMain(owner));
        hud.main?.classList.toggle('is-ready', !remaining);
        hud.basic.classList.toggle('basic-swing', swing);
        const mobilityLeft = hud.mobility ? Math.max(0, w.mobilitySkill.cooldownLeft(now)) : 0;
        if (hud.mobility) {
            const readyAt = now + mobilityLeft;
            if (mobilityLeft && readyAt !== hud.mobilityReadyAt) {
                hud.mobilityReadyAt = readyAt;
                hud.mobilitySpan = mobilityLeft;
            }
            paintCooldown(hud.mobility, mobilityLeft, Math.max(1, hud.mobilitySpan || 0), false);
        }
        if (frame === null && (remaining || mobilityLeft || swing)) {
            frame = w.requestAnimationFrame(() => { frame = null; paintHud(); });
        }
    }

    const nativeRenderHud = w.renderCombatSkillHud;
    function syncSplitSkillHud() {
        const host = document.getElementById('ui-combat-skill-gems'), owner = liveOwner();
        if (!host) { hud = null; return; }
        syncSavedLoadout(owner);
        if (!owner || (!isMainSkillRune(owner.activeSkill, owner) && !isBasicRune(owner.activeSkill))) {
            if (host.dataset.splitSignature !== undefined) {
                delete host.dataset.splitSignature;
                // The mobility-worn exception can change without changing the native slot signature.
                if (host.firstElementChild === hud?.basic) {
                    delete host.dataset.signature;
                    nativeRenderHud?.();
                }
            }
            hud = null;
            const basic = host.querySelector('.primary');
            if (basic && isBasicRune(basic.dataset.gemName)) basic.setAttribute('aria-label', labels.basic + ', ' + basic.dataset.gemName);
            return;
        }
        if (state.ownerRef !== owner) syncRoomAndClock(owner, w.getCombatTime());
        const slots = hudSlots(owner);
        const signature = JSON.stringify([w.i18n?.locale, slots]);
        if (hud?.host !== host || hud.owner !== owner || host.dataset.splitSignature !== signature) {
            const buttons = slots.map(makeSlot);
            hud = { host, owner, buttons, basic: buttons[0], main: buttons.find(btn => btn.dataset.slotKind === 'primary'),
                mobility: buttons.find(btn => btn.dataset.slotKind === 'mobility') };
            host.dataset.splitSignature = signature;
        }
        // Native rendering owns dataset.signature and may replace children when an offscreen summon changes.
        if (host.firstElementChild !== hud.basic) host.replaceChildren(...hud.buttons);
        host.dataset.slotCount = String(slots.length);
        paintHud();
    }

    for (const name of ['renderCombatSkillHud', 'updateCombatUI']) {
        const original = w[name];
        if (typeof original !== 'function') continue;
        w[name] = function (...args) {
            const result = original.apply(this, args);
            syncSplitSkillHud();
            return result;
        };
    }

    const api = Object.freeze({
        getState() {
            const owner = liveOwner(), now = w.getCombatTime();
            syncRoomAndClock(owner, now);
            expireManualRequests(now);
            const activeSkill = owner?.activeSkill, isMain = isMainSkillRune(activeSkill, owner);
            const cooldownInfo = getMainSkillCooldownInfo(activeSkill, isMain && w.getPlayerStats(false), owner);
            return { activeSkill, isMain, basicSkill: resolveBasicAttackSkill(owner), stance: stanceOf(),
                mainCooldownLeftMs: Math.max(0, state.mainCooldownUntil - now), mainCooldownTotalMs: state.mainCooldownTotalMs,
                autoBasic: isAutoBasic(owner), autoMain: isAutoMain(owner),
                manualMainPending: !isAutoMain(owner) && state.manualMainQueued,
                manualBasicPending: !isAutoBasic(owner) && state.manualBasicQueued,
                cooldownInfo, stats: { ...state.stats }, lastRoomKey: state.lastRoomKey };
        },
        isBasicRune, defaultWeaponBasicSkill, getBasicDamageMul, getMainSkillCooldownInfo, resolveBasicAttackSkill, SCALED_SKILL_RANGES,
        PROMOTED_BASIC_SKILLS: [...PROMOTED_BASIC_SKILLS], CLASS_STARTER_MAIN_POOLS,
        getOwnedUsableBasicSkills: () => getOwnedUsableBasicSkills(liveOwner()),
        equipBasicSkill: name => equipBasicSkill(liveOwner(), name),
        getStarterSetOffers: (classId, elements) => getOrRollStarterSets(liveOwner(), classId, elements),
        setAuto({ basic, main } = {}) {
            if (typeof basic === 'boolean') setAutoMode('basic', basic);
            if (typeof main === 'boolean') setAutoMode('primary', main);
        },
        triggerManualMain: () => requestManualMainCast(hud?.main),
        triggerManualBasic: () => requestManualBasicCast(hud?.basic),
        getMultiTargetMult: (mode, idx, skillName) => improvedMultiTargetMult(mode, idx, w.SKILL_DB[skillName]),
    });
    w.basicMainSplit = w.BasicMainSplit = w.__rigninSplit = api;
    // Dock the portrait HUD before the following polish script binds its chat button.
    if (w.uiDisplay?.mobileSplitBattle && w.uiDisplay.matches('(orientation: portrait)')) w.syncBattleTabLayout?.(false);
    bindStarterPicker();
    syncSavedLoadout(liveOwner());
})();
