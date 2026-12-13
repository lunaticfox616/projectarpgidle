import { incidentPrize, prizeRegistered } from '../common/incident-prize.mjs';
import { repeatPrizeChance } from '../data/incident-prizes.mjs';

function isPerfectPrize(zone,roll) {
    return zone?.pocket===roll.profile.kind && !!(zone.crown || zone.bloom);
}

function perfectPrize(item) {
    for(const stat of item.stats) {
        if(Number.isFinite(stat.valMax) && stat.valMax>stat.val) stat.val=stat.valMax;
    }
}

// Called inside the same receipt as the normal payout. Only pickup, never generation, registers a find.
export function grantIncidentPrize(deps,owner,roll,enemy,zone) {
    const prize=incidentPrize(roll);
    if(!prize)return;
    const crowned=isPerfectPrize(zone,roll);
    const protectedDrop=crowned || !prizeRegistered(owner,prize);
    if(!protectedDrop && Math.random()>=repeatPrizeChance)return;
    const item=deps.generateUniqueItem(prize.tier,prize.slot,prize.name,zone);
    if(item?.name!==prize.name)throw Error('Missing unique incident prize: '+roll.profile.kind);
    deps.levelProgression.stampItem(item,deps.levelProgression.itemLevel(zone,enemy));
    if(crowned) perfectPrize(item);
    deps.keepEquipmentDrop(enemy,item,{guaranteedKeep:protectedDrop});
}
