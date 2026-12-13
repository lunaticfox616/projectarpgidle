export function releaseImitation(owner,lead,pattern,now) {
    const cast=lead.storyCast;
    if (!cast) return pattern;
    delete lead.storyCast;
    const h=owner.actExploration?.storyHunt;
    if (h?.kind!=='birth' || h.lead!==lead.id || h.paid) return pattern;
    birthPulse(h,lead,now,cast);
    const form={line:'projectileCell',area:'magicCell',single:'instantTarget'};
    return {...pattern,isSpecial:false,attackElement:cast.ele,storyDelivery:form[cast.shape]};
}

function birthPulse(h,lead,now,cast) {
    const n=cast.n;
    h.echo={...cast,at:now,gx:lead.gx,gy:lead.gy};
    if (n===3 && !h.cracked) {
        const shell=lead.maxHp*0.14;
        h.barrier+=shell;
        lead.energyShield=(lead.energyShield||0)+shell;
    }
    if (n===5) h.shell={gx:lead.gx,gy:lead.gy,until:now+450};
    if (n===6) h.backAt=now+470;
    h.step++;
    if (n===2 && h.step>=3) lead.storyRest=now+1800;
    h.due=now+(n===2 ? 850-h.step*140 : 1400);
}
