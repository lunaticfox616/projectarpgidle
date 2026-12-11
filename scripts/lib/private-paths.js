// Files that never go into the public repo. scripts/publish-github.cjs splits them out; scripts/setup-worktree.js copies the game's
// ones into a fresh worktree from a sibling.
// Changing PRIVATE_PATHS rewrites public history: the next publish run then stops and needs --force-public.
const PRIVATE_PATHS = Object.freeze(['assets/playable/hana', 'assets/summon/hana', 'docs/skill-assets-hana/reference']);
// Files put into the private repo by hand (never in any public commit, so never in rignin-next): kept as they are on every sync.
const HAND_PRIVATE_PATHS = Object.freeze([
    'assets/stage-vfx/vfx.png', 'assets/stage-vfx/vfx2.png', 'assets/stage-vfx/vfx3.png',
    'assets/stage-vfx/pack-atlas.png', 'assets/enemies/forest-dwellers'
]);

// 출시 묶음(웹 dist, 안드로이드 www, PC)에 반드시 들어가야 하는 비공개 그림: 게임이 불러온다(STAGE_SKILL_VFX.files,
// stage-skill-pack-effects.mjs). 하나라도 없으면 스킬 이펙트가 빠진 게임이 조용히 만들어지므로 묶음 만들기를 멈춘다(2026-12-11).
const RUNTIME_PRIVATE_ART = Object.freeze([
    'assets/stage-vfx/vfx.png', 'assets/stage-vfx/vfx2.png', 'assets/stage-vfx/vfx3.png', 'assets/stage-vfx/pack-atlas.png'
]);
// 게임이 더 이상 불러오지 않는 비공개 그림(Hana 캐릭터·소환수, 숲 주민): 라이선스가 팀 내부용이라 출시 묶음에서 뺀다(2026-12-11).
const UNSHIPPED_PRIVATE_ART = Object.freeze(['assets/playable/hana', 'assets/summon/hana', 'assets/enemies/forest-dwellers']);

/** Shipped private art missing under base (a checkout, dist or www). @returns {string[]} */
function missingRuntimePrivateArt(base) {
    const fs = require('node:fs'), path = require('node:path');
    return RUNTIME_PRIVATE_ART.filter(rel => !fs.existsSync(path.join(base, rel)));
}

module.exports = { PRIVATE_PATHS, HAND_PRIVATE_PATHS, RUNTIME_PRIVATE_ART, UNSHIPPED_PRIVATE_ART, missingRuntimePrivateArt };
