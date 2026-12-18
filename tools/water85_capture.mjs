// Local reading only. Nine pictures per side; all scenes measured in test play.
import fs from 'node:fs';
import path from 'node:path';
import { app, BrowserWindow } from 'electron';
import { WATER85_CASES } from './water85_cases.mjs';
const side = process.env.SIDE || 'before';
const out = path.resolve('output/water-1-look-2026-12-17');
const sleep = ms => new Promise(r => setTimeout(r, ms));
app.whenReady().then(async () => {
 const win = new BrowserWindow({width:1280,height:800,show:true,webPreferences:{backgroundThrottling:false,partition:`water85-${Date.now()}`}});
 const run = code => win.webContents.executeJavaScript(code);
 const rows=[],errors=[];
 win.webContents.on('console-message', (_e,level,message) => {if(level>=3)errors.push(message.slice(0,500));});
 try {
 for (const [i,[id,text,mode]] of (process.env.WATER85_CASES ? JSON.parse(process.env.WATER85_CASES) : WATER85_CASES).entries()) {
  await win.loadURL('http://localhost:5251'); await sleep(1800);
  await run(`(async()=>{for(let i=0;i<10&&!window.levelStudioDev?.generateRequest;i++){[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent))?.click();await new Promise(r=>setTimeout(r,700));}window.levelStudioDev.localReading=true;await window.levelStudioDev.generateRequest(${JSON.stringify({text,mode,seed:7,useAI:false})});})()`);
  await sleep(2000);
  const view=await run(`window.__dioramaLook()`);
  if(i%2===0)fs.writeFileSync(path.join(out,side+'-'+id+'-editor.png'),(await win.webContents.capturePage()).toPNG(),{flag:'wx'});
  await run(`[...document.querySelectorAll('button')].find(b=>/テストプレイ/.test(b.textContent))?.click()`); await sleep(1000);
  win.focus();
  for(const type of ['mouseDown','mouseUp'])win.webContents.sendInputEvent({type,x:640,y:360,button:'left',clickCount:1});
  await sleep(1000);
  const locked=await run('!!document.pointerLockElement');
  // Keep the identical starting player view and include actual controller/render frame cost.
  const frames=await run(`new Promise(resolve=>{let last=performance.now(),a=[];const frame=t=>{a.push(t-last);last=t;if(a.length<240)requestAnimationFrame(frame);else {a.sort((a,b)=>a-b);resolve({mean:a.reduce((x,y)=>x+y,0)/a.length,p50:a[120],p95:a[228],worst:a[239]});}};requestAnimationFrame(frame);})`);
  if(i%2===1)fs.writeFileSync(path.join(out,side+'-'+id+'-play.png'),(await win.webContents.capturePage()).toPNG(),{flag:'wx'});
  rows.push({id,text,mode,seed:7,view,locked,frames});
  await run('document.exitPointerLock()'); console.log(id,JSON.stringify(frames));
 }
 fs.writeFileSync(path.join(out,'logs',side+'-frames.json'),JSON.stringify({rows,errors},null,2),{flag:'wx'});
 }catch(e){console.error(e);app.exit(1);return;}
 app.quit();
});
