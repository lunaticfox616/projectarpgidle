// A dying wave passes one element to the next leader. No extra attacks, timers or reward rolls.
const echoElements={bleed:'phys',ignite:'fire',poison:'chaos',freeze:'cold',chill:'cold',shock:'light'};
const echoColors={phys:'#f0b477',fire:'#fc7846',light:'#b6acff',cold:'#73def8',chaos:'#c77dff'};

export function waveElement(enemy) {
    const hit=enemy.defeatCause || enemy.lastHitElement;
    if (!hit) return;
    if (enemy.ailments?.some(row=>row?.type==='freeze' && row.time>0)) return 'cold';
    return Object.hasOwn(echoElements,hit) ? echoElements[hit] : hit;
}

export function validEcho(element) {
    return typeof element==='string' && Object.hasOwn(echoColors,element);
}

export function inheritWave(lead,element) {
    if (!lead || !validEcho(element)) return;
    lead.encounterSparks=lead.encounterOutline=echoColors[element];
    lead.ele=element;
    if (element==='fire') lead.attackTimer=Math.max(.9,lead.attackTimer || 0);
    if (element==='cold') shieldLeader(lead,.18);
    if (element==='light') lead.attackSpeedVar*=1.18;
    if (element==='chaos') lead.leechPct=Math.max(8,lead.leechPct || 0);
    if (element==='phys') lead.damageMul*=1.12;
}

export function shieldLeader(enemy,share) {
    const armor=Math.ceil(enemy.maxHp*share);
    enemy.maxEnergyShield=(enemy.maxEnergyShield || 0)+armor;
    enemy.energyShield=(enemy.energyShield || 0)+armor;
}
