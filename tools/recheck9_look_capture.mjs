// (2026-12-08, docs chapter 65) Before / after pictures for recheck 9's look fixes, ONE scene per run (in this machine a
// page loaded a second time in one window is never drawn: a fresh electron and a fresh storage each time).
// Needs a dev server already running (URL, default http://localhost:5198). No AI (local reading), no test play.
//   npx electron tools/recheck9_look_capture.mjs  SCENE=top-phone  OUT=output/recheck9-fixes-2026-12-08/before
// Scenes:
//   top-phone                 the top page at 375 x 812, first view
//   stage:<name>              a stage's fitted overview, wide canvas, card closed: STAGE='{"text","mode","seed"}'
//   edit-bar                  1600 x 1000, both side panels open, 「学校と校庭」 (2105), a piece chosen (PICK)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5198';
const out = path.resolve(process.env.OUT || 'output/recheck9-fixes-2026-12-08/before');
const scene = process.env.SCENE || 'top-phone';
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const errors = [];

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const phone = scene === 'top-phone';
  const win = new BrowserWindow({ width: phone ? 375 : 1600, height: phone ? 812 : 1000, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `r9fix-${Date.now()}` } });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const run = code => win.webContents.executeJavaScript(code);
  const shot = async file => fs.writeFileSync(path.join(out, file), (await win.webContents.capturePage()).toPNG());
  const info = {};
  await win.loadURL(`${url}/`);
  await sleep(phone ? 6000 : 3500);
  if (phone) {
    // the top bar: its height and the launch button's (one line is about the font size + padding)
    Object.assign(info, await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/エディタを開く/.test(b.textContent));const bar=b&&b.closest('header,nav,div');const r=b&&b.getBoundingClientRect();const br=bar&&bar.getBoundingClientRect();return {button:r&&{w:Math.round(r.width),h:Math.round(r.height),top:Math.round(r.top)},bar:br&&{h:Math.round(br.height),bottom:Math.round(br.bottom)},text:b&&b.textContent,lineHeight:b&&parseFloat(getComputedStyle(b).lineHeight)};})()`));
    await shot('top-phone.png');
  } else {
    const spec = scene === 'edit-bar' ? { text: '学校と校庭', mode: 'free', seed: 2105 } : JSON.parse(process.env.STAGE);
    await run(`(async()=>{for(let i=0;i<8&&!window.levelStudioDev?.generateRequest;i++){const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,1500));}
      window.levelStudioDev={...window.levelStudioDev,localReading:true};
      await window.levelStudioDev.generateRequest(${JSON.stringify({ ...spec, useAI: false })});
      for(let i=0;i<300&&!(window.__dioramaLook&&window.__dioramaLook().bounds);i++)await new Promise(r=>setTimeout(r,50));
      return true;})()`);
    await sleep(Number(process.env.WAIT || 9000));
    await run(`(()=>{const c=document.querySelector('.diorama-report');const b=c&&[...c.querySelectorAll('button')].find(b=>/閉じる/.test(b.textContent));if(b)b.click();return !!b;})()`);
    if (scene === 'edit-bar') {
      info.picked = await run(`(()=>{const r=window.levelStudioDev.selectPiece(${JSON.stringify(process.env.PICK || '図書室')});return !!r;})()`);
      await sleep(2500);
      // every button of the edit bar: its text and whether it took more than one line
      info.buttons = await run(`(()=>{const bar=document.querySelector('.diorama-editbar');if(!bar)return null;const r=bar.getBoundingClientRect();return {bar:{w:Math.round(r.width),h:Math.round(r.height)},buttons:[...bar.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>{const lh=parseFloat(getComputedStyle(b).lineHeight)||16;const range=document.createRange();range.selectNodeContents(b);const lines=[...range.getClientRects()].reduce((s,x)=>s.add(Math.round(x.top)),new Set()).size;return {text:b.textContent.trim(),w:Math.round(b.getBoundingClientRect().width),h:Math.round(b.getBoundingClientRect().height),lines};})};})()`);
      await shot('edit-bar.png');
    } else {
      await run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/キャンバスを広げる/.test(b.textContent));if(b)b.click();return !!b;})()`);
      await sleep(2000);
      await shot(`${scene.replace(/^stage:/, '')}.png`);
    }
  }
  fs.writeFileSync(path.join(out, `${scene.replace(/[:]/g, '-')}.json`), JSON.stringify({ scene, info, errors }, null, 1));
  console.log(JSON.stringify({ scene, info, errors: errors.length }));
  app.exit(0);
});
