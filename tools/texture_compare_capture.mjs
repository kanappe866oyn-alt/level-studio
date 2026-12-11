// (2026-11-28, texture finish trial) Opens checked catalog maps on the dev server and saves the same views
// (overview / 3/4 near / eye / rim) for each, so a texture change can be shown side by side with the look before it.
//   npx electron tools/texture_compare_capture.mjs   URL=http://localhost:5174  OUT=output/texture-2026-11-28/before
//   OLD=1 adds ?finish=old (the look before the texture finish)
//   (2026-11-29, docs chapter 56) QUERY='look=candy:B' or 'finish=ch55' adds more to the address (options of a finish)
//   IDS='["fps-threelane-canyon_dam-101"]'  VIEWS='["overview","near","eye","rim"]'
//   (2026-11-28, docs chapter 55) SCENES=tmp/recheck6-run/scenes.json: demo sentences as [["name", {text, mode, seed}]],
//   generated with the local reading (no AI) instead of catalog maps
//   (2026-11-30, docs chapter 57) CAMS=file.json: extra close-up views per scene, {name: [{view, at, face, dist?, up?}]}: the
//   camera stands `dist` m (default 4) in front of `at` along `face` (or behind, when that side is blocked), looking at it
//   (2026-12-09, docs chapter 67) SHELF='{"on":true,"share":"all"}' builds with the model shelf; SHELF_ADD='[["building/8",
//   "house","見本の家"]]' puts models of public/ on the shelf first (window.__dioramaShelf in log.json says what was used)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5174';
const out = path.resolve(process.env.OUT || 'output/texture-2026-11-28/before');
fs.mkdirSync(out, { recursive: true });
const scenes = process.env.SCENES ? JSON.parse(fs.readFileSync(process.env.SCENES, 'utf8')) : null;
const ids = scenes ? scenes.map(([name]) => name) : process.env.IDS ? JSON.parse(process.env.IDS) : [
  'fps-threelane-canyon_dam-101', 'free-oldtown-desert_bazaar-7421', 'free-hill-forest_village-724',
  'free-lake-snow_fortress-733', 'free-valley-jungle_ruins-842', 'athletic-tiers-volcano_forge-982',
];
const extra = [process.env.OLD ? 'finish=old' : '', process.env.QUERY || ''].filter(Boolean).join('&');
const views = process.env.VIEWS ? JSON.parse(process.env.VIEWS) : ['overview', 'near', 'eye', 'rim'];
const cams = process.env.CAMS ? JSON.parse(fs.readFileSync(process.env.CAMS, 'utf8')) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  // (2026-12-04, docs chapter 61) GLB=1: after the views, press GLB出力 and keep the file (its size and how long it took)
  if (process.env.GLB) { fs.mkdirSync(path.join(out, 'glb'), { recursive: true }); win.webContents.session.on('will-download', (_e, item) => { item.setSavePath(path.join(out, 'glb', `${Date.now()}-${item.getFilename()}`)); }); }
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const log = [], glb = [];
  for (const id of ids) {
    const spec = scenes?.find(([name]) => name === id)?.[1];
    if (spec) {
      await win.loadURL(`${url}/${extra ? `?${extra}` : ''}`);
      await sleep(3000);
      await run(`(async()=>{for(let i=0;i<${Number(process.env.BOOT_TRIES || 6)}&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
        window.levelStudioDev={...window.levelStudioDev,localReading:true};
        ${process.env.SHELF ? `for(let i=0;i<40&&!window.levelStudioDev.shelfUse;i++)await new Promise(r=>setTimeout(r,250));
        for(const id of ${process.env.SHELF_DEL || '[]'})await window.levelStudioDev.shelfDelete(id);
        for(const [p,t,n] of ${process.env.SHELF_ADD || '[]'})await window.levelStudioDev.shelfAddPublic(p,t,n);
        window.levelStudioDev.shelfUse(${process.env.SHELF});await new Promise(r=>setTimeout(r,500));` : ''}
        window.__drawT0=performance.now();
        await window.levelStudioDev.generateRequest(${JSON.stringify({ ...spec, useAI: false })});
        // (docs chapter 61) until the stage is drawn: its bounds known and two frames on screen
        for(let i=0;i<200&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        window.__drawMs=Math.round(performance.now()-window.__drawT0);
        return true;})()`);
    } else await win.loadURL(`${url}/?diorama=${encodeURIComponent(id)}${extra ? `&${extra}` : ''}`);
    await sleep(Number(process.env.WAIT || 9000));
    // a wide canvas (no side panels) so the ground fills the picture
    await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/キャンバスを広げる/.test(b.textContent));if(b)b.click();return !!b;})()`);
    // close the result card so it does not cover the left of the picture
    await run(`(()=>{const c=document.querySelector('.diorama-report');const b=c&&[...c.querySelectorAll('button')].find(b=>/閉じる/.test(b.textContent));if(b)b.click();return !!b;})()`);
    // (2026-12-04, docs chapter 61) `floorView` in a scene: choose that option of the editor's 「見る階」 (「1階部分」…)
    if (spec?.floorView) await run(`(()=>{const s=document.querySelector('.deb-floors select');const o=s&&[...s.options].find(o=>o.textContent===${JSON.stringify(spec.floorView)});if(!o)return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await sleep(1500);
    // the same four places for every stage, from its bounds: the fitted overview, a 3/4 view from 14 m up, a
    // walker's eye (1.7 m) looking across the floor, and the island's rim and base seen from outside
    const b = await run(`window.__dioramaLook ? window.__dioramaLook().bounds : null`);
    for (const v of views) {
      let ok = true;
      if (b && v !== 'overview') {
        const [x0, , z0] = b.min, [x1, , z1] = b.max, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0;
        const g = async (x, z) => (await run(`window.__dioramaLook.groundAt(${x},${z})`)) ?? 0;
        let pos, tgt;
        if (v === 'near') { const tx = cx - w * 0.15, tz = cz + d * 0.15, gy = await g(tx, tz); tgt = [tx, gy, tz]; pos = [tx - 10, gy + 14, tz + 16]; }
        if (v === 'eye') { const px = cx - w * 0.05, pz = z1 - d * 0.22, gy = await g(px, pz); pos = [px, gy + 1.7, pz]; tgt = [px + w * 0.08, gy + 0.6, pz - 12]; }
        if (v === 'rim') { const tx = cx - w * 0.2, gy = await g(tx, z1 - 3); tgt = [tx, gy - 3, z1]; pos = [tx - 6, gy + 1, z1 + 14]; }
        ok = await run(`window.__dioramaLook(${JSON.stringify(pos)},${JSON.stringify(tgt)})`);
      }
      await sleep(2500);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(out, `${id}-${v}.png`), img.toPNG());
      log.push({ id, view: v, ok });
    }
    for (const c of cams[id] || []) {
      // the side of the part whose line of sight to it is clear (a window on a wall's far side would be hidden)
      const dist = c.dist || 4, up = c.up ?? 0.4;
      let pos = null;
      for (const sgn of [1, -1]) {
        const cand = [c.at[0] + c.face[0] * dist * sgn, c.at[1] + up, c.at[2] + c.face[1] * dist * sgn];
        const hit = await run(`window.__dioramaLook.firstHit(${JSON.stringify(cand)},${JSON.stringify(c.at)})`);
        if (hit === null || hit > Math.hypot(dist, up) - 0.35) { pos = cand; break; }
      }
      if (!pos) { log.push({ id, view: c.view, ok: false, blocked: true }); continue; }
      await run(`window.__dioramaLook(${JSON.stringify(pos)},${JSON.stringify(c.at)})`);
      await sleep(2000);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(out, `${id}-${c.view}.png`), img.toPNG());
      log.push({ id, view: c.view, ok: true, pos });
    }
    // (2026-12-07, docs chapter 62) FRAMES=1: the frame time over 120 frames of the last view (mean and the worst one, ms)
    const frames = process.env.FRAMES ? await run('new Promise(r=>{let n=0,t0=performance.now(),last=t0,worst=0;const f=t=>{worst=Math.max(worst,t-last);last=t;if(++n<120)requestAnimationFrame(f);else r({mean:+((t-t0)/n).toFixed(1),worst:+worst.toFixed(1)})};requestAnimationFrame(f)})') : null;
    if (spec) glb.push({ id, drawMs: await run('window.__drawMs||null'), shelf: await run('window.__dioramaShelf||null'), ...(frames ? { frames } : {}) });
    if (process.env.GLB && spec) {
      const before = await run('window.__lastGlbBytes||0');
      const t0 = Date.now();
      await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/GLB出力/.test(b.textContent));if(b)b.click();return !!b;})()`);
      let bytes = 0;
      for (let i = 0; i < 120 && !bytes; i++) { await sleep(500); const v = await run('window.__lastGlbBytes||0'); if (v && v !== before) bytes = v; }
      glb[glb.length - 1].glbBytes = bytes; glb[glb.length - 1].glbMs = Date.now() - t0; glb[glb.length - 1].glbTimes = await run('window.__lastGlbTimes||null');
      // (GLB_REPEAT=n: the same copy n times more, to see how much it varies)
      for (let k = 0; k < Number(process.env.GLB_REPEAT || 0); k++) { const b0 = await run('window.__lastGlbBytes||0'); await run('window.__lastGlbBytes=0'); const t1 = Date.now(); await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/GLB出力/.test(b.textContent));if(b)b.click();return !!b;})()`); let v = 0; for (let i = 0; i < 120 && !v; i++) { await sleep(500); v = await run('window.__lastGlbBytes||0'); } glb.push({ id: id + '#' + (k + 2), glbBytes: v || b0, glbMs: Date.now() - t1, glbTimes: await run('window.__lastGlbTimes||null') }); }
    }
    // (2026-12-02, docs chapter 60) `presses: n` in a scene: n presses of 「別の配置で作る」 in the same editor (the first
    // build kept as the editor keeps it), each shot from above as <name>-p<i>-overview.png. Use with VIEWS='["overview"]'
    for (let p = 1; p <= (spec?.presses || 0); p++) {
      await run(`window.levelStudioDev.generateRequest(${JSON.stringify({ text: spec.text, mode: spec.mode, variation: true, useAI: false })})`);
      await sleep(Number(process.env.WAIT || 9000));
      await run(`(()=>{const c=document.querySelector('.diorama-report');const b=c&&[...c.querySelectorAll('button')].find(b=>/閉じる/.test(b.textContent));if(b)b.click();return !!b;})()`);
      await sleep(2500);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(path.join(out, `${id}-p${p}-overview.png`), img.toPNG());
      log.push({ id, view: `p${p}-overview`, ok: true });
    }
  }
  fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify({ log, errors, glb }, null, 1));
  console.log(JSON.stringify({ shots: log.length, errors: errors.length }));
  app.quit();
});
