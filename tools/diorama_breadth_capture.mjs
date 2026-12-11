// Breadth audit capture (2026-11-14): types each request of tools/diorama_breadth_prompts.mjs into the real editor
// (dev server) with no mode button pressed, generates, and saves the overview with the result card closed. For each
// one it also records what was actually built, read back from the editor's autosave (design_rationale.diorama:
// mode, layout, world, mood, seed, and the AI's reading when it was used) and the card's text.
//   npx electron tools/diorama_breadth_capture.mjs     (URL=http://localhost:5174  OUT=output/breadth-2026-11-14/<run>
//   AI=1 uses the AI reading (the key the dev server already has; it is never read or written here), else local
//   IDS=f01,p02 to limit, SET=room (the 20 room / object requests), TEMPERATURE=0 (measuring; not TEMP, the Windows temp folder), WAIT=ms, CARD=1 adds a picture with the card's 依頼の反映 opened)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { BREADTH_PROMPTS } from './diorama_breadth_prompts.mjs';
import { ROOM_OBJECT_PROMPTS } from './diorama_room_object_prompts.mjs';
import { STAGE1_PROMPTS } from './diorama_stage1_prompts.mjs';
import { STAGE2_PROMPTS } from './diorama_stage2_prompts.mjs';
import { STAGE3_PROMPTS } from './diorama_stage3_prompts.mjs';
import { STAGE4_PROMPTS } from './diorama_stage4_prompts.mjs';
import { STAGE5_PROMPTS } from './diorama_stage5_prompts.mjs';
import { STAGE6_PROMPTS } from './diorama_stage6_prompts.mjs';
import { MECHANICS_PROMPTS } from './diorama_mechanics_prompts.mjs';
import { EXPAND1_PROMPTS } from './diorama_expand1_prompts.mjs';
import { EXPAND2_PROMPTS } from './diorama_expand2_prompts.mjs';
import { EXPAND3_PROMPTS } from './diorama_expand3_prompts.mjs';
import { EXPAND4_PROMPTS } from './diorama_expand4_prompts.mjs';
import { JOIN_PROMPTS } from './diorama_join_prompts.mjs';

