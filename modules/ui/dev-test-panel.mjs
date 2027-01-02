import { encounterRoll, encounterSeed } from '../common/encounter-roll.mjs';
import { fieldPlays } from '../data/field-plays.mjs';
import { storyHuntNames, storyMaterials } from '../data/story-materials.mjs';
import { placeStoryEncounter } from '../domain/story-hunt-plan.mjs';
// Local-only test controls. This module is excluded from release bundles.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const SPEEDS = [1, 2, 4, 8];
const STAGE_STANCES = [['auto', '착용 무기'], ['unarmed', '맨손'], ['greatsword', '대검'], ['sword', '한손검'], ['bow', '활'],
        ['orb', '오브'], ['flask', '플라스크'], ['censer', '향로']];
const STYLE = `#dev-test-panel{--dtp-bottom:170px;position:fixed;left:10px;bottom:var(--dtp-bottom);z-index:30000;font:13px/1.45 'Malgun Gothic',sans-serif;color:#efe6cf}
@media (max-width:1080px){#dev-test-panel{--dtp-bottom:250px}}
body:has(#tutorial-overlay.active, #tab-settings.active) #dev-test-panel:has(.dtp-panel[hidden]){visibility:hidden}
#dev-test-panel button{background:#231d15;color:#f3dfae;border:1px solid #6b5431;border-radius:6px;padding:4px 8px;cursor:pointer}
#dev-test-panel button:hover,#dev-test-panel button.on{background:#4a3a1f;border-color:#d7b36f}
#dev-test-panel select{background:#15120e;color:#efe6cf;border:1px solid #6b5431;border-radius:6px;padding:3px;max-width:190px}
.dtp-toggle{font-weight:700;box-shadow:0 2px 10px rgba(0,0,0,.5)}
.dtp-panel{position:absolute;left:0;bottom:40px;width:330px;max-height:min(72vh,calc(100vh - var(--dtp-bottom) - 72px));overflow:auto;padding:10px 12px;background:rgba(13,11,9,.95);border:1px solid #b58a48;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.6)}
.dtp-panel header{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.dtp-panel h4{margin:10px 0 4px;color:#d7b36f;font-size:12px;letter-spacing:.04em}
.dtp-row{display:flex;flex-wrap:wrap;gap:5px;align-items:center;margin:4px 0}
.dtp-status{margin:0;color:#b9d7c4;font-size:12px}.dtp-hint{margin:10px 0 0;color:#9c927c;font-size:11px}`;

export class DevTestPanel {
    constructor(deps) {
        this.deps = deps;
        this.root = null;
        this.godTimer = null;
        this.speed = 1;
        this.generation = 0;
        ["isEnabled","el","testInvader","button","section","row","note","log","refresh","chooseClass","equipGem","fitRune","wearTestItem","soundRuneSelect","nextSoundRune","setSetting","toggleGodMode","setSpeed","addLevels","grantStumpBox","giveStumpItems","giveUniqueWards","growStumpBox","setExpansion","setStageSight","setStageRoomSize","startTestBeehive","openTestZone","startTestCosmos","startTestOcean","startTestBoundary","startTestColony","startTestBreach","startTestEcho","startTestAtlas","enterTestZone","travelToAct","gemLabel","gemGroup","gemSelect","classRow","characterSection","monsterRows","stageSection","gemSection","combatSection","spawnCritter","progressSection","loopCineSection","fillLoopCondition","status","weaponLabel","mount","init","auctionSection","openTestAuction","nextAuctionBucket","auctionClockAhead","fillAuctionMaterials"].forEach(name => { this[name] = this[name].bind(this); });
        this.testZones = this.createTestZones();
    }

    createTestZones() { return Object.freeze([
        ['혼돈 3층', () => this.deps.getAbyssZoneIdForDepth(3)], ['1차 전직 시련', () => 'trial_1'],
        ['창공의 탑', () => this.deps.SKY_TOWER_ZONE_ID], ['지하계', () => this.deps.UNDERWORLD_ZONE_ID], ['고대 미궁', () => this.deps.LABYRINTH_ZONE_ID], ['혼돈계', () => this.deps.CHAOS_REALM_ZONE_ID],
        ['벌집 원정', () => 'beehive_run', this.startTestBeehive], ['케르베로스', () => 's6_beast_cerberus'],
        // 2026-10-13 밤: 판에서 싸우다 방 단위 지도를 걷게 된 콘텐츠, 그리고 아틀라스(지도 한 장과 수호자)
        ['우주계', null, this.startTestCosmos], ['심해', null, () => this.startTestOcean(120)], ['심해 황혼층', null, () => this.startTestOcean(400)],
        ['심해 무광층', null, () => this.startTestOcean(800)], ['심해 가디언', null, () => this.startTestOcean(500, true)],
        ['경계 너머', null, this.startTestBoundary], ['군락지', null, this.startTestColony], ['대균열', null, this.startTestBreach],
        ['혼돈 밖', () => this.deps.OUTSIDE_CHAOS_ZONE_ID], ['나무꾼의 잔상', null, this.startTestEcho],
        ['아틀라스 지도', null, () => this.startTestAtlas()]
    ]); }

    isEnabled() {
        if (typeof this.deps.location === 'undefined' || !LOCAL_HOSTS.has(this.deps.location.hostname)) return false;
        return new this.deps.URLSearchParams(this.deps.location.search).get('dev') === '1';
    }

