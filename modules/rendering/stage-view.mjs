/** Side-view layout policy and remembered facing. The entry passes settings; no game/save state is owned here. */
const PORTRAIT_ROOM_CAMERA = Object.freeze({ zoom: 1.8, columns: 6, floorRows: 4 });

class StageView {
    constructor(deps) {
        this.deps = deps;
        this.sides = new WeakMap();
        // Keep the local trial flag stable for this page, including the original leading-1 rule.
        this.stageByAddress = typeof deps.URLSearchParams === 'function' && ['localhost', '127.0.0.1', '[::1]'].includes(deps.location?.hostname)
            && /^1(?!\d)/.test(new deps.URLSearchParams(deps.location.search).get('stage') || '');
    }

    trial() { return this.stageByAddress; }
    rooms() { return typeof this.deps.actExplorationRoomPlans === 'object'; }
    depth() { return this.deps.STAGE_VIEW.depth; }
    anchorY() { return this.deps.STAGE_VIEW.anchorY; }

    /** Width in CSS pixels per cell. Explicit zoom wins; otherwise fit both the room and headroom. */
    tile(settings, width, height, rows) {
        const rule = this.deps.STAGE_VIEW.minColumns, narrow = width < rule.narrowBelow, columns = narrow ? rule.narrow : rule.wide;
        if (Number(settings.stageZoom)) return this.deps.STAGE_VIEW.heroTile * Number(settings.stageZoom);
        if (this.shortSplit()) {
            const depth = (rows || this.deps.STAGE_ROOMS.depth) * this.depth();
            return Math.max(16, Math.floor(Math.min(width / columns, height * 0.68 / depth)));
        }
        if (this.stacked()) return Math.floor(width / this.deps.STAGE_ROOMS.stacked.columns);
        const widest = Math.floor(Math.min(width / columns, rows ? this.tallestTile(width, height, rows) : Infinity));
        const free = this.deps.STAGE_VIEW.heroTile * Math.max(this.deps.STAGE_VIEW.minDot, widest / this.deps.STAGE_VIEW.heroTile);
        return narrow || this.phonePortrait(width, height) ? free : this.steppedTile(width, height, rows) || free;
    }

    /** Integer canvas-pixel steps on desktop; zero lets tile() use the continuous scale. */
    steppedTile(width, height, rows) {
        const rule = this.deps.STAGE_VIEW.tileSteps, step = rule.canvasPx / (typeof this.deps.uiDisplay === 'object' ? this.deps.uiDisplay.battleRenderScale : 1);
        const smallest = Math.ceil(this.deps.STAGE_VIEW.heroTile * this.deps.STAGE_VIEW.minDot / step);
        const byWidth = Math.max(smallest, Math.ceil(width / rule.maxColumns / step));
        const steps = rows ? Math.min(byWidth, Math.floor(this.tallestTile(width, height, rows, 0) / step)) : byWidth;
        return steps >= smallest && width / (steps * step) <= rule.maxColumns ? steps * step : 0;
    }

    /** Front edge of the floor as a share of viewport height, above the HUD. */
    floorShare(width, height) {
        const share = this.deps.STAGE_ROOMS.floorBottom;
        if (this.shortSplit()) return 0.9;
        if (this.stacked()) return 1 - (Math.floor(width / this.deps.STAGE_ROOMS.stacked.columns) + this.deps.STAGE_ROOMS.sideHudGap) / height;
        if (this.phonePortrait(width, height)) return Math.max(share.narrow, 1 - this.deps.STAGE_ROOMS.phoneClear / height);
        return width >= this.deps.STAGE_VIEW.minColumns.narrowBelow ? Math.min(share.wide, 1 - this.deps.STAGE_ROOMS.hudClear / height) : share.narrow;
    }

    // A side HUD leaves the front of the arena clear. Size the giant against this same floor line.
    roomFloorShare(width, height) {
        const { uiDisplay, STAGE_VIEW, STAGE_ROOMS } = this.deps;
        if (!uiDisplay?.battleHudAtSide || uiDisplay.mobileSplitBattle) return this.floorShare(width, height);
        const gap = STAGE_VIEW.heroTile * STAGE_VIEW.minDot + STAGE_ROOMS.sideHudGap;
        return Math.max(0, Math.min(STAGE_ROOMS.floorBottom.sideHud, 1 - gap / height));
    }

    /** 16px판의 짧은 가로 전장은 탐험 칸과 뒷벽이 함께 보이도록 높이에 맞춘다. */
    shortSplit() { return !!this.deps.uiDisplay?.mobileSplitBattle && this.deps.uiDisplay.battleHudAtSide; }

    /** Match the mobile battle layout without allocating a media query every frame. */
    stacked() {
        const body = this.deps.document?.body;
        const { innerHeight, innerWidth } = this.deps.window ?? {};
        return Boolean(body?.dataset?.uiSkin === 'rift' && body.classList?.contains('mobile-battle-tab')
            && (innerHeight >= innerWidth || innerHeight >= 601 * this.deps.uiDisplay?.factor));
    }

    phonePortrait(width, height) {
        return height > width && width <= this.deps.STAGE_ROOMS.phoneWidth;
    }

    portraitCameraEnabled() {
        const window = this.deps.window;
        return this.deps.mobilePixelLabArt === true && window?.innerHeight > window?.innerWidth && this.stacked();
    }

    /** 세로 일반방의 카메라는 가로 여섯 칸과 머리 위 공간을 확보한다. */
    portraitRoomTile(tile, width, height, rows) {
        const { zoom, columns, floorRows } = PORTRAIT_ROOM_CAMERA;
        const limit = Math.floor(Math.min(width / columns, this.tallestTile(width, height, Math.min(rows, floorRows))));
        return Math.max(tile, Math.min(Math.round(tile * zoom), limit));
    }

    tallestTile(width, height, rows, top = this.deps.STAGE_VIEW.headroom.top) {
        const room = this.deps.STAGE_VIEW.headroom, floor = height * this.floorShare(width, height);
        return (floor - top) / (rows * this.deps.STAGE_VIEW.depth + room.dots / this.deps.STAGE_VIEW.heroTile);
    }

    /** Up/down movement retains the most recent side-facing row. */
    facing(unit, direction) {
        if (direction === 'east' || direction === 'west') this.sides.set(unit, direction);
        return this.sides.get(unit) || 'west';
    }
}

export function createStageView(deps) {
    const view = new StageView(deps);
    return Object.freeze({
        trial: view.trial.bind(view), rooms: view.rooms.bind(view), depth: view.depth.bind(view),
        tile: view.tile.bind(view), steppedTile: view.steppedTile.bind(view), floorShare: view.floorShare.bind(view),
        roomFloorShare: view.roomFloorShare.bind(view),
        stacked: view.stacked.bind(view), phonePortrait: view.phonePortrait.bind(view), tallestTile: view.tallestTile.bind(view),
        portraitCameraEnabled: view.portraitCameraEnabled.bind(view), portraitRoomTile: view.portraitRoomTile.bind(view),
        anchorY: view.anchorY.bind(view), facing: view.facing.bind(view)
    });
}
