import { nextGoalBuildTabAction } from './goal-actions.mjs';
import { nextGoalWithMapAct } from './goal-actions.mjs';
import { nextGoalClampCount } from './goal-actions.mjs';

export const GOAL_RULES = [
    {
        // 첫 루프의 시작 무기가 가방에서 장착을 기다린다(js/combat-kill-rewards.js grantLoopStarterWeaponOnFirstKill)
        id: 'first-weapon-equip',
        priority: 850,
        matches(env, g) {
            const id = g.starterWeaponTutorialPending;
            return id != null && (g.inventory || []).some(item => item && item.id === id);
        },
        build(env, g) {
            const item = g.inventory.find(row => row && row.id === g.starterWeaponTutorialPending);
            return nextGoalBuildTabAction(env, {
                id: 'first-weapon-equip', weaponId: item.id, type: 'progression', categoryLabel: env.deps._t('첫 무기'),
                title: env.deps._t('{name} 장착', { name: env.deps._t(item.name) })
            }, env.deps._t('장비 열기'), 'tab-items');
        }
    },
    {
        // 1순위: 진행을 막는 선택/수령 대기.
        id: 'pending-choice',
        priority: 1000,
        matches(env, g) {
            return !!(g.pendingLoopHeroSelection || g.pendingLoopDecision || g.pendingLoopReady);
        },
        build(env, g) {
            if (g.pendingLoopHeroSelection) {
                return {
                    id: 'pending-hero-select',
                    type: 'blocking',
                    categoryLabel: env.deps._t('필수 선택'),
                    title: env.deps._t('새 루프 직업 선택'),
                    mandatory: true
                };
            }
            let goal = {
                id: 'pending-loop-advance',
                type: 'blocking',
                categoryLabel: env.deps._t('필수 선택'),
                title: env.deps._t('다음 루프 진행 선택'),
                description: env.deps._t('진행 또는 이번 루프 유지'),
                mandatory: true
            };
            return nextGoalBuildTabAction(env, goal, env.deps._t('루프 화면 열기'), 'tab-season');
        }
    },
    {
        // 액트 클리어 보상 미수령.
        id: 'claim-act-reward',
        priority: 900,
        matches(env, g) {
            return env.deps.getAvailableActRewardZoneIds(g).length > 0;
        },
        build(env, g) {
            let count = env.deps.getAvailableActRewardZoneIds(g).length;
            let goal = {
                id: 'claim-act-reward',
                stage: `n${count}`,
                type: 'claim',
                categoryLabel: env.deps._t('보상'),
                title: env.deps._t('액트 보상 선택'),
                description: env.deps._t('남은 보상 {count}개', { count }),
                mandatory: true
            };
            // 보상 선택은 세계 지도에서 그 액트를 고른 설명 칸에 있다(js/world-map-ui.js, actionMapAct).
            return nextGoalWithMapAct(nextGoalBuildTabAction(env, goal, env.deps._t('액트 보상 열기'), 'tab-map', 'map-explore-atlas'), env.deps.getAvailableActRewardZoneIds(g)[0]);
        }
    },
    {
        // 2순위: 스토리 액트 진행.
        id: 'story-progress',
        priority: 700,
        matches(env, g) {
            if (typeof env.deps.LAST_STORY_ZONE_ID === 'undefined') return false;
            if (g.pendingLoopHeroSelection) return false;
            return nextGoalClampCount(g.maxZoneId) <= env.deps.LAST_STORY_ZONE_ID;
        },
        build(env, g) {
            let frontier = Math.min(nextGoalClampCount(g.maxZoneId), env.deps.LAST_STORY_ZONE_ID);
            let zone = (typeof env.deps.getZone === 'function') ? env.deps.getZone(frontier) : null;
            if (!zone || !zone.name) return null;
            let act = (typeof env.deps.getStoryActByZoneId === 'function') ? env.deps.getStoryActByZoneId(frontier) : null;
            const title = nextGoalStoryTitle(env, act, zone);
            let onFrontier = nextGoalClampCount(g.currentZoneId) === frontier && Number(g.currentZoneId) === frontier;
            let goal = {
                id: `story-zone-${frontier}`, frontier,
                type: 'progression',
                categoryLabel: g.season>1 ? env.deps._t('{n}루프',{n:g.season}) : env.deps._t('이야기'),
                title,
                description: onFrontier ? '' : env.deps._t('지도에서 {zone} 선택', { zone: env.deps._t(zone.name) })
            };
            if (onFrontier) {
                goal.current = Math.max(0, Math.min(100, Math.floor(Number(g.runProgress) || 0)));
                goal.target = 100;
                goal.progressPct = goal.current;
                // 진행 상태는 바로만 보여 주고, 목표 카드의 중복 수치 문구는 생략한다.
                goal.progressText = '';
            }
            return nextGoalWithMapAct(nextGoalBuildTabAction(env, goal, env.deps._t('지도 열기'), 'tab-map', 'map-explore-atlas'), frontier);
        }
    },
    {
        // 3순위: 현재 루프의 필수 돌파 목표(혼돈/혼돈 심화, 우주계 대체 경로 포함).
        id: 'loop-requirement',
        // 우주계는 루프의 대체 진행 경로다. 아직 현재 루프 조건이 남아 있다면
        // 엔드게임 장기 목표보다 먼저 보여 플레이어가 당장 해야 할 일을 잃지 않게 한다.
        priority: 950,
        matches(env, g) {
            if (typeof env.deps.LAST_STORY_ZONE_ID === 'undefined' || typeof env.deps.getSeasonAbyssDepthCap !== 'function') return false;
            return nextGoalClampCount(g.maxZoneId) > env.deps.LAST_STORY_ZONE_ID;
        },
        build(env, g) {
            let season = Math.max(1, Math.floor(Number(g.season) || 1));
            let cap = Math.max(1, Math.floor(env.deps.getSeasonAbyssDepthCap(season)));
            const paths = env.deps.getAvailableLoopAdvancePaths(season);
            if (paths.length) {
                let goal = {
                    id: 'loop-requirement-met',
                    stage: `season-${season}`,
                    type: 'progression',
                    categoryLabel: env.deps._t('{n}루프',{n:season}),
                    title: env.deps._t('다음 루프 진행 가능'),
                    description: paths.map(p=>p==='chaos'?env.deps._t('혼돈 돌파'):env.deps._t('에니프론 돌파')).join(' / '),
                    progressPct:100
                };
                return nextGoalBuildTabAction(env, goal, env.deps._t('루프 화면 열기'), 'tab-season');
            }
            let progress = (g.loopProgressCurrent && typeof g.loopProgressCurrent === 'object') ? g.loopProgressCurrent : {};
            const depth = (g.abyssClearedDepths || []).reduce((n,v)=>Math.max(n,nextGoalClampCount(v)),0);
            const best = Math.min(cap, Math.max(depth,cap >= 20 ? nextGoalClampCount(progress.bestAbyssDepth) : 0));
            let goal = {
                id: `loop-chaos-${cap}`,
                stage: `season-${season}`,
                type: 'progression',
                categoryLabel: env.deps._t('{n}루프',{n:season}),
                title: env.deps._t(cap > 20 ? '혼돈 심화 {n}층 돌파' : '혼돈 {n}층 돌파', { n: cap }),
                current: best,
                target: cap,
                progressText: env.deps._t('이번 루프 최고 {floor}층', { floor: best })
            };
            return nextGoalBuildTabAction(env, goal, env.deps._t(cap>20?'혼돈 심화 열기':'혼돈 열기'), 'tab-map', env.CHAOS_EXPLORE_SUBTAB);
        }
    },
    {
        // 6순위: 자유 성장 — 혼돈 심화 기록의 다음 이정표(5층 단위).
        id: 'endless-chaos-record',
        priority: 200,
        matches(env, g) {
            void g;
            return typeof env.deps.getHighestUnlockedEndlessChaosDepth === 'function'
                && env.deps.getHighestUnlockedEndlessChaosDepth() >= 21;
        },
        build(env, g) {
            void g;
            let best = Math.floor(env.deps.getHighestUnlockedEndlessChaosDepth());
            let target = (Math.floor(best / 5) + 1) * 5;
            let goal = {
                id: `endless-chaos-${target}`,
                type: 'record',
                categoryLabel: env.deps._t('기록 갱신'),
                title: env.deps._t('혼돈 심화 {n}층 도달', { n: target }),
                current: best,
                target,
                progressText: env.deps._t('현재 최고 {floor}층', { floor: best })
            };
            return nextGoalBuildTabAction(env, goal, env.deps._t('혼돈 열기'), 'tab-map', env.CHAOS_EXPLORE_SUBTAB);
        }
    },
].sort((a, b) => b.priority - a.priority);

function nextGoalStoryTitle(env, act, zone) {
    return act && act.bossName ? env.deps._t('{zone}의 보스 {boss} 처치', { zone: env.deps._t(zone.name), boss: env.deps._t(act.bossName) }) : env.deps._t('{zone} 돌파', { zone: env.deps._t(zone.name) });
}
