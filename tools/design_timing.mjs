// (2026-12-08, docs chapter 64) Load time of the top page from a built folder (vite build), not the dev server:
// serves DIR (default dist) with vite preview at BASE on PORT (default 5198), loads the page RUNS times in a fresh
// storage each time and writes first paint (FCP), largest paint (LCP), the page's transfer size and load end.
//   npx electron tools/design_timing.mjs   DIR=tmp/pages-check BASE=/level-studio/ OUT=output/design-2026-12-08/after/timing-build.json
import path from 'node:path';
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
import { preview } from 'vite';

const port = Number(process.env.PORT || 5198), base = process.env.BASE || '/', runs = Number(process.env.RUNS || 5);
const dir = process.env.DIR || 'dist', out = process.env.OUT;
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const server = await preview({ root: process.cwd(), base, build: { outDir: dir }, preview: { port, strictPort: true }, logLevel: 'warn' });
  const rows = [];
  for (let i = 0; i < runs; i++) {
    const win = new BrowserWindow({ width: 1440, height: 900, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, partition: `timing-${Date.now()}-${i}` } });
    await win.loadURL(`http://localhost:${port}${base}`);
    await sleep(2500);
    rows.push(await win.webContents.executeJavaScript(`new Promise(res=>{const r={};new PerformanceObserver(l=>{for(const e of l.getEntries())r.lcp=Math.round(e.startTime);}).observe({type:'largest-contentful-paint',buffered:true});
      const fcp=performance.getEntriesByName('first-contentful-paint')[0];r.fcp=fcp&&Math.round(fcp.startTime);
      const nav=performance.getEntriesByType('navigation')[0];r.load=Math.round(nav.loadEventEnd);
      r.kb=Math.round(performance.getEntriesByType('resource').concat([nav]).reduce((s,e)=>s+(e.transferSize||e.encodedBodySize||0),0)/1024);
      setTimeout(()=>res(r),300);})`));
    win.destroy();
  }
  const median = key => rows.map(r => r[key]).sort((a, b) => a - b)[Math.floor(rows.length / 2)];
  const result = { note: `built folder ${dir}, vite preview, 1440x900, ${runs} fresh loads, median`, fcp: median('fcp'), lcp: median('lcp'), load: median('load'), kb: median('kb'), rows };
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, JSON.stringify(result, null, 1)); }
  console.log(JSON.stringify(result));
  server.httpServer.close(); app.quit();
});
