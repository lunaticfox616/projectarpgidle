import { uniqueIncidents } from '../data/unique-incidents.mjs';
import { openUniqueGroup } from './unique-formation.mjs';
import { encounterProfiles, encounterEffects, encounterRewards } from '../data/encounter-profiles.mjs';
import { applyEncounterTraits } from './encounter-traits.mjs';
import { createSeededRng, hashSeed } from './numbers.mjs';

// The three indices are part of the save format. Append new combinations without reordering them.
const bases = [
    { id:'currency', name:'재화', info:'기본 제작 재화 추가', money:2, color:'#ffc960' },
    { id:'gear', name:'장비', info:'장비 수량 +65%', gear:.65, color:'#75dce1' },
    { id:'treasure', name:'보물', info:'장비 희귀도 +45%', quality:.45, color:'#d8abff' }
];
const prefixes = [
    { chance:.64, name:'흉포한', info:'적 피해 +18%', damage:1.18, effect:'fury' },
    { chance:.56, name:'철갑의', info:'적 생명력 +24%', life:1.24, effect:'armor' },
    { chance:.52, name:'몰아치는', info:'적 공격 속도 +20%', haste:1.2, effect:'rush' },
    { chance:.16, name:'군림하는', info:'선봉 생명력 +55%, 피해 +24%', effect:'captain' }
];
const suffixes = [
    { chance:.54, name:'번영', info:'기본 재화 추가 확률 증가', money:1 },
    { chance:.36, name:'무장', info:'장비 수량 +35%', gear:.35 },
    { chance:.46, name:'광채', info:'장비 희귀도 +25%', quality:.25 },
    { chance:.60, name:'수확', info:'재화 소폭 추가, 장비 수량 +15%, 희귀도 +10%', money:.5, gear:.15, quality:.1 }
];

function spoils(base,suffix) {
    const bonus=suffix || {};
    return {base,suffix,
        money:(base.money || 0) + (bonus.money || 0),
        gear:(base.gear || 0) + (bonus.gear || 0),
        quality:(base.quality || 0) + (bonus.quality || 0)};
}

const rolls = /* @__PURE__ */ bases.flatMap(base => prefixes.flatMap(prefix => suffixes.map(suffix => ({
    ...spoils(base,suffix),prefix
}))));

// 0..47 are old rolls. Each new profile owns three 48-slot blocks, one per aspect and one unique.
const profiles = /* @__PURE__ */ (() => new Map(Object.entries(encounterProfiles).map(([kind,p]) => [p.id,{...p,kind}])))();
const variants = new Map();

// Old indices are unchanged. Each bank spans 256 whole profiles, so %48 still
// gives the original base and reward. Bits 1 and 2 mean missing prefix / suffix.
const bank = 36864; // 256 profiles × 3 blocks × 48 rolls

// Only the presence bits change. The original candidate slot also selects the
// formation and guardian skill, even when its prefix is absent.
function affixOffset(seed,key,prefix,suffix) {
    const random=createSeededRng('affixes/'+key+'/'+seed);
    return bank*((random()<prefix.chance ? 0 : 1)+(random()<suffix.chance ? 0 : 2));
}

export function encounterSeed(seed, key, kind = key.split('/')[0]) {
    const hash = hashSeed('encounter-v1/' + seed + '/' + key);
    const old = ((hash ^ hash >>> 16) >>> 0) % rolls.length;
    if (!Object.hasOwn(encounterProfiles,kind)) {
        const {prefix,suffix}=rolls[old];
        return old+affixOffset(seed,key,prefix,suffix);
    }
    const profile=encounterProfiles[kind];
    const pick = (hashSeed('aspect/' + key + '/' + seed) >>> 0) % 1000;
    const slot = !profile.hunt && pick < 30 ? 2 : pick % 2;
    const block = (1+(profile.id-1)*3+slot)*48;
    if (slot===2) return block;
    const prefix = encounterEffects[profile.effects[slot]];
    const suffix = encounterRewards[profile.rewards[old%2]];
    return block + old + affixOffset(seed,key,prefix,suffix);
}

// Keep the original encounter index unless a specific star or the crown improves it.
export function expeditionSeed(seed,type,stars,crown=null) {
    const original=encounterSeed(seed,type);
    if (original%bank<48) return original;
    const block=Math.floor(original%bank/48), slot=(block-1)%3;
    if (slot===2) return original;
    if (type==='convergence' && !crown) return original;
    if (rareAspect(seed,type,stars,crown)) return (block-slot+2)*48;
    return crown || !stars ? original : focusSeed(original,seed,type,stars);
}

function rareAspect(seed,type,stars,crown) {
    const chance=crown ? 120 : stars?.rareRoots ? 60 : 0;
    return chance && (hashSeed('aspect/'+type+'/'+seed)>>>0)%1000<chance;
}

function focusSeed(original,seed,type,stars) {
    const base=stars.forgeFocus?1:stars.cacheFocus?2:stars.sapFocus?0:null;
    if (base===null || (hashSeed('focus/'+type+'/'+seed)>>>0)%1000>=500) return original;
    return original-original%48+base*16+original%16;
}

// Each discovery belongs to one run with immutable map UID and stars. Discard the cached pair with its site.
const blooms=new WeakMap();
export function doubleBloom(run,site) {
    if (!site?.graft || !site.type) return false;
    if (blooms.has(site)) return blooms.get(site);
    const unique=id=>encounterRoll({encounterRoll:expeditionSeed(run.map.uid,id,run.stars)})?.unique;
    const paired=!!(unique(site.type) && unique(site.graft));
    blooms.set(site,paired);
    return paired;
}

