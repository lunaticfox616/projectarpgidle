import { JOURNAL_DB, JOURNAL_ENTRY_ORDER } from './maps.mjs';
// Story text (docs/story-bible.md), brought in by scripts/import-story-pack.cjs. Scenes play at act start and end and
// fill the journal (js/story-journal-ui.js); the room-stage lines are spoken over the battlefield
// (js/canvas-act-title-card.js); the unlock lines sit in the unlock window and the loop result
// (js/content-progression-ui.js, js/loop-ui.js).
const SUPPLIED_STORY_SCENES = Object.freeze([
    {"id":"prologue","title":"프롤로그, 밑거름의 우물","act":0,"phase":"start","journal":"prologue","image":"assets/journal/prologue.webp","lines":["정원사가 당신의 손목을 뒤집었습니다. 세계수에 뿌리내린 자라면 누구에게나 있어야 할 자국이 없었습니다.","밑거름 판결이 떨어졌습니다. 우물 바닥에서 눈을 떴을 때 진흙 위로 아홉 번, 잔물결이 일었습니다."]},
    {"id":"act_2_end","title":"액트 2, 다시 추락하다","act":2,"phase":"end","journal":"act_2","image":"assets/journal/unified-20260910/act-2.webp","lines":["중정을 지키던 부제녀의 심장을 꿰뚫었습니다. 그 순간 발밑의 수액관이 한 번 뛰었고, 황금빛 수액이 그녀의 상처를 메웠습니다.","다시 일어선 부제녀가 당신을 중정 밖으로 내던졌습니다. 발아래로 메마른 숲이 다가왔습니다."]},
    {"id":"act_3_start","title":"액트 3, 영원의 힘","act":3,"phase":"start","journal":"act_3","image":"assets/journal/unified-20260910/act-3.webp","lines":["눈을 뜬 곳은 허공뿌리 현수림이었습니다. 잎 하나 없는 숲에서, 중정으로 이어진 관에만 황금빛 수액이 흐르고 있었습니다.","부제녀의 상처를 아물게 한 수액입니다. 관을 따라가면 숲 너머 갈림뿌리 미궁에서 그 흐름을 끊을 수 있습니다."]},
    {"id":"act_4_end","title":"액트 4, 조력자의 정체","act":4,"phase":"end","journal":"act_4","image":"assets/journal/unified-20260910/act-4.webp","lines":["수액이 끊긴 뒤 다시 부제녀와 맞섰습니다. 이번에는 상처가 아물지 않았습니다.","쓰러진 부제녀가 마지막 힘을 모아 아래를 가리켰습니다. 뿌리 깊은 곳, 하켄이 갇힌 성소였습니다."]},
    {"id":"act_5_end","title":"액트 5, 뿌리가 만든 길","act":5,"phase":"end","journal":"act_5","image":"assets/journal/unified-20260910/act-5.webp","lines":["하켄이 당신의 가슴에 귀를 댔습니다. 그가 평생 찾아 헤맨 검은 불꽃이 그 안에서 타고 있었습니다.","하켄이 마지막 숨을 내쉬자 발아래에서 굵은 뿌리가 뻗어 나왔습니다. 그가 목숨을 바쳐 무너진 중정까지 길을 낸 것입니다."]},
    {"id":"act_6_end","title":"액트 6, 가려진 눈","act":6,"phase":"end","journal":"act_6","image":"assets/journal/unified-20260910/act-6.webp","lines":["정원사의 눈을 가린 천이 벗겨졌습니다. 안쪽에는 어머니 나무의 명령을 지우고 고쳐 쓴 흔적이 빼곡했습니다.","가위가 부러지자 막혀 있던 수액이 꼭대기로 솟구쳤습니다. 그때 줄기 안에서 누군가 문을 두드렸습니다."]},
    {"id":"act_7_start","title":"액트 7, 속 빈 줄기","act":7,"phase":"start","journal":"act_7","image":"assets/journal/unified-20260910/act-7.webp","lines":["줄기 안의 도시는 텅 비어 있었습니다. 문을 두드린 건 나무 틈에서 뻗어 나온 어린 뿌리들이었습니다.","어머니 나무가 생명을 나눠 주지 않은 어린 가지들, 삽목들이 스스로 길을 내고 있었습니다."]},
    {"id":"act_8_start","title":"액트 8, 장막의 성소","act":8,"phase":"start","journal":"act_8","image":"assets/journal/unified-20260910/act-8.webp","lines":["줄기 끝에서 보랏빛 장막을 걷자 촛불이 늘어선 길이 나타났습니다. 천 위로 당신이 지나온 길이 비쳤습니다.","당신의 그림자에 낯선 그림자들이 포개졌습니다. 오래전 이 길을 걸었던 이들의 흔적이었습니다."]},
    {"id":"act_9_start","title":"액트 9, 황금빛 수관","act":9,"phase":"start","journal":"act_9","image":"assets/journal/unified-20260910/act-9-start.webp","lines":["장막 너머에서 뿌리 아홉 가닥이 고치 하나를 감싸고 있었습니다. 한 가닥이 마를 때마다 나머지 여덟이 수액을 나눠 주었습니다.","가운데 놓인 고치가 심장처럼 뛰었습니다."]},
    {"id":"act_9_end","title":"액트 9, 고치에서 태어난 존재","act":9,"phase":"end","journal":"act_9","image":"assets/journal/unified-20260910/act-9-end.webp","lines":["비탄의 어머니가 눈을 감자 품에 안은 고치가 갈라졌습니다. 황금빛 수액 한 방울이 당신의 손끝에 스며들었습니다.","고치에서 깨어난 존재가 합일의 차륜으로 떠올랐습니다. 그 심장과 당신의 심장이 같은 박자로 뛰었습니다."]},
    {"id":"act_10_end","title":"액트 10, 손끝 사이","act":10,"phase":"end","journal":"act_10","image":"assets/journal/unified-20260910/act-10.webp","lines":["합일의 차륜 위에서 아홉 목소리가 당신을 불렀습니다. 고치를 지키던 아홉 삽목이 황금 수액으로 당신을 빚어 우물로 내려보냈던 것입니다.","당신을 빚은 손이 다시 다가왔습니다. 두 손이 닿기 직전, 그 사이가 갈라지며 혼돈으로 내려가는 계단이 드러났습니다."]}
]);

// Text-only scenes for beats the illustrated set skips (act 1 only: the act 3, 7 and 8 ends were dropped on
// 2026-10-15, docs/stage-view-20261011.md). A scene added here after release needs the seen marker in js/story-journal-ui.js
// markPassedBridges raised, or saves already past its act get it out of order.
const STORY_BRIDGE_SCENES = Object.freeze([
    {"id":"act_1_start","title":"액트 1, 뿌리끝의 드루이드","act":1,"phase":"start","journal":"act_1","lines":["노인이 당신의 옷깃을 잡아 진흙에서 끌어냈습니다. “나는 하켄이라 하네.” 그의 팔에는 잔뿌리가 꽉 감겨 있었습니다.","당신이 뿌리의 매듭을 끊어 주자 하켄이 손을 폈습니다. 손바닥에 가시가 깊이 박혀 있었습니다."]}
]);

// Story order: the journal, the popups and the idle-return fold read it in this order.
const STORY_JOURNAL_SCENES = Object.freeze([
    SUPPLIED_STORY_SCENES[0],
    STORY_BRIDGE_SCENES[0],
    SUPPLIED_STORY_SCENES[1],
    SUPPLIED_STORY_SCENES[2],
    SUPPLIED_STORY_SCENES[3],
    SUPPLIED_STORY_SCENES[4],
    SUPPLIED_STORY_SCENES[5],
    SUPPLIED_STORY_SCENES[6],
    SUPPLIED_STORY_SCENES[7],
    SUPPLIED_STORY_SCENES[8],
    SUPPLIED_STORY_SCENES[9],
    SUPPLIED_STORY_SCENES[10]
]);

