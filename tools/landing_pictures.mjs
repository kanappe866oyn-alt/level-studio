// (2026-12-08, docs chapter 64) The stage pictures of the top page, taken from the editor itself (local reading, no AI):
// the editor's panels are hidden so only the 3D view is in the picture. tools/landing_pictures_finish.py then cuts the
// stage out of its flat background (or crops a view) and writes small WebP files to public/images/landing/.
// The script starts its own dev server in this folder (port PORT, default 5197, its own vite cache) and stops it.
//   npx electron tools/landing_pictures.mjs   OUT=output/design-2026-12-08/landing-raw
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { createServer } from 'vite';

const port = Number(process.env.PORT || 5197);
const out = path.resolve(process.env.OUT || 'output/design-2026-12-08/landing-raw');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
// catalog: a checked map by id; request: a sentence; floorView: the editor's 見る階; look: [focus piece, [dx, dy, dz]]
const scenes = [
  { name: 'canal', catalog: 'free-canal-canal_city-701', zoom: 0.62 },
  { name: 'dam', catalog: 'fps-threelane-canyon_dam-101', zoom: 0.72 },
  { name: 'toy', catalog: 'athletic-factory-toy_factory-501', zoom: 0.7 },
  { name: 'temple', catalog: 'free-lake-japanese_town-732', zoom: 0.62 },
  { name: 'bazaar', catalog: 'fps-bomb2-desert_bazaar-202', zoom: 0.72 },
  { name: 'volcano', catalog: 'athletic-tower-volcano_forge-651', zoom: 0.75 },
  { name: 'island', request: { text: '港と砂浜と灯台の岬と裏山がある小さな島をまるごと作って', mode: 'free', seed: 1002 }, wait: 16000, zoom: 0.6 },
  { name: 'school', request: { text: '学校と病院がある町を歩く', seed: 7 }, floorView: '1階部分', look: ['保健室', [-16, 19, 21]], wait: 14000 },
];

app.whenReady().then(async () => {
  const server = await createServer({ root: process.cwd(), cacheDir: path.resolve('tmp/vite-cache-design'), server: { port, strictPort: true }, logLevel: 'warn' });
  await server.listen();
  const win = new BrowserWindow({ width: 1600, height: 1000, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const log = [];
  const build = async s => {
    await win.loadURL(`http://localhost:${port}/`);
    await sleep(2500);
    await run(`(async()=>{for(let i=0;i<6&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
      window.levelStudioDev={...window.levelStudioDev,localReading:true};
      ${s.catalog ? `window.levelStudioDev.openCatalogMap(${JSON.stringify(s.catalog)});` : `await window.levelStudioDev.generateRequest(${JSON.stringify({ ...s.request, useAI: false })});`}
      for(let i=0;i<400&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
      return true;})()`);
    await sleep(s.wait || 9000);
    await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/キャンバスを広げる/.test(b.textContent));if(b)b.click();})()`);
  };
  // ONLY=name,name takes just those pictures again
  const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
  for (const s of scenes.filter(x => !only || only.has(x.name))) {
    let sel = null;
    if (s.look) { await build(s); sel = await run(`window.levelStudioDev.selectPiece(${JSON.stringify(s.look[0])})`); }
    await build(s); // the same request and seed: the same stage, nothing selected
    if (s.floorView) await run(`(()=>{const s=document.querySelector('.deb-floors select');const o=s&&[...s.options].find(o=>o.textContent===${JSON.stringify(s.floorView)});if(!o)return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,o.value);s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    if (s.zoom) await run(`(()=>{const v=window.__dioramaLook();const p=v.position,t=v.target;return window.__dioramaLook(p.map((c,i)=>t[i]+(c-t[i])*${s.zoom}),t);})()`);
    if (s.look) {
      if (sel) { const [x, , z] = sel.pos; const gy = (await run(`window.__dioramaLook.groundAt(${x},${z})`)) ?? sel.pos[1]; const [dx, dy, dz] = s.look[1]; await run(`window.__dioramaLook(${JSON.stringify([x + dx, gy + dy, z + dz])},${JSON.stringify([x, gy, z])})`); }
    }
    await sleep(1500);
    await run(`(()=>{const st=document.createElement('style');st.id='only-view';st.textContent='body *{visibility:hidden!important} canvas{visibility:visible!important}';document.head.appendChild(st);})()`);
    await sleep(1200);
    fs.writeFileSync(path.join(out, `${s.name}.png`), (await win.webContents.capturePage()).toPNG());
    const title = await run(`(document.querySelector('.diorama-report strong,.diorama-report h2,.diorama-report h3')||{}).textContent||''`);
    log.push({ name: s.name, title });
  }
  fs.writeFileSync(path.join(out, 'log.json'), JSON.stringify({ log, errors }, null, 1));
  console.log(JSON.stringify({ log, errors: errors.length }));
  await server.close();
  app.quit();
});
