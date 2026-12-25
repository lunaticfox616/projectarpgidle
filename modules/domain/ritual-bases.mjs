import { patrons } from '../data/offerings.mjs';
import { canOffer, heardPatron } from '../common/offering.mjs';
import { ringBaseIndex, ordinaryPick, uniqueFrame, workReady } from '../common/region-work.mjs';
import { ordinaryNumber } from '../common/season-gear.mjs';
import { isBellVisitor } from '../common/boss-role.mjs';
import { offerLine } from './offerings.mjs';

// Transform a freshly generated rare only. Keep the original number of equipment rewards.
// A previous special drop, protected line or special acquisition must never be consumed.
function eligible(item) {
    return item?.rarity==='rare' && item.slot!=='허리띠' && !uniqueFrame(item) &&
        !['corrupted','influence','regionFind','fusedRelic','uniqueId','hallReplica','hiveFixed','chaosInfusion'].some(key=>item[key]);
}
const movable=line=>ordinaryPick(line) && ordinaryNumber(line) && !line.isMasterwork && !line.isStarlit;

export function votiveDrop(owner,enemy,item,random) {
    if(!isBellVisitor(enemy) || !eligible(item) || item.stats.length<4)return;
    const base=item.baseStats.findIndex(canOffer);
    if(base<0)return;
    const candidates=item.stats.filter(movable);
    const heard=patrons.filter(p=>heardPatron(owner,p));
    if(!candidates.length || !heard.length || random()>=.08)return;
    const lost=candidates[Math.floor(random()*candidates.length)];
    const {boss}=heard[Math.floor(random()*heard.length)];
    item.stats.splice(item.stats.indexOf(lost),1);
    item.corrupted=true;
    item.regionFind='votive';
    offerLine(item,{base,boss},random);
}

export function memoryDrop(owner,item,random) {
    if(!workReady(owner,'ringRoute') || !eligible(item))return;
    const base=ringBaseIndex(item);
    if(base<0 || !item.stats.some(movable) || random()>=.15)return;
    item.baseStats.splice(base,1);
    item.regionFind='remembrance';
}
