// (2026-12-09, docs chapter 68) Before / after pictures of the flow of play, ONE scene per run (in this machine a page
// loaded a second time in one window is never drawn: a fresh electron and a fresh storage each time).
// Needs a dev server already running (URL, default http://localhost:5205). No AI (local reading), no test play.
//   CASE=free-indoor VARIANT=before npx electron tools/flow_capture.mjs
// CASE is a name from FLOW_SHOW_CASES (tools/flow_diagram.mjs). VARIANT=before builds the same sentence and seed
// without the flow step (levelStudioDev.noFlow, the stage as it was before chapter 68); after keeps it and also
// takes the result card (its 遊びの流れ line).
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { FLOW_SHOW_CASES } from './flow_diagram.mjs';
import { generateDiorama } from '../src/diorama/generate.js';

const url = process.env.URL || 'http://localhost:5205';
const out = path.resolve(process.env.OUT || 'output/play-flow-2026-12-09/pictures');
const name = process.env.CASE || 'free-indoor';
const variant = process.env.VARIANT === 'before' ? 'before' : 'after';
const row = FLOW_SHOW_CASES.find(c => c[3] === name);
if (!row) throw new Error(`no case ${name}`);
const [text, mode, seed] = row;
fs.mkdirSync(out, { recursive: true });
// the flow's pieces (built here the same way, local reading): a close view of each, the same view before and after
const pieces = generateDiorama({ text, mode, seed }).objects.filter(o => o.diorama?.kind === 'flow' && o.diorama.flow.role !== 'fence')
  .map(o => ({ role: o.diorama.flow.role, name: o.name, p: o.diorama.flow.p || [o.pos[0], o.pos[1] - o.size[1] / 2, o.pos[2]] }))
  .sort((a, b) => ['key', 'switch', 'door', 'bridge', 'chest'].indexOf(a.role) - ['key', 'switch', 'door', 'bridge', 'chest'].indexOf(b.role));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `flow-${Date.now()}` } });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const info = { name, variant, text, mode, seed };
  await win.loadURL(`${url}/`);
  await sleep(3500);
  await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
    window.levelStudioDev={...window.levelStudioDev,localReading:true,noFlow:${variant === 'before'}};
    await window.levelStudioDev.generateRequest(${JSON.stringify({ text, mode, seed, useAI: false })});
    for(let i=0;i<300&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
    return true;})()`);
  await sleep(Number(process.env.WAIT || 9000));
  // the result card: its flow line (after) and a picture of it
  Object.assign(info, await run(`(()=>{const c=document.querySelector('.diorama-report');const f=c&&c.querySelector('.dr-flow');const r=c&&c.getBoundingClientRect();return {flowLine:f?f.textContent.trim():null,card:r&&{x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(Math.min(r.height,1000-r.y))}};})()`));
  if (variant === 'after' && info.card) fs.writeFileSync(path.join(out, `${name}-card.png`), (await win.webContents.capturePage(info.card)).toPNG());
  await run(`(()=>{const c=document.querySelector('.diorama-report');const b=c&&[...c.querySelectorAll('button')].find(b=>/閉じる/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/キャンバスを広げる/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await sleep(2000);
  fs.writeFileSync(path.join(out, `${name}-${variant}.png`), (await win.webContents.capturePage()).toPNG());
  // close views: a building shows only the floor of the piece (見る階), the view looks down on it from a little south-east
  info.close = [];
  for (const [i, q] of pieces.entries()) {
    const floor = await run(`(()=>{const s=document.querySelector('select[aria-label="見る階"]');if(!s)return 0;const n=s.options.length-1;const f=Math.max(1,Math.min(n,Math.round(${q.p[1]}/3.75)+1));Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,String(f));s.dispatchEvent(new Event('change',{bubbles:true}));return f;})()`);
    await sleep(1200);
    const [x, y, z] = q.p;
    await run(`window.__dioramaLook(${JSON.stringify([x + 8, y + 15, z + 10])}, ${JSON.stringify([x, y + 0.5, z])})`);
    await sleep(1500);
    const file = `${name}-${variant}-${i + 1}-${q.role}.png`;
    fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
    info.close.push({ file, role: q.role, name: q.name, p: q.p, floor });
  }
  fs.writeFileSync(path.join(out, `${name}-${variant}.json`), JSON.stringify({ ...info, errors }, null, 1));
  console.log(JSON.stringify({ name, variant, flowLine: info.flowLine, errors: errors.length }));
  app.exit(0);
});