    el(tag, props = {}, children = []) {
        const { dataset, ...rest } = props;
        const node = this.deps.document.createElement(tag);
        Object.assign(node, rest);
        if (dataset) Object.assign(node.dataset, dataset);
        children.forEach(child => node.append(child));
        return node;
    }

    testInvader(kind, label) {
        this.note(this.deps.roomInvaders.force(kind) ? label : '지금은 부를 수 없습니다(방 단위 지도의 보통 방에서)');
    }

    button(label, onClick, extra = {}) {
        return this.el('button', { type: 'button', textContent: label, onclick: onClick, ...extra });
    }

    section(title, rows) { return this.el('section', {}, [this.el('h4', { textContent: title }), ...rows]); }

    row(children) { return this.el('div', { className: 'dtp-row' }, children); }

    note(text) { this.log(text); this.status(); }

    log(text) { if (typeof this.deps.addLog === 'function') this.deps.addLog(`🧪 ${text}`, 'season-up'); }

    refresh() { if (typeof this.deps.updateStaticUI === 'function') this.deps.updateStaticUI(); }

    chooseClass(classId) {
        this.deps.applyHeroSelection(classId, { alignTalent: true });
        this.refresh();
        this.note(`직업: ${this.deps.PLAYER_CLASS_DEFS[classId].label}`);
    }

    equipGem(name) {
        if (!this.deps.SKILL_DB[name]) return;
        this.deps.game.skills = Array.isArray(this.deps.game.skills) ? this.deps.game.skills : [];
        if (!this.deps.game.skills.includes(name)) this.deps.game.skills.push(name);
        const summons = this.deps.game.equippedSummonSkills || [];
        if (summons.includes(name)) return this.note(`이미 소환 중: ${name}`); // 다시 누르면 changeSkill이 소환을 내린다
        // 소환 한도가 1이어도 새 소환을 볼 수 있게 다른 소환은 내린다
        if ((this.deps.SKILL_DB[name].tags || []).includes('summon')) summons.slice().forEach(this.deps.toggleSummonAttackGem);
        this.fitRune(name);
        this.deps.changeSkill(name);
        this.note(`룬 장착: ${name}`);
    }

    fitRune(name) {
        const need = this.deps.getRuneLevelReq(name);
        if (need > this.deps.game.level) this.addLevels(need - this.deps.game.level);
        if (this.deps.SKILL_DB[name].requiresShield && !this.deps.hasEquippedShield()) this.wearTestItem('완갑', base => base.slot === '방패');
        const family = this.deps.SKILL_RUNE_FAMILY[name];
        if (!family || this.deps.isSkillRuneUsableWithStance(name, this.deps.getEquippedWeaponStance())) return;
        const own = this.deps.SKILL_RUNE_STANCE_BY_CATEGORY[this.deps.HANA_WEAPON_COMBOS.classWeapons[this.deps.game.selectedClassId]];
        const stance = this.deps.SKILL_RUNE_WEAPONS[family].includes(own) ? own : this.deps.SKILL_RUNE_WEAPONS[family].find(value => value !== 'unarmed');
        // 맨손 전용(기공파, 야만스러운 난격): 무기를 가방으로 벗는다
        if (!stance) { if (this.deps.game.equipment['무기']) this.deps.unequipItem('무기'); return; }
        const category = Object.keys(this.deps.SKILL_RUNE_STANCE_BY_CATEGORY).find(id => this.deps.SKILL_RUNE_STANCE_BY_CATEGORY[id] === stance);
        this.wearTestItem(this.deps.WEAPON_CATEGORIES[category].name, base => base.slot === '무기' && this.deps.getWeaponCategoryOfBase(base.id) === category);
    }

    wearTestItem(label, fits) {
        const owned = this.deps.game.inventory.find(item => fits(this.deps.BASE_ITEM_DB.find(row => row.id === item.baseId) || {}));
        const base = owned ? null : this.deps.BASE_ITEM_DB.filter(row => fits(row) && !row.realmBase && !row.dropOnly).reduce((best, row) => (!best || row.reqTier < best.reqTier ? row : best), null);
        const item = owned || (base && this.deps.createItemFromBase(base, 'normal', 1));
        if (!item || (!owned && !this.deps.addItemToInventory(item, { ignoreFilter: true }))) return;
        // 빈 칸이면 가방에 넣을 때 바로 끼워진다
        if (Object.values(this.deps.game.equipment).includes(item) || this.deps.equipItemById(item.id)) this.log(`시험용 ${label} 장착`);
    }

    soundRuneSelect() {
        const select = this.el('select', { id: 'dtp-sound-rune' }), groups = new Map();
        const generation = this.generation;
        Object.keys(this.deps.SKILL_DB).filter(name => this.deps.SKILL_DB[name].isGem).forEach(name => {
            const kind = this.deps.worldTreeSkillFx.feedback.skillSound({ skillName: name, element: this.deps.SKILL_DB[name].ele, damage: 1 });
            if (!groups.has(kind)) groups.set(kind, this.el('optgroup', { label: kind }));
            groups.get(kind).append(this.el('option', { value: name, textContent: name }));
        });
        [...groups.keys()].sort().forEach(kind => select.append(groups.get(kind)));
        this.deps.fetch('assets/audio/game-sfx-v2/bank.json').then(response => response.json())
            .then(bank => {
                if (generation === this.generation) groups.forEach((group, kind) => { group.label = bank[kind]?.label || kind; });
            })
            .catch(error => this.deps.console.warn('[dev-test-panel] sound labels', error));
        return select;
    }

