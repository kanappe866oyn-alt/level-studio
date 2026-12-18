// Identical local stages and viewpoints on both sides; no AI or downloads.
import fs from 'node:fs';
import { app, BrowserWindow } from 'electron';
const side = process.env.SIDE || 'before';
const out = 'output/water-2-free-2026-12-17';
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
 const win = new BrowserWindow({width:1280,height:800,show:true,webPreferences:{backgroundThrottling:false,partition:`water86-${Date.now()}`}});
 const run = code => win.webContents.executeJavaScript(code);
 const rows=[];
 try {
 for(const [id,text] of [['lake','湖のほとりの小さな村'],['river','川と橋のある町'],['island','港と砂浜と灯台の岬と裏山がある小さな島をまるごと'],['canal','運河と橋のある町']]){
  await win.loadURL('http://127.0.0.1:5251');await sleep(1800);
  await run(`(async()=>{for(let i=0;i<10&&!window.levelStudioDev?.generateRequest;i++){[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent))?.click();await new Promise(r=>setTimeout(r,700));}window.levelStudioDev.localReading=true;await window.levelStudioDev.generateRequest(${JSON.stringify({text,mode:'free',seed:7,useAI:false})});})()`);
  await sleep(2000);await run(`[...document.querySelectorAll('button')].find(b=>/テストプレイ/.test(b.textContent))?.click()`);await sleep(1000);
  win.focus();for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,x:640,y:360,button:'left',clickCount:1});await sleep(1000);
  const locked=await run('!!document.pointerLockElement');
  const frames=await run(`new Promise(resolve=>{let last=performance.now(),a=[];const frame=t=>{a.push(t-last);last=t;if(a.length<300)requestAnimationFrame(frame);else{a.sort((a,b)=>a-b);resolve({mean:a.reduce((x,y)=>x+y,0)/a.length,p50:a[150],p95:a[285],worst:a[299]});}};requestAnimationFrame(frame);})`);
  rows.push({id,text,seed:7,locked,frames});console.log(id,JSON.stringify(frames));await run('document.exitPointerLock()');
 }
 fs.writeFileSync(`${out}/logs/${side}-frames.json`,JSON.stringify(rows,null,2),{flag:'wx'});
 }catch(e){console.error(e.message);app.exit(1);return;}app.quit();
});
