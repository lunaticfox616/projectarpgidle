'use strict';

const { createHash } = require('node:crypto');

// Imported Director revisions retain their standalone execution and cascade order.
// Their existing lint exceptions apply only to the exact reviewed source text.
const revisions = Object.freeze({
    "css/polish-overrides.css": "c3b36e82ff3fbf53d35cf97acf6d9a05c2a10f507e861a8165fb6412e7433ce4",
    "js/basic-main-split.js": "ed63ef48cc23e0be67dca2425696a9681a63d0530fe770de04f643f04f18d023",
    "js/combat-feel-polish.js": "c2eb3fc48fd55348f2ac4ad6bf3740cc60dbc4fe8491e56d580ce02c6bec6ae6",
    "js/polish-ux.js": "4a562019c604b36320eba45979bae6af6805955501f7547c1fbea2bc7e8587d1"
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
