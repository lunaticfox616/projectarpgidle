
const SHAPES=Object.freeze({
        cluster:[[0,0],[-1,0],[0,1],[1,-1],[-1,-1],[1,1],[0,-1],[-1,1],[1,0]],
        line:[[0,0],[1,0],[-1,0],[2,0],[-2,0],[3,0],[-3,0],[4,0],[-4,0]],
        column:[[0,0],[0,1],[0,-1],[0,2],[0,-2],[1,0],[-1,0],[1,1],[-1,-1]],
        // Local coordinates: depth into the room, then distance across the entrance.
        wedge:[[-1,0],[0,-1],[0,1],[1,-2],[1,2],[1,0],[2,-1],[2,1],[2,0]],
        wings:[[-1,-1],[0,1],[0,-2],[-1,2],[1,-1],[1,2],[2,0],[1,1],[0,-1]],
        pinch:[[0,0],[-1,-1],[-1,1],[0,-1],[0,1],[1,-1],[1,1],[-1,0],[1,0]],
        stagger:[[-1,0],[0,1],[1,-1],[-2,1],[2,0],[0,-1],[1,2],[-1,-2],[0,0]],
        guard:[[0,0],[-1,1],[-1,-1],[1,-1],[1,1],[-1,0],[1,0],[0,2],[0,-2]],
        loose:[[0,0],[-2,0],[0,1],[2,-1],[-2,-1],[2,1],[0,-1],[-2,1],[2,0]]
    });

// Preserve the existing shape roll and its weights, including in replay.
const ranks={
    breach:{cluster:'wedge',line:'stagger'},
    pincer:{loose:'wings',line:'wings',column:'stagger'},
    abyss:{cluster:'pinch',line:'wedge'},
    screen:{cluster:'guard',line:'column',loose:'stagger'},
    rush:{cluster:'line',loose:'wedge',line:'cluster'},
    swarm:{line:'wedge',loose:'cluster',column:'wings'}
};
const acts=['swarm','screen','pincer','breach','swarm','screen','rush','pincer','stagger','breach'];
const regions={roots:'swarm',trunk:'breach',canopy:'pincer',garden:'rush',sanctum:'screen',
    abyss:'abyss',labyrinth:'rush',oceanDepth:'pincer',cosmos:'screen',meteor:'breach',skyTower:'rush',underworld:'swarm'};

function rankTable(zone) {
    if(!zone)return null;
    const key=zone.type==='act'?acts[zone.id]:regions[zone.atlasRegion || zone.type];
    return ranks[key] || {cluster:'stagger',line:'wedge',column:'wings'};
}

function packLayoutWeightedPick(deps, rows) {
        let roll=deps.random()*rows.reduce((sum,row)=>sum+row.weight,0);
        return rows.find(row=>(roll-=row.weight)<0) || rows[0];
    }

function packLayoutFarSign(deps, map,room) {
        const back=map.hops[room.index][map.entry.index];
        if(back && back.side==='east')return -1;
        if(back && back.side==='west')return 1;
        return deps.random()<.5?1:-1;
    }

function packLayoutOpenRoom(deps, map,room,table) {
        const side=map.hops[room.index][map.entry.index]?.side;
        const vertical=table && (side==='north'||side==='south');
        const layout=packLayoutWeightedPick(deps, deps.STAGE_ROOMS.layouts),sign=packLayoutFarSign(deps, map,room);
        return {room,layout,sign,vertical,forward:side==='south'?-1:1,table,taken:new Set()};
    }

function packLayoutSpotCentre(state,slot) {
        const room=state.room,[fx,fy]=state.layout.spots[slot%state.layout.spots.length];
        // Turn the formation, keeping the room's patrol centres and approach distances.
        const x=fx*state.sign, y=fy;
        return {gx:room.gx+Math.round(x*Math.max(0,room.radiusX-3)),gy:room.gy+Math.round(y*Math.max(0,room.radiusY-2))};
    }

const packLayoutRingAround=(at,ring)=>{
        const out=[];
        for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++)if(Math.max(Math.abs(dx),Math.abs(dy))===ring)out.push({gx:at.gx+dx,gy:at.gy+dy});
        return out;
    };

function packLayoutFreeCellNear(state,want) {
        const room=state.room,inner=cell=>cell.gx>room.x0 && cell.gx<room.x1 && cell.gy>room.y0 && cell.gy<room.y1;
        if(inner(want) && !state.taken.has(want.gx+','+want.gy)){state.taken.add(want.gx+','+want.gy);return want;}
        for(let ring=1;ring<=Math.max(room.radiusX,room.radiusY)*2;ring++) {
            const cell=packLayoutRingAround(want,ring).find(spot=>inner(spot) && !state.taken.has(spot.gx+','+spot.gy));
            if(cell){state.taken.add(cell.gx+','+cell.gy);return cell;}
        }
        return want;
    }

function packLayoutPackCells(deps, state,slot,count) {
        const centre=packLayoutSpotCentre(state,slot),id=packLayoutWeightedPick(deps, deps.STAGE_ROOMS.packShapes).id;
        const guard=state.table && !slot && state.room.role==='elite';
        const shape=guard?SHAPES.guard:SHAPES[state.table?.[id] || id];
        return Array.from({length:count},(_,index)=>{
            const [depth,side]=shape[index] || [0,0];
            const dx=(state.vertical?side:depth)*(state.table?state.sign:1);
            const dy=state.vertical?depth*state.forward:side;
            return packLayoutFreeCellNear(state,{gx:centre.gx+dx,gy:centre.gy+dy});
        });
    }

function packLayoutForMap(deps, map, zone) {
        const table=rankTable(zone);
        const states=new Map();
        const stateOf=room=>states.get(room.id) || states.set(room.id,packLayoutOpenRoom(deps, map,room,table)).get(room.id);
        return {cells:(room,slot,count)=>(map.stage?packLayoutPackCells(deps, stateOf(room),slot,count):null),front:room=>packLayoutApproach(map,room)};
    }

function packLayoutApproach(map,room) {
        return map.hops[room.index][map.entry.index]?.landing || map.entry;
    }

export function createStageRoomArranger(deps) {
    return Object.freeze({
        forMap: (map,zone=undefined) => packLayoutForMap(deps, map,zone)
    });
}
