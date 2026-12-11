// Real-editor check of the diorama-only flow (dev server, visible Electron window):
// the top page offers diorama maps, one opens and generates; no generator tabs or old "新規生成" remain; a piece is
// selected from the hierarchy and duplicated, rebuilt (この部品を作り直す), moved by number, deleted; a piece is
// added from the list; Undo. After each step the edit bar's re-check note is read and a screenshot is saved.
// The add list only offers what suits the stage's mode; the list's items are recorded, and one of them that only
// that mode offers is added (ADD=<item id> to choose). MAP=<catalog id> opens that checked map via ?diorama=; PIECE / REPICK name the pieces to edit and rebuild.
//   npx electron tools/diorama_edit_check.mjs   (URL=http://localhost:5174  OUT=output/diorama-edit  MAP=fps-threelane-canyon_dam-101)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5174';
const out = path.resolve(process.env.OUT || 'output/diorama-edit');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const report = { steps: [] };
  const run = code => win.webContents.executeJavaScript(code);
  const shot = async name => fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  const note = () => run(`document.querySelector('.deb-note')?.innerText||''`);
  const click = re => run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>${re}.test(b.textContent)&&!b.disabled);if(b)b.click();return !!b;})()`);
  const count = () => run(`document.querySelectorAll('#hierarchy-panel .h-item').length`);
  const step = async (name, fn, wait = 1500) => {
    const before = await count();
    const did = await fn();
    await sleep(wait);
    const row = { name, did, objectsBefore: before, objectsAfter: await count(), note: await note() };
    report.steps.push(row); console.log(JSON.stringify(row));
    await shot(name);
  };
  try {
    if (process.env.MAP) {
      // straight onto one checked map
      report.map = process.env.MAP;
      await win.loadURL(`${url}/?diorama=${encodeURIComponent(process.env.MAP)}`);
      await sleep(9000);
    } else {
      await win.loadURL(url);
      await sleep(3500);
      report.landingScenes = await run(`[...document.querySelectorAll('.lp-scene h3')].map(h=>h.textContent)`);
      report.landingQuick = await run(`[...document.querySelectorAll('.lp-quick-start button')].map(b=>b.textContent.trim())`);
      await shot('0-landing');
      // open the first starter map: it should generate in the editor
      await run(`(()=>{const b=document.querySelector('.lp-scene');if(b)b.click();return !!b;})()`);
      await sleep(9000);
    }
    report.afterStarter = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
    report.tabs = await run(`document.querySelectorAll('.engine-tab').length`);
    report.oldGenerate = await run(`[...document.querySelectorAll('button')].some(b=>/新規生成|対話修正|画像アップロード/.test(b.textContent))`);
    report.editBar = await run(`!!document.querySelector('.diorama-editbar')`);
    // the add list for this stage's mode: groups and item ids
    report.addList = await run(`[...document.querySelectorAll('.deb-add optgroup')].map(g=>({group:g.label,items:[...g.querySelectorAll('option')].map(o=>o.value)}))`);
    report.hiddenOld = await run(`({overlap:document.body.innerText.includes('重なりの目安'),route:document.body.innerText.includes('上下階と歩行経路'),stairs:document.body.innerText.includes('階段でつなぐ')})`);
    await shot('1-starter');
    // open the left list and pick the first compact piece (the gate on the canal map)
    await click('/一覧・確認/'); await sleep(600);
    const pick = name => run(`(()=>{const it=[...document.querySelectorAll('#hierarchy-panel .h-item')].find(i=>i.textContent.includes(${JSON.stringify(name)}));if(it)it.click();return !!it;})()`);
    await step('2-select', () => pick(process.env.PIECE || '中央の主役'), 800);
    report.inspector = await run(`document.querySelector('#inspector-panel')?.innerText.slice(0,200)||''`);
    await step('3-duplicate', () => click('/⧉ 複製/'));
    await step('4-reroll-copy', () => click('/⟲ この部品を作り直す/'));
    await step('5-move-by-number', () => run(`(()=>{const i=document.querySelector('#inspector-panel input[aria-label="X"]');if(!i)return false;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,String(Number(i.value)-3));i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}));i.dispatchEvent(new FocusEvent('blur',{bubbles:true}));i.dispatchEvent(new FocusEvent('focusout',{bubbles:true}));return true;})()`));
    await step('6-delete', () => click('/✕ 消す/'));
    await step('7-add-from-list', () => run(`(()=>{const s=document.querySelector('.deb-add');const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,'house');s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`));
    // an item only this mode offers (FPS: sandbags, athletic: spring, free: cover) - false when it is not listed
    const ids = (report.addList || []).flatMap(g => g.items);
    report.modeItem = process.env.ADD || ['sandbags', 'spring', 'cover'].find(id => ids.includes(id)) || 'house';
    await step('8-add-mode-item', () => run(`(()=>{const s=document.querySelector('.deb-add');if(![...s.options].some(o=>o.value===${JSON.stringify(report.modeItem)}))return false;const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set;set.call(s,${JSON.stringify(report.modeItem)});s.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`));
    await step('9-undo', () => click('/Undo|元に戻す/'));
    await step('10-reroll-generated', async () => { await pick(process.env.REPICK || '奥の'); await sleep(500); return click('/⟲ この部品を作り直す/'); }, 2500);
    report.card = await run(`document.querySelector('.dr-score')?.textContent||''`);
  } catch (e) { report.error = String(e?.message || e); }
  report.errors = errors;
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ map: report.map, addList: report.addList, modeItem: report.modeItem, landingScenes: report.landingScenes, afterStarter: report.afterStarter, tabs: report.tabs, oldGenerate: report.oldGenerate, editBar: report.editBar, hiddenOld: report.hiddenOld, card: report.card, errors: errors.slice(0, 5), error: report.error }));
  app.quit();
});
