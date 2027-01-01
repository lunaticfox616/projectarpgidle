'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "ab874470ecf926a572a2853feb24afe9dc67cbb71dc2a5719012e758d5c72e0a",
    "js/basic-main-split.js": "e2117b8b1fbef73a48206807b1da8f73a0c89372635dc81ef133092c73f72b5c",
    "js/combat-feel-polish.js": "84245a5b500bfccb4a25ed58250232a198be824c5330d8fe3f43302f27ab7714",
    "js/polish-ux.js": "330581e3f99b76e8f44aced7efba8fafc6ff9235b42faae5c9099b2e32dc92bc"
});

function isDirectorOverlay(file) {
    return Object.hasOwn(revisions, file);
}

function verifyDirectorOverlay(file, source) {
    const body = source.replace(/\r\n/g, '\n').replace(/^\/\/ GENERATED from modules\/director-[\w-]+-classic\.mjs\.\n/, '');
    const hash = createHash('sha256').update(body).digest('hex');
    if (hash !== revisions[file]) throw new Error(file + ': Director overlay changed; review its lint exceptions');
}

// These self-contained side-effect adapters run after main, including on unbundled development pages.
const directorAdapters = Object.keys(revisions).filter(path => path.startsWith('js/')).map(output => ({
    output, source: 'modules/director-' + output.slice(3, -3) + '-classic.mjs'
}));
module.exports = { isDirectorOverlay, verifyDirectorOverlay, directorAdapters };
