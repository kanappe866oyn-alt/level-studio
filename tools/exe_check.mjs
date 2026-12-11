// Drives the packaged Windows app itself (LevelStudio.exe) through the Chrome DevTools protocol: nothing from the source tree runs.
// For each listed project: load it through the editor's file input, save overview / eye-level pictures, delete the first object and undo it,
// save JSON before / after / reloaded, export GLB, and walk in test play with real key events. Report: <OUT>/report.json
//   node tools/exe_check.mjs <exe> <outDir> '[["name","path/to/project.json"]]'   (or "diorama:<catalog id | request text>" to generate in the panel)
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [exe, outArg, scenesArg] = process.argv.slice(2);
const out = path.resolve(outArg), scenes = JSON.parse(scenesArg || '[]'), port = 9333;
fs.mkdirSync(out, { recursive: true });
const profile = path.resolve('tmp/exe-check-profile');
fs.rmSync(profile, { recursive: true, force: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const child = spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`], { stdio: 'ignore', detached: false });
const report = { exe, started: new Date().toISOString(), rows: [] };

async function json(url, tries = 60) { for (let i = 0; i < tries; i++) { try { return await (await fetch(url)).json(); } catch { await sleep(500); } } throw new Error('no debugger at ' + url); }
function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url), pending = new Map(); let id = 0;
    ws.onopen = () => resolve({ send: (method, params = {}) => new Promise((ok, fail) => { const n = ++id; pending.set(n, { ok, fail }); ws.send(JSON.stringify({ id: n, method, params })); }), close: () => ws.close() });
    ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.fail(new Error(m.error.message)) : p.ok(m.result); } };
    ws.onerror = reject;
  });
}
try {
  const targets = await json(`http://127.0.0.1:${port}/json`);
  const page = targets.find(t => t.type === 'page');
  const version = await json(`http://127.0.0.1:${port}/json/version`);
  const browser = await connect(version.webSocketDebuggerUrl), tab = await connect(page.webSocketDebuggerUrl);
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: out });
  await tab.send('Page.enable'); await tab.send('Runtime.enable');
  // The window may sit behind other windows: it is brought forward and told it has focus, so animation frames (the GLB exporter) and pointer lock work.
  await tab.send('Page.bringToFront'); await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const run = async code => (await tab.send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true })).result.value;
  const shot = async name => { const r = await tab.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(out, name), Buffer.from(r.data, 'base64')); };
  const click = re => run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>${re}.test(b.textContent));if(b)b.click();return !!b;})()`);
  const files = () => fs.readdirSync(out);
  const waitNew = async (pattern, before, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const f = files().find(n => pattern.test(n) && !before.includes(n) && !n.endsWith('.crdownload')); if (f) { await sleep(600); return f; } await sleep(300); } return null; };
  const saveJson = async tag => { const before = files(); await click('/^保存$/'); const f = await waitNew(/\.json$/, before, 10000); if (!f) return null; fs.renameSync(path.join(out, f), path.join(out, `${tag}.json`)); return `${tag}.json`; };
  const countOf = file => { const j = JSON.parse(fs.readFileSync(path.join(out, file), 'utf8')); return (j.objects || j.project?.objects || []).length; };
  const load = (name, text) => run(`(()=>{const inp=document.querySelector('input[type=file][accept=".json"]');if(!inp)return false;const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(text)}],'${name}.project.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
  await sleep(4000);
  report.title = await run('document.title');
  for (let i = 0; i < 10 && !(await run('!!document.querySelector("input[type=file]")')); i++) { await run(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));if(b)b.click();})()`); await sleep(2000); }
  // (2026-11-26, docs chapter 50) a 4th entry { enter: true }: the first walk is W held 10 s from the start (a manor's
  // gate faces its front door), and the row says whether the feet got to the goal inside (the hall: `enteredGoal`)
  for (const [name, file, connect, opts = {}] of scenes) {
    const row = { scene: name };
    if (file.startsWith('diorama:')) {
      // "diorama:<catalog id>" opens a checked map from the list; "diorama:<text>" types a request and generates it
      const spec = file.slice(8);
      row.diorama = await run(`(async()=>{
        if(!document.querySelector('.dg-input')){const b=[...document.querySelectorAll('button')].find(b=>/AI入力|キャンバスを戻す|入力を開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,600));}
        const tab=[...document.querySelectorAll('.engine-tab')].find(b=>/全景/.test(b.textContent)); tab&&tab.click(); await new Promise(r=>setTimeout(r,400));
        const spec=${JSON.stringify(spec)};
        // a catalog id opens through the developer entry (the panel has no list); anything else is typed as a request
        window.levelStudioDev={...(window.levelStudioDev||{}),localReading:true};
        if(window.levelStudioDev.catalogIds?.().includes(spec)){window.levelStudioDev.openCatalogMap(spec);return 'catalog';}
        const ta=document.querySelector('.dg-input'); if(!ta) return 'no-input';
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta,spec); ta.dispatchEvent(new Event('input',{bubbles:true}));
        await new Promise(r=>setTimeout(r,600)); document.querySelector('.dg-go').click(); return 'typed';
      })()`);
      await sleep(9000);
      row.status = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
      row.card = (await run(`document.querySelector('.diorama-report')?.innerText||''`)).slice(0, 200);
      // (2026-11-24, docs chapter 49) where the generation's time went in the exe (App.jsx window.__dioramaTimes)
      row.times = await run('window.__dioramaTimes ? JSON.parse(JSON.stringify(window.__dioramaTimes)) : null');
      await shot(`${name}-generated.png`);
    } else {
    let raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (raw.encoding === 'gzip-base64') raw = JSON.parse(zlib.gunzipSync(Buffer.from(raw.data, 'base64')).toString('utf8'));
    const project = raw.drafts?.[0]?.project || raw;
    row.objectsInSource = project.objects.length;
    row.loaded = await load(name, JSON.stringify(project)); await sleep(9000);
    }
    // Optional third entry: the person's operation "階段でつなぐ" driven through the panel (pick both floors, look at the proposal, confirm).
    if (connect) {
      const pick = (index, value) => run(`(()=>{const s=document.querySelector('[data-testid=connection-panel]').querySelectorAll('select')[${index}];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,${JSON.stringify(value)});s.dispatchEvent(new Event('change',{bubbles:true}));return s.value;})()`);
      const panelButton = re => run(`(()=>{const b=[...document.querySelector('[data-testid=connection-panel]').querySelectorAll('button')].find(b=>${re}.test(b.textContent));if(b&&!b.disabled)b.click();return !!b&&!b.disabled;})()`);
      row.connection = { objectsBefore: await run('document.querySelectorAll("#hierarchy-panel button").length') };
      await pick(0, connect.fromId); await sleep(300); await pick(1, connect.toId); await sleep(300); await pick(2, connect.shape || 'auto'); await sleep(300);
      row.connection.previewClicked = await panelButton('/配置案を見る/'); await sleep(3500);
      row.connection.result = await run(`document.querySelector('[data-testid=connection-result]')?.innerText||null`);
      await shot(`${name}-proposal.png`);
      row.connection.confirmClicked = await panelButton('/この案で確定/'); await sleep(2500);
      row.connection.partsInList = await run(`[...document.querySelectorAll('#hierarchy-panel *')].filter(e=>e.children.length===0&&/^(階段|踊り場)/.test(e.textContent.trim())).map(e=>e.textContent.trim())`);
      await shot(`${name}-after-confirm.png`);
    }
    await click('/^全体$/'); await sleep(2500); await shot(`${name}-overview.png`);
    await click('/人の目線/'); await sleep(2500); await shot(`${name}-eye.png`);
    await click('/^入口$/'); await sleep(2500); await shot(`${name}-entrance.png`);
    row.save0 = await saveJson(`${name}-save0`); row.objects0 = row.save0 ? countOf(row.save0) : null;
    // select the second entry of the hierarchy list (the first is usually the ground) and delete it with the edit bar
    await run(`(()=>{if(!document.querySelector('#hierarchy-panel:not(.closed)')){const b=[...document.querySelectorAll('button')].find(b=>/一覧・確認/.test(b.textContent));b&&b.click();}return true;})()`); await sleep(600);
    row.selected = await run(`(()=>{const it=[...document.querySelectorAll('#hierarchy-panel .h-item')][1];if(!it)return null;it.click();return it.textContent.trim().slice(0,60);})()`); await sleep(800);
    row.deleted = await click('/✕ 消す|削除/'); await sleep(1200);
    row.save1 = await saveJson(`${name}-save1-edited`); row.objects1 = row.save1 ? countOf(row.save1) : null;
    row.undone = await click('/Undo|元に戻す/'); await sleep(1500);
    row.save2 = await saveJson(`${name}-save2-undone`); row.objects2 = row.save2 ? countOf(row.save2) : null;
    if (row.save0) { row.reloaded = await load(`${name}-again`, fs.readFileSync(path.join(out, row.save0), 'utf8')); await sleep(6000); const again = await saveJson(`${name}-save3-reloaded`); row.objects3 = again ? countOf(again) : null; }
    const before = files(); row.glbClicked = await click('/GLB出力/');
    const glb = await waitNew(/\.glb$/, before, 300000);
    if (glb) { const b = fs.readFileSync(path.join(out, glb)); row.glb = { bytes: b.length, magic: b.subarray(0, 4).toString('latin1'), version: b.readUInt32LE(4), declaredLength: b.readUInt32LE(8) }; fs.renameSync(path.join(out, glb), path.join(out, `${name}.glb`)); }
    await click('/テストプレイ/'); await sleep(3000);
    const m = await run('({w:innerWidth,h:innerHeight})'), x = Math.round(m.w * .5), y = Math.round(m.h * .5);
    await run('window.__lockErrors=[];document.addEventListener("pointerlockerror",()=>window.__lockErrors.push("error"));document.addEventListener("pointerlockchange",()=>window.__lockErrors.push(document.pointerLockElement?"locked":"unlocked"));true');
    row.playUi = await run('document.body.innerText.includes("画面クリックで視点操作を開始")');
    for (let attempt = 0; attempt < 2 && !(await run('!!document.pointerLockElement')); attempt++) {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
      await sleep(1500);
    }
    row.lockEvents = await run('window.__lockErrors');
    // Synthetic DevTools input can be refused pointer lock; real Windows input to the foreground window is the fallback.
    const winInput = (...args) => spawnSync('powershell', ['-NoProfile', '-File', 'tools/win_input.ps1', '-ProcessId', String(child.pid), ...args], { encoding: 'utf8' }).stdout.trim();
    if (!(await run('!!document.pointerLockElement'))) { row.winClick = winInput('-Action', 'click', '-FractionX', '0.5', '-FractionY', '0.5'); await sleep(1200); }
    await sleep(1200); row.pointerLocked = await run('!!document.pointerLockElement');
    const hashes = []; const hash = async tag => { const r = await tab.send('Page.captureScreenshot', { format: 'png' }); const buf = Buffer.from(r.data, 'base64'); fs.writeFileSync(path.join(out, `${name}-walk-${tag}.png`), buf); hashes.push(buf.length + ':' + buf.subarray(100, 4000).reduce((a, b) => (a * 31 + b) >>> 0, 7)); };
    await hash('0');
    // (2026-11-24, docs chapter 49) where the feet are after each key: a walk counts the metres it went, the forward keys
    // (W) on their own, not only whether the view changed (a start facing a wall changed the view by the side step)
    const feet = async () => run('window.__playerFeet ? [...window.__playerFeet] : null');
    const steps = []; let at = await feet();
    // Forward from the start first (the start must face open floor), then back, sideways and forward again.
    const keys = opts.enter ? [['w', 'KeyW', 87, 10000], ['s', 'KeyS', 83], ['d', 'KeyD', 68], ['w', 'KeyW', 87]] : [['w', 'KeyW', 87], ['s', 'KeyS', 83], ['d', 'KeyD', 68], ['w', 'KeyW', 87]];
    const places = opts.enter ? await run('window.__dioramaPlaces ? JSON.parse(JSON.stringify(window.__dioramaPlaces)) : null') : null;
    // (walking is 5 m/s: hold W as long as the way from the start to the goal takes, so the feet stop in the hall)
    const at0 = at;
    if (opts.enter && places?.goal && at) keys[0][3] = Math.min(15000, Math.round(Math.hypot(places.goal[0] - at[0], places.goal[2] - at[2]) / 5 * 1000) + 600);
    for (const [k, code, vk, ms = 3000] of keys) {
      if (row.winClick) { winInput('-Action', 'hold', '-Key', k, '-Millis', String(ms)); await sleep(300); await hash(`${hashes.length}${k}`); }
      else {
        await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: vk });
        await sleep(ms + 500); await hash(`${hashes.length}${k}`);
        await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: vk });
      }
      const now = await feet();
      steps.push({ key: k, metres: at && now ? +Math.hypot(now[0] - at[0], now[2] - at[2]).toFixed(1) : null }); at = now;
      // inside the house: along the line from the start to the goal (the hall), past the door (the district 「玄関」) by 1 m
      // or more and within 4 m of the line (the walk may stop at the hall's back wall, beyond the goal itself)
      if (opts.enter && steps.length === 1 && places?.goal && now && at0) {
        const g = places.goal, len = Math.hypot(g[0] - at0[0], g[2] - at0[2]) || 1, ux = (g[0] - at0[0]) / len, uz = (g[2] - at0[2]) / len;
        const along = p => (p[0] - at0[0]) * ux + (p[2] - at0[2]) * uz, side = p => Math.abs(-(p[0] - at0[0]) * uz + (p[2] - at0[2]) * ux);
        const door = (places.districts || []).find(d => /玄関|昇降口/.test(d.name))?.p;
        row.enter = { start: at0.map(v => +v.toFixed(1)), end: now.map(v => +v.toFixed(1)), goal: g, door, endAlong: +along(now).toFixed(1), doorAlong: door ? +along(door).toFixed(1) : null, goalAlong: +len.toFixed(1), endSide: +side(now).toFixed(1) };
        row.goalLeftMetres = +Math.hypot(now[0] - g[0], now[2] - g[2]).toFixed(1);
        row.enteredGoal = !!door && row.enter.endAlong > row.enter.doorAlong + 1 && row.enter.endSide < 4;
      }
    }
    row.walkSteps = steps;
    row.walkForwardMetres = +steps.filter(s => s.key === 'w').reduce((a, s) => a + (s.metres || 0), 0).toFixed(1);
    // the first key is W from the start itself: a start facing a wall walks less than 3 m
    row.walkFromStartMetres = steps[0]?.metres ?? null;
    row.walkOk = (row.walkFromStartMetres ?? 0) >= 3;
    row.pointerLockedAfter = await run('!!document.pointerLockElement');
    row.walkDistinctViews = new Set(hashes).size; row.walkViews = hashes.length;
    // release the pointer (Esc) so the end-of-play button can be clicked, then make sure play really ended
    await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await run('document.exitPointerLock&&document.exitPointerLock(),true'); await sleep(800);
    for (let i = 0; i < 3 && await click('/プレイ終了/'); i++) await sleep(1200);
    row.playEnded = !(await run(`[...document.querySelectorAll('button')].some(b=>/プレイ終了/.test(b.textContent))`));
    report.rows.push(row); console.log(JSON.stringify(row));
  }
  tab.close(); browser.close();
} catch (error) { report.error = String(error?.message || error); console.log('ERROR', report.error); }
finally { fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2)); child.kill(); }
