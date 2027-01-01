'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "c30b404ebf7ccb57d06ea2343e364a167b7bd4f85b03e7c919af104ba70f58fc",
    "js/basic-main-split.js": "3d54350e24205c1dedb48dd7ba75b1c9a883ea22193bc6f897156d24c1563968",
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
