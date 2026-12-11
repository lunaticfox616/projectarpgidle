'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { buildCss } = require('./build-css');
const { prepareRelease } = require('./lib/release-bundle');
const { stampGameBuild } = require('./lib/game-build');
const { markImmutableUrls, stampBootBytes } = require('./lib/immutable-urls');
const { bundleReleaseScripts } = require('./lib/classic-bundles');
const { UNSHIPPED_PRIVATE_ART, missingRuntimePrivateArt } = require('./lib/private-paths');
const root = path.resolve(__dirname, '..');
const destination = path.join(root, 'dist');

async function buildWeb() {
    await require('./build-modules').buildModules();
    // This fixed generated directory is the only deletion target.
    if (path.dirname(destination) !== root || path.basename(destination) !== 'dist') {
        throw new Error('Invalid web output directory');
    }
    await fs.rm(destination, { recursive: true, force: true });
    await fs.mkdir(destination);
    for (const name of ['assets', 'data', 'js', 'legal', 'vendor', 'cloud-save-config.js', 'changelog.md', 'service-worker.js']) {
        await fs.cp(path.join(root, name), path.join(destination, name), { recursive: true });
    }
    // 쓰지 않는 비공개 그림은 공개 웹에 올리지 않는다. 구입한 이펙트 그림이 없는 체크아웃은 경고만 한다(로컬 개발용 묶음);
    // 배포 작업(.github/workflows/pages.yml)은 dist를 다시 검사해 멈춘다.
    for (const rel of UNSHIPPED_PRIVATE_ART) await fs.rm(path.join(destination, rel), { recursive: true, force: true });
    const missingArt = missingRuntimePrivateArt(destination);
    if (missingArt.length) console.warn(`구입한 이펙트 그림이 없어 스킬 이펙트가 빠진 묶음입니다: ${missingArt.join(', ')}`);
    // 배포마다 달라지는 표식: index.html과 version.json에 같은 값을 적어, 열려 있는 게임이 새 배포를 알아채게 한다(js/app-update-ui.js).
    // Actions에서는 커밋, 그 밖에서는 묶음을 만든 시각이다.
    const build = (process.env.GITHUB_SHA || '').slice(0, 12) || `local-${Date.now()}`;
    const placeholder = '<meta name="app-deploy" content="dev">';
    const built = stampGameBuild(await buildCss(destination, await fs.readFile(path.join(root, 'index.html'), 'utf8')), root);
    if (!built.includes(placeholder)) throw new Error('index.html has no app-deploy placeholder');
    // Release only: no test panel and no dev-only code (scripts/lib/release-bundle.js), checked before anything is written.
    const released = await prepareRelease(destination, built.replace(placeholder, `<meta name="app-deploy" content="${build}">`));
    const scripts = await bundleReleaseScripts(destination, released);
    // Content-named script and style URLs (scripts/lib/immutable-urls.js), hashed after the release strip changed the files.
    await fs.writeFile(path.join(destination, 'index.html'), await stampBootBytes(destination, await markImmutableUrls(destination, scripts)));
    await fs.writeFile(path.join(destination, 'version.json'), JSON.stringify({ build }) + '\n');
    await fs.writeFile(path.join(destination, '.nojekyll'), '');
    console.log('Web bundle: dist/index.html (one content-hashed CSS file, content-named script and style URLs)');
}

buildWeb().catch(error => { console.error(error); process.exitCode = 1; });
