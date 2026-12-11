// (2026-12-08, docs chapter 65) A real test play walk across a town or island: the editor builds the stage (local reading,
// no AI), 「テストプレイ」 is pressed, the pointer lock taken with a real click, and the player is steered with real
// input only (W held, the mouse turned) along the checker's path to each area in turn (TARGETS, default every area).
// For the steps recheck 9 found (a slope's side, a stone stair's side): does the real game get up them?
// One page load per run (in this machine a page loaded twice in one window is not drawn).
//   npx electron tools/play_walk_check.mjs   URL=http://localhost:5198  OUT=output/…/play  TEXT=…  SEED=2201  TARGETS='["住宅地","裏山"]'
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5198';
const out = path.resolve(process.env.OUT || 'output/recheck9-fixes-2026-12-08/play');
const text = process.env.TEXT || '港と砂浜と灯台の岬と裏山がある小さな島をまるごと';
const seed = Number(process.env.SEED || 2201);
const targets = process.env.TARGETS ? JSON.parse(process.env.TARGETS) : null;
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1400, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `play-${Date.now()}` } });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const shot = async name => fs.writeFileSync(path.join(out, name), (await win.webContents.capturePage()).toPNG());
  const [w, h] = win.getContentSize();
  // (the electron input event carries no movementX here: the turn is a mouse move raised in the page, which the
  // game's PointerLockControls reads as from the mouse; walking is the real W key)
  const turn = dx => run(`document.dispatchEvent(new MouseEvent('mousemove',{movementX:${Math.round(dx)},movementY:0,bubbles:true}))`);
  const keyDown = k => win.webContents.sendInputEvent({ type: 'keyDown', keyCode: k });
  const keyUp = k => win.webContents.sendInputEvent({ type: 'keyUp', keyCode: k });
  const player = async () => JSON.parse(await run(`JSON.stringify(window.levelStudioDev?.player||null)`));

  await win.loadURL(`${url}/`);
  await sleep(3500);
  await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
    window.levelStudioDev={...window.levelStudioDev,localReading:true};
    await window.levelStudioDev.generateRequest(${JSON.stringify({ text, mode: 'free', seed, useAI: false })});
    for(let i=0;i<400&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
    return true;})()`);
  await sleep(12000);
  // the checker's ways, worked out in the page from the same request (the stage is deterministic)
  const areas = JSON.parse(await run(`(async()=>{
    const g=await import('/src/diorama/generate.js'), v=await import('/src/diorama/validate.js');
    const r=g.generateDiorama(${JSON.stringify({ text, mode: 'free', seed })});
    window.__walkNav=v.buildNavigation(r.objects);
    window.__wayTo=(from,p)=>{const nav=window.__walkNav;const a=nav.nearest(from[0],from[2],from[1],2.5,0.8);const s=nav.search(a);const b=nav.nodeAt(p[0],p[2],p[1]??0,1.2)>=0?nav.nodeAt(p[0],p[2],p[1]??0,1.2):nav.nearest(p[0],p[2],p[1]??0);if(a<0||!s.reached(b))return null;return nav.pathTo(s.prev,b).filter((n,i,all)=>i%3===0||i===all.length-1).map(n=>[n.x,n.h,n.z]);};
    return JSON.stringify({title:r.report.title,districts:r.plan.districts.map(d=>({name:d.name,p:d.p})),links:r.plan.town?.links||[]});})()`));
  await run(`(()=>{const b=[...document.querySelectorAll('button.play-btn,button')].find(b=>/テストプレイ/.test(b.textContent));b&&b.click();return !!b;})()`);
  await sleep(2500);
  // the pointer lock: the window in front, a real click on the view (tried a few times)
  let locked = false;
  for (let i = 0; i < 5 && !locked; i++) {
    win.show(); win.focus(); win.webContents.focus();
    await sleep(400);
    for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, x: Math.round(w / 2), y: Math.round(h * 0.45), button: 'left', clickCount: 1 });
    await sleep(1200);
    locked = await run('!!document.pointerLockElement');
  }
  if (!locked) { fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ text, seed, locked, errors }, null, 1)); await shot('0-no-lock.png'); console.log(JSON.stringify({ locked })); app.exit(1); return; }
  // which way and how far a mouse move turns the view
  const a0 = await player();
  await turn(100); await sleep(400);
  const a1 = await player();
  const ang = f => Math.atan2(f[0], f[1]);
  const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
  const perPixel = a0 && a1 ? wrap(ang(a1.facing) - ang(a0.facing)) / 100 : 0;
  await shot('0-start.png');
  const rows = [];
  const list = (targets ? areas.districts.filter(d => targets.includes(d.name)) : areas.districts);
  for (const d of list) {
    const start = await player();
    const way = JSON.parse(await run(`JSON.stringify(window.__wayTo(${JSON.stringify(start.feet)},${JSON.stringify(d.p)}))`));
    if (!way) { rows.push({ area: d.name, ok: false, why: 'no path from here' }); continue; }
    let k = 0, t0 = Date.now(), last = start.feet, lastMove = Date.now(), stuckAt = null, maxY = start.feet[1], sidestep = false, sides = 0;
    const limit = 20000 + way.length * 3 * 0.5 / 5 * 1000 * 2;
    keyDown('W');
    while (Date.now() - t0 < limit && k < way.length) {
      const p = await player();
      const [x, y, z] = p.feet;
      maxY = Math.max(maxY, y);
      const [wx, wy, wz] = way[k];
      if (Math.hypot(wx - x, wz - z) < 0.8 && Math.abs(wy - y) < 0.7) { k++; continue; }
      const want = Math.atan2(wx - x, wz - z), have = ang(p.facing);
      const diff = wrap(want - have);
      if (perPixel) await turn(Math.max(-120, Math.min(120, diff / perPixel * 0.8)));
      if (Math.hypot(x - last[0], z - last[2]) > 0.3) { last = p.feet; lastMove = Date.now(); }
      else if (Date.now() - lastMove > 8000) { stuckAt = p.feet.map(v => +v.toFixed(2)); break; }
      else if (Date.now() - lastMove > 900 && !sidestep) {
        // stopped by a trunk or a post: as a player does, step sideways a moment (D, then A the next time)
        const side = (sides++ % 2) ? 'A' : 'D';
        sidestep = true; keyDown(side); await sleep(450); keyUp(side); sidestep = false; lastMove = Date.now() - 400;
        if (k + 1 < way.length) k++;
      }
      await sleep(30);
    }
    keyUp('W');
    await sleep(300);
    const end = await player();
    const fin = way[way.length - 1];
    const left = Math.hypot(fin[0] - end.feet[0], fin[2] - end.feet[2]);
    const ok = left < 1.6 && Math.abs(fin[1] - end.feet[1]) < 0.7;
    rows.push({ area: d.name, ok, seconds: +((Date.now() - t0) / 1000).toFixed(1), left: +left.toFixed(2), rose: +(maxY - start.feet[1]).toFixed(2), end: end.feet.map(v => +v.toFixed(2)), ...(stuckAt ? { stuckAt } : {}) });
    await shot(`area-${rows.length}-${d.name}.png`);
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
  const result = { text, seed, title: areas.title, links: areas.links, locked, perPixel, rows, errors };
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(result, null, 1));
  console.log(JSON.stringify({ locked, reached: rows.filter(r => r.ok).length + '/' + rows.length }));
  app.exit(0);
});
