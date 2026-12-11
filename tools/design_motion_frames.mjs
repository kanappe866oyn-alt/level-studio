// (2026-12-08, docs chapter 64 round 2) Frame series of the top page's section motion, for choosing a proposal.
// The motion follows scrolling, so a "frame" is a scroll position (and, for the pointer, a time after the pointer arrives).
// Starts its own dev server (PORT, default 5199, own vite cache) and stops it. No editor, no test play.
//   npx electron tools/design_motion_frames.mjs   MOTIONS=-,a,b,c   OUT=output/design-2026-12-08/round2/frames
// "-" is the page without a proposal (before). Writes OUT/<motion>/<section>-<k>.png at 1440x900.
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'vite';

const port = Number(process.env.PORT || 5199);
const out = path.resolve(process.env.OUT || 'output/design-2026-12-08/round2/frames');
const motions = (process.env.MOTIONS || '-,a,b,c').split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));
// [name, the element whose place sets the scroll (not one that moves itself), the element to frame]
const SECTIONS = [
  ['modes', '.lp-modes', '.lp-modes'],
  ['island', 'section[aria-labelledby="lp-town-title"]', 'section[aria-labelledby="lp-town-title"]'],
  ['inside', 'section[aria-labelledby="lp-inside-title"]', 'section[aria-labelledby="lp-inside-title"]'],
  ['rows', '.lp-rows', '.lp-rows'],
  ['starters', '.lp-starters', '.lp-starters'],
];
// how far the element has come into the screen: 0 = its top at the bottom edge, 1 = its bottom at the top edge
const ENTER = [0.03, 0.11, 0.19, 0.32];
const meta = {};

