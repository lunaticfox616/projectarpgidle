import { questPaid } from '../state/npc-quests.mjs';
import { SKY_TOWER_REWARDS } from '../data/sky-tower-limit.mjs';

/** domain/sky-tower-rules: native owner; state is read from the supplied current-game port. */
export class SkyTowerRules {
    constructor(deps, data, { sky, progress }) {
        this.deps = deps;
        this.data = data;
        this.sky = sky;
        this.progress = progress;
        this.getSkyTowerRemainingClears = this.getSkyTowerRemainingClears.bind(this);
        this.maybeUnlockSkyTowerFromChaos20 = this.maybeUnlockSkyTowerFromChaos20.bind(this);
        this.canEnterSkyTower = this.canEnterSkyTower.bind(this);
        this.getSkyTowerTier = this.getSkyTowerTier.bind(this);
        this.getSkyTowerRewardAmount = this.getSkyTowerRewardAmount.bind(this);
        this.getSkyStoneReductionPct = this.getSkyStoneReductionPct.bind(this);
        this.getSkyStoneNextCost = this.getSkyStoneNextCost.bind(this);
        this.getSkyTowerGemBoostLevel = this.getSkyTowerGemBoostLevel.bind(this);
        this.getSkyTowerGemBoostCost = this.getSkyTowerGemBoostCost.bind(this);
    }

    getSkyTowerRemainingClears() {
        return Math.max(0, this.sky.getSkyTowerLoopClearLimit() - this.progress.getClearedSkyTowerFloor(this.deps.game));
    }

    *maybeUnlockSkyTowerFromChaos20() {
        let st = this.sky.ensureSkyTowerState();
        if (!st.unlocked && (this.deps.game.season || 1) >= 15 && this.progress.hasCurrentLoopChaos20Clear()) {
            st.unlocked = true;
            if ((this.deps.canAddLog ? 'function' : 'undefined') === 'function') (yield { kind: 'addLog', args: [this.deps._t('☁️ 창공의 탑이 열렸습니다. 이후 루프에서는 혼돈 입성부터 도전할 수 있습니다.'), 'loot-unique'] });
            return true;
        }
        return false;
    }

    canEnterSkyTower() {
        let st = this.sky.ensureSkyTowerState();
        return !!st.unlocked && this.progress.hasCurrentLoopChaosAccess();
    }

    getSkyTowerTier(floor) {
        let safeFloor = Math.max(1, Math.floor(floor || 1));
        if (safeFloor <= 15) return 32 + safeFloor;
        if (safeFloor <= 30) return 47 + Math.floor((safeFloor - 15) * 0.8);
        return 48 + Math.floor((safeFloor - 1) * 0.38);
    }

    getSkyTowerRewardAmount(floor) {
        let safeFloor = Math.max(1, Math.floor(floor || 1));
        const { blockSize, base, perBlock, maxBase, milestone } = SKY_TOWER_REWARDS;
        const amount = Math.min(maxBase, base + perBlock * Math.floor((safeFloor - 1) / blockSize));
        return safeFloor % blockSize === 0 ? amount * milestone : amount;
    }

    getSkyStoneReductionPct() {
        const level = this.deps.game.skyTower?.skyStone?.level || 0;
        return Math.max(0, Math.min(75, Math.floor(level * 5) + (questPaid(this.deps.game,'weight') ? 2 : 0)));
    }

    getSkyStoneNextCost() {
        const lv = this.deps.game.skyTower?.skyStone?.level || 0;
        return 20 + lv * 10;
    }

    getSkyTowerGemBoostLevel(skillName) {
        const level = this.deps.game.skyTower?.gemBoosts?.[skillName] || 0;
        return Math.max(0, Math.min(this.sky.getSkyTowerGemBoostMaxLevel(), Math.floor(level)));
    }

    getSkyTowerGemBoostCost(skillName) {
        let lv = this.getSkyTowerGemBoostLevel(skillName);
        return SKY_TOWER_REWARDS.runeCosts[lv] || 999999;
    }
}
