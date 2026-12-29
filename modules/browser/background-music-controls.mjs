import { screenSleeping } from './screen-activity.mjs';

/** Browser events are installed explicitly. Cleanup owns the interval and these exact listeners. */
export function installBackgroundMusicControls(environment, music, controls) {
    const { document, window } = environment, listeners = [];
    const listen = (target, name, handler) => {
        target.addEventListener(name, handler);
        listeners.push(() => target.removeEventListener(name, handler));
    };
    listen(document, 'input', event => {
        if (!event.target.matches?.('[data-bgm-volume]')) return;
        controls.setVolume(event.target.valueAsNumber);
        controls.syncVolume(); music.tick();
    });
    listen(document, 'change', event => {
        if (event.target.matches?.('[data-bgm-volume]')) controls.saveVolume();
    });
    const live = handler => event => { if (!event.detail?.background) handler(); };
    listen(window, 'project-idle:encounter-finished', live(() => music.duck(2200)));
    listen(window, 'project-idle:player-defeated', live(() => music.duck(2000)));
    listen(window, 'project-idle:movement-started', live(music.leaveZone));
    listen(window, 'project-idle:startup-visibility', controls.syncVolume);
    let interval = null;
    const sync = () => {
        if (interval !== null) environment.cancelRepeat(interval);
        interval = screenSleeping(document) ? null : environment.repeat(music.tick, 1000);
        music.tick();
    };
    listen(window, 'project-idle:power', sync);
    sync();
    let disposed = false;
    return () => {
        if (disposed) return;
        disposed = true;
        if (interval !== null) environment.cancelRepeat(interval);
        listeners.splice(0).forEach(remove => remove());
        music.dispose();
    };
}
