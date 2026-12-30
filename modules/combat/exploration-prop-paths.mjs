import { propCellKey } from './exploration-prop-rules.mjs';

/** A cell's row-major index in the map, -1 outside it. */
function propCellIndex(map,gx,gy) {return (Number.isInteger(gx)&&Number.isInteger(gy)&&gx>=0&&gy>=0&&gx<map.columns&&gy<map.rows)?gy*map.columns+gx:-1;}

function propKeyIndex(map,key) {const comma=key.indexOf(',');return propCellIndex(map,Number(key.slice(0,comma)),Number(key.slice(comma+1)));}

/** Every cell's neighbour indices as actExplorationMap.neighbors gives them (walkable with the gate open, portals included) and
 * whether the cell is walkable with the gate sealed, built once per map: the floods below used to make the neighbour objects and
 * string keys again for every object placed (2026-10-27: a quarter of an 8-hour offline settlement was map generation). */
function propAdjacency(env, map) {
    let rows=env.memo.adjacencies.get(map);
    if(rows)return rows;
    const count=map.columns*map.rows,next=new Array(count),open=new Uint8Array(count);
    for(let i=0;i<count;i++) {
        // No path ever expands from a wall. Room maps have wide gaps between rooms.
        if (map.tiles[i] !== 1 && !map.portals?.has(i) && i !== map.entry.gy*map.columns+map.entry.gx) continue;
        const cell={gx:i%map.columns,gy:Math.floor(i/map.columns)};
        next[i]=env.deps.actExplorationMap.neighbors(map,cell).map(n=>propCellIndex(map,n.gx,n.gy)).filter(index=>index>=0);
        open[i]=env.deps.actExplorationMap.walkable(map,cell,true)?1:0;
    }
    rows={next,open};
    env.memo.adjacencies.set(map,rows);
    return rows;
}

/** Index flood from the entry over next, skipping cells with a shut mark; marks seen. */
function propFlood(next,start,shut) {
    const seen=new Uint8Array(next.length),queue=[start];
    seen[start]=1;
    for(let i=0;i<queue.length;i++)for(const to of next[queue[i]]) {
        if(seen[to]||shut[to])continue;
        seen[to]=1;queue.push(to);
    }
    return seen;
}

/** Test only the candidate shelves. Avoid building a string for every walkable cell. */
export function propReachable(env, map) {
    const start=propKeyIndex(map,propCellKey(map.entry));
    if(start<0)return cell=>propCellKey(cell)===propCellKey(map.entry);
    const {next,open}=propAdjacency(env, map),shut=open.map(flag=>flag?0:1),seen=propFlood(next,start,shut);
    return cell=>seen[propCellIndex(map,cell.gx,cell.gy)]===1;
}

/** The plan's blocked cells and required cells as indices, kept with the plan: each placed object adds one blocked cell, and the
 * keys were parsed again for every object tried (2026-11-19: a tenth of a dying build's settlement). */
function propWayIndex(map,plan,size) {
    const way=plan.way || (plan.way={shut:new Uint8Array(size),synced:0,required:[...new Set(plan.required.map(key=>propKeyIndex(map,key)))]});
    if(way.synced<plan.blocked.size) {
        let index=0;
        for(const key of plan.blocked){if(index++<way.synced)continue;const cell=propKeyIndex(map,key);if(cell>=0)way.shut[cell]=1;}
        way.synced=plan.blocked.size;
    }
    return way;
}

// Only a cut on a path we actually used can disconnect the required cells.
// Retain a valid proof for the next placement, never a failed search.
function propReachesAll(next,start,way) {
    const {shut,required}=way;
    if(required.some(index=>index<0))return false;
    const want=new Uint8Array(next.length);
    for(const index of required)want[index]=1;
    let left=required.length-want[start];
    const parent=new Int32Array(next.length),queue=[start];
    parent[start]=-1;
    for(let i=0;i<queue.length && left>0;i++)for(const to of next[queue[i]]) {
        if(parent[to]||shut[to])continue;
        parent[to]=queue[i]+1;queue.push(to);left-=want[to];
    }
    if(left>0)return false;
    way.paths=propRequiredPaths(parent,start,required);
    return true;
}

function propRequiredPaths(parent,start,required) {
    const paths=new Uint8Array(parent.length);
    paths[start]=1;
    for(const end of required)for(let i=end;!paths[i];i=parent[i]-1)paths[i]=1;
    return paths;
}

export function propKeepsWay(env, plan,extra) {
    const {map,required}=plan,start=propKeyIndex(map,propCellKey(map.entry));
    if(start<0)return required.every(key=>key===propCellKey(map.entry));
    const {next}=propAdjacency(env, map),way=propWayIndex(map,plan,next.length);
    const cut=propKeyIndex(map,extra),held=cut>=0?way.shut[cut]:0;
    if(way.paths && !way.paths[cut])return true;
    if(cut>=0)way.shut[cut]=1;
    try { return propReachesAll(next,start,way); } finally { if(cut>=0)way.shut[cut]=held; }
}

export function propWayPlan(run,map) {
    const required=[map.gate,...map.rooms,...run.packs.flatMap(p=>p.waiting)].map(propCellKey);
    return {map,blocked:new Set(),required};
}
