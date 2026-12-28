import { JOURNAL_DB, JOURNAL_ENTRY_ORDER } from './maps.mjs';
// Story text (docs/story-bible.md), brought in by scripts/import-story-pack.cjs. Scenes play at act start and end and
// fill the journal (js/story-journal-ui.js); the room-stage lines are spoken over the battlefield
// (js/canvas-act-title-card.js); the unlock lines sit in the unlock window and the loop result
// (js/content-progression-ui.js, js/loop-ui.js).
const SUPPLIED_STORY_SCENES = Object.freeze([
    {"id":"prologue","title":"프롤로그, 밑거름의 우물","act":0,"phase":"start","journal":"prologue","image":"assets/journal/prologue.webp","lines":["이 세계의 모든 생명은 거대한 세계수의 가지로 태어나지만, 뿌리내리지 못한 당신은 정원사의 판결 아래 밑거름의 우물로 버려졌습니다.","그러나 썩은 진흙과 부러진 가지들 속에서, 당신은 끝내 숨을 거두지 않고 차가운 눈을 떴습니다."]},
    {"id":"act_2_end","title":"액트 2, 다시 추락하다","act":2,"phase":"end","journal":"act_2","image":"assets/journal/unified-20260910/act-2.webp","lines":["잔뿌리 매듭을 가르고 오른 중정에서, 부정한 은총의 부제녀가 길을 가로막았습니다.","그녀의 심장을 꿰뚫었으나 중정 바닥의 황금 수액관이 맥동하자 상처는 순식간에 다시 붙었고, 되살아난 일격에 당신은 아래쪽 허공뿌리로 추락했습니다."]},
    {"id":"act_3_start","title":"액트 3, 영원의 힘","act":3,"phase":"start","journal":"act_3","image":"assets/journal/unified-20260910/act-3.webp","lines":["당신이 추락한 허공뿌리 현수림은 잎 하나 없이 말라비틀어져, 바람이 불 때마다 마른 가지들이 서로 부딪혀 울었습니다.","중정의 불멸을 지탱하는 황금 길의 수액 수송로가 이 굶주린 숲 너머 미궁으로 이어져 있었습니다."]},
    {"id":"act_4_end","title":"액트 4, 조력자의 정체","act":4,"phase":"end","journal":"act_4","image":"assets/journal/unified-20260910/act-4.webp","lines":["수액 운반선이 끊기자 부제녀의 상처는 더 이상 아물지 않았습니다.","피를 토하며 쓰러진 부제녀는 마지막 힘을 짜내어, 떨리는 손가락으로 발밑 깊은 성소 쪽을 가리켰습니다."]},
    {"id":"act_5_end","title":"액트 5, 뿌리가 만든 길","act":5,"phase":"end","journal":"act_5","image":"assets/journal/unified-20260910/act-5.webp","lines":["하켄이 중정으로 뿌리를 뻗자, 그를 지하에 가두었던 가시줄기가 다시 그의 팔을 휘감았습니다.","그는 마지막 생명력을 끌어모아 거대한 받침뿌리들을 맞물렸고, 무너진 중정까지 다리를 놓아 주었습니다."]},
    {"id":"act_6_end","title":"액트 6, 복수 그 이후","act":6,"phase":"end","journal":"act_6","image":"assets/journal/unified-20260910/act-6.webp","lines":["수액의 호혜를 잃은 정원사가 마침내 무릎을 꿇고, 그의 거대한 가위가 두 동강 났습니다.","후임자 베른의 눈을 앗아 간 정원사는 제 눈마저 가린 채, 어머니 나무의 뜻이라며 거짓 목령을 내려왔습니다.","가위가 부러지는 소리와 함께 발밑의 수액이 거꾸로 솟구치기 시작했습니다."]},
    {"id":"act_7_start","title":"액트 7, 속 빈 줄기","act":7,"phase":"start","journal":"act_7","image":"assets/journal/unified-20260910/act-7.webp","lines":["역류하는 수액을 따라 들어선 큰 줄기 내부의 도시는 이미 양분을 모두 빼앗겨 텅 비어 있었습니다.","어머니 나무로부터 생명을 물려받지 못한 삽목들은 스스로 줄기를 찢고 빠져나가려 했습니다."]},
    {"id":"act_8_start","title":"액트 8, 장막의 성소","act":8,"phase":"start","journal":"act_8","image":"assets/journal/unified-20260910/act-8.webp","lines":["줄기 끝을 넘어선 곳에는 침입자의 기억과 그림자를 겹겹이 비추는 장막의 성소가 펼쳐져 있었습니다.","희미한 촛불이 줄지어 선 통로마다, 누군가 오래전에 지나간 순례의 흔적이 겹겹이 쌓여 있었습니다."]},
    {"id":"act_9_start","title":"액트 9, 황금빛 수관","act":9,"phase":"start","journal":"act_9","image":"assets/journal/unified-20260910/act-9-start.webp","lines":["장막이 걷히자 아래쪽 뿌리에서 끌어올린 모든 수액이 응집된 황금빛 수관이 모습을 드러냈습니다.","어머니 나무의 뒤를 이을 어린 나무 아홉 그루가 서로를 감싸고 있었습니다. 아홉 삽목이 이룬 비탄의 고치였습니다."]},
    {"id":"act_9_end","title":"액트 9, 고치에서 태어난 존재","act":9,"phase":"end","journal":"act_9","image":"assets/journal/unified-20260910/act-9-end.webp","lines":["고치를 지키던 비탄의 어머니가 쓰러지자, 그 안에서 낮은 박동이 터져 나왔습니다.","옅은 금빛 후광을 두른 고치가 세계수의 가장 높은 차륜으로 떠올랐습니다."]},
    {"id":"act_10_end","title":"액트 10, 손끝 사이","act":10,"phase":"end","journal":"act_10","image":"assets/journal/unified-20260910/act-10-return.webp","lines":["합일의 차륜 위에서 마지막 가지가 끊어지고, 고치가 열렸습니다.","“고치에 황금 수액이 떨어진 날, 우리 아홉이 너를 빚었단다.”","아홉 삽목이 빚은 당신은 어머니 나무에 뿌리내리지 못했습니다. 정원사는 그런 당신을 우물로 내던졌습니다."]}
]);

// Text-only scenes for beats the illustrated set skips (act 1 only: the act 3, 7 and 8 ends were dropped on
// 2026-10-15, docs/stage-view-20261011.md). A scene added here after release needs the seen marker in js/story-journal-ui.js
// markPassedBridges raised, or saves already past its act get it out of order.
const STORY_BRIDGE_SCENES = Object.freeze([
    {"id":"act_1_start","title":"액트 1, 뿌리끝의 드루이드","act":1,"phase":"start","journal":"act_1","lines":["우물 바닥에서 몸을 일으켜 문 너머로 나섰을 때, 폭주한 잔뿌리 괴물 둘에게 몰려 신음하는 늙은 드루이드 하켄이 보였습니다.","당신이 무장을 고쳐 쥐고 달려들어 괴물들을 쓰러뜨리자, 기사회생한 노인은 거친 숨을 고르며 중정으로 오르는 통로를 가리켰습니다."]}
]);

