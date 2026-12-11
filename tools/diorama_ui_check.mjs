// Layout check of the generator screen at a fixed window size (default 1400x850, dev server): pictures before
// generating, after generating (panel folded, card open), with a piece selected, with the card closed and with the
// panel opened again; for each, the rectangles of the card, the edit bar, the dock and the 3D view, and whether any of
// them overlap; where the stage is drawn and how much of the 3D view it takes (width, height and area, and whether it
// runs under an overlay); that the piece operations are only on the edit bar; the Hierarchy tags, the folded
// panel's text and the scale-model checkbox, and the card's 依頼の反映 row (folded and opened). Report: <OUT>/report.json
//   npx electron tools/diorama_ui_check.mjs   (URL=http://localhost:5174  OUT=output/diorama-ui  SIZE=1400x850  TEXT=...)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow, screen } from 'electron';

const url = process.env.URL || 'http://localhost:5174';
const out = path.resolve(process.env.OUT || 'output/diorama-ui');
const [width, height] = (process.env.SIZE || '1400x850').split('x').map(Number);
const text = process.env.TEXT || '空中運河の交易都市。市場と時計塔と船着き場を橋で一周できる街';
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.whenReady().then(async () => {
  // A window larger than the screen is cut down by the system, so the page is zoomed out instead: the window is
  // `zoom` times the size and the page sees exactly width x height CSS pixels (checked in report.viewport).
  const area = screen.getPrimaryDisplay().workAreaSize;
  const zoom = Math.min(1, (area.width - 16) / width, (area.height - 48) / height);
  const win = new BrowserWindow({ useContentSize: true, width: Math.round(width * zoom), height: Math.round(height * zoom), show: true, webPreferences: { backgroundThrottling: false, zoomFactor: zoom, partition: `ui-check-${Date.now()}` } }); // in-memory profile: starts from an empty editor
  win.webContents.on('did-finish-load', () => win.webContents.setZoomFactor(zoom));
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 3) errors.push(message.slice(0, 300)); });
  const report = { size: [width, height], states: [] };
  const run = code => win.webContents.executeJavaScript(code);
  const click = re => run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>${re}.test(b.textContent)&&!b.disabled);if(b)b.click();return !!b;})()`);
  const measure = () => run(`(()=>{
    const r=sel=>{const e=document.querySelector(sel);if(!e)return null;const b=e.getBoundingClientRect();return b.width&&b.height?{x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height)}:null;};
    const boxes={card:r('.diorama-report'),cardOpen:r('.diorama-report-open'),editbar:r('.diorama-editbar'),dock:r('#ai-generation-panel'),view:r('canvas'),play:r('.top-right-buttons')};
    const hit=(a,b)=>a&&b&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
    const overlaps=[['card','dock'],['card','editbar'],['editbar','dock'],['card','play'],['cardOpen','play']].filter(([a,b])=>hit(boxes[a],boxes[b])).map(p=>p.join('/'));
    const outside=['card','editbar','cardOpen'].filter(k=>boxes[k]&&boxes.view&&(boxes[k].x<boxes.view.x||boxes[k].y<boxes.view.y||boxes[k].x+boxes[k].w>boxes.view.x+boxes.view.w+1||boxes[k].y+boxes[k].h>boxes.view.y+boxes.view.h+1));
    // where the stage is drawn (corners of its pieces, from the camera rig) and how much of the 3D view it takes
    const fit=window.__dioramaStageRect?.();let stage=null;
    if(fit&&boxes.view){const st={x:boxes.view.x+fit.stage.x,y:boxes.view.y+fit.stage.y,w:fit.stage.w,h:fit.stage.h};
      const clipW=Math.max(0,Math.min(st.x+st.w,boxes.view.x+boxes.view.w)-Math.max(st.x,boxes.view.x)),clipH=Math.max(0,Math.min(st.y+st.h,boxes.view.y+boxes.view.h)-Math.max(st.y,boxes.view.y));
      stage={rect:st,free:fit.free&&{x:boxes.view.x+fit.free.x,y:boxes.view.y+fit.free.y,w:fit.free.w,h:fit.free.h},
        widthShare:Math.round(100*st.w/boxes.view.w),heightShare:Math.round(100*st.h/boxes.view.h),areaShare:Math.round(100*clipW*clipH/(boxes.view.w*boxes.view.h)),
        hits:['card','editbar','play','cardOpen'].filter(k=>{const b=boxes[k];if(!b)return false;const ix=Math.min(st.x+st.w,b.x+b.w)-Math.max(st.x,b.x),iy=Math.min(st.y+st.h,b.y+b.h)-Math.max(st.y,b.y);return ix>8&&iy>8;})};}
    // the piece operations must be on the edit bar only
    const opRe=/⧉ 複製|この部品を作り直す|✕ 消す|削除/;
    const ops=[...document.querySelectorAll('button')].filter(b=>opRe.test(b.textContent)&&b.offsetParent);
    const editOps={inEditBar:ops.filter(b=>b.closest('.diorama-editbar')).map(b=>b.textContent.trim()),elsewhere:ops.filter(b=>!b.closest('.diorama-editbar')).map(b=>b.textContent.trim())};
    const chips=[...document.querySelectorAll('#hierarchy-panel .h-item .chip')].map(c=>c.textContent.trim());
    const dummyToggle=[...document.querySelectorAll('#hierarchy-panel .checkline')].map(l=>({text:l.textContent.trim(),clipped:l.scrollWidth>l.clientWidth+1}));
    const fidTab=document.querySelector('.diorama-report .dr-fid-tab'),fidelity=document.querySelector('.diorama-report .dr-fidelity');
    const tabs=[...document.querySelectorAll('.diorama-report .dr-tab')].map(t=>({text:t.textContent.trim(),clipped:t.firstElementChild?t.firstElementChild.scrollWidth>t.firstElementChild.clientWidth+1:false}));
    const cardScroll=(()=>{const c=document.querySelector('.diorama-report');return c?{scrollHeight:c.scrollHeight,clientHeight:c.clientHeight}:null;})();
    const cardHead=document.querySelector('.diorama-report .dr-mode')?.textContent||null, folded=document.querySelector('.diorama-generator.collapsed .generation-status');
    return {tabs,fidelity:fidTab?{summary:fidTab.textContent.trim(),open:!!fidelity,head:fidelity?.querySelector('.dr-part-head')?.textContent||null,items:fidelity?[...fidelity.querySelectorAll('li')].map(l=>l.textContent.trim()):[]}:null,cardScroll,boxes,overlaps,outsideView:outside,viewShare:boxes.view?Math.round(100*boxes.view.w*boxes.view.h/(innerWidth*innerHeight)):0,stage,editOps,chips:[...new Set(chips)],dummyToggle,cardHead,
      folded:folded?{text:folded.textContent,clipped:folded.scrollWidth>folded.clientWidth+1}:null,
      buttons:[...document.querySelectorAll('#ai-generation-panel button, .diorama-report button, .diorama-editbar button')].map(b=>b.textContent.trim()).filter(Boolean)};
  })()`);
  const state = async (name, wait = 1200) => {
    await sleep(wait);
    fs.writeFileSync(path.join(out, `${name}.png`), (await win.webContents.capturePage()).toPNG());
    const row = { name, ...(await measure()) };
    report.states.push(row); console.log(JSON.stringify({ name, overlaps: row.overlaps, outsideView: row.outsideView, viewShare: row.viewShare,
      stage: row.stage && { w: row.stage.widthShare, h: row.stage.heightShare, area: row.stage.areaShare, hits: row.stage.hits }, opsElsewhere: row.editOps.elsewhere, folded: row.folded?.text, tabs: row.tabs, fidelity: row.fidelity?.summary }));
  };
  try {
    await win.loadURL(url);
    await sleep(3500);
    report.zoom = Math.round(zoom * 1000) / 1000;
    report.viewport = await run('[innerWidth, innerHeight]');
    await run(`(()=>{const b=document.querySelector('button.lp-button-small')||[...document.querySelectorAll('button')].find(b=>/エディタを開く/.test(b.textContent));if(b)b.click();return !!b;})()`);
    await state('0-before', 4000);
    report.generated = await run(`(async()=>{
      // a restored stage leaves the panel folded: open it the way a person would
      if(!document.querySelector('.dg-input')){const b=[...document.querySelectorAll('button')].find(b=>/入力を開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,400));}
      const ta=document.querySelector('.dg-input'); if(!ta) return 'no-input';
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta, ${JSON.stringify(text)}); ta.dispatchEvent(new Event('input',{bubbles:true}));
      window.levelStudioDev={...(window.levelStudioDev||{}),localReading:true};
      await new Promise(r=>setTimeout(r,300)); document.querySelector('.dg-go').click(); return 'clicked';
    })()`);
    await state('1-after', 7000);
    // the 依頼の反映 row opened (the card keeps to its box and scrolls inside, nothing else may move under it)
    if (await run(`(()=>{const d=document.querySelector('.diorama-report .dr-fid-tab');if(!d)return false;d.click();return true;})()`)) {
      await state('1b-fidelity-open', 800);
      await run(`(()=>{const d=document.querySelector('.diorama-report .dr-fid-tab');if(d)d.click();return true;})()`);
    }
    report.selected = await run(`(()=>{const it=[...document.querySelectorAll('#hierarchy-panel .h-item')].find(i=>/中央|時計塔|主役/.test(i.textContent))||document.querySelectorAll('#hierarchy-panel .h-item')[3];if(!it)return null;it.click();return it.textContent.trim().slice(0,40);})()`);
    await state('2-selected');
    await click('/^閉じる$/');
    await run(`(()=>{const c=document.querySelector('canvas');c&&c.dispatchEvent(new MouseEvent('pointermissed'));return true;})()`);
    await state('3-card-closed');
    await click('/入力を開く/');
    await state('4-panel-open');
    // test play from the start point, then back
    report.playStarted = await click('/テストプレイ/');
    await sleep(1500);
    report.playing = await run(`[...document.querySelectorAll('button')].some(b=>/プレイ終了/.test(b.textContent))`);
    await click('/プレイ終了/');
    await sleep(800);
  } catch (e) { report.error = String(e?.message || e); }
  report.errors = errors;
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ generated: report.generated, selected: report.selected, playing: report.playing, errors: errors.slice(0, 5), error: report.error }));
  app.quit();
});
