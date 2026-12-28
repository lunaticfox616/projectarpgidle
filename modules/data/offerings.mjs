// One selected implicit is replaced. Each line has a fixed value, and all six outcomes have equal weight.
// The first value is also what the normal base-quality and mirror calculations multiply.
/** @type {Array<{boss:string,name:string,tributeBase?:string,gifts:Array<[string,number,string,string?]>}>} */
export const patrons = [
    {boss:'apex_archbishop',name:'괴브니우',gifts:[
        ['brand',.1,'기본 스킬 적중 시 점화 {n}초분 추가 피해'],
        ['bellows',.4,'막으면 주변 2칸 적의 점화 {n}초 연장'],
        ['cinder',12,'불붙은 적에게 치명타 시 적중 피해의 {n}%를 화염으로 추가'],
        ['kiln',1,'화염 스킬룬 레벨 +{n}', 'fireGemLevel'],
        ['incense',18,'점화 확률 +{n}%', 'igniteChance'],
        ['temper',26,'점화 지속시간 +{n}%', 'igniteDurationPct']
    ]},
    {boss:'apex_devourer',name:'케르눈노스',gifts:[
        ['blood',30,'초과 흡혈의 {n}%를 다음 주요 스킬 첫 적중에 물리 피해로 추가'],
        ['mourning',12,'소환수 사망 시 소환수 최대 생명력의 {n}%를 주변 2칸에 물리 피해로 줌'],
        ['herd',3,'살아 있는 소환수마다 기본 스킬 적중 피해의 {n}%를 추가'],
        ['brood',1,'소환 스킬룬 레벨 +{n}','summonGemLevel'],
        ['bark',30,'소환수 최대 생명력 +{n}%','summonHpPct'],
        ['sap',.7,'생명력 흡혈 +{n}%','leech']
    ]},
    {boss:'pinnacle_underking',name:'벨라-루',tributeBase:'judgment_signet',gifts:[
        ['pyre',60,'처치한 적의 남은 점화 피해 {n}%를 주변 2칸에 줌'],
        ['overflow',25,'주요 스킬 초과 타격 피해의 {n}%를 다음 기본 스킬 첫 적중에 추가'],
        ['daybreak',14,'생명력이 가득 찬 적에게 적중 피해의 {n}%를 화염으로 추가'],
        ['zenith',5,'두 배 피해 확률 +{n}%','doubleDamageChance'],
        ['hammer',1,'강타 스킬룬 레벨 +{n}','slamGemLevel'],
        ['forge',8,'피해의 {n}%를 화염 피해로 추가','addedFireDamagePct']
    ]},
    {boss:'pinnacle_leviathan',name:'비포르네우스',tributeBase:'abyss_wisdom_amulet',gifts:[
        ['tide',20,'중독 만료 시 해당 중독이 준 피해의 {n}%를 다시 입힘'],
        ['venom',2,'처치 시 가장 강한 중독 {n}개를 가까운 적에게 옮김'],
        ['depth',12,'중독과 출혈이 함께 걸린 적에게 적중 피해의 {n}%를 카오스로 추가'],
        ['undertow',1,'지속 피해 스킬룬 레벨 +{n}','dotGemLevel'],
        ['pressure',17,'상태 이상 피해 +{n}%','ailmentDamagePct'],
        ['abyss',18,'카오스 저항 +{n}%','resChaos']
    ]},
    {boss:'pinnacle_sky',name:'엘라하',tributeBase:'tempest_amulet',gifts:[
        ['departure',35,'이동 스킬 후 다음 주요 스킬의 타격을 출발점에서 {n}% 위력으로 재현'],
        ['flight',30,'적 둘 이상을 관통한 투사체가 마지막 대상에게 피해의 {n}%를 한 번 더 입힘'],
        ['horizon',10,'4칸 이상 떨어진 적에게 적중 피해의 {n}%를 번개로 추가'],
        ['falcon',1,'투사체 스킬룬 레벨 +{n}','projectileGemLevel'],
        ['chain',1,'투사체 연쇄 +{n}','projectileChain'],
        ['breeze',16,'이동 속도 +{n}%','move']
    ]},
    {boss:'cosmos_astra',name:'아리안로드',tributeBase:'eclipse_ring',gifts:[
        ['reprise',45,'주요 스킬 세 번마다 첫 스킬의 타격을 {n}% 위력으로 재현'],
        ['tock',.8,'기본 스킬 여섯 번마다 이동 스킬 대기시간 {n}초 단축'],
        ['eclipse',20,'다른 속성으로 연달아 적중 시 이전 적중 피해의 {n}%를 냉기로 추가'],
        ['star',1,'주문 스킬룬 레벨 +{n}','spellGemLevel'],
        ['orbit',14,'이동 스킬 재사용 대기시간 회복 속도 +{n}%','mobilityCooldownRecovery'],
        ['moon',12,'에너지 보호막 재충전 지연 {n}% 감소','energyShieldRechargeFaster']
    ]}
];
export const blessings = /* @__PURE__ */ (()=>new Map(patrons.flatMap(p=>p.gifts.map(([key,value,text,stat])=>
    ['sacred_'+key,{key,value,text,stat,name:p.name}]))))();
