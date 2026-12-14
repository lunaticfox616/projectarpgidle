'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "80952408d00490386895c8a8ea041a80d2a94ce6735d1cf3044d0135300953be",
    "js/basic-main-split.js": "41ad0515b21f7ee6473cc791755909e6ab702b7a2b36c64b7391a4d3a3d127b1",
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
