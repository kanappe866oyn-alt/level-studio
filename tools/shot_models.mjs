// Saves PNG renders of tools/model-viewer.html (the viewer's canvas) without needing a visible browser.
// Needs the dev server (npm run dev). Run: JOBS='[{"name":"a","query":"dir=public/cover&ids=1,2&yaw=0.5"}]' OUT=output/model-shots npx electron tools/shot_models.mjs
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';

const jobs = JSON.parse(process.env.JOBS || '[]'), out = path.resolve(process.env.OUT || 'output/model-shots'), base = process.env.BASE || 'http://localhost:5173';
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
app.disableHardwareAcceleration();
void app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1200, height: 700, show: false, webPreferences: { backgroundThrottling: false } });
  win.webContents.setBackgroundThrottling(false);
  for (const { name, query, w = 1200, h = 700 } of jobs) {
    win.setContentSize(w, h);
    try {
      await win.loadURL(`${base}/tools/model-viewer.html?${query}&w=${w}&h=${h}`);
      let ready = false;
      for (let i = 0; i < 80 && !ready; i++) { ready = await win.webContents.executeJavaScript('window.__done===true'); if (!ready) await sleep(250); }
      if (!ready) { console.log('TIMEOUT', name); continue; }
      const url = await win.webContents.executeJavaScript("document.querySelector('canvas').toDataURL('image/png')");
      fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(url.split(',')[1], 'base64'));
      console.log('SHOT', name, path.join(out, `${name}.png`));
    } catch (e) { console.log('FAIL', name, String(e.message).slice(0, 160)); }
  }
  app.quit();
});
