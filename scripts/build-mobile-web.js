#!/usr/bin/env node
'use strict';

// Both the APK and Pages use the stripped web release. Only the entry document
// and the pinned Capacitor bridge differ. Never put signing material in either tree.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { stampBootBytes } = require('./lib/immutable-urls');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'www');
const channel = 'android-v1';
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const read = rel => fs.readFileSync(path.join(root, rel));

function mobileEntry(build) {
    const source = read('dist/index.html').toString();
    // The immutable launcher plays the studio animation before any game code runs.
    const html = source.replace('<html ', '<html data-stage-art="16px" ')
        .replace(/<meta name="app-deploy" content="[^"]+">/, '<meta name="app-deploy" content="' + build + '">')
        .replace(/<link rel="preload" as="image" href="assets\/ui\/owlpark.svg"[^>]*>/, '')
        .replace(/<dialog id="owlpark-intro"[\s\S]+?<\/script>/, '')
        .replace('<script id="app-update-registration">', '<script src="vendor/capacitor.js"></script>\n    <script id="app-update-registration">');
    if (!html.includes('data-stage-art="16px"') || !html.includes('src="vendor/capacitor.js"') ||
        html.includes('id="owlpark-intro"') || !html.includes('id="startup-overlay"')) throw Error('Invalid mobile entry');
    return stampBootBytes(dist, html.replace(/<meta name="boot-bytes" content="\d+">/, '<meta name="boot-bytes" content="dev">'));
}

function filesIn(dir) {
    return fs.readdirSync(path.join(dist, dir), { withFileTypes: true }).flatMap(entry => {
        const name = dir + '/' + entry.name;
        if (entry.isSymbolicLink()) throw Error('Symlink in release: ' + name);
        if (entry.isDirectory()) return filesIn(name);
        return entry.name.endsWith('.map') ? [] : [name];
    });
}

function manifest(files, entry, publish) {
    const lines = [];
    let total = 0;
    for (const name of files.sort()) {
        if (!/^[\w() .\/-]{1,220}$/.test(name) || name.split('/').some(part => !part || part.startsWith('.'))) {
            throw Error('Invalid release path: ' + name);
        }
        const bytes = name === 'index.html' ? Buffer.from(entry) : read('dist/' + name);
        total += bytes.length;
        if (bytes.length > 999999999 || total > 1024 ** 3) throw Error('Release exceeds Android client limits');
        lines.push(digest(bytes) + ' ' + bytes.length + ' ' + name);
        if (!publish) {
            fs.mkdirSync(path.dirname(path.join(out, name)), { recursive: true });
            fs.writeFileSync(path.join(out, name), bytes);
        }
    }
    return lines.join('\n') + '\n';
}

function sign(header) {
    const secret = process.env.ANDROID_OTA_SIGNING_KEY_V1;
    if (!secret) throw Error('Missing Android release signing key');
    const spki = read('android/app/src/main/assets/ota-key.txt').toString().trim();
    const publicKey = crypto.createPublicKey({ key: Buffer.from(spki, 'hex'), type: 'spki', format: 'der' });
    const bytes = Buffer.from(header);
    const sig = crypto.sign('sha256', bytes, secret);
    if (!crypto.verify('sha256', bytes, publicKey, sig)) throw Error('Signing key does not match this Android channel');
    return sig.toString('hex');
}

async function buildMobile() {
    const publish = process.argv.includes('--publish');
    const commit = git('rev-parse', 'HEAD');
    const epoch = git('show', '-s', '--format=%ct', 'HEAD');
    const destination = publish ? path.join(dist, channel) : path.join(out, 'app-start');
    if (publish && (process.env.GITHUB_REF !== 'refs/heads/main' || process.env.GITHUB_SHA !== commit)) {
        throw Error('Android releases must come from main');
    }
    if (!publish) fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(destination, { recursive: true });
    for (const name of ['capacitor.js', 'LICENSE']) {
        const target = name === 'LICENSE' ? 'capacitor-LICENSE.txt' : name;
        fs.copyFileSync(path.join(root, 'node_modules/@capacitor/core', name === 'LICENSE' ? name : 'dist/' + name),
            path.join(dist, 'vendor', target));
    }
    const entry = await mobileEntry(commit.slice(0, 12));
    const files = ['assets', 'css', 'data', 'js', 'legal', 'vendor'].flatMap(filesIn)
        .concat('cloud-save-config.js', 'changelog.md', 'index.html');
    const body = manifest(files, entry, publish);
    if (files.length > 20000 || Buffer.byteLength(body) > 4 * 1024 * 1024) {
        throw Error('Release exceeds Android client limits');
    }
    const header = [channel, epoch, commit, digest(body)].join(' ');
    fs.writeFileSync(path.join(destination, 'files.txt'), body);
    if (publish) {
        fs.writeFileSync(path.join(destination, 'entry.bin'), entry);
        fs.writeFileSync(path.join(destination, 'latest.txt'), header + '\n' + sign(header) + '\n');
    } else {
        fs.writeFileSync(path.join(destination, 'latest.txt'), header + '\n');
        fs.copyFileSync(path.join(root, 'android/launcher.html'), path.join(destination, 'index.html'));
        for (const asset of ['ui/owlpark.svg', 'audio/owlpark.mp3']) {
            fs.copyFileSync(path.join(out, 'assets', asset), path.join(destination, path.basename(asset)));
        }
        fs.writeFileSync(path.join(out, 'mobile-build.json'), JSON.stringify({ commit, updateMode: channel }));
    }
    console.log('Android ' + channel + ': ' + files.length + ' files, ' + (publish ? 'signed' : 'bundled'));
}
buildMobile().catch(error => { console.error('[mobile-build]', error.message); process.exitCode = 1; });
