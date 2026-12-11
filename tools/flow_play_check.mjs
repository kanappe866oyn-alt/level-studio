// (2026-12-09, docs chapter 68) Test play of a flow of play with real input, ONE stage per run (in this machine a page
// loaded a second time in one window is never drawn). The editor builds the stage (local reading, no AI),
// 「テストプレイ」 is pressed, the pointer lock taken with a real click; walking is the real W key and turning a mouse move.
//   CASE=free-indoor npx electron tools/flow_play_check.mjs   (URL, default http://localhost:5205; OUT)
// For a key and its door:  1. the shut door holds (walk at it from 3 m before: the feet stay on this side)
//                          2. walk the checker's way to the key (taken: the game says so)
//                          3. walk on through the door (it opens as the key comes near) to the chest / 2 m beyond it
// For a switch and its door: the same with the switch.
// For a switch and its bridge (a course: the switch is past jumps the tool does not steer, so the player is put there
// with levelStudioDev.placePlayer):  1. before the switch, walking off the bridge's end does not get across
//                          2. put at the switch: pressed, the bridge comes out   3. walk across the bridge to its far end
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { FLOW_SHOW_CASES } from './flow_diagram.mjs';

const url = process.env.URL || 'http://localhost:5205';
const name = process.env.CASE || 'free-indoor';
const out = path.resolve(process.env.OUT || `output/play-flow-2026-12-09/play/${name}`);
const row = FLOW_SHOW_CASES.find(c => c[3] === name);
if (!row) throw new Error(`no case ${name}`);
const [text, mode, seed] = row;
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1400, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `flowplay-${Date.now()}` } });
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
  const flowNow = async () => JSON.parse(await run(`JSON.stringify(window.levelStudioDev?.flow||null)`));
  const said = async () => run(`(()=>{const e=[...document.querySelectorAll('*')].find(e=>e.children.length===0&&/鍵を手に入れた|扉を開けた|鍵がかかっている|スイッチを押した|近道の扉が開いた|向こう側からしか|スイッチで開く扉/.test(e.textContent));return e?e.textContent.trim():null;})()`);

  await win.loadURL(`${url}/`);
  await sleep(3500);
  await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
    window.levelStudioDev={...window.levelStudioDev,localReading:true};
    await window.levelStudioDev.generateRequest(${JSON.stringify({ text, mode, seed, useAI: false })});
    for(let i=0;i<400&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
    return true;})()`);
  await sleep(10000);
  // the flow and the checker's ways in each state, worked out in the page from the same request (the stage is deterministic)
  const flow = JSON.parse(await run(`(async()=>{
    const g=await import('/src/diorama/generate.js'), v=await import('/src/diorama/validate.js'), F=await import('/src/diorama/flow.js');
    const r=g.generateDiorama(${JSON.stringify({ text, mode, seed })});
    const navs={};
    window.__navOf=key=>navs[key]||(navs[key]=v.buildNavigation(F.flowStateObjects(r.objects,{open:new Set(key?key.split(','):[]),doors:true,bridges:false})));
    window.__way=(key,from,p)=>{const nav=window.__navOf(key);const a=nav.nearest(from[0],from[2],from[1],2.5,0.8);const s=nav.search(a);const b=nav.nodeAt(p[0],p[2],p[1]??0,1.2)>=0?nav.nodeAt(p[0],p[2],p[1]??0,1.2):nav.nearest(p[0],p[2],p[1]??0);if(a<0||!s.reached(b))return null;return nav.pathTo(s.prev,b).filter((n,i,all)=>i%3===0||i===all.length-1).map(n=>[n.x,n.h,n.z]);};
    const piece=id=>{const o=r.objects.find(o=>o.diorama?.flow?.id===id);return o&&{id,role:o.diorama.flow.role,p:o.diorama.flow.p||[o.pos[0],o.pos[1]-o.size[1]/2,o.pos[2]],name:o.name};};
    const s=r.plan.flow.steps[0];
    return JSON.stringify({line:r.plan.flow.line,start:r.report.playStart,target:r.plan.flow.target||r.plan.anchors.goal,step:{id:s.id,kind:s.kind,door:s.door||null,bridge:s.bridge||null,oneWay:!!s.oneWay,opener:piece(s.id+':'+s.opener.role),thing:piece(s.id+(s.door?':door':':bridge'))}});})()`));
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
  const report = { name, text, mode, seed, line: flow.line, locked, rows: [], errors };
  const done = ok => { report.ok = ok; fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1)); console.log(JSON.stringify({ name, ok, rows: report.rows.map(r => `${r.ok ? '✓' : '×'} ${r.what}`) })); app.exit(ok ? 0 : 1); };
  if (!locked) { await shot('0-no-lock.png'); return done(false); }
  const a0 = await player();
  await turn(100); await sleep(400);
  const a1 = await player();
  const ang = f => Math.atan2(f[0], f[1]);
  const wrap = d => Math.atan2(Math.sin(d), Math.cos(d));
  const perPixel = a0 && a1 ? wrap(ang(a1.facing) - ang(a0.facing)) / 100 : 0;
  await shot('0-start.png');
  // steer along a way with W held (as tools/play_walk_check.mjs)
  const walkWay = async way => {
    let k = 0; const t0 = Date.now(); let last = (await player()).feet, lastMove = Date.now(), sides = 0;
    const limit = 20000 + way.length * 600;
    keyDown('W');
    while (Date.now() - t0 < limit && k < way.length) {
      const p = await player();
      const [x, y, z] = p.feet;
      const [wx, wy, wz] = way[k];
      if (Math.hypot(wx - x, wz - z) < 0.8 && Math.abs(wy - y) < 0.7) { k++; continue; }
      const diff = wrap(Math.atan2(wx - x, wz - z) - ang(p.facing));
      if (perPixel) await turn(Math.max(-120, Math.min(120, diff / perPixel * 0.8)));
      if (Math.hypot(x - last[0], z - last[2]) > 0.3) { last = p.feet; lastMove = Date.now(); }
      else if (Date.now() - lastMove > 8000) break;
      else if (Date.now() - lastMove > 900) { const side = (sides++ % 2) ? 'A' : 'D'; keyDown(side); await sleep(450); keyUp(side); lastMove = Date.now() - 400; if (k + 1 < way.length) k++; }
      await sleep(30);
    }
    keyUp('W');
    await sleep(300);
    const end = (await player()).feet, fin = way[way.length - 1];
    return { seconds: +((Date.now() - t0) / 1000).toFixed(1), left: +Math.hypot(fin[0] - end[0], fin[2] - end[2]).toFixed(2), end: end.map(v => +v.toFixed(2)), arrived: Math.hypot(fin[0] - end[0], fin[2] - end[2]) < 1.6 && Math.abs(fin[1] - end[1]) < 0.9 };
  };
  const hold = async (from, toward, ms) => { await run(`window.levelStudioDev.placePlayer(${JSON.stringify(from)},${JSON.stringify(toward)})`); await sleep(300); keyDown('W'); await sleep(ms); keyUp('W'); await sleep(300); return (await player()).feet.map(v => +v.toFixed(2)); };
  const { step } = flow, opener = step.opener, thing = step.thing;
  const openKey = [opener.id, thing.id].join(',');
  if (step.door) {
    const d = step.door, c = [d.cx, d.h, d.cz];
    // 1. the shut door holds: the way through it (doors open) gives the side the player comes from
    const through = JSON.parse(await run(`JSON.stringify(window.__way(${JSON.stringify(openKey)},${JSON.stringify(opener.p)},${JSON.stringify(c)}))`));
    const side = p => Math.sign((p[0] - d.cx) * d.d[0] + (p[2] - d.cz) * d.d[1]);
    const before = through && through.length > 2 ? through[Math.max(0, through.length - 3)] : [d.cx - d.d[0] * 3, d.h, d.cz - d.d[1] * 3];
    const s0 = side(before);
    // (from a point of that way, a few metres before the door: a spot in line with the door may be inside a wall)
    const feet = await hold(before, c, 2500);
    const msg = await said();
    await shot('1-door-shut.png');
    report.rows.push({ what: '閉じた扉で止まる（扉に向かって2.5秒歩く）', ok: side(feet) === s0 && Math.hypot(feet[0] - d.cx, feet[2] - d.cz) > 0.3, feet, said: msg });
    // back to the start (put there: the hold above moved the player), then walk to the opener
    await run(`window.levelStudioDev.placePlayer(${JSON.stringify(flow.start)},null)`); await sleep(500);
    const toOpener = JSON.parse(await run(`JSON.stringify(window.__way('',${JSON.stringify(flow.start)},${JSON.stringify(opener.p)}))`));
    const r1 = toOpener ? await walkWay(toOpener) : { arrived: false, why: 'no way' };
    await sleep(500);
    const f1 = await flowNow(); const m1 = await said();
    await shot(`2-${opener.role}.png`);
    report.rows.push({ what: `${opener.role === 'key' ? '鍵' : 'スイッチ'}まで歩く（${opener.name}）`, ok: r1.arrived && !!f1 && (opener.role === 'key' ? f1.keys > 0 : f1.pressed.includes(opener.id)), ...r1, flow: f1, said: m1 });
    // 3. on through the door
    const goal = mode === 'fps' ? [d.cx + d.d[0] * s0 * -2.5, d.h, d.cz + d.d[1] * s0 * -2.5] : flow.target;
    const here = (await player()).feet;
    const way2 = JSON.parse(await run(`JSON.stringify(window.__way(${JSON.stringify(openKey)},${JSON.stringify(here)},${JSON.stringify(goal)}))`));
    const r2 = way2 ? await walkWay(way2) : { arrived: false, why: 'no way' };
    const m2 = await said();
    const f2 = await flowNow();
    await shot('3-through-door.png');
    report.rows.push({ what: `扉を開けて通る（${mode === 'fps' ? '扉の向こう2.5m' : '宝箱'}まで）`, ok: r2.arrived && side(r2.end || here) !== s0, ...r2, flow: f2, said: m2 });
  } else if (step.bridge) {
    const { a, b } = step.bridge;
    // 1. before the switch: walking from the bridge's far end toward its near end does not get across
    const f0 = await hold(a, b, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 5 * 1000 + 1200));
    await shot('1-no-bridge.png');
    report.rows.push({ what: 'スイッチの前は橋がなく渡れない', ok: Math.hypot(b[0] - f0[0], b[2] - f0[2]) > 1.6 || Math.abs(b[1] - f0[1]) > 0.9, feet: f0 });
    // 2. put at the switch (past the course's jumps): pressed, the bridge comes out
    await run(`window.levelStudioDev.placePlayer(${JSON.stringify(opener.p)},${JSON.stringify(a)})`);
    await sleep(2500);
    const f1 = await flowNow(); const m1 = await said();
    await shot('2-switch.png');
    report.rows.push({ what: 'スイッチの所に移す → 押されて橋が出る（スイッチまでのジャンプは省略）', ok: !!f1 && f1.pressed.includes(opener.id) && f1.opened.includes(thing.id), flow: f1, said: m1 });
    // 3. across the bridge with W
    await run(`window.levelStudioDev.placePlayer(${JSON.stringify(a)},${JSON.stringify(b)})`); await sleep(400);
    const way = JSON.parse(await run(`JSON.stringify((()=>{const w=window.__way(${JSON.stringify(openKey)},${JSON.stringify(a)},${JSON.stringify(b)});return w;})())`)) || [b];
    const r = await walkWay(way);
    await shot('3-across-bridge.png');
    report.rows.push({ what: '出た橋を歩いて渡る', ok: r.arrived, ...r });
  }
  done(report.rows.every(r => r.ok));
});
