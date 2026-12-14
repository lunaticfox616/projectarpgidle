// Visibility only. Purchase checks still use the minimum loop and prerequisites.
const PREVIEW_LOOPS = 5;

export function beyondUnlockPreview(targetLoop, currentLoop) {
    return targetLoop > currentLoop + PREVIEW_LOOPS;
}