    nextSoundRune(select) {
        select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
        this.equipGem(select.value);
    }

    setSetting(key, value, label) {
        this.deps.game.settings[key] = value;
        this.note(label);
    }

    toggleGodMode(on) {
        this.deps.setCombatTestImmortal(on);
        this.deps.clearInterval(this.godTimer);
        this.godTimer = on ? this.deps.setInterval(() => {
            if (this.deps.game.playerHp > 0) this.deps.game.playerHp = this.deps.getPlayerHpCap(this.deps.getUiPlayerStats());
        }, 200) : null;
        this.note(on ? '무적 켬' : '무적 끔');
    }

    setSpeed(value) {
        this.speed = this.deps.setTestCombatSpeed(value);
        this.root.querySelectorAll('[data-speed]').forEach(node => node.classList.toggle('on', Number(node.dataset.speed) === this.speed));
        this.note(`배속 ×${this.speed}`);
    }

    addLevels(count) {
        for (let i = 0; i < count && this.deps.game.level < this.deps.MAX_PLAYER_LEVEL; i++) { this.deps.game.level++; this.deps.game.passivePoints++; }
        this.deps.game.exp = 0;
        this.deps.game.playerHp = this.deps.getPlayerHpCap(this.deps.getUiPlayerStats());
        this.deps.checkUnlocks();
        this.refresh();
        this.note(`레벨 ${this.deps.game.level}`);
    }

    grantStumpBox() {
        const box = this.deps.stumpBox.of(this.deps.game);
        if (!box.acquired) { box.acquired = true; box.via = 'dev'; }
        this.deps.contentProgression.sync(this.deps.game);
        this.deps.checkUnlocks();
        this.refresh();
        this.note('그루터기 함 지급');
    }

    giveStumpItems() {
        if (!this.deps.game.stumpBox.acquired) this.grantStumpBox();
        const colors = Object.keys(this.deps.STUMP_BOX_COLORS);
        const made = Array.from({ length: 8 }, (_, i) => this.deps.stumpBox.createItem(this.deps.game, { family: 'seed', color: colors[i % colors.length], roll: 0.8 + Math.random() * 0.4 }));
        this.refresh();
        this.note(`씨앗 ${made.filter(Boolean).length}개`);
    }

    giveUniqueWards() {
        const made = this.deps.COLONY_WARD_UNIQUES.rows.filter(row => this.deps.addItemToInventory(this.deps.colonyWards.createUnique(Math.random, 16, row.key), { ignoreFilter: true }));
        this.refresh();
        this.note(`고유 액막이 ${made.length}개`);
    }

    growStumpBox() {
        for (let i = 0; i < 100; i++) this.deps.stumpBox.grow(this.deps.game, {});
        this.refresh();
        this.note('그루터기 함 성장 +100');
    }

    setExpansion(n) {
        const level = this.deps.skillEffectExpansion.setTestLevel(n);
        this.root.querySelectorAll('[data-expand]').forEach(node => node.classList.toggle('on', Number(node.dataset.expand) === level));
        this.refresh();
        this.note(level ? `효과 확장 +${level}${level >= 2 ? ' (피해 −30%)' : ''}` : '효과 확장 없음');
    }

    setStageSight(value) {
        this.deps.game.settings.stageSight = value;
        this.refresh();
        this.note(value === 'fog' ? '시야: 반경과 안개(특수 지역 방식)' : '시야: 방 전체(바탕)');
    }

    setStageRoomSize(key, value, label) {
        this.deps.game.settings[key] = value;
        if (this.deps.getZone(this.deps.game.currentZoneId)?.type === 'act') this.deps.changeZone(this.deps.game.currentZoneId);
        this.refresh();
        this.note(label);
    }

    startTestBeehive() {
        if (this.deps.game.beehive && this.deps.game.beehive.inRun) return;
        this.deps.game.currencies.hiveKey = (this.deps.game.currencies.hiveKey || 0) + 1;
        this.deps.startBeehiveRun();
        this.deps.openBeehiveChoiceOverlay('시험 입장');
    }

    openTestZone(id) {
        this.deps.actExplorationProgress.depart(this.deps.game);
        this.deps.game.currentZoneId = id;
        this.deps.game.enemies = [];
        this.deps.game.encounterPlan = [];
        this.deps.game.runProgress = 0;
        this.deps.game.moveTimer = 0;
        this.deps.game.combatHalted = false;
        this.deps.ensureEncounterRun();
    }

    startTestCosmos() {
        this.deps.game.cosmosAtlas.activeChallenge = { nodeId: null, galaxy: 1, name: '시험 행성', tier: 5, lootTier: 1, gravity: 1.2, sizeClass: 2, tag: '', theme: '',
            mechanicId: '', ele: 'chaos', directive: null };
        this.deps.game.killsInZone = 0;
        this.openTestZone('cosmos_challenge');
    }