// The spoken lines of each journal entry (data/maps.js JOURNAL_DB) stay with the scene where they are said, before it
// (verdicts, last words) or after it (reflections).
const STORY_QUOTE_PLACEMENT = Object.freeze({
    prologue: ['prologue', 'before'], act_1: ['act_1_start', 'after'], act_2: ['act_2_end', 'after'], act_3: ['act_3_start', 'before'],
    act_4: ['act_4_end', 'before'], act_5: ['act_5_end', 'before'], act_6: ['act_6_end', 'before'],
    act_7: ['act_7_start', 'after'], act_8: ['act_8_start', 'after'], act_9: ['act_9_end', 'after'], act_10: ['act_10_end', 'after']
});

const STORY_SCENE_QUOTES = {};
for (const [entryId, [sceneId, placement]] of Object.entries(STORY_QUOTE_PLACEMENT)) {
    STORY_SCENE_QUOTES[sceneId] = Object.freeze({ lines: Object.freeze([...JOURNAL_DB[entryId].lines]), before: placement === 'before' });
}
Object.freeze(STORY_SCENE_QUOTES);

for (const entryId of new Set(STORY_JOURNAL_SCENES.map(scene => scene.journal))) {
    const scenes = STORY_JOURNAL_SCENES.filter(scene => scene.journal === entryId);
    JOURNAL_DB[entryId].title = scenes[0].title;
    JOURNAL_DB[entryId].lines = scenes.flatMap(scene => scene.lines);
    JOURNAL_DB[entryId].scenes = scenes.map(scene => scene.id);
}

// Spoken by the hero: wakeLine on getting up in act 1's entry room, spotLine on seeing Haken struck in the room behind
// its door (loop 1), eliteLine at the loop's first opened boss gate, bossLines[act] after the act boss falls.
const STORY_CLASS_ORIGINS = Object.freeze({
    warrior: Object.freeze({
        label: '전사 (부러진 근위병)',
        wakeLine: '“젠장, 온몸이 부서질 것 같은 끔찍한 고통이야.”',
        spotLine: '“저 손이 날 끌어냈어. 이번엔 내가 저 뿌리를 끊을 차례군.”',
        bossLines: Object.freeze({
            2: '“분명히 베었는데… 바닥의 금빛이 상처를 도로 붙였어.”',
            4: '“이제 그놈들의 보급로를 끊었다. 떨어진 이 열쇠는 성소 바닥의 것 같은데?”',
            5: '“하켄, 내 손을 잡아요. 우물에서 당신이 그랬잖아요.”',
            6: '“명령을 꾸며 낸 손으로 내 죄목까지 적었군.”',
            8: '“바닥에 박힌 대검… 낯이 익은데…”',
            10: '“검을 거두고 손을 뻗었다고! 왜!”'
        })
    }),
    wanderer: Object.freeze({
        label: '방랑자 (그림자 처형인)',
        wakeLine: '“아…어디 뼈 부러진 거 같은데…”',
        spotLine: '“날 건져 올리다 본인이 뜯어먹히겠네. 잠깐 비켜 봐.”',
        bossLines: Object.freeze({
            2: '“심장이 아니라 밑바닥에서 빌어먹는 거였어?”',
            4: '“좋아. 축축한 밑동도 잘랐으니 이제 성소로 내려가 볼까.”',
            5: '“그 손을 놓으라고? 이봐, 난 아직 빚도 못 갚았어.”',
            6: '“다음 정원사를 뽑아 놓고 그 눈을 뺏었다고?”',
            8: '“짜증 나, 날 따라 하는 거 같아”',
            10: '“나와 같은 결이야. 제발 한 번이라도 저 손이 닿았어야 했어”'
        })
    }),
    archer: Object.freeze({
        label: '궁수 (별을 쫓는 파수꾼)',
        wakeLine: '“위쪽에서 마른 바람이 불어 내려와.”',
        spotLine: '“손 놓지 마세요. 팔에 감긴 것만 쏠게요!”',
        bossLines: Object.freeze({
            2: '“급소는 빗나가지 않았어. 바닥의 수액줄이 과녁을 되살리고 있네. 헛수고였어”',
            4: '“수액관, 드루이드의 손길이 보여”',
            5: '“하켄, 여기선 수관이 보여요. 당신이 낸 길 끝에서요.”',
            6: '“온실 천장이 무너진다, 정원사. 이제 바람이 통하겠어.”',
            8: '“안개 바닥에 박힌 저 녹슨 화살촉들… 전부 내가 쏜 것뿐이네”',
            10: '“손을 뻗어도 한 뼘 모자란 거리네. 아직 더 할 일이 많겠어”'
        })
    }),
    cleric: Object.freeze({
        label: '성직자 (파문당한 고해사제)',
        wakeLine: '“가장 낮은 진흙 속에서도 빛나리라 향로의 불씨여”',
        spotLine: '“아직 거름이 되지 못한 같은 신세를 외면할 수는 없어요”',
        bossLines: Object.freeze({
            2: '“아랫것들의 피를 쥐어짜 만든 불멸이 어찌 은총인가!”',
            4: '“이것은 헌신이 아닌 착취이니, 이제 필멸의 안식을 맞이하소서.”',
            5: '“당신이 거두어 준 목숨으로 이 길을 끝까지 걷겠습니다.”',
            6: '“그토록 받들던 말씀을 당신 손으로 고쳐 썼군요.”',
            8: '“나의 기도, 나의 믿음이 되뇌는 유혹의 장소인가?”',
            10: '“나를 빚은 아홉 분이여. 그 손을 다시 찾겠습니다.”'
        })
    }),
    occultist: Object.freeze({
        label: '비술사 (금서의 해독자)',
        wakeLine: '“하! 날 내쳐?”',
        spotLine: '“날 끌어내고 네가 빠지면 어쩌자는 거야!”',
        bossLines: Object.freeze({
            2: '“역시. 저 밑바닥에서부터 여기까지 새긴 사술이 있어”',
            4: '“사술의 씨앗, 재밌는데? 좋은 지식이야”',
            5: '“이런 술식은 없어. 뿌리 한 가닥까지 전부 내줬잖아.”',
            6: '“목령 아래 글자가 비쳐. 후임자의 이름이야.”',
            8: '“아... 내가 제일 싫어하는 사술이야”',
            10: '“젠장, 내 비술의 근원을 알아낼 수 있었는데!”'
        })
    }),
    alchemist: Object.freeze({
        label: '연금술사 (이단 배양가)',
        wakeLine: '“으...으으으…다리야…”',
        spotLine: '“제 옷깃 좀 놔 봐요. 그래야 그 가시를 녹이죠!”',
        bossLines: Object.freeze({
            2: '“기생반응이야! 가짜 불사의 영약...”',
            4: '“이제 숙주를 잡았으니 기생체를 내 시약 재료로 만들러 가볼까~♪”',
            5: '“맥이 멎었어. 그런데 왜 발밑에서 같은 박동이 들리지?”',
            6: '“수액이 다시 흐르잖아. 썩은 건 저 가위 쪽이었네.”',
            8: '“내 약학지식을 감히 베껴 써?”',
            10: '“연금술의 근원을 알 수 있었는데!! 결국 독학해야겠네...”'
        })
    })
});

