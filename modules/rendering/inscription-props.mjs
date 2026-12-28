// A tangible counterpart to the journal discovery. Never a prop in the combat grid or a loot target.
// Pick once, so opening a chest or moving a monster cannot move the inscription.
function anchor(run, room) {
    const gy = room.y0 + .36, offset = Math.min(2.15, (room.x1 - room.x0) / 2 - .6);
    const left = room.gx - offset;
    const taken = run.objects?.entries?.some(p => p.roomId === room.id && Math.abs(p.gx - left) < 1.45 && p.gy < gy + 1.7);
    return { roomId: room.id, gx: taken ? room.gx + offset : left, gy };
}

export class InscriptionProps {
    constructor(deps) {
        this.deps = deps;
        this.places = new WeakMap();
    }

    append(run, room, actors, state) {
        const inscription = this.deps.STAGE_STORY.inscriptions[run.zoneId];
        if (!Number.isInteger(inscription)) return;
        const record = this.deps.JOURNAL_DB['inscription_' + run.zoneId];
        const after = room.role === 'boss';
        if (record?.afterClear !== after) return;
        let place = this.places.get(run);
        if (!place) {
            if (!after && !this.deps.actExplorationDoors.inscriptionHere(run, room)) return;
            place = anchor(run, room);
            this.places.set(run, place);
        }
        if (place.roomId !== room.id) return;
        const { x, y } = state.gridProj.cellToScreen(place.gx, place.gy);
        actors.push({ kind: 'scenery', id: -3013, y, storyPiece: { inscription, x, y } });
    }
}

// 128px cells, four per row. The common ground contact is (64, 122), not the transparent bottom margin.
export function drawInscription(ctx, image, { inscription, x, y }, tile) {
    if (!image) return;
    const span = Math.round(tile * 1.52);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.fillStyle = 'rgba(24, 12, 18, .48)';
    ctx.beginPath();
    ctx.ellipse(0, 0, span * .4, span * .065, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, inscription % 4 * 128, Math.floor(inscription / 4) * 128, 128, 128,
        -Math.round(span / 2), -Math.round(span * 122 / 128), span, span);
    ctx.restore();
}
