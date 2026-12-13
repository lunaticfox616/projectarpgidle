import { restoreRelicLife, restoreRelicShield } from './incident-guard.mjs';

// Combat-clock milliseconds only. Room travel already discards relicGuard's transient fields.
// Store IDs and amounts, never actor references (the combat state may be serialized mid-fight).
export const state = c => (c.owner.relicGuard ??= {}).gear ??= {};
export const powerful = e => e.isBoss || e.isElite || e.elite;
export const normal = e => !powerful(e);
export const alone = (c,e) => !c.owner.enemies.some(other=>other!==e && other.hp>0);
export const life = (c,fraction) => restoreRelicLife(c.owner,c.pStats,c.deps,fraction);
export const shield = (c,fraction) => restoreRelicShield(c.owner,c.pStats,c.deps,c.pStats.energyShield*fraction);

export function cycle(holder,key,length) {
    const counts=holder.gearCycles ??= {};
    counts[key]=((counts[key] || 0)+1)%length;
    return counts[key]===0;
}

export function once(holder,key) {
    const used=holder.gearOnce ??= {};
    if (used[key]) return false;
    used[key]=true;
    return true;
}

export function ready(c,key,delay,holder=state(c)) {
    const times=holder.gearReady ??= {};
    const now=c.deps.getCombatTime();
    if (times[key]>now && times[key]<=now+delay) return false;
    times[key]=now+delay;
    return true;
}

export function nurse(owner,except,fraction) {
    let lowest;
    for (const other of owner.summons || []) {
        if (other===except || !other.alive || !(other.hp>0 && other.hp<other.maxHp)) continue;
        if (!lowest || other.hp*lowest.maxHp < lowest.hp*other.maxHp) lowest=other;
    }
    if (lowest) healCompanion(lowest,fraction);
}

export function healCompanion(s,fraction) {
    s.hp=Math.min(s.maxHp,s.hp+Math.floor(s.maxHp*fraction));
}

export function removeFirst(c,types) {
    const list=c.owner.playerAilments;
    const at=list.findIndex(row=>row.time>0 && types.includes(row.type));
    if (at<0) return false;
    list.splice(at,1);
    return true;
}

export function cleanseWhenReady(c,id,delay,types) {
    if (!c.owner.playerAilments.some(a=>a.time>0 && types.includes(a.type))) return false;
    return ready(c,id,delay) && removeFirst(c,types);
}
