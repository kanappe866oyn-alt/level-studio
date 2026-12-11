// Test play with real input: generate a stage, press "テストプレイ" (generated stages start at their start point), take the pointer lock with a real click,
// hold W, jump with Space, and save what the player sees.
//   npx electron tools/diorama_play_check.mjs   (URL, OUT, TEXT, MODE)
// It also measures the walking speed from where the feet are before and after holding W (window.levelStudioDev.player)
// and records the card's play-time estimate (report.fidelity.playTime), so the estimate's walking speed can be checked.
// RIDE=1 (2026-11-16): on a stage with buggies, walks a short way, presses E to get in and measures the riding speed.
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5174';
const out = path.resolve(process.env.OUT || 'output/diorama/play');
const text = process.env.TEXT || '空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街';
const mode = process.env.MODE || 'auto';
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1400, height: 900, show: true, webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  await win.loadURL(url);
  const run = code => win.webContents.executeJavaScript(code);
  const shot = async name => fs.writeFileSync(path.join(out, name), (await win.webContents.capturePage()).toPNG());
  const key = async (keyCode, ms) => { win.webContents.sendInputEvent({ type: 'keyDown', keyCode }); await sleep(ms); win.webContents.sendInputEvent({ type: 'keyUp', keyCode }); };
  await sleep(3000);
  await run(`(()=>{const b=document.querySelector('button.lp-button-small');if(b)b.click();})()`);
  await sleep(3500);
  await run(`(async()=>{
    const ta=document.querySelector('.dg-input');
    const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; setter.call(ta, ${JSON.stringify(text)}); ta.dispatchEvent(new Event('input',{bubbles:true}));
    for(const b of document.querySelectorAll('.dg-chip.on')) b.click();
    const want=({fps:/FPS/,free:/自由/,athletic:/アスレチック/})[${JSON.stringify(mode)}];
    if(want){const chip=[...document.querySelectorAll('.dg-chip')].find(b=>want.test(b.textContent)); chip&&chip.click();}
    window.levelStudioDev={...(window.levelStudioDev||{}),localReading:true};
    await new Promise(r=>setTimeout(r,200)); document.querySelector('.dg-go').click();
  })()`);
  await sleep(6000);
  await run(`(()=>{const b=[...document.querySelectorAll('button.play-btn')].find(b=>/テストプレイ/.test(b.textContent));b&&b.click();})()`);
  await sleep(1500);
  // a real click on the canvas takes the pointer lock
  const [w, h] = win.getContentSize();
  for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, x: Math.round(w / 2), y: Math.round(h * 0.4), button: 'left', clickCount: 1 });
  await sleep(1200);
  const locked = await run('!!document.pointerLockElement');
  await shot('0-start.png');
  const feet = () => run(`JSON.stringify(window.levelStudioDev?.player||null)`).then(t => JSON.parse(t));
  const before = await feet();
  await key('W', process.env.RIDE ? 900 : 1800);
  const after = await feet();
  const walk = before && after ? { metres: +Math.hypot(after.feet[0] - before.feet[0], after.feet[2] - before.feet[2]).toFixed(2), seconds: +((after.t - before.t) / 1000).toFixed(2) } : null;
  if (walk) walk.speed = +(walk.metres / Math.max(walk.seconds, 0.01)).toFixed(2);
  await sleep(300);
  await shot('1-walked.png');
  let ride = null;
  if (process.env.RIDE) {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'E' }); await sleep(80); win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'E' });
    await sleep(300);
    const riding = await run('!!window.levelStudioDev?.riding');
    const a = await feet();
    await key('W', 1500);
    const b = await feet();
    ride = { riding, metres: a && b ? +Math.hypot(b.feet[0] - a.feet[0], b.feet[2] - a.feet[2]).toFixed(2) : null, seconds: a && b ? +((b.t - a.t) / 1000).toFixed(2) : null };
    if (ride.metres !== null) ride.speed = +(ride.metres / Math.max(ride.seconds, 0.01)).toFixed(2);
    await shot('1b-riding.png');
  }
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Space' });
  await sleep(220);
  await shot('2-jump-peak.png');
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Space' });
  await sleep(900);
  await key('W', 2500);
  await shot('3-walked-more.png');
  if (process.env.EXTRA_WAIT) {
    // look down toward the ground and wait: rising lava / water should come up and reset the player
    for (let i = 0; i < 6; i++) { win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(w / 2), y: Math.round(h * 0.4) + 40 * (i + 1), movementX: 0, movementY: 40 }); await sleep(50); }
    await sleep(Number(process.env.EXTRA_WAIT));
    await shot('4-later.png');
  }
  const hud = await run(`[...document.querySelectorAll('[role=status],.play-progress,.play-hint')].map(e=>e.textContent.trim()).filter(Boolean).join(' | ').slice(0,400)`);
  const estimate = await run(`(async()=>{try{const m=await import('/src/core/draftStorage.js');const {drafts}=m.readDrafts();const n=[...drafts].sort((a,b)=>Date.parse(b.savedAt)-Date.parse(a.savedAt))[0];const r=n?.project?.metadata?.design_rationale?.diorama?.request;if(!r)return null;const g=await import('/src/diorama/generate.js');const rep=g.generateDiorama(r).report;return JSON.stringify({layout:rep.layout,playTime:rep.fidelity?.playTime||null,fidelity:rep.fidelity&&{total:rep.fidelity.total,met:rep.fidelity.met}});}catch(e){return null}})()`);
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ text, mode, locked, hud, walk, ride, estimate: estimate ? JSON.parse(estimate) : null, errors }, null, 2));
  console.log(JSON.stringify({ locked, walk, ride, estimate: estimate ? JSON.parse(estimate) : null }));
  app.quit();
});
