#!/usr/bin/env node
'use strict';

// Packaging only: preserve the classic script load order and shared game rules.
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'www');
const { RUNTIME_PRIVATE_ART, missingRuntimePrivateArt } = require('./lib/private-paths');
async function buildMobile() {
    // 구입한 이펙트 그림은 git이 무시하는 파일이라 아래 목록에 없다. 없으면 스킬 이펙트가 빠진 앱이 조용히 만들어지므로 멈춘다(2026-12-11).
    const missingArt = missingRuntimePrivateArt(root);
    if (missingArt.length) throw new Error(`구입한 이펙트 그림이 없습니다(비공개 저장소에서 받아 두세요): ${missingArt.join(', ')}`);
    const generated = (await require('./build-modules').buildModules()).map(row => row.output);
    // Only this fixed, generated directory is replaced; never traverse a caller-supplied path.
    if (path.dirname(destination) !== root || path.basename(destination) !== 'www') throw new Error('Invalid mobile output directory');
    fs.rmSync(destination, { recursive: true, force: true });
    fs.mkdirSync(destination);
    const runtimePaths = ['assets', 'data', 'js', 'legal', 'vendor'];
    // A pending rename/removal is already part of the working game, even before it is committed.
    const deleted = new Set(cp.execFileSync('git', ['ls-files', '-z', '--deleted', '--', ...runtimePaths],
        { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean));
    const files = cp.execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard',
        '--', ...runtimePaths], { cwd: root, encoding: 'utf8' }).split('\0').filter(file => file && !deleted.has(file));
    // js/ and data/ are ignored build output, so the listing above leaves them out.
    files.push(...generated, ...RUNTIME_PRIVATE_ART, 'cloud-save-config.js', 'changelog.md');
    for (const file of new Set(files)) copy(file, file);
    // supabase-js는 저장소의 vendor/ 사본이 그대로 들어간다(2026-10-27부터 웹도 같은 사본을 쓴다); Capacitor만 node_modules에서 가져온다.
    copy('node_modules/@capacitor/core/dist/capacitor.js', 'vendor/capacitor.js');
    copy('node_modules/@capacitor/core/LICENSE', 'vendor/capacitor-LICENSE.txt');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
        .replace('<html ', '<html data-stage-art="16px" ')
        .replace('<script id="app-update-registration">', '<script src="vendor/capacitor.js"></script>\n    <script id="app-update-registration">');
    const { buildCss } = require('./build-css');
    const { prepareRelease } = require('./lib/release-bundle');
    const { stampGameBuild } = require('./lib/game-build');
    const { bundleReleaseScripts } = require('./lib/classic-bundles');
    const { stampBootBytes } = require('./lib/immutable-urls');
    // The web build stamps the same way: a save from the web's later release is not loaded or overwritten by an older app.
    const bundled = stampGameBuild(await buildCss(destination, html), root);
    // Same release rules as the web build: no test panel and no dev-only code in the APK.
    const released = await bundleReleaseScripts(destination, await prepareRelease(destination, bundled));
    fs.writeFileSync(path.join(destination, 'index.html'), await stampBootBytes(destination, released));
    fs.writeFileSync(path.join(destination, 'mobile-build.json'), JSON.stringify({
        commit: cp.execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
        builtAt: new Date().toISOString(), updateMode: 'bundled-apk'
    }, null, 2));
    console.log(`Android web bundle: ${new Set(files).size} runtime files; no test pages or source-art backups.`);
}
buildMobile().catch(error => { console.error('[mobile-build]', error); process.exitCode = 1; });

function copy(source, target) {
    const output = path.join(destination, target);
    if (!output.startsWith(destination + path.sep)) throw new Error('Invalid bundle destination');
    fs.mkdirSync(path.dirname(output), { recursive: true });
    fs.copyFileSync(path.join(root, source), output);
}
