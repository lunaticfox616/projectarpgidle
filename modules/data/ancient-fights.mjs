// Each pair is a preparation and its payoff. Only the two-stage guardians force a half-life cast.
export const ancientFights = {
    apex_archbishop: { kind:'kiln', moves:['금빛 망치','잉걸 폭발','화로 쪼개기'] },
    apex_devourer: { kind:'blood', moves:['군집의 부름','혈맥 흡수','핏빛 뿔'] },
    pinnacle_underking: { kind:'eclipse', moves:['해의 낙인','검은 일식','쌍일식'], transition:2 },
    pinnacle_leviathan: { kind:'ebb', moves:['밀물','썰물','해일'], transition:2 },
    pinnacle_sky: { kind:'storm', moves:['경계의 창','벼락 잇기','천공의 뇌옥'], transition:2 },
    cosmos_astra: { kind:'moon', moves:['달의 흔적','시간 역행','두 번째 달'], transition:2 }
};
