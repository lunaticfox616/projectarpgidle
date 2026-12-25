'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "887991985bdd1420000fd18b25214039ce79c97ceaa0d9479331ca7b43835fe5",
    "js/basic-main-split.js": "e7f0c97620abf2dff29e3a424bd07b80fcbf5fa567ff6851e95e3ec6dd8dca56",
    "js/combat-feel-polish.js": "c2eb3fc48fd55348f2ac4ad6bf3740cc60dbc4fe8491e56d580ce02c6bec6ae6",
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
