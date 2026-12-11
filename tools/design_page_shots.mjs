// (2026-12-08, docs chapter 64) Pictures of static design pages (the proposals) at a few scroll points, through a dev
// server that is already running (BASE, default http://localhost:5196). Also a short frame series of the opening.
//   npx electron tools/design_page_shots.mjs  SHOTS=output/design-2026-12-08/proposals/shots.json  OUT=output/design-2026-12-08/proposals/shots
// shots.json: [{ "page": "output/.../a.html", "name": "a", "scrolls": [0, 1.2, 3], "frames": [200, 600, 1200], "width": 1440, "height": 900 }]
// scrolls are in screen heights; frames are times after load (ms) for the opening.
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const base = process.env.BASE || 'http://localhost:5196';
const out = path.resolve(process.env.OUT || 'output/design-2026-12-08/proposals/shots');
const list = JSON.parse(fs.readFileSync(process.env.SHOTS || 'output/design-2026-12-08/proposals/shots.json', 'utf8'));
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.on('window-all-closed', () => {}); // one window per page: do not quit when a page's window is closed
app.whenReady().then(async () => {
  const errors = [];
  for (const s of list) {
    const win = new BrowserWindow({ width: s.width || 1440, height: s.height || 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `design-${Date.now()}` } /* a fresh, unsaved storage: no saved drafts in the pictures */ });
    win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(`${s.name}: ${message.slice(0, 200)}`); });
    const shot = async file => fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
    const t0 = Date.now();
    // a dev server can abort the first load (ERR_ABORTED / ERR_FAILED while it reloads): try again once
    try { await win.loadURL(`${base}/${s.page}`); } catch { await sleep(800); await win.loadURL(`${base}/${s.page}`); }
    for (const f of s.frames || []) { await sleep(Math.max(0, f - (Date.now() - t0))); await shot(`${s.name}-open-${f}.png`); }
    await sleep(1800);
    if (s.pointer) await win.webContents.executeJavaScript(`(()=>{const x=innerWidth*${s.pointer[0]},y=innerHeight*${s.pointer[1]};(document.elementFromPoint(x,y)||window).dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:x,clientY:y}));})()`);
    for (const y of s.scrolls || [0]) {
      await win.webContents.executeJavaScript(`(()=>{document.documentElement.style.scrollBehavior='auto';const el=${s.scroller ? `document.querySelector(${JSON.stringify(s.scroller)})` : 'document.scrollingElement'};el.scrollTop=${y}*innerHeight;dispatchEvent(new Event('scroll'));})()`);
      await sleep(1100);
      await shot(`${s.name}-scroll-${String(y).replace('.', '_')}.png`);
    }
    win.destroy();
  }
  console.log(JSON.stringify({ out, errors }));
  app.quit();
});
