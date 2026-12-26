import { JOURNAL_DB, JOURNAL_ENTRY_ORDER } from './maps.mjs';
// Story text (docs/story-bible.md), brought in by scripts/import-story-pack.cjs. Scenes play at act start and end and
// fill the journal (js/story-journal-ui.js); the room-stage lines are spoken over the battlefield
// (js/canvas-act-title-card.js); the unlock lines sit in the unlock window and the loop result
// (js/content-progression-ui.js, js/loop-ui.js).
const SUPPLIED_STORY_SCENES = Object.freeze([
    {"id":"prologue","title":"프롤로그, 밑거름의 우물","act":0,"phase":"start","journal":"prologue","image":"assets/journal/prologue.webp","lines":["당신은 어머니 나무에 뿌리내리지 못해 밑거름 판결을 받았습니다.","위쪽 가지를 살린다며 그들은 당신을 우물에 던졌습니다.","당신을 버린 세계수의 꼭대기까지 올라가세요."]},
    {"id":"act_2_end","title":"액트 2, 다시 추락하다","act":2,"phase":"end","journal":"act_2","image":"assets/journal/unified-20260910/act-2.webp","lines":["중정을 지키던 부제녀의 심장을 꿰뚫었습니다. 그 순간 발밑의 수액관이 한 번 뛰었고, 황금빛 수액이 그녀의 상처를 메웠습니다.","부제녀가 다시 일어섰습니다. 당신은 중정 아래로 떨어졌습니다."]},
    {"id":"act_3_start","title":"액트 3, 영원의 힘","act":3,"phase":"start","journal":"act_3","image":"assets/journal/unified-20260910/act-3.webp","lines":["눈을 뜬 곳은 허공뿌리 현수림이었습니다. 잎 하나 없는 숲에서, 중정으로 이어진 관에만 황금빛 수액이 흐르고 있었습니다.","부제녀의 상처가 아물 때마다 이 숲이 말라 갔습니다."]},
    {"id":"act_4_end","title":"액트 4, 끊어진 수액관","act":4,"phase":"end","journal":"act_4","image":"assets/journal/unified-20260910/act-4.webp","lines":["황금 길의 수액을 끊고 부제녀와 다시 맞섰습니다. 이번에는 피가 멎지 않았습니다.","중정으로 가는 길을 물으러 하켄을 찾아갔습니다."]},
    {"id":"act_5_end","title":"액트 5, 뿌리가 만든 길","act":5,"phase":"end","journal":"act_5","image":"assets/journal/unified-20260910/act-5.webp","lines":["하켄은 어머니 나무의 두려움을 덜려 검은 불꽃을 찾다가 가시에 감겨 추방됐습니다.","그가 중정으로 뿌리를 뻗자, 가시줄기가 다시 그의 팔을 휘감아 당신을 덮쳤습니다.","하켄이 숨을 거둔 뒤에도 뿌리는 중정까지 뻗어 있었습니다."]},
    {"id":"act_6_end","title":"액트 6, 가려진 눈","act":6,"phase":"end","journal":"act_6","image":"assets/journal/unified-20260910/act-6.webp","lines":["정원사가 쓰러졌습니다. 어머니 나무의 뜻이라던 목령은 그가 꾸며 낸 말이었습니다.","정원사는 베른의 눈을 빼앗고, 제 눈은 미트라로 가렸습니다.","어머니 나무는 왜 침묵했을까요? 직접 물으러 꼭대기로 향했습니다."]},
    {"id":"act_7_start","title":"액트 7, 속 빈 줄기","act":7,"phase":"start","journal":"act_7","image":"assets/journal/unified-20260910/act-7.webp","lines":["마른 줄기를 따라 안쪽에서 바깥으로 길게 찢긴 자국이 이어졌습니다.","당신이 뿌리내릴 수 없던 나무에서 누군가는 스스로 빠져나오려 했습니다."]},
    {"id":"act_8_start","title":"액트 8, 장막의 성소","act":8,"phase":"start","journal":"act_8","image":"assets/journal/unified-20260910/act-8.webp","lines":["줄기가 찢긴 자리를 따라가자 가지마다 장막이 드리워져 있었습니다.","천을 걷어 올리니 갈라진 자국은 수관까지 이어져 있었습니다."]},
    {"id":"act_9_start","title":"액트 9, 황금빛 수관","act":9,"phase":"start","journal":"act_9","image":"assets/journal/unified-20260910/act-9-start.webp","lines":["줄기를 찢은 건 어머니 나무의 뒤를 이을 어린 나무 아홉 그루였습니다. 이들을 삽목이라 불렀습니다.","어머니 나무가 생명을 물려주지 않자 어린 나무들은 서로를 감싸 비탄의 고치를 이루었습니다."]},
    {"id":"act_9_end","title":"액트 9, 고치에서 태어난 존재","act":9,"phase":"end","journal":"act_9","image":"assets/journal/unified-20260910/act-9-end.webp","lines":["비탄의 어머니가 품을 풀었습니다.","고치에서 깨어난 형상이 합일의 차륜으로 떠올랐습니다."]},
    {"id":"act_10_end","title":"액트 10, 손끝 사이","act":10,"phase":"end","journal":"act_10","image":"assets/journal/unified-20260910/act-10.webp","lines":["어린 나무 아홉 그루가 고치에 떨어진 황금 수액으로 당신을 빚었습니다.","당신에게 생명을 준 그들 중 하나가 손을 내밀었습니다. 당신도 손을 뻗었습니다."]}
]);

