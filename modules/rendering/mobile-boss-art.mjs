// scripts/import-mobile-bosses.ps1에서 생성. 원본 회전 이미지와 동작의 공통 픽셀 범위 및 발 기준점.
const hiveQueenArt = Object.freeze({
    archiveId: 'hive-queen', version: 'pixellab-hive-queen-20261206', frontFacing: true,
    w: 264, h: 264, feet: [132, 258], width: 250, height: 238,
    clips: {
        stand: { cols: 1, frames: 1 }, idle: { cols: 4, frames: 8 },
        attack: { cols: 4, frames: 8, impactFrame: 3 }, spell_cast: { cols: 4, frames: 8, impactFrame: 5 },
        death: { cols: 4, frames: 8 }
    }
});

export const MOBILE_HIVE_BOSS_ART = Object.freeze({ 'hive-queen': hiveQueenArt, 'league_hive-stage2': hiveQueenArt });

export const MOBILE_BOSS_ART = Object.freeze({
    "bossAct1": {"archiveId":"Act_1","act":1,"w":63,"h":64,"feet":[32,64],"width":60,"height":61,"clips":{"stand":{"cols":1,"frames":1},"idle":{"cols":4,"frames":9},"death":{"cols":4,"frames":9},"spell_casting":{"cols":4,"frames":9},"attack":{"cols":4,"frames":9},"walk":{"cols":4,"frames":9}}},
    "bossAct10_2": {"archiveId":"Act_10","act":10,"w":209,"h":242,"feet":[107,242],"width":198,"height":236,"clips":{"stand":{"cols":1,"frames":1},"attack":{"cols":4,"frames":9},"death":{"cols":4,"frames":9},"spell_cast":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9}}},
    "bossAct2": {"archiveId":"Act_2","act":2,"w":79,"h":67,"feet":[36,67],"width":55,"height":62,"clips":{"stand":{"cols":1,"frames":1},"spell_casting":{"cols":4,"frames":9},"attack":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"death":{"cols":4,"frames":9}}},
    "bossAct3": {"archiveId":"Act_3","act":3,"w":72,"h":74,"feet":[39,70],"width":59,"height":62,"clips":{"stand":{"cols":1,"frames":1},"spell_casting":{"cols":4,"frames":9},"death":{"cols":4,"frames":9},"attack":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9}}},
    "bossAct4_1": {"archiveId":"Act_4-1","act":4,"w":90,"h":67,"feet":[49,66],"width":51,"height":55,"clips":{"stand":{"cols":1,"frames":1},"spell_casting":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"walk":{"cols":4,"frames":9},"death":{"cols":4,"frames":9},"attack_2":{"cols":4,"frames":8}}},
    "bossAct4_2": {"archiveId":"Act_4-2","act":4,"w":91,"h":66,"feet":[44,64],"width":62,"height":53,"clips":{"stand":{"cols":1,"frames":1},"walk":{"cols":4,"frames":9},"death":{"cols":4,"frames":8},"attack":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"spell_casting":{"cols":4,"frames":16}}},
    "bossAct5": {"archiveId":"Act_5","act":5,"w":183,"h":156,"feet":[93,154],"width":178,"height":151,"clips":{"stand":{"cols":1,"frames":1},"spell_casting":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"death":{"cols":4,"frames":9},"attack":{"cols":4,"frames":9}}},
    "bossAct6": {"archiveId":"Act_6","act":6,"w":165,"h":117,"feet":[89,114],"width":83,"height":113,"clips":{"stand":{"cols":1,"frames":1},"attack":{"cols":4,"frames":9},"spell_casting_1":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"spell_casting_2":{"cols":4,"frames":9},"death":{"cols":4,"frames":8}}},
    "bossAct7": {"archiveId":"Act_7","act":7,"w":180,"h":125,"feet":[95,122],"width":116,"height":115,"clips":{"stand":{"cols":1,"frames":1},"attack":{"cols":4,"frames":9},"walk":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"death":{"cols":4,"frames":8},"spell_casting":{"cols":4,"frames":8}}},
    "bossAct8_1": {"archiveId":"Act_8-1","act":8,"w":200,"h":102,"feet":[91,92],"width":62,"height":81,"clips":{"stand":{"cols":1,"frames":1},"attack_2":{"cols":4,"frames":9},"attack_1":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"death":{"cols":4,"frames":8}}},
    "bossAct8_2": {"archiveId":"Act_8-2","act":8,"w":121,"h":97,"feet":[61,90],"width":64,"height":83,"clips":{"stand":{"cols":1,"frames":1},"death":{"cols":4,"frames":8},"walk":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9},"attack":{"cols":4,"frames":8},"spell_casting":{"cols":4,"frames":8}}},
    "bossAct8_3": {"archiveId":"Act_8-3","act":8,"w":133,"h":186,"feet":[64,135],"width":86,"height":93,"clips":{"stand":{"cols":1,"frames":1},"spell_casting_1":{"cols":4,"frames":8},"idle_2":{"cols":4,"frames":9},"death":{"cols":4,"frames":8},"spell_casting_2":{"cols":4,"frames":9},"idle_1":{"cols":4,"frames":9}}},
    "bossAct9": {"archiveId":"Act_9","act":9,"w":253,"h":253,"feet":[127,252],"width":250,"height":248,"clips":{"stand":{"cols":1,"frames":1},"spell_casting":{"cols":4,"frames":9},"attack":{"cols":4,"frames":9},"death":{"cols":4,"frames":9},"spell_casting_2":{"cols":4,"frames":9},"idle":{"cols":4,"frames":9}}}
});
