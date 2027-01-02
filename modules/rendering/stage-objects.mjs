import { suppliedStagePropCell } from './stage-prop-materials.mjs';

/** 옆에서 보는 무대의 탐험 물체 그림 (2026-10-11 사용자: "몬스터, 상자, 항아리 등등 새로운 캐릭터에 맞게"). 나무 상자, 항아리,
 * 보급 상자 세 등급, 봉인된 보물함, 알집과 그 부서지거나 열린 모습을 캐릭터와 같은 도트 크기로 그린다. 그림 한 장
 * (data/stage-view.js STAGE_OBJECTS, scripts/build-stage-objects.cjs가 그린다)에 물체마다 한 칸씩 들어 있다.
 * 무엇을 언제 그리는지는 js/canvas-exploration-objects.js가 정하고 여기는 그 그림을 찍기만 한다.
 */
const MOBILE_LAYOUT = { cell: 24, feet: [12, 21], scale: 2, mobile: true };
const SUPPLIED_PROPS = Object.freeze({ ...MOBILE_LAYOUT, cols: 8, file: 'assets/objects/stage/pixellab-breakables-16.png' });
// In the field kit, one dot is 1/32 of a tile in either art mode.
const FIELD_PROPS = Object.freeze({ cell: 32, feet: [16, 28], scale: 2, cols: 4, mobile: true,
    file: 'assets/objects/stage/field-relics.png' });
const FIELD_CELLS = Object.freeze({ nest: 0, tracks: 1, sealed: 2, bell: 3, mirror: 4, forge: 5,
    forgeCold: 6, forgeOff: 7, bellSpent: 8, mirrorSpent: 9, embers: 10 });
const MOBILE_KITS = Array.from({ length: 10 }, (_, index) => {
    const material = index === 0 ? 'root' : `act-${String(index + 1).padStart(2, '0')}`;
    return Object.freeze({ ...MOBILE_LAYOUT, file: `assets/objects/stage/objects-${material}-16.png` });
});

class StageObjects {
    constructor(deps) {
        this.deps = deps, this.sheets = /* @__PURE__ */ new Map(), this.rims = /* @__PURE__ */ new Map();
    }

    /** 모바일판의 액트별 전용 시트, 아니면 지형 시트나 공용 시트. */
    kit(map) {
        const act = Number(map?.act), mobile = this.deps.mobileArt && MOBILE_KITS[act - 1];
        if (mobile && (act !== 1 || map.biome === "root")) return mobile;
        const { biomes, themes, sheet, cell, feet } = this.deps.STAGE_OBJECTS, theme = map && biomes[map.biome];
        return { file: theme && themes[theme] || sheet, cell, feet, scale: this.deps.mobileArt ? 0.5 : 1, mobile: false };
    }

    paintLayout(owner, look) {
        if (look && Object.hasOwn(FIELD_CELLS,look.name)) return {kit:FIELD_PROPS,index:FIELD_CELLS[look.name]};
        const run = this.deps.actExplorationState.current(owner), map = run ? this.deps.actExplorationMap.forRun(run) : null;
        if (this.deps.mobileArt && look) {
            const index = suppliedStagePropCell(map, run, look);
            if (index !== null) return { kit: SUPPLIED_PROPS, index };
        }
        return { kit: this.kit(map), index: look ? this.cellOf(look) : -1 };
    }

    image(file) {
        if (!this.sheets.has(file)) {
            const version = file === SUPPLIED_PROPS.file ? 'pixellab-props-20261206' :
                this.deps.STAGE_OBJECTS.version + (file.endsWith('-16.png') ? '-pro6' : '');
            this.sheets.set(file, this.deps.stageAssetRetry.image(`${file}?v=${version}`));
        }
        const sheet = this.sheets.get(file);
        return this.deps.stageAssetRetry.loaded(sheet) ? sheet : null;
    }

    /** 그림이 왔는가. 오기 전에는 탐험 물체를 그리지 않는다(못 받으면 다시 받는다. 예전 16도트 그림으로 대신 그리던 길은 2026-11-11에 지웠다). */
    ready(owner) {
        const legacy = this.image(this.paintLayout(owner).kit.file);
        const supplied = this.deps.mobileArt && this.image(SUPPLIED_PROPS.file);
        return !!(legacy || supplied);
    }

