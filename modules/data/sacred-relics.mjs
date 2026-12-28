// Source ids are shared by the equipment catalog, extra atlas roll and auction eligibility.
export const sacredFinds = [
    { name:'꺼지지 않는 장례등', slots:['목걸이'], reqTier:22, source:'apex_archbishop', chance:.03,
      baseId:'star_pendant', level:72, icon:'funeral-lamp', uniqueEffectKey:'funeralLamp',
      uniqueEffect:'이번 방에서 일으킨 가장 강한 점화를 보존합니다. 새로 마주치는 적에게 그 점화를 부여합니다.',
      stats:[{id:'igniteChance',min:20,max:30},{id:'fireFlatDmg',min:48,max:76},{id:'resF',min:22,max:35}] },
    { name:'베일라가 감은 눈', slots:['투구'], reqTier:24, source:'pinnacle_observer', chance:.05,
      baseId:'void_crown', level:80, icon:'veila-eye', uniqueEffectKey:'veilaEye',
      uniqueEffect:'보스에게 처음 피해를 준 순간부터 4초간 입힌 피해를 기록합니다. 이후 4초마다 그 피해를 재현합니다.',
      stats:[{id:'pctHp',min:12,max:20},{id:'critDmg',min:30,max:44},{id:'resChaos',min:15,max:23}] },
    { name:'낙과', slots:['무기'], reqTier:24, source:'woodsman', chance:.05,
      baseId:'apocalypse_greatblade', level:80, icon:'fallen-fruit', uniqueEffectKey:'fallenFruit',
      uniqueEffect:'주요 스킬의 재사용 대기시간 없음, 주요 스킬 사용 시 최대 생명력의 15% 소모.',
      stats:[{id:'flatDmg',min:75,max:110},{id:'pctHp',min:8,max:16},{id:'leech',min:.4,max:.7}] },
    { name:'어머니의 품', slots:['갑옷'], reqTier:22, source:'apex_devourer', chance:.03,
      baseId:'covenant_plate', level:72, icon:'mother-embrace', uniqueEffectKey:'motherEmbrace',
      uniqueEffect:'소환수 대신 피해를 받습니다. 소환수는 죽지 않으며 최대 생명력의 20%를 기본 피해로 얻습니다.',
      stats:[{id:'summonHpPct',min:12,max:21},{id:'flatHp',min:100,max:160},{id:'resAll',min:10,max:17}] }
];

const sacredKeys = /* @__PURE__ */ (() => new Set([
    'weaveOppositeBase','kaleidoscopeShield','wardString',
    'fateTwinRollSync','cosmosAlwaysFirstHit',
    ...sacredFinds.map(def => def.uniqueEffectKey)
]))();

// Legacy Woven Tree Rings retain the full-copy key. The 20s mask shares the ordinary steal effect.
export function isSacredRelic(item) {
    if (item?.rarity !== 'unique') return false;
    if (item.uniqueEffectKey === 'mirrorOppositeRing') return item.name === '엮인 나이테';
    if (item.uniqueEffectKey === 'esAmpAndRecoverOnCrit') return item.name === '황혼의 왕관' || item.uniqueEffectParams?.ampPct === 50;
    if (item.uniqueEffectKey === 'stealEliteTrait') return item.name === '무한한 허기' || !!item.uniqueEffectParams?.collect;
    return sacredKeys.has(item.uniqueEffectKey);
}

export function conflictingRelic(equipment, slot) {
    return Object.entries(equipment).find(([key, item]) => key !== slot && isSacredRelic(item))?.[1];
}
