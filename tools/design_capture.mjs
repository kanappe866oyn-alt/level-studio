// (2026-12-08, docs chapter 64) Pictures of the top page and the editor for the design review: the same few screens
// before and after a look change. No test play; one stage is built with the local reading (no AI).
// The script starts its own dev server in this folder (port PORT, default 5197, its own vite cache) and stops it.
//   npx electron tools/design_capture.mjs   OUT=output/design-2026-12-08/before
// Shots: lp-top, lp-mid, lp-bottom, lp-mobile (390 wide), editor-first, editor-built, editor-editing.
// WAITING=1 instead takes editor-waiting: the wait card while a whole island is being made.
// Also writes timing.json: the top page's first paint (FCP) and largest paint (LCP) in this dev server (not a build).
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'vite';

const port = Number(process.env.PORT || 5197);
const out = path.resolve(process.env.OUT || 'output/design-2026-12-08/before');
const text = process.env.STAGE_TEXT || '運河の町を歩く';
const pick = process.env.PICK || '街の家1';
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const server = await createServer({ root: process.cwd(), cacheDir: path.resolve('tmp/vite-cache-design'), server: { port, strictPort: true }, logLevel: 'warn' });
  await server.listen();
  const win = new BrowserWindow({ width: 1440, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `design-${Date.now()}` } /* a fresh, unsaved storage: no saved drafts in the pictures */ });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const shot = async file => fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
  const scrollTo = where => run(`(()=>{const s=document.querySelector('.lp');if(!s)return false;s.style.scrollBehavior='auto';s.scrollTop=${where}==='bottom'?s.scrollHeight:${where}==='mid'?s.scrollHeight*0.42:0;s.dispatchEvent(new Event('scroll'));return true;})()`);

  // the top page: one warm-up load (the dev server compiles on the first request), then the measured load
  await win.loadURL(`http://localhost:${port}/`);
  await sleep(4000);
  await win.loadURL(`http://localhost:${port}/`);
  await sleep(3500);
  const timing = await run(`new Promise(res=>{const r={};new PerformanceObserver(l=>{for(const e of l.getEntries())r.lcp=Math.round(e.startTime);}).observe({type:'largest-contentful-paint',buffered:true});const fcp=performance.getEntriesByName('first-contentful-paint')[0];r.fcp=fcp&&Math.round(fcp.startTime);setTimeout(()=>res(r),300);})`);
  fs.writeFileSync(path.join(out, 'timing.json'), JSON.stringify({ note: 'dev server, 1440x900, second load', ...timing }, null, 1));
  await shot('lp-top.png');
  await scrollTo("'mid'"); await sleep(1800); await shot('lp-mid.png');
  await scrollTo("'bottom'"); await sleep(1800); await shot('lp-bottom.png');
  win.setContentSize(390, 844); await sleep(400);
  await win.loadURL(`http://localhost:${port}/`); await sleep(3000);
  await shot('lp-mobile.png');
  win.setContentSize(1440, 900); await sleep(400);

  // the editor: first screen, a built stage, a chosen piece
  await win.loadURL(`http://localhost:${port}/`); await sleep(2500);
  await run(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く|はじめる/.test(b.textContent));b&&b.click();return !!b;})()`);
  await sleep(6000);
  await shot('editor-first.png');
  if (process.env.WAITING) {
    // WAITING=1: only the wait card, while a whole island is being made (the build holds the page, so the last frame shows)
    await run(`(async()=>{for(let i=0;i<20&&!window.levelStudioDev?.generateRequest;i++)await new Promise(r=>setTimeout(r,500));
      window.levelStudioDev={...window.levelStudioDev,localReading:true};
      window.levelStudioDev.generateRequest(${JSON.stringify({ text: '港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って', seed: 1002, useAI: false })});
      return true;})()`);
    await sleep(15);
    await shot('editor-waiting.png');
    await sleep(20000);
    await server.close(); app.quit(); return;
  }
  await run(`(async()=>{for(let i=0;i<20&&!window.levelStudioDev?.generateRequest;i++)await new Promise(r=>setTimeout(r,500));
    window.levelStudioDev={...window.levelStudioDev,localReading:true};
    await window.levelStudioDev.generateRequest(${JSON.stringify({ text, seed: 7, useAI: false })});
    for(let i=0;i<300&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
    return true;})()`);
  await sleep(9000);
  await shot('editor-built.png');
  await run(`window.levelStudioDev.selectPiece(${JSON.stringify(pick)})`);
  await sleep(2500);
  await shot('editor-editing.png');

  fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify({ text, pick, errors }, null, 1));
  console.log(JSON.stringify({ out, timing, errors: errors.length }));
  await server.close();
  app.quit();
});
