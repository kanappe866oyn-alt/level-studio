// (2026-12-07, docs chapter 63) Pictures before and after "1文で作り直す", made through the editor itself: the stage is
// built with the local reading, a piece (or a spot on the ground) is chosen as a click would, the sentence is typed into
// the edit bar's one input and 作り直す is pressed; the note under the bar is kept with each picture. No test play.
// The script starts its own dev server in this folder (port PORT, default 5198, its own vite cache) and stops it.
//   npx electron tools/regenerate_capture.mjs   SCENES=output/edit-2026-12-07/scenes.json  OUT=output/edit-2026-12-07/pictures
// scenes.json: [{ "name", "request": {text, seed}, "edits": [{ "pick": "piece name" | [x, z], "text": "1文" }] }]
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'vite';

const port = Number(process.env.PORT || 5198);
const out = path.resolve(process.env.OUT || 'output/edit-2026-12-07/pictures');
fs.mkdirSync(out, { recursive: true });
const scenes = JSON.parse(fs.readFileSync(process.env.SCENES || 'output/edit-2026-12-07/scenes.json', 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const server = await createServer({ root: process.cwd(), cacheDir: path.resolve('tmp/vite-cache-edit'), server: { port, strictPort: true }, logLevel: 'warn' });
  await server.listen();
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const log = [];
  const shoot = async (file, focus) => {
    if (focus) {
      const gy = (await run(`window.__dioramaLook.groundAt(${focus[0]},${focus[2]})`)) ?? focus[1];
      await run(`window.__dioramaLook(${JSON.stringify([focus[0] - 14, gy + 17, focus[2] + 19])},${JSON.stringify([focus[0], gy, focus[2]])})`);
    } else await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/全体を見る|全景/.test(b.textContent));if(b)b.click();return !!b;})()`);
    await sleep(2500);
    fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
  };
  for (const scene of scenes) {
    await win.loadURL(`http://localhost:${port}/`);
    await sleep(3000);
    await run(`(async()=>{for(let i=0;i<6&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
      window.levelStudioDev={...window.levelStudioDev,localReading:true};
      await window.levelStudioDev.generateRequest(${JSON.stringify({ ...scene.request, useAI: false })});
      for(let i=0;i<200&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
      return true;})()`);
    await sleep(8000);
    await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/キャンバスを広げる/.test(b.textContent));if(b)b.click();return !!b;})()`);
    await run(`(()=>{const c=document.querySelector('.diorama-report');const b=c&&[...c.querySelectorAll('button')].find(b=>/閉じる/.test(b.textContent));if(b)b.click();return !!b;})()`);
    // `floorView`: the editor's 「見る階」 option (rooms seen from above without the roof)
    if (scene.floorView) await run(`(()=>{const s=document.querySelector('.deb-floors select');const o=s&&[...s.options].find(o=>o.textContent===${JSON.stringify(scene.floorView)});if(!o)return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await sleep(1500);
    const first = await run(`window.levelStudioDev.selectPiece(${JSON.stringify(scene.edits[0].pick)})`);
    const focus = first && (Array.isArray(scene.edits[0].pick) ? first.point : first.pos);
    await shoot(`${scene.name}-0-before.png`, focus);
    let i = 0;
    for (const e of scene.edits) {
      i++;
      const sel = await run(`window.levelStudioDev.selectPiece(${JSON.stringify(e.pick)})`);
      await sleep(400);
      // type into the one input and press 作り直す (a React input: the native setter, then an input event)
      const typed = await run(`(()=>{const el=document.querySelector('.deb-ask-input');if(!el)return false;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(el,${JSON.stringify(e.text)});el.dispatchEvent(new Event('input',{bubbles:true}));return true;})()`);
      await sleep(300);
      await run(`(()=>{const b=document.querySelector('.deb-ask button[type=submit]');if(b&&!b.disabled){b.click();return true;}return false;})()`);
      await sleep(Number(process.env.EDIT_WAIT || 5000));
      const note = await run(`(()=>{const n=document.querySelector('.deb-note');const h=document.querySelector('.deb-help');return {note:n?n.innerText:'',ng:!!n&&n.classList.contains('ng'),help:h?h.innerText:''};})()`);
      const f = sel && (Array.isArray(e.pick) ? sel.point : sel.pos);
      if (e.shot !== false) await shoot(`${scene.name}-${i}-after.png`, f || focus);
      log.push({ scene: scene.name, edit: e.text, pick: e.pick, typed, ...note });
    }
    if (scene.undo) {
      await run(`(()=>{document.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));window.dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true}));return true;})()`);
      await sleep(2500);
      const note = await run(`(()=>{const n=document.querySelector('.deb-note');return n?n.innerText:'';})()`);
      await shoot(`${scene.name}-${i + 1}-undo.png`, focus);
      log.push({ scene: scene.name, edit: '(元に戻す Ctrl+Z)', note });
    }
  }
  fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify({ log, errors }, null, 1));
  console.log(JSON.stringify({ edits: log.length, errors: errors.length }));
  await server.close();
  app.quit();
});
