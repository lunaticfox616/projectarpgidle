// Stable IDs. Objective records predate commissions and can be earned in any order.
export const ancientTrials = ['apex_archbishop','apex_devourer','pinnacle_underking','pinnacle_leviathan','pinnacle_sky','cosmos_astra'];
export const npcQuests = [
    {
        id:'doors', npc:'bern', requires:'labyrinth', title:'열 번째 문',
        line:'미궁의 석문을 세어 보시오. 열 번째 문 너머에도 길이 있는지 알고 싶소.',
        known:'그대가 열 번째 문을 넘었다 들었소. 길은 거기서 끝이었소?',
        report:'열 번째 문 너머로도 길이 이어졌다 하셨소?', thanks:'그렇다면 아직 돌아설 때는 아니구려.',
        steps:[['labyrinth_10','고대 미궁 10층 돌파','map-explore-labyrinth']], reward:'그루터기 함 보관함 +25칸'
    },
    {
        id:'weight', npc:'orga', requires:'underworld', title:'돌의 무게',
        line:'탑의 열 층을 오르고 지하로 열 층을 내려가 봐. 어느 쪽에서 발이 더 무거운지 알고 싶어.',
        known:'탑과 지하를 다 걸었군. 어느 쪽에서 발이 더 무거웠어?',
        report:'밑으로 갈수록 몸이 가라앉았다고?', thanks:'그럼 밑창부터 좀 가볍게 해 줄게.',
        steps:[['sky_tower_10','창공의 탑 10층 돌파','map-tab-sky'],['deepStone','지하계 10층 돌파','map-tab-underworld']],
        rewardBrief:'지하계 중력 완화 +2%p', reward:'지하계 중력 감속과 생명력 소모 완화 +2%p (최대 75%)'
    },
    {
        id:'light', npc:'bern', requires:'ocean', title:'빛이 닿는 곳',
        line:'바다 밑에 길을 지키는 자가 있소. 그 너머까지 볕이 드는지, 내 대신 보아 주시오.',
        known:'벌써 그 길을 지나셨소? 바다 밑까지 볕이 들었소?',
        report:'그 깊은 곳에서 올려다본 수면은 어떠했소?', thanks:'그대 말을 들으니 눈앞에 선하구려. 고맙소.',
        steps:[['ocean_500','수심 500m의 심해 가디언 처치','map-tab-ocean']], rewardBrief:'심해 최대 산소량 +3%',
        reward:'심해 최대 산소량 +3% (다음 잠수부터)'
    },
    {
        id:'enifron', npc:'veila', requires:'cosmos', title:'마지막 별길',
        line:'남서쪽 끝에 에니프론이 있어요. 그곳에 다다르면 당신이 본 하늘을 제게도 들려주세요.',
        known:'에니프론에서 돌아오셨군요. 그날의 하늘을 기억하세요?', report:'마지막 별길까지 걸으셨군요.', thanks:'그 길은 제가 기억해 둘게요.',
        steps:[['lastStar','남서은하 에니프론 돌파','map-tab-cosmos']], reward:'이동 속도 +1%', bonus:['move',1]
    },
    {
        id:'hive', npc:'ivel', requires:'beehive', title:'밀실의 날갯소리',
        line:'벌집 깊은 곳에 여왕이 있어. 그 소리를 잠재워 줘.',
        known:'여왕이 쓰러지던 순간을 기억해?', report:'날갯소리가 그쳤다고?', thanks:'이제야 네 발소리가 들리네.',
        steps:[['beehive_queen','벌집 원정에서 여왕 처치','map-explore-beehive']], reward:'공격 속도 +1%'
    },
    {
        id:'wall', npc:'ivel', requires:'colony', title:'방벽 너머',
        line:'갑충들이 밀려오면 뒤를 돌아봐. 네가 지켜야 할 건 거기 있어.',
        known:'열 번이나 막아냈구나. 핵은 무사해?', report:'마지막 무리까지 물리쳤구나.', thanks:'이젠 저쪽도 버틸 수 있을 거야.',
        steps:[['colony_wave_10','군락지에서 열 번째 공세 방어','map-explore-colony']], rewardBrief:'군락 핵 생명력 +5%',
        reward:'군락 핵 생명력 +5% (다음 방어전부터)'
    },
    {
        id:'rings', npc:'bern', requires:'ringRoute', title:'한 해의 끝',
        line:'결을 따라 한 바퀴 돌아보시오. 처음 밟은 자리에 돌아와야 보이는 것도 있소.',
        known:'끝에서 문지기를 만났다고 하셨소?', report:'문지기를 지나니 처음 섰던 자리였소?', thanks:'이제 나이테 하나를 온전히 짚어 보셨구려.',
        steps:[['lap','나이테 원정 문지기를 처치하고 한 바퀴 완주','map-explore-worldtree']], rewardBrief:'주사위 반환(결 3종) 2% → 7%',
        reward:'세 결을 모으면 문지기의 심재 주사위 반환 확률 2% → 7%'
    },
    {
        id:'flame', npc:'veila', loop:31, title:'꺼지지 않은 불',
        line:'당신이 돌아올 때마다 생각했어요. 태양과 달의 여섯 분도 당신을 기억할까요?',
        known:'태양과 달의 길을 모두 걸으셨군요.', report:'여섯 분을 모두 만나셨군요. 그분들 눈에 당신은 어떻게 비쳤을까요?', thanks:'이제 그 불을 어디에 쓸지는 당신이 정하세요.',
        steps: /* @__PURE__ */ ancientTrials.map((id,i)=>[id,['화로의 괴브니우','혈맥의 케르눈노스','태양의 존재 벨라-루','심연의 비포르네우스','창공의 엘라하','달의 존재 아리안로드'][i] + ' 격파','map-explore-worldtree']),
        reward:'영구 스킬트리 포인트 +1'
    },
    {
        id:'hammer', npc:'orga', requires:'timerift', hidden:true, discover:'first_return', title:'망치 자국',
        line:'균열에서 건진 유물, 둘을 한데 붙이면 자국이 어떻게 남는지 보고 싶어.',
        known:'두 시대를 거친 물건이라고? 잠깐 줘 봐.', report:'이리 대 봐. 자국이 겹치는지 보게.', thanks:'한 덩이가 돼도 자국은 따로 남는구나.',
        steps:[['time_rift_fusion','시간의 균열에서 유물 융합','map-explore-timerift']], reward:'치명타 피해 +3%', bonus:['critDmg',3]
    },
    {
        id:'night', npc:'veila', requires:'voidrift', hidden:true, discover:'meteor_fall', title:'별이 진 자리',
        line:'줄기에 박힌 별을 보셨지요. 공허 너머를 지키는 자를 만나면 그 별을 떠올려 주세요.',
        known:'검은 별도, 그 틈의 주인도 보셨군요.', report:'어느 쪽에서 먼저 바깥을 보셨나요?', thanks:'그 두 곳에서 당신은 같은 하늘을 보셨어요.',
        steps:[['void_grand_breach','대균열의 지배자 처치','map-explore-voidrift']], reward:'경험치 획득 +1%', bonus:['expGain',1]
    }
];
