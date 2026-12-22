// Groups by aspect A / B / unique. Missing plans keep the original seeded population.
export const optionalIncidents = ['nest','mirror','forge','bell'];
// Authored roles in an incident use existing regular enemies, never story bosses.
export const fieldEnemies = {
    keeper: 'wood-knight-bulwark',
    escort: ['wood-knight-shield','wood-archer-bark','wood-guard-hatchet'],
    snipers: ['wood-archer-bark','wood-archer-root','wood-archer-moss'],
    stokers: ['wood-cleric-ash','wood-guard-hatchet','wood-cleric-lantern'],
    guardian: 'wood-guard-poleaxe'
};
// Ordered by reward base. Old saves retain fieldGroups, as do authored unique encounters.
export const fieldProcessions = {
    sealed:[
        [[2,2],'두 무리의 운반꾼이 차례로 달려듭니다.'],
        [[2,1],'호위가 쓰러지면 중갑 열쇠지기가 홀로 나옵니다.'],
        [[1,3],'미끼가 쓰러지면 보물을 지키는 세 명이 기습합니다.']
    ],
    nest:[
        [[2,2,2],'작고 빠른 유충이 세 차례 부화합니다.'],
        [[3,1],'마지막 알에서 단단한 껍질을 두른 어미가 깨어납니다.'],
        [[1,4],'먼저 깨어난 개체가 죽으면 나머지 알이 한꺼번에 터집니다.']
    ],
    ambush:[
        [[2,3],'척후가 달려든 뒤 본대가 따라붙습니다.'],
        [[1,3],'중갑 선봉이 쓰러지면 저격대가 사격을 준비합니다.'],
        [[2,1,2],'두 무리 사이에 보물을 지닌 복병이 숨어 있습니다.']
    ],
    mirror:[
        [[2,2,2],'같은 잔영이 점점 빨라지며 세 번 비칩니다.'],
        [[2,2],'깨진 잔영이 보호막을 두르고 다시 나타납니다.'],
        [[3,3],'세 잔영이 한꺼번에 돌아와 일제히 공격을 준비합니다.']
    ],
    forge:[
        [[2,2,1],'불씨 두 무리가 마지막 수호자를 달굽니다.'],
        [[3,1],'불씨가 꺼지면 두꺼운 갑옷을 입은 수호자가 나옵니다.'],
        [[1,1,2],'두 번의 담금질이 끝나면 쌍둥이 수호자가 깨어납니다.']
    ],
    bell:[
        [[1,2,3],'종이 울릴 때마다 망자가 하나씩 늘어납니다.'],
        [[3,2,1],'종소리마다 망자가 줄어들고 마지막에 중갑 기사가 남습니다.'],
        [[1,3,1],'두 번째 종에 무리가 달려들고 마지막에 종지기가 나옵니다.']
    ]
};
export const relics = {
    mirror:{name:'잔향 거울',action:'비추기',hint:'첫 무리가 거울 속에서 다시 나타납니다.',delay:820},
    forge:{name:'잿불 화로',action:'불붙이기',hint:'불씨가 사라지면 벼린 수호자가 나타납니다.',delay:920},
    bell:{name:'망자의 종',action:'울리기',hint:'종이 울릴 때마다 더 많은 망자가 깨어납니다.',delay:720}
};

export const fieldGroups = {
    sealed:[null,null,[3,2]],
    ambush:[null,null,[2,4]],
    nest:[[3,3],[3,3],[3,3,1]],
    mirror:[[2,2],[3,3],[2,2,2]],
    forge:[[3,1],[4,1],[3,2,1]],
    bell:[[1,2,3],[2,3],[1,2,3,4,3]]
};
