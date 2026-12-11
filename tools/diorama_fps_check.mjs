// Frame-rate check in the real editor: opens catalog maps (and optional requests) in a visible Electron window
// at a fixed size and measures requestAnimationFrame intervals for a few seconds on the overview and while
// slowly orbiting. Reports median / 95th-percentile frame time and fps per map.
//   npx electron tools/diorama_fps_check.mjs   (URL, OUT=output/diorama-fps/report.json, IDS='["catalog-id",...]', SECONDS=4)
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';

const url = process.env.URL || 'http://localhost:5174';
const file = path.resolve(process.env.OUT || 'output/diorama-fps/report.json');
const ids = process.env.IDS ? JSON.parse(process.env.IDS) : ['fps-threelane-canyon_dam-101', 'free-canal-canal_city-701', 'athletic-factory-toy_factory-501', 'fps-bomb2-canal_city-208', 'free-oldtown-desert_bazaar-7421', 'athletic-tower-volcano_forge-651'];
const seconds = Number(process.env.SECONDS || 4);
const sleep = ms => new Promise(r => setTimeout(r, ms));

app.commandLine.appendSwitch('disable-frame-rate-limit');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1600, height: 1000, show: true, webPreferences: { backgroundThrottling: false } });
  await win.loadURL(url);
  const run = code => win.webContents.executeJavaScript(code);
  await sleep(3500);
  await run(`(()=>{const b=document.querySelector('button.lp-button-small')||[...document.querySelectorAll('button')].find(b=>/エディタを開く/.test(b.textContent));b&&b.click();})()`);
  await sleep(4000);
  const rows = [];
  for (const id of ids) {
    await run(`(async()=>{
      if(!document.querySelector('.dg-input')){const b=[...document.querySelectorAll('button')].find(b=>/AI入力|キャンバスを戻す|入力を開く/.test(b.textContent));b&&b.click();await new Promise(r=>setTimeout(r,500));}
      const tab=[...document.querySelectorAll('.engine-tab')].find(b=>/全景/.test(b.textContent)); tab&&tab.click();
      await new Promise(r=>setTimeout(r,300));
      window.levelStudioDev.openCatalogMap(${JSON.stringify(id)});
    })()`);
    await sleep(6000); // build + model loading
    const measure = orbit => run(`new Promise(resolve=>{
      const canvas=document.querySelector('canvas'); const r=canvas.getBoundingClientRect();
      const times=[]; let last=performance.now(); const end=last+${seconds * 1000}; let x=r.left+r.width/2;
      if(${orbit}) canvas.dispatchEvent(new PointerEvent('pointerdown',{clientX:x,clientY:r.top+r.height/2,button:0,buttons:1,bubbles:true,pointerId:1}));
      const tick=now=>{times.push(now-last);last=now;
        if(${orbit}){x+=3;canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:x,clientY:r.top+r.height/2,buttons:1,bubbles:true,pointerId:1}));}
        if(now<end)requestAnimationFrame(tick);else{ if(${orbit}) canvas.dispatchEvent(new PointerEvent('pointerup',{clientX:x,clientY:r.top+r.height/2,bubbles:true,pointerId:1}));
          times.sort((a,b)=>a-b); const q=p=>times[Math.min(times.length-1,Math.floor(times.length*p))];
          resolve({frames:times.length,medianMs:+q(0.5).toFixed(2),p95Ms:+q(0.95).toFixed(2),fps:+(1000/q(0.5)).toFixed(1),fps95:+(1000/q(0.95)).toFixed(1),size:[r.width|0,r.height|0]});}};
      requestAnimationFrame(t=>{last=t;requestAnimationFrame(tick);});
    })`);
    const still = await measure(false);
    const orbiting = await measure(true);
    const status = await run(`document.querySelector('.diorama-generator .generation-status')?.textContent||''`);
    rows.push({ id, still, orbiting, status: status.slice(0, 80) });
    console.log(id, 'still', still.fps, 'fps (p95', still.fps95 + ')', 'orbit', orbiting.fps, 'fps (p95', orbiting.fps95 + ')');
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), rows }, null, 2));
  app.quit();
});