    startTestOcean(depth, guardian = false) {
        const ocean = this.deps.ensureOceanState(), oxygen = Math.max(1, Math.floor(this.deps.getOceanOxygenMax()));
        const bossClearM = guardian ? Math.max(0, depth - this.deps.getOceanBossBoundaryInterval()) : Math.floor(depth / this.deps.getOceanBossBoundaryInterval()) * this.deps.getOceanBossBoundaryInterval();
        Object.assign(ocean, { unlocked: true, diving: true, checkpointM: depth, depthM: depth, bossClearM, oxygenMax: oxygen, oxygenCur: oxygen,
            drowning: false, drownSec: 0, lastTickAt: this.deps.getCombatTime() });
        this.openTestZone(this.deps.OCEAN_ZONE_ID);
    }

    startTestBoundary() {
        const boundary = this.deps.ensureBeyondBoundaryState(this.deps.game);
        boundary.activeRun = { tier: boundary.selectedTier, wave: 1, sealId: boundary.selectedSealId, rewardFocusId: boundary.selectedRewardFocusId,
            intensityId: boundary.selectedIntensityId, returnZoneId: Number.isInteger(this.deps.game.currentZoneId) ? this.deps.game.currentZoneId : 0 };
        this.openTestZone(this.deps.BEYOND_BOUNDARY_ZONE_ID);
    }

    startTestColony() {
        if (this.deps.game.colony.inRun) return;
        this.deps.game.currencies.colonyTrace = (this.deps.game.currencies.colonyTrace || 0) + 1;
        this.deps.startColonyRun();
    }

    startTestBreach() {
        this.deps.game.voidRift.grandBreachUnlock = true;
        this.deps.enterGrandBreach();
    }

    startTestEcho() {
        Object.assign(this.deps.ensureWoodsmanEchoRunState(), { active: true, duration: 30, timeLeft: 30, lastTickAt: this.deps.getCombatTime(), totalDamage: 0 });
        this.openTestZone(this.deps.WOODSMAN_ECHO_ZONE_ID);
    }

    /** 1등급 지도 하나: 시작 육분의를 켠 것으로 두고 그 지도석으로 연다(천문도의 보스는 C 단계 전까지 닫혀 있다). */
    startTestAtlas() {
        if (this.deps.game.atlas.run) this.deps.atlasRun.abandon();
        const node = this.deps.atlas.nodes.find(row => row.kind === 'map'), map = this.deps.atlasMaps.create(node.id, node.tier, 'normal');
        map.uid = this.deps.game.atlas.nextUid++;
        this.deps.game.atlas.unlocked = true;
        this.deps.game.atlas.sextant = true;
        this.deps.game.loopProgressCurrent.chaos20Cleared = true;
        this.deps.game.atlas.stash.push(map);
        const reason = this.deps.atlasRun.open(map.uid);
        if (reason) this.note(reason);
    }

    enterTestZone(index) {
        const [name, zoneId, start] = this.testZones[index] || [];
        if (!name) return;
        const box = this.root.querySelector('#dtp-god');
        if (box && !box.checked) { box.checked = true; this.toggleGodMode(true); }
        if (start) { start(); this.refresh(); this.note(`${name} 시험 입장(무적 켬)`); return; }
        const id = zoneId();
        // 혼돈의 층은 가 본 깊이까지만 열려 있다: 액트 이동과 같이 기록을 그 층까지 올려 둔다
        if (typeof id === 'number') this.deps.game.maxZoneId = Math.max(this.deps.game.maxZoneId || 0, id);
        this.deps.game.currentZoneId = id;
        this.deps.game.enemies = [];
        this.deps.game.actExploration = null;
        this.deps.game.encounterPlan = [];
        this.deps.game.runProgress = 0;
        this.deps.ensureEncounterRun();
        this.refresh();
        this.note(`${name}에 시험 입장(무적 켬)`);
    }

    travelToAct(order) {
        const zoneId = order - 1;
        this.deps.game.maxZoneId = Math.max(this.deps.game.maxZoneId || 0, zoneId);
        this.deps.changeZone(zoneId);
        this.refresh();
        this.note(`${this.deps.withDirectionParticle(`액트 ${order}`)} 이동`);
    }

    gemLabel(name) {
        const id = this.deps.SKILL_FX_ATLAS[name]?.id;
        return id ? `${String(id).padStart(2, '0')} ${name}` : name;
    }

    gemGroup(name) {
        const tags = this.deps.SKILL_DB[name].tags || [];
        if (tags.includes('summon_attack')) return '소환';
        if (tags.includes('mobility')) return '이동 스킬(따로 장착)';
        if (this.deps.SKILL_DB[name].nativeCastId) return '전용 시전(44~51)';
        return tags.includes('spell') ? '주문' : '공격';
    }

    gemSelect() {
        const select = this.el('select', { id: 'dtp-gem' });
        const groups = new Map();
        Object.keys(this.deps.SKILL_DB).filter(name => this.deps.SKILL_DB[name].isGem).forEach(name => {
            const group = this.gemGroup(name);
            if (!groups.has(group)) groups.set(group, this.el('optgroup', { label: group }));
            groups.get(group).append(this.el('option', { value: name, textContent: this.gemLabel(name) }));
        });
        groups.forEach(group => select.append(group));
        select.value = this.deps.SKILL_DB[this.deps.game.activeSkill]?.isGem ? this.deps.game.activeSkill : '이중 베기';
        return select;
    }

    classRow() {
        return this.row(Object.keys(this.deps.PLAYER_CLASS_DEFS).map(id => this.button(this.deps.PLAYER_CLASS_DEFS[id].label, () => this.chooseClass(id))));
    }