const url = process.env.URL || 'http://localhost:5174';
const out = path.resolve(process.env.OUT || `output/breadth-2026-11-14/${process.env.AI ? 'ai' : 'local'}`);
fs.mkdirSync(out, { recursive: true });
const ids = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
// SET=room: the 20 requests of the room and object work instead of the 40 breadth requests; SET=stage1 the 15 of stage 1, SET=stage2 the 16 of stage 2,
// SET=mechanics the 18 probes of the ways of playing (2026-11-16)
const list = (process.env.SET === 'room' ? ROOM_OBJECT_PROMPTS : process.env.SET === 'stage1' ? STAGE1_PROMPTS : process.env.SET === 'stage2' ? STAGE2_PROMPTS : process.env.SET === 'stage3' ? STAGE3_PROMPTS : process.env.SET === 'stage4' ? STAGE4_PROMPTS : process.env.SET === 'stage5' ? STAGE5_PROMPTS : process.env.SET === 'stage6' ? STAGE6_PROMPTS : process.env.SET === 'mechanics' ? MECHANICS_PROMPTS : process.env.SET === 'expand1' ? EXPAND1_PROMPTS : process.env.SET === 'expand2' ? EXPAND2_PROMPTS : process.env.SET === 'expand3' ? EXPAND3_PROMPTS : process.env.SET === 'expand4' ? EXPAND4_PROMPTS : process.env.SET === 'join' ? JOIN_PROMPTS : BREADTH_PROMPTS).filter(p => !ids || ids.has(p.id));
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  await win.loadURL(url);
  const run = code => win.webContents.executeJavaScript(code);
  await sleep(3500);
  await run(`(()=>{const b=document.querySelector('button.lp-button-small')||[...document.querySelectorAll('button')].find(b=>/エディタを開く/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await sleep(4000);
  const rows = [];
  for (const p of list) {
    const typed = await run(`(async()=>{
      if(!document.querySelector('.dg-input')){const b=[...document.querySelectorAll('button')].find(b=>/入力を開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,600));}
      const ta=document.querySelector('.dg-input'); if(!ta) return 'no-input';
      const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set; setter.call(ta, ${JSON.stringify(p.text)}); ta.dispatchEvent(new Event('input',{bubbles:true}));
      for(const b of document.querySelectorAll('.dg-chip.on')) b.click();
      window.levelStudioDev={...(window.levelStudioDev||{}),localReading:${process.env.AI ? 'false' : 'true'}${process.env.TEMPERATURE ? `,temperature:${Number(process.env.TEMPERATURE)}` : ''}};
      await new Promise(r=>setTimeout(r,400));
      document.querySelector('.dg-go').click(); return 'clicked';
    })()`);
    // wait until the panel reports a result (the AI call can take a while), then a little for the camera
    const t0 = Date.now();
    let status = '';
    while (Date.now() - t0 < 90000) {
      await sleep(1000);
      status = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
      if (/^検査 \d|失敗|エラー/.test(status.trim())) break;
    }
    await sleep(Number(process.env.WAIT || 5000));
    // CARD=1: also a picture with the card's 依頼の反映 opened (<id>-card.png), before the card is closed
    if (process.env.CARD) {
      await run(`(()=>{const t=document.querySelector('.diorama-report .dr-fid-tab');if(t&&t.getAttribute('aria-expanded')!=='true')t.click();return !!t;})()`);
      await sleep(1200);
      fs.writeFileSync(path.join(out, `${p.id}-card.png`), (await win.webContents.capturePage()).toPNG());
    }
    const card = await run(`document.querySelector('.diorama-report')?.innerText||''`);
    for (let t = 0; t < 4; t++) {
      const open = await run(`(()=>{const b=[...document.querySelectorAll('.diorama-report button')].find(b=>/閉じる/.test(b.textContent));if(b){b.click();return true;}return false;})()`);
      await sleep(1500);
      if (!open) break;
    }
    fs.writeFileSync(path.join(out, `${p.id}.png`), (await win.webContents.capturePage()).toPNG());
    // what was built: the newest autosave's design rationale (the drafts are compressed; the app's own reader,
    // loaded from the dev server, opens them)
    let built = null;
    for (let t = 0; t < 10 && !built; t++) {
      built = await run(`(async()=>{try{const m=await import('/src/core/draftStorage.js');const {drafts}=m.readDrafts();const n=[...drafts].sort((a,b)=>Date.parse(b.savedAt)-Date.parse(a.savedAt))[0];const r=n?.project?.metadata?.design_rationale?.diorama;return r&&r.request&&r.request.text===${JSON.stringify(p.text)}?JSON.stringify(r):null;}catch(e){return null}})()`);
      if (!built) await sleep(1000);
    }
    // VARIATIONS=n (stage 6): press 「別の配置で作る」 n-1 more times, one picture each (<id>-v1.png ...)
    const variations = [];
    for (let v = 1; v < Number(process.env.VARIATIONS || 1); v++) {
      const before = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
      const pressed = await run(`(()=>{const b=document.querySelector('.dg-variation');if(b&&!b.disabled){b.click();return true;}return false;})()`);
      const t1 = Date.now();
      let st = '';
      while (Date.now() - t1 < 60000) { await sleep(800); st = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`); if (/^検査 \d|失敗|エラー/.test(st.trim()) && Date.now() - t1 > 1500) break; }
      await sleep(Number(process.env.WAIT || 5000));
      for (let t = 0; t < 4; t++) { const open = await run(`(()=>{const b=[...document.querySelectorAll('.diorama-report button')].find(b=>/閉じる/.test(b.textContent));if(b){b.click();return true;}return false;})()`); await sleep(1200); if (!open) break; }
      fs.writeFileSync(path.join(out, `${p.id}-v${v}.png`), (await win.webContents.capturePage()).toPNG());
      variations.push({ pressed, status: st, before });
    }
    rows.push({ id: p.id, text: p.text, typed, status, card: card.slice(0, 1200), built: built ? JSON.parse(built) : null, ...(variations.length ? { variations } : {}) });
    console.log(p.id, status, built ? 'built' : 'no-record');
  }
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ ai: !!process.env.AI, rows, errors }, null, 2));
  app.quit();
});
