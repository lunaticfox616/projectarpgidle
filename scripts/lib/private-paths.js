// Historical paths excluded by scripts/publish-github.cjs, including art no longer used in game builds.
// Changing PRIVATE_PATHS rewrites public history: the next publish run then stops and needs --force-public.
const PRIVATE_PATHS = Object.freeze(['assets/playable/hana', 'assets/summon/hana', 'docs/skill-assets-hana/reference']);
// Only these private files belong in new worktrees and game releases.
const PRIVATE_SKILL_SHEETS = Object.freeze([
    'assets/stage-vfx/vfx.png', 'assets/stage-vfx/vfx2.png', 'assets/stage-vfx/vfx3.png',
    'assets/stage-vfx/pack-atlas.png'
]);
// Hand-added files must survive a sync even if a game build no longer uses them.
const HAND_PRIVATE_PATHS = Object.freeze([...PRIVATE_SKILL_SHEETS, 'assets/enemies/forest-dwellers']);

module.exports = { PRIVATE_PATHS, HAND_PRIVATE_PATHS, PRIVATE_SKILL_SHEETS };
