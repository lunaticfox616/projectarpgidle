import { isSapCarrier } from '../common/boss-role.mjs';
import { share } from './entrance-timing.mjs';

export const JAR_IMPACT_MS = 530;

// The courier's load is drawn behind the cape, on the same step and facing as his body.
// Remember the last socket in map units so that the jar stays put when the next boss moves the camera.
export function wearJar(ctx, cargo, actor, pose, at) {
    const { dot, position, hop, west, p } = at;
    const height = actor.height * dot;
    const back = actor.mobileBoss ? .445 : .31;
    const lean = pose.clip === 'attack' && !actor.mobileBoss ? [0,0,-.02,.03,.08,.04,0,0][pose.index] || 0 : 0;
    const offset = (back - lean) * height;
    const y = Math.round(position.y - hop * dot - height * (actor.mobileBoss ? .68 : .59));
    const size = Math.round(height * .56);
    const map = p.projection;
    const x = Math.round(position.x - offset);
    const screenX = west ? 2 * p.x - x : x;
    cargo.start = { gx:(screenX - map.mapX) / map.tileW - .5, gy:(p.y - map.mapY) / map.tileH - .5,
        lift:(p.y - y) / map.tileW, side:west ? 1 : -1, size:size / map.tileW };
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(-1, 1);
    if (p.shade) ctx.filter = `brightness(${1 - p.shade})`;
    paint(ctx, cargo.art, 0, size);
    ctx.restore();
}

function paint(ctx, art, frame, size) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art, frame * 64, 0, 64, 64, -Math.round(size * .5), -Math.round(size * .6), size, size);
}

function settle(cargo, room, now, reduced) {
    const { gx, gy, side } = cargo.start;
    delete cargo.enemy;
    cargo.end = {
        gx: Math.min(room.x1, Math.max(room.x0, gx + side * .85)),
        gy: Math.max(room.y0, Math.min(room.y1, gy - .25)),
        at: now, reduced
    };
}

function jarPosition(cargo, state) {
    const { start, end } = cargo, age = state.now - end.at, grid = state.gridProj;
    const t = end.reduced ? 1 : share(age, 65, JAR_IMPACT_MS);
    const height = Math.max(0, start.lift - start.size * .34);
    const lift = height * (1 - t * t) + t * (1 - t) * .45;
    const landing = grid.cellToScreen(start.gx + (end.gx - start.gx) * t, start.gy + (end.gy - start.gy) * t);
    const size = Math.round(start.size * grid.tileW);
    const y = Math.round(landing.y - size * .34 - grid.tileW * lift);
    return { x: Math.round(landing.x), y, ground: Math.round(landing.y), size, age, side:start.side, reduced:end.reduced };
}

export class CourierJar {
    constructor(deps, art) {
        this.deps = deps;
        this.art = art;
        this.byRun = new WeakMap();
    }

    append(owner, run, room, actors, state) {
        const pack = run.packs.find(row => row.stage === 0);
        if (!pack) return false;
        const present = pack.waiting.length || pack.aliveIds.length;
        if (present) return this.attach(owner, run, actors, state);
        const cargo = this.byRun.get(run);
        // A save can begin after the fall. Show the discovery at rest without replaying the throw.
        if (!cargo?.start) return false;
        if (!cargo.end) settle(cargo, room, state.now, this.deps.uiDisplay.reducedEffects());
        const jar = jarPosition(cargo, state);
        cargo.age = jar.age;
        state.jarDrop = jar.age < 1440;
        actors.push({ kind:'scenery', id:-3014, y:jar.ground - .05, storyPiece:{ jar } });
        return true;
    }

    drainProgress(cargo, run) {
        if (cargo?.end) return cargo.end.reduced ? 1 : share(cargo.age - JAR_IMPACT_MS, 0, 930);
        if (cargo?.start) return 0;
        const past = run.packs.some(row => row.stage === 0 && !row.aliveIds.length && !row.waiting.length);
        return past ? 1 : 0;
    }

    // Only paint the scenery. The actor pass, hit cells and drop labels retain their normal contrast.
    drain(ctx, run, grid, moment) {
        const cargo = this.byRun.get(run);
        const progress = this.drainProgress(cargo, run);
        if (!progress) return;
        const fade = moment && moment.end >= 0 && !moment.still ? share(moment.end, 1660, 2190) : 0;
        const w = grid.width, h = Math.max(w, ctx.canvas.height);
        ctx.save();
        ctx.fillStyle = 'rgba(24,20,43,.40)';
        if (progress < 1) {
            const pos = grid.cellToScreen(cargo.end.gx, cargo.end.gy);
            const radius = w * 1.32 * progress + 1;
            const light = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, radius);
            light.addColorStop(0, 'rgba(24,20,43,.40)');
            light.addColorStop(.76, 'rgba(24,20,43,.40)');
            light.addColorStop(.9, 'rgba(251,170,51,.23)');
            light.addColorStop(1, 'rgba(255,210,92,0)');
            ctx.fillStyle = light;
        }
        ctx.fillRect(-w, -h, 3 * w, 3 * h);
        if (fade) {
            ctx.fillStyle = 'rgba(10,7,20,.52)';
            ctx.globalAlpha *= fade;
            ctx.fillRect(-w, -h, w * 3, 3 * h);
        }
        ctx.restore();
    }

    attach(owner, run, actors, state) {
        const art = this.art('sap-jar');
        if (!art) return true;
        const carrier = actors.find(row => row.kind === 'enemy' && isSapCarrier(owner, row.entry.enemy));
        if (!carrier) return true;
        if (!this.byRun.has(run)) this.byRun.set(run, { art, enemy:carrier.entry.enemy });
        state.cargo = this.byRun.get(run);
        return true;
    }
}

// The mouth points inward as the jar tips. Draw the splash on that side, in the jar's coordinates.
function spill(ctx, size, elapsed) {
    const t = elapsed / 360;
    if (t < 0 || t >= 1) return;
    const dot = Math.max(1, Math.round(size / 27));
    const scatter = (reach, rise, color, width) => {
        const x = Math.round(-size * (.26 + reach * t));
        const y = Math.round(size * (.3 - rise * 4 * t * (1 - t)));
        ctx.fillStyle = color;
        ctx.fillRect(x, y, dot * width, dot);
    };
    scatter(.37,.21,'#ffc55b',2);
    scatter(.49,.12,'#cf6b27',2);
    scatter(.21,.34,'#ffe597',1);
    scatter(-.46,.19,'#ab502c',2);
}

export function drawJar(ctx, art, jar) {
    if (!art) return;
    const { x,y,ground,age,size,side } = jar;
    ctx.save();
    ctx.fillStyle = 'rgba(24,12,18,.44)';
    ctx.beginPath();
    ctx.ellipse(x, ground, size * .36, size * .0625, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(x,y);
    ctx.scale(side,1);
    const frame = jar.reduced ? 3 : age < 115 ? 0 : age < 340 ? 1 : age < JAR_IMPACT_MS ? 2 : 3;
    paint(ctx, art, frame, size);
    if (!jar.reduced) spill(ctx, size, age - JAR_IMPACT_MS);
    ctx.restore();
}
