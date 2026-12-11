/** Native SDK boundary. Capture the bridge once per application bootstrap. No game/save dependencies. */

// 유료 기능(사용자 결정 2026-12-11, docs/release-procedure.md 0절): 앱은 무료이고 사망 뒤 대기 없애기(noDeathWait)와 방치 한도 늘리기
// (longerIdle)를 판다. 스팀판(데스크톱 앱)에는 모두 들어 있다. 구매는 산 플랫폼에서만 인정하고 저장 파일에 적지 않는다(저장은 스팀과 앱이 공유해도
// 결제는 따로). 앱의 구매 확인(구글 플레이 결제)은 아직 없어 앱과 웹은 아무것도 갖지 않는다.
const PAID_FEATURES = Object.freeze(['noDeathWait', 'longerIdle']);

export function createAppPlatform({ capacitor, desktop = null, parseUrl }) {
    const android = capacitor?.isNativePlatform() === true;
    const active = android || !!desktop;
    const app = android ? capacitor.registerPlugin('App') : null;
    const browser = android ? capacitor.registerPlugin('Browser') : null;
    async function openOAuth(url) {
        const target = parseUrl(url);
        if (target.protocol !== 'https:') throw new Error('안전하지 않은 인증 주소입니다.');
        if (desktop) await desktop.openExternal(target.href);
        else await browser.open({ url: target.href });
    }
    const owned = new Set(desktop ? PAID_FEATURES : []);
    function owns(feature) {
        if (!PAID_FEATURES.includes(feature)) throw new Error(`unknown paid feature: ${feature}`);
        return owned.has(feature);
    }
    return Object.freeze({ active, android, desktop, app, browser, openOAuth, owns, redirectUrl: 'rignin://auth/callback' });
}
