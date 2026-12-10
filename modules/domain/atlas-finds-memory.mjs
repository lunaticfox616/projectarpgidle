

/** A picked-up memory leaf (js/memory-leaves.js): counted, then announced ('memory-leaf', js/memory-leaves-ui.js). */
export function* atlasFindReceiveMemoryLeaf(env, owner, id) {
    const result = env.deps.memoryLeaves.receive(owner, id);
    if (!result) return result;
    env.deps.combatLootReceipts.leaf(owner, id);
    (yield { kind: 'atlasFindEffectDispatchRuntimeEvent', args: ['memory-leaf', result] });
    return result;
}

/** Foreground discoveries apply their journal entry and permanent bonus at pickup. */
export function* atlasFindGrantMemoryLeaf(env, owner, enemy, id) {
    if (!env.deps.actExplorationState.groundLoot.dropLeaf(owner,enemy,id)) yield* atlasFindReceiveMemoryLeaf(env,owner,id);
}
