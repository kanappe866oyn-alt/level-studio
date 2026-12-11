// Opens dist in the desktop shell, loads each listed project through the editor's own file input (no OS dialog) and saves a PNG to output/electron-check/. Run: npx electron tools/electron_scene_shot.mjs (after npm run build).
import path from 'node:path';
import fs from 'node:fs';
import {app} from 'electron';
import {startDesktop} from '../desktop/application.mjs';
const scenes=process.env.SCENES?JSON.parse(process.env.SCENES):[['at4-forest','output/requested-town/at4-forest/project.json'],['lounge','output/ground-fit/lounge.project.json'],['space','output/ground-fit/space.project.json']];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const errors=[];
const perf=process.argv.includes('--perf');
void startDesktop({bundleRoot:path.resolve('dist'),userData:path.resolve('tmp/electron-shot-profile'),show:true}).then(async win=>{
  win.webContents.setBackgroundThrottling(false);
  win.webContents.on('console-message',(_e,level,message)=>{if(level>=3)errors.push(message.slice(0,200));});
  await sleep(4000);
  await win.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す/.test(b.textContent));if(b)b.click();return !!b;})()`);
  await sleep(3000);
  for(const [name,file] of scenes){
    const json=fs.readFileSync(file,'utf8');
    const ok=await win.webContents.executeJavaScript(`(()=>{const inp=document.querySelector('input[type=file][accept=".json"]');if(!inp)return false;const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(json)}],'${name}.project.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await sleep(10000);
    const img=await win.webContents.capturePage();
    fs.writeFileSync(`output/electron-check/${name}.png`,img.toPNG());
    console.log('SHOT',name,ok,img.getSize().width+'x'+img.getSize().height);
    if(perf){
      // Still overview, light load only: the app's own "表示速度を確認" readout (about 2 s windows), not a walking benchmark.
      if(name===scenes[0][0]){
        await win.webContents.executeJavaScript(`(()=>{const o=[...document.querySelectorAll('button')].find(b=>/その他の操作/.test(b.textContent));if(o)o.click();})()`);
        await sleep(500);
        await win.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/表示速度を確認/.test(b.textContent));if(b&&b.getAttribute('aria-pressed')!=='true')b.click();})()`);
      }
      await sleep(7000);
      const text=await win.webContents.executeJavaScript(`document.querySelector('.render-performance')?.innerText||'none'`);
      console.log('PERF',name,JSON.stringify(text.split('\n').slice(0,4)));
    }
  }
  console.log('ERRORS',JSON.stringify(errors));
  app.quit();
});
