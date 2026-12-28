// The hero has already spoken in battle. One caption per illustration, including the final journal line.
function filmHtml(deps, scene) {
    const lines = [...scene.lines, ...deps.STORY_SCENE_QUOTES[scene.id].lines].map(line => `<p>${deps.escapeHTML(deps._t(line))}</p>`).join('');
    const panels = ['branch','seed','well','return'].map(name =>
        `<div class="epilogue-cut is-${name}"><img alt="" src="${scene.image}"></div>`).join('');
    return `<article class="epilogue">
        <div class="epilogue-page">
            <div class="epilogue-stage" aria-hidden="true">${panels}</div>
            <div class="epilogue-words">${lines}</div>
        </div>
        <div class="epilogue-tools">
            <button type="button" class="psd-btn" data-hold hidden>${deps._t('일시정지')}</button>
            <button type="button" class="psd-btn" data-skip>${deps._t('건너뛰기')}</button>
        </div>
    </article>`;
}

// Only the panel owns this presentation. It never dismisses an alert, grants a
// journal entry or changes play time. Closing removes all animations with the node.
export function playEpilogue(deps, container, scene) {
    container.innerHTML = filmHtml(deps, scene);
    const film = container.querySelector('.epilogue');
    const hold = film.querySelector('[data-hold]'), skip = film.querySelector('[data-skip]');
    const reduce = deps.document.body.classList.contains('reduced-effects')
        || deps.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const proceed = container.closest('#tutorial-overlay')?.querySelector('#tutorial-dismiss-btn');
    const finish = (linger = false) => {
        const onControl = film.contains(deps.document.activeElement);
        film.classList.remove('is-running', 'is-paused');
        film.classList.add('is-read');
        film.classList.toggle('is-final', linger);
        hold.hidden = true;
        skip.textContent = deps._t('다시 보기');
        if (onControl) (proceed ?? skip).focus();
    };
    const start = () => {
        film.classList.remove('is-read', 'is-paused', 'is-final');
        film.classList.add('is-running');
        hold.hidden = false;
        hold.textContent = deps._t('일시정지');
        skip.textContent = deps._t('건너뛰기');
    };
    hold.onclick = () => {
        const paused = film.classList.toggle('is-paused');
        hold.textContent = paused ? deps._t('계속하기') : deps._t('일시정지');
    };
    skip.onclick = () => film.classList.contains('is-read') ? start() : finish();
    film.onanimationend = event => {
        if (event.animationName === 'epilogue-last' && !event.pseudoElement) finish(true);
    };
    if (reduce) finish();
    Promise.all(Array.from(film.querySelectorAll('img'), img => img.decode?.())).then(() => {
        if (film.isConnected && !film.classList.contains('is-read')) start();
    }, error => {
        if (!film.isConnected) return;
        film.classList.add('no-art');
        deps.document.defaultView.console.warn('[story] 10막 삽화를 불러오지 못했습니다.', error);
        skip.hidden = true;
        finish();
    });
}
