// Lanes open with their parent activity. No second point purchase or reset of old equipment.
export const workLoops=/* @__PURE__ */ Object.freeze({
    labyrinth:26,chaosRealm:19,underworld:20,oceanDepth:22,sap:27,beehive:29,
    colony:31,birth:34,sky:36,ember:40,ringRoute:42,harvest:46
});
export const regionChance=/* @__PURE__ */ Object.freeze({labyrinth:.035,chaosRealm:.025,underworld:.065,oceanDepth:.055,beehive:.12,colony:.045});
export const ringGrains=/* @__PURE__ */ Object.freeze([
    {name:'황금 길',key:'sapElbow',icon:'golden-joint',move:'sapBurst',attack:'수액 분출'},
    {name:'탄생',key:'palmTrace2',icon:'palm-overheat',move:'rootSnare',attack:'뿌리 올가미'},
    {name:'하늘',key:'skyDew',icon:'sky-dew',move:'starfall',attack:'별똥 비'}
]);
// The keeper opens with the most collected grain. Duplicate grains reveal its timing.
export function ringGuardSteps(grains) {
    return ringGrains.map((grain, i) => ({ ...grain, count: grains[i] }))
        .filter(grain => grain.count > 0).sort((a,b) => b.count - a.count);
}

// The board preview and the gatekeeper payout use the same one-per-kind bonus.
export const ringCompletionBonus = grains => ringGrains.every((_,i)=>grains[i]>0)
    ? [['reversedRing',1],['interlockedRings',1]] : [];
// Non-map spaces have no grain, so they must not advance the reward cycle.
export function ringGrainIndex(tiles,position,lap) {
    const mapsBefore = tiles.slice(0,position).filter(tile=>tile.kind==='map').length;
    return (mapsBefore+lap)%ringGrains.length;
}
export const nativeBaseProtected=['flatDmg','spellFlatDmg','baseBlockChance','flaskUtilSlots','projectileExtraChance','armor','evasion','energyShield'];
export const forgeWindows=/* @__PURE__ */ Object.freeze([
    ['chaosRealm','혼돈계','타락한 7줄 장비'],
    ['underworld','지하계','옵션 한 줄 +1등급, T20은 두 번 굴려 높은 값'],
    ['oceanDepth','심해','한 줄에 두 능력치'],
    ['labyrinth','고대 미궁','화석 복원 후 화석 전용 옵션 두 줄'],
    ['sap','황금 길의 끝','빈 기본 옵션에 한 줄 정착'],
    ['beehive','벌집','벌꿀로 고정된 옵션'],
    ['colony','군락지','같은 베이스의 장비 한 쌍'],
    ['birth','여섯 번의 탄생','문지기와 보스에게 바뀌는 접미어'],
    ['sky','함 안의 하늘','잠재 옵션 발현'],
    ['ember','잿불 터','타락한 장비 다시 세공'],
    ['ringRoute','나이테 원정','세 결 완주 시 맞물린 나이테 획득. 희귀 장비는 엇결로 드랍될 수 있음'],
    ['harvest','고급 수확','같은 계열로 한 줄 교체']
]);