    characterSection() {
        return this.section('캐릭터', [this.classRow()]);
    }

    monsterRows() {
        const look = this.el('select', { id: 'dtp-monster-look' }, [this.el('option', { value: '', textContent: '원래 모습' }),
            ...this.deps.stageRoster.looks().map(([value, label]) => this.el('option', { value, textContent: label }))]);
        look.value = this.deps.game.settings.stageMonsterLook || '';
        look.onchange = () => this.setSetting('stageMonsterLook', look.value, `몬스터 모습: ${look.selectedOptions[0].textContent}`);
        return [this.row([this.el('label', { textContent: '몬스터 모습' }), look])];
    }

    stageSection() {
        const stance = this.el('select', { id: 'dtp-stance' }, STAGE_STANCES.map(([value, label]) => this.el('option', { value, textContent: label })));
        stance.value = this.deps.game.settings.stageStance || 'auto';
        stance.onchange = () => this.setSetting('stageStance', stance.value, `무대 자세: ${stance.selectedOptions[0].textContent}`);
        return this.section('옆에서 보는 무대(시험판)', [
            this.row([this.el('label', { textContent: '크기' }), this.button('자동', () => this.setSetting('stageZoom', 0, '무대 크기: 자동')),
                ...[1, 1.5, 2].map(zoom => this.button(`×${zoom}`, () => this.setSetting('stageZoom', zoom, `무대 크기 ×${zoom}`)))]),
            this.row([this.el('label', { textContent: '자세' }), stance]),
            // 단추에는 보통 방의 가로 칸 수를 적는다(전에는 덧칸 0이 '기본'이라고 적혀, 가장 작은 크기가 기본처럼 보였다)
            this.row([this.el('label', { textContent: '방 가로' }), ...this.deps.STAGE_ROOMS.wideSteps.map(step => this.button(`${this.deps.STAGE_ROOMS.slot + step}칸`,
                () => this.setStageRoomSize('stageRoomWide', step, `방 가로: ${this.deps.STAGE_ROOMS.slot + step}칸`)))]),
            this.row([this.el('label', { textContent: '방 깊이' }), ...this.deps.STAGE_ROOMS.deepSteps.map(step => this.button(`${this.deps.STAGE_ROOMS.depth + step}칸`,
                () => this.setStageRoomSize('stageRoomDeep', step, `방 깊이: ${this.deps.STAGE_ROOMS.depth + step}칸`)))]),
            // 방 놓임새(data/stage-room-plans.js): 액트는 프리셋 넷 가운데 하나가 소프트 랜덤으로 나온다. 여기서 하나를 못박거나 준 랜덤으로 짜 볼 수 있다.
            this.row([this.el('label', { textContent: '놓임새' }), this.button('자동', () => this.setStageRoomSize('stageRoomPlan', 'auto', '방 놓임새: 자동(프리셋 넷 가운데)')),
                ...[1, 2, 3, 4].map(index => this.button(String(index), () => this.setStageRoomSize('stageRoomPlan', index, `방 놓임새: 프리셋 ${index}`))),
                this.button('준 랜덤', () => this.setStageRoomSize('stageRoomPlan', 'random', '방 놓임새: 준 랜덤'))]),
            this.row([this.el('label', { textContent: '시야' }), this.button('방 전체', () => this.setStageSight('room')), this.button('반경과 안개', () => this.setStageSight('fog'))]),
            // 무대의 스킬 이펙트(js/canvas-stage-skill-vfx.js): 인계 받은 새 클립과 시전 마법진. 끄면 예전 이펙트가 나온다.
            this.row([this.el('label', { textContent: '난입' }), this.button('방 난입', () => this.testInvader('room', '이 방에 다른 보스')), this.button('뿌리 절단자', () => this.testInvader('roomGrinder', '이 방에 뿌리 절단자')), this.button('보스 둘', () => this.testInvader('twin', '다음 보스 방: 보스 둘')),
                this.button('추가 보스', () => this.testInvader('extra', '다음 보스 방: 싸우는 도중 다른 보스')), this.button('추가 절단자', () => this.testInvader('grinder', '다음 보스 방: 싸우는 도중 뿌리 절단자'))]),
            this.row([this.el('label', { textContent: '이펙트' }), this.button('새 그림', () => this.setSetting('stageSkillFx', 'on', '무대 스킬 이펙트: 새 그림')),
                this.button('예전 그림', () => this.setSetting('stageSkillFx', 'off', '무대 스킬 이펙트: 예전 그림'))]),
            ...this.monsterRows()
        ]);
    }

    gemSection() {
        const select = this.gemSelect();
        return this.section('스킬 이펙트', [
            this.row([select, this.button('장착', () => this.equipGem(select.value))]),
            this.row([this.button('리메이크(16도트)', () => this.setSetting('skillFxStyle', 'remake', '이펙트: 리메이크')),
                this.button('원본 v3.38', () => this.setSetting('skillFxStyle', 'original', '이펙트: 원본'))]),
            this.row([this.el('label', { textContent: '효과 확장' }), ...['없음', '+1', '+2'].map((label, n) =>
                this.button(label, () => this.setExpansion(n), { dataset: { expand: String(n) } }))])
        ]);
    }

