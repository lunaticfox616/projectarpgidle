'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "61110f9b0b2ac808df32444db940842faceebd035642dccc3f594596b14b2faa",
    "js/basic-main-split.js": "59c7c16fa683671d2545fa5172ce78a5e9e97e51e9b3797c7e1a847e6d386a2d",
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
