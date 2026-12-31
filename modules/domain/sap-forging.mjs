import { sapBound } from '../common/season-gear.mjs';
import { exchangeLines } from './palm-forging.mjs';
import { channelRank, isArmor } from './story-channels.mjs';

const routes={flatHp:'store',armor:'return',energyShield:'shield',evasion:'evade'};
const row=(choice,details)=>({key:'sapElbow',cost:1,choice,changes:{tool:'sapElbow',...details}});

export function sapOptionsForCraft(d,item) {
    if(!isArmor(item))return {reason:'희귀 방어구를 선택하세요.'};
    const rank=channelRank(item);
    if(sapBound(item)){
        const changes={route:item.sapRoute,rank};
        return {options:[row('yield',changes)]};
    }
    if(rank)return {reason:'이미 수로가 있습니다.'};
    const options=[];
    for(const line of exchangeLines(d,item).prefix){
        const route=routes[line.mod.id];
        if(!route)continue;
        options.push(row('convert-'+line.index,{index:line.index,route,rank:Math.ceil(line.tier/7)}));
    }
    return {options,reason:'최대 생명력, 방어도, 회피, 에너지 보호막 중 고정되지 않은 일반 접두어가 필요합니다.'};
}

export function convertSap(item,c,random) {
    const sapYield=80+Math.floor(random()*21);
    if(Number.isInteger(c.index))item.stats.splice(c.index,1);
    Object.assign(item,{sapYield,sapRank:c.rank,sapRoute:c.route});
    return {sapYield};
}