    prepareStoryEncounter(kind,unique) {
        const owner=this.deps.game, run=owner.actExploration;
        const zone=this.deps.getZone(owner.currentZoneId);
        if (run?.status!=='active' || zone.pocket || !['act','abyss','atlasMap'].includes(zone.type))
            return this.note('일반 액트, 혼돈 또는 아틀라스 사냥터에 입장하세요.');
        if (run.storyHunt?.active) return this.note('진행한 사건이 있습니다. 다음 지도에서 시도하세요.');
        const c={owner,deps:{random:Math.random,stumpBox:this.deps.stumpBox}};
        const trial={kind,unique,journal:owner.journalEntries || []};
        const hunt=placeStoryEncounter(c,run,trial);
        if (!hunt) return this.note('남은 일반 방이 부족합니다. 새 지도에 들어가 바로 누르세요.');
        this.note(hunt.record?'앞 방에서 시전을 기록한 뒤 다음 방에 고치가 열립니다.':'다음 일반 무리에 사건을 배치했습니다.');
    }

    fieldTestRow() {
        const options=[];
        for (const [kind,plays] of Object.entries(fieldPlays)) {
            for (const [play,info] of Object.entries(plays)) {
                const label=info.name || '고유 알집';
                const textContent=kind==='ambush' ? label+' / '+info.hint.split(' ')[0] : label;
                options.push(this.el('option',{value:kind+'/'+play,textContent}));
            }
        }
        const select=this.el('select',{id:'dtp-field-play'},options);
        return this.row([select,this.button('필드에 배치',()=>this.prepareField(select.value))]);
    }

    prepareField(value) {
        const owner=this.deps.game,run=owner.actExploration;
        if (!run?.rooms || run.source || run.status!=='active' || !run.objects)
            return this.note('일반 액트 지도에 입장하세요.');
        const rows=run.objects.entries;
        const existing=rows.find(e=>Object.hasOwn(fieldPlays,e.kind));
        if (existing && existing.phase!=='ready') return this.note('이미 시작한 사건이 있어요. 새 지도에서 시도하세요.');
        const [kind,play]=value.split('/');
        const spot=this.testFieldSpot(owner,existing,kind);
        if (!spot) return this.note('배치할 자리가 없어요. 새 지도에서 시도하세요.');
        const roll=this.testFieldSeed(run.objects.seed,spot.id,kind,play);
        if (roll===undefined) return this.note('사건 등급을 뽑지 못했어요.');
        const {id,gx,gy,roomId}=spot;
        rows[rows.indexOf(spot)]={id,gx,gy,roomId,kind,play,procession:1,encounterRoll:roll,phase:'ready',wave:0,remainingMs:0};
        this.note('사건 배치 완료. 전체 탐색으로 진행하거나 현장에서 시작하세요.');
    }

    testFieldSpot(owner,existing,kind) {
        const {entries,pendingId}=owner.actExploration.objects;
        if (existing) {
            if (existing.id===pendingId || (existing.kind==='ambush' && kind!=='ambush')) return;
            return existing;
        }
        const distance=r=>Math.abs(r.gx-owner.gridPlayer.gx)+Math.abs(r.gy-owner.gridPlayer.gy);
        const spots=entries.filter(r=>r.phase==='ready' && r.id!==pendingId);
        return spots.sort((a,b)=>distance(a)-distance(b))[0];
    }

    testFieldSeed(seed,id,kind,play) {
        for(let i=0;i<1000;i++) {
            const roll=encounterSeed(seed+i,kind+'/'+id);
            const result=encounterRoll({kind,encounterRoll:roll});
            if(result && !!result.unique===(play==='devour'))return roll;
        }
    }

    storyEncounterRow(unique) {
        const buttons=['sap','birth','sky'].map(key=>
            this.button(storyHuntNames[key][unique ? 1 : 0],()=>this.prepareStoryEncounter(key,unique)));
        return this.row([this.el('label',{textContent:unique?'고유 사건':'시즌 사건'}),...buttons]);
    }

