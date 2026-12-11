// Opens dist in the desktop shell, loads each project through the editor's own file input and saves the overview (全体) and eye-level (人の目線) views as PNG.
//   npm run build && npx electron tools/shot_space_compare.mjs [outDir]   (projects: output/composition-space/projects/<name>-before|after.json)
import path from 'node:path';
import fs from 'node:fs';
import { app } from 'electron';
import { startDesktop } from '../desktop/application.mjs';
const out = process.argv.find(a => !a.startsWith('-') && !/electron|\.mjs$|\.exe$/i.test(a) && a !== '.') || 'deliverables/2026-11-10-space/images';
const dir = 'output/composition-space/projects';
const names = (process.env.NAMES || 'cafe,park,lab,market').split(',');
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(out, { recursive: true });
void startDesktop({ bundleRoot: path.resolve('dist'), userData: path.resolve('tmp/electron-shot-profile'), show: true }).then(async win => {
  win.webContents.setBackgroundThrottling(false);
  await sleep(4000);
  await win.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll('button,a')].find(b=>/アプリで制作をはじめる|ブラウザで試す|エディタを開く/.test(b.textContent));if(b)b.click();})()`);
  await sleep(3000);
  for (const name of names) for (const phase of ['before', 'after']) {
    const json = fs.readFileSync(`${dir}/${name}-${phase}.json`, 'utf8');
    const ok = await win.webContents.executeJavaScript(`(()=>{const inp=document.querySelector('input[type=file][accept=".json"]');if(!inp)return false;const dt=new DataTransfer();dt.items.add(new File([${JSON.stringify(json)}],'${name}-${phase}.json',{type:'application/json'}));inp.files=dt.files;inp.dispatchEvent(new Event('change',{bubbles:true}));return true;})()`);
    await sleep(9000);
    for (const [view, label] of [['overview', '全体'], ['eye', '人の目線']]) {
      await win.webContents.executeJavaScript(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='${label}');if(b)b.click();})()`);
      await sleep(2500);
      const img = await win.webContents.capturePage();
      fs.writeFileSync(`${out}/${name}-${phase}-${view}.png`, img.toPNG());
      console.log('SHOT', name, phase, view, ok, img.getSize().width + 'x' + img.getSize().height);
    }
  }
  app.quit();
});
