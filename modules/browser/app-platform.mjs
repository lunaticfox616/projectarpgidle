import { AndroidNavigation } from './android-navigation.mjs';

/** Native SDK boundary. Capture the bridge once per application bootstrap. No game/save dependencies. */
export function createAppPlatform({ window, capacitor, desktop = null, parseUrl }) {
    const android = capacitor?.isNativePlatform() === true;
    const active = android || !!desktop;
    const app = android ? capacitor.registerPlugin('App') : null;
    const browser = android ? capacitor.registerPlugin('Browser') : null;
    const navigation = android ? AndroidNavigation.from(window, capacitor) : null;
    async function openOAuth(url) {
        const target = parseUrl(url);
        if (target.protocol !== 'https:') throw new Error('안전하지 않은 인증 주소입니다.');
        if (desktop) await desktop.openExternal(target.href);
        else await browser.open({ url: target.href });
    }
    return Object.freeze({ active, android, desktop, app, browser, navigation, openOAuth, redirectUrl: 'rignin://auth/callback' });
}
