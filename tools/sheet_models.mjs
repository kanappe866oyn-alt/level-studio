// Renders 4-view check sheets (front +Z, right +X, back, oblique from above) of one to three built models side by side, as JPEG files.
// Needs the dev server (npm run dev). Run: SHEETS='[{"name":"buildings_a","ids":["castle_keep"],"zoom":1.4}]' OUT=docs/world-batch-4 npx electron tools/sheet_models.mjs
// Models are read from DIR (default output/original-models); zoom and cy are passed to tools/model-viewer.html.
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';

const sheets = JSON.parse(process.env.SHEETS || '[]'), out = path.resolve(process.env.OUT || 'output/model-sheets'), base = process.env.BASE || 'http://localhost:5173', dir = process.env.DIR || 'output/original-models';
const VIEWS = [{ yaw: 0, pitch: .2 }, { yaw: Math.PI / 2, pitch: .2 }, { yaw: Math.PI, pitch: .2 }, { yaw: .6, pitch: .75 }], CELL = [640, 420];
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
app.disableHardwareAcceleration();
void app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: CELL[0], height: CELL[1], show: false, webPreferences: { backgroundThrottling: false } });
  win.webContents.setBackgroundThrottling(false);
  const compose = new BrowserWindow({ width: 100, height: 100, show: false });
  await compose.loadURL('data:text/html,<canvas id=c></canvas>');
  for (const { name, ids, zoom = 1.3, cy } of sheets) {
    const shots = [];
    try {
      for (const view of VIEWS) {
        win.setContentSize(...CELL);
        await win.loadURL(`${base}/tools/model-viewer.html?dir=${dir}&ids=${ids.join(',')}&yaw=${view.yaw}&pitch=${view.pitch}&zoom=${zoom}${cy === undefined ? '' : `&cy=${cy}`}&w=${CELL[0]}&h=${CELL[1]}`);
        let ready = false;
        for (let i = 0; i < 80 && !ready; i++) { ready = await win.webContents.executeJavaScript('window.__done===true'); if (!ready) await sleep(250); }
        if (!ready) throw Error('viewer timeout');
        shots.push(await win.webContents.executeJavaScript("document.querySelector('canvas').toDataURL('image/png')"));
      }
      const jpeg = await compose.webContents.executeJavaScript(`(async()=>{const c=document.getElementById('c');c.width=${CELL[0] * 2};c.height=${CELL[1] * 2};const g=c.getContext('2d');const urls=${JSON.stringify(shots)};
        for(let i=0;i<4;i++){const img=new Image();await new Promise(r=>{img.onload=r;img.src=urls[i];});g.drawImage(img,(i%2)*${CELL[0]},Math.floor(i/2)*${CELL[1]});}
        return c.toDataURL('image/jpeg',.82);})()`);
      fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(jpeg.split(',')[1], 'base64'));
      console.log('SHEET', name, ids.join(','));
    } catch (e) { console.log('FAIL', name, String(e.message).slice(0, 160)); }
  }
  app.quit();
});