    combatSection() {
        const god = this.el('input', { type: 'checkbox', id: 'dtp-god', onchange: () => this.toggleGodMode(god.checked) });
        // 2026-11-19 연출 보강(보스 처치, 정예 죽음, 드랍 착지, 이야기와 보스 입장의 띠)을 끄고 켜서 같은 싸움에서 견준다. 저장하지 않는다.
        const cinema = this.el('input', { type: 'checkbox', id: 'dtp-cinema', checked: this.deps.uiDisplay.richPresentation(),
            onchange: () => this.note(this.deps.uiDisplay.setTestPresentation(cinema.checked) ? '연출 보강 켬' : '연출 보강 끔') });
        // 모든 보스 입장은 처음 만난 입장으로, 모든 보스 처치는 전체 마무리로 카메라가 움직인다(2026-11-19). 저장하지 않는다.
        const fullShots = this.el('input', { type: 'checkbox', id: 'dtp-cinema-full', checked: this.deps.uiDisplay.fullCutscenes(),
            onchange: () => this.note(this.deps.uiDisplay.setTestFullCutscenes(fullShots.checked) ? '컷씬 전체판 고정 켬' : '컷씬 전체판 고정 끔') });
        const soundRunes = this.soundRuneSelect();
        return this.section('전투', [
            this.row([this.el('label', { htmlFor: 'dtp-god' }, [god, ' 무적(생명력 유지)'])]),
            this.row([this.el('label', { htmlFor: 'dtp-cinema' }, [cinema, ' 연출 보강']),
                this.el('label', { htmlFor: 'dtp-cinema-full' }, [fullShots, ' 컷씬 전체판 고정'])]),
            this.row(SPEEDS.map(value => this.button(`×${value}`, () => this.setSpeed(value), { dataset: { speed: String(value) } }))),
            this.fieldTestRow(), this.storyEncounterRow(false), this.storyEncounterRow(true),
            this.row([this.button('시즌 제작 재료 10개씩',()=>{
                for (const key of storyMaterials) this.deps.awardCurrency(key,10);
                this.note('제작실 재화 보관함에 재료를 넣었어요.');
            })]),
            // 잔잔한 사건(js/combat-incidents.js): 지금 싸우는 무리 곁에 슬라임을 바로 세운다
            this.row([this.el('label', { textContent: '사건' }), this.button('금빛 슬라임', () => this.spawnCritter(false)), this.button('무지갯빛 슬라임', () => this.spawnCritter(true)),
                this.button('하품', () => this.note(this.deps.combatIncidents.testYawn() ? '세계수가 하품을 했습니다' : '지금 싸우는 몬스터가 없습니다')),
                this.button('잠든 무리', () => this.note(this.deps.combatIncidents.testSleep() ? '지금 방의 몬스터가 잠들었습니다' : '지금 싸우는 몬스터가 없습니다')),
                this.button('길 잃은 몬스터', () => this.note(this.deps.combatIncidents.testStray() ? '길 잃은 몬스터를 세웠습니다' : '바꿀 몬스터나 가 본 다른 액트가 없습니다')),
                this.button('별똥별', () => this.note(this.deps.combatIncidents.testStar() ? '별똥별을 떨어뜨렸습니다' : '방 단위 지도의 방에서만 됩니다')),
                this.button('사냥 도전', () => this.note(this.deps.combatIncidents.testChallenge() ? '사냥 도전을 열었습니다' : '방 단위 지도의 방에서만, 하나씩 됩니다')),
                this.button('세계수의 숨결', () => this.note(this.deps.combatIncidents.testBreath() ? '세계수의 숨결이 깃들었습니다' : '숨결을 부르지 못했습니다')),
                this.button('유성우', () => this.note(this.deps.combatIncidents.testShower() ? '유성우를 떨어뜨렸습니다' : '방 단위 지도의 방에서만 됩니다')),
                this.button('수액 잔치', () => this.note(this.deps.combatIncidents.testFeast() ? '황금 수액 잔치를 열었습니다' : '지금 방에 보통 몬스터가 없습니다'))]),
            this.row([this.el('label', { textContent: '타격음별 룬' }), soundRunes, this.button('장착', () => this.equipGem(soundRunes.value)), this.button('다음', () => this.nextSoundRune(soundRunes))])
        ]);
    }

    spawnCritter(rainbow) {
        this.note(this.deps.combatIncidents.testSpawn(rainbow) ? '수액 슬라임을 세웠습니다' : '지금 방에서 싸우는 무리가 없습니다');
    }

    progressSection() {
        const acts = this.el('select', { id: 'dtp-act' }, this.deps.STORY_ACTS.map(act => this.el('option', { value: String(act.order), textContent: `액트 ${act.displayAct}, ${act.title}` })));
        const zones = this.el('select', { id: 'dtp-zone' }, this.testZones.map(([name], index) => this.el('option', { value: String(index), textContent: name })));
        return this.section('진행', [
            this.row([this.button('레벨 +1', () => this.addLevels(1)), this.button('레벨 +5', () => this.addLevels(5)), this.button('레벨 +20', () => this.addLevels(20))]),
            this.row([acts, this.button('이동', () => this.travelToAct(Number(acts.value)))]),
            this.row([zones, this.button('시험 입장', () => this.enterTestZone(Number(zones.value)))]),
            this.row([this.button('그루터기 함 받기', this.grantStumpBox), this.button('씨앗 +8', this.giveStumpItems), this.button('함 성장 +100', this.growStumpBox)]),
            this.row([this.button('고유 액막이 셋', this.giveUniqueWards), this.button('완전한 코어', () => { this.deps.coreItems.keep(this.deps.coreItems.rollPerfect()); this.refresh(); this.note('완전한 코어 1개'); })])
        ]);
    }

    // 루프 전환 연출(modules/ui/loop-cinematic-view.mjs): 지금 게임 위에 상태를 바꾸지 않고 틀어 보거나(직업 단계 없이 지금 직업으로 접붙인다),
    // 게임의 루프 조건 함수로 정산 카드까지 가서 실제 버튼, 초기화, 연출, 해금, 직업 창을 끝까지 해 본다.
    loopCineSection() {
        const play = mode => this.note(this.deps.loopCinematic?.preview(mode) ? '루프 연출 재생' : '지금은 틀 수 없습니다');
        return this.section('루프 연출', [
            this.row([this.button('첫 루프 연출 보기', () => play('full')), this.button('짧은 연출 보기', () => play('short'))]),
            this.row([this.button('루프 조건 채우기', this.fillLoopCondition)])
        ]);
    }

