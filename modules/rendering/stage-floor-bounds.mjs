/** 액트 방의 바닥과 문턱을 실제 칸 경계에 맞춰 찍는 무대 그림 도구. */
export const stageFloorBounds = (() => {
    const frontStrip = Object.freeze({ x: 0, y: 0, w: 64, h: 16 });
    const sideStrip = Object.freeze({ x: 88, y: 0, w: 16, h: 32 });
    const rearContact = Object.freeze({ x: 0, y: 0, w: 192, h: 32, anchor: 16 });
    const frontContact = Object.freeze({ x: 0, y: 32, w: 192, h: 32, anchor: 9 });
    const rearFence = Object.freeze({ width: 272, height: 40, anchor: 25 });
    const contactEdgeAlpha = [.2, .5, .8];
    const southTaperAlpha = [.55, .36, .19, .07];
    const lateralAlpha = [1, .94, .82, .68, .52, .36, .22, .11, .04];
    const rimRevision = '-rim-pro1';
    const contactRevision = '-contact-pro1';
    const passageRevision = '-passage-cap-pro1';
    const rearFenceRevision = '-rear-fence-pro2';
    const wallCornerRevision = '-wall-corner-pro1';
    const floorAtlasSuffix = '-floor-grid-pro.png';
    const floorAtlasRevision = '-floor-grid-pro1';
    const wholeFloorSuffix = '-floor-whole-pro.png';
    const wholeFloorRevision = '-floor-whole-pro1';
    /** @type {Readonly<{width:number, height:number}>} */
    const wholeFloorSize = Object.freeze({ width: 272, height: 112 });
    const floorPatchSize = 4;
    const floorPatterns = new WeakMap();
    const sideArt = Object.freeze({ north: 'passage-cap-north.png', south: 'passage-cap-south.png', east: 'passage-cap-east.png', west: 'passage-cap-east.png' });
    const passageFile = (side, region = '') => side === 'north' && region ? `${region}-${sideArt[side]}` : sideArt[side];
    const rearFenceFile = region => `${region}-rear-fence.png`;
    const rearFenceReady = image => image?.naturalWidth === rearFence.width && image.naturalHeight === rearFence.height;
    const wallCornerFile = region => `${region}-wall-corner.png`;
    const floorAtlasFile = region => region + floorAtlasSuffix;
    const floorAtlasReady = image => image?.naturalWidth === 64 && image.naturalHeight === 64;
    const wholeFloorFile = region => region + wholeFloorSuffix;
    const wholeFloorReady = (image, size = wholeFloorSize) => image?.naturalWidth === size.width && image.naturalHeight === size.height;
    const roomDoors = (map, room) => map.doors.filter(door => door.room === room.index);
    const boxAt = (p, x0, y0, x1, y1) => {
        const x = Math.round(p.mapX + x0 * p.tileW), y = Math.round(p.mapY + y0 * p.tileH);
        const right = Math.round(p.mapX + x1 * p.tileW), bottom = Math.round(p.mapY + y1 * p.tileH);
        return { x, y, w: right - x, h: bottom - y };
    };
    const passagePad = (p, cells) => {
        const first = cells[0], last = cells[cells.length - 1];
        return boxAt(p, first.gx, first.gy, last.gx + 1, last.gy + 1);
    };
    const room = (map, room, p, passageImage) => {
        const area = boxAt(p, room.x0, room.y0, room.x1 + 1, room.y1 + 1);
        const passages = roomDoors(map, room).map(({ side, cells }) => ({ side, pad: passagePad(p, cells), image: passageImage?.(side) }));
        return { area, passages, dotX: p.tileW / 16, dotY: p.tileH / 16 };
    };

    const passageThreshold = (p, door) => {
        const pad = passagePad(p, door.cells);
        return { x: pad.x + pad.w / 2, y: pad.y + pad.h / 2, w: pad.w, h: pad.h };
    };

    /** 그림의 안쪽 발을 북쪽 문턱의 두 절단면에 맞춘다. */
    const passageArch = (p, door, image, [leftFoot, rightFoot]) => {
        const threshold = passageThreshold(p, door);
        const scale = threshold.w / (rightFoot - leftFoot);
        const w = image.naturalWidth * scale, h = Math.min(image.naturalHeight * scale, w * .54), foot = leftFoot * scale;
        const box = { x: threshold.x + (w - threshold.w) / 2 - foot, y: threshold.y + (threshold.h - h) / 2, w, h };
        return { box, threshold };
    };
    const dimEarth = (earth, light) => {
        const rgb = Number.parseInt(earth.slice(1), 16);
        const channels = [16, 8, 0].map(shift => Math.round(((rgb >> shift) & 255) * light));
        return `rgb(${channels.join(',')})`;
    };
    const backdrop = (ctx, rear, tileH, area, earth) => {
        if (rear >= area.height) return;
        const start = Math.round(rear - tileH * .5);
        const shade = ctx.createLinearGradient(0, start, 0, start + tileH * 5);
        shade.addColorStop(0, earth + '00');
        shade.addColorStop(.25, dimEarth(earth, .79));
        shade.addColorStop(1, dimEarth(earth, .68));
        ctx.fillStyle = shade;
        ctx.fillRect(0, start, area.width, area.height - start);
    };
    /** 앞쪽 단면과 왼쪽 가장자리 두 칸을 같은 도트 배율로 이어 그리고 오른쪽은 반전한다. */
    const drawStrip = (ctx, image, source, target) => {
        const { x, y, w, h, across, step, start = 0, end = across ? w : h } = target;
        for (let offset = start; offset < end;) {
            const phase = offset % step, span = Math.min(step - phase, end - offset);
            const along = phase / step, part = span / step;
            if (across) ctx.drawImage(image, source.x + source.w * along, source.y, source.w * part, source.h, x + offset, y, span, h);
            else ctx.drawImage(image, source.x, source.y + source.h * along, source.w, source.h * part, x, y + offset, w, span);
            offset += span;
        }
    };
    const rimStrip = (ctx, floor, image, target, side) => {
        const source = side === 'south' ? frontStrip : sideStrip;
        ctx.save();
        ctx.beginPath();
        ctx.rect(target.x, target.y, target.w, target.h);
        for (const { pad } of floor.passages.filter(row => row.side === side && row.image)) {
            if (target.across) ctx.rect(pad.x, target.y, pad.w, target.h);
            else ctx.rect(target.x, pad.y, target.w, pad.h);
        }
        ctx.clip('evenodd');
        if (side === 'east') {
            ctx.translate(target.x * 2 + target.w, 0);
            ctx.scale(-1, 1);
        }
        (side === 'south' ? drawStrip : featherSideRim)(ctx, image, source, target);
        ctx.restore();
    };
    const paintRim = (ctx, floor, image, showFront = true) => {
        if (!image) return;
        const { area: { x, y, w, h }, dotX, dotY } = floor;
        const side = { x: 0, y, w: Math.max(1, Math.round(sideStrip.w * dotX * .5)), h, step: Math.max(1, Math.round(sideStrip.h * dotY)) };
        ctx.save();
        ctx.globalAlpha *= .24;
        rimStrip(ctx, floor, image, { ...side, x: x - side.w }, 'west');
        rimStrip(ctx, floor, image, { ...side, x: x + w }, 'east');
        ctx.restore();
        if (!showFront) return;
        const front = { x, y: y + h, w, h: Math.max(1, Math.round(frontStrip.h * dotY)), across: true, step: Math.max(1, Math.round(frontStrip.w * dotX)) };
        rimStrip(ctx, floor, image, front, 'south');
    };
    /** 정면의 단면은 문턱 안쪽을 가로지르지 않고 한 칸 앞의 실제 끝을 따라간다. */
    const frontOfPad = (ctx, image, target, pad) => {
        const front = { ...target, y: target.y + pad.h };
        ctx.save();
        ctx.beginPath();
        ctx.rect(pad.x, front.y, pad.w, front.h);
        ctx.clip();
        featherFrontContact(ctx, image, frontContact, front, 0);
        ctx.restore();
    };
    /** 방 모서리에서 접촉 그림의 다섯 도트를 세 밝기로 풀어 옆쪽 지형에 잇는다. */
    const taperContact = (ctx, image, source, target, reach) => {
        const alpha = ctx.globalAlpha, { w } = target;
        const fade = Math.min(reach, Math.floor(w / 2));
        drawStrip(ctx, image, source, { ...target, start: fade, end: w - fade });
        for (let i = 0; i < contactEdgeAlpha.length; i++) {
            const start = Math.round(fade * i / contactEdgeAlpha.length);
            const end = Math.round(fade * (i + 1) / contactEdgeAlpha.length);
            ctx.globalAlpha = alpha * contactEdgeAlpha[i];
            drawStrip(ctx, image, source, { ...target, start, end });
            drawStrip(ctx, image, source, { ...target, start: w - end, end: w - start });
        }
        ctx.globalAlpha = alpha;
    };
    const contactBand = (ctx, image, floor, source, edge) => {
        const { area, dotX, dotY } = floor;
        const front = source === frontContact;
        const passages = floor.passages.filter(row => row.side === (front ? 'south' : 'north'));
        const target = { x: area.x, y: edge - Math.round(source.anchor * dotY), w: area.w,
            h: Math.max(1, Math.round(source.h * dotY)), across: true, step: Math.max(1, Math.round(source.w * dotX)) };
        ctx.save();
        ctx.beginPath();
        ctx.rect(target.x, target.y, target.w, target.h);
        const opening = front ? target.h : edge - target.y;
        for (const { pad } of passages) ctx.rect(pad.x, target.y, pad.w, opening);
        ctx.clip('evenodd');
        (front ? featherFrontContact : taperContact)(ctx, image, source, target, Math.round(dotX * 5));
        ctx.restore();
        if (front) for (const { pad } of passages.filter(row => !row.image)) frontOfPad(ctx, image, target, pad);
    };
    /** 바닥과 만나는 마지막 여덟 도트를 세 단계로 옅게 겹친다. */
    const drawRearFenceLayers = (ctx, image, source, target, reach) => {
        const alpha = ctx.globalAlpha;
        const yAt = row => Math.round(target.h * row / source.h);
        const body = source.h - 8;
        taperContact(ctx, image, { ...source, h: body }, { ...target, h: yAt(body) }, reach);
        const fade = [[body, body + 3, .72], [body + 3, body + 6, .43], [body + 6, source.h, .20]];
        for (const [from, to, opacity] of fade) {
            const top = yAt(from), h = yAt(to) - top;
            if (h < 1) continue;
            ctx.globalAlpha = alpha * opacity;
            ctx.drawImage(image, source.x, from, source.w, to - from, target.x, target.y + top, target.w, h);
        }
        ctx.globalAlpha = alpha;
    };

    /** 뒤쪽 울타리는 방 너비만큼 가운데에서 가져오고 실제 북쪽 문턱을 비운다. */
    const paintRearFence = (ctx, floor, image) => {
        const { area, dotX, dotY } = floor;
        const w = Math.min(rearFence.width, Math.max(1, Math.round(area.w / dotX)));
        const source = { x: Math.floor((rearFence.width - w) / 2), y: 0, w, h: rearFence.height };
        const target = { x: area.x, y: area.y - Math.round(rearFence.anchor * dotY), w: area.w,
            h: Math.max(1, Math.round(rearFence.height * dotY)), across: true, step: area.w };
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.beginPath();
        ctx.rect(target.x, target.y, target.w, target.h);
        for (const { side, pad } of floor.passages) {
            if (side === 'north') ctx.rect(pad.x, target.y, pad.w, target.h);
        }
        ctx.clip('evenodd');
        drawRearFenceLayers(ctx, image, source, target, Math.round(dotX * 5));
        ctx.restore();
    };

    /** 실제 뒤쪽과 앞쪽 바닥선에 접촉 그림을 놓고, 문턱 너비는 지도의 두 칸에서 읽는다. */
    const contact = (ctx, floor, image, rearImage = null) => {
        const { y, h } = floor.area;
        const perimeter = floor.perimeter;
        if (perimeter) {
            softPerimeter(ctx, floor, perimeter.image, perimeter.source, { earth: perimeter.earth });
            paintRim(ctx, floor, perimeter.rim, perimeter.showFront);
            delete floor.perimeter;
        }
        if (rearFenceReady(rearImage)) paintRearFence(ctx, floor, rearImage);
        else if (image) contactBand(ctx, image, floor, rearContact, y);
        if (image) contactBand(ctx, image, floor, frontContact, y + h);
    };

    /** 모서리 그림 위로 실제 통로가 지나면, 벽에서 문 폭만큼 비워 둔다. */
    const clipWallOpening = (ctx, frame, { side, pad }) => {
        const north = side === 'north';
        const left = north ? Math.max(frame.x, pad.x) : frame.x;
        const right = north ? Math.min(frame.x + frame.w, pad.x + pad.w) : frame.x + frame.w;
        const top = north ? frame.y : Math.max(frame.y, pad.y);
        const bottom = north ? frame.y + frame.h : Math.min(frame.y + frame.h, pad.y + pad.h);
        if (right <= left || bottom <= top) return;
        ctx.beginPath();
        ctx.rect(frame.x, frame.y, frame.w, frame.h);
        ctx.rect(left, top, right - left, bottom - top);
        ctx.clip('evenodd');
    };

    /** 모서리 그림의 아래쪽만 쓰고, 잘린 윗부분의 투명도를 단계적으로 높인다. */
    const fadeWallTop = (ctx, image, source, frame) => {
        const target = { ...frame, step: frame.h };
        const alpha = ctx.globalAlpha * .56, fade = Math.round(frame.h * .4);
        for (let i = 0; i < contactEdgeAlpha.length; i++) {
            const from = Math.round(fade * i / contactEdgeAlpha.length);
            const end = Math.round(fade * (i + 1) / contactEdgeAlpha.length);
            ctx.globalAlpha = alpha * contactEdgeAlpha[i];
            drawStrip(ctx, image, source, { ...target, start: from, end });
        }
        ctx.globalAlpha = alpha;
        featherWallBottom(ctx, image, source, target, fade);
    };

    const stampWallCorner = (ctx, floor, image, source, { side, ...frame }) => {
        const { x, w } = frame;
        ctx.save();
        for (const passage of floor.passages) {
            if (passage.side === 'north' || passage.side === side) clipWallOpening(ctx, frame, passage);
        }
        if (side === 'east') {
            ctx.translate(x * 2 + w, 0);
            ctx.scale(-1, 1);
        }
        ctx.imageSmoothingEnabled = false;
        fadeWallTop(ctx, image, source, frame);
        ctx.restore();
    };

    /** 방 뒤쪽과 옆면이 닿는 두 모서리만 낮은 재질 조각으로 잇는다. */
    const wallCorners = (ctx, floor, image) => {
        if (!image) return;
        const { area, dotX, dotY } = floor, scale = dotX * .22;
        const sourceH = Math.ceil(image.naturalHeight * .46);
        const source = { x: 0, y: image.naturalHeight - sourceH, w: image.naturalWidth, h: sourceH };
        const w = Math.max(1, Math.round(source.w * scale)), h = Math.max(1, Math.round(source.h * scale));
        const wall = { y: area.y - h + Math.round(dotY * 3), w, h };
        const outside = Math.round(w * .56);
        stampWallCorner(ctx, floor, image, source, { ...wall, side: 'west', x: area.x - outside });
        stampWallCorner(ctx, floor, image, source, { ...wall, side: 'east', x: area.x + area.w - w + outside });
    };
    /** 밟을 수 있는 바닥과 두 칸 문턱에만 재질을 찍는다. 뒤쪽 문턱은 원경에 닿는 곳부터 바닥까지 서서히 짙어진다. */
    const rim = (ctx, floor, image, showFront = true) => {
        floor.perimeter = { rim: image, showFront };
    };

    const foundation = (ctx, floor, earth, fadeRear = false) => {
        ctx.beginPath();
        if (floor.perimeter) floor.perimeter.earth = earth;
        const plainPads = floor.passages.filter(row => !row.image).map(row => row.pad);
        for (const { x, y, w, h } of [floor.area, ...plainPads]) ctx.rect(x, y, w, h);
        ctx.clip();
        ctx.fillStyle = earth;
        if (fadeRear) {
            const rear = floor.area.y;
            const contact = ctx.createLinearGradient(0, rear - Math.max(1, Math.round(floor.dotY * 16)), 0, rear);
            contact.addColorStop(0, earth + '00');
            contact.addColorStop(.45, earth + '00');
            contact.addColorStop(1, earth);
            ctx.fillStyle = contact;
        }
        ctx.fill();
    };

    /** 전투 한 칸은 16도트다. 카메라가 움직여도 방 안쪽의 칸 경계에만 옅은 이음이 남는다. */
    const grid = (ctx, floor, p, room) => {
        const { x, y, w, h } = floor.area;
        const seamX = Math.max(1, Math.round(floor.dotX));
        const seamY = Math.max(1, Math.round(floor.dotY));
        ctx.save();
        ctx.beginPath();
        for (let gx = room.x0 + 1; gx <= room.x1; gx++) {
            ctx.rect(Math.round(p.mapX + gx * p.tileW - seamX / 2), y, seamX, h);
        }
        for (let gy = room.y0 + 1; gy <= room.y1; gy++) {
            ctx.rect(x, Math.round(p.mapY + gy * p.tileH - seamY / 2), w, seamY);
        }
        ctx.fillStyle = 'rgba(24, 21, 27, .14)';
        ctx.fill();
        ctx.restore();
    };

    /** 16×16 원본 타일 하나가 전투 한 칸을 차지한다. 방과 함께 이동하며 문턱까지 덮지 않는다. */
    const paintFloorAtlas = (ctx, floor, image) => {
        if (!floorAtlasReady(image)) return false;
        const pattern = floorPatterns.get(image) || ctx.createPattern(image, 'repeat');
        if (!pattern) return false;
        floorPatterns.set(image, pattern);
        const { x, y, w, h } = floor.area;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(floor.dotX, floor.dotY);
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w / floor.dotX, h / floor.dotY);
        ctx.restore();
        return true;
    };

    /** 방 한 칸당 원본 16도트를 가운데에서 가져온다. 원본보다 큰 방은 필요한 만큼만 같은 비율로 키운다. */
    const paintWholeFloor = (ctx, floor, room, image, size = wholeFloorSize) => {
        if (!wholeFloorReady(image, size)) return false;
        const width = (room.x1 - room.x0 + 1) * 16, height = (room.y1 - room.y0 + 1) * 16;
        const scale = Math.max(1, width / size.width, height / size.height);
        const sourceW = Math.min(size.width, width / scale);
        const sourceH = Math.min(size.height, height / scale);
        const source = { x: (size.width - sourceW) / 2, y: (size.height - sourceH) / 2, w: sourceW, h: sourceH };
        const { x, y, w, h } = floor.area;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, source.x, source.y, source.w, source.h, x, y, w, h);
        ctx.restore();
        if (floor.perimeter) Object.assign(floor.perimeter, { image, source });
        return source;
    };

    const paintSouthTaper = (ctx, floor, image, source, pad) => {
        const area = floor.area, x = Math.max(pad.x, area.x);
        const w = Math.min(pad.x + pad.w, area.x + area.w) - x, h = Math.min(pad.h, area.h);
        if (w < 1 || h < 1) return;
        const sourceX = source.w / area.w, sourceY = source.h / area.h;
        const taper = Math.min(Math.floor(w / 4), Math.round(floor.dotX * 6)), alpha = ctx.globalAlpha;
        ctx.save();
        ctx.translate(0, pad.y * 2);
        ctx.scale(1, -1);
        for (const [index, opacity] of southTaperAlpha.entries()) {
            const top = Math.round(h * index / southTaperAlpha.length);
            const bottom = Math.round(h * (index + 1) / southTaperAlpha.length), height = bottom - top;
            if (height < 1) continue;
            const inset = Math.round(taper * index / (southTaperAlpha.length - 1)), width = w - 2 * inset;
            ctx.globalAlpha = alpha * opacity;
            ctx.drawImage(image, source.x + (x + inset - area.x) * sourceX, source.y + source.h - bottom * sourceY,
                width * sourceX, height * sourceY, x + inset, pad.y - bottom, width, height);
        }
        ctx.restore();
    };

    /** 걸을 수 있는 남쪽 문턱 안에서만 바닥 재질을 옅고 좁게 이어 낸다. */
    const southTaper = (ctx, floor, image, source) => {
        for (const { side, pad } of floor.passages) {
            if (side === 'south') paintSouthTaper(ctx, floor, image, source, pad);
        }
    };

    const reflectFloorTile = (ctx, image, column, row) => {
        const { start: x, span: w, flip: flipX } = column;
        const { start: y, span: h, flip: flipY } = row;
        ctx.save();
        ctx.translate(x + (flipX ? w : 0), y + (flipY ? h : 0));
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
        ctx.drawImage(image, column.from, row.from, column.length, row.length, 0, 0, w, h);
        ctx.restore();
    };

    const rearShade = (ctx, { area: { y, h }, dotY }, { ink, dots }) => {
        const reach = Math.min(h, Math.max(1, Math.round(dotY * dots)));
        const shade = ctx.createLinearGradient(0, y, 0, y + reach);
        shade.addColorStop(0, ink);
        shade.addColorStop(1, ink + '00');
        return { shade, reach };
    };

    /** 원경과 닿는 바닥의 안쪽 도트에 같은 재빛을 얹는다. */
    const rearBlend = (ctx, floor, rear) => {
        const { x, y, w } = floor.area, { shade, reach } = rearShade(ctx, floor, rear);
        ctx.fillStyle = shade;
        ctx.fillRect(x, y, w, reach);
    };

    /** 시련의 바닥 좌우 도트만 반사해 옆 지면으로 옅게 잇는다. 실제 출입구 표시는 그 위에 따로 그린다. */
    const lateralBlend = (ctx, floor, image, { source, area, dots, rear }) => {
        const { x, y, w, h } = floor.area, row = { start: y, span: h, from: source.y, length: source.h, flip: false };
        const alpha = ctx.globalAlpha, contact = rear && rearShade(ctx, floor, rear), scale = w / source.w;
        ctx.save();
        for (const [index, opacity] of lateralAlpha.entries()) {
            const from = Math.round(dots * index / lateralAlpha.length), to = Math.round(dots * (index + 1) / lateralAlpha.length);
            const offset = Math.round(from * scale), span = Math.round(to * scale) - offset;
            if (span < 1) continue;
            const columns = [
                { start: x - offset - span, span, from: source.x + from, length: to - from, flip: true },
                { start: x + w + offset, span, from: source.x + source.w - to, length: to - from, flip: true },
            ];
            ctx.globalAlpha = alpha * opacity;
            for (const column of columns) {
                if (column.start + span <= 0 || column.start >= area.width) continue;
                reflectFloorTile(ctx, image, column, row);
                if (!contact) continue;
                ctx.fillStyle = contact.shade;
                ctx.fillRect(column.start, y, span, contact.reach);
            }
        }
        ctx.restore();
    };

    /** 맞닿는 한 도트부터 좌우와 앞에 똑같은 배율의 바닥 재질을 이어 그린다. */
    const reflectArenaFloor = (ctx, floor, image, area, { sideDots, source }) => {
        const { x, y, w, h } = floor.area;
        const side = Math.round(sideDots * floor.dotX), right = x + w, front = y + h;
        const columns = [
            { start:x - side, span:side, from:source.x, length:sideDots, flip:true },
            { start:x, span:w, from:source.x, length:source.w, flip:false },
            { start:right, span:side, from:source.x + source.w - sideDots, length:sideDots, flip:true },
        ];
        const inside = { start:y, span:h, from:source.y, length:source.h, flip:false };
        const outside = { ...inside, start:front, flip:true };
        for (const column of columns) {
            if (column.start + column.span <= 0 || column.start >= area.width) continue;
            if (column.flip) reflectFloorTile(ctx, image, column, inside);
            if (front < area.height) reflectFloorTile(ctx, image, column, outside);
        }
    };

    const shadeArenaSides = (ctx, floor, area, { earth, dots, sideDots }) => {
        const { x, y, w } = floor.area;
        const seam = Math.round(floor.dotX * dots), side = Math.round(floor.dotX * sideDots);
        for (const [edge, sign] of [[x, -1], [x + w, 1]]) {
            const start = edge - seam * sign, end = edge + side * sign;
            const left = Math.min(start, end), right = Math.max(start, end);
            if (right <= 0 || left >= area.width) continue;
            const shade = ctx.createLinearGradient(start, 0, end, 0);
            shade.addColorStop(0, earth + '00');
            shade.addColorStop(seam / (seam + side), earth + '48');
            shade.addColorStop(1, earth);
            ctx.fillStyle = shade;
            ctx.fillRect(left, y, right - left, area.height - y);
        }
    };

    const shadeArenaFront = (ctx, floor, area, { earth, dots }) => {
        const { y, h } = floor.area, front = y + h;
        const seam = Math.max(1, Math.round(floor.dotY * dots)), start = front - seam;
        if (start >= area.height) return;
        const end = Math.min(Math.max(front + seam, area.height), front + h);
        const shade = ctx.createLinearGradient(0, start, 0, end);
        shade.addColorStop(0, earth + '00');
        shade.addColorStop(seam / (end - start), earth + '58');
        shade.addColorStop(1, end < area.height ? earth : earth + 'bf');
        ctx.fillStyle = shade;
        ctx.fillRect(0, start, area.width, area.height - start);
    };

    /** 이동 칸 밖의 반사 재질을 어둡게 눌러 실제 전장 경계와 구분한다. */
    const arenaPerimeter = (ctx, floor, image, area, style) => {
        const { source } = style;
        const projection = { area: floor.area, dotX: floor.area.w / source.w, dotY: floor.area.h / source.h };
        reflectArenaFloor(ctx, projection, image, area, style);
        shadeArenaSides(ctx, projection, area, style);
        shadeArenaFront(ctx, projection, area, style);
    };

    /** 그림의 바깥 끝을 문 칸의 끝에 놓는다. 안쪽 다섯 도트는 기존 바닥 위로 겹쳐 잇는다. */
    const capFrame = ({ side, pad }, floor) => {
        const { x, y, w, h } = pad;
        const alongX = Math.round(floor.dotX * 5), alongY = Math.round(floor.dotY * 5);
        if (side === 'north') return { x, y, w, h: h + alongY, step: h + alongY, overlap: alongY, reverse: true };
        if (side === 'south') return { x, y: y - alongY, w, h: h + alongY, step: h + alongY, overlap: alongY };
        return { x: x - alongX, y, w: w + alongX, h, step: w + alongX, overlap: alongX, across: true };
    };

    const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

    /** 바닥 그림 한 장이 방 가운데 네 칸씩을 채운다. 문턱에 걸리는 중앙 후보는 건너뛴다. */
    const floorPatchFrame = (p, floor, room) => {
        const maxX = room.x1 + 1 - floorPatchSize, maxY = room.y1 + 1 - floorPatchSize;
        if (maxX < room.x0 || maxY < room.y0) return null;
        const centreX = (room.x0 + maxX) / 2, centreY = (room.y0 + maxY) / 2;
        const caps = floor.passages.map(passage => capFrame(passage, floor));
        for (const gy of [Math.floor(centreY), Math.ceil(centreY)]) {
            for (const gx of [Math.floor(centreX), Math.ceil(centreX)]) {
                const frame = boxAt(p, gx, gy, gx + floorPatchSize, gy + floorPatchSize);
                if (!caps.some(cap => overlaps(frame, cap))) return frame;
            }
        }
        return null;
    };

    const paintFloorPatch = (ctx, floor, p, room, image) => {
        if (!floorAtlasReady(image)) return;
        const frame = floorPatchFrame(p, floor, room);
        if (!frame) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(image, frame.x, frame.y, frame.w, frame.h);
        ctx.restore();
    };
    const capBlend = (ctx, image, frame) => {
        const source = { x: 0, y: 0, w: image.naturalWidth, h: image.naturalHeight };
        const { step, overlap, reverse } = frame, alpha = ctx.globalAlpha;
        drawStrip(ctx, image, source, { ...frame, start: reverse ? 0 : overlap, end: reverse ? step - overlap : step });
        for (let i = 0; i < contactEdgeAlpha.length; i++) {
            const start = Math.round(overlap * i / contactEdgeAlpha.length), end = Math.round(overlap * (i + 1) / contactEdgeAlpha.length);
            ctx.globalAlpha = alpha * contactEdgeAlpha[i];
            drawStrip(ctx, image, source, { ...frame, start: reverse ? step - end : start, end: reverse ? step - start : end });
        }
        ctx.globalAlpha = alpha;
    };
    const passageCaps = (ctx, floor, opacity = 1) => {
        for (const passage of floor.passages.filter(row => row.image)) {
            ctx.save();
            ctx.globalAlpha *= opacity;
            const frame = capFrame(passage, floor);
            if (passage.side === 'west') {
                const { x, w } = passage.pad;
                ctx.translate(x * 2 + w, 0);
                ctx.scale(-1, 1);
            }
            capBlend(ctx, passage.image, frame);
            ctx.restore();
        }
    };
    // Strip boundaries share integer screen pixels. Map those boundaries back to the original crop.
    function visibleSpan(start, span, limit) { return limit == null || (start < limit && start + span > 0); }

    function reflectPerimeter(ctx, floor, image, source, viewport = {}) {
        const { x, y, w, h } = floor.area;
        const sx = w / source.w, sy = h / source.h;
        const sideDots = Math.min(64, Math.floor(source.w * .65));
        const frontDots = Math.min(56, Math.floor(source.h * .75));
        const alpha = ctx.globalAlpha;
        const center = { start: x, span: w, from: source.x, length: source.w };
        const inside = { start: y, span: h, from: source.y, length: source.h };

        function strips(axis, scale, dots, steps, { near, limit, opacity, exponent }) {
            const result = [];
            const edge = axis.start + (near ? 0 : axis.span);
            for (let i = 0; i < steps; i++) {
                const a = Math.round(dots * scale * i / steps);
                const b = Math.round(dots * scale * (i + 1) / steps);
                const start = near ? edge - b : edge + a;
                if (a === b || (limit != null && (start >= limit || start + b - a <= 0))) continue;
                result.push({ start, span: b - a, flip: true,
                    from: near ? axis.from + a / scale : axis.from + axis.length - b / scale,
                    length: (b - a) / scale, opacity: opacity * (1 - (i + .5) / steps) ** exponent });
            }
            return result;
        }
        const sides = (steps) => [true, false].flatMap(near =>
            strips(center, sx, sideDots, steps, { near, limit: viewport.width, opacity: .82, exponent: 1.18 }));
        const front = (steps) => strips(inside, sy, frontDots, steps, { near: false, limit: viewport.height, opacity: .80, exponent: 1.2 });
        if (visibleSpan(y, h, viewport.height)) {
            for (const col of sides(10)) {
                ctx.globalAlpha = alpha * col.opacity;
                reflectFloorTile(ctx, image, col, inside);
            }
        }
        if (viewport.height == null || y + h < viewport.height) {
            if (visibleSpan(x, w, viewport.width)) {
                for (const row of front(10)) {
                    ctx.globalAlpha = alpha * row.opacity;
                    reflectFloorTile(ctx, image, center, row);
                }
            }
            const columns = sides(5);
            for (const row of front(5)) {
                for (const col of columns) {
                    ctx.globalAlpha = alpha * col.opacity * row.opacity / .82;
                    reflectFloorTile(ctx, image, col, row);
                }
            }
        }
        ctx.globalAlpha = alpha;
    }

    function hasFloorImage(image, source) { return image && source?.w > 0 && source.h > 0; }

    function softPerimeter(ctx, floor, image, source, { earth, viewport = undefined }) {
        const { area: { x, y, w, h }, dotX, dotY } = floor;
        if (w <= 0 || h <= 0) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (hasFloorImage(image, source)) {
            ctx.save();
            // Door thresholds keep their own material as the surrounding ground fades.
            ctx.beginPath();
            ctx.rect(x - w, y, w * 3, h * 2);
            for (const { side, pad } of floor.passages) if (side !== 'north') ctx.rect(pad.x, pad.y, pad.w, pad.h);
            ctx.clip('evenodd');
            reflectPerimeter(ctx, floor, image, source, viewport);
            ctx.restore();
        }

        const inset = Math.round(dotX * 5), outer = Math.round(dotX * 36);
        const insetY = Math.round(dotY * 4), outerY = Math.round(dotY * 32);
        const tail = Math.round(dotY * 24), extra = Math.round(dotX * 24);
        const extentX = Math.max(outer, Math.ceil(extra / 2)), extentY = Math.max(outerY, tail);
        ctx.beginPath();
        ctx.rect(x - extentX, y, w + 2 * extentX, h + extentY);
        for (const { pad } of floor.passages) ctx.rect(pad.x, pad.y, pad.w, pad.h);
        ctx.clip('evenodd');
        const rgb = dimEarth(earth, .52).slice(4, -1);
        function shade(gradient, boundary, peak, opacity) {
            const rgba = a => 'rgba(' + rgb + ',' + a + ')';
            gradient.addColorStop(0, rgba(0));
            gradient.addColorStop(boundary, rgba(.16));
            gradient.addColorStop(peak, rgba(opacity));
            gradient.addColorStop(1, rgba(0));
            ctx.fillStyle = gradient;
        }
        shadeSides();
        function shadeSides() {
            if (outer <= 0) return;
            for (const sign of [-1, 1]) {
                const edge = sign < 0 ? x : x + w;
                const start = edge - inset * sign, end = edge + outer * sign;
                shade(ctx.createLinearGradient(start, 0, end, 0), inset / (inset + outer), .45, .30);
                ctx.fillRect(Math.min(start, end), y, inset + outer, h + tail);
            }
        }
        if (outerY > 0) {
            const bottom = y + h;
            shade(ctx.createLinearGradient(0, bottom - insetY, 0, bottom + outerY), insetY / (insetY + outerY), .48, .28);
            ctx.fillRect(x - extra / 2, bottom - insetY, w + extra, insetY + outerY);
        }
        ctx.restore();
    }

    function featherSideRim(ctx, image, source, target) {
        const alpha = ctx.globalAlpha;
        const opacity = [.25, .75, .75, .25];
        for (let i = 0; i < opacity.length; i++) {
            const start = Math.round(target.w * i / 4), end = Math.round(target.w * (i + 1) / 4);
            if (start === end) continue;
            ctx.globalAlpha = alpha * opacity[i];
            drawStrip(ctx, image, { ...source, x: source.x + source.w * start / target.w, w: source.w * (end - start) / target.w },
                { ...target, x: target.x + start, w: end - start });
        }
        ctx.globalAlpha = alpha;
    }

    function featherFrontContact(ctx, image, source, target, reach) {
        const alpha = ctx.globalAlpha, opacity = [1, .75, .48, .24, .08];
        const body = Math.round(source.h * .55);
        let from = 0;
        for (let i = 0; i < opacity.length; i++) {
            const to = body + Math.round((source.h - body) * i / 4);
            const top = Math.round(target.h * from / source.h), bottom = Math.round(target.h * to / source.h);
            if (bottom > top) {
                ctx.globalAlpha = alpha * opacity[i];
                taperContact(ctx, image, { ...source, y: source.y + from, h: to - from },
                    { ...target, y: target.y + top, h: bottom - top }, reach);
            }
            from = to;
        }
        ctx.globalAlpha = alpha;
    }

    function featherWallBottom(ctx, image, source, target, start) {
        const alpha = ctx.globalAlpha, body = Math.round(target.h * .8);
        drawStrip(ctx, image, source, { ...target, start, end: body });
        const opacity = [.8, .5, .2];
        for (let i = 0; i < opacity.length; i++) {
            ctx.globalAlpha = alpha * opacity[i];
            drawStrip(ctx, image, source, { ...target, start: body + Math.round((target.h - body) * i / 3),
                end: body + Math.round((target.h - body) * (i + 1) / 3) });
        }
    }
    return Object.freeze({ softPerimeter, reflectPerimeter, room, roomDoors, backdrop, rim, rimRevision, contact, contactRevision, wallCorners, wallCornerFile, wallCornerRevision,
        foundation, grid, paintFloorAtlas, paintFloorPatch, floorAtlasFile, floorAtlasReady, floorAtlasRevision, floorAtlasSuffix,
        paintWholeFloor, wholeFloorFile, wholeFloorReady, wholeFloorRevision, wholeFloorSuffix, arenaPerimeter, southTaper, lateralBlend, rearBlend,
        passageCaps, passageFile, passageRevision, passageArch, passageThreshold, rearFenceFile, rearFenceReady, rearFenceRevision });
})();
