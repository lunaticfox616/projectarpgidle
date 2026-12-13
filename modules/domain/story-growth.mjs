import { palmLessons, sapForks, skyPatterns } from '../data/story-materials.mjs';

export function forks(item) {
    if (item?.sapRank!==3 || !Array.isArray(item.sapForks)) return [];
    return [...new Set(item.sapForks.slice(0,2).filter(f=>sapForks.includes(f)))];
}

// A crown supplies one connection to every branch, including its neighbor on the same item.
export function forkOptions(item) {
    const taken=forks(item);
    return sapForks.filter(key=>!taken.includes(key));
}

export function rollFork(item,index,random) {
    const next=forks(item);
    const available=forkOptions(item);
    const basic=available.filter(key=>key!=='crown');
    const rare=available.includes('crown') && random()<0.06;
    next[index]=rare?'crown':basic[Math.floor(random()*basic.length)];
    return next;
}

export function branchChannels(g,item) {
    const parts=forks(item);
    for (const key of ['guard','edge','spring']) {
        const count=Number(parts.includes(key))+Number(parts.includes('crown'));
        if (count) g[key]=Math.min(2,(g[key]||0)+count);
    }
}

export function weaveLevel(item) {
    if (!skyPatterns.includes(item?.skyWeave)) return 0;
    return Number.isInteger(item.skyLevel) && item.skyLevel>=1 && item.skyLevel<=5 ? item.skyLevel : 0;
}

export function learnedPalm(item) {
    return item?.palmAwake===true && palmLessons.includes(item.palmLegacy) ? item.palmLegacy : '';
}

const schools={
    fire:['ember','rekindle','flare'], chaos:['venom','drain'], cold:['frost'], light:['arc'], phys:['cleave']
};

function teachingCast(hunt) {
    return hunt.casts.find(c=>c.main && c.taught) || hunt.casts.find(c=>c.taught);
}

export function studyWeapon(owner,hunt,weapon,choose) {
    if (!hunt.taught || !hunt.saved || !owner.craftingWorkspace) return;
    const cast=teachingCast(hunt);
    if (!cast) return;
    const school=hunt.studied || cast.ele;
    const pool=Object.hasOwn(schools,school)?schools[school]:schools.phys;
    const known=owner.craftingWorkspace.lessons??=[];
    const missing=pool.filter(id=>!known.includes(id));
    const lesson=choose(missing.length?missing:pool);
    weapon.palmAwake=true;
    weapon.palmLegacy=lesson;
    if (!known.includes(lesson)) {
        known.push(lesson);
        hunt.learned=lesson;
    }
}
