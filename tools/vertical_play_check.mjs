// (2026-12-09, docs chapter 69) Test play down into the ground with real input, ONE stage per run (in this machine a
// page loaded a second time in one window is never drawn). The editor builds the stage (local reading, no AI),
// 「テストプレイ」 is pressed, the pointer lock taken with a real click; walking is the real W key and turning a mouse move,
// along the checker's way from the start to a place under the ground (a basement room down the stairs, the cave's
// deepest chamber). It passes when the feet end in that place, at its height, without falling through a floor.
//   CASE=basement npx electron tools/vertical_play_check.mjs   (URL, default http://localhost:5207; OUT)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const CASES = {
  basement: ['地下室のあるお屋敷の中を探検する', 'free', 3, 'deepest-basement-room'],
  cave: ['洞窟を探検する', 'free', 5, '奥の間'],
};
const url = process.env.URL || 'http://localhost:5207';
const name = process.env.CASE || 'basement';
const out = path.resolve(process.env.OUT || `output/vertical-2026-12-09/play/${name}`);
const [text, mode, seed, where] = CASES[name] || [];
if (!text) throw new Error(`no case ${name}`);
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1400, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `vertplay-${Date.now()}` } });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const shot = async file => fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
  const [w, h] = win.getContentSize();
  const turn = dx => run(`document.dispatchEvent(new MouseEvent('mousemove',{movementX:${Math.round(dx)},movementY:0,bubbles:true}))`);
  const keyDown = k => win.webContents.sendInputEvent({ type: 'keyDown', keyCode: k });
  const keyUp = k => win.webContents.sendInputEvent({ type: 'keyUp', keyCode: k });
  const player = async () => JSON.parse(await run(`JSON.stringify(window.levelStudioDev?.player||null)`));

  await win.loadURL(`${url}/`);
  await sleep(3500);
  await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
    window.levelStudioDev={...window.levelStudioDev,localReading:true};
    await window.levelStudioDev.generateRequest(${JSON.stringify({ text, mode, seed, useAI: false })});
    for(let i=0;i<400&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
    return true;})()`);
  await sleep(10000);
  // the place and the checker's way to it, worked out in the page from the same request (the stage is deterministic)
  const plan = JSON.parse(await run(`(async()=>{
    const g=await import('/src/diorama/generate.js'), v=await import('/src/diorama/validate.js');
    const r=g.generateDiorama(${JSON.stringify({ text, mode, seed })});
    const ds=r.plan.districts||[];
    const d=${JSON.stringify(where)}==='deepest-basement-room'?ds.filter(d=>(d.p[1]??0)<-1).sort((a,b)=>(a.p[1]??0)-(b.p[1]??0))[0]:ds.find(d=>d.name===${JSON.stringify(where)});
    const nav=v.buildNavigation(r.objects), st=r.report.playStart;
    const a=nav.nearest(st[0],st[2],st[1],2.5,0.8), s=nav.search(a), p=d.p;
    const b=nav.nodeAt(p[0],p[2],p[1]??0,1.2)>=0?nav.nodeAt(p[0],p[2],p[1]??0,1.2):nav.nearest(p[0],p[2],p[1]??0);
    const way=s.reached(b)?nav.pathTo(s.prev,b).filter((n,i,all)=>i%3===0||i===all.length-1).map(n=>[n.x,n.h,n.z]):null;
    return JSON.stringify({place:d.name,p,start:st,way});})()`));
  await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/テストプレイ/.test(b.textContent));b&&b.click();return !!b;})()`);
  await sleep(2500);
  let locked = false;
  for (let i = 0; i < 5 && !locked; i++) {
    win.show(); win.focus(); win.webContents.focus();
    await sleep(400);
    for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, x: Math.round(w / 2), y: Math.round(h * 0.45), button: 'left', clickCount: 1 });
    await sleep(1200);
    locked = await run('!!document.pointerLockElement');
  }
  const report = { name, text, mode, seed, place: plan.place, target: plan.p, locked, errors };
  const done = ok => { report.ok = ok; fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); console.log(JSON.stringify({ name, ok, place: plan.place, arrived: report.arrived, end: report.end, lowest: report.lowest, seconds: report.seconds })); app.exit(ok ? 0 : 1); };
  if (!locked || !plan.way) { await shot('0-no-lock-or-way.png'); return done(false); }
  const a0 = await player();
  await turn(100); await sleep(400);
  const a1 = await player();
  const ang = f => Math.atan2(f[0], f[1]);
  const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
  const perPixel = a0 && a1 ? wrap(ang(a1.facing) - ang(a0.facing)) / 100 : 0;
  await shot('0-start.png');
  // steer along the way with W held (as tools/flow_play_check.mjs); the lowest feet are kept: a floor fallen through shows
  const way = plan.way;
  let k = 0, lowest = Infinity, shots = 0; const t0 = Date.now(); let last = (await player()).feet, lastMove = Date.now(), sides = 0;
  const limit = 25000 + way.length * 700;
  keyDown('W');
  while (Date.now() - t0 < limit && k < way.length) {
    const p = await player();
    const [x, y, z] = p.feet;
    lowest = Math.min(lowest, y);
    const [wx, wy, wz] = way[k];
    if (Math.hypot(wx - x, wz - z) < 0.8 && Math.abs(wy - y) < 0.7) { k++; if (k === Math.floor(way.length / 2) && !shots++) await shot('1-halfway.png'); continue; }
    const diff = wrap(Math.atan2(wx - x, wz - z) - ang(p.facing));
    if (perPixel) await turn(Math.max(-120, Math.min(120, diff / perPixel * 0.8)));
    if (Math.hypot(x - last[0], z - last[2]) > 0.3) { last = p.feet; lastMove = Date.now(); }
    else if (Date.now() - lastMove > 8000) break;
    else if (Date.now() - lastMove > 900) { const side = (sides++ % 2) ? 'A' : 'D'; keyDown(side); await sleep(450); keyUp(side); lastMove = Date.now() - 400; if (k + 1 < way.length) k++; }
    await sleep(30);
  }
  keyUp('W');
  await sleep(400);
  const end = (await player()).feet, fin = way[way.length - 1];
  await shot('2-arrived.png');
  Object.assign(report, {
    seconds: +((Date.now() - t0) / 1000).toFixed(1), end: end.map(v => +v.toFixed(2)), lowest: +lowest.toFixed(2), wayLowest: +Math.min(...way.map(q => q[1])).toFixed(2),
    left: +Math.hypot(fin[0] - end[0], fin[2] - end[2]).toFixed(2), arrived: Math.hypot(fin[0] - end[0], fin[2] - end[2]) < 1.6 && Math.abs(fin[1] - end[1]) < 0.9,
  });
  done(report.arrived && report.lowest > report.wayLowest - 1.5);
});
