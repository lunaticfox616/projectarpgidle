import { mapCardinalIndices, mapIndex } from './exploration-map-path.mjs';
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
    // Continuous edge list in the same cardinal / portal order. One queue per
    // map serves every synchronous search during object placement.
    const count=map.columns*map.rows,shut=new Uint8Array(count);
    const next={length:count,offsets:new Uint32Array(count+1),edges:[],queue:new Uint32Array(count)};
    const start=mapIndex(map,map.entry);
    for(const gate of map.gates||[map.gate])shut[mapIndex(map,gate)]=1;
    for(let i=0;i<count;i++) {
        // No path ever expands from a wall. Room maps have wide gaps between rooms.
        next.offsets[i]=next.edges.length;
        const portal=map.portals?.get(i);
        if(map.tiles[i]!==1) {
            shut[i]=1;
            if(!portal && i!==start)continue;
        }
        mapCardinalIndices(map,i%map.columns,Math.floor(i/map.columns),next.edges);
        if(portal)appendPortal(map,next.edges,portal);
    }
    next.offsets[count]=next.edges.length;
    rows={next,shut};
    env.memo.adjacencies.set(map,rows);
    return rows;
}

function appendPortal(map,edges,portal) {
    const to=propCellIndex(map,portal.gx,portal.gy);
    if(to>=0)edges.push(to);
}

/** Index flood from the entry over next, skipping cells with a shut mark; marks seen. */
function propFlood(next,start,shut) {
    const seen=new Uint8Array(next.length),{queue,edges,offsets}=next;
    seen[start]=1;queue[0]=start;
    let tail=1;
    for(let i=0;i<tail;i++)for(let k=offsets[queue[i]];k<offsets[queue[i]+1];k++) {
        const to=edges[k];
        if(seen[to]||shut[to])continue;
        seen[to]=1;queue[tail++]=to;
    }
    return seen;
}

/** Test only the candidate shelves. Avoid building a string for every walkable cell. */
export function propReachable(env, map) {
    const start=propKeyIndex(map,propCellKey(map.entry));
    if(start<0)return cell=>propCellKey(cell)===propCellKey(map.entry);
    const {next,shut}=propAdjacency(env, map),seen=propFlood(next,start,shut);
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
    const parent=new Int32Array(next.length),{queue,edges,offsets}=next;
    parent[start]=-1;queue[0]=start;
    let tail=1;
    for(let i=0;i<tail && left>0;i++)for(let k=offsets[queue[i]];k<offsets[queue[i]+1];k++) {
        const to=edges[k];
        if(parent[to]||shut[to])continue;
        parent[to]=queue[i]+1;queue[tail++]=to;left-=want[to];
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
