// Pictures of the loop cinematic. Loading starts when the loop card shows (or at the latest when the reset runs); a picture that
// has not arrived is skipped by the scenes, never waited for.
import { regionUrl, ACT1_REGION } from './loop-cinematic-snapshot.mjs';
import { MOBILE_ROOT_DIR, mobileRootRevision, stageArtMode } from '../common/stage-art-scale.mjs';

export const BACKDROPS = Object.freeze({ A: 'assets/ui/loop-pixel-abyss.webp', B: 'assets/ui/loop-pixel-rewind.webp' });

export class LoopCinematicAssets {
    constructor(deps) {
        this.deps = deps;
        this.images = new Map();
        this.act1Canvas = null;
        this.pixels = new Map();
    }

    load(key, url) {
        if (this.images.has(key)) return this.images.get(key);
        const img = new this.deps.Image();
        img.decoding = 'async';
        img.src = url;
        this.images.set(key, img);
        return img;
    }

    /** The picture when it has arrived, else null. */
    ready(key) {
        const img = this.images.get(key);
        return img && img.complete && img.naturalWidth > 0 ? img : null;
    }

    loadAct1() {
        const { STAGE_SCENES: art, window } = this.deps;
        const biome = art?.biomes?.root;
        if (!biome) return;
        const small = stageArtMode(window.location, window.URLSearchParams, window.document.documentElement.dataset.stageArt) === 'mobile-pixellab';
        const dir = art.path + (small ? MOBILE_ROOT_DIR : biome.dir);
        const picture = file => dir + file + '?v=' + art.version + (small ? mobileRootRevision(file) : '');
        this.load('act1:far', picture(biome.far.rooms.entry));
        this.load('act1:floor', picture(biome.floor.files[0]));
    }

    loadRegion(id) {
        if (id === ACT1_REGION) this.loadAct1();
        else if (id) this.load('region:' + id, regionUrl(this.deps, id));
    }

    loadHero(sheet) { if (sheet) this.load('hero:' + sheet.key, sheet.url); }

    /** Starts every picture a snapshot needs. */
    preload(snapshot, extraSheets = []) {
        this.load('A', BACKDROPS.A);
        this.load('B', BACKDROPS.B);
        this.loadAct1();
        this.loadRegion(snapshot.region);
        snapshot.rewind.forEach(id => this.loadRegion(id));
        this.loadHero(snapshot.hero);
        extraSheets.forEach(sheet => this.loadHero(sheet));
    }

    region(id) {
        return id === ACT1_REGION ? this.act1() : this.ready('region:' + id);
    }

    hero(sheet) { return sheet ? this.ready('hero:' + sheet.key) : null; }

    /** Keep the shaft of light clear at the centre of the well where the core lands. */
    act1() {
        if (this.act1Canvas) return this.act1Canvas;
        const far = this.ready('act1:far'), floor = this.ready('act1:floor');
        if (!far || !floor) return null;
        const b = this.deps.STAGE_SCENES.biomes.root, ground = 364, canvas = this.deps.document.createElement('canvas');
        canvas.width = b.far.width;
        canvas.height = ground + b.floor.top + b.floor.height;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.fillStyle = b.sky;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(far, 0, ground + b.far.bottom + 1 - b.far.height);
        ctx.drawImage(floor, 0, ground);
        canvas.groundY = ground;
        this.act1Canvas = canvas;
        return canvas;
    }

    /** One idle frame's opaque dots (read once per sheet and frame, for the dissolve and the motes). */
    framePixels(sheet, img, frame) {
        const key = sheet.key + ':' + frame;
        if (this.pixels.has(key)) return this.pixels.get(key);
        const canvas = this.deps.document.createElement('canvas');
        canvas.width = sheet.w;
        canvas.height = sheet.h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, frame * sheet.w, 0, sheet.w, sheet.h, 0, 0, sheet.w, sheet.h);
        const data = ctx.getImageData(0, 0, sheet.w, sheet.h).data, px = [];
        let minY = sheet.h;
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] <= 8) continue;
            const at = (i - 3) / 4, y = Math.floor(at / sheet.w);
            px.push({ x: at % sheet.w, y, i: i - 3 });
            minY = Math.min(minY, y);
        }
        const out = { data, px, minY, canvas, ctx, image: ctx.createImageData(sheet.w, sheet.h), th: {} };
        this.pixels.set(key, out);
        return out;
    }

    /** Lets the decoded pictures go (a dozen full room pictures are tens of megabytes); the next loop loads them again. */
    dispose() {
        this.images.clear();
        this.pixels.clear();
        this.act1Canvas = null;
    }
}
