'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "4185f02afd4e74c038c2a7cf12216d5ccb673285b34d587276d9271dfc2537a1",
    "js/basic-main-split.js": "4262c7036545d5de160c5d6ddec9dde80d2e7d8064a5a04fbf02f85dd9a51d12",
    "js/combat-feel-polish.js": "84245a5b500bfccb4a25ed58250232a198be824c5330d8fe3f43302f27ab7714",
    "js/polish-ux.js": "54ecf2084d3db4850b30c0f6823895a73e6146ff8a8a06df0e499a8d7e38062b"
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