    /** 이번 루프의 혼돈 목표 층을 깬 것으로 기록하고, 마지막 층을 깰 때 부르는 루프 조건 함수를 부른다. */
    fillLoopCondition() {
        const game = this.deps.game, season = game.season || 1, cap = Math.min(20, this.deps.getSeasonAbyssDepthCap(season));
        if (game.pendingLoopReady || game.pendingLoopDecision || game.pendingLoopHeroSelection) return this.note('이미 루프 정산 중입니다');
        game.abyssClearedDepths = [...new Set([...(game.abyssClearedDepths || []), cap])];
        game.loopProgressCurrent.bestAbyssDepth = Math.max(game.loopProgressCurrent.bestAbyssDepth || 0, cap);
        if (cap >= 20) game.loopProgressCurrent.chaos20Cleared = true;
        game.maxZoneId = Math.max(game.maxZoneId || 0, this.deps.ABYSS_START_ZONE_ID + cap - 1);
        this.deps.handleSeasonLoopConditionMet();
        this.note('루프 조건 채움(혼돈 ' + cap + '층)');
    }

    // 경매장(js/auction-house-ui.js): 루프 20 전의 저장에서도 바로 써 보고, 구간을 넘겨 판매와 새 매물을 곧장 보고, 5분씩 넘겨 매물이 놓이고 내려가는 것을 본다.
    auctionSection() {
        return this.section('경매장', [this.row([this.button('경매장 열기', this.openTestAuction), this.button('다음 시세 구간', this.nextAuctionBucket),
            this.button('5분 뒤', this.auctionClockAhead), this.button('재료 채우기', this.fillAuctionMaterials)])]);
    }

    openTestAuction() {
        const game = this.deps.game, unlocked = game.contentProgression.unlocked;
        if (game.season < 20) { game.season = 20; game.contentProgression.highestLoop = Math.max(game.contentProgression.highestLoop, 20); }
        for (const id of ['market', 'auction']) if (!this.deps.contentProgression.isUnlocked(id, game)) unlocked.push(id);
        this.deps.contentProgression.sync(game);
        this.deps.checkUnlocks();
        this.deps.marketUi.open('auction');
        this.note('경매장 열기');
    }

    nextAuctionBucket() { this.moveAuctionClock(this.deps.auctionHouse.rules.bucketMs); }

    auctionClockAhead() { this.moveAuctionClock(300000); }

    // The auction clock is max(now, lastAt): moving lastAt ahead by ms moves the market that far (it stays there until real time passes it).
    moveAuctionClock(ms) {
        const state = this.deps.game.auction;
        if (!this.deps.auctionHouse.isUnlocked(this.deps.game)) return this.note('경매장이 아직 열리지 않았습니다');
        state.lastAt = Math.max(state.lastAt, Date.now()) + ms;
        this.deps.auctionHouseUi.render(true);
        this.refresh();
        this.note(`시세 구간 ${state.bucket}`);
    }

    fillAuctionMaterials() {
        for (const key of this.deps.auctionHouse.rules.materials.keys) this.deps.awardCurrency(key, 50);
        this.deps.awardCurrency('formlessDew', 500);
        this.deps.auctionHouseUi.render(true);
        this.refresh();
        this.note('재료 50개씩, 이슬 500');
    }

    status() {
        const line = this.root && this.root.querySelector('.dtp-status');
        if (!line) return;
        const fx = this.deps.game.settings.skillFxStyle === 'original' ? '원본' : '리메이크';
        line.textContent = `${this.deps.PLAYER_CLASS_DEFS[this.deps.game.selectedClassId]?.label || '-'}, ${this.deps.game.activeSkill}${this.deps.game.mobilitySkill ? ' + ' + this.deps.game.mobilitySkill : ''}, ${this.weaponLabel()}, Lv.${this.deps.game.level}, 이펙트 ${fx}, ×${this.speed}`;
    }

    weaponLabel() {
        const weapon = this.deps.getWeaponCategoryId(this.deps.game.equipment['무기']) || this.deps.HANA_WEAPON_COMBOS.classWeapons[this.deps.getHeroAppearanceId()];
        return this.deps.WEAPON_CATEGORIES[weapon]?.name || '-';
    }

    mount() {
        const panel = this.el('div', { className: 'dtp-panel', hidden: true }, [
            this.el('header', {}, [this.el('strong', { textContent: '🧪 테스트 패널' }), this.button('닫기', () => { panel.hidden = true; })]),
            this.el('p', { className: 'dtp-status' }),
            this.characterSection(), this.stageSection(), this.gemSection(), this.combatSection(), this.progressSection(), this.loopCineSection(), this.auctionSection(),
            this.el('p', { className: 'dtp-hint', textContent: '로컬 테스트 전용, 이 세이브에 바로 반영됩니다. 새 게임은 런처 2번(임시 세이브)으로.' })
        ]);
        const toggle = this.button('🧪 테스트', () => { panel.hidden = !panel.hidden; this.status(); }, { className: 'dtp-toggle' });
        this.root = this.el('div', { id: 'dev-test-panel' }, [this.el('style', { textContent: STYLE }), toggle, panel]);
        this.deps.document.body.append(this.root);
        this.setSpeed(1);
        this.status();
    }

    init() { if (this.isEnabled() && !this.root) this.mount(); }

    dispose() {
        this.generation++;
        this.deps.document.removeEventListener('DOMContentLoaded', this.init);
        this.deps.clearInterval(this.godTimer);
        this.godTimer = null;
        this.root?.remove();
        this.root = null;
    }
}
