import { seasonToolKeys } from './season-forge.mjs';
export const storyHuntNames={sap:['수액','마지막 공납'],birth:['고치','빈손'],sky:['가지','누가 뚜껑을 닫는가']};
// The older saved source id for the sap hunt is 'tribute'.
export const storyKeepsakes={
    sap:{name:'가장 낮은 가지',dropOnly:{type:'storyHunt',id:'tribute'}},
    birth:{name:'놓지 않은 손',dropOnly:{type:'storyHunt',id:'birth'}}
};
export const keepsakeChance=0.18;
export const storyPrizeChance = /* @__PURE__ */ Object.freeze({ normal: .06, focused: .12 });
export const storyFocusChance = .5;
/** One key per hunting reward, also used for stash discovery and the developer sampler. */
export const palmKeys = ['palmTrace2','palmTrace3','palmTrace4','palmTrace5','palmTrace6'];
// Percent per eligible variant, protected target or expedition grain. Never per kill.
export const materialOdds=/* @__PURE__ */ Object.freeze({birth:10,sap:5,sky:5,grain:10});
export const palmDecayPercent=10;
// Combat percentages, separate from the odds of changing a crafted affix tier.
export const palmPower = /* @__PURE__ */ Object.freeze({
    overheat:12, shield:15, shieldCap:3, leech:1.5, mirror:20, advance:12,
    nativeSeconds:2, ordinarySeconds:3,
    native:{greatsword:15,scimitar:14,shortbow:14,orb:14,flask:1,censer:12},
    mastery:{greatsword:15,scimitar:18,shortbow:25,orb:20,flask:10,censer:3}
});
export const storyPrizes = /* @__PURE__ */ Object.freeze({sap:'sapHeart',birth:'firstPalm',sky:'skySeed'});
export const storyMaterials = /* @__PURE__ */ (() =>
    Object.freeze(['sapElbow', ...palmKeys, 'skyDew', ...Object.values(storyPrizes),...seasonToolKeys]))();
export const circulation = ['store','return','shield','evade'];
export const storyArmor = ['투구','갑옷','장갑','신발','방패','허리띠'];

export const sapForks=['guard','edge','spring','crown'];
export const lessonNames={
    ember:'점화 전이',rekindle:'치명타로 점화 갱신',flare:'점화 피해 앞당기기',
    venom:'중독 3중첩 추가 피해',drain:'중독된 적에게서 회복',frost:'냉각된 적 추가 피해',
    arc:'감전된 적에게서 연쇄',cleave:'빈사 상태의 적 주위 타격'
};
export const palmLessons = /* @__PURE__ */ Object.keys(lessonNames);
export const skyPatterns=['fire','physical','cold','chaos','lightning','blaze','storm','cycle','white'];
export const sapBases=['sap_gate','sap_conduit'];
export const relationKeys=['resonance','feed','discipline'];
// Legacy saves only. Honor outstanding payments once, then remove the entry.
export const orderTargets={
    sap:sapBases,
    birth:['greatsword','scimitar','shortbow','orb','flask','censer'],
    sky:relationKeys
};
export const echoCounterMs=1400;
