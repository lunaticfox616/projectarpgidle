// Save keys identify the encounter, independently of the affixes and reward base.
// Group counts cap all reinforcements. A brood stops spawning when its mother dies.
export const fieldPlays = {
    sealed:{
        lock:{name:'봉인함',groups:[4],hint:'열쇠지기를 쓰러뜨리면 호위의 보호막이 깨집니다.'},
        theft:{name:'도둑맞은 봉인함',groups:[3],hint:'보물을 훔친 도둑이 호위를 남기고 달아납니다.'},
        snare:{name:'덫이 깔린 봉인함',groups:[1,3],hint:'함을 열면 미끼 뒤로 매복한 궁수들이 일제히 쏩니다.'}
    },
    nest:{
        swarm:{name:'군집 알집',groups:[6],hint:'작은 유충이 한꺼번에 쏟아집니다.'},
        hosts:{name:'기생 알집',groups:[3,1,1,1],hint:'숙주가 죽은 자리에서 유충이 깨어납니다.'},
        brood:{name:'여왕의 알집',groups:[1,1,1,1],hint:'여왕을 처치하면 부화가 멈춥니다.'},
        gold:{name:'황금 알집',groups:[4],hint:'재화를 품은 벌레들이 사방으로 흩어집니다.'},
        devour:{groups:[7],hint:'어미가 죽은 새끼의 힘을 흡수합니다.'}
    },
    ambush:{
        flank:{name:'매복 흔적',groups:[4],hint:'양옆의 복병이 한꺼번에 덮칩니다.'},
        volley:{name:'매복 흔적',groups:[1,3],hint:'선봉이 시선을 끄는 동안 등 뒤에 궁수들이 나타납니다.'},
        hunt:{name:'매복 흔적',groups:[2,1,2],hint:'추격대가 이동 경로를 따라 세 차례 덮칩니다.'}
    },
    mirror:{
        shatter:{name:'잔향 거울',groups:[2,3],hint:'거울이 깨지면 쓰러진 적들이 한꺼번에 돌아옵니다.'},
        twin:{name:'쌍둥이 거울',groups:[1,4],hint:'쓰러진 적의 잔영이 양쪽에서 쌍으로 나타납니다.'},
        glass:{name:'균열 거울',groups:[3,3],hint:'먼저 쓰러뜨린 적부터 반대편에서 되살아납니다.'}
    },
    forge:{
        anvil:{name:'잿불 화로',groups:[3,1],hint:'마지막 불씨의 속성으로 수호자와 장비를 벼립니다.'},
        crucible:{name:'쌍둥이 화로',groups:[2,2],hint:'두 불씨가 저마다 다른 수호자를 벼립니다.'},
        temper:{name:'담금질 화로',groups:[1,1,1,1],hint:'불씨를 끌 때마다 마지막 수호자의 갑옷이 한 겹씩 벼려집니다.'}
    },
    bell:{
        toll:{name:'망자의 종',groups:[1,2,3],hint:'종이 울릴수록 망자들이 빠르게 몰려옵니다.'},
        vigil:{name:'장송의 종',groups:[3,2,1],hint:'무리마다 앞장선 망자가 동료를 보호합니다.'},
        peal:{name:'메아리 종',groups:[1,3,1],hint:'두 번씩 울리는 종소리에 망자가 양쪽 문에서 쏟아집니다.'}
    }
};

export const fieldChoices = {
    sealed:['lock','theft','snare'],nest:['swarm','hosts','brood','gold'],
    ambush:['flank','volley','hunt'],mirror:['shatter','twin','glass'],
    forge:['anvil','crucible','temper'],bell:['toll','vigil','peal']
};

export const forgeTemper = {
    phys:{slot:'갑옷',color:'#e6c198'},cold:{slot:'방패',color:'#8feaff'},
    fire:{slot:'무기',color:'#ff7539'},light:{slot:'장갑',color:'#ffdc50'},chaos:{slot:'반지',color:'#d58bff'}
};