    /** 그림 이름(js/canvas-exploration-objects.js look)과 보급 상자 등급 → 칸 번호. 등급 그림은 chestSilver, chestGoldOpen처럼 이름에 끼워 넣는다. */
    cellOf(look) {
        const grade = this.deps.STAGE_OBJECTS.grades.includes(look.tint) ? look.tint[0].toUpperCase() + look.tint.slice(1) : '';
        const name = grade ? look.name.replace('chest', 'chest' + grade) : look.name;
        return this.deps.STAGE_OBJECTS.names.indexOf(name);
    }

    /** 발 자리(at.x, at.y)에 한 칸을 찍을 자리. */
    boxOf(index, at, kit) {
        const dot = at.dot * kit.scale, col = kit.cols ? index % kit.cols : index, row = kit.cols ? Math.floor(index / kit.cols) : 0;
        return { sx: col * kit.cell, sy: row * kit.cell, x: Math.round(at.x - kit.feet[0] * dot), y: Math.round(at.y - kit.feet[1] * dot), dot };
    }

    /** @param {{name:string,tint?:string}} look @param {{x:number,y:number,dot:number}} at 발 자리와 도트 하나의 크기 @returns {boolean} 그렸는지 */
    draw(owner, ctx, look, at) {
        const { kit, index } = this.paintLayout(owner, look);
        if (!kit.mobile) {
            if (this.deps.stageStory.drawObject(owner, ctx, look, at)) return true;
            if (this.deps.stageRegion?.drawObject(owner, ctx, look, at)) return true;
        }
        const source = this.image(kit.file);
        if (index < 0 || !source) return false;
        const box = this.boxOf(index, at, kit), { cell } = kit;
        this.deps.stageDots.blit(ctx, source, { x: box.sx, y: box.sy, w: cell, h: cell }, { x: box.x, y: box.y, scale: box.dot }, true);
        return true;
    }

    silhouette(kit, index, box, colour) {
        const { file, cell } = kit, key = file + '|' + index + '|' + colour;
        if (this.rims.has(key)) return this.rims.get(key);
        const canvas = this.deps.document.createElement('canvas');
        canvas.width = cell;
        canvas.height = cell;
        const c = canvas.getContext('2d');
        c.drawImage(this.image(file), box.sx, box.sy, cell, cell, 0, 0, cell, cell);
        c.globalCompositeOperation = 'source-in';
        c.fillStyle = colour;
        c.fillRect(0, 0, cell, cell);
        this.rims.set(key, canvas);
        return canvas;
    }

    /** 누를 수 있는 물체의 밝은 테: 그림 둘레에 한 도트 두께로 두른다(그림을 찍기 전에 부른다). */
    outline(owner, ctx, look, at, colour) {
        const { kit, index } = this.paintLayout(owner, look);
        if (!kit.mobile) {
            if (this.deps.stageStory.outlineObject(owner, ctx, look, at, colour)) return;
            if (this.deps.stageRegion?.outlineObject(owner, ctx, look, at, colour)) return;
        }
        if (index < 0 || !this.image(kit.file)) return;
        const box = this.boxOf(index, at, kit), rim = this.silhouette(kit, index, box, colour), { cell } = kit;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            this.deps.stageDots.blit(ctx, rim, { x: 0, y: 0, w: cell, h: cell }, { x: box.x + dx * box.dot, y: box.y + dy * box.dot, scale: box.dot }, true);
        }
    }

    /** 그 물체 그림의 맨 위(화면 px): 고른 물건의 화살표가 그 위에 선다(js/canvas-target-marks.js). 공용 그림은 칸의 맨 위다. */
    top(owner, look, at) {
        const { kit } = this.paintLayout(owner, look);
        if (!kit.mobile) {
            const story = this.deps.stageStory.objectTop(owner, look, at);
            if (story !== null) return story;
            const region = this.deps.stageRegion?.objectTop(owner, look, at);
            if (region != null) return region;
        }
        return at.y - kit.feet[1] * at.dot * kit.scale;
    }
}

export function createStageObjects(deps) {
    const instance = new StageObjects(deps);
    return Object.freeze({ ready: instance.ready.bind(instance), draw: instance.draw.bind(instance), outline: instance.outline.bind(instance), top: instance.top.bind(instance) });
}
