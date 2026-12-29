/** The document flag includes native pause and visible rest as well as tab visibility. */
export function screenSleeping(document) {
    return document.hidden || document.documentElement?.dataset?.gameSuspended !== undefined;
}

/** Periodic UI work is not needed at the title or while the game is asleep. */
export function playingInterval(deps, callback, ms) {
    const { document, window } = deps;
    let handle = null;
    const stop = () => {
        if (handle !== null) deps.clearInterval(handle);
        handle = null;
    };
    const sync = () => {
        if (screenSleeping(document) || document.body.classList.contains('startup-active')) stop();
        else if (handle === null) handle = deps.setInterval(callback, ms);
    };
    window.addEventListener('project-idle:power',sync);
    window.addEventListener('project-idle:startup-visibility',sync);
    sync();
    return () => {
        stop();
        window.removeEventListener('project-idle:power',sync);
        window.removeEventListener('project-idle:startup-visibility',sync);
    };
}
