// Reads the request texts the user typed into LevelStudio, for tools/list_unmapped_requests.mjs. Run: npx electron tools/read_app_requests.mjs
//   > requests.json   (after `npm run build`, with the app closed; --profile <dir> picks another LevelStudio profile)
// It works on a COPY of the profile's Local Storage folder (the real profile is never opened or changed), prints a JSON list of the request
// texts only (the app's request log, each draft's last request and its prompt history), and deletes the copy. No other stored value is read.
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import {app} from 'electron';
import {startDesktop} from '../desktop/application.mjs';

const flag = process.argv.indexOf('--profile');
const profile = flag > 0 ? process.argv[flag + 1] : path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'LevelStudio');
const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'levelstudio-requests-'));
const source = path.join(profile, 'Local Storage');
if (!fs.existsSync(source)) { console.error(`no Local Storage folder in ${profile}`); process.exit(1); }
fs.cpSync(source, path.join(copy, 'Local Storage'), {recursive: true});
const sleep = ms => new Promise(r => setTimeout(r, ms));
// the copy goes when the app has let go of its files (a delete while they are open fails on Windows)
app.on('quit', () => { try { fs.rmSync(copy, {recursive: true, force: true}); } catch { /* left in the temp folder */ } });
void startDesktop({bundleRoot: path.resolve('dist'), userData: copy, show: false}).then(async win => {
  await sleep(5000);
  const requests = await win.webContents.executeJavaScript(`(async () => {
    const seen = new Map();
    const add = (t, when) => { if (typeof t === 'string' && t.trim().length >= 3 && !seen.has(t.trim())) seen.set(t.trim(), when || ''); };
    try { for (const item of JSON.parse(localStorage.getItem('world-studio-requests-v1') || 'null')?.requests || []) add(item.text, item.when); } catch (e) { /* none */ }
    try {
      const raw = localStorage.getItem('world-studio-drafts-v1');
      if (raw) {
        let payload = JSON.parse(raw);
        if (payload.version === 2 && payload.encoding === 'gzip-base64') {
          const bytes = Uint8Array.from(atob(payload.data), c => c.charCodeAt(0));
          payload = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
        }
        for (const draft of payload.drafts || []) { add(draft.editor?.inputText, draft.savedAt); for (const t of draft.project?.logs?.promptHistory || []) add(t, draft.savedAt); }
      }
    } catch (e) { /* none */ }
    return [...seen].map(([text, when]) => ({text, when}));
  })()`);
  console.log(JSON.stringify(requests.map(r => r.text), null, 1));
  console.error(`${requests.length} request(s)`);
  app.quit();
});
