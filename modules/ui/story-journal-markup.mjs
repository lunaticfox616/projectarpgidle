import { playEpilogue } from './story-epilogue.mjs';

function narration(deps, scene) {
    const paragraphs = scene.lines.map(line => `<p>${deps.escapeHTML(deps._t(line))}</p>`);
    if (scene.id === 'act_6_end') {
        const origin = deps.STORY_CLASS_ORIGINS[deps.game.selectedClassId];
        if (origin?.crime && origin.exileNo) {
            const source = deps._t('(중정 판결록 제{number}호)', { number: origin.exileNo });
            paragraphs.splice(-1, 0, `<p>${deps.escapeHTML(deps._t('그가 남긴 판결록에 당신의 이름도 있었습니다.'))}</p>
                <blockquote class="story-scene-quote"><p>${deps.escapeHTML(deps._t(origin.crime))}</p><p class="story-scene-source">${deps.escapeHTML(source)}</p></blockquote>`);
        }
    }
    return paragraphs.join('');
}

export function sceneCopy({ deps }, scene) {
    const quote = typeof deps.STORY_SCENE_QUOTES === 'object' && scene.id ? deps.STORY_SCENE_QUOTES[scene.id] : null;
    const text = narration(deps, scene);
    if (!quote) return text;
    const spoken = `<blockquote class="story-scene-quote">${quote.lines.map(line => `<p>${deps.escapeHTML(deps._t(line))}</p>`).join('')}</blockquote>`;
    return quote.before ? spoken + text : text + spoken;
}

export function entryCopy({ deps }, entry) {
    const intro = entry.intro ? `<p>${deps.escapeHTML(deps._t(entry.intro))}</p>` : '';
    const source = entry.source ? `<p class="story-scene-source">${deps.escapeHTML(deps._t(entry.source))}</p>` : '';
    return `${intro}<blockquote class="story-scene-quote">${(entry.lines || []).map(line => `<p>${deps.escapeHTML(deps._t(line))}</p>`).join('')}${source}</blockquote>`;
}

export function sceneHeading({ deps }, scene) {
    const kicker = scene.act ? deps._t('액트 {act}', { act: scene.act }) : deps._t('프롤로그');
    const prefix = kicker + ', ', title = deps._t(scene.title);
    return { kicker, title: title.startsWith(prefix) ? title.slice(prefix.length) : title };
}

export function renderStoryTutorial(runtime, notice) {
    const { deps } = runtime, doc = deps.document;
    const scene = deps.STORY_JOURNAL_SCENES.find(row => 'story_' + row.id === notice.key);
    const overlay = doc.getElementById('tutorial-overlay');
    overlay.classList.toggle('is-epilogue', scene?.id === 'act_10_end');
    overlay.classList.toggle('is-story-scene', !!scene);
    overlay.classList.toggle('is-story-text', !!scene && !scene.image);
    doc.getElementById('tutorial-journal-preference').hidden = !scene || !scene.act;
    doc.getElementById('chk-hide-act-journal').checked = deps.game.settings.showActJournal === false;
    if (!scene) return false;
    const heading = sceneHeading(runtime, scene);
    doc.getElementById('tutorial-kicker').textContent = heading.kicker;
    doc.getElementById('tutorial-title').textContent = deps._t(heading.title);
    const body = doc.getElementById('tutorial-body');
    if (scene.id === 'act_10_end') playEpilogue(deps, body, scene);
    else {
        const art = scene.image ? `<img class="story-scene-art" src="${scene.image}" alt="${deps.escapeHTML(deps._t(scene.title))}" decoding="async">` : '';
        body.innerHTML = `${art}<div class="story-scene-copy">${scene.act ? narration(deps, scene) : sceneCopy(runtime, scene)}</div>`;
    }
    doc.getElementById('tutorial-open-btn').style.display = 'none';
    doc.getElementById('tutorial-dismiss-btn').textContent = deps._t('계속');
    return true;
}

export function journalReaderHtml(runtime, entry, pages) {
    const { deps } = runtime;
    return `<header class="journal-reader-head"><h2 id="journal-reader-title">${deps.escapeHTML(deps._t(entry.title))}</h2>
            <button type="button" autofocus data-journal-close>${deps._t('닫기')}</button></header>
            <div class="journal-reader-pages">${pages.map(scene => `<section class="journal-reader-page ${scene.image ? '' : 'is-text-only'}">
                ${scene.image ? `<img class="story-scene-art" src="${scene.image}" alt="${deps.escapeHTML(deps._t(scene.title))}" decoding="async" loading="lazy" width="1254" height="1254">` : ''}
                <div class="story-scene-copy">${pages.length > 1 ? `<h3>${deps.escapeHTML(deps._t(scene.title))}</h3>` : ''}${scene.entry ? entryCopy(runtime, scene.entry) : sceneCopy(runtime, scene)}</div>
            </section>`).join('')}</div>`;
}
