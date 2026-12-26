// Leave the last words with the hands. The journal and the first viewing share this scene.
function filmHtml(deps, scene) {
    const voice = deps.STORY_SCENE_QUOTES[scene.id].lines[0];
    const lines = [...scene.lines, voice].map(line => `<p>${deps.escapeHTML(deps._t(line))}</p>`).join('');
    return `<article class="epilogue">
        <div class="epilogue-stage"><img class="epilogue-hands" alt="" src="${scene.image}"></div>
        <div class="epilogue-words">${lines}</div>
        <div class="epilogue-tools">
            <button type="button" data-hold>${deps._t('일시정지')}</button>
            <button type="button" data-skip>${deps._t('건너뛰기')}</button>
        </div>
    </article>`;
}

// Only the panel owns this presentation. It never dismisses an alert, grants a
// journal entry or changes play time. Closing removes all animations with the node.
export function playEpilogue(deps, container, scene) {
    container.innerHTML = filmHtml(deps, scene);
    const film = container.querySelector('.epilogue');
    const hold = film.querySelector('[data-hold]'), skip = film.querySelector('[data-skip]');
    const reduce = deps.document.body.classList.contains('reduced-effects');
    const finish = () => {
        film.classList.remove('is-running', 'is-paused');
        film.classList.add('is-read');
        hold.hidden = true;
        skip.textContent = deps._t('다시 보기');
    };
    const start = () => {
        film.classList.remove('is-read', 'is-paused');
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
        if (event.animationName === 'epilogue-last') finish();
    };
    if (reduce || deps.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return finish();
    Promise.all(Array.from(film.querySelectorAll('img'), img => img.decode?.())).then(() => {
        if (film.isConnected && !film.classList.contains('is-read')) start();
    }, error => {
        deps.document.defaultView.console.warn('[story] 10막 삽화를 불러오지 못했습니다.', error);
        skip.hidden = true;
        finish();
    });
}
