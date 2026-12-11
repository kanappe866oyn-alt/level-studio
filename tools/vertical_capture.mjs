// (2026-12-09, docs chapter 69) Before / after pictures of high places and underground, ONE scene per run (in this
// machine a page loaded a second time in one window is never drawn: a fresh electron and a fresh storage each time).
// Needs a dev server already running: the "after" server on this checkout, the "before" one on a worktree of the commit
// before the chapter (f299cdd). No AI (local reading), no test play.
//   URL=http://localhost:5207 CASE=tower VARIANT=after npx electron tools/vertical_capture.mjs
// Each run takes the whole stage (見る階: 全部の階) and, when the case has one, a second picture with the 見る階 choice
// that shows the new part (地下1階部分, 中を見る（岩の天井を外す）, ...) or a close look at a named place.
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { VERTICAL_SHOW_CASES } from './vertical_cases.mjs';


const url = process.env.URL || 'http://localhost:5207';
const out = path.resolve(process.env.OUT || 'output/vertical-2026-12-09/pictures');
const name = process.env.CASE || 'tower';
const variant = process.env.VARIANT === 'before' ? 'before' : 'after';
const row = VERTICAL_SHOW_CASES.find(c => c[3] === name);
if (!row) throw new Error(`no case ${name}`);
const [text, mode, seed, floorView, place, cam] = [row[0], row[1], row[2], row[4], row[5], row[6]];
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `vert-${Date.now()}` } });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const info = { name, variant, text, mode, seed };
  await win.loadURL(`${url}/`);
  await sleep(3500);
  await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
    window.levelStudioDev={...window.levelStudioDev,localReading:true};
    await window.levelStudioDev.generateRequest(${JSON.stringify({ text, mode, seed, useAI: false })});
    for(let i=0;i<300&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
    return true;})()`);
  await sleep(Number(process.env.WAIT || 9000));
  Object.assign(info, await run(`(()=>{const c=document.querySelector('.diorama-report');const h=c&&c.querySelector('h2,h3,strong');const s=document.querySelector('select[aria-label="見る階"]');return {title:h?h.textContent.trim():null,floorOptions:s?[...s.options].map(o=>o.value+':'+o.textContent):[]};})()`));
  await run(`(()=>{const c=document.querySelector('.diorama-report');const b=c&&[...c.querySelectorAll('button')].find(b=>/閉じる/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/キャンバスを広げる/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await sleep(2000);
  fs.writeFileSync(path.join(out, `${name}-${variant}.png`), (await win.webContents.capturePage()).toPNG());
  info.files = [`${name}-${variant}.png`];
  // the second picture: the 見る階 choice that shows the new part, when this build offers it
  if (floorView !== null) {
    info.floorPicked = await run(`(()=>{const s=document.querySelector('select[aria-label="見る階"]');if(!s||![...s.options].some(o=>o.value==='${floorView}'))return null;Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,'${floorView}');s.dispatchEvent(new Event('change',{bubbles:true}));return s.options[s.selectedIndex].textContent;})()`);
    if (info.floorPicked) {
      await sleep(2500);
      if (cam) { await run(`window.__dioramaLook(${JSON.stringify(cam[0])}, ${JSON.stringify(cam[1])})`); await sleep(1500); }
      fs.writeFileSync(path.join(out, `${name}-${variant}-view.png`), (await win.webContents.capturePage()).toPNG());
      info.files.push(`${name}-${variant}-view.png`);
    }
  }
  // a close look at a named place (the same point before and after when the old stage has it too)
  if (place) {
    const { generateDiorama } = await import(process.env.GEN || '../src/diorama/generate.js');
    const d = (generateDiorama({ text, mode, seed }).plan.districts || []).find(x => x.name === place);
    if (d) {
      const [x, y, z] = [d.p[0], d.p[1] ?? 0, d.p[2]];
      await run(`window.__dioramaLook(${JSON.stringify([x + 14, y + 12, z + 18])}, ${JSON.stringify([x, y, z])})`);
      await sleep(2000);
      fs.writeFileSync(path.join(out, `${name}-${variant}-view.png`), (await win.webContents.capturePage()).toPNG());
      info.files.push(`${name}-${variant}-view.png`);
      info.place = { name: place, p: d.p };
    }
  }
  fs.writeFileSync(path.join(out, `${name}-${variant}.json`), JSON.stringify({ ...info, errors }, null, 1));
  console.log(JSON.stringify({ name, variant, title: info.title, files: info.files, floorPicked: info.floorPicked || null, errors: errors.length }));
  app.exit(0);
});