// The chart is a collection of journal pages. Only the campaign has a closing scene.
const chartPages = {
    apex_archbishop: ['괴브니우, 식지 않는 잉걸',
        '괴브니우가 제단 위의 잉걸을 뒤집었다.',
        '우물에서 눈을 떴을 때도 이 검은 불씨만은 꺼지지 않았다.'],
    apex_devourer: ['케르눈노스, 군집의 혈맥',
        '중정에서 한 사람의 상처를 아물리느라 숲 하나가 말랐다.',
        '여긴 수액관이 하나도 없다. 그런데 숲이 살아 있다.'],
    pinnacle_underking: ['벨라-루, 태초의 용광로',
        '벨라-루의 용광로에서 불길이 솟았다.',
        '나를 따라 우물까지 돌아온 불이 여기서 태어났다. 하켄이 그토록 찾던 불이었다.'],
    pinnacle_leviathan: ['비포르네우스, 태고의 바다',
        '시간이 처음으로 돌아가도 비포르네우스의 바다는 그전 일을 기억한다.'],
    pinnacle_sky: ['엘라하, 창공의 경계',
        '엘라하는 이 탑에서 세계수가 더 뻗어 오는 걸 막고 있었다.',
        '오랜만에 가지 하나 걸리지 않은 하늘을 봤다.'],
    cosmos_astra: ['아리안로드, 은빛 차륜',
        '벨라-루가 벼린 불에 아리안로드가 그림자를 입혔다.',
        '시간이 돌아가도 불은 꺼지지 않았다. 그 안에 내 기억이 남았다.'],
    woodsman: ['나무꾼, 규율의 집행자',
        '나무꾼이 그루터기 함을 열었다.',
        '걸쇠가 풀리는 소리에 나도 모르게 내 함을 내려다봤다.'],
    pinnacle_observer: ['베일라, 최초의 경계',
        '최초의 경계에서 베일라와 마주 섰다.',
        '차륜에서 내 손이 닿지 않았던 일을 베일라도 기억하고 있었다.'],
    ending: ['최초의 경계',
        '베일라가 길을 비켜 주었다.',
        '어머니 나무가 처음 뿌리내린 곳에 섰다.']
};
for (const [boss, [title, ...lines]] of Object.entries(chartPages)) {
    const id = 'atlas_chapter_' + boss;
    JOURNAL_DB[id] = { title, lines, hidden: true, discoveryOnly: true };
    JOURNAL_ENTRY_ORDER.push(id);
}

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
// its door, bossLines[act] after the act boss falls. The film that follows is shared.
const STORY_CLASS_ORIGINS = Object.freeze({
    warrior: Object.freeze({
        label: '전사 (부러진 근위병)',
        exileNo: '14',
        crime: '하층 가지치기 명령을 거부하고 정원사의 의식용 가위를 부쉈다.',
        wakeLine: '“젠장, 온몸이 부서질 것 같은 끔찍한 고통이야.”',
        spotLine: '“저 노인이라면 말이 통하겠어. 일단 구하고 보자.”',
        bossLines: Object.freeze({
            2: '“분명히 베었는데… 바닥의 금빛이 상처를 도로 붙였어.”',
            4: '“이제 그놈들의 보급로를 끊었다.”',
            5: '“하켄… 어째서 저를…?”',
            6: '“무슨 소리를 하는지 모르겠네, 변명 같은 건가.”',
            8: '“바닥에 박힌 대검… 낯이 익은데…”',
            10: '“검을 거두고 손을 뻗었다고! 왜!”'
        })
    }),
    wanderer: Object.freeze({
        label: '방랑자 (그림자 처형인)',
        exileNo: '29',
        crime: '중정 불멸자들의 수액 회로를 엿듣고, 정원사의 심장이 외부의 힘으로 뛴다고 발설했다.',
        wakeLine: '“아…어디 뼈 부러진 거 같은데…”',
        spotLine: '“저 늙은이, 괴물들한테 뜯어먹히기 직전인데?”',
        bossLines: Object.freeze({
            2: '“심장이 아니라 밑바닥에서 빌어먹는 거였어?”',
            4: '“좋아. 축축한 밑동도 잘랐으니 이제 성소로 내려가 볼까.”',
            5: '“애당초에 노인네가 혼자 거기 있는 게 말이 안 됐어.”',
            6: '“변명치고는 피가 너무 많아.”',
            8: '“짜증 나, 날 따라 하는 거 같아.”',
            10: '“나와 같은 결이야. 제발, 한 번만이라도 저 손이 닿았으면…”'
        })
    }),
    archer: Object.freeze({
        label: '궁수 (별을 쫓는 파수꾼)',
        exileNo: '41',
        crime: '허공뿌리 끝에서 허락 없이 수관 밖의 별빛과 바람의 방향을 살폈다.',
        wakeLine: '“위쪽에서 마른 바람이 불어 내려와.”',
        spotLine: '“거기 드루이드! 구출해 드릴게요!”',
        bossLines: Object.freeze({
            2: '“급소는 빗나가지 않았어. 바닥의 수액줄이 과녁을 되살리고 있네. 헛수고였어.”',
            4: '“수액이 멎었어.”',
            5: '“제가 잘못 봤네요. 저 먼 중정까지 뿌리를 뻗으시다니…”',
            6: '“정원사. 이제 바람이 통하겠어.”',
            8: '“안개 바닥에 박힌 저 녹슨 화살촉들… 전부 내가 쏜 것뿐이네”',
            10: '“손을 뻗어도 한 뼘 모자란 거리네.”'
        })
    }),
    cleric: Object.freeze({
        label: '성직자 (파문당한 고해사제)',
        exileNo: '07',
        crime: '황금 길의 성수가 하층 뿌리에서 짜낸 피임을 밝히고 시든 가지를 축복했다.',
        wakeLine: '“가장 낮은 진흙 속에서도 빛나리라, 향로의 불씨여.”',
        spotLine: '“저와 같은 신세인 분을 어찌 외면하겠어요.”',
        bossLines: Object.freeze({
            2: '“아랫것들의 피를 쥐어짜 만든 불멸이 어찌 은총인가!”',
            4: '“이것은 헌신이 아닌 착취이니, 이제 필멸의 안식을 맞이하소서.”',
            5: '“저를 거두어 주신 은혜를 어찌 갚을까요. 부디 편히 쉬소서.”',
            6: '“사라져야 할 삿된 자여, 그대가 무슨 낯으로 나를 꾸짖는가.”',
            8: '“내 기도를 그대로 되뇌는군요. 그리하여 저를 꾀려 합니까?”',
            10: '“저를 빚으신 분들이여… 끝내 제 손이 닿지 않았군요.”'
        })
    }),
    occultist: Object.freeze({
        label: '비술사 (금서의 해독자)',
        exileNo: '53',
        crime: '심재의 나이테를 읽어 세계수가 속부터 죽어 가고 있음을 증명했다.',
        wakeLine: '“하! 날 내쳐?”',
        spotLine: '“거기 드루이드! 왜 가만히 있는 거야!!”',
        bossLines: Object.freeze({
            2: '“역시. 저 밑바닥에서부터 여기까지 새긴 사술이 있어.”',
            4: '“수액에 건 사술이었어? 재밌는데.”',
            5: '“음침한 드루이드, 힘을 숨기고 있단 건 처음 볼 때부터 알아봤어.”',
            6: '“뭔가… 거대한 고대 마법이 느껴지는데.”',
            8: '“아… 내가 제일 싫어하는 사술이야.”',
            10: '“젠장, 내 비술의 근원을 알아낼 수 있었는데!”'
        })
    }),
    alchemist: Object.freeze({
        label: '연금술사 (이단 배양가)',
        exileNo: '62',
        crime: '죽은 수액과 균사를 증류해 허가 없이 인공 접목체를 길렀다.',
        wakeLine: '“으… 으으, 다리야…”',
        spotLine: '“좀 거들어 봐요! 때리는 시늉이라도 해보라고요!”',
        bossLines: Object.freeze({
            2: '“기생 반응이야! 가짜 불사의 영약…”',
            4: '“이제 기생체를 시약 재료로 써 볼까~♪”',
            5: '“잠깐만요! 하켄, 눈 감지 마세요! 시약이 아직…”',
            6: '“이게 그 거짓 목령이구나.”',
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
        greeting: '“그래, 뭐가 궁금한가?”',
        returnGreeting: '“날 아는 눈치군. 어디서 내 얘길 들었나?”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '밑거름 판결', line: '“뿌리를 내리지 못하면 우물로 던진다네. 위쪽 가지의 거름이 되라고.”' }),
            Object.freeze({ topic: '썩은갈기의 잔뿌리', line: '“그 존재는 본래 밑바닥의 진액을 정화해 위쪽으로 올리던 뿌리체라네.”' }),
            Object.freeze({ topic: '가지치기의 중정', line: '“썩은 가지와 규율에 맞지 않는 존재들을 솎아내는 잔혹한 심판장일세.”' }),
            Object.freeze({ topic: '허공뿌리와 수액관', reqAct: 3, line: '“그들의 불멸은 불멸이라 부르기 어렵지. 기생이라면 모를까.”' }),
            Object.freeze({ topic: '스킬 룬', line: '“룬마다 다루는 힘이 다르니 손에 맞는 걸 골라 보게.”' }),
            Object.freeze({ topic: '군락지 방벽', requires: ['colony'], line: '“갑충들이 밀려오는군. 방벽을 지켜 주게.”' })
        ])
    }),
    bern: Object.freeze({
        id: 'bern',
        name: '접목사 베른',
        title: '정원사의 후임자',
        greeting: '“무슨 일이오? 듣고 있소.”',
        returnGreeting: '“접목사 베른이오. 중정으로 가는 길은 이미 아시는 듯하오.”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '잘린 가지', line: '“접붙일 때는 먼저 잘린 면을 살피시오.”' }),
            Object.freeze({ topic: '후임자', reqAct: 7, line: '“내가 정원사의 뒤를 이을 사람이었소. 내 눈을 앗아 간 이도 그였소.”' }),
            Object.freeze({ topic: '부정한 은총의 부제녀', reqAct: 3, line: '“정원사에게 선택받은 부제사와 부제녀는 황금 수액의 축도를 받소.”' }),
            Object.freeze({ topic: '성소의 드루이드', reqAct: 5, line: '“검은 불꽃을 찾던 하켄을 가시줄기가 지하로 끌고 갔소.”' }),
            Object.freeze({ topic: '정원사', reqAct: 6, line: '“하켄이 쫓겨난 뒤 정원사는 미트라로 금빛 눈을 가렸소.”' }),
            Object.freeze({ topic: '비탄의 고치', reqAct: 9, line: '“어머니의 뒤를 이을 어린 나무 아홉 그루가 서로를 감쌌소. 그게 저 고치요.”' }),
            Object.freeze({ topic: '고대 미궁과 심해', requires: ['labyrinth', 'ocean'], line: '“뿌리 밑 지하에는 어머니 나무 이전 시대의 미지가 잠들어 있소.”' })
        ])
    }),
    orga: Object.freeze({
        id: 'orga',
        name: '벼림꾼 오르가',
        title: '모루터의 대장장이',
        greeting: '“잠깐만, 망치 좀 내려놓고. 자, 말해 봐.”',
        returnGreeting: '“처음 보는 얼굴인데, 풀무는 어찌 그리 잘 찾아?”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '무너진 모루터', line: '“흉흉해 보여도 있을 건 다 있어! 탄화모루도 있고, 이 몸도 있잖아!”' }),
            Object.freeze({ topic: '다른 점', label: '검은 불꽃', reqAct: 6, line: '“불을 평생 들여다봤지만 저렇게 검은 불은 처음 보네.”' }),
            Object.freeze({ topic: '회랑', line: '“지하의 다섯 회랑은 어머니 나무 이전부터 있었지.”' }),
            Object.freeze({ topic: '화석과 공허 주얼', requires: ['fossil', 'jewel'], line: '“이봐, 저 끝없는 밑바닥에서 뭘 주워 온 거야? 내가 보기엔 꽤 흥미로운데 말이야.”' }),
            Object.freeze({ topic: '시간의 균열과 지핵', label: '시간의 균열', requires: ['timerift'], line: '“모든 벼림에는 시간도 재료다. 근데, 시간을 거스른다고? 하 참, 구미가 당기는군!”' }),
            Object.freeze({ topic: '고대의 존재', reqLoop: 31, line: '“고대의 존재를 만나러 간다고? 장비부터 좀 보자.”' })
        ])
    }),
    ivel: Object.freeze({
        id: 'ivel',
        name: '배교자 이벨',
        title: '장막을 걷는 순례자',
        greeting: '“나한테 물어볼 게 있어?”',
        returnGreeting: '“난 이벨이야. 너도 저 소리 들려?”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '시든 도시', line: '“나도 한때는 중정에서 금빛 수액을 더 정밀하게 정제하던 꽤 지위 높은 부제사였어.”' }),
            Object.freeze({ topic: '갈라진 줄기', reqAct: 7, line: '“갈라진 줄기를 봐. 안에서 밖으로 찢어졌어.”' }),
            Object.freeze({ topic: '삽목들의 탈출', reqAct: 9, line: '“삽목들은 원래 어머니의 순환과 규율을 이어받아, 갈라져 나가 번성할 존재야.”' }),
            Object.freeze({ topic: '부적과 고급 수확 제작', label: '부적', requires: ['talisman'], line: '“봉인을 푼 부적은 함에 넣어 둬. 사냥을 해야 깨어나거든.”' }),
            Object.freeze({ topic: '지하 벌집', requires: ['beehive'], line: '“벌집에 갈 거면 독침을 조심해. 꿀을 얻으려다 쏘일라.”' })
        ])
    }),
    veila: Object.freeze({
        id: 'veila',
        name: '관측자의 그림자, 베일라',
        title: '경계의 기록관',
        greeting: '“어디부터 들려드릴까요?”',
        returnGreeting: '“기억해요. 지난번에 당신이 손을 내밀던 것까지요.”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '뿌리 아래의 혼돈 층계', reqJournal: 'act_10', line: '“그 한 뼘을 건너려면 뿌리 아래로 내려가세요. 혼돈의 다섯째 층까지요.”' }),
            Object.freeze({ topic: '합일의 차륜과 윤회', reqLoop: 2, line: '“시간이 처음으로 돌아가도 검은 불꽃에는 당신의 기억이 남아요.”' }),
            Object.freeze({ topic: '다시 우물로', reqLoop: 2, line: '“어린 나무들이 생명을 받기 전에 어머니가 타 버리면, 시간은 처음으로 돌아가요.”' }),
            Object.freeze({ topic: '세계수의 그림자, 혼돈계', requires: ['chaosRealm'], line: '“그곳엔 어머니 나무보다 오래된 이들이 살아요. 지난 일도 기억하죠.”' }),
            Object.freeze({ topic: '공허 균열과 검은 별', requires: ['voidrift', 'meteorSite'], line: '“나이테 틈의 공허도, 줄기에 박힌 검은 별도 나무 밖에서 왔어요.”' }),
            Object.freeze({ topic: '창공의 탑과 성간 항로', requires: ['sky', 'cosmos'], line: '“탑 안엔 끝이 없어요. 다섯 은하 너머엔 달의 존재가 기다려요.”' }),
            Object.freeze({ topic: '태양과 달의 길', reqLoop: 31, line: '“태양과 달의 길을 따라가면 규율의 수확지에 닿아요.”' }),
            Object.freeze({ topic: '관측자의 사명', reqLoop: 31, line: '“저는 세계수 바깥의 경계에서 당신이 거듭해 온 모든 궤적을 기록하는 관측자입니다.”' })
        ])
    })
});