app.on('window-all-closed', () => {}); // one window per proposal: closing one must not quit
app.whenReady().then(async () => {
  const server = await createServer({ root: process.cwd(), cacheDir: path.resolve('tmp/vite-cache-motion'), optimizeDeps: { entries: ['index.html'] } /* not every page under output/ */, server: { port, strictPort: true }, logLevel: 'warn' });
  await server.listen();
  const errors = [];
  for (const m of motions) {
    const dir = path.join(out, m === '-' ? 'before' : m); fs.mkdirSync(dir, { recursive: true });
    const win = new BrowserWindow({ width: 1440, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `motion-${Date.now()}` } });
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(`${m}: ${message.slice(0, 200)}`); });
    const run = code => win.webContents.executeJavaScript(code);
    const shot = async file => fs.writeFileSync(path.join(dir, file), (await win.webContents.capturePage()).toPNG());
    const url = `http://localhost:${port}/${m === '-' ? '' : `?motion=${m}`}`;
    // a dev server can abort a load while it re-optimises its packages: try again a few times
    for (let t = 0; t < 4; t++) { try { await win.loadURL(url); break; } catch { await sleep(1500); } }
    await sleep(m === motions[0] ? 5000 : 2500);
    // load every lazy picture first, so frames show motion and not loading
    await run(`(async()=>{document.querySelectorAll('.lp img').forEach(i=>i.loading='eager');await Promise.all([...document.querySelectorAll('.lp img')].map(i=>i.decode().catch(()=>0)));return 1;})()`);
    const scroll = y => run(`(()=>{const s=document.querySelector('.lp');s.style.scrollBehavior='auto';s.scrollTop=${y};s.dispatchEvent(new Event('scroll'));return s.scrollTop;})()`);
    const box = sel => run(`(()=>{const s=document.querySelector('.lp'),e=document.querySelector(${JSON.stringify(sel)});const r=e.getBoundingClientRect();return {top:r.top-s.getBoundingClientRect().top+s.scrollTop,height:r.height,h:s.clientHeight};})()`);
    // the framed element's place on the screen, kept with each frame so the sheet can cut the same window from every frame
    const frame = sel => run(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [Math.max(0,r.left),Math.max(0,r.top),Math.min(innerWidth,r.right),Math.min(innerHeight,r.bottom)].map(Math.round);})()`);
    for (const [name, sel] of SECTIONS) {
      const b = await box(sel);
      if (name === 'island' || name === 'inside') {
        // these follow the scroll: frames are scroll positions
        for (let k = 0; k < ENTER.length; k++) {
          await scroll(b.top - b.h + ENTER[k] * (b.h + b.height)); await sleep(450); await shot(`${name}-${k}.png`);
          meta[`${m}/${name}-${k}`] = await frame(SECTIONS.find(x => x[0] === name)[2]);
        }
      } else {
        // these play once when they come into view: one scroll, frames are times after it
        await scroll(b.top - b.h * 0.55); const t0 = Date.now();
        for (const [k, t] of [[0, 90], [1, 380], [2, 800], [3, 1900]]) { await sleep(Math.max(0, t - (Date.now() - t0))); await shot(`${name}-${k}.png`); }
      }
      if (name === 'modes' && m === 'b') {
        for (const [k, t] of [[0, 0], [1, 0.25], [2, 0.5], [3, 0.75], [4, 1]]) { await scroll(b.top + (b.height - b.h) * t); await sleep(450); await shot(`turn-${k}.png`); }
      }
      if (name === 'modes') {
        // the pointer on the middle card (b: on the front card in the middle of the turn)
        await scroll(m === 'b' ? b.top + (b.height - b.h) * 0.5 : b.top - 40); await sleep(500);
        for (const [k, card] of [['fps', 0], ['free', 1], ['jump', 2]]) {
          if (m === 'b') { await scroll(b.top + (b.height - b.h) * card / 2); await sleep(400); }
          const pt = await run(`(()=>{const c=document.querySelectorAll('.lp-mode')[${card}];const r=c.querySelector('.lp-mode-art').getBoundingClientRect();const x=r.left+r.width*.72,y=r.top+r.height*.3;c.querySelector('.lp-mode-art').dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:x,clientY:y,pointerType:'mouse'}));return [x,y];})()`);
          for (const [f, t] of [[0, 350], [1, 1200], [2, 2100]]) { await sleep(f === 0 ? t : t - [350, 1200, 2100][f - 1]); await shot(`hover-${k}-${f}.png`); meta[`${m}/hover-${k}-${f}`] = await frame('.lp-modes'); }
          void pt;
          await run(`document.querySelector('.lp-modes').dispatchEvent(new PointerEvent('pointerleave'))`); await sleep(300);
        }
      }
    }
    // a short film: the page scrolls from the modes to the samples, then the pointer visits each mode card
    const vdir = path.join(dir, 'film'); fs.mkdirSync(vdir, { recursive: true });
    let n = 0;
    const still = async () => fs.writeFileSync(path.join(vdir, `${String(n++).padStart(4, '0')}.jpg`), (await win.webContents.capturePage()).resize({ width: 800 }).toJPEG(78));
    const a = await box('#lp-modes'), z = await box('#lp-starters');
    const from = a.top - a.h * 0.9, to = z.top + z.height - a.h;
    for (let i = 0; i <= 150; i++) { await scroll(from + (to - from) * i / 150); await sleep(30); await still(); }
    await scroll(m === 'b' ? a.top + (a.height - a.h) * 0.5 : a.top - 40); await sleep(500);
    for (let card = 0; card < 3; card++) {
      if (m === 'b') { await scroll(a.top + (a.height - a.h) * card / 2); await sleep(300); }
      await run(`(()=>{const c=document.querySelectorAll('.lp-mode')[${card}].querySelector('.lp-mode-art');const r=c.getBoundingClientRect();c.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:r.left+r.width*.72,clientY:r.top+r.height*.3,pointerType:'mouse'}));})()`);
      const t0 = Date.now(); while (Date.now() - t0 < 2600) { await still(); await sleep(40); }
    }
    win.destroy();
  }
  if (process.env.CHECK) {
    // CHECK=1: the still versions: a 390-wide phone, and a desktop with "reduce motion" (both must show everything at once)
    for (const [kind, w, h] of [['phone', 390, 844], ['reduced', 1440, 900]]) {
      const dir = path.join(out, 'check'); fs.mkdirSync(dir, { recursive: true });
      const win = new BrowserWindow({ width: w, height: h, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `check-${Date.now()}` } });
      if (kind === 'reduced') { win.webContents.debugger.attach('1.3'); await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); }
      for (let t = 0; t < 4; t++) { try { await win.loadURL(`http://localhost:${port}/`); break; } catch { await sleep(1500); } }
      await sleep(2500);
      const run = code => win.webContents.executeJavaScript(code);
      await run(`(async()=>{document.querySelectorAll('.lp img').forEach(i=>i.loading='eager');await Promise.all([...document.querySelectorAll('.lp img')].map(i=>i.decode().catch(()=>0)));return 1;})()`);
      for (const [name, sel] of [['modes', '#lp-modes'], ['island', 'section[aria-labelledby="lp-town-title"]'], ['rows', 'section[aria-labelledby="lp-more-title"]'], ['starters', '#lp-starters']]) {
        await run(`(()=>{const s=document.querySelector('.lp'),e=document.querySelector(${JSON.stringify(sel)});s.style.scrollBehavior='auto';s.scrollTop+=e.getBoundingClientRect().top-s.getBoundingClientRect().top-70;})()`);
        await sleep(120); // no waiting for motion: these must already be in place
        fs.writeFileSync(path.join(dir, `${kind}-${name}.png`), (await win.webContents.capturePage()).toPNG());
      }
      win.destroy();
    }
  }
  const metaFile = path.join(out, 'frames.json');
  const old = fs.existsSync(metaFile) ? JSON.parse(fs.readFileSync(metaFile, 'utf8')) : {};
  fs.writeFileSync(metaFile, JSON.stringify({ ...old, ...meta }, null, 0));
  console.log(JSON.stringify({ out, errors }));
  await server.close();
  app.quit();
});
