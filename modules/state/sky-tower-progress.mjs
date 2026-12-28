import { clearedSkyFloor, skyClimbLimit, skyEntryFloor } from '../common/sky-tower.mjs';
import { SKY_TOWER_REWARDS } from '../data/sky-tower-limit.mjs';

// 입장 가능 층과 선택한 층은 돌파 기록과 남은 등반권에 맞춘다.
export function normalizeSkyFloors(tower, limit) {
    const records = Array.isArray(tower.clearedFloors) ? tower.clearedFloors : [];
    // Discard impossible records rather than crediting the entire loop budget for a corrupt high floor.
    const floors = new Set(records.map(Number).filter(n => Number.isSafeInteger(n) && n > 0 && n <= limit));
    const cleared = clearedSkyFloor({ clearedFloors: [...floors], highestFloor: tower.highestFloor <= limit ? tower.highestFloor : 1 });
    if (cleared > 0) floors.add(cleared);
    tower.clearedFloors = [...floors].sort((a, b) => a - b);
    tower.highestFloor = skyEntryFloor(cleared, limit);
    const selected = Number(tower.currentFloor);
    tower.currentFloor = Number.isSafeInteger(selected) ? Math.max(1, Math.min(selected, tower.highestFloor)) : 1;
}

/** state/sky-tower-progress: native owner; state is read from the supplied current-game port. */
export class SkyTowerProgressState {
    constructor(deps, data, { progress }) {
        this.deps = deps;
        this.data = data;
        this.progress = progress;
        this.createDefaultSkyTowerState = this.createDefaultSkyTowerState.bind(this);
        this.ensureSkyTowerState = this.ensureSkyTowerState.bind(this);
        this.normalizeSkyTowerGemBoosts = this.normalizeSkyTowerGemBoosts.bind(this);
        this.getSkyTowerLoopClearLimit = this.getSkyTowerLoopClearLimit.bind(this);
        this.normalizeSkyTowerResult = this.normalizeSkyTowerResult.bind(this);
        this.getSkyStoneMaxLevel = this.getSkyStoneMaxLevel.bind(this);
        this.getSkyTowerGemBoostMaxLevel = this.getSkyTowerGemBoostMaxLevel.bind(this);
    }

    createDefaultSkyTowerState() {
        return {
            climbVersion: 1,
            legacyFirstClear: false,
            legacySkyPinnacle: false,
            unlocked: false,
            highestFloor: 1,
            currentFloor: 1,
            clearedFloors: [],
            lastResult: null,
            condensedPower: 0,
            skyStone: { crafted: false, level: 0 },
            gemBoosts: {}
        };
    }

    ensureSkyTowerState(owner = this.deps.game) {
        let st = (owner && owner.skyTower && typeof owner.skyTower === 'object') ? owner.skyTower : (owner.skyTower = this.createDefaultSkyTowerState());
        let currentSeason = Math.max(1, Math.floor((owner && owner.season) || 1));
        st.unlocked = !!st.unlocked;
        this.normalizeFloorProgress(st, currentSeason);
        this.normalizeSkyStone(st);
        this.normalizeSkyTowerGemBoosts(st);
        if (!st.unlocked && this.skyUnlockReached(owner, currentSeason)) st.unlocked = true;
        return st;
    }

    skyUnlockReached(owner, currentSeason) {
        return currentSeason > 15 || (currentSeason >= 15 && this.progress.hasCurrentLoopChaos20Clear(owner));
    }

    normalizeSkyTowerGemBoosts(st) {
        st.gemBoosts = (st.gemBoosts && typeof st.gemBoosts === 'object') ? st.gemBoosts : {};
        Object.keys(st.gemBoosts).forEach(name => {
            let lv = Math.max(0, Math.min(this.getSkyTowerGemBoostMaxLevel(), Math.floor(st.gemBoosts[name] || 0)));
            if (lv > 0) st.gemBoosts[name] = lv;
            else delete st.gemBoosts[name];
        });
    }

    getSkyTowerLoopClearLimit(owner = this.deps.game) { return skyClimbLimit(owner?.season); }

    normalizeSkyTowerResult(result, season) {
        if (!result || result.season !== season || !Number.isSafeInteger(result.floor) || result.floor < 1
            || !Number.isSafeInteger(result.condensedPower) || result.condensedPower < 0
            || !['first', 'repeat', 'practice'].includes(result.kind)) return null;
        return { season, floor: result.floor, kind: result.kind, condensedPower: result.condensedPower };
    }

    getSkyStoneMaxLevel() { return 15; }

    getSkyTowerGemBoostMaxLevel() { return SKY_TOWER_REWARDS.runeCosts.length; }

    normalizeFloorProgress(st, currentSeason) {
        normalizeSkyFloors(st, skyClimbLimit(currentSeason));
        st.lastResult = this.normalizeSkyTowerResult(st.lastResult, currentSeason);
        st.condensedPower = Math.max(0, Math.floor(st.condensedPower || 0));
    }

    normalizeSkyStone(st) {
        st.skyStone = (st.skyStone && typeof st.skyStone === 'object') ? st.skyStone : { crafted: false, level: 0 };
        st.skyStone.level = Math.max(0, Math.min(this.getSkyStoneMaxLevel(), Math.floor(st.skyStone.level || 0)));
        st.skyStone.crafted = !!st.skyStone.crafted || st.skyStone.level > 0;
    }
}
