import { createDisplay } from './browser/display.mjs';
import { stageArtMode } from './common/stage-art-scale.mjs';
// This adapter goes away when bootstrap and display consumers import the application instance.
function readPreview(window) {
    const params = typeof window.URLSearchParams === 'function' ? new window.URLSearchParams(window.location?.search) : null;
    const preview = params?.get('preview');
    const pcPreview = preview === 'pc-simple' && params.get('stage') === '1' && window.document?.documentElement?.dataset?.stageArt === '16px';
    return { preview, pcPreview, mobilePreview: preview === 'portrait' || pcPreview };
}

const { preview, pcPreview, mobilePreview } = readPreview(window);
const compactWorldMap = mobilePreview || appPlatform.android;
if (pcPreview) document.body.dataset.playPreview = preview;
if (compactWorldMap) document.body.setAttribute('data-compact-world-map', '');
const uiDisplay = createDisplay({ window, document, mobilePreview, pcPreview }, {
    compactWorldMap,
    mobileSplitBattle: stageArtMode(window.location, window.URLSearchParams, document.documentElement?.dataset?.stageArt) !== 'original',
    getState: () => game,
    normalizeScale: value => normalizeUiScale(value),
    translate: (...args) => _t(...args),
    save: options => saveGame(options)
});
safeExposeGlobals({ uiDisplay, applyUiSkin: uiDisplay.applyUiSkin, applyHighContrast: uiDisplay.applyHighContrast,
    applyLoadedSaveLook: uiDisplay.applyLoadedSaveLook, applyChatMessageSize: uiDisplay.applyChatMessageSize });
// Preserve the existing defer-script/DOMContentLoaded contract, including the headless game VM.
uiDisplay.start({ waitForDomReady: true });
