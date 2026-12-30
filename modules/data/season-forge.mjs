export const recraftKeys=['unfinishedCocoon','reversedRing','interlockedRings'];
export const gearGrowthKeys=['sapElbow','sapHeart','palmTrace2','palmTrace3','palmTrace4','palmTrace5','palmTrace6','firstPalm','skyDew','skySeed'];
/** Common acquisition and crafting keys. Prices are per unit in formless dew. */
export const seasonTools={
    secondBark:{name:'두 번째 껍질',price:150,limit:2,icon:'second-bark',
        desc:'희귀 장비의 접두/접미 한도를 4칸과 2칸으로 변경. 기존 옵션 유지',guide:'여섯 번의 탄생을 완료하면 4.5% 확률로 얻습니다. 희귀 장비의 접두어와 접미어 한도를 4칸과 2칸으로 바꿉니다. 기존 줄은 유지합니다.'},
    rootInvasion:{name:'뿌리의 침범',price:200,limit:2,icon:'root-invasion',
        desc:'다른 부위 옵션 1종을 제작 후보에 추가. 재련 후에도 유지',guide:'고대 미궁 수호자가 5% 확률로 남깁니다. 다른 부위의 옵션 한 종류를 이 장비의 제작 후보에 추가합니다. 재련해도 유지됩니다.'},
    unfinishedCocoon:{name:'미완의 고치',price:50,limit:5,icon:'unfinished-cocoon',
        desc:'같은 종류의 후보 3개 중 1개로 교체. 실패 시 해당 줄 소실, 고치 재사용 불가',guide:'여섯 번의 탄생을 완료하면 12% 확률로 얻습니다. 지정한 줄과 같은 종류의 후보 세 개 중 하나를 선택합니다. 실패하면 그 줄이 사라지고 이 장비에는 고치를 다시 쓸 수 없습니다.'},
    emptyGrace:{name:'빈자리의 축복',price:300,limit:2,icon:'empty-grace',
        desc:'빈칸 1~3개 영구 봉인. 일반 옵션 수치가 각각 10%, 24%, 42% 증가',guide:'빈손을 완료하면 12% 확률로 얻습니다. 빈칸 1~3개를 영구히 닫고 일반 수치 옵션의 효과를 10%, 24%, 42% 높입니다. 고정 수치와 특수 옵션은 제외합니다.'},
    reversedRing:{name:'뒤집힌 나이테',price:40,limit:5,icon:'reversed-ring',
        desc:'일반 옵션 수치를 등급 범위 안에서 반전. 고정값과 범위 밖 수치 유지',guide:'함 안의 하늘에서 가지를 지키면 12% 확률로 얻습니다. 나이테 원정에서 세 결을 모아 문지기를 처치하면 1개를 얻습니다. 각 일반 옵션의 등급 안에서 최저값과 최고값을 기준으로 수치를 뒤집습니다. 고정된 줄과 범위를 벗어난 줄은 유지됩니다. 고급 수확 후에는 작물 3개로 같은 계열과 등급의 한 줄 교체도 가능합니다.'},
    twistedEmber:{name:'뒤틀린 잉걸',price:100,limit:3,icon:'twisted-ember',
        desc:'일반 옵션을 최솟값의 70%~최댓값의 130%로 재설정 후 타락. 잠금 유지, 황금 세공 소실',guide:'혼돈의 뿌리와 혼돈계 보스가 남깁니다. 깊이 내려갈수록 확률이 오릅니다. 일반 옵션을 최솟값의 70%부터 최댓값의 130%까지 다시 굴린 뒤 장비가 타락합니다. 잠긴 줄은 유지되며 황금 세공은 덮어씁니다. 잿불 터 해금 후 타락한 희귀 장비는 한 번만 더 세공할 수 있습니다.'},
    twinSeed:{name:'쌍생의 씨앗',price:250,limit:2,icon:'twin-seed',
        desc:'가방의 희귀 장비를 둘로 분할하고 추가 옵션을 나눔. 재분할 불가',guide:'군락지에서 5번째 웨이브마다 4% 확률로 얻습니다. 가방의 희귀 장비를 둘로 나누고 추가 옵션을 양쪽에 나눠 담습니다. 두 장비 모두 재분할할 수 없습니다.'},
    interlockedRings:{name:'맞물린 나이테',price:80,limit:3,icon:'interlocked-rings',
        desc:'희귀 장비의 일반 접두어와 접미어 1줄씩 등급 교환. 두 수치 재설정',guide:'나이테 원정에서 세 결을 모아 문지기를 처치하면 1개를 얻습니다. 등급이 다른 일반 접두어와 접미어를 고르면 서로 등급을 맞바꾸고 각 수치를 새 등급 안에서 다시 굴립니다. 고정, 특수, 황금 세공 옵션은 제외됩니다. 베일라와 경매장에서 거래할 수 있습니다.'},
    // Keep new materials at the end. Existing auction price keys depend on this order.
    myrrh:{name:'몰약',price:280,limit:2,icon:'myrrh',
        desc:'타락한 희귀 장비의 기본 옵션 한 줄을 신성 옵션으로 교체. 이후 모든 제작 불가',
        guide:'천문도 고대 존재 처치 시 기본 7.5%, 한 명이라도 처치한 뒤에는 망자의 종 보스에게서도 4% 확률로 얻습니다. 처치한 존재를 고르면 후보 6개 중 하나가 같은 확률로 나옵니다. 봉헌 후에는 재봉헌을 포함한 모든 제작이 영구히 막힙니다. 베일라와 경매장에서 거래할 수 있습니다.'},
};
export const seasonToolKeys=/* @__PURE__ */ Object.keys(seasonTools);
export const seasonValues=/* @__PURE__ */ (()=>({
    sapElbow:80,skyDew:80,palmTrace2:175,palmTrace3:175,palmTrace4:175,palmTrace5:175,palmTrace6:175,
    firstPalm:250,sapHeart:250,skySeed:250,
    ...Object.fromEntries(Object.entries(seasonTools).map(([key,row])=>[key,row.price]))
}))();
export const intrusionLines={
    '무기':['move','pctHp'],'투구':['aspd','dotPctDmg'],'갑옷':['move','meleePctDmg'],
    '장갑':['physPctDmg','resPen'],'신발':['sight','aoePctDmg'],'방패':['crit','meleePctDmg'],
    '반지':['pctHp','aoePctDmg'],'목걸이':['pctHp','sight'],'허리띠':['resAll','dotPctDmg']
};
export const cocoonRisk=[0,10,25,45,70,90];
export const vacancyPercent=[0,10,24,42];
