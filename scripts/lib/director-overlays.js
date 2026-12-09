'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "49947f3d424c1219ab4f5168b6681f707fa389cc8fad4c2631f5baf69d942dc7",
    "js/basic-main-split.js": "20ef0db4232723f15b3a6acc75d4a8282c7d09860e79b2ed380c01ff3a8ebc3b",
    "js/combat-feel-polish.js": "c93ddcf4aac31ed9e2dba8504f1a05650c4d13d0fa6256c5fb1bdc5cc3b89202",
    "js/polish-ux.js": "3539521a402daea21d89491b9d8f51beab1c0432ad1c426c1602713f176d2112"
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
