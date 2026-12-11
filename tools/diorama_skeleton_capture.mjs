// Stage 3 of the originality work (2026-11-18, docs chapter 44): pictures to judge the assembled skeletons by eye.
// For each request of tools/diorama_skeleton_prompts.mjs, in the real editor (dev server), with the local reading:
//   <id>-asm.png   the stage as built now (an assembled skeleton when the request gets one), seed = the sentence's
//   <id>-type.png  the same request as the type the generator built before the work (BEFORE=<local.json of the
//                  before run>: its layout and seed), for comparison
//   <id>-s0..s4    FIVE=1: the first build and four presses of 「別の配置で作る」
// The result card is closed before each picture.
//   npx electron tools/diorama_skeleton_capture.mjs   URL=http://localhost:5176  OUT=output/skeleton-2026-11-18/shots
//   IDS=sf01,sp02   BEFORE=output/skeleton-2026-11-18/before/local.json   FIVE=1   WAIT=ms   ASM=1
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { SKELETON_PROMPTS } from './diorama_skeleton_prompts.mjs';
import { PLACE_PROMPTS } from './diorama_place_prompts.mjs';
import { measuringSeed, editorSeed } from '../src/diorama/seeds.js';

const url = process.env.URL || 'http://localhost:5176';
const out = path.resolve(process.env.OUT || 'output/skeleton-2026-11-18/shots');
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
// (2026-11-22, docs chapter 46) SET=place: the requests that name a place (tools/diorama_place_prompts.mjs); FIVEONLY=1
// takes only the five pictures (no before run needed)
const before = process.env.FIVEONLY ? { rows: [] } : JSON.parse(fs.readFileSync(process.env.BEFORE || 'output/skeleton-2026-11-18/before/local.json', 'utf8'));
const beforeRow = Object.fromEntries(before.rows.map(r => [r.id, r]));
const list = (process.env.SET === 'place' ? PLACE_PROMPTS : SKELETON_PROMPTS).filter(p => !ids || ids.has(p.id));
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  await win.loadURL(url);
  const run = code => win.webContents.executeJavaScript(code);
  // the first load may still be compiling: open the editor until the tools' hook is there (up to 2 minutes)
  for (let t = 0; t < 40; t++) {
    await sleep(3000);
    const ready = await run(`(()=>{if(window.levelStudioDev?.generateRequest)return true;const b=document.querySelector('button.lp-button-small')||[...document.querySelectorAll('button')].find(b=>/エディタを開く/.test(b.textContent));if(b)b.click();return false;})()`).catch(() => false);
    if (ready) break;
  }
  await sleep(2000);
  const rows = [];
  const shoot = async (name, request) => {
    // the card was closed after the last picture: a new build opens it again
    await run(`window.levelStudioDev.generateRequest(${JSON.stringify(request)})`);
    const t0 = Date.now();
    let status = '';
    while (Date.now() - t0 < 60000) {
      await sleep(800);
      status = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
      const open = await run(`!!document.querySelector('.diorama-report .dr-mode')`);
      if ((open && /^検査 \d/.test(status.trim())) || /失敗|できませんでした/.test(status)) break;
    }
    await sleep(Number(process.env.WAIT || 4000));
    const card = await run(`(document.querySelector('.diorama-report .dr-mode')?.innerText||'')`);
    for (let t = 0; t < 4; t++) {
      const open = await run(`(()=>{const b=[...document.querySelectorAll('.diorama-report button')].find(b=>/閉じる/.test(b.textContent));if(b){b.click();return true;}return false;})()`);
      await sleep(1200);
      if (!open) break;
    }
    fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG());
    return { status: status.slice(0, 160), card };
  };
  for (const p of list) {
    const b = beforeRow[p.id];
    // the sentence's own seed (as the generator gives without one), so both pictures start from the same seed
    const row = { id: p.id, text: p.text };
    // (ch.45) ASM=1: the asm picture is always the assembled skeleton (layout 'assembled'), for the type-vs-assembled pairs
    if (!process.env.FIVEONLY) row.asm = await shoot(`${p.id}-asm`, { text: p.text, mode: p.intent, seed: b.seed, ...(process.env.ASM ? { layout: 'assembled' } : {}) });
    if (b?.layout && !process.env.FIVEONLY) row.type = await shoot(`${p.id}-type`, { text: p.text, mode: p.intent, seed: b.seed, layout: b.layout });
    // FIVE=1: the first build and four presses of 「別の配置で作る」 (seed stepped as the editor does, vary = press number)
    if (process.env.FIVE) { let seed = measuringSeed(0); row.s0 = await shoot(`${p.id}-s0`, { text: p.text, mode: p.intent, seed }); for (let i = 1; i < 5; i++) { seed = editorSeed({ variation: true, previousSeed: seed }); row[`s${i}`] = await shoot(`${p.id}-s${i}`, { text: p.text, mode: p.intent, seed, vary: i }); } }
    rows.push(row);
    console.log(p.id, row.asm?.card || row.s0?.card, '|', row.type?.card || '');
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ rows }, null, 1));
  app.quit();
});
