import { execFileSync, spawn } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

// Only this user-approved repository and the already verified archive are used.
// Credential Manager supplies authentication in memory; no token is logged or saved.
const root = process.cwd(), owner = 'kanappe866oyn-alt', repository = 'level-studio';
const option = name => { const i = process.argv.indexOf(name); if (i < 0) return null; if (!process.argv[i + 1]) throw new Error(`${name} requires a file`); return process.argv[i + 1]; };
const releaseConfig = JSON.parse((await readFile(option('--config') || 'src/data/desktopRelease.json', 'utf8')).replace(/^\uFEFF/, ''));
if (!/^\d+\.\d+\.\d+$/.test(releaseConfig.version) || releaseConfig.fileName !== `LevelStudio-${releaseConfig.version}-win-x64.zip`) throw new Error('Invalid release archive name');
const archivePath = path.join(root, 'releases', releaseConfig.version, releaseConfig.fileName);
const archiveStat = await stat(archivePath), hash = createHash('sha256');
for await (const chunk of createReadStream(archivePath)) hash.update(chunk);
const digest = `sha256:${hash.digest('hex')}`;
const nativeReport = option('--native-report');
const verified = JSON.parse((await readFile(nativeReport || 'output/web-distribution-download-report.json', 'utf8')).replace(/^\uFEFF/, ''));
const passed = nativeReport ? verified.version === releaseConfig.version && verified.localReady && verified.archiveExeAndAsarMatch && verified.restoredAcrossProcesses && verified.webProjectImportAndSave && verified.humanConditionsChecked >= 3 : verified.passed;
if (!passed || verified.bytes !== archiveStat.size || digest !== `sha256:${verified.sha256.toLowerCase()}`) throw new Error('Archive differs from the verified distribution.');
let credential;
try {
  const result = execFileSync('git', ['credential', 'fill'], { input: `protocol=https\nhost=github.com\nusername=${owner}\n\n`,
    encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'Never' }, timeout: 15000 });
  credential = Object.fromEntries(result.trim().split(/\r?\n/).map(line => { const split = line.indexOf('='); return [line.slice(0, split), line.slice(split + 1)]; }));
} catch { throw new Error('GitHub authentication is required. No credentials were printed.'); }
if (!credential.password) throw new Error('No GitHub credential is available.');
const headers = { Authorization: `Bearer ${credential.password}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10', 'User-Agent': 'LevelStudio-release' };
const api = `https://api.github.com/repos/${owner}/${repository}`;
async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { ...headers, ...options.headers }, redirect: 'error', signal: AbortSignal.timeout(1800000) });
  if (!response.ok) throw new Error(`GitHub request failed (${response.status}).`);
  return response.json();
}
const tag = `v${releaseConfig.version}`;
let published;
const lookup = await fetch(`${api}/releases/tags/${tag}`, { headers, redirect: 'error', signal: AbortSignal.timeout(30000) });
if (lookup.ok) published = await lookup.json();
else if (lookup.status === 404) published = await request(`${api}/releases`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
  tag_name: tag, target_commitish: 'main', name: `LEVEL STUDIO ${releaseConfig.version} Windows試作版`, draft: false, prerelease: true,
  body: `Windows 64bit向けのZIP試作版です。ZIPをすべて展開し、LevelStudio.exeを起動してください。DLL・resources・localesを含むフォルダ全体が必要です。\n\n構造ルールでの地形生成・既存モデル配置・編集・歩行確認・JSON保存・GLB出力に対応します。構造ルールでの制作はオフライン対応。クラウドAIは接続とAPI設定が必要です。\n\n署名付きインストーラーではありません。初回は発行元不明の警告が出る場合があります。下記のハッシュでファイルを確認できます。\n\nSHA256: ${digest.slice(7)}\n\n自由制作・探索用の試作です。競技バランス・建物内部の通行・自動更新は未対応です。`
}) });
else throw new Error(`Cannot inspect release (${lookup.status}).`);
let asset = published.assets.find(item => item.name === releaseConfig.fileName);
if (asset && (asset.size !== archiveStat.size || asset.digest !== digest)) throw new Error('Existing asset does not match; no asset was overwritten.');
if (!asset) {
  const uploadURL = new URL(published.upload_url.split('{')[0]);
  if (uploadURL.protocol !== 'https:' || uploadURL.hostname !== 'uploads.github.com' || !uploadURL.pathname.startsWith(`/repos/${owner}/${repository}/releases/`)) throw new Error('Unexpected upload destination.');
  uploadURL.searchParams.set('name', releaseConfig.fileName);
  // Native curl streams large Windows archives reliably. Credentials travel
  // through stdin configuration, never argv, files or console output.
  console.log(`Uploading verified ZIP (${archiveStat.size} bytes)...`);
  asset = await new Promise((resolve, reject) => {
    const child = spawn('curl.exe', ['--config', '-', '--http1.1', '--request', 'POST', '--upload-file', archivePath,
      '--fail-with-body', '--connect-timeout', '30', '--max-time', '1800', '--progress-bar', '--show-error'], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
    const chunks = [];
    child.stdout.on('data', chunk => chunks.push(chunk));
    child.on('error', () => reject(new Error('Could not start archive upload.')));
    child.on('close', code => {
      if (code !== 0) return reject(new Error(`Archive upload failed (curl ${code}); inspect the release before retrying.`));
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('Unexpected upload response.')); }
    });
    child.stdin.end(`url = ${JSON.stringify(uploadURL.href)}\n` + Object.entries({ ...headers, 'Content-Type': 'application/zip', Expect: '' })
      .map(([name, value]) => `header = ${JSON.stringify(`${name}: ${value}`)}\n`).join(''));
  });
}
if (asset.size !== archiveStat.size || asset.digest !== digest || asset.state !== 'uploaded') throw new Error('Uploaded asset verification failed.');
const downloadURL = new URL(asset.browser_download_url);
if (downloadURL.hostname !== 'github.com' || !downloadURL.pathname.startsWith(`/${owner}/${repository}/releases/download/${tag}/`)) throw new Error('Unexpected download URL.');
await writeFile('src/data/desktopRelease.json', JSON.stringify({ ...releaseConfig, url: downloadURL.href }, null, 2) + '\n');
const sourceReport = JSON.parse(await readFile('output/web-publication-source-report.json', 'utf8'));
await writeFile(path.join(sourceReport.sourceDirectory, 'src/data/desktopRelease.json'), JSON.stringify({ ...releaseConfig, url: downloadURL.href }, null, 2) + '\n');
const report = { published: true, release: published.html_url, downloadURL: downloadURL.href, bytes: asset.size, digest: asset.digest };
await writeFile('output/github-release-publish-report.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
