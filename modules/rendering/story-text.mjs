import { FADE_IN_MS, FADE_OUT_MS, LINE } from './story-presentation-values.mjs';
import { ease } from './entrance-timing.mjs';
import { letterbox, vignette } from './cinema-frame.mjs';
import { drawBossVictoryCaption } from './boss-victory-caption.mjs';

/** 2026-11-19 연출 보강: 액트 제목 뒤의 그늘, 주인공이 이야기에 멈춰 선 동안의 얇은 띠와 그늘. */
const FRAME = Object.freeze({ cardShade: 0.2, storyBar: 0.04, storyShade: 0.18, fill: '#050403' });

class StoryText {
    constructor(deps) {
        this.deps = deps;
        this.FADE_IN_MS = FADE_IN_MS;
        this.FADE_OUT_MS = FADE_OUT_MS;
        this.LINE = LINE;
        this.storyFont = () => this.deps.i18n.fontFamily("'Galmuri14', 'Galmuri11'");
        this.rich = () => this.deps.uiDisplay.richPresentation() && !this.deps.uiDisplay.reducedEffects();
    }
    opacity(age, showMs) {
        return Math.max(0, Math.min(1, age / this.FADE_IN_MS, (showMs - age) / this.FADE_OUT_MS));
    }

    band(ctx, view) {
        const shade = ctx.createLinearGradient(0, view.top - view.size * 1.4, 0, view.top + view.size * 1.8);
        shade.addColorStop(0, 'rgba(6,8,10,0)');
        shade.addColorStop(0.5, 'rgba(6,8,10,0.62)');
        shade.addColorStop(1, 'rgba(6,8,10,0)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, view.top - view.size * 1.4, view.width, view.size * 3.2);
    }

    /** The rules beside the kicker grow from the kicker outward over the card's fade-in (full width at once when not rich). */
    kicker(card, ctx, view) {
        const half = view.size * 2.4 * (this.rich() ? ease((view.now - card.startAt) / this.FADE_IN_MS) : 1);
        ctx.font = `${this.deps.pixelFontSize(view.size * 0.5, 15)}px ${this.storyFont()}`;
        ctx.fillStyle = card.style.kickerColour;
        this.deps.drawCrispCanvasText(ctx, card.kicker, view.x, view.top - view.size * 0.55);
        const gap = ctx.measureText(card.kicker).width / 2 + view.size * 0.5;
        ctx.fillRect(Math.round(view.x - gap - half), Math.round(view.top - view.size * 0.72), Math.round(half), 1);
        ctx.fillRect(Math.round(view.x + gap), Math.round(view.top - view.size * 0.72), Math.round(half), 1);
    }

    title(card, ctx, view) {
        // 글은 갈무리14의 제 크기(15px의 정수배), 테는 짝수 폭: 사이 크기와 홀수 폭 테는 도트가 번졌다(2026-10-21).
        ctx.font = `${this.deps.pixelFontSize(view.size, 15)}px ${this.storyFont()}`;
        ctx.lineWidth = 2 * Math.max(2, Math.round(view.size * 0.08));
        ctx.strokeStyle = 'rgba(8,6,4,0.9)';
        this.deps.drawCrispCanvasText(ctx, this.deps._t(card.title), view.x, view.top + view.size * 0.5, 'strokeText');
        ctx.fillStyle = card.style.titleColour;
        this.deps.drawCrispCanvasText(ctx, this.deps._t(card.title), view.x, view.top + view.size * 0.5);
    }

    drawTitleCard(card, ctx, width, height, now) {
        const size = Math.round(Math.max(20, Math.min(34, Math.min(width, height) * 0.04)));
        const view = { x: Math.round(width / 2), top: Math.round(height * 0.2), size, width, now };
        ctx.save();
        ctx.globalAlpha = this.opacity(now - card.startAt, card.style.showMs);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (this.rich()) vignette(ctx, { width, height }, FRAME.cardShade);
        this.band(ctx, view);
        this.kicker(card, ctx, view);
        this.title(card, ctx, view);
        ctx.restore();
    }

    /** Thin bars and a soft shade while the hero stands for the story. open: 0..1 (already eased by the caller). */
    drawStoryFrame(ctx, scene, open) {
        if (!(open > 0)) return;
        ctx.save();
        vignette(ctx, scene, FRAME.storyShade * open);
        letterbox(ctx, scene, { bar: scene.height * FRAME.storyBar * open, fill: FRAME.fill });
        ctx.restore();
    }

    storyLineRows(ctx, text, width) {
        const rows = [];
        for (const word of text.split(' ')) {
            const last = rows.length ? `${rows[rows.length - 1]} ${word}` : null;
            if (last !== null && ctx.measureText(last).width <= width) rows[rows.length - 1] = last;
            else if (ctx.measureText(word).width <= width) rows.push(word);
            else this.wrapLongWord(ctx, word, width, rows);
        }
        return rows;
    }

    wrapLongWord(ctx, word, width, rows) {
        let part = '';
        for (const glyph of word) {
            if (part && ctx.measureText(part + glyph).width > width) { rows.push(part); part = ''; }
            part += glyph;
        }
        rows.push(part);
    }

    storyLineLayout(speech, ctx, width) {
        if (speech.line.layoutFor !== width) {
            const rows = this.storyLineRows(ctx, speech.line.text, width);
            speech.line.layout = { rows, widest: Math.ceil(Math.max(...rows.map(row => ctx.measureText(row).width))) };
            speech.line.layoutFor = width;
        }
        return speech.line.layout;
    }

    // Keep both turns above the taller speaker and the loot row between them. The tail stays on the current speaker.
    conversationAnchor(speech, scene) {
        const head = speech.npcHead;
        const hero = this.deps.getHeroHeadY(scene.now) ?? scene.light.y;
        return { x: speech.line.who === 'npc' ? head.x : scene.light.x,
            y: Math.min(head.y, hero - 18, scene.light.y - 1.55 * scene.tileW) };
    }

    heroAnchor(line, scene) {
        const y = (this.deps.getHeroHeadY(scene.now) ?? scene.light.y - 82 * this.deps.HERO_SIZE_SCALE) - 18;
        const space = line.key === 'class' && scene.storyCue ? scene.tileW * 1.8 : 0;
        return { x: scene.light.x, y: Math.min(y, scene.light.y - space) };
    }

    storyAnchor(speech, scene) {
        if (speech.line.woodsman) return this.deps.woodsmanView.speechAnchor(speech.line.woodsman);
        if (speech.npcHead && (speech.line.who === 'npc' || speech.line.key === 'reply')) return this.conversationAnchor(speech, scene);
        if (speech.line.who === 'hero') return this.heroAnchor(speech.line, scene);
        if (speech.line.who !== 'boss') return null;
        const entry = scene.layout.find(row => row.drawn && row.enemy.id === speech.line.bossId);
        return entry ? { x: entry.x, y: entry.y - this.deps.getEnemyFieldBarLift(entry.enemy) - 10 } : null;
    }

    storyBubbleFrame(speech, ctx, box, tipX) {
        ctx.fillStyle = 'rgba(12,10,12,0.92)';
        ctx.strokeStyle = speech.line.colour;
        ctx.lineWidth = 1;
        ctx.fillRect(box.x, box.y, box.w, box.h);
        ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
        ctx.beginPath();
        ctx.moveTo(tipX - 6, box.y + box.h - 0.5);
        ctx.lineTo(tipX, box.y + box.h + 7);
        ctx.lineTo(tipX + 6, box.y + box.h - 0.5);
        ctx.fill();
        ctx.stroke();
    }

    drawStoryBubble(speech, ctx, view, anchor) {
        // On a small canvas the guide stands on the right and points to the left side of the room.
        const aside = view.width < 500 && speech.line.who === 'npc' && anchor.x > view.width * .53;
        const pad = aside ? 5 : Math.round(view.size * .6), rowH = Math.round(view.size * (aside ? 1.26 : 1.45));
        const limit = Math.min(view.width - 32, view.size * this.LINE.bubbleChars);
        const space = Math.max(2, Math.floor((anchor.y - pad * 2 - 15) / rowH));
        const wrap = aside ? Math.max(view.width * .54, 1.12 * ctx.measureText(speech.line.text).width / space) : limit;
        const { rows, widest } = this.storyLineLayout(speech, ctx, Math.floor(Math.min(limit, wrap)));
        const w = widest + pad * 2, h = rows.length * rowH + pad * 2;
        const x = Math.round(Math.min(Math.max(8, anchor.x - w / 2), view.width - w - 8)), y = Math.round(Math.max(8, anchor.y - h - 7));
        this.storyBubbleFrame(speech, ctx, { x, y, w, h }, Math.round(Math.min(Math.max(x + 12, anchor.x), x + w - 12)));
        ctx.fillStyle = '#efe7d6';
        rows.forEach((row, index) => this.deps.drawCrispCanvasText(ctx, row, x + w / 2, y + pad + rowH * (index + 0.5)));
    }

    // The desktop map crest occupies the top margin of its HUD shell. A side map on a narrow
    // landscape screen or a detached phone bar leaves the canvas clear. Read geometry once per line.
    bandLimit(ctx, height) {
        const floor = height - 13;
        const panel = this.deps.document?.getElementById('act-exploration-panel');
        if (!panel?.offsetWidth) return floor;
        const canvas = ctx.canvas.getBoundingClientRect();
        const map = panel.getBoundingClientRect();
        const middle = canvas.left + canvas.width / 2;
        if (!canvas.height || middle < map.left || middle > map.right) return floor;
        const top = (panel.closest('.player-hud-shell') || panel).getBoundingClientRect().top;
        if (top <= canvas.top || top >= canvas.bottom) return floor;
        return Math.min(floor, Math.floor((top - canvas.top) * height / canvas.height) - 8);
    }

    // A ranged kill can leave the hero on the very front row. Choose a free edge once per
    // line, so settling from the killing blow never makes subtitles jump across the scene.
    battleBandTop(ctx, line, view, count) {
        const layout = `${view.width}:${view.height}:${count}`;
        if (line.bandLayout === layout) return line.bandTop;
        const height = count * 1.5 * view.size;
        const limit = this.bandLimit(ctx, view.height);
        const compact = view.width < 600 || view.height < 420;
        const bottom = Math.min(limit, compact ? view.height - 19 : view.height * .69);
        let top = bottom - height;
        if (view.scene.storyCue?.ended) {
            const { light, screen } = view.scene;
            const feet = (screen ? screen.project(light) : light).y;
            const below = Math.max(top, feet + (view.caption ? 17 : 4));
            top = below + height <= limit ? below : this.oppositeEdge(view, limit, height);
        }
        line.bandTop = Math.round(top);
        line.bandLayout = layout;
        return line.bandTop;
    }

    oppositeEdge(view, limit, height) {
        if (view.scene.storyCue.parley) return limit - height;
        return view.size * 2.85;
    }

    drawStoryBand(speech, ctx, view) {
        const rows = this.storyLineLayout(speech, ctx, Math.min(view.width - view.size * 3, view.size * 34)).rows.slice(0, this.LINE.maxRows);
        if (view.battle) view.top = this.battleBandTop(ctx, speech.line, view, rows.length);
        const top = view.top - view.size * 2, height = view.size * (rows.length * 1.5 + 3);
        const shade = ctx.createLinearGradient(0, top, 0, top + height);
        [[0, 0], [0.25, 0.66], [0.75, 0.66], [1, 0]].forEach(([at, alpha]) => shade.addColorStop(at, `rgba(6,8,10,${alpha})`));
        ctx.fillStyle = shade;
        ctx.fillRect(0, top, view.width, height);
        if (view.caption || (!view.battle && speech.line.who !== 'narration')) this.storyBandSpeaker(speech, ctx, view);
        ctx.font = `${this.deps.pixelFontSize(view.size, 15)}px ${this.storyFont()}`;
        ctx.lineWidth = 2 * Math.max(2, Math.round(view.size * 0.1));
        ctx.strokeStyle = 'rgba(8,6,4,0.9)';
        ctx.fillStyle = speech.line.who === 'narration' ? '#d9cdb0' : '#efe7d6';
        rows.forEach((row, index) => {
            const y = view.top + view.size * (0.9 + index * 1.5);
            this.deps.drawCrispCanvasText(ctx, row, view.x, y, 'strokeText');
            this.deps.drawCrispCanvasText(ctx, row, view.x, y);
        });
    }

    storyBandSpeaker(speech, ctx, view) {
        ctx.font = `${this.deps.pixelFontSize(view.size * 0.8, 12)}px ${this.deps.i18n.fontFamily("'Galmuri11'")}`;
        ctx.fillStyle = view.caption ? '#f2d38c' : speech.line.colour;
        this.deps.drawCrispCanvasText(ctx, view.caption || speech.line.speaker, view.x, view.top - view.size * 0.6);
    }

    /** Runs draw(project) without the stage camera while it is zoomed (scene.screen, 2026-11-19): text keeps its size and pixel grid,
     * and project maps a world point (a speaker's head) to where it shows. Without a camera draw runs as it is. */
    onScreen(ctx, scene, draw) {
        if (!scene.screen) return draw(point => point);
        ctx.save();
        scene.screen.enter(ctx);
        const result = draw(scene.screen.project);
        ctx.restore();
        return result;
    }

    drawStoryLine(speech, ctx, scene) {
        if (speech.line.revive) this.deps.bossRevive.draw(ctx, scene, speech.line.revive, scene.now - speech.line.startAt, speech.line.showMs);
        this.onScreen(ctx, scene, project => this.drawStoryWords(speech, ctx, scene, project(this.storyAnchor(speech, scene))));
    }

    victoryCaption(line, scene) {
        if (line.caption) return this.deps._t(line.caption);
        if (scene.storyCue) return line.who === 'boss' ? line.speaker : '';
        return this.deps._t('{name} 처치', { name: line.speaker });
    }

    drawStoryWords(speech, ctx, scene, anchor) {
        const size = Math.round(Math.max(13, Math.min(18, Math.min(scene.width, scene.height) * 0.022)));
        // Leave the back of the floor visible under a two-line inscription, even in a deep trial room.
        const top = speech.line.who === 'stele' ? Math.max(size * 1.8, scene.height * .095) : scene.height * .2;
        const view = { x: Math.round(scene.width / 2), top: Math.round(top), size, width: scene.width };
        ctx.save();
        ctx.globalAlpha = this.opacity(scene.now - speech.line.startAt, speech.line.showMs);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `${this.deps.pixelFontSize(size, 15)}px ${this.storyFont()}`;
        if (speech.line.key === 'defeat') {
            const font = this.storyFont();
            const caption = this.victoryCaption(speech.line, scene);
            if (scene.storyCue) this.drawStoryBand(speech, ctx, { ...view, battle: true, height: scene.height, scene, caption });
            else {
                ctx.font = `15px ${font}`;
                const layout = this.storyLineLayout(speech, ctx, Math.min(520, scene.width - 20) - 24);
                drawBossVictoryCaption(ctx, scene, caption, layout.rows, font);
            }
        } else if (speech.line.bossId != null) this.drawStoryBand(speech, ctx, { ...view, battle:true, height:scene.height, scene });
        else if (anchor) this.drawStoryBubble(speech, ctx, view, anchor);
        else this.drawStoryBand(speech, ctx, view);
        ctx.restore();
    }
}
export function createStoryText(deps) {
    const view=new StoryText(deps);
    return Object.freeze({ drawTitleCard:view.drawTitleCard.bind(view), drawStoryLine:view.drawStoryLine.bind(view), drawStoryFrame:view.drawStoryFrame.bind(view), onScreen:view.onScreen.bind(view), rich:view.rich });
}