// Room-stage lines per act (key: STORY_ACTS order; STORY_TRIAL_ENCOUNTERS below has the same shape per trial zone id): npc on
// entering the entry room (loopBark from loop 2 on), stele in a side room (afterClear: journal only on clear), boss intro once the final boss is up,
// half at 50% life, defeat when the map is cleared. Each line 50 characters at most (one line of the band on PC).
const STORY_ACT_ENCOUNTERS = Object.freeze({
    1: Object.freeze({
        npc: Object.freeze({
            name: '뿌리끝의 드루이드, 하켄',
            lateRescue: '“다음엔 좀 일찍 거들어 주게. 저 위가 중정일세.”',
            bark: '“하마터면 잔뿌리들에게 먹힐 뻔했네. 살려 주어 고맙네. 중정으로 갈 텐가?”',
            classBarks: Object.freeze({
                warrior: '“이 악취, 우물 밑바닥… 이젠 노인 없이도 중정까지 올라갈 수 있겠군.”',
                wanderer: '“좋아! 이번엔 뼈가 안 부러졌어.”',
                archer: '“시간이 돌아와 다시 우물 바닥이야. 위쪽에서 불어오는 바람결은 그대로네.”',
                cleric: '“이것은… 나의 고행이며 나의 시련이리라.”',
                occultist: '“이 감각… 세계가 반복되고 있어. 오래된 저주이자 비술이야.”',
                alchemist: '“이 흙냄새… 또 내가 거름이야?”'
            }),
            classReplies: Object.freeze({
                warrior: '“인사는 됐습니다. 중정으로 오르는 길이나 알려 주십시오.”',
                wanderer: '“중정으로 올라가는 길? 늙은이 구한 값어치가 있긴 하네.”',
                archer: '“드루이드시죠? …생각보다 약하시네요.”',
                cleric: '“그리 위험했는데도 다치지는 않으셨군요.”',
                occultist: '“음흉한 드루이드, 뭘 숨기고 있지?”',
                alchemist: '“좋은 약재가 많은데요? 좀 가져가도 되죠?”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '진흙에 잠긴 파문 명패', bark: '“뿌리내리지 못한 낙과를 밑거름으로 삼으라. (중정 판결록)”' }),
        boss: Object.freeze({
            intro: '「진흙 속에서 썩은 갈기가 솟아 우물 입구를 막는다.」',
            half: '「잔뿌리가 파고든 자리에 황금빛 물이 고인다.」',
            defeat: '「갈기에서 흘러나온 수액이 위로, 중정 쪽으로 흐른다.」'
        })
    }),
    2: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“가지를 줍는 채화꾼 베른이오. 수액관이 뛰는 한 부제녀는 죽지 않소.”',
            firstReturn: '“접목사 베른이오. 발밑을 조심하시오. 수액관이 있소.”',
            loopBark: '“처음 뵙겠소. 저 관이 이어진 곳이 중정이오.”',
            classBarks: Object.freeze({
                warrior: '“이쪽은 좁소. 무기를 휘두를 때 조심하시오.”',
                wanderer: '“방랑자여, 여기선 경계를 풀어도 좋소.”',
                archer: '“파수꾼, 활시위를 바꿀 때가 되었소.”',
                cleric: '“사제여, 중정의 은총이 어디서 오는지 아시오?”',
                occultist: '“비술사라면 부제녀가 어찌 상처를 고치는지 알겠소?”',
                alchemist: '“그만 좀 뜯으시오! 잠깐, 그건 건드리면 안 되오!”'
            }),
            classReplies: Object.freeze({
                warrior: '“죽지 않는 수호자라고? 날 우물로 내던진 대가를 치르게 해 주지!”',
                wanderer: '“수액관에 목숨을 묶어뒀단 말이지? 그 고귀한 상판 좀 뵈러 가 볼까.”',
                archer: '“경고는 고마워요. 그래도 정수리에 화살을 한 발 꽂아 봐야겠어요.”',
                cleric: '“버려진 가지를 거두는 그대여, 부제녀는 제가 마주하겠습니다.”',
                occultist: '“바닥의 수액관으로 생명을 유지한다고? 아… 헛수고가 되겠는데.”',
                alchemist: '“들어 보면 분명 기생 반응일 것 같은데요…”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '황금 수액관의 명문', bark: '“뿌리에서 온 수액은 순환이며 그 순환은 영원한 황금이니라. (중정의 성서)”' }),
        boss: Object.freeze({
            intro: '“네게 내릴 은총은 없다.”',
            half: '“들리느냐? 저 아래 온 숲이 내 대신 뛰는 소리가.”',
            defeat: '“황금빛 은혜가 모두를 축복하나니, 다시 고개를 들어라.”'
        })
    }),
    3: Object.freeze({
        npc: Object.freeze({
            name: '뿌리끝의 드루이드, 하켄',
            bark: '“자네… 그 높이에서 떨어지고도 살았다니, 기적이군.”',
            firstReturnCall: Object.freeze({
                warrior: '“하켄! 팔은 괜찮으십니까?”',
                wanderer: '“하켄? …멀쩡하네, 영감.”',
                archer: '“하켄. 멀리서도 알아봤어요.”',
                cleric: '“하켄… 이렇게 다시 뵙는군요.”',
                occultist: '“하켄, 네 팔에… 벌써 가시가 돋았나?”',
                alchemist: '“하켄, 팔 좀 보여 주세요. 아직 안 늦었죠?”'
            }),
            firstReturn: '“내 이름을 아는군. 자넨 누군가?”',
            loopBark: '“묘한 기분이 드는군. 자네가 날 보는 그 눈빛 말일세.”',
            classBarks: Object.freeze({
                warrior: '“중정으로 가는 길은 아네만, 자네 혼자 갈 텐가?”',
                wanderer: '“날 그렇게 노려보진 말게나.”',
                archer: '“바람결은 언제나 자네 편일 것이네.”',
                cleric: '“저 위에선 이 숲의 수액을 은총이라 부르지.”',
                occultist: '“내게 묻고 싶은 게 많아 보이는군.”',
                alchemist: '“나, 난 그런 걸 만들 재주가 없네. 날 텃밭으로 아는 겐가?”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '거꾸로 매달린 탄원서', bark: '“어째서 메말라 가는 이곳을 멸시하죠? (허공뿌리 탄원서)”' }),
        boss: Object.freeze({
            intro: '「부제나비가 수액관에 주둥이를 꽂고 날개를 편다.」',
            half: '「날개가 떨릴 때마다 관을 따라 수액이 오른다.」',
            defeat: '「뜯긴 관에서 수액이 샌다. 남은 줄기는 황금 길로 이어진다.」'
        })
    }),
    4: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“내가 여기 있는 이유는 묻지 마시오. 내 도움이 필요하지 않소?”',
            loopBark: '“부제녀가 뒤쫓아 오고 있소. 수액관을 끊으려면 지금이오.”',
            classBarks: Object.freeze({
                warrior: '“무기를 벼려 줄 사람이 필요하지 않소?”',
                wanderer: '“방랑자라더니, 이젠 갈 곳이 생긴 모양이오.”',
                archer: '“미궁의 바람을 잘도 읽으시는구려. 화살이 더 필요하진 않소?”',
                cleric: '“향로에 넣을 숯이 필요하지 않소?”',
                occultist: '“비술사? 사술사? 아니면… 마녀? 그대를 어찌 부르면 좋겠소?”',
                alchemist: '“그건 맹독이오! 잠깐, 만지지 마시오! 거긴 건드리면 터진단 말이오!”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '깨진 수액 항아리의 낙인', bark: '“허공뿌리에서 거둔 수액을 중정으로 보냄. (운반 장부)”', afterClear: true }),
        boss: Object.freeze({
            intro: '“항아리 하나 깼다고 내 숨이 끊어질 것 같으냐?”',
            half: '“관이 왜 멎었느냐?”',
            defeat: '“지주근의 주인이 널 보냈구나… 그분께… 알려야…”'
        })
    }),
    5: Object.freeze({
        npc: Object.freeze({
            name: '벼림꾼 오르가',
            bark: '“난 탄화모루의 대장장이 오르가, 이 탄화목 모루는 특별하지!”',
            firstReturn: '“내 망치 자국이잖아. 그런데 난 널 오늘 처음 보는데?”',
            loopBark: '“흠, 내가 벼린 흔적이군. 이게 어떻게 된 거야?”',
            classBarks: Object.freeze({
                warrior: '“이 자국은 내 망치로 낸 건데. 네 무기를 내가 언제 손봤지?”',
                wanderer: '“너, 소리도 없이 다가오네. 놀랐잖아.”',
                archer: '“화살촉마다 내 망치 자국이 있네. 너 혹시 우리 단골이야?”',
                cleric: '“사제가 이 누추한 곳에 웬일이야! 이참에 내 모루에도 축성 좀 해 줘.”',
                occultist: '“이상한 눈으로 날 보지 마, 아니면 벌써 요사스러운 사술을 쓴 건 아니지?”',
                alchemist: '“그, 그거 들고 나한테 너무 붙지 마. 터지는 건 아니지? 붙지 말라니까?”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '가시에 찢긴 하켄의 일지', bark: '“어머니의 두려움을 거둘 수만 있다면. (하켄의 일지)”' }),
        boss: Object.freeze({
            caption: '하켄이 남긴 길',
            ascent: '“저 위가 중정일세. 잠시만 기다리게.”',
            intro: '“…아직도 나를 놓아주지 않는군.”',
            half: '“멈추지 말게. 내가 뿌리를 거두면 길이 끊긴다네.”',
            defeat: '“됐네. 이제 올라갈 수 있겠군.”',
            farewell: '“조심해서 가게.”',
            returnReply: Object.freeze({
                warrior: '“이번에도 지켜 드리지 못했습니다.”',
                wanderer: '“또 나만 보내네. 고집도 참…”',
                archer: '“중정이 보여요. …이번엔 들으셨어요?”',
                cleric: '“이번에도 함께 오르진 못하는군요.”',
                occultist: '“저 가시만 풀면 될 줄 알았는데.”',
                alchemist: '“한 번만 더 짚어 볼게요. 잠깐만요…”'
            })
        })
    }),
    6: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“금빛 축도가 끊기니 정원사의 몰골이 말이 아니오.”',
            loopBark: '“정원사의 손끝이 떨리는구려. 그대를 두려워하고 있소.”',
            classBarks: Object.freeze({
                warrior: '“정원사의 가위는 생각보다 멀리까지 닿소.”',
                wanderer: '“정원사도 이젠 죽일 수 있소. 암살자에겐 반가운 소식 아니오?”',
                archer: '“바람이 느껴지시오? 이 바람에 화살을 실어 보내시오.”',
                cleric: '“그대가 새로 쓸 율서에 정원사의 자리는 없겠구려.”',
                occultist: '“그대의 비술은 어느 경지에 이르렀소? 이 중정을 덮을 수 있겠소?”',
                alchemist: '“설마 그를 살려 실험에 쓸 작정이오? …제발 그러지 마시오.”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '부러진 가위 안쪽의 명문', bark: '“어머니 나무를 위해. 내가 할 일은 규율이며 이치가 될 것이다. (정원사의 회고)”' }),
        boss: Object.freeze({
            intro: '“하켄이 끝내 내 가위가 닿지 않는 곳에 길을 냈군.”',
            half: '“후임자는 필요 없다! 어머니의 영원이 곧 목령이다!”',
            defeat: '“당신의 뜻을 받들었건만… 저는 이미 중정의 정원사가 아니었던 겁니까…”'
        })
    }),
    7: Object.freeze({
        npc: Object.freeze({
            name: '배교자 이벨',
            bark: '“나뭇결의 흐름이 바뀌었어. 네가 그 원인이겠지? 난 은둔자 이벨이야.”',
            firstReturn: '“난 이벨이야. 이 굵은 줄기를 대체 뭐가 찢었을까?”',
            loopBark: '“너, 왜 날 알고 있는 거야?”',
            classBarks: Object.freeze({
                warrior: '“가까이서 봐. 날붙이로 자른 자국은 아니야.”',
                wanderer: '“너도 나처럼 떠도는구나. 난 배교자 낙인까지 찍혔지만. 하하.”',
                archer: '“바람이 저 틈에서 불어와. 너도 느껴져?”',
                cleric: '“같은 배교자인 거야? 아니면 이단? 어쨌든 좋아!”',
                occultist: '“내가 눈을 안 마주치는 건 사술을 피하려는 거야. 널 안 반기는 게 아니고.”',
                alchemist: '“나 좀… 봐줄래? 그 나뭇결은 언제까지 만지고 있을 거야…?”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '갈라진 줄기의 글', bark: '“스스로 줄기를 찢고 떠나는 것이 순환이요 어머니는 우리를 저버렸도다. (삽목의 서)”' }),
        boss: Object.freeze({
            intro: '“이 안에는 아무도 없다. 돌아가라.”',
            half: '「전령의 발밑으로 갈라진 줄기가 드러난다.」',
            defeat: '「전령이 쓰러진 자리에 줄기를 찢고 나온 뿌리가 보인다.」'
        })
    }),
    8: Object.freeze({
        npc: Object.freeze({
            name: '배교자 이벨',
            bark: '“여기까지 올라와 보는 건 처음인데, 네 덕분에 윗분들 얼굴 한번 보겠어.”',
            loopBark: '“묘하네, 이 장막… 처음 왔다던 네 모습이 벌써 비치고 있어.”',
            classBarks: Object.freeze({
                warrior: '“저기 봐. 널 따라 한답시고 저러다 넘어지겠어.”',
                wanderer: '“헤매지 않아도 돼. 날 따라와. 장막을 걷을 방법을 찾아볼게.”',
                archer: '“저기 봐 어쭙잖게 따라 해서 활시위도 없는 놈이 있네?”',
                cleric: '“이단이다!! 널 따라 하는 이단이야! 뭔가 내가 말하니까 이상하네”',
                occultist: '“이 베일의 사술법을 알고 있다고? 처음 오는 게 아니야? 너 윗분들 출신인 거야?”',
                alchemist: '“엉뚱한 널 따라 해서 무슨 이득인진 모르겠지만… 넌 그거 재료로 쓸 생각 마.”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '장막의 순례록', bark: '“무엇을 숨기려 하는 것인가. (무명 순례록)”' }),
        boss: Object.freeze({
            intro: '“이 장막에 비친 네 모습을 보아라.”',
            half: '「성녀의 기도는 온 가지에 울려 퍼지고 참회자의 흉터가 두드러진다.」',
            defeat: '「장막이 걷히고 수관으로 오르는 길이 드러난다.」'
        })
    }),
    9: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“저 고치 안에 어린 나무 아홉 그루가 있소. 어머니의 뒤를 이을 나무들이오.”',
            loopBark: '“비탄의 고치까지 가는 길을 아시오?”',
            classBarks: Object.freeze({
                warrior: '“처음 온 길인데도 퍽 익숙해 보이오.”',
                wanderer: '“방랑자여, 여기선 어찌 그리 망설임이 없소?”',
                archer: '“그대가 일으킨 바람이 어찌 저 고치의 숨결과 이리 닮았소?”',
                cleric: '“저 나무들이 숨을 쉬는지 한 번 들어 보시오.”',
                occultist: '“비술사여, 잘 보시오. 저 어린 나무들이 서로를 감싸고 있소.”',
                alchemist: '“약초 주머니가 벌써 다 찼을 텐데… 그 주머니에 무슨 짓을 한 거요?”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '고치의 기도문', bark: '“우리 아홉이 서로를 감쌌다. (고치의 기도문)”' }),
        boss: Object.freeze({
            caption: '차륜을 향해',
            intro: '“쉿. 어린 나무들이 잠들었단다.”',
            half: '「비탄의 어머니가 고치를 끌어안는다.」',
            defeat: '「비탄의 어머니가 팔을 거두자 고치가 떠오른다.」'
        })
    }),
    10: Object.freeze({
        npc: Object.freeze({
            name: '관측자의 그림자, 베일라',
            bark: '“베일라예요. 보이세요? 고치에서 뻗은 가지가 차륜을 휘감고 있어요.”',
            firstReturn: '“지난번에 손이 닿지 않았죠. 저도 기억해요.”',
            loopBark: '“이번에도 저 손을 찾으러 오셨나요?”',
            classBarks: Object.freeze({
                warrior: '“이번엔 닿을까요? 저도 여기서 지켜볼게요.”',
                wanderer: '“걸음걸이가 달라져도 전 당신을 알아봐요. 저만 누리는 재미일까요?”',
                archer: '“이번에는 바람결을 타고 오셨나요? 다음에는 그림자가 되어보는 것도 재밌어보이네요.”',
                cleric: '“기도문, 마법서, 연금술식… 어느 쪽이든 당신인 줄 알아볼 수 있어요.”',
                occultist: '“사술이 보이는 눈으로 오셨군요, 어떤 고대 비술이 보이시나요?”',
                alchemist: '“이런 모습조차 가능하신 걸까요? 아니면 서로 다른 마음이라도 갖고 있으신 건가요?”'
            }),
            tone: 'cyan'
        }),
        stele: Object.freeze({ title: '합일의 차륜 비문', bark: '“어린 나무 아홉 그루가 서로를 감싸 비탄의 고치를 이루었다. (차륜 비문)”' }),
        boss: Object.freeze({
            caption: '마지막 가지',
            intro: '“우리 목소리가 들리니? 안에서는 이 가지를 풀 수가 없어.”',
            half: '“조금만 더… 저 가지가 풀리면…”',
            defeat: '「맞뻗은 두 손끝이 한 뼘의 틈을 남기고 멈춘다.」'
        })
    })
});

const STORY_TRIAL_ENCOUNTERS = Object.freeze({
    trial_1: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“회랑 끝에서 집행자가 기다린다.”', tone: 'gold' }),
        stele: Object.freeze({ title: '껍질에 새긴 글', bark: '“칼날 앞에서 물러선 자는 껍질을 벗지 못하리라.”' }),
        boss: Object.freeze({ intro: '집행자가 두 칼날을 펼친다.', half: '칼끝이 벽을 긁고 불꽃이 튄다.', defeat: '회랑 끝에 첫 각인이 남았다.' })
    }),
    trial_2: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“불, 서리, 번개. 셋 다 견뎌야 해.”', tone: 'gold' }),
        stele: Object.freeze({ title: '삼원 제단의 기록', bark: '“세 화로 앞에서 갈라지지 않는 쇠에만 각인을 새겨라.”' }),
        boss: Object.freeze({ intro: '제단에 불이 붙고 얼음과 피뢰침이 빛난다.', half: '서리가 내린 제단에 불꽃과 번개가 엇갈린다.', defeat: '불과 서리, 번개가 차례로 사그라든다.' })
    }),
    trial_3: Object.freeze({
        npc: Object.freeze({ name: '배교자 이벨', bark: '“정원에 독무가 짙어. 발밑을 조심해.”', tone: 'violet' }),
        stele: Object.freeze({ title: '독무에 잠긴 묘비', bark: '“독무에 잠든 이들이여, 편히 쉬소서.”' }),
        boss: Object.freeze({ intro: '독무 속에서 정원의 수호자가 일어선다.', half: '수호자가 내쉰 독무가 발밑에 깔린다.', defeat: '독무가 걷히자 정원 끝이 보인다.' })
    }),
    trial_4: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“여긴 벌써부터 숨이 막히는군. 빨리 지나가자.”', tone: 'gold' }),
        stele: Object.freeze({ title: '갈림길의 비문', bark: '“네 길이 만나는 곳에 심판자가 서 있다.”' }),
        boss: Object.freeze({ intro: '심판자가 눈을 뜬다.', half: '회랑을 가로질러 핏빛 칼날이 날아든다.', defeat: '마지막 칼날이 바닥에 떨어진다.' })
    }),
    trial_5: Object.freeze({
        npc: Object.freeze({ name: '관측자의 그림자, 베일라', bark: '“손이 얼었네요. 잠깐 쉬었다 가세요.”', tone: 'cyan' }),
        stele: Object.freeze({ title: '백야의 기록', bark: '“다시 물소리가 들리는 날, 이곳에도 꽃이 피리라.”' }),
        boss: Object.freeze({ intro: '얼음이 갈라지고 혹한의 수호자가 깨어난다.', half: '발밑에서 흐르던 물소리가 멎는다.', defeat: '얼음 밑에서 물 흐르는 소리가 난다.' })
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
    tactics: Object.freeze({
        narration: Object.freeze([]),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“놈들이 몰려들기 전에 누구부터 상대할지 정해 두게.”'
    }),
    passiveTree: Object.freeze({
        narration: Object.freeze([]),
        speaker: '접목사 베른',
        quote: '“이 가지를 따라가면 어디에 닿는지 먼저 살펴보시오.”'
    }),
    craftSimulator: Object.freeze({
        narration: Object.freeze([]),
        speaker: '벼림꾼 오르가',
        quote: '“그 귀한 화석은 잠깐 내려놔. 연습부터 해 보자고.”'
    }),
    craft: Object.freeze({
        narration: Object.freeze(['무너진 공방 안에서 망치 소리가 납니다.', '오르가가 모루 위를 비워 줍니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“거기 이슬 좀 건네 봐. 날이 다 나갔구나.”'
    }),
    market: Object.freeze({
        narration: Object.freeze(['좌판에 물건이 놓여 있습니다.', '거래소에서 장비와 재화를 사고팔 수 있습니다.']),
        speaker: '배교자 이벨',
        quote: '“뭘 찾는데? 말해 봐. 내가 알아볼게.”'
    }),
    hall: Object.freeze({
        narration: Object.freeze(['장비 전당에서 다른 모험가가 내놓은 장비를 살펴보세요.']),
        speaker: '벼림꾼 오르가',
        quote: '“좋은 물건이네. 네 손엔 안 맞아?”'
    }),
    support: Object.freeze({
        narration: Object.freeze(['스킬에 맞는 보조 룬을 끼우면 그 스킬에 효과가 더해집니다.']),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“룬 하나만 더 얹어 보게. 아까처럼 휘둘러 보고.”'
    }),
    gemForge: Object.freeze({
        narration: Object.freeze(['창공의 정수로 룬을 강화합니다. 군주의 핵을 함께 쓰면 성공 확률이 오릅니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“그 룬, 이쪽에 좀 대 봐. 금이 갔나 보게.”'
    }),
    engraving: Object.freeze({
        narration: Object.freeze(['룬에 각인을 새겨 스킬에 특수 옵션을 더합니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“같은 룬이라도 뭘 새기느냐에 따라 쓰임이 달라지지.”'
    }),
    gemAwakening: Object.freeze({
        narration: Object.freeze(['20레벨 공격 룬을 각성 룬으로 바꾸면 각성 각인을 쓸 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“보세요. 안쪽부터 빛이 나요.”'
    }),
    codex: Object.freeze({
        narration: Object.freeze(['고유 장비를 도감에 등록하면 보너스를 받습니다.']),
        speaker: '접목사 베른',
        quote: '“남에게 넘길 물건이라도 한 번은 적어 두시오.”'
    }),
    journal: Object.freeze({
        narration: Object.freeze(['우물 바닥부터 수관 끝까지 흩어진 서판과 판결문이 하나의 기록철로 묶입니다.', '기록을 모으면 능력치가 오릅니다.']),
        speaker: '접목사 베른',
        quote: '“기억날 때 적어 두시오. 나중엔 얼굴부터 잊게 되더구려.”'
    }),
    stump: Object.freeze({
        narration: Object.freeze(['작은 그루터기 함을 열었습니다. 뚜껑 안쪽에 나이테가 보입니다.', '함에 씨앗을 심으면 전투를 거치며 꽃, 열매, 덩굴, 뿌리 중 하나로 자랍니다.']),
        speaker: '접목사 베른',
        quote: '“처음엔 한 칸이면 되오. 뭘 심어 보겠소?”'
    }),
    records: Object.freeze({
        narration: Object.freeze(['전적에서 처치 수와 등반 기록을 확인할 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“얼마나 걸렸는지 같이 볼까요?”'
    }),
    loopTree: Object.freeze({
        narration: Object.freeze(['지나온 길을 기억하며 루프 패시브를 익힙니다.', '시간이 처음으로 돌아가도 익힌 힘은 남습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“우물로 돌아가도 여기에 새긴 건 지워지지 않아요.”'
    }),
    trials: Object.freeze({
        narration: Object.freeze(['첫 시련을 마치면 전직할 직업을 고를 수 있습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“껍질을 찢고 나온 다음에야 어떤 싹이었는지 알 수 있지.”'
    }),
    battleTrials: Object.freeze({
        narration: Object.freeze(['시련을 통과해 전직에 쓸 포인트를 얻으세요.']),
        speaker: '벼림꾼 오르가',
        quote: '“함정 너머에 수호자가 있다. 발부터 잘 디뎌.”'
    }),
    fossil: Object.freeze({
        narration: Object.freeze(['화석을 골라 원하는 종류의 옵션을 노릴 수 있습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“원하는 성질이 있으면 화석부터 골라 와.”'
    }),
    fossilRestore: Object.freeze({
        narration: Object.freeze(['제작실에서 원시 화석을 복원하거나 남는 화석을 정제하세요.']),
        speaker: '벼림꾼 오르가',
        quote: '“겉만 조금 벗겨 봐. 속은 아직 쓸 만해.”'
    }),
    advancedSpores: Object.freeze({
        narration: Object.freeze(['부패 수확과 균열 수확으로 장비의 옵션을 바꿀 수 있습니다.']),
        speaker: '배교자 이벨',
        quote: '“그건 맨손으로 만지지 마. 독이 잘 안 빠져.”'
    }),
    labyrinth: Object.freeze({
        narration: Object.freeze(['고대 미궁의 첫 석문이 열립니다.', '회랑 안에서 화석과 봉인편린을 찾을 수 있습니다.']),
        speaker: '접목사 베른',
        quote: '“미궁에서는 갈림길마다 지나온 길을 확인하시오.”'
    }),
    jewel: Object.freeze({
        narration: Object.freeze(['주얼은 빈 홈에 끼웁니다. 공허의 끌로 반지, 목걸이, 허리띠에 홈을 냅니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“주얼부터 골라. 거기에 맞춰 홈을 파지.”'
    }),
    talisman: Object.freeze({
        narration: Object.freeze(['봉인편린으로 봉인을 푼 부적은 그루터기 함에 넣고 사냥해야 깨어납니다.']),
        speaker: '배교자 이벨',
        quote: '“작은 부적도 꽤 든든해.”'
    }),
    beehive: Object.freeze({
        narration: Object.freeze(['벌집 열쇠로 원정을 떠나 마력 깃든 벌꿀과 독벌침을 모으세요.']),
        speaker: '배교자 이벨',
        quote: '“꿀 냄새가 나지? 여왕의 독침부터 조심해.”'
    }),
    voidrift: Object.freeze({
        narration: Object.freeze(['공허 균열에서 장비에 홈을 내는 공허의 끌을 얻을 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“저 틈으로 나무 바깥이 보여요.”'
    }),
    meteorSite: Object.freeze({
        narration: Object.freeze(['사냥으로 하늘 균열을 가득 채우면 운석 낙하 지점에 한 번 입장할 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“검은 별이 떨어진 자리예요. 아직도 열기가 남아 있네요.”'
    }),
    timerift: Object.freeze({
        narration: Object.freeze(['과거의 제단에 같은 부위의 고유 장비와 희귀 장비를 올리고 미래를 돌파하세요.']),
        speaker: '벼림꾼 오르가',
        quote: '“한쪽은 닳았고 한쪽은 새것이군. 둘 다 올려 봐.”'
    }),
    colony: Object.freeze({
        narration: Object.freeze(['갑충이 핵에 닿지 않도록 방벽을 지키세요.']),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“갑충이 벌써 저기까지 왔군. 자네도 좀 거들어 주게.”'
    }),
    sky: Object.freeze({
        narration: Object.freeze(['창공의 탑을 오르며 응축된 창공의 정수를 모으세요.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“엘라하는 저 탑에서 경계를 지켜요.”'
    }),
    cube: Object.freeze({
        narration: Object.freeze(['지하계 10층을 넘으면 지하계 적에게서 코어를 얻을 수 있습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“코어는 이쪽이야. 직접 끼워 볼래?”'
    }),
    talent: Object.freeze({
        narration: Object.freeze(['혹한의 미궁으로 가는 길이 열렸습니다.', '시련을 마치면 재능을 개화할 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“어떤 꽃이 필지 저도 궁금하네요.”'
    }),
    chaosRealm: Object.freeze({
        narration: Object.freeze(['혼돈계는 어머니 나무가 뿌리내리기 전부터 있던 땅입니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“여기선 저 말고도 지난 일을 기억하는 이들을 만날 수 있어요.”'
    }),
    deepChaos: Object.freeze({
        narration: Object.freeze(['혼돈 20층을 넘으면 21층부터 심화 혼돈에 도전할 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“아직 끝이 아니에요. 발밑에 계단이 더 있어요.”'
    }),
    deepTree: Object.freeze({
        narration: Object.freeze(['심화 루프 포인트로 익힌 패시브는 다음 루프에도 남습니다.']),
        speaker: '접목사 베른',
        quote: '“여기까지 뿌리를 내렸으니 어지간해선 뽑히지 않겠소.”'
    }),
    underworld: Object.freeze({
        narration: Object.freeze(['지하계 10층을 돌파하면 첫 지하석과 장착 칸을 얻습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“지하석 좀 이리 줘 봐. 어떻게 깎았는지 궁금해서 그래.”'
    }),
    cosmos: Object.freeze({
        narration: Object.freeze(['수관 너머로 다섯 은하의 항로가 열립니다.', '은빛 차륜이 그리는 궤도를 따라 달의 존재 아리안로드에게 다가갑니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“저기 보이는 게 첫 은하예요. 저 너머로 네 곳이 더 있어요.”'
    }),
    ocean: Object.freeze({
        narration: Object.freeze(['산소와 수압을 살피며 해구까지 내려가세요.']),
        speaker: '접목사 베른',
        quote: '“빛도 들지 않는 바닷속까지 뿌리가 뻗어 있더구려.”'
    }),
    fishing: Object.freeze({
        narration: Object.freeze(['낚시터에서 모은 물고기의 도감 기록과 수집 보상은 다음 루프에도 남습니다.']),
        speaker: '접목사 베른',
        quote: '“조금만 더 기다리시오. 방금 찌가 움직였소.”'
    }),
    duel: Object.freeze({
        narration: Object.freeze(['결투장에서 다른 모험가의 전투 기록과 겨룹니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“다른 이가 같은 고비를 어떻게 넘겼는지 잘 봐 둬.”'
    }),
    beyond: Object.freeze({
        narration: Object.freeze(['아홉 삽목이 당신보다 먼저 빚은 낙과들이 눈을 뜹니다.', '버려진 제2호부터 제6호, 그리고 완성작 제7호가 당신과 겨룹니다.']),
        speaker: '제7호 낙과, 완성작',
        quote: '“너보다 먼저 완성된 건 나다.”'
    }),
    default: Object.freeze({
        narration: Object.freeze(['어린 나무들에게 생명을 물려주기도 전에 어머니 나무가 불탔습니다.', '시간이 처음으로 돌아갑니다. 어머니 나무가 계승을 멈춘 이유를 알아내세요.']),
        speaker: '규율의 목소리',
        quote: '“너는 지나온 길을 기억할 거다.”'
    })
});

// The boss lines of the endgame fights, spoken like an act boss's (key: zone id; an atlas map's apex boss by its
// atlasStages id).
const STORY_ENDGAME_ENCOUNTERS = Object.freeze({
    apex_gardener: Object.freeze({
        half: '“어디까지 잘라야 하는 거냐!”'
    }),
    apex_archbishop: Object.freeze({
        intro: '괴브니우가 제단에서 잉걸 하나를 집어 든다.',
        half: '“검은 태양이여, 타올라라!”',
        defeat: '제단에 남은 잉걸은 좀처럼 식지 않는다.'
    }),
    apex_devourer: Object.freeze({
        intro: '심재가 갈라지고 케르눈노스의 뿔이 솟는다.',
        half: '발밑에서 같은 박동이 수백 번 울린다.',
        defeat: '땅에 떨어진 생명의 핵은 혼자서도 뛰고 있다.'
    }),
    pinnacle_underking: Object.freeze({
        intro: '용광로 너머로 벨라-루가 눈을 뜬다.',
        half: '용광로가 넘친다. 불길이 검다.',
        defeat: '“네가 우물까지 품고 간 불, 내가 여기서 벼렸다.”'
    }),
    pinnacle_leviathan: Object.freeze({
        intro: '회귀조차 지우지 못한 태고의 바다에서 비포르네우스가 떠오른다.',
        half: '한 모금 삼킨 물이 목을 죈다.',
        defeat: '“이 바다는 네가 태어나기 전의 일도 기억한다.”'
    }),
    pinnacle_sky: Object.freeze({
        intro: '탑의 계단 끝에 엘라하가 서 있다.',
        half: '창끝에 벼락이 내리친다.',
        defeat: '엘라하가 비켜선다. 계단 너머로 하늘이 열린다.'
    }),
    cosmos_astra: Object.freeze({
        intro: '은빛 차륜 안에 아리안로드가 선다.',
        half: '차륜이 기울자 별들이 한쪽으로 쏠린다.',
        defeat: '“그 불꽃에 불멸의 그림자를 입힌 건 나다.”'
    }),
    woodsman: Object.freeze({
        caption: '나무꾼의 인정',
        intro: '“자, 낙과야. 네 불꽃을 내게 보여 다오.”',
        half: '“허, 도끼자루에까지 옮겨붙었구나.”',
        defeat: '“도끼는 거두마. 너희는 이제 스스로 서는 숲이구나.”'
    }),
    rival_overheat: Object.freeze({
        intro: '“가까이 와. 네 안에서도 이만큼 뜨거운 게 뛰니?”',
        defeat: '“아직도… 뜨거워…”'
    }),
    rival_dull: Object.freeze({
        intro: '“내 안의 한 방울도 빼앗기지 않겠다.”',
        defeat: '「굳은 결정에 금이 간다.」'
    }),
    rival_glutton: Object.freeze({
        intro: '“네 수액도 내게 다오.”',
        defeat: '“아직도 모자라…”'
    }),
    rival_afterimage: Object.freeze({
        intro: '“날 보고 있지? 제발 눈을 감지 마.”',
        defeat: '“내 손이… 또 흩어져…”'
    }),
    rival_backedge: Object.freeze({
        intro: '「수액이 줄기를 거슬러 흐른다.」',
        defeat: '「거슬러 오르던 수액이 멎는다.」'
    }),
    rival_masterwork: Object.freeze({
        intro: '“그 어린 나무들이 너보다 먼저 빚은 게 나다.”',
        half: '“완성작이라 불린 건 나였는데.”',
        defeat: '“……네가 이겼다.”'
    }),
    outside_chaos_woodsman: Object.freeze({
        caption: '혼돈 밖의 나무꾼',
        intro: '“순환을 거부한 나무의 낙과여. 네 불꽃을 시험하마.”',
        half: '“제법인데. 한 번 더 해 봐라.”',
        defeat: '“다음엔 수확지에서 보자꾸나.”'
    }),
    observer_boundary: Object.freeze({
        intro: '“네 곳을 모두 다녀오셨군요. 여기서부터는 제가 지켜요.”',
        defeat: '“저 너머에 어머니 나무의 첫 뿌리가 보여요.”'
    }),
    observer_unfinished: Object.freeze({
        caption: '경계의 시험',
        intro: '“그 앞은 제가 지켜요. 지나가 보시겠어요?”',
        defeat: '「베일라가 물러난다.」'
    }),
    pinnacle_observer: Object.freeze({
        caption: '관측의 끝',
        intro: '“여섯 분이 당신을 인정하셨군요. 이제 제 차례예요.”',
        half: '“눈을 피하시면 안 돼요.”',
        defeat: '“길을 열어 드릴게요. 이 너머가 최초의 경계예요.”'
    })
});

// Four captions precede the rewind. The journal ends with a fifth line after waking in the well.
const STORY_LOOP_CINEMATIC = Object.freeze({
    voice: Object.freeze({
        speaker: '첫 회귀',
        lines: Object.freeze([
            '어머니 나무가 검은 불꽃에 휩싸였다.',
            '차륜에서 만난 아홉은 아직 생명을 물려받지 못했다.',
            '규율에 따라 시간이 처음으로 돌아갔다.',
            '내가 품은 검은 불꽃에 기억이 남았다.'
        ])
    }),
    unlock: Object.freeze({
        speaker: 'veila',
        line: '“제 목소리, 기억나세요? 저도 당신을 기억해요.”'
    })
});
JOURNAL_DB.first_return.lines = [...STORY_LOOP_CINEMATIC.voice.lines, ...JOURNAL_DB.first_return.lines];

export { SUPPLIED_STORY_SCENES, STORY_BRIDGE_SCENES, STORY_JOURNAL_SCENES, STORY_QUOTE_PLACEMENT, STORY_SCENE_QUOTES, STORY_CLASS_ORIGINS, STORY_NPCS, STORY_ACT_ENCOUNTERS, STORY_TRIAL_ENCOUNTERS, STORY_LOOP_MILESTONES, STORY_ENDGAME_ENCOUNTERS, STORY_LOOP_CINEMATIC };
