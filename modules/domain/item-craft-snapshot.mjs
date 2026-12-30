

export function itemFlowCopyCraftResultStat(stat) {
    if (!stat) return null;
    return {
        id: stat.id || '',
        statName: stat.statName || '',
        val: stat.val,
        tier: stat.tier,
        lockedByHoney: !!stat.lockedByHoney,
        lockedByRift: !!stat.lockedByRift,
        unremovable: !!stat.unremovable,
        venomStingerBonus: !!stat.venomStingerBonus
    };
}

export function itemFlowCraftResultWardSlots(env, item) {
    return typeof env.deps.colonyWards === 'object' ? env.deps.colonyWards.beltRoll(item) : undefined;
}

function storySnapshot(item) {
    return {baseId:item.baseId,slot:item.slot,barkSide:item.barkSide,rootLine:item.rootLine,seasonSeal:item.seasonSeal,
            twinSplit:item.twinSplit,cocoonUses:item.cocoonUses,cocoonSpent:item.cocoonSpent,twistedRoll:item.twistedRoll,
            sapShield:item.sapShield,sapRoute:item.sapRoute,sapRank:item.sapRank,sapYield:item.sapYield,
            sapForks:Array.isArray(item.sapForks)?item.sapForks.slice(0,2):[],palmAwake:item.palmAwake,palmLegacy:item.palmLegacy,
            skyWeave:item.skyWeave,skyLevel:item.skyLevel,
            sapFlow:item.sapFlow,sapHeart:item.sapHeart,sapGrade:item.sapGrade,palmAction:item.palmAction,firstPalm:item.firstPalm,
            ringRelation:item.ringRelation,ringOrigin:item.ringOrigin,ringRank:item.ringRank,sownRing:item.sownRing,skyLink:item.skyLink,
            voidSocket:item.voidSocket?.open?{open:true,jewel:{ringRelation:item.voidSocket.jewel?.ringRelation}}:undefined};
}

export function itemFlowSnapshotCraftResultItem(env, item) {
    if (!item) return null;
    return {
        story: storySnapshot(item),
        name: item.name || '',
        baseName: item.baseName || '',
        rarity: item.rarity || 'normal',
        quality: Math.max(0, Math.floor(Number(item.quality) || 0)),
        corrupted: !!item.corrupted,
        sockets: env.deps.equipmentSockets.count(item),
        uniqueEffect: item.uniqueEffect || '',
        wardSlots: itemFlowCraftResultWardSlots(env, item),
        baseStats: (item.baseStats || []).map(itemFlowCopyCraftResultStat).filter(Boolean),
        stats: (item.stats || []).map(itemFlowCopyCraftResultStat).filter(Boolean),
        chaosInfusion: itemFlowCopyCraftResultStat(item.chaosInfusion),
        encroachedStat: itemFlowCopyCraftResultStat(item.encroached && item.encroached.chosen)
    };
}