// The story's five NPCs (docs/story-bible.md section 4): id (also the stage art's id, data/stage-view.js STAGE_NPC_ART), name as
// the encounters write it, title, and dialogues: the keywords of its window (js/content-progression-ui.js openNpc), each the NPC
// alone speaking (line), shown once the hero has reached act reqAct and loop reqLoop (both optional). Each keeps the unlocks whose
// loop lines it speaks (STORY_LOOP_MILESTONES speaker): its shop (js/npc-shop.js) sells one kind of ware.
const STORY_NPCS = Object.freeze({
    haken: Object.freeze({
        id: 'haken',
        name: '뿌리끝의 드루이드, 하켄',
        title: '뿌리끝 성소의 은둔자',
        dialogues: Object.freeze([
            Object.freeze({ topic: '밑거름 판결', line: '“뿌리를 내리지 못하면 우물로 던진다네. 위쪽 가지의 거름이 되라고.”' }),
            Object.freeze({ topic: '썩은갈기의 잔뿌리', line: '“저 잔뿌리들은 제 몸을 썩혀 가며 밑바닥의 진액을 걸러 올렸지.”' }),
            Object.freeze({ topic: '가지치기의 중정', line: '“중정에선 매일 가위가 울리네. 이젠 멀쩡한 가지까지 떨어진다네.”' }),
            Object.freeze({ topic: '허공뿌리와 수액관', reqAct: 3, line: '“위에서 한 사람이 상처를 아물릴 때마다 이 아래 뿌리 하나가 마르지.”' }),
            Object.freeze({ topic: '스킬 룬', line: '“어머니 나무에 박힌 운석의 조각이네. 하나씩 다른 기운을 품었지.”' }),
            Object.freeze({ topic: '군락지 방벽', reqLoop: 15, line: '“지하 갑충들이 죽은 어미의 껍질을 먹고 늘어났네. 성소 방벽을 지켜 주게.”' })
        ])
    }),
    bern: Object.freeze({
        id: 'bern',
        name: '접목사 베른',
        title: '잘린 가지의 기억을 읽는 접목사',
        dialogues: Object.freeze([
            Object.freeze({ topic: '잘린 가지', line: '“나뭇결을 따라 손을 대면 잘린 가지가 마지막으로 품은 기억이 보이오.”' }),
            Object.freeze({ topic: '후임자', reqAct: 10, line: '“목령에는 내가 후임자라 적혀 있었소. 정원사는 그걸 읽은 내 눈을 거두었지.”' }),
            Object.freeze({ topic: '부정한 은총의 부제녀', reqAct: 2, line: '“부제녀의 몸속엔 네 갈래 허공뿌리에서 거둔 수액이 흐르고 있소.”' }),
            Object.freeze({ topic: '성소의 드루이드', reqAct: 5, line: '“하켄이 검은 불꽃을 들자 가시줄기가 솟아 그를 지하로 끌고 갔소.”' }),
            Object.freeze({ topic: '정원사', reqAct: 6, line: '“하켄이 쫓겨난 뒤 정원사는 금빛 눈을 미트라로 가렸소. 그대도 보았겠지.”' }),
            Object.freeze({ topic: '비탄의 고치', reqAct: 9, line: '“생명을 물려받지 못한 아홉이 서로를 품었소. 그 품이 비탄의 어머니요.”' }),
            Object.freeze({ topic: '고대 미궁과 심해', reqLoop: 3, line: '“어머니 나무가 뿌리를 내리기도 전에 저 바다는 모든 것을 기억하고 있었소.”' })
        ])
    }),
    orga: Object.freeze({
        id: 'orga',
        name: '벼림꾼 오르가',
        title: '부러진 모루의 잔류 사념',
        dialogues: Object.freeze([
            Object.freeze({ topic: '무너진 모루터', line: '“집은 무너져도 탄화모루는 멀쩡해. 마침 자네도 쓸 만한 걸 들고 왔군!”' }),
            Object.freeze({ topic: '다른 점', reqAct: 6, line: '“이상하군. 자네 가슴에서 들리는 소리는 맥박 하나로는 못 내는데.”' }),
            Object.freeze({ topic: '회랑', line: '“주인이 떠난 다섯 회랑이 아직도 뿌리를 밀어낸다더군. 땅도 고집이 있나 봐.”' }),
            Object.freeze({ topic: '화석과 공허 주얼', reqLoop: 3, line: '“이 원석은 한 가지 성질만 남을 때까지 눌렸어. 모루에 올려 볼까?”' }),
            Object.freeze({ topic: '시간의 균열과 지핵', reqLoop: 13, line: '“어제의 쇠와 내일의 쇠를 맞붙인다고? 하, 오늘은 잠을 다 잤군!”' }),
            Object.freeze({ topic: '고대의 존재', reqLoop: 31, line: '“어머니가 계승을 멈췄으니 옛 주인들이 돌아올 명분이 생겼지. 단단히 준비해.”' })
        ])
    }),
    ivel: Object.freeze({
        id: 'ivel',
        name: '배교자 이벨',
        title: '장막을 걷는 순례자',
        dialogues: Object.freeze([
            Object.freeze({ topic: '시든 도시', line: '“중정에서 황금 수액을 정제했어. 어느 날부터 병마다 뿌리의 신음이 들리더라.”' }),
            Object.freeze({ topic: '도망', reqAct: 7, line: '“병사들이 모조리 수로로 몰려간 날, 난 빈 항아리들 사이에 숨어 빠져나왔지.”' }),
            Object.freeze({ topic: '삽목들의 탈출', reqAct: 8, line: '“제때 물려받은 숨으로 떠났어야 할 아이들이야. 결국 제 몸을 찢어 길을 냈어.”' }),
            Object.freeze({ topic: '부적과 고급 수확 제작', reqLoop: 6, line: '“봉인편린에는 가지의 원한이 남아. 함에서 기른 식물로 그 힘을 다뤄 봐.”' }),
            Object.freeze({ topic: '지하 벌집', reqLoop: 8, line: '“벌집에서 밀랍을 발견하면 그 안을 봐. 여왕이 모아 둔 꿀이 있을 거야.”' })
        ])
    }),
    veila: Object.freeze({
        id: 'veila',
        name: '관측자의 그림자, 베일라',
        title: '경계의 기록관',
        dialogues: Object.freeze([
            Object.freeze({ topic: '뿌리 아래의 혼돈 층계', reqAct: 10, line: '“다섯 번째 층계에서 규율의 그림자가 당신의 검은 불꽃을 시험할 겁니다.”' }),
            Object.freeze({ topic: '합일의 차륜과 윤회', reqLoop: 2, line: '“계승 전에 나무가 타면 시간이 돌아갑니다. 검은 불꽃이 당신의 기억을 지키죠.”' }),
            Object.freeze({ topic: '세계수의 그림자, 혼돈계', reqLoop: 10, line: '“어머니 나무보다 오래된 땅입니다. 다섯 권역에 남은 발자국을 좇으세요.”' }),
            Object.freeze({ topic: '공허 균열과 검은 별', reqLoop: 7, line: '“나이테의 틈으론 공허가, 줄기엔 검은 별이 들었지요. 둘 다 밖에서 왔습니다.”' }),
            Object.freeze({ topic: '창공의 탑과 성간 항로', reqLoop: 15, line: '“탑의 안쪽은 끝이 없습니다. 다섯 은하를 건너면 달의 존재가 기다립니다.”' }),
            Object.freeze({ topic: '네 곳의 극점과 경계', reqLoop: 31, line: '“벨라-루, 비포르네우스, 엘라하, 아리안로드. 네 기록이 경계를 엽니다.”' }),
            Object.freeze({ topic: '관측자의 사명', reqLoop: 31, line: '“당신이 처음으로 무언가를 심던 날을 기억합니다. 그때부터 지켜봤지요.”' })
        ])
    })
});

