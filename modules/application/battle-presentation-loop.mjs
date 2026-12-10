import { battlePresentationSuspended } from '../ui/battle-presentation-gates.mjs';

/** Owns the drawing RAF. The separate foreground application owns elapsed combat time and gameplay ticks. */
export class BattlePresentationLoop {
    constructor(deps, preview) {
        this.deps = deps; this.preview = preview; this.handle = null; this.lastDrawAt = 0; this.active = true;
        // Keep this callback identical to the public gameLoop used by visual capture tools.
        this.tick = this.tick.bind(this);
    }

    throttle(frameNow) {
        const exploration = !!this.deps.explorationState.current(this.deps.game);
        const interval = exploration ? this.deps.display.explorationFrameMs : this.deps.display.battleFrameMs;
        const elapsed = frameNow - this.lastDrawAt;
        if (elapsed + .5 < interval) return;
        this.lastDrawAt = exploration ? this.lastDrawAt + Math.max(1, Math.floor((elapsed + .5) / interval)) * interval : frameNow;
        this.preview.updateVisibility();
        // PiP renders and copies on its adaptive timer; avoid copying again on the main RAF.
        const began = this.deps.now();
        if (this.deps.renderBattlefield(false, interval)) this.deps.frameStats.noteBattleDraw(began, this.deps.now(), interval);
    }

    schedule() {
        if (!this.active || this.handle !== null || this.deps.startupOpen()) return;
        this.handle = this.deps.requestFrame(this.tick);
    }
    presentPhaseBreak() {
        const run = this.deps.game.atlas?.run;
        if (run?.phaseBreak) {
            this.deps.addBattleFx('phaseBreak',{...run.phaseBreak,duration:320});
            this.deps.addBattleFx('statusText',{text:this.deps._t('결실'),color:'#d8b77a',duration:900,bodyCue:true});
            delete run.phaseBreak;
        }
    }
    presentThreadDrops() {
        const queue = this.deps.explorationState.groundLoot.viewFloor(this.deps.game)?.lootEvents;
        if (!queue?.length) return;
        const now = this.deps.getCombatTime();
        while (queue.length && queue[0].landAt <= now) {
            const row = queue.shift();
            const rare = row.tier >= 4;
            this.deps.playUiFeedbackSound(rare ? 'threadRing' : 'threadPluck');
            if (row.beam) this.deps.addBattleFx('threadLanding', {duration:240});
        }
    }

    passiveTree() {
        if (!this.deps.document.getElementById('tab-char').classList.contains('active')) return;
        if (!this.deps.shouldRedrawTree()) return;
        this.deps.passiveScene.resizePassiveTreeCanvas(false);
        this.deps.drawTree();
    }

    tick(frameNow = this.deps.now()) {
        this.handle = null;
        if (!this.active) return;
        try {
            if (battlePresentationSuspended(this.deps)) return;
            if (!this.deps.game.isGuideReplay) {
                this.deps.explorationFrame(frameNow);
                this.presentThreadDrops();
                this.presentPhaseBreak();
                this.deps.explorationUi.render();
                this.deps.showTutorial();
                this.deps.deathOverlay.flushPending();
            }
            this.passiveTree();
            if (!this.deps.game.isGuideReplay) this.throttle(frameNow);
        } catch (error) {
            this.deps.console.error('gameLoop error:', error);
            this.deps.recover();
        } finally {
            this.schedule();
        }
    }

    stop() {
        if (this.handle !== null) this.deps.cancelFrame(this.handle);
        this.handle = null;
    }

    dispose() { this.active = false; this.stop(); this.lastDrawAt = 0; }
}
