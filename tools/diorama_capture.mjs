// Drives the real editor (dev server) in a visible Electron window: types each request into the
// "全景ジオラマ生成" panel, presses 生成, and saves the overview with and without the report card.
//   npx electron tools/diorama_capture.mjs   (checked maps: 4th entry = catalog id, opened via window.levelStudioDev.openCatalogMap; URL=http://localhost:5174  OUT=output/diorama  REQUESTS='[["name","text","mode"]]'  AI=1 reads with Gemini  WAIT=ms)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5174';
const out = path.resolve(process.env.OUT || 'output/diorama');
fs.mkdirSync(out, { recursive: true });
const requests = process.env.REQUESTS ? JSON.parse(process.env.REQUESTS) : [
  ['fps-canyon', '峡谷の水門施設で、青と黄色の拠点を3ルートで結ぶ対戦マップ', 'auto'],
  ['free-canal', '空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街', 'auto'],
  ['athletic-toy', '空に浮かぶ巨大おもちゃ工場のアスレチック。歯車とバネと時計塔', 'auto'],
];
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  const downloads = [];
  win.webContents.session.on('will-download', (_e, item) => { const to = path.join(out, item.getFilename()); item.setSavePath(to); item.once('done', (_ev, state) => downloads.push({ file: path.basename(to), state, bytes: state === 'completed' ? fs.statSync(to).size : 0 })); });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  await win.loadURL(url);
  const run = code => win.webContents.executeJavaScript(code);
  await sleep(3500);
  await run(`(()=>{const b=document.querySelector('button.lp-button-small')||[...document.querySelectorAll('button')].find(b=>/エディタを開く/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await sleep(4000);
  const report = [];
  const toggleCanvas = re => run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>${re}.test(b.textContent));if(b)b.click();return !!b;})()`);
  for (const [name, text, mode, catalogId] of requests) {
    const ok = catalogId ? await run(`(async()=>{
      // checked maps open through the developer entry (the panel has no list any more)
      return window.levelStudioDev?.openCatalogMap(${JSON.stringify(catalogId || '')}) ? 'catalog' : 'no-dev-entry';
    })()`) : await run(`(async()=>{
      if(!document.querySelector('.dg-input')){const b=[...document.querySelectorAll('button')].find(b=>/AI入力|キャンバスを戻す|入力を開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,500));}
      const tab=[...document.querySelectorAll('.engine-tab')].find(b=>/全景/.test(b.textContent)); tab&&tab.click();
      await new Promise(r=>setTimeout(r,300));
      const ta=document.querySelector('.dg-input'); if(!ta) return 'no-input';
      const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; setter.call(ta, ${JSON.stringify(text)}); ta.dispatchEvent(new Event('input',{bubbles:true}));
      // mode: press the button for fps / free / athletic; 'auto' leaves every button off (read from the text)
      for(const b of document.querySelectorAll('.dg-chip.on')) b.click();
      const want=({fps:/FPS/,free:/自由/,athletic:/アスレチック/})[${JSON.stringify(mode)}];
      if(want){const chip=[...document.querySelectorAll('.dg-chip')].find(b=>want.test(b.textContent)); chip&&chip.click();}
      // the AI reads the text whenever a key is set; without AI=1 the tool asks for the local reading
      window.levelStudioDev={...(window.levelStudioDev||{}),localReading:${process.env.AI ? 'false' : 'true'}};
      await new Promise(r=>setTimeout(r,500));
      const go=document.querySelector('.dg-go'); go.click(); return 'clicked';
    })()`);
    await sleep(Number(process.env.WAIT || 6000));
    if (process.env.SIGHT) {
      await run(`(()=>{const b=[...document.querySelectorAll('.diorama-report button')].find(b=>/射線を調べる/.test(b.textContent));b&&b.click();})()`);
      await sleep(2500);
    }
    await toggleCanvas('/キャンバスを広げる/');
    await sleep(1500);
    const status = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
    const card = await run(`document.querySelector('.diorama-report')?.innerText||''`);
    let img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(out, `${name}-card.png`), img.toPNG());
    if (process.env.SIGHT) {
      await run(`(()=>{const b=[...document.querySelectorAll('.diorama-report button')].find(b=>/遮蔽物を置く/.test(b.textContent));b&&b.click();})()`);
      await sleep(3000);
      fs.writeFileSync(path.join(out, `${name}-cover-card.png`), (await win.webContents.capturePage()).toPNG());
    }
    // close the result card, and check that it is really gone (a click during the camera's re-fit can be lost)
    for (let t = 0; t < 4; t++) {
      const open = await run(`(()=>{const b=[...document.querySelectorAll('.diorama-report button')].find(b=>/閉じる/.test(b.textContent));if(b){b.click();return true;}return false;})()`);
      await sleep(1500);
      if (!open) break;
    }
    img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(out, `${name}.png`), img.toPNG());
    if (process.env.GLB) {
      await toggleCanvas('/GLB出力/');
      const t0 = Date.now(); while (Date.now() - t0 < 40000 && !downloads.some(d => d.file.endsWith('.glb') && !d.seen)) await sleep(500);
      const d = downloads.find(d => d.file.endsWith('.glb') && !d.seen); if (d) { d.seen = true; d.scene = name; }
    }
    await toggleCanvas('/編集パネルを戻す/');
    await sleep(800);
    report.push({ name, text, mode, ok, status, card: card.slice(0, 1500) });
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ report, errors, downloads }, null, 2));
  app.quit();
});