// Text-only scenes for beats the illustrated set skips (act 1 only: the act 3, 7 and 8 ends were dropped on
// 2026-10-15, docs/stage-view-20261011.md). A scene added here after release needs the seen marker in js/story-journal-ui.js
// markPassedBridges raised, or saves already past its act get it out of order.
const STORY_BRIDGE_SCENES = Object.freeze([
    {"id":"act_1_start","title":"액트 1, 뿌리끝의 드루이드","act":1,"phase":"start","journal":"act_1","lines":["첫 문 너머에서 괴물 둘이 드루이드 하켄을 덮쳤습니다. 당신은 그를 구하러 뛰어들었습니다.","하켄은 당신을 우물로 보낸 자들이 어디 있는지 알았습니다. 첫 목적지는 가지치기의 중정입니다."]}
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
        '시간이 처음으로 돌아가도 비포르네우스의 바다는 그전 일을 기억한다.',
        '이 바다에는 하켄의 마지막 인사도 남아 있을까.'],
    pinnacle_sky: ['엘라하, 창공의 경계',
        '엘라하는 이 탑에서 세계수가 더 뻗어 오는 걸 막고 있었다.',
        '오랜만에 가지 하나 걸리지 않은 하늘을 봤다.'],
    cosmos_astra: ['아리안로드, 은빛 차륜',
        '벨라-루가 벼린 불에 아리안로드가 그림자를 입혔다.',
        '시간이 돌아가도 불은 꺼지지 않았다. 그 안에 내 기억이 남았다.'],
    woodsman: ['나무꾼, 규율의 집행자',
        '나를 우물로 돌려보낸 나무꾼이 함을 열었다.',
        '걸쇠가 풀리는 소리에 나도 모르게 내 함을 내려다봤다.',
        '“도끼는 거두마. 네가 기른 숲도 한번 보고 싶구나.”'],
    pinnacle_observer: ['베일라, 최초의 경계',
        '늘 그림자로만 보던 베일라가 내 앞에 섰다.',
        '다들 나를 처음 보던 날, 베일라만 내게 지난 일을 물었다.'],
    ending: ['최초의 경계',
        '베일라가 길을 비켜 주었다.',
        '어머니 나무가 처음 뿌리내린 곳에 섰다.',
        '다음에 눈을 뜨면, 또 그 우물일까?']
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
// its door (loop 1), eliteLine at the loop's first opened boss gate, bossLines[act] after the act boss falls.
const STORY_CLASS_ORIGINS = Object.freeze({
    warrior: Object.freeze({
        label: '전사 (부러진 근위병)',
        wakeLine: '“으…… 어디 부러진 덴 없나.”',
        spotLine: '“어르신, 제 뒤로 오세요!”',
        bossLines: Object.freeze({
            2: '“분명히 베었는데… 바닥의 금빛이 상처를 도로 붙였어.”',
            4: '“운반선은 끊겼다. 지주근으로 내려간다.”',
            5: '“하켄, 일어나세요. 같이 올라가야죠.”',
            6: '“명령을 꾸며 낸 손으로 내 죄목까지 적었군.”',
            8: '“장막에 내 검이 비치는군.”'
        })
    }),
    wanderer: Object.freeze({
        label: '방랑자 (그림자 처형인)',
        wakeLine: '“아…어디 뼈 부러진 거 같은데…”',
        spotLine: '“둘이서 노인 하나를? 나도 좀 끼자.”',
        bossLines: Object.freeze({
            2: '“심장이 아니라 밑바닥에서 빌어먹는 거였어?”',
            4: '“좋아. 축축한 밑동도 잘랐으니 이제 성소로 내려가 볼까.”',
            5: '“이봐, 길만 알려 달랬지. 누가 목숨까지 내놓으랬어?”',
            6: '“다음 정원사를 뽑아 놓고 그 눈을 뺏었다고?”',
            8: '“발소리가 두 겹으로 들려.”'
        })
    }),
    archer: Object.freeze({
        label: '궁수 (별을 쫓는 파수꾼)',
        wakeLine: '“위쪽에서 마른 바람이 불어 내려와.”',
        spotLine: '“고개 숙여요! 가까운 놈부터 쏠게요.”',
        bossLines: Object.freeze({
            2: '“급소는 빗나가지 않았어. 바닥의 수액줄이 과녁을 되살리고 있네. 헛수고였어”',
            4: '“수액이 멎었어.”',
            5: '“하켄, 여기선 수관이 보여요. 당신이 낸 길 끝에서요.”',
            6: '“이제 위로 갈 수 있겠어.”',
            8: '“바람이 불 때마다 장막이 걷혀.”'
        })
    }),
    cleric: Object.freeze({
        label: '성직자 (파문당한 고해사제)',
        wakeLine: '“가장 낮은 진흙 속에서도 빛나리라 향로의 불씨여”',
        spotLine: '“조금만 버티세요. 제가 갑니다!”',
        bossLines: Object.freeze({
            2: '“아랫것들의 피를 쥐어짜 만든 불멸이 어찌 은총인가!”',
            4: '“이것은 헌신이 아닌 착취이니, 이제 필멸의 안식을 맞이하소서.”',
            5: '“당신이 열어 주신 길을 끝까지 걷겠습니다.”',
            6: '“그토록 받들던 말씀을 당신 손으로 고쳐 썼군요.”',
            8: '“나의 기도, 나의 믿음이 되뇌는 유혹의 장소인가?”'
        })
    }),
    occultist: Object.freeze({
        label: '비술사 (금서의 해독자)',
        wakeLine: '“하! 날 내쳐?”',
        spotLine: '“이봐, 그 노인 말고 날 봐!”',
        bossLines: Object.freeze({
            2: '“상처를 아물게 한 건 발밑의 수액이었어.”',
            4: '“운반선이 끊기자 상처가 그대로 남았군.”',
            5: '“이런 술식은 없어. 뿌리 한 가닥까지 전부 내줬잖아.”',
            6: '“목령도 네가 지어낸 거였군.”',
            8: '“아... 내가 제일 싫어하는 사술이야”'
        })
    }),
    alchemist: Object.freeze({
        label: '연금술사 (이단 배양가)',
        wakeLine: '“으...으으으…다리야…”',
        spotLine: '“어르신, 잠깐만 숨을 참으세요!”',
        bossLines: Object.freeze({
            2: '“수액이 닿자마자 상처가 붙었어.”',
            4: '“수액이 끊기니 피가 멎질 않아.”',
            5: '“맥이 멎었어. 그런데 왜 발밑에서 같은 박동이 들리지?”',
            6: '“이게 거짓 목령이구나.”',
            8: '“천 한 겹만 더 걷어 보자.”'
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
        returnGreeting: '“날 아는 눈치군. 어디서 내 얘길 들었나?”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '밑거름 판결', line: '“뿌리를 내리지 못하면 우물로 던진다네. 위쪽 가지의 거름이 되라고.”' }),
            Object.freeze({ topic: '썩은갈기의 잔뿌리', line: '“저 잔뿌리가 우물에서 나가는 길을 막았네.”' }),
            Object.freeze({ topic: '가지치기의 중정', line: '“중정에선 매일 가위가 울리네. 이젠 멀쩡한 가지까지 떨어진다네.”' }),
            Object.freeze({ topic: '허공뿌리와 수액관', reqAct: 3, line: '“저 아래 숲의 수액으로 부제녀의 상처를 아물리는 게지.”' }),
            Object.freeze({ topic: '스킬 룬', line: '“룬마다 다루는 힘이 다르니 손에 맞는 걸 골라 보게.”' }),
            Object.freeze({ topic: '군락지 방벽', reqLoop: 15, line: '“갑충들이 밀려오는군. 방벽을 지켜 주게.”' })
        ])
    }),
    bern: Object.freeze({
        id: 'bern',
        name: '접목사 베른',
        title: '정원사의 후임자',
        returnGreeting: '“접목사 베른이오. 중정으로 가는 길은 이미 아시는 듯하군.”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '잘린 가지', line: '“접붙일 때는 먼저 잘린 면을 살피시오.”' }),
            Object.freeze({ topic: '후임자', reqAct: 10, line: '“내가 정원사의 뒤를 이을 사람이었소. 내 눈을 앗아 간 이도 그였지.”' }),
            Object.freeze({ topic: '부정한 은총의 부제녀', reqAct: 2, line: '“부제녀의 수액은 하층 허공뿌리에서 거둔 것이오.”' }),
            Object.freeze({ topic: '성소의 드루이드', reqAct: 5, line: '“검은 불꽃을 찾던 하켄을 가시줄기가 지하로 끌고 갔소.”' }),
            Object.freeze({ topic: '정원사', reqAct: 6, line: '“하켄이 쫓겨난 뒤 정원사는 미트라로 금빛 눈을 가렸소.”' }),
            Object.freeze({ topic: '비탄의 고치', reqAct: 9, line: '“어머니의 뒤를 이을 어린 나무 아홉 그루가 서로를 감쌌소. 그게 저 고치요.”' }),
            Object.freeze({ topic: '고대 미궁과 심해', reqLoop: 3, line: '“미궁에는 화석이, 심해에는 해구가 있소. 어디로 갈 생각이오?”' })
        ])
    }),
    orga: Object.freeze({
        id: 'orga',
        name: '벼림꾼 오르가',
        title: '모루터의 대장장이',
        returnGreeting: '“처음 보는 얼굴인데, 풀무는 어찌 그리 잘 찾나?”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '무너진 모루터', line: '“집은 무너져도 탄화모루는 멀쩡해. 마침 자네도 쓸 만한 걸 들고 왔군!”' }),
            Object.freeze({ topic: '다른 점', reqAct: 6, line: '“그 불꽃은 어디서 본 쇳빛과도 다르군.”' }),
            Object.freeze({ topic: '회랑', line: '“회랑 끝에 집행자가 기다린다. 칼날 조심해.”' }),
            Object.freeze({ topic: '화석과 공허 주얼', reqLoop: 3, line: '“이 원석은 한 가지 성질만 남을 때까지 눌렸어. 모루에 올려 볼까?”' }),
            Object.freeze({ topic: '시간의 균열과 지핵', reqLoop: 13, line: '“어제의 쇠와 내일의 쇠를 맞붙인다고? 하, 오늘은 잠을 다 잤군!”' }),
            Object.freeze({ topic: '고대의 존재', reqLoop: 31, line: '“고대의 존재를 만나러 간다고? 장비부터 좀 보자.”' })
        ])
    }),
    ivel: Object.freeze({
        id: 'ivel',
        name: '배교자 이벨',
        title: '장막을 걷는 순례자',
        returnGreeting: '“이벨이야. 잠깐, 내 이름을 어떻게 알았어?”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '시든 도시', line: '“중정으로 실려 가는 수액을 봐. 저 아래 뿌리가 마르는 이유야.”' }),
            Object.freeze({ topic: '갈라진 줄기', reqAct: 7, line: '“갈라진 줄기를 봐. 안에서 밖으로 찢어졌어.”' }),
            Object.freeze({ topic: '삽목들의 탈출', reqAct: 8, line: '“생명을 받지 못한 삽목들이 스스로 줄기를 찢고 나가려 했어.”' }),
            Object.freeze({ topic: '부적과 고급 수확 제작', reqLoop: 6, line: '“봉인편린으로 부적을 깨워 봐. 함에서 기른 작물은 수확 제작에 써.”' }),
            Object.freeze({ topic: '지하 벌집', reqLoop: 8, line: '“벌집에서 밀랍을 발견하면 그 안을 봐. 여왕이 모아 둔 꿀이 있을 거야.”' })
        ])
    }),
    veila: Object.freeze({
        id: 'veila',
        name: '관측자의 그림자, 베일라',
        title: '경계의 기록관',
        returnGreeting: '“기억해요. 지난번에 당신이 손을 내밀던 것까지요.”',
        dialogues: Object.freeze([
            Object.freeze({ topic: '뿌리 아래의 혼돈 층계', reqAct: 10, line: '“차륜 밑에 계단이 있어요. 다섯 층만 내려가 보세요.”' }),
            Object.freeze({ topic: '합일의 차륜과 윤회', reqLoop: 2, line: '“시간이 처음으로 돌아가도 검은 불꽃에는 당신의 기억이 남아요.”' }),
            Object.freeze({ topic: '다시 우물로', reqLoop: 2, line: '“어린 나무들이 생명을 받기 전에 어머니가 타 버리면, 시간은 처음으로 돌아가요.”' }),
            Object.freeze({ topic: '세계수의 그림자, 혼돈계', reqLoop: 10, line: '“당신처럼 지난 일을 기억하는 이들이 있어요. 어머니 나무보다 오래된 이들이죠.”' }),
            Object.freeze({ topic: '공허 균열과 검은 별', reqLoop: 7, line: '“나이테의 틈으론 공허가, 줄기엔 검은 별이 들었지요. 둘 다 밖에서 왔습니다.”' }),
            Object.freeze({ topic: '창공의 탑과 성간 항로', reqLoop: 15, line: '“탑의 안쪽은 끝이 없습니다. 다섯 은하를 건너면 달의 존재가 기다립니다.”' }),
            Object.freeze({ topic: '태양과 달의 길', reqLoop: 31, line: '“태양과 달의 길을 따라가세요. 그 끝에 시간을 돌린 나무꾼이 있어요.”' }),
            Object.freeze({ topic: '관측자의 사명', reqLoop: 31, line: '“함에 처음 심은 게 뭐였는지 기억하세요?”' })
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
            bark: '“덕분에 살았네. 중정으로 갈 텐가? 그 길은 내가 아네.”',
            firstReturn: '“다시 우물이야. 그럼 하켄도 살아 있을까?”',
            loopBark: '“이 문 너머였지. 하켄을 처음 만난 곳이.”',
            classBarks: Object.freeze({
                warrior: '“우물 밑이군. 중정으로 가는 길은 기억해.”',
                wanderer: '“좋아! 이번엔 뼈가 안 부러졌어.”',
                archer: '“눈을 감고도 알겠어. 우물 위에서 부는 이 바람.”',
                cleric: '“이번에는 하켄도 함께 오를 수 있기를.”',
                occultist: '“시간이 처음으로 돌아갔어. 기억은 남아 있군.”',
                alchemist: '“또 우물 밑이네. 가방부터 확인하자.”'
            }),
            classReplies: Object.freeze({
                warrior: '“그럼 길을 좀 가르쳐 주시겠습니까?”',
                wanderer: '“그럼 빚은 길 안내로 갚으쇼.”',
                archer: '“저 가지 너머가 중정인가요?”',
                cleric: '“다행이군요. 일어서실 수 있겠습니까?”',
                occultist: '“누가 내 목숨을 거름으로 쓰겠다는 건지 궁금하군.”',
                alchemist: '“중정까지요? 그럼 이 상처부터 좀 볼게요.”'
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
            bark: '“접목사 베른이오. 저 수액관이 뛰는 한 부제녀의 상처는 아물 거요.”',
            firstReturn: '“내가 베른인 걸 어찌 아시오? 오늘 처음 뵙는데.”',
            loopBark: '“처음 뵙는 분이 수액관을 따라갈 줄 아시는군.”',
            classBarks: Object.freeze({
                warrior: '“대검을 거두시오. 이쪽은 길이 좁소.”',
                wanderer: '“단검은 거두시오. 나는 접목사요.”',
                archer: '“궁수라면 저 수액관부터 살피시오.”',
                cleric: '“사제여, 중정의 은총이 어디서 오는지 아시오?”',
                occultist: '“비술사라면 부제녀가 어찌 상처를 고치는지 알겠소?”',
                alchemist: '“수액을 뜨려거든 관이 한 번 뛴 뒤에 받으시오.”'
            }),
            classReplies: Object.freeze({
                warrior: '“부제녀에게 가려면 저 관을 따라가면 됩니까?”',
                wanderer: '“목숨을 수액관에 묶었다고? 어디까지 이어졌는지 보자고.”',
                archer: '“경고는 고마워, 정수리에 화살을 꽂기 전까진 모르겠지.”',
                cleric: '“버려진 가지를 거두는 그대, 부제녀는 내가 마주하겠소”',
                occultist: '“바닥의 수액관으로 생명을 유지한다고? 아. 헛수고할 기분인데”',
                alchemist: '“들어보면 분명 기생반응일 거 같은데…”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '황금 수액관의 명문', bark: '“뿌리에서 바친 황금으로 중정은 영원하리라. (중정의 성서)”' }),
        boss: Object.freeze({
            caption: '되살아난 부제녀',
            intro: '“네게 내릴 은총은 없다.”',
            half: '“들리느냐? 저 아래 온 숲이 내 대신 뛰는 소리가.”',
            defeat: '「발밑의 수액관이 한 번 뛰자 부제녀의 벌어진 상처가 닫힌다.」'
        })
    }),
    3: Object.freeze({
        npc: Object.freeze({
            name: '뿌리끝의 드루이드, 하켄',
            bark: '“이 숲에서 거둔 수액이 황금 길을 따라 중정으로 간다네.”',
            firstReturnCall: '“하켄… 살아 계셨군요.”',
            firstReturn: '“그래, 내가 하켄일세. 그런데 자넨… 누구신가?”',
            loopBark: '“내 이름을 듣고 왔나? 그렇게 반가워하니 나도 좋구먼.”',
            classBarks: Object.freeze({
                warrior: '“검을 든 채로 내 팔부터 살피는군. 다친 덴 없네.”',
                wanderer: '“내가 죽은 줄 알았나? 이리 멀쩡한데.”',
                archer: '“활을 내리게. 여긴 나 말고 아무도 없네.”',
                cleric: '“저 위에선 이 숲의 수액을 은총이라 부르지.”',
                occultist: '“내 뿌리에 난 가시를 자네가 어찌 아나?”',
                alchemist: '“살아 있다니까. 맥은 그만 짚어도 되네.”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '거꾸로 매달린 탄원서', bark: '“한 모금만 남겨 주십시오. 어린 가지가 마릅니다. (허공뿌리 탄원서)”' }),
        boss: Object.freeze({
            intro: '「부제나비가 수액관에 주둥이를 꽂고 날개를 편다.」',
            half: '「날개가 떨릴 때마다 관을 따라 수액이 오른다.」',
            defeat: '「뜯긴 관에서 수액이 샌다. 남은 줄기는 황금 길로 이어진다.」'
        })
    }),
    4: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“황금 길의 마지막 운반자가 저 앞에 있소. 저자부터 막으시오.”',
            loopBark: '“부제녀가 뒤쫓아 오고 있소. 수액을 끊으려면 지금이오.”',
            classBarks: Object.freeze({
                warrior: '“항아리째 베어 버리시오. 한 방울도 남기지 말고.”',
                wanderer: '“이 미궁에서 길을 한 번도 틀리지 않다니.”',
                archer: '“운반자가 보이거든 등에 진 항아리를 노리시오.”',
                cleric: '“향로에 넣을 숯이 필요하지 않소?”',
                occultist: '“수액이 끊기면 부제녀의 술식도 끝이오.”',
                alchemist: '“벌써 수액을 담았소? 그걸 어디에 쓰려는 거요?”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '깨진 수액 항아리의 낙인', bark: '“허공뿌리에서 거둔 수액을 중정으로 보냄. (운반 장부)”', afterClear: true }),
        boss: Object.freeze({
            intro: '“항아리 하나 깼다고 내 숨이 끊어질 것 같으냐?”',
            half: '“관이 왜 멎었느냐?”',
            defeat: '“피가… 멎질 않는구나.”'
        })
    }),
    5: Object.freeze({
        npc: Object.freeze({
            name: '벼림꾼 오르가',
            bark: '“하켄을 찾아왔나? 저 가시 너머에서 자넬 기다리더군.”',
            firstReturn: '“내 망치 자국이잖아. 그런데 난 자넬 오늘 처음 보는데?”',
            loopBark: '“내 망치 자국이군. 이상해. 난 오늘 자네를 처음 봤는데.”',
            classBarks: Object.freeze({
                warrior: '“이 대검은 내가 손본 게 분명한데, 누가 맡겼더라?”',
                wanderer: '“단검은 손에 맞나? 무게를 좀 덜어 줄까?”',
                archer: '“화살촉 하나하나에 내 모루의 손길이 왜 있는 거지? 단골이셨나?”',
                cleric: '“사제님이 이리 누추한 곳에는 무슨 일이신가! 이 김에 내 모루에 축성이라도 해줘.”',
                occultist: '“이상한 눈으로 날 보지 마, 아니면 벌써 요사스러운 사술을 쓴 건 아니지?”',
                alchemist: '“그 병은 좀 치워 두게. 불똥 튀어.”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '가시에 찢긴 하켄의 일지', bark: '“어머니의 두려움을 거둘 수만 있다면. (하켄의 일지)”' }),
        boss: Object.freeze({
            caption: '하켄이 남긴 길',
            ascent: '“저 위가 중정일세. 잠시만 기다리게.”',
            intro: '“…아직도 나를 놓아주지 않는군.”',
            half: '“멈추지 말게. 내가 뿌리를 거두면 길이 끊어져.”',
            defeat: '“됐네. 이제 올라갈 수 있겠어.”',
            farewell: '“조심해서 가게.”',
            returnReply: '“이번에도… 그 말이 마지막이군요.”'
        })
    }),
    6: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“하켄이 길을 냈군. 이제 정원사가 있는 곳까지 갈 수 있소.”',
            loopBark: '“당신이 올라오는 걸 보더니 정원사가 가위를 떨어뜨렸소.”',
            classBarks: Object.freeze({
                warrior: '“검을 들었군. 정원사의 가위를 조심하시오.”',
                wanderer: '“가위가 닿기 전에 거리를 좁힐 수 있겠소?”',
                archer: '“그자의 가위가 닿지 않는 곳에서 쏘시오.”',
                cleric: '“사제여, 정원사의 목령을 그대로 믿지 마시오.”',
                occultist: '“정원사가 눈을 가렸다고 방심하지 마시오.”',
                alchemist: '“약병은 챙겼소? 정원사가 기다리고 있소.”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '부러진 가위 안쪽의 명문', bark: '“어머니의 침묵을 오늘도 내 손으로 받아 적었다. (정원사의 회고)”' }),
        boss: Object.freeze({
            intro: '“하켄이 끝내 내 가위가 닿지 않는 곳에 길을 냈군.”',
            half: '“후임자는 필요 없다! 어머니의 영원이 곧 목령이다!”',
            defeat: '“베른… 내 뒤를 이을 자였지.”'
        })
    }),
    7: Object.freeze({
        npc: Object.freeze({
            name: '배교자 이벨',
            bark: '“난 이벨이야. 네가 오르자 줄기 안에서 발소리가 들리기 시작했어.”',
            firstReturn: '“아직 이름도 안 댔는데. 누가 나 여기 있다고 했어?”',
            loopBark: '“너, 왜 날 알고 있는 거야?”',
            classBarks: Object.freeze({
                warrior: '“그 검으로도 이런 자국은 못 내겠지?”',
                wanderer: '“나도 이 길을 걷고 있어. 같이 갈래?”',
                archer: '“저 작은 뿌리들도 바람결을 따라 출구를 찾는구나.”',
                cleric: '“같은 배교자인 거야? 아니면 이단? 어쨌든 좋아!”',
                occultist: '“내가 눈을 안 마주치는 건 사술을 피하려는 거야. 널 안 반기는 게 아니고.”',
                alchemist: '“그 자국, 안에서 밖으로 벌어졌지? 나도 두 번 봤어.”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '갈라진 줄기의 글', bark: '“어머니에게서 생명을 받지 못해 우리가 줄기를 찢었다. (삽목의 기록)”' }),
        boss: Object.freeze({
            intro: '“이 안에는 아무도 없다. 돌아가라.”',
            half: '「전령의 발밑으로 갈라진 줄기가 드러난다.」',
            defeat: '「전령이 쓰러진 자리에 줄기를 찢고 나온 뿌리가 보인다.」'
        })
    }),
    8: Object.freeze({
        npc: Object.freeze({
            name: '배교자 이벨',
            bark: '“나도 여기까진 처음이야. 저 장막 속에 누가 먼저 들어갔지?”',
            loopBark: '“어느 장막을 걷어야 할지 벌써 알아?”',
            classBarks: Object.freeze({
                warrior: '“검 끝이 천에 걸리지 않게 조심해.”',
                wanderer: '“헤매지 않아도 돼. 날 따라와. 장막을 걷을 방법을 찾아볼게.”',
                archer: '“장막 사이로 길이 보여?”',
                cleric: '“저 장막이 걷힐 때 지나가자.”',
                occultist: '“이 많은 장막 사이에서 어떻게 길을 찾은 거야?”',
                alchemist: '“장막을 들어 줄게. 병을 들고는 어렵잖아.”'
            }),
            tone: 'violet'
        }),
        stele: Object.freeze({ title: '장막의 순례록', bark: '“장막을 걷고 다시 위쪽 가지로 올랐다. (순례록)”' }),
        boss: Object.freeze({
            intro: '“이 장막 너머가 수관이다.”',
            half: '「순례자의 발치에서 장막이 크게 펄럭인다.」',
            defeat: '「장막이 걷히고 수관으로 오르는 길이 드러난다.」'
        })
    }),
    9: Object.freeze({
        npc: Object.freeze({
            name: '접목사 베른',
            bark: '“저 고치 안에 어린 나무 아홉 그루가 있소. 어머니의 뒤를 이을 나무들이오.”',
            loopBark: '“비탄의 고치까지 가는 길을 아시오?”',
            classBarks: Object.freeze({
                warrior: '“검을 내리시오. 안에 든 건 어린 나무들이오.”',
                wanderer: '“여기선 발길이 곧장 고치로 향하는구려.”',
                archer: '“수관까지 얼마나 남았는지 보이시오?”',
                cleric: '“저 나무들이 숨을 쉬는지 한 번 들어 보시오.”',
                occultist: '“비술사여, 잘 보시오. 저 어린 나무들이 서로를 감싸고 있소.”',
                alchemist: '“고치 위에 금빛으로 맺힌 게 보이시오? 수액이오.”'
            }),
            tone: 'gold'
        }),
        stele: Object.freeze({ title: '고치의 기도문', bark: '“우리 아홉이 서로를 감쌌다. (고치의 기도문)”' }),
        boss: Object.freeze({
            caption: '고치가 열린 자리',
            intro: '“쉿. 어린 나무들이 잠들었단다.”',
            half: '「비탄의 어머니가 고치를 끌어안는다.」',
            defeat: '「비탄의 어머니가 품을 풀자 고치에서 깨어난 형상이 차륜으로 떠오른다.」'
        })
    }),
    10: Object.freeze({
        npc: Object.freeze({
            name: '관측자의 그림자, 베일라',
            bark: '“베일라예요. 보이세요? 고치에서 뻗은 가지가 차륜을 휘감고 있어요.”',
            firstReturn: '“지난번에 손이 닿지 않았죠. 저도 기억해요.”',
            loopBark: '“또 여기까지 오셨군요. 시간을 돌린 이를 찾으러 가시죠.”',
            classBarks: Object.freeze({
                warrior: '“이번엔 검을 내려놓고 손을 뻗어 보시겠어요?”',
                wanderer: '“우물에서 여기까지, 이번엔 꽤 빨랐네요.”',
                archer: '“지난번에 손을 내밀었던 나무가 보이세요?”',
                cleric: '“이번에도 같은 기도를 하셨네요.”',
                occultist: '“그 불꽃 덕에 지난 일을 기억하시는 거예요.”',
                alchemist: '“지난번에 살피던 수액, 아직도 궁금하세요?”'
            }),
            tone: 'cyan'
        }),
        stele: Object.freeze({ title: '합일의 차륜 비문', bark: '“어린 나무 아홉 그루가 서로를 감싸 비탄의 고치를 이루었다. (차륜 비문)”' }),
        boss: Object.freeze({
            caption: '닿지 못한 손',
            intro: '“우리 목소리가 들리니? 안에서는 이 가지를 풀 수가 없어.”',
            half: '“거기, 서로 감긴 가지를 잘라 줘.”',
            defeat: '「마지막 가지가 끊어졌다. 잎사귀 사이로 손 하나가 보인다.」'
        })
    })
});

const STORY_TRIAL_ENCOUNTERS = Object.freeze({
    trial_1: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“회랑 끝에서 집행자가 기다린다.”', tone: 'gold' }),
        stele: Object.freeze({ title: '껍질에 새긴 글', bark: '“껍질을 찢는 고통을 피하는 물러섬은 나태함이라.”' }),
        boss: Object.freeze({ intro: '군더더기를 도려내는 회랑의 집행자가 끝에서 모습을 드러낸다.', half: '집행자의 칼날이 회랑 벽면과 부딪히며 매서운 불꽃을 튀긴다.', defeat: '회랑 끝에 첫 각인이 남았다.' })
    }),
    trial_2: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“별난 네 성질을 증명해봐”', tone: 'gold' }),
        stele: Object.freeze({ title: '세 수조의 기록', bark: '“세 수조를 건너며 결이 갈라지지 않았다면 각인을 새겨라. (화로 규율)”' }),
        boss: Object.freeze({ intro: '세 화로의 열기와 한기가 삼원 제단 중앙의 수호자에게 응집된다.', half: '수호자의 몸에서 화염, 서리, 번개의 파동이 교차하며 제단을 흔든다.', defeat: '세 화로의 불이 차례로 꺼진다.' })
    }),
    trial_3: Object.freeze({
        npc: Object.freeze({ name: '배교자 이벨', bark: '“정원에 독무가 짙어. 발밑을 조심해.”', tone: 'violet' }),
        stele: Object.freeze({ title: '독무에 잠긴 묘비', bark: '“어머니의 숨결이 끊어지는 독무. 숨을 쉬되 흩어지지 말라. (정원 묘비)”' }),
        boss: Object.freeze({ intro: '썩은 수액을 머금은 정원의 수호자가 독무 중심에서 모습을 드러낸다.', half: '수호자가 내뿜는 짙은 독무가 정원 바닥의 빈틈을 잠식해 들어온다.', defeat: '독무가 걷히자 정원 끝이 보인다.' })
    }),
    trial_4: Object.freeze({
        npc: Object.freeze({ name: '벼림꾼 오르가', bark: '“여긴 벌써부터 숨이 막히는군. 빨리 지나가자.”', tone: 'gold' }),
        stele: Object.freeze({ title: '갈림길의 비문', bark: '“회랑은 누구도 반기지 않으나 길을 아는 것은 회랑뿐이니라. (비문)”' }),
        boss: Object.freeze({ intro: '피와 공허가 교차하는 네거리 심장부에서 미궁의 심판자가 깨어난다.', half: '십자 회랑의 네 벽면에서 핏빛 칼날과 공허의 파동이 동시에 교차한다.', defeat: '네 갈래 길이 한눈에 들어온다.' })
    }),
    trial_5: Object.freeze({
        npc: Object.freeze({ name: '관측자의 그림자, 베일라', bark: '“손이 얼었네요. 잠깐 쉬었다 가세요.”', tone: 'cyan' }),
        stele: Object.freeze({ title: '백야의 기록', bark: '“차디찬 땅에서 피어난 꽃을 찾으라. 그것이 참된 순환이니. (백야 기록)”' }),
        boss: Object.freeze({ intro: '모든 수액과 재생이 얼어붙은 백야의 중심에서 혹한의 수호자가 깨어난다.', half: '혹한의 파동이 회랑의 숨통을 조이며 낙과의 마지막 한계를 시험한다.', defeat: '얼음 밑에서 물 흐르는 소리가 난다.' })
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
        narration: Object.freeze(['무너진 모루터 안쪽에 사투를 버텨낸 무구들의 전시대가 세워집니다.', '이가 나간 검날마다 당신이 헤쳐 온 전장의 흔적이 깊게 새겨져 있습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“좋은 물건이네. 자네 손엔 안 맞나?”'
    }),
    support: Object.freeze({
        narration: Object.freeze(['지주근 바닥에서 건져 올린 룬의 파편들이 주력 기술의 맥동에 공명하기 시작합니다.', '하나의 칼끝에 여러 갈래의 결을 덧대어 위력을 증폭시킬 수 있습니다.']),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“룬 하나만 더 얹어 보게. 아까처럼 휘둘러 보고.”'
    }),
    gemForge: Object.freeze({
        narration: Object.freeze(['군주의 핵과 창공의 정수가 룬의 중심부에 뜨거운 압력을 불어넣습니다.', '불길 속에서 제련된 룬이 이전보다 훨씬 날카로운 기운을 내뿜습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“그 룬, 이쪽에 좀 대 봐. 금이 갔나 보게.”'
    }),
    engraving: Object.freeze({
        narration: Object.freeze(['룬의 표면에 미세한 홈을 파고 금기된 문양을 새겨 넣습니다.', '각인이 완성되자 기술이 뻗어 나가는 궤적 자체가 달라집니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“표면에 새긴 각인 한 줄이 칼날이 나아갈 방향을 통째로 바꾸지.”'
    }),
    gemAwakening: Object.freeze({
        narration: Object.freeze(['스무 번의 성장을 마친 룬이 각성 잔향을 삼키며 한계를 넘어섭니다.', '완전히 깨어난 기술에서 이전과는 차원이 다른 서슬이 피어오릅니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“보세요. 안쪽부터 빛이 나요.”'
    }),
    codex: Object.freeze({
        narration: Object.freeze(['한 번 손에 넣었던 전설적인 유물의 형상과 기운이 도감에 영구히 기록됩니다.', '차곡차곡 쌓인 유물의 기억이 당신의 무장을 보이지 않는 곳에서 지탱합니다.']),
        speaker: '접목사 베른',
        quote: '“손에서 떠난 유물이라도 그 안에 깃든 기운은 나이테에 길이 남는다.”'
    }),
    journal: Object.freeze({
        narration: Object.freeze(['우물 바닥부터 수관 끝까지 흩어진 서판과 판결문이 하나의 기록철로 묶입니다.', '기록을 모으면 능력치가 오릅니다.']),
        speaker: '접목사 베른',
        quote: '“기억날 때 적어 두시오. 나중엔 얼굴부터 잊게 되더군.”'
    }),
    stump: Object.freeze({
        narration: Object.freeze(['작은 그루터기 함을 열었습니다. 뚜껑 안쪽에 나이테가 보입니다.', '함에 씨앗을 심으면 전투를 거치며 꽃, 열매, 덩굴, 뿌리 중 하나로 자랍니다.']),
        speaker: '접목사 베른',
        quote: '“처음엔 한 칸이면 되오. 뭘 심어 보겠소?”'
    }),
    records: Object.freeze({
        narration: Object.freeze(['지금까지의 처치 수와 도달 깊이가 그루터기 나이테 위에 또렷이 기록됩니다.', '지나온 궤적과 지금의 궤적을 비교하며 다음 등반의 보폭을 가늠합니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“지난번보다 빨리 오셨네요.”'
    }),
    loopTree: Object.freeze({
        narration: Object.freeze(['지나온 길을 기억하며 루프 패시브를 익힙니다.', '시간이 처음으로 돌아가도 익힌 힘은 남습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“우물로 돌아가도 여기에 새긴 건 지워지지 않아요.”'
    }),
    trials: Object.freeze({
        narration: Object.freeze(['세계수 아래 다섯 회랑으로 통하는 석문이 열립니다.', '첫 시련을 넘으면 낙과의 껍질에 전직의 각인이 새겨집니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“껍질을 찢고 나온 다음에야 어떤 싹이었는지 알 수 있지.”'
    }),
    battleTrials: Object.freeze({
        narration: Object.freeze(['회랑의 문이 열립니다.', '함정 사이를 지나 수호자를 넘을 때마다 각인이 하나씩 깨어납니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“함정 너머에 수호자가 있다. 발부터 잘 디뎌.”'
    }),
    fossil: Object.freeze({
        narration: Object.freeze(['뿌리 아래 고대 미궁에서 캐낸 화석이 모루 위에 오릅니다.', '태고에 굳어버린 생명의 결정이 장비에 원하는 방향의 힘을 불어넣습니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“원하는 성질이 있으면 화석부터 골라 와.”'
    }),
    fossilRestore: Object.freeze({
        narration: Object.freeze(['미궁 깊은 층에서 건져 올린 원시 화석의 흙껍질을 벗겨내고 본래의 결을 복원합니다.', '정제된 고대 화석은 일반 제작으로는 닿을 수 없는 깊은 옵션을 깨웁니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“겉만 조금 벗겨 봐. 속은 아직 쓸 만해.”'
    }),
    advancedSpores: Object.freeze({
        narration: Object.freeze(['부패와 균열, 혼돈의 기운을 머금은 식물을 다루는 고급 수확 제작이 해금됩니다.', '위험한 독성 수확물을 덧입혀 장비의 공격성을 극한까지 끌어올립니다.']),
        speaker: '배교자 이벨',
        quote: '“독이 강할수록 약도 독해지는 법이지. 손에 닿지 않게 조심해서 다뤄.”'
    }),
    labyrinth: Object.freeze({
        narration: Object.freeze(['고대 미궁의 첫 석문이 열립니다.', '회랑 안에서 화석과 봉인편린을 찾을 수 있습니다.']),
        speaker: '접목사 베른',
        quote: '“미궁에서는 갈림길마다 지나온 길을 확인하시오.”'
    }),
    jewel: Object.freeze({
        narration: Object.freeze(['공허의 끌로 장비에 홈을 파고 주얼을 끼울 수 있습니다.', '작은 보석 하나가 장비 전체의 성질을 날카롭게 조율합니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“주얼부터 골라. 거기에 맞춰 홈을 파지.”'
    }),
    talisman: Object.freeze({
        narration: Object.freeze(['고대 미궁의 봉인편린으로 부적을 깨울 수 있습니다.', '부적은 그루터기 함에 보관합니다.']),
        speaker: '배교자 이벨',
        quote: '“작은 부적도 꽤 든든해.”'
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
        quote: '“한쪽은 닳았고 한쪽은 새것이군. 둘 다 올려 봐.”'
    }),
    colony: Object.freeze({
        narration: Object.freeze(['죽은 뿌리 껍질을 파먹던 갑충 군락이 방벽을 넘어 끝없이 범람하기 시작합니다.', '밀려오는 파동을 막아내고 군락 수호판에 꺾이지 않는 방어의 각인을 세웁니다.']),
        speaker: '뿌리끝의 드루이드, 하켄',
        quote: '“죽은 껍질을 탐하는 벌레 떼다. 한 걸음도 방벽 안으로 들이지 마라.”'
    }),
    sky: Object.freeze({
        narration: Object.freeze(['창공의 탑 입구에서 저 멀리까지 층계가 이어집니다.', '층계를 따라 오르며 창공의 정수를 모읍니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“탑의 끝에서 엘라하가 지키는 경계를 보게 될 겁니다.”'
    }),
    cube: Object.freeze({
        narration: Object.freeze(['지하계 깊은 층의 적들에게서 고대 동력원인 코어가 떨어지기 시작합니다.', '장비의 심장부에 코어를 장착해 전투 방식의 중심축을 세웁니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“지하계 깊은 곳에서 건진 동력 핵이다. 네 무구의 심장에 끼워 넣어라.”'
    }),
    talent: Object.freeze({
        narration: Object.freeze(['혹한의 미궁으로 가는 길이 열렸습니다.', '시련을 마치면 재능을 개화할 수 있습니다.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“어떤 꽃이 필지 저도 궁금하네요.”'
    }),
    chaosRealm: Object.freeze({
        narration: Object.freeze(['어머니 나무가 뿌리내리기 전부터 있던 땅, 혼돈계가 열립니다.', '천문도의 태양과 달을 따라 시간을 돌린 나무꾼을 찾아가세요.']),
        speaker: '관측자의 그림자, 베일라',
        quote: '“저도 당신도, 우물로 돌아간 날을 기억하죠. 그분도 그래요.”'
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
        quote: '“조금만 더 기다리시오. 방금 찌가 움직였소.”'
    }),
    duel: Object.freeze({
        narration: Object.freeze(['다른 이들이 세계수를 오르며 남긴 전투 기록이 결투장에 펼쳐집니다.', '같은 길을 다르게 헤쳐 온 상대와 겨룹니다.']),
        speaker: '벼림꾼 오르가',
        quote: '“다른 이가 같은 고비를 어떻게 넘겼는지 잘 봐 둬.”'
    }),
    beyond: Object.freeze({
        narration: Object.freeze(['아홉 삽목이 당신보다 먼저 빚은 낙과들이 눈을 뜹니다.', '버려진 제2호부터 제6호, 그리고 완성작 제7호가 당신과 겨룹니다.']),
        speaker: '제7호 낙과, 완성작',
        quote: '“너보다 먼저 완성된 건 나다.”'
    }),
    default: Object.freeze({
        narration: Object.freeze(['어린 나무들에게 생명을 물려주기도 전에 어머니 나무가 불탔습니다.', '시간이 처음으로 돌아갑니다. 이 순환을 끝낼 방법을 찾으세요.']),
        speaker: '규율의 목소리',
        quote: '“너는 지나온 길을 기억할 거다.”'
    })
});

// The boss lines of the endgame fights, spoken like an act boss's (key: zone id; an atlas map's apex boss by its
// atlasStages id).
const woodsmanLines = Object.freeze({
        caption: '나무꾼의 인정',
        intro: '“여기까지 왔구나. 이번에도 우물로 돌아갈 셈이냐?”',
        half: '“허, 도끼자루에까지 옮겨붙었구나.”',
        defeat: '“도끼는 거두마. 네가 기른 숲도 한번 보고 싶구나.”'
    });

const STORY_ENDGAME_ENCOUNTERS = Object.freeze({
    apex_gardener: Object.freeze({
        half: '“어디까지 잘라야 하는 거냐!”'
    }),
    apex_archbishop: Object.freeze({
        intro: '괴브니우가 제단에서 잉걸 하나를 집어 든다.',
        half: '“시간이 돌아가도 그 불씨는 안 꺼지더냐?”',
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
        defeat: '“너 하나만 기억하는 줄 알았느냐?”'
    }),
    pinnacle_sky: Object.freeze({
        intro: '탑의 계단 끝에 엘라하가 서 있다.',
        half: '칼끝에 번개가 내리친다.',
        defeat: '엘라하가 검을 거둔다. 탑 안에 하늘이 보인다.'
    }),
    cosmos_astra: Object.freeze({
        intro: '은빛 차륜 안에 아리안로드가 선다.',
        half: '차륜이 기울자 별들이 한쪽으로 쏠린다.',
        defeat: '“그 불에 내 그림자를 입혔다. 네가 기억하는 까닭이지.”'
    }),
    woodsman: woodsmanLines,
    rival_overheat: Object.freeze({
        intro: '“가까이 와. 네 안에서도 이만큼 뜨거운 게 뛰니?”',
        defeat: '“한 번만이라도 식혀 주지 그랬어.”'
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
        defeat: '“나도 한 번쯤은 네 손에 닿고 싶었어.”'
    }),
    rival_backedge: Object.freeze({
        intro: '「수액이 줄기를 거슬러 흐른다.」',
        defeat: '「거슬러 오르던 수액이 멎는다.」'
    }),
    rival_masterwork: Object.freeze({
        intro: '“그 어린 나무들이 너보다 먼저 빚은 게 나다.”',
        half: '“완성작이라 불린 건 나였는데.”',
        defeat: '「제7호 낙과가 쓰러진다.」'
    }),
    outside_chaos_woodsman: Object.freeze({
        caption: '혼돈 밖의 나무꾼',
        intro: '“누가 시간을 돌렸느냐고? 나다. 그 불 좀 보자꾸나.”',
        half: '“제법인데. 한 번 더 해 봐라.”',
        defeat: '“다음엔 내가 사는 곳으로 오너라.”'
    }),
    observer_unfinished: Object.freeze({
        caption: '경계의 시험',
        intro: '“그 앞은 제가 지켜요. 지나가 보시겠어요?”',
        defeat: '「베일라가 물러난다.」'
    }),
    pinnacle_observer: Object.freeze({
        caption: '관측의 끝',
        intro: '“우물에서 여기까지 오셨네요. 마지막은 제 차례예요.”',
        half: '“눈을 피하시면 안 돼요.”',
        defeat: '“이제 보이세요? 어머니 나무의 첫 뿌리예요.”'
    })
});

// The loop transition cinematic (js/loop-cinematic-ui.js): voice is the voice over the abyss on the first loop (four lines in order,
// speaker shown as the subtitle tag), unlock the one line over the unlock step (speaker: a STORY_NPCS id, its portrait and name).
const STORY_LOOP_CINEMATIC = Object.freeze({
    voice: Object.freeze({
        speaker: '어둠 너머의 목소리',
        lines: Object.freeze(['“나무가 너무 일찍 타 버렸구나.”', '“어린 나무들이 아직 생명을 받지 못했다.”', '“시간을 처음으로 돌리마.”', '“네가 품은 불은 지나온 길을 기억할 게다.”'])
    }),
    unlock: Object.freeze({
        speaker: 'veila',
        line: '“제 목소리, 기억나세요? 저도 당신을 기억해요.”'
    })
});

export { SUPPLIED_STORY_SCENES, STORY_BRIDGE_SCENES, STORY_JOURNAL_SCENES, STORY_QUOTE_PLACEMENT, STORY_SCENE_QUOTES, STORY_CLASS_ORIGINS, STORY_NPCS, STORY_ACT_ENCOUNTERS, STORY_TRIAL_ENCOUNTERS, STORY_LOOP_MILESTONES, STORY_ENDGAME_ENCOUNTERS, STORY_LOOP_CINEMATIC };
