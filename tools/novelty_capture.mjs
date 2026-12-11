// (2026-12-09, docs chapter 70, E) Pictures of builds made in a row with one sentence, in the editor itself: first
// without comparing (levelStudioDev.noNovelty, the builds as before), then, after 「記録を消す」, comparing with the
// stages made before (levelStudioDev.novelty: the tool gives its seeds, as the editor's fresh ones would be). The same
// seeds both times (seeds.js measuringSeed). One sentence per run, in a fresh electron with a fresh storage. Local
// reading only (no AI), no test play. Needs a dev server running on this checkout.
//   URL=http://localhost:5209 CASE=lake N=4 npx electron tools/novelty_capture.mjs
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { measuringSeed } from '../src/diorama/seeds.js';

export const CAPTURE_CASES = { lake: '湖のほとりの小さな村を散歩する', volcano: '溶岩の火山を登るアスレチック', school: '学校の中を探索する' };
const url = process.env.URL || 'http://localhost:5209';
const name = process.env.CASE || 'lake';
const text = CAPTURE_CASES[name];
const n = Number(process.env.N) || 4;
const out = path.resolve(process.env.OUT || 'output/novelty-2026-12-09/pictures');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1400, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `novel-${Date.now()}` } });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  await win.loadURL(`${url}/`);
  await sleep(3500);
  await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}return true;})()`);
  const rows = [];
  for (const variant of ['before', 'after']) {
    if (variant === 'after') {
      // 「記録を消す」 on the panel (the before builds were recorded too)
      info.cleared = await run(`(async()=>{const o=[...document.querySelectorAll('button')].find(b=>/入力を開く/.test(b.textContent));o&&o.click();await new Promise(r=>setTimeout(r,600));const c=[...document.querySelectorAll('.dg-memory button')].find(b=>/記録を消す/.test(b.textContent));if(c)c.click();await new Promise(r=>setTimeout(r,400));return {clicked:!!c,left:JSON.parse(localStorage.getItem('level-studio-stage-prints-v1')||'null')?.prints?.length||0};})()`);
    }
    for (let i = 1; i <= n; i++) {
      const seed = measuringSeed(i);
      const before = await run('window.__dioramaTimes?.appliedAt||0');
      await run(`(()=>{window.levelStudioDev={...window.levelStudioDev,localReading:true,novelty:${variant === 'after'},noNovelty:${variant === 'before'}};window.levelStudioDev.generateRequest(${JSON.stringify({ text, seed, useAI: false })});return true;})()`);
      for (let k = 0; k < 400; k++) { if ((await run('window.__dioramaTimes?.appliedAt||0')) !== before) break; await sleep(100); }
      await sleep(Number(process.env.WAIT || 7000));
      const card = await run(`(()=>{const c=document.querySelector('.diorama-report');const nv=c&&c.querySelector('.dr-novel');const m=c&&c.querySelector('.dr-mode');return {title:c?.querySelector('h3')?.textContent||null,line:nv?nv.textContent:'',mode:m?m.textContent:'',prints:JSON.parse(localStorage.getItem('level-studio-stage-prints-v1')||'null')?.prints?.length||0};})()`);
      const file = `${name}-${variant}-${i}.png`;
      fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
      rows.push({ variant, i, seed, file, ...card });
      console.log(JSON.stringify(rows.at(-1)));
    }
  }
  fs.writeFileSync(path.join(out, `${name}.json`), JSON.stringify({ name, text, ...info, rows, errors }, null, 1));
  app.exit(0);
});
const info = {};