// Room-stage lines per act (key: STORY_ACTS order; STORY_TRIAL_ENCOUNTERS below has the same shape per trial zone id): npc on
// entering the entry room (loopBark from loop 2 on), stele in a side room (afterClear: after the ending instead), boss intro once the final boss is up,
// half at 55% life, defeat when the map is cleared. Each line 50 characters at most (one line of the band on PC).
const STORY_ACT_ENCOUNTERS = Object.freeze({
    1: Object.freeze({
        npc: Object.freeze({
            name: '뿌리끝의 드루이드, 하켄',
            bark: '“손을 놓지 말게. 하나, 둘… 됐다. 이제 내 팔에 감긴 것 좀 끊어 주겠나?”',
            loopBark: '“처음 보는 얼굴인데, 내가 어느 뿌리를 짚을지 어찌 알았나?”',
            classBarks: Object.freeze({
                warrior: '“이 악취, 우물 밑바닥… 노인이 없어도 중정으로 오르는 내가 아는 그 길...”',
                wanderer: '“좋아! 이번엔 뼈가 안 부러졌어.”',
                archer: '“시간이 돌아와 다시 우물 바닥이야. 위쪽에서 불어오는 바람결은 그대로네.”',
                cleric: '“이것은…나의 고행이며 나의 시련이리라.”',
                occultist: '“되뇌는 세계의 감각, 이건 오래된 저주이며 비술이야”',
                alchemist: '“모아놨던 시약의 재료가 다 사라졌어!!!”'
            }),
            classReplies: Object.freeze({
                warrior: '“인사는 필요 없어. 중정으로 오르는 길이나 알려주시죠.”',
                wanderer: '“위쪽 중정으로 올라가는 길? 늙은이 구한 값어치가 있긴 하네”',
                archer: '“당신은 드루이드 같은데… 꽤 약한 드루이드인가”',
                cleric: '“그리 위험했었는데도 다치지는 않으셨네요.”',
                occultist: '“음흉한 드루이드, 뭘 숨기고 있지?”',
                alchemist: '“좋은 약재가 많은데? 가져가면 도움이 되겠어”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '진흙에 잠긴 파문 명패', bark: '“판결. 연결 없이 썩은 낙과, 처형. 밑거름(중정 판결록 제1장)”' }),
        boss: Object.freeze({})
    }),
    2: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“접목사 베른이오. 저 수액관이 뛰는 한 부제녀의 상처는 아물 거요.”',
            loopBark: '“처음 뵙는 분이 내 손에 든 가지의 주인을 어찌 아시오?”',
            classBarks: Object.freeze({
                warrior: '“너에게서 접목의 기운이 느껴지는구나…대검을 거두어주게”',
                wanderer: '“접목의 자식이여, 여기서는 경계를 풀게”',
                archer: '“접목의 파수꾼. 활시위를 바꿀 때가 되었네”',
                cleric: '“새로운 순환의 율법을 쓸 그대. 잠시 내 말을 들어주게”',
                occultist: '“그대의 지식의 깊이는 역시, 어머니의 결이 아니었구려”',
                alchemist: '“너무 많은 걸 채집하지 말게!! 멈춰주게나! 그건 건들면 안 된다네!!”'
            }),
            classReplies: Object.freeze({
                warrior: '“죽지 않는 수호자라고? 날 바닥으로 쳐던진 대가를 치르게 해주지!”',
                wanderer: '“목숨을 수액관에 묶었다고? 어디까지 이어졌는지 보자고.”',
                archer: '“경고는 고마워, 정수리에 화살을 꽂기 전까진 모르겠지.”',
                cleric: '“버려진 가지를 거두는 그대, 부제녀는 내가 마주하겠소”',
                occultist: '“바닥의 수액관으로 생명을 유지한다고? 아. 헛수고할 기분인데”',
                alchemist: '“들어보면 분명 기생반응일 거 같은데…”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '황금 수액관의 명문', bark: '“뿌리에서 바친 황금으로 중정은 영원하리라. (중정의 성서)”' }),
        boss: Object.freeze({ defeat: '「발밑의 수액관이 한 번 뛰자 부제녀의 벌어진 상처가 닫힌다.」' })
    }),
    3: Object.freeze({
        npc: Object.freeze({
            name: '뿌리끝의 드루이드, 하켄',
            bark: '“자네… 아직도 살아있다니, 기적이군… 이제 순환을 끊을 의무가 너를 부르는 것 같네”',
            loopBark: '“묘한 기분이 드는군. 자네가 날 보는 그 눈빛 말일세.”',
            classBarks: Object.freeze({
                warrior: '“그 검을 이 늙은이에게서 치워주지 않겠나?”',
                wanderer: '“날 그렇게 노려보진 말게나.”',
                archer: '“바람결은 언제나 자네 편일 것이네.”',
                cleric: '“불로서 율서를 써 내려갈 것이면 포기하게, 나도 이미 경험이 있네”',
                occultist: '“나에게서 물어보고 싶은 것이 많아보이는구려”',
                alchemist: '“난. 난 그런 걸 만들 능력이 없네. 날 텃밭으로 보는 겐가? 무례하구려”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '거꾸로 매달린 탄원서', bark: '“한 모금만 남겨 주십시오. 어린 가지가 마릅니다. (허공뿌리 탄원서)”' }),
        boss: Object.freeze({})
    }),
    4: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“내가 여기 있는 이유는 묻지 말게. 자네는 도움이 필요해.”',
            loopBark: '“잠시 내 말 좀 들어주게.”',
            classBarks: Object.freeze({
                warrior: '“대검을 벼려줄 사람이 필요하지 않나?”',
                wanderer: '“방랑자, 더 이상 방랑이 아닌 것 같네만”',
                archer: '“미궁의 바람의 인도를 느끼는군, 화살이 더 필요하지 않나?”',
                cleric: '“향로에 넣을 숯이 필요하지 않소?”',
                occultist: '“비술사? 사술사? 아니면.... 마녀, 그대를 어찌 부르면 될지 모르겠구나.”',
                alchemist: '“거긴 맹독이라네. 그 병마개는 대체 언제 열었나!”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '깨진 수액 항아리의 낙인', bark: '“중정의 정원사는 영원하리며 언젠가 다시 부르실 것이다! (부제녀 절명록)”', afterClear: true }),
        boss: Object.freeze({ defeat: '“지주근의 주인이 널 보냈구나… 그분께.... 두 번째 반란을... 알려야...”' })
    }),
    5: Object.freeze({
        npc: Object.freeze({
            name: '벼림꾼 오르가',
            bark: '“난 탄화모루의 대장장이 오르가, 이 탄화목 모루는 특별하지!”',
            loopBark: '“내 망치 자국이군. 이상해. 난 오늘 자네를 처음 봤는데.”',
            classBarks: Object.freeze({
                warrior: '“대검을 벼려주지. 음? 흠. 내가 너의 대검을 언제 벼려줬지?”',
                wanderer: '“방패 같은 게 필요하지 않겠나? 움직임에 방해가 되나? 다른 방법을 찾아주면 되나?”',
                archer: '“화살촉 하나하나에 내 모루의 손길이 왜 있는 거지? 단골이셨나?”',
                cleric: '“사제님이 이리 누추한 곳에는 무슨 일이신가! 이 김에 내 모루에 축성이라도 해줘.”',
                occultist: '“이상한 눈으로 날 보지 마, 아니면 벌써 요사스러운 사술을 쓴 건 아니지?”',
                alchemist: '“그, 그거 들고 나한테 너무 붙지 마. 터지는 건 아니지? 붙지 말라니까?”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '가시에 찢긴 하켄의 일지', bark: '“어머니가 두려움을 거두신다면 이 불을 놓을 텐데. (하켄의 일지)”' }),
        boss: Object.freeze({ half: '“이 가시를 뚫어 보게. 불꽃을 품은 채로도 뿌리를 살릴 수 있겠나?”', defeat: '“그래, 그거야. 자, 이제 내 뿌리를 밟고 올라가라.”' })
    }),
    6: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“금빛 축도가 끊긴 지금, 호혜를 잃은 정원사의 몰골이 말이 아니네”',
            loopBark: '“정원사의 손끝이 떨리고 있소. 당신을 두려워하는 게 모든 중정을 휘감고 있네”',
            classBarks: Object.freeze({
                warrior: '“이 앞길, 대검을 충분히 깊게 찔러야 확실할 걸세.”',
                wanderer: '“정원사는 더 이상 완전무결이 아니네, 암살할 수 있다는 이야기지”',
                archer: '“이 두려움의 공기가 느껴지나? 흐름을 타고 건너가서 끝내게나”',
                cleric: '“자네의 새로운 성률에는 정원사는 끼어있지 않겠군”',
                occultist: '“자네의 비술은 어느 경지까지 오른 거지? 이 중정을 덮을 수 있나?”',
                alchemist: '“정원사의 피를 담아 뒀다고? 그 병은 좀 멀리 두시오.”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '부러진 가위 안쪽의 명문', bark: '“어머니의 침묵을 오늘도 내 손으로 받아 적었다. (정원사의 회고)”' }),
        boss: Object.freeze({ half: '“후임자는 필요 없다! 어머니의 영원이 곧 목령이다!”', defeat: '“베른… 그 눈을 거두면, 그 글도 지워질 줄 알았다.”' })
    }),
    7: Object.freeze({
        npc: Object.freeze({
            name: '배교자 이벨',
            bark: '“난 이벨이야. 네가 오르자 줄기 안에서 발소리가 들리기 시작했어.”',
            loopBark: '“너, 왜 날 알고 있는 거야?”',
            classBarks: Object.freeze({
                warrior: '“그 작은 몸보다 대검이 더 큰 거 같은데, 범상치 않은 손님이네”',
                wanderer: '“너도 나와 같은 방랑의 바람이 부는 거 같아. 난 배교자의 낙인이 있지만 하하”',
                archer: '“저 작은 뿌리들도 바람결을 따라 출구를 찾는구나.”',
                cleric: '“같은 배교자인 거야? 아니면 이단? 어쨌든 좋아!”',
                occultist: '“내가 눈을 안 마주치는 건 사술을 피하려는 거야. 널 안 반기는 게 아니고.”',
                alchemist: '“나 좀… 봐줄래? 그 나뭇결은 언제까지 만지고 있을 거야…?”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '삽목 선봉대의 선언문', bark: '“스스로 줄기를 찢고 떠나는 것이 순환이요 어머니는 우리를 저버렸도다. (삽목의 서)”' }),
        boss: Object.freeze({})
    }),
    8: Object.freeze({
        npc: Object.freeze({
            name: '배교자 이벨',
            bark: '“나도 여기까진 처음이야. 저 장막 속에 누가 먼저 들어갔지?”',
            loopBark: '“묘하네, 이 장막… 모든 기억이 쓰여있는 것 같아. 그리고 처음 오는 네가 언급돼”',
            classBarks: Object.freeze({
                warrior: '“저기 네 그림자 좀 봐. 검이 무거운지 한 박자씩 늦잖아.”',
                wanderer: '“헤매지 않아도 돼. 날 따라와. 장막을 걷을 방법을 찾아볼게.”',
                archer: '“저기 봐 어쭙잖게 따라 해서 활시위도 없는 놈이 있네?”',
                cleric: '“이단이다!! 널 따라 하는 이단이야! 뭔가 내가 말하니까 이상하네”',
                occultist: '“이 베일의 사술법을 알고 있다고? 처음 오는 게 아니야? 너 윗분들 출신인 거야?”',
                alchemist: '“그림자가 너랑 똑같은 병을 들고 있네. 섞어 볼 생각은 마.”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '장막에 남은 손자국', bark: '“저편에서 먼저 손을 내밀었다. 내가 손을 들기도 전에. (순례록)”' }),
        boss: Object.freeze({ half: '「순례자가 멈춰 서자 장막에 비친 그림자들만 한 걸음 더 내딛는다.」' })
    }),
    9: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“저 소리를 들어 보시오. 아홉 가닥이 번갈아 한 번씩 숨을 쉬고 있소.”',
            loopBark: '“그대가 다가가니 저 아홉 가닥이 한꺼번에 그쪽으로 기우는군.”',
            classBarks: Object.freeze({
                warrior: '“자네는 이 상황이 왠지 익숙해보이는군”',
                wanderer: '“자네의 방랑이 어찌, 여기서는 확실해보이오”',
                archer: '“자네가 날리는 바람의 기운이 저 고치와 이리도 비슷하다니…”',
                cleric: '“저 고치는 너의 예언서에 쓰여있는 겐가? 어떤 계시가 이리도 정확할 수 있나”',
                occultist: '“아홉 생명을 묶는 고대 마법? 고대 마법이라니, 자네는 어찌 아는 겐가”',
                alchemist: '“이쯤 하면 자네의 약초 주머니도 다 찼을 텐데… 그 약초 주머니에 무언가 한 겐가”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '고치의 기도문', bark: '“오늘은 내가 너를 품을게. 내일은 네가 나를 품어 줘. (비탄의 어머니)”' }),
        boss: Object.freeze({ defeat: '「비탄의 어머니가 품을 풀자 고치에서 깨어난 형상이 차륜으로 떠오른다.」' })
    }),
    10: Object.freeze({
        npc: Object.freeze({
            name: '관측자의 그림자, 베일라',
            bark: '“기다렸습니다, 삽목의 낙과여. 저는 관측자의 그림자, 베일라입니다.”',
            loopBark: '“이번에도 손을 내미셨네요. 그 한 뼘을 좁힐 길이 있습니다.”',
            classBarks: Object.freeze({
                warrior: '“당신은 하나이면서 많은 모습을 가질 수 있는 존재. 그분의 의지이며 당신의 의지”',
                wanderer: '“움직임이 다르더라도 그대를 압니다. 저에게만 허락된 유흥일까요?”',
                archer: '“이번에는 바람결을 타고 오셨나요? 다음에는 그림자가 되어보는 것도 재밌어보이네요.”',
                cleric: '“기도문, 마법서, 연금술식. 이들 또한 모두 하나의 형태로서 당신에게서 비롯되었군요”',
                occultist: '“사술이 보이는 눈으로 오셨군요, 어떤 고대 비술이 보이시나요?”',
                alchemist: '“이런 모습조차 가능하신 걸까요? 아니면 서로 다른 마음이라도 갖고 있으신 건가요?”'
            }),
            tone: 'cyan'
        }),
        stele: Object.freeze({ title: '합일의 차륜 비문', bark: '“하나이되 아홉, 아홉이었어야 될 하나. 거절된 숨결, 순환의 파문(차륜의 메아리)”' }),
        boss: Object.freeze({ defeat: '「맞뻗은 두 손끝이 한 뼘의 틈을 남기고 멈추며, 차륜 아래로 혼돈의 심연이 열린다.」' })
    })
});

const STORY_TRIAL_ENCOUNTERS = Object.freeze({
    trial_1: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“무딘 껍질을 뜯는 행위는 아무도 해본 적이 없어서 나도 장담하기 어렵군.”', tone: 'gold' }),
        stele: Object.freeze({ title: '껍질에 새긴 글', bark: '“껍질을 찢는 고통을 피하는 물러섬은 나태함이라.”' }),
        boss: Object.freeze({ intro: '군더더기를 도려내는 회랑의 집행자가 끝에서 모습을 드러낸다.', half: '집행자의 칼날이 회랑 벽면과 부딪히며 매서운 불꽃을 튀긴다.', defeat: '시련을 견뎌낸 낙과의 몸 위에 첫 번째 전직의 각인이 새겨진다.' })
    }),
    trial_2: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“별난 네 성질을 증명해봐”', tone: 'gold' }),
        stele: Object.freeze({ title: '세 수조의 기록', bark: '“세 수조를 건너며 결이 갈라지지 않았다면 각인을 새겨라. (화로 규율)”' }),
        boss: Object.freeze({ intro: '세 화로의 열기와 한기가 삼원 제단 중앙의 수호자에게 응집된다.', half: '수호자의 몸에서 화염, 서리, 번개의 파동이 교차하며 제단을 흔든다.', defeat: '삼원의 세례를 마친 수액의 핵이 흔들리지 않는 경도를 얻는다.' })
    }),
    trial_3: Object.freeze({
        npc: Object.freeze({ name: '배교자 이벨', bark: '“나무의 피가 피워 낸 독무야. 이곳은 오래전부터 금지된 구역이었어.”', tone: 'violet' }),
        stele: Object.freeze({ title: '독무에 잠긴 묘비', bark: '“어머니의 숨결이 끊어지는 독무. 숨을 쉬되 흩어지지 말라. (정원 묘비)”' }),
        boss: Object.freeze({ intro: '썩은 수액을 머금은 정원의 수호자가 독무 중심에서 모습을 드러낸다.', half: '수호자가 내뿜는 짙은 독무가 정원 바닥의 빈틈을 잠식해 들어온다.', defeat: '부식되지 않는 의지를 증명한 낙과 위에 세 번째 전직이 열린다.' })
    }),
    trial_4: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“여긴 벌써부터 숨이 막히는군. 빨리 지나가자.”', tone: 'gold' }),
        stele: Object.freeze({ title: '갈림길의 비문', bark: '“회랑은 누구도 반기지 않으나 길을 아는 것은 회랑뿐이니라. (비문)”' }),
        boss: Object.freeze({ intro: '피와 공허가 교차하는 네거리 심장부에서 미궁의 심판자가 깨어난다.', half: '십자 회랑의 네 벽면에서 핏빛 칼날과 공허의 파동이 동시에 교차한다.', defeat: '십자의 교차를 넘어선 의지가 마침내 전직의 핵심에 도달한다.' })
    }),
    trial_5: Object.freeze({
        npc: Object.freeze({ name: '관측자의 그림자, 베일라', bark: '“모든 재생과 온기가 거절된 혹한 속에서 피워 내는 것을 관찰하게 되면 좋겠네요.”', tone: 'cyan' }),
        stele: Object.freeze({ title: '백야의 기록', bark: '“차디찬 땅에서 피어난 꽃을 찾으라. 그것이 참된 순환이니. (백야 기록)”' }),
        boss: Object.freeze({ intro: '모든 수액과 재생이 얼어붙은 백야의 중심에서 혹한의 수호자가 깨어난다.', half: '혹한의 파동이 회랑의 숨통을 조이며 낙과의 마지막 한계를 시험한다.', defeat: '극한의 겨울을 깨고 마침내 낙과 본연의 재능이 완전하게 개화한다.' })
    })
});

// 샛길에서 읽은 비문은 보상 없는 현장 기록으로 남는다. 기존 무대 문구가 유일한 출처이며,
// 발견 전에는 저널 목록·해금 조건·전체 수에서 빠진다. 저장은 기존 journalEntries만 사용한다.
for (const [zoneId, story] of [
    ...Object.entries(STORY_ACT_ENCOUNTERS).map(([act, story]) => /** @type {const} */ ([Number(act) - 1, story])),
    ...Object.entries(STORY_TRIAL_ENCOUNTERS)
]) {
    const id = 'inscription_' + zoneId, stele = story.stele;
    JOURNAL_DB[id] = { title: stele.title, lines: [stele.bark], hidden: true,
        discoveryOnly: true, afterClear: 'afterClear' in stele && stele.afterClear === true };
    JOURNAL_ENTRY_ORDER.push(id);
}

// One per unlock (data/content-progression.js CONTENT_UNLOCK_CATALOG id); default closes the loop result.
const STORY_LOOP_MILESTONES = Object.freeze({
    craft: Object.freeze({
        narration: Object.freeze(['우물 바닥 옆의 무너진 지하 공방에서 묵직한 망치 소리가 울려 퍼집니다.', '손끝에 남은 전투의 감각이 마법의 새싹과 강철의 결을 다루는 기술로 깨어납니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“나무의 새싹과 이슬도 내 모루 위에선 강철의 날을 세우는 약재가 되지.”'
    }),
    market: Object.freeze({
        narration: Object.freeze(['속 빈 줄기 외곽의 어두운 틈새마다 살아남은 삽목들이 좌판을 펼칩니다.', '중정이 버린 파편과 금기된 수액이 이곳에서는 생명을 잇는 화폐로 거래됩니다.']),
        speaker: '배교자 이벨',
        quote: '“기도문보단 당장 손에 쥐는 새싹 하나가 목숨을 살리는 법이야.”'
    }),
    hall: Object.freeze({
        narration: Object.freeze(['무너진 모루터 안쪽에 사투를 버텨낸 무구들의 전시대가 세워집니다.', '이가 나간 검날마다 당신이 헤쳐 온 전장의 흔적이 깊게 새겨져 있습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“잘 벼려진 쇠는 주인이 바뀌어도 제 궤적을 기억하는 법이다.”'
    }),
    support: Object.freeze({
        narration: Object.freeze(['지주근 바닥에서 건져 올린 룬의 파편들이 주력 기술의 맥동에 공명하기 시작합니다.', '하나의 칼끝에 여러 갈래의 결을 덧대어 위력을 증폭시킬 수 있습니다.']),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“줄기 하나에 잔가지를 엮으면 수액의 물살도 배로 거세지는 법이지.”'
    }),
    gemForge: Object.freeze({
        narration: Object.freeze(['군주의 핵과 창공의 정수가 룬의 중심부에 뜨거운 압력을 불어넣습니다.', '불길 속에서 제련된 룬이 이전보다 훨씬 날카로운 기운을 내뿜습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“강철만 두드리는 게 아니다. 영혼이 깃든 보석도 달궈야 날이 선다.”'
    }),
    engraving: Object.freeze({
        narration: Object.freeze(['룬의 표면에 미세한 홈을 파고 금기된 문양을 새겨 넣습니다.', '각인이 완성되자 기술이 뻗어 나가는 궤적 자체가 달라집니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“표면에 새긴 각인 한 줄이 칼날이 나아갈 방향을 통째로 바꾸지.”'
    }),
    gemAwakening: Object.freeze({
        narration: Object.freeze(['스무 번의 성장을 마친 룬이 각성 잔향을 삼키며 한계를 넘어섭니다.', '완전히 깨어난 기술에서 이전과는 차원이 다른 서슬이 피어오릅니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“임계점을 넘은 보석이 마침내 별의 파장과 같은 빛을 내기 시작했군요.”'
    }),
    codex: Object.freeze({
        narration: Object.freeze(['한 번 손에 넣었던 전설적인 유물의 형상과 기운이 도감에 영구히 기록됩니다.', '차곡차곡 쌓인 유물의 기억이 당신의 무장을 보이지 않는 곳에서 지탱합니다.']),
        speaker: '접목사 베른',
        quote: '“손에서 떠난 유물이라도 그 안에 깃든 기운은 나이테에 길이 남는다.”'
    }),
    journal: Object.freeze({
        narration: Object.freeze(['우물 바닥부터 수관 끝까지 흩어진 서판과 판결문이 하나의 기록철로 묶입니다.', '되찾은 진실 한 줄마다 당신의 육신을 단단하게 받쳐 줍니다.']),
        speaker: '접목사 베른',
        quote: '“잘려 나간 가지들의 유언을 잊지 않는 한, 너는 결코 무뎌지지 않는다.”'
    }),
    stump: Object.freeze({
        narration: Object.freeze(['베른이 작은 그루터기 함을 건넵니다. 뚜껑 안쪽의 나이테가 발밑의 뿌리와 꼭 맞습니다.', '함에 씨앗을 심으면 전투를 거치며 꽃, 열매, 덩굴, 뿌리 중 하나로 자랍니다.']),
        speaker: '접목사 베른',
        quote: '“시든 싹 옆에 그 색을 살릴 씨앗을 놓아 보시오. 숨이 돌아올 거요.”'
    }),
    records: Object.freeze({
        narration: Object.freeze(['지금까지의 처치 수와 도달 깊이가 그루터기 나이테 위에 또렷이 기록됩니다.', '지나온 궤적과 지금의 궤적을 비교하며 다음 등반의 보폭을 가늠합니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“기록된 숫자는 거짓말을 하지 않습니다. 당신의 칼끝은 거듭될수록 빨라집니다.”'
    }),
    loopTree: Object.freeze({
        narration: Object.freeze(['반복되는 등반 끝에 축적된 기억이 영구적인 뿌리 회로로 자리 잡습니다.', '모든 것이 처음으로 돌아가도 밑동에 새겨진 이 힘만큼은 사라지지 않습니다.']),
        speaker: '접목사 베른',
        quote: '“가지가 꺾이고 줄기가 흔들려도 밑동에 새겨진 나이테는 지워지지 않는다.”'
    }),
    trials: Object.freeze({
        narration: Object.freeze(['세계수 아래 다섯 회랑으로 통하는 석문이 열립니다.', '첫 시련을 넘으면 낙과의 껍질에 전직의 각인이 새겨집니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“껍질을 찢고 나온 다음에야 어떤 싹이었는지 알 수 있지.”'
    }),
    battleTrials: Object.freeze({
        narration: Object.freeze(['오르가가 닫혀 있던 회랑의 문을 엽니다.', '함정 사이를 지나 수호자를 넘을 때마다 각인이 하나씩 깨어납니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“함정을 피하고 수호자를 베어내라. 그게 내 모루의 시험 방식이다.”'
    }),
    fossil: Object.freeze({
        narration: Object.freeze(['뿌리 아래 고대 미궁에서 캐낸 화석이 모루 위에 오릅니다.', '태고에 굳어버린 생명의 결정이 장비에 원하는 방향의 힘을 불어넣습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“미궁 밑바닥에 굳은 화석을 갈아 넣으면 강철이 원하는 성질을 물게 되지.”'
    }),
    fossilRestore: Object.freeze({
        narration: Object.freeze(['미궁 깊은 층에서 건져 올린 원시 화석의 흙껍질을 벗겨내고 본래의 결을 복원합니다.', '정제된 고대 화석은 일반 제작으로는 닿을 수 없는 깊은 옵션을 깨웁니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“오래 묵은 원시 화석일수록 껍질을 잘 벗기면 진국이 나오는 법이다.”'
    }),
    advancedSpores: Object.freeze({
        narration: Object.freeze(['부패와 균열, 혼돈의 기운을 머금은 식물을 다루는 고급 수확 제작이 해금됩니다.', '위험한 독성 수확물을 덧입혀 장비의 공격성을 극한까지 끌어올립니다.']),
        speaker: '배교자 이벨',
        quote: '“독이 강할수록 약도 독해지는 법이지. 손에 닿지 않게 조심해서 다뤄.”'
    }),
    labyrinth: Object.freeze({
        narration: Object.freeze(['정원사 이전의 시대에 지어진 지하 서고, 고대 미궁의 첫 번째 석문이 열립니다.', '기억을 먹고 구조가 바뀌는 끝없는 회랑에서 화석과 봉인편린이 기다립니다.']),
        speaker: '접목사 베른',
        quote: '“미궁의 균사는 침입자의 발걸음을 먹고 끝없이 새로운 방을 빚어내지.”'
    }),
    jewel: Object.freeze({
        narration: Object.freeze(['공허의 끌로 장비에 소켓을 뚫고 응축된 주얼을 끼워 넣는 세공술이 열립니다.', '작은 보석 하나가 장비 전체의 성질을 날카롭게 조율합니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“공허의 끌로 판 홈에 주얼을 박으면 죽은 철에도 새로운 맥박이 뛴다.”'
    }),
    talisman: Object.freeze({
        narration: Object.freeze(['고대 미궁의 봉인편린으로 잘려 나간 옛 가지들의 원한이 깃든 부적을 깨웁니다.', '그루터기 함에 묻어 피를 먹이면 부적에 잠든 고대의 권능이 눈을 뜹니다.']),
        speaker: '배교자 이벨',
        quote: '“마른 나뭇조각에 새긴 원한이 때로는 그 어떤 갑옷보다 든든하거든.”'
    }),
    beehive: Object.freeze({
        narration: Object.freeze(['썩은 수액을 먹고 비대해진 지하 벌집 군락으로의 원정로가 열립니다.', '위험도를 높일수록 여왕의 밀실에 숨겨진 진귀한 로열젤리와 밀랍을 얻습니다.']),
        speaker: '배교자 이벨',
        quote: '“달콤한 로열젤리 냄새에 취하진 마. 여왕의 독침은 갑옷도 뚫으니까.”'
    }),
    voidrift: Object.freeze({
        narration: Object.freeze(['어긋난 나이테의 틈새로 세계수 바깥의 공허가 스며드는 균열 지대가 발견됩니다.', '밀려드는 공백의 무리를 베어내고 장비를 뚫는 공허의 끌을 수확합니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“나이테가 갈라진 틈으로 바깥의 공허가 새어 들어오고 있습니다.”'
    }),
    meteorSite: Object.freeze({
        narration: Object.freeze(['수관 바깥의 천공에서 떨어진 검은 운석이 줄기 옆구리에 불타는 분화구를 남겼습니다.', '사냥으로 하늘 균열이 열릴 때 진입하면 별의 쇳조각이 깃든 유물을 얻습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“천공에서 추락한 별의 파편이 아직 식지 않은 채 주인을 기다립니다.”'
    }),
    timerift: Object.freeze({
        narration: Object.freeze(['과거와 미래의 시간이 한자리에서 충돌하는 시간의 균열이 열립니다.', '과거의 제단에 두 유물을 올리고 시간압을 견뎌내면 시대를 초월한 융합 유물이 탄생합니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“어제의 쇠와 내일의 쇠를 한 모루에서 두드리면 시간을 넘는 물건이 나오지.”'
    }),
    colony: Object.freeze({
        narration: Object.freeze(['죽은 뿌리 껍질을 파먹던 갑충 군락이 방벽을 넘어 끝없이 범람하기 시작합니다.', '밀려오는 파동을 막아내고 군락 수호판에 꺾이지 않는 방어의 각인을 세웁니다.']),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“죽은 껍질을 탐하는 벌레 떼다. 한 걸음도 방벽 안으로 들이지 마라.”'
    }),
    sky: Object.freeze({
        narration: Object.freeze(['수관이 닿지 못한 허공 위로 부러진 가지들을 쌓아 올린 창공의 탑이 열립니다.', '역중력의 층계를 오를수록 영구히 사라지지 않는 응축된 창공의 정수를 얻습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“탑의 끝에서 엘라하가 지키는 경계를 보게 될 겁니다.”'
    }),
    cube: Object.freeze({
        narration: Object.freeze(['지하계 깊은 층의 적들에게서 고대 동력원인 코어가 떨어지기 시작합니다.', '장비의 심장부에 코어를 장착해 전투 방식의 중심축을 세웁니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“지하계 깊은 곳에서 건진 동력 핵이다. 네 무구의 심장에 끼워 넣어라.”'
    }),
    talent: Object.freeze({
        narration: Object.freeze(['눈보라에 잠긴 혹한의 미궁을 돌파할 자격을 얻어 재능 개화의 길이 열립니다.', '얼어붙은 시련 속에서 피어난 개화 카드는 영원히 시들지 않는 힘으로 남습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“모든 온기가 사라진 겨울의 끝에서 당신만의 진짜 재능이 개화합니다.”'
    }),
    chaosRealm: Object.freeze({
        narration: Object.freeze(['수관 끝의 차륜을 넘어 세계수가 드리운 거대한 그림자, 혼돈계가 열립니다.', '다섯 권역의 아틀라스 지도를 따라 세계수의 그림자와 심연을 추적합니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“이제 줄기 안쪽의 온실이 아니라 나무가 드리운 그림자를 관측할 차례입니다.”'
    }),
    deepChaos: Object.freeze({
        narration: Object.freeze(['혼돈 스무 번째 층계의 바닥이 무너지며 끝을 알 수 없는 심화 혼돈이 열립니다.', '더 깊은 어둠으로 내려갈수록 영구적인 심화 성장의 보상이 뒤따릅니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“스무 번째 층계 아래에는 정원사의 가위조차 닿지 못한 심연이 있습니다.”'
    }),
    deepTree: Object.freeze({
        narration: Object.freeze(['심화 등반과 극점 토벌로 모은 포인트가 가장 깊은 뿌리 줄기에 각인됩니다.', '뿌리 심층에 새겨진 심화 패시브가 당신의 기본 체급을 영구히 끌어올립니다.']),
        speaker: '접목사 베른',
        quote: '“가장 깊은 암반을 뚫고 내린 뿌리는 그 어떤 도끼질에도 뽑히지 않는다.”'
    }),
    underworld: Object.freeze({
        narration: Object.freeze(['세계수의 뿌리 끝을 넘어 대지의 심장부로 내려가는 지하계 통로가 열립니다.', '타오르는 지핵을 향해 내려가며 영구히 유지되는 고대 룬을 수집합니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“뿌리 밑바닥을 태우는 지핵의 불길 속에 태고의 룬 문자가 잠들어 있다.”'
    }),
    cosmos: Object.freeze({
        narration: Object.freeze(['수관 너머로 다섯 은하의 항로가 열립니다.', '은빛 차륜이 그리는 궤도를 따라 달의 존재 아리안로드에게 다가갑니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“세계수의 수관을 넘어 다섯 별의 궤도가 맞물리는 성간이 열렸습니다.”'
    }),
    ocean: Object.freeze({
        narration: Object.freeze(['가장 깊은 뿌리가 닿아 있던 빛 없는 검은 바다, 심해의 해구가 열립니다.', '짓누르는 수압을 견디며 천 미터 아래에서 태초의 바다를 기억하는 비포르네우스를 찾습니다.']),
        speaker: '접목사 베른',
        quote: '“가장 깊은 뿌리는 흙이 아니라 빛 한 점 없는 검은 바다를 마시고 있었지.”'
    }),
    fishing: Object.freeze({
        narration: Object.freeze(['검은 해구 가장자리의 고요한 물가에서 심해의 생명체를 건져 올릴 낚시터가 열립니다.', '건져 올린 어획물의 도감 기록과 보너스는 영구히 사라지지 않고 유지됩니다.']),
        speaker: '접목사 베른',
        quote: '“잠시 칼을 내려놓고 검은 물결이 보내오는 태고의 숨결을 낚아 보아라.”'
    }),
    duel: Object.freeze({
        narration: Object.freeze(['다른 이들이 세계수를 오르며 남긴 전투 기록이 결투장에 펼쳐집니다.', '같은 길을 다르게 헤쳐 온 상대와 겨룹니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“다른 이가 같은 고비를 어떻게 넘겼는지 잘 봐 둬.”'
    }),
    beyond: Object.freeze({
        narration: Object.freeze(['비탄의 고치 안에 남은 아홉 손자국이 한꺼번에 떨립니다.', '당신보다 먼저 빚어진 낙과들이 경계 너머에서 눈을 뜹니다.']),
        speaker: '제7호 낙과, 완성작',
        quote: '“우리가 먼저 눈을 떴어. 그런데 왜 네가 저 아래까지 갈 수 있었지?”'
    }),
    default: Object.freeze({
        narration: Object.freeze(['아홉 삽목에게 생명이 건너가기 전에 어머니 나무가 불길에 쓰러집니다.', '시간이 처음으로 돌아갑니다. 검은 불꽃이 품은 기억은 우물에서도 사라지지 않습니다.']),
        speaker: '규율의 목소리',
        quote: '“물려받을 생명이 남았는데 불꽃이 먼저 닿았군. 다시 시작하라.”'
    })
});

// The boss lines of the endgame fights, spoken like an act boss's (key: zone id; an atlas map's apex boss by its
// atlasStages id).
const woodsmanLines = Object.freeze({
        intro: '“종착점에 닿았군, 순환을 거부한 나무의 낙과여. 네 불꽃을 시험해 보자.”',
        half: '“수확될 열매가 감히 나무꾼의 도끼자루를 태우려 드는가!”',
        defeat: '“훌륭하다… 이제 너희는 수확될 묘목이 아니라 스스로 서는 새로운 숲이다.”'
    });

const STORY_ENDGAME_ENCOUNTERS = Object.freeze({
    apex_gardener: Object.freeze({
        half: '“잘라내도 잘라내도 다시 자라나는군! 네놈이 정녕 이 나무의 종말이냐!”'
    }),
    apex_archbishop: Object.freeze({
        intro: '검은 불꽃의 잉걸을 지키는 화로의 괴브니우가 제단 위에서 강림한다.',
        half: '“타올라라! 나무의 썩은 속살을 모두 태워야 검은 태양이 떠오른다!”',
        defeat: '화로의 파수꾼이 물러나고 제단 위에 꺼지지 않는 검은 잉걸이 남는다.'
    }),
    apex_devourer: Object.freeze({
        intro: '자립의 군집과 혈맥을 다스리는 케르눈노스가 심재를 뚫고 모습을 드러낸다.',
        half: '끝없는 군집의 생명력이 전장을 덮치며 사방에서 혈맥의 뿔이 솟구친다.',
        defeat: '케르눈노스가 힘을 거두며 스스로 순환하는 고대의 생명 핵이 쏟아진다.'
    }),
    pinnacle_underking: Object.freeze({
        intro: '검은 불꽃의 열기를 벼려낸 태양의 고대 존재, 벨라-루가 눈을 뜬다.',
        half: '태초의 용광로가 들끓으며 순환의 법칙을 태우는 검은 화염이 내리꽂힌다.',
        defeat: '태양의 시험이 끝나고 뿌리 아래를 짓누르던 영겁의 침묵이 갈라진다.'
    }),
    pinnacle_leviathan: Object.freeze({
        intro: '회귀조차 지우지 못한 태고의 바다에서 비포르네우스가 떠오른다.',
        half: '수만 번의 윤회를 기억하는 심해의 검은 사술이 숨통을 조여 온다.',
        defeat: '심연의 인도자가 가라앉으며 지워지지 않는 태초의 기억 길이 열린다.'
    }),
    pinnacle_sky: Object.freeze({
        intro: '세계수의 침식을 막는 창공의 경계에서 고대 왕 엘라하가 강림한다.',
        half: '경계를 수호하는 창백한 달빛과 비술의 벼락이 창끝으로 쏟아진다.',
        defeat: '엘라하가 검을 거두고, 수관 너머 고대의 천공이 활짝 열린다.'
    }),
    cosmos_astra: Object.freeze({
        intro: '검은 불꽃에 불멸의 그림자를 입힌 달의 존재, 아리안로드가 빛난다.',
        half: '은빛 차륜과 별의 중력이 성간의 궤도를 뒤틀며 규율의 시간을 짓누른다.',
        defeat: '아리안로드가 길을 허락하며 최초의 어머니 나무가 시작된 경계가 열린다.'
    }),
    woodsman: woodsmanLines,
    rival_overheat: Object.freeze({
        intro: '“가까이 와. 네 안에서도 이만큼 뜨거운 게 뛰니?”',
        defeat: '“한 번만이라도 식혀 주지 그랬어.”'
    }),
    rival_dull: Object.freeze({
        intro: '“내 안의 한 방울도 빼앗기지 않겠다.”',
        defeat: '“금이 간 자리에서… 싹이 나고 있어.”'
    }),
    rival_glutton: Object.freeze({
        intro: '“네 안에서 여덟 목소리가 들려. 내게도 좀 나눠 줘.”',
        defeat: '“이제야 들려. 저건 배고파 우는 소리였구나.”'
    }),
    rival_afterimage: Object.freeze({
        intro: '“날 보고 있지? 제발 눈을 감지 마.”',
        defeat: '“나도 한 번쯤은 네 손에 닿고 싶었어.”'
    }),
    rival_backedge: Object.freeze({
        intro: '“넌 왜 위로 올라와? 우린 거기서 빠져나오려 했잖아.”',
        defeat: '“나를 밀어낸 건… 내 안에서 뛰던 맥이었어.”'
    }),
    rival_masterwork: Object.freeze({
        intro: '“아홉이 내게 입을 모아 말했어. 이제 다 됐다고.”',
        half: '“모두의 맥이 내 안에서 뛰는데, 어째서 네게만 손을 뻗는 거야?”',
        defeat: '“그날 잠든 아홉이 너를 꿈꾸었구나.”'
    }),
    outside_chaos_woodsman: woodsmanLines,
    pinnacle_observer: Object.freeze({
        intro: '“여섯 고대 존재의 인정을 받았군요. 최초의 시작점 앞에서 당신을 달아보겠습니다.”',
        half: '“어머니 나무의 두려움도, 나무꾼의 수확도 넘었군요. 하지만 이 경계는 더 깊습니다!”',
        defeat: '“관측을 종료합니다. 당신은 이제 규율을 벗어나 새 세계로 나아갈 주인입니다.”'
    })
});

// The loop transition cinematic (js/loop-cinematic-ui.js): voice is the voice over the abyss on the first loop (four lines in order,
// speaker shown as the subtitle tag), unlock the one line over the unlock step (speaker: a STORY_NPCS id, its portrait and name).
const STORY_LOOP_CINEMATIC = Object.freeze({
    voice: Object.freeze({
        speaker: '어둠 너머의 목소리',
        lines: Object.freeze(['“여기까지 왔군.”', '“아직 아홉에게 숨이 건너가지 않았다.”', '“처음부터 다시 올라와라.”', '“네 안의 검은 불꽃이 네가 걸어온 길을 기억할 테니.”'])
    }),
    unlock: Object.freeze({
        speaker: 'veila',
        line: '“시간이 되감기는 틈이 열렸습니다.”'
    })
});

export { SUPPLIED_STORY_SCENES, STORY_BRIDGE_SCENES, STORY_JOURNAL_SCENES, STORY_QUOTE_PLACEMENT, STORY_SCENE_QUOTES, STORY_CLASS_ORIGINS, STORY_NPCS, STORY_ACT_ENCOUNTERS, STORY_TRIAL_ENCOUNTERS, STORY_LOOP_MILESTONES, STORY_ENDGAME_ENCOUNTERS, STORY_LOOP_CINEMATIC };
