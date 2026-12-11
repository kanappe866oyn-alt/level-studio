// The desktop build (the Windows version that is handed in) is opened, a finished stage is loaded through the editor's own file input,
// and everything the checklist asks of a finished stage is done on screen: overview and eye-level images, a walk in test play,
// an edit and its undo, JSON save and reload, GLB export. Results: output/finish-2026-11-07/electron/<name>.* and report.json.
//   npm run build && npx electron tools/electron_finish_check.mjs   (SCENES='[["G","path/to/project.json"]]' to choose scenes)
import path from 'node:path';
import fs from 'node:fs';
import { app } from 'electron';
import { startDesktop } from '../desktop/application.mjs';

const out = path.resolve(process.env.OUT || 'output/finish-2026-11-07/electron');
fs.mkdirSync(out, { recursive: true });
const scenes = process.env.SCENES ? JSON.parse(process.env.SCENES) : [['G-terraces', 'output/finish-2026-11-07/live/live-G-terraces-draft.json']];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [], report = [];
const project = file => { const j = JSON.parse(fs.readFileSync(file, 'utf8')); return JSON.stringify(j.drafts?.[0]?.project || j); };
void startDesktop({ bundleRoot: path.resolve(process.env.BUNDLE || 'dist'), userData: path.resolve('tmp/electron-finish-profile'), show: true, downloadDirectory: out }).then(async win => {
  const run = code => win.webContents.executeJavaScript(code);
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 200)); });
  await sleep(4000);
  await run(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await sleep(3000);
  const click = re => run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>${re}.test(b.textContent));if(b)b.click();return !!b;})()`);
  const load = (name, json) => run(`(()=>{const inp=document.querySelector('input[type=file][accept=".json"]');if(!inp)return false;const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(json)}],'${name}.project.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  const shot = async name => { const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(out, name), img.toPNG()); return img.getSize(); };
  const files = () => fs.readdirSync(out);
  const waitNew = async (pattern, before, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const f = files().find(n => pattern.test(n) && !before.includes(n)); if (f) { await sleep(500); return f; } await sleep(300); } return null; };
  const saveJson = async tag => { const before = files(); await click('/^保存$/'); await sleep(500); const f = await waitNew(/\.json$/, before, 8000); if (!f) return null; const to = `${tag}.json`; fs.renameSync(path.join(out, f), path.join(out, to)); return to; };
  const countOf = file => { const j = JSON.parse(fs.readFileSync(path.join(out, file), 'utf8')); return (j.objects || j.project?.objects || []).length; };

  for (const [name, file] of scenes) {
    const row = { scene: name };
    row.loaded = await load(name, project(file));
    await sleep(9000);
    await click('/^全体$/'); await sleep(2500);
    row.overview = (await shot(`${name}-overview.png`)).width;
    await click('/人の目線/'); await sleep(2500);
    row.eye = (await shot(`${name}-eye.png`)).width;

    // JSON save, an edit (delete the first listed object), its undo, and the reload of the saved file
    row.save0 = await saveJson(`${name}-save0`);
    row.objects0 = row.save0 ? countOf(row.save0) : null;
    const picked = await run(`(()=>{const items=[...document.querySelectorAll('button')].filter(b=>/^\\d+\\.\\s/.test(b.textContent.trim()));const b=items[0];if(!b)return null;b.click();return b.textContent.trim().slice(0,60);})()`);
    row.selected = picked; await sleep(800);
    row.deleted = await click('/削除/'); await sleep(1200);
    row.save1 = await saveJson(`${name}-save1-edited`);
    row.objects1 = row.save1 ? countOf(row.save1) : null;
    row.undone = await click('/Undo|元に戻す/'); await sleep(1500);
    row.save2 = await saveJson(`${name}-save2-undone`);
    row.objects2 = row.save2 ? countOf(row.save2) : null;
    if (row.save0) { row.reloaded = await load(`${name}-again`, fs.readFileSync(path.join(out, row.save0), 'utf8')); await sleep(6000); const again = await saveJson(`${name}-save3-reloaded`); row.objects3 = again ? countOf(again) : null; }

    // GLB export (waits for the exporter's two animation frames, which only run in a visible window)
    const before = files();
    row.glbClicked = await click('/GLB出力/');
    const glb = await waitNew(/\.glb$/, before, 60000);
    if (glb) { const buffer = fs.readFileSync(path.join(out, glb)); row.glb = { file: glb, bytes: buffer.length, magic: buffer.subarray(0, 4).toString('latin1'), version: buffer.readUInt32LE(4), declaredLength: buffer.readUInt32LE(8) }; fs.renameSync(path.join(out, glb), path.join(out, `${name}.glb`)); } else row.glb = null;

    // Walking: test play. A real mouse click (a user gesture) takes the pointer lock, then the forward key is held with real key events,
    // and the view is saved every five seconds; the pictures are compared to see that the walker really moved.
    await click('/テストプレイ/'); await sleep(3000);
    const bounds = win.getContentBounds();
    const centre = { x: Math.round(bounds.width * 0.5), y: Math.round(bounds.height * 0.32) };
    win.webContents.sendInputEvent({ type: 'mouseMove', x: centre.x, y: centre.y });
    win.webContents.sendInputEvent({ type: 'mouseDown', x: centre.x, y: centre.y, button: 'left', clickCount: 1 });
    win.webContents.sendInputEvent({ type: 'mouseUp', x: centre.x, y: centre.y, button: 'left', clickCount: 1 });
    await sleep(1200);
    row.pointerLocked = await run('!!document.pointerLockElement');
    const hashes = [];
    const hash = async tag => { const img = await win.webContents.capturePage(); const buf = img.toPNG(); fs.writeFileSync(path.join(out, name + '-walk-' + tag + '.png'), buf); hashes.push(buf.length + ':' + buf.subarray(100, 4000).reduce((a, b) => (a * 31 + b) >>> 0, 7)); };
    await hash('0');
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'W' });
    for (let step = 1; step <= 4; step++) { await sleep(5000); await hash(String(step)); }
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'W' });
    row.walkDistinctViews = new Set(hashes).size;
    row.walkViews = hashes.length;
    await click('/プレイ終了/'); await sleep(1500);
    report.push(row);
    console.log(JSON.stringify(row));
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ errors, report }, null, 2));
  console.log('ERRORS', JSON.stringify(errors));
  app.quit();
});
