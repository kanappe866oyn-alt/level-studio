// Opens dist in the desktop shell, loads each project through the editor's own file input and saves only the 3D view as PNG
// for the views the editor offers: 全体 / 人の目線 / 入口 / 高台 (whichever exist for that stage).
//   npm run build && SCENES='[["bike","path/to/project.json"]]' OUT=deliverables/x npx electron tools/shot_stage.mjs
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { app } from 'electron';
import { startDesktop } from '../desktop/application.mjs';
const scenes = JSON.parse(process.env.SCENES || '[]'), out = process.env.OUT || 'output/shots';
const views = (process.env.VIEWS || '全体,人の目線,入口,高台').split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
void startDesktop({ bundleRoot: path.resolve('dist'), userData: path.resolve('tmp/electron-shot-profile'), show: true }).then(async win => {
  win.webContents.setBackgroundThrottling(false);
  await sleep(4000);
  if (process.env.NO_AMBIENCE) await win.webContents.executeJavaScript('globalThis.__LEVEL_STUDIO_NO_AMBIENCE__ = true');
  await win.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));if(b)b.click();})()`);
  await sleep(3000);
  const report = [];
  for (const [name, file] of scenes) {
    let raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    // A captured autosave may be stored compressed.
    if (raw.encoding === 'gzip-base64') raw = JSON.parse(zlib.gunzipSync(Buffer.from(raw.data, 'base64')).toString('utf8'));
    const json = JSON.stringify(raw.drafts?.[0]?.project || raw);
    const ok = await win.webContents.executeJavaScript(`(()=>{const inp=document.querySelector('input[type=file][accept=".json"]');if(!inp)return false;const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(json)}],'${name}.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await sleep(9000);
    for (const label of views) {
      const found = await win.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='${label}');if(!b)return false;b.click();return true;})()`);
      if (!found) { report.push({ name, view: label, shot: false }); continue; }
      await sleep(2600);
      const rect = await win.webContents.executeJavaScript(`(()=>{const c=document.querySelector('canvas');if(!c)return null;const r=c.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),width:Math.round(r.width),height:Math.round(r.height)};})()`);
      const img = rect && rect.width > 200 ? await win.webContents.capturePage(rect) : await win.webContents.capturePage();
      const file2 = `${out}/${name}-${label === '全体' ? 'overview' : label === '人の目線' ? 'eye' : label === '入口' ? 'entrance' : 'high'}.png`;
      fs.writeFileSync(file2, img.toPNG());
      report.push({ name, view: label, shot: true, ok, size: img.getSize() });
      console.log('SHOT', name, label, img.getSize().width + 'x' + img.getSize().height);
    }
  }
  fs.writeFileSync(`${out}/shots.json`, JSON.stringify(report, null, 2));
  app.quit();
});
