export const recraftKeys=['unfinishedCocoon','reversedRing'];
export const gearGrowthKeys=['sapElbow','sapHeart','palmTrace2','palmTrace3','palmTrace4','palmTrace5','palmTrace6','firstPalm','skyDew','skySeed'];
/** Common acquisition and crafting keys. Prices are per unit in formless dew. */
export const seasonTools={
    secondBark:{name:'두 번째 껍질',price:150,limit:2,icon:'second-bark',
        desc:'여섯 번의 탄생에서 얻습니다. 희귀 장비의 접두어와 접미어 한도를 4칸과 2칸으로 바꿉니다. 기존 줄은 유지합니다.'},
    rootInvasion:{name:'뿌리의 침범',price:200,limit:2,icon:'root-invasion',
        desc:'고대 미궁 수호자가 남깁니다. 다른 부위의 옵션 한 종류를 이 장비의 제작 후보에 추가합니다. 재련해도 유지됩니다.'},
    unfinishedCocoon:{name:'미완의 고치',price:50,limit:5,icon:'unfinished-cocoon',
        desc:'여섯 번의 탄생에서 얻습니다. 지정한 줄과 같은 종류의 후보 세 개 중 하나를 선택합니다. 실패하면 그 줄이 사라지고 이 장비에는 고치를 다시 쓸 수 없습니다.'},
    emptyGrace:{name:'빈자리의 축복',price:300,limit:1,icon:'empty-grace',
        desc:'빈손에서 얻습니다. 빈칸 1~3개를 영구히 닫고 일반 수치 옵션의 효과를 10%, 24%, 42% 높입니다. 고정 수치와 특수 옵션은 제외합니다.'},
    reversedRing:{name:'뒤집힌 나이테',price:40,limit:5,icon:'reversed-ring',
        desc:'함 안의 하늘에서 얻습니다. 각 일반 옵션의 등급 안에서 최저값과 최고값을 기준으로 수치를 뒤집습니다. 고정된 줄과 범위를 벗어난 줄은 유지됩니다. 고급 수확 후에는 작물 3개로 같은 계열과 등급의 한 줄 교체도 가능합니다.'},
    twistedEmber:{name:'뒤틀린 잉걸',price:100,limit:3,icon:'twisted-ember',
        desc:'혼돈의 뿌리 보스가 남깁니다. 일반 옵션을 최솟값의 70%부터 최댓값의 130%까지 다시 굴린 뒤 장비가 타락합니다. 잠긴 줄은 유지되며 황금 세공은 덮어씁니다. 잿불 터 해금 후 타락한 희귀 장비는 한 번만 더 세공할 수 있습니다.'},
    twinSeed:{name:'쌍생의 씨앗',price:250,limit:1,icon:'twin-seed',
        desc:'군락지에서 얻습니다. 가방의 희귀 장비를 둘로 나누고 추가 옵션을 양쪽에 나눠 담습니다. 두 장비 모두 재분할할 수 없습니다.'}
};
export const seasonToolKeys=/* @__PURE__ */ Object.keys(seasonTools);
export const seasonValues=/* @__PURE__ */ (()=>({
    sapElbow:10,skyDew:10,palmTrace2:25,palmTrace3:25,palmTrace4:25,palmTrace5:25,palmTrace6:25,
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
