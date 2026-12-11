import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
await mkdir(path.join(root, 'output'), { recursive: true });
const target = await mkdtemp(path.join(root, 'output', 'web-publication-'));
// Deliberate allowlist: no .env, logs, participant results, training data,
// drafts, checkpoints or local releases can enter this source upload folder.
const files = ['src', 'public', 'package-lock.json', 'index.html', 'vite.config.js', 'eslint.config.js', '.gitignore'];
for (const name of files) await cp(path.join(root, name), path.join(target, name), { recursive: true });
for (const dir of ['desktop', 'tests', 'tools', 'docs']) await mkdir(path.join(target, dir));
for (const name of ['main.mjs', 'application.mjs', 'bundlePaths.mjs']) await cp(path.join(root, 'desktop', name), path.join(target, 'desktop', name));
for (const name of ['desktopDistribution.test.mjs', 'desktopBundle.test.mjs', 'publicAssetUrl.test.mjs', 'combatBriefRecovery.test.mjs']) await cp(path.join(root, 'tests', name), path.join(target, 'tests', name));
for (const name of ['desktop_download_plugin.mjs', 'package_desktop.mjs']) await cp(path.join(root, 'tools', name), path.join(target, 'tools', name));
await cp(path.join(root, 'docs', 'web-publication.md'), path.join(target, 'README.md'));
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
pkg.scripts = { dev: 'vite', build: 'vite build', preview: 'vite preview', lint: 'eslint .',
  test: 'node --test tests/*.test.mjs',
  'desktop:run': 'npm run build && electron .', 'desktop:package': 'npm run build && node tools/package_desktop.mjs' };
await writeFile(path.join(target, 'package.json'), JSON.stringify(pkg, null, 2));
await writeFile(path.join(root, 'output', 'web-publication-source-report.json'), JSON.stringify({ sourceDirectory: target, allowlist: files,
  excluded: ['.env', 'output', 'releases', 'node_modules', 'user works', 'training data', 'research results'], published: false }, null, 2));
console.log(target);
