'use strict';

const fs = require('node:fs');
const path = require('node:path');
const postcss = require('postcss');
const files = fs.readdirSync('css', { recursive: true }).filter(file => file.endsWith('.css'));
const { verifyDirectorOverlay } = require('./lib/director-overlays');
const counts = { files: files.length, roots: 0, tokens: 0, important: 0, byFile: {} };

/** The compounds after a selector's last ':has(...)': Chrome merges them from every such rule into one invalidation set that runs
 * whenever any :has() state may change (a body :has() rule makes that nearly every DOM write). A bare tag there (button, span)
 * restyled every element of that tag: the inventory's hundreds of cell buttons every frame with a window open (2026-10-07). */
function bareTagAfterHas(selector) {
    const at = selector.lastIndexOf(':has(');
    if (at < 0) return null;
    let depth = 0, end = at + 4;
    for (; end < selector.length; end++) {
        if (selector[end] === '(') depth++;
        else if (selector[end] === ')' && --depth === 0) break;
    }
    const rest = selector.slice(end + 1).replace(/:{1,2}[\w-]+(\([^)]*\))?/g, '');
    return rest.split(/[\s>+~]+/).find(compound => /^[a-z][a-z0-9-]*$/i.test(compound)) || null;
}

/** A :has() on body, html or :root asks about the whole page: Chrome re-checks it on nearly every DOM write, and rules that style a
 * box rewritten often (the item tooltip) re-ran each one over the whole document: 2 ms per tooltip text on a PC, 3 ms on a phone
 * (2026-12-11, docs/ui-display.md). modules/browser/body-marks.mjs mirrors such page states onto body classes (shows-...) for the stylesheet to read. */
function pageHas(selector) {
    let depth = 0, compound = 0;
    for (let index = 0; index < selector.length; index++) {
        const char = selector[index];
        if (char === '(') depth++;
        else if (char === ')') depth--;
        else if (depth === 0 && /[\s>+~]/.test(char)) compound = index + 1;
        if (!selector.startsWith(':has(', index)) continue;
        const before = selector.slice(compound, index);
        if (/^(?:body|html)(?![\w-])|:root(?![\w-])/.test(before)) return true;
    }
    return false;
}
const usedMarks = new Set();

for (const file of files) {
    const ast = postcss.parse(fs.readFileSync(path.join('css', file), 'utf8'), { from: file });
    ast.walkRules(rule => {
        for (const selector of rule.selectors || []) {
            if (pageHas(selector)) throw rule.error('A :has() on body, html or :root re-checks the whole page on DOM writes: read a body mark (modules/browser/body-marks.mjs)');
            for (const match of selector.matchAll(/\.(shows-[\w-]+)/g)) usedMarks.add(match[1]);
        }
    });
    // This release overlay has an intentional unlayered cascade. Freeze the imported
    // revision so new rules cannot silently inherit its existing exceptions.
    if (file === 'polish-overrides.css') {
        verifyDirectorOverlay('css/' + file, ast.source.input.css);
        continue;
    }
    ast.walkRules(rule => {
        if (rule.selector === ':root') {
            if (file !== 'tokens.css') throw rule.error('Global defaults belong in tokens.css');
            counts.roots++;
            rule.walkDecls(() => counts.tokens++);
        }
        // 라이트 모드는 2026-09 개편에서 제거했다(다크 전용). 다시 생기지 않게 막는다.
        if (rule.selector.includes('light-mode')) throw rule.error('Light mode was removed; the game is dark-only');
        // A selector on the style attribute gives Chrome an invalidation set for it, and every inline style write then takes the slow
        // path: moving the item tooltip cost 1.7 ms of style on a PC and 4.5 ms on a phone instead of 0.02 ms (2026-12-11,
        // docs/ui-display.md). The code that writes the style adds a class or a data attribute for the stylesheet to read.
        if (/\[style\b/.test(rule.selector)) throw rule.error('A [style] selector re-styles on every inline style write: read a class or data attribute');
        for (const selector of rule.selectors || []) {
            const tag = bareTagAfterHas(selector);
            if (tag) throw rule.error(`'${tag}' after :has() restyles every <${tag}> on each :has() change: name it by class or id`);
        }
        let parent = rule.parent;
        while (parent && !(parent.type === 'atrule' && parent.name === 'layer')) parent = parent.parent;
        if (!parent) throw rule.error('Styles must declare their cascade layer');
    });
    ast.walkDecls(declaration => {
        if (/--(?:ui|game|luxe|reliquary|social)-[\w-]+/.test(declaration.toString())) {
            throw declaration.error('Use semantic tokens');
        }
        if (!declaration.important) return;
        if (declaration.prev()?.type !== 'comment') throw declaration.error('Explain the inline/state override exception');
        counts.important++;
        counts.byFile[file] = (counts.byFile[file] || 0) + 1;
    });
}
if (counts.roots !== 1) throw new Error('Exactly one global token root is required');
if (counts.important > 65) throw new Error('Important exceptions increased: review the cascade instead');
// A misspelt mark never matches and an unread one is asked for nothing: both lists must agree.
import('../modules/browser/body-marks.mjs').then(({ BODY_MARKS }) => {
    const known = new Set(BODY_MARKS.map(mark => mark[0]));
    const unknown = [...usedMarks].filter(name => !known.has(name)), unread = [...known].filter(name => !usedMarks.has(name));
    if (unknown.length) throw new Error('Body marks no code writes (modules/browser/body-marks.mjs): ' + unknown.join(', '));
    if (unread.length) throw new Error('Body marks no stylesheet reads (modules/browser/body-marks.mjs): ' + unread.join(', '));
    console.log(JSON.stringify({ ...counts, bodyMarks: known.size }, null, 2));
});