export function passageName(run,site,base) {
    if (site?.crown) return '검은 대관식';
    return doubleBloom(run,site) ? '겹꽃이 핀 밤' : base;
}

export function encounterRoll(source) {
    const index = source?.encounterRoll;
    if (!Number.isSafeInteger(index) || index < 0 || index>=4*bank) return;
    const raw=index%bank, missing=Math.floor(index/bank);
    if (raw<48) return legacyRoll(raw,missing);
    const block = Math.floor(raw/48)-1, slot=block%3;
    const profile = profiles.get(1+Math.floor(block/3));
    if (!validProfile(source,profile,slot,raw,missing)) return;
    if (!variants.has(index)) variants.set(index,buildVariant(profile,slot,raw%48,missing));
    return variants.get(index);
}

function validProfile(source,profile,slot,raw,missing) {
    if (!profile) return false;
    if (source.kind!==undefined && source.kind!==(profile.hunt || profile.kind)) return false;
    return slot!==2 || (!profile.hunt && missing===0 && raw%48===0);
}

function legacyRoll(raw,missing) {
    const roll=rolls[raw];
    if(!missing)return roll;
    const prefix=missing&1 ? undefined : roll.prefix;
    const suffix=missing&2 ? undefined : roll.suffix;
    return {...spoils(roll.base,suffix),prefix};
}

// Missing on old hunts. Atlas Sky and the planted branch hunt share a short key.
export function storyRoll(hunt) {
    if (!hunt || hunt.unique) return;
    const roll=encounterRoll(hunt);
    if (roll?.profile?.hunt===hunt.kind) return roll;
}

function buildVariant(profile,slot,old,missing) {
    const unique = slot===2;
    if(unique) return {profile,slot,unique,name:profile.names[slot],effects:[],special:uniqueIncidents[profile.kind],
        base:{name:'고유',color:'#ffae54'},money:0,gear:0,quality:0};
    const effects = missing&1 ? [] : [profile.effects[slot]];
    const base = rolls[old].base;
    const suffix = missing&2 ? undefined : encounterRewards[profile.rewards[old%2]];
    return {profile, slot, unique, effects, ...spoils(base,suffix), name:effects.length ? profile.names[slot] : ''};
}

export function encounterTitle(roll,title,t) {
    if (!roll) return title;
    if (roll.unique) return t(roll.name)+' ['+t('고유')+' / '+title+']';
    const prefix=roll.name || roll.prefix?.name;
    const reward=t(roll.base.name)+(roll.suffix ? ' / '+t(roll.suffix.name) : '');
    return (prefix ? t(prefix)+' ' : '')+title+' ['+reward+']';
}

export function uniqueSpoilText(roll,t,extra='') {
    if(!roll?.special)return '';
    if(!roll.special.slots)return extra;
    const items=roll.special.slots.map(slot=>slot==='방패'?t('완갑'):t(slot));
    const text=items.length===2 && items[0]===items[1]?items[0]+' ×2':items.join(' / ');
    return t('희귀 이상')+' '+text;
}

export function encounterTip(roll,t,extra='') {
    if (!roll) return '';
    if (!roll.profile) return [roll.base,roll.prefix,roll.suffix].filter(Boolean).map(part => t(part.name)+'  '+t(part.info)).join('\n');
    if(roll.unique) {
        const loot=uniqueSpoilText(roll,t,extra);
        return [t('고유 사건')+'  '+t(roll.name),t(roll.special.rule),loot && t('추가 전리품')+'  '+loot].filter(Boolean).join('\n');
    }
    const lines=roll.effects.map(key=>t(roll.name)+'  '+t(encounterEffects[key].info));
    lines.push(t('재화 +{m}, 장비 수량 +{q}%, 희귀도 +{r}%',{
        m:Number(roll.money.toFixed(2)),q:Math.round(100*roll.gear),r:Math.round(100*roll.quality)
    }));
    return lines.join('\n');
}

// Applied once at enemy creation. Live enemies are restored with their existing life and timers.
export function rollEncounterGroup(group,roll,stage=null) {
    group.forEach((enemy,index)=>rollEncounterEnemy(enemy,roll,index,group));
    if(roll?.unique && group.length)openUniqueGroup(group,roll.profile.kind,stage);
}

export function rollEncounterEnemy(enemy, roll, index, group=[enemy]) {
    if (!roll) return enemy;
    if (roll.effects) {
        applyEncounterTraits(enemy,roll,index,group);
        return rollLoot(enemy,roll,index);
    }
    return legacyEnemy(enemy,roll,index);
}

function legacyEnemy(enemy,roll,index) {
    if (!roll.prefix) return rollLoot(enemy,roll,index);
    const risk = roll.prefix, captain = risk.effect === 'captain' && index === 0;
    const life = captain ? 1.55 : risk.life || 1;
    enemy.maxHp = Math.ceil(enemy.maxHp * life);
    enemy.hp = Math.ceil(enemy.hp * life);
    enemy.damageMul = (enemy.damageMul || 1) * (captain ? 1.24 : risk.damage || 1);
    enemy.attackSpeedVar = (enemy.attackSpeedVar || 1) * (risk.haste || 1);
    return rollLoot(enemy,roll,index);
}

function rollLoot(enemy,roll,index) {
    if (!index && !enemy.encounterSparks) enemy.encounterSparks=roll.base.color;
    enemy.equipmentDropMul = (enemy.equipmentDropMul || 1) * (1 + roll.gear);
    enemy.lootRarityMul = (enemy.lootRarityMul || 1) * (1 + roll.quality);
    return enemy;
}
