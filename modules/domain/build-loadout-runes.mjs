import { runePresetNormalizeRuneLoadout } from './rune-loadout-record.mjs';
import { runePresetCaptureRuneLoadout, runePresetApplyRuneLoadout, runePresetSameRuneLoadout } from './rune-loadout-choices.mjs';
import { runePresetInspectRuneLoadout } from './rune-loadout-inspection.mjs';

/** One rule/cache owner; callers supply state explicitly. No DOM, storage or current-game lookup. */
export function createRuneLoadouts(deps) {
    const env = { deps };

    // Before the split, an earned basic rune could occupy the only attack slot.
    const withRoles = (config, state) => {
        if (!config || config.equippedBasicSkill !== undefined || !deps.splitRoles?.PROMOTED_BASIC_SKILLS.includes(config.activeSkill)) return config;
        return { ...config, equippedBasicSkill: config.activeSkill, activeSkill: state.activeSkill };
    };
    return Object.freeze({
        normalize: runePresetNormalizeRuneLoadout,
        capture: state => runePresetCaptureRuneLoadout(env, state),
        apply: (config, state) => runePresetApplyRuneLoadout(withRoles(config, state), state),
        equals: (config, state) => runePresetSameRuneLoadout(env, withRoles(config, state), state),
        inspect: (config, state, stats) => runePresetInspectRuneLoadout(env, withRoles(config, state), state, stats)
    });
}
