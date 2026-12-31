import { battlePresentationSuspended } from '../ui/battle-presentation-gates.mjs';

/** Owns the drawing RAF. The separate foreground application owns elapsed combat time and gameplay ticks. */
export class BattlePresentationLoop {
    constructor(deps, preview) {
        this.deps = deps; this.preview = preview; this.handle = null; this.lastDrawAt = 0; this.active = true;
        // Keep this callback identical to the public gameLoop used by visual capture tools.
        this.tick = this.tick.bind(this);
    }

    throttle(frameNow) {
        // A 50 ms preview cadence must not be rounded up to two 33 ms exploration frames.
        if (this.preview.handlesFrame(frameNow)) return;
        const exploration = !!this.deps.explorationState.current(this.deps.game);
        const interval = exploration ? this.deps.display.explorationFrameMs : this.deps.display.battleFrameMs;
        const elapsed = frameNow - this.lastDrawAt;
        if (elapsed + .5 < interval) return;
        this.lastDrawAt = exploration ? this.lastDrawAt + Math.max(1, Math.floor((elapsed + .5) / interval)) * interval : frameNow;
        const began = this.deps.now();
        if (this.deps.renderBattlefield(false, interval)) this.deps.frameStats.noteBattleDraw(began, this.deps.now(), interval);
    }

    schedule() {
        if (!this.active || this.handle !== null || this.deps.startupOpen() || this.deps.document.hidden
            || this.deps.background.appInactive || this.deps.background.rest?.waiting) return;
        this.handle = this.deps.requestFrame(this.tick);
    }

    // Read only transitions between consecutive foreground frames. Never replay
    // changes made by offline settlement, loading a save or returning to a hidden tab.
    presentRunSounds(frameNow) {
        const owner = this.deps.game, colony = owner.colony, rift = owner.voidRift;
        const wave = colony?.inRun && colony.wave;
        const live = !owner.isBackgroundCalculation && !this.deps.document.hidden;
        if (live && this.soundOwner === owner && frameNow - this.soundAt < 400) {
            this.runSoundChanges(wave, colony, rift);
        }
        this.soundOwner = live ? owner : null;
        this.soundAt = frameNow;
        this.wave = wave;
        this.coreHp = wave && colony.coreHp;
        this.rememberRift(rift);
    }

    rememberRift(rift) {
        this.riftActive = rift?.active;
        this.breaches = rift?.breachClears;
    }

    runSoundChanges(wave, colony, rift) {
        if (wave && wave !== this.wave) this.deps.playUiFeedbackSound('colonyWave');
        else if (wave && colony.coreHp > 0 && colony.coreHp < this.coreHp) this.deps.playUiFeedbackSound('colonyCoreHit');
        if (!rift) return;
        if (rift.active && !this.riftActive) this.deps.playUiFeedbackSound('riftOpen');
        if (rift.breachClears > this.breaches) this.deps.playUiFeedbackSound('riftGaugeFull');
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
        for (let i = 0; i < queue.length;) {
            if (queue[i].landAt > now) { i++; continue; }
            const [row] = queue.splice(i, 1);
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
                this.presentRunSounds(frameNow);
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
