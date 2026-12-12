// Offline chapter 75 audit. All files are exclusive-create; previous runs stay intact.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const CASES75 = {
  free: ['竹林の集落を散歩する', 'ラベンダー畑の村を歩く', 'キノコの森を探索する', '塩湖の白い交易所を散策する', '修道院の回廊と中庭を歩く', '温室庭園の小道を散歩する', '西部開拓の宿場町を歩く', '鉱山集落の広場と市場を歩く', '駅前の広場と商店街と公園を歩く。朝の光の下で、途中の庭で休みながら町をゆっくり見て回りたい', '静かなところ'],
  fps: ['造船所の埠頭で撃ち合う', '赤い台地の砦でチーム戦', '雪祭りの市場で対戦する', '竹林の基地で撃ち合う', '西部開拓の市街戦', '塩湖の交易所で陣取り', '修道院の回廊で対戦する', '鉱山集落で撃ち合う', '駅前の商店街と広場を結ぶ三つの道で、遮蔽物を使いながらチーム戦', '対戦'],
  athletic: ['お菓子の家を巡るアスレチック', '岩山を登るアスレチック', '温室庭園を跳んで渡るコース', 'キノコの森のジャンプコース', 'ラベンダー畑の折り返しコース', '竹林を進むアスレチック', '造船所の足場を渡るコース', '赤い台地を進むアスレチック', '雪祭りの広場を出発し、平均台と飛び石を渡って、休憩しながら少しずつ難しくなるコース', '跳ぶ'],
};
export const REPS75 = {
 free:['湖のほとりの小さな村を散歩する','不思議な世界を散策する','港の街を散歩する','森の村を探索する','二つの輪の庭園を歩く'],
 fps:['廃工場で撃ち合う','変化に富んだ対戦マップ','港でチーム戦','市街で撃ち合う','森の基地で対戦する'],
 athletic:['周回コースのアスレチック','いろんな仕掛けを進むアスレチック','森のジャンプコース','折り返しのアスレチック','塔を登るアスレチック'],
};
export const CROSS75 = ['広場','市場','港','路地','中庭','公園','倉庫','橋','家並み','庭園'];
const dir = path.resolve('output/variety-2026-12-12');
const self = fileURLToPath(import.meta.url);
const load = (root, p) => import(pathToFileURL(path.resolve(root,p)).href);
if(process.argv[2]==='audit-worker') {
 const [root,kind,payload]=process.argv.slice(3), req=JSON.parse(payload);
 if(kind==='walk'||kind==='savedwalk') {
   const {evaluate73}=await load(root,'tools/variety_walk73.mjs');
   console.log(JSON.stringify(await evaluate73(req)));
 } else {
   const {generateDiorama}=await load(root,'src/diorama/generate.js');
   const {stageFingerprint}=await load(root,'src/diorama/novelty.js');
   const {interpretRequest}=await load(root,'src/diorama/interpret.js');
   const t=performance.now(),r=generateDiorama(req),ms=performance.now()-t;
   const row={...req,ms,fp:stageFingerprint(r),title:r.report.title,themeId:r.report.themeId,themeName:r.report.themeName,themeShown:r.report.themeShown,reading:r.report.reading,autoReading:interpretRequest(req.text),
    tags:[...new Set(r.objects.flatMap(o=>o.diorama?.tags||[]))],contents:r.report.contents,timings:r.report.timings,layout:r.report.layout,
    skeleton:r.report.assembly?.shape||r.report.skeleton?.shape,checks:r.report.checks.filter(c=>!c.ok),fidelity:r.report.fidelity,
    modules:r.report.course?.modules||r.report.assembly?.sections||[],metrics:r.report.metrics};
   if(req.save) fs.writeFileSync(path.join(dir,req.save),JSON.stringify(r),{flag:'wx'});
   console.log(JSON.stringify(row));
 }
} else if (process.argv[1] && path.resolve(process.argv[1])===self) {
 const [kind,label,rootArg,group]=process.argv.slice(2),root=rootArg||'.';
 fs.mkdirSync(path.join(dir,'logs'),{recursive:true});
 const fd=fs.openSync(path.join(dir,'logs',`${label}.jsonl`),'wx');
 const {inventory73}=await load(root,'tools/variety_eval73.mjs');
 fs.writeFileSync(path.join(dir,'logs',`${label}-inventory.json`),JSON.stringify(inventory73(),null,2),{flag:'wx'});
 const jobs=[];
 if(kind==='measure') {
   const {measuringSeed}=await load(root,'src/diorama/seeds.js');
   for(const [mode,texts] of Object.entries(REPS75)) {if(group&&group!==mode)continue;for(const [i,text] of texts.entries()) for(let s=1;s<=20;s++) jobs.push({text,mode,seed:measuringSeed(s),sample:'repeat',...(s===1&&i===0?{save:`${label}-${mode}.json`}:{})});}
   for(const mode of Object.keys(REPS75)) {if(group&&group!==mode)continue;for(const [i,place] of CROSS75.entries()) jobs.push({text:`運河の街の${place}で${{free:'散歩する',fps:'撃ち合う',athletic:'アスレチック'}[mode]}`,mode,seed:measuringSeed(i+1),themeId:'canal_city',sample:'cross'});}
 } else if(kind==='saved'||kind==='savedwalk') {
   const fixtures=JSON.parse(fs.readFileSync('tests/fixtures/ai-readings73.json','utf8'));
   for(const a of fixtures){if(group&&!group.split(',').includes(a.id))continue;for(const seed of [1,3,5,7,8,11,31,2201])jobs.push({id:a.id,text:a.text,mode:'auto',seed,blueprint:a.blueprint});}
 } else for(const [mode,texts] of Object.entries(CASES75)) {
   if(group&&mode!==group)continue;
   for(const [i,text] of texts.entries()){if(process.argv[6]&&!process.argv[6].split(',').includes(String(i+1)))continue;for(let seed=1;seed<=(kind==='walk'?30:1);seed++)jobs.push({id:`${mode}-${i+1}`,text,mode,seed});}
 }
 let bad=0;
 for(const [i,req] of jobs.entries()){
   const p=spawnSync(process.execPath,[self,'audit-worker',root,kind,JSON.stringify(req)],{encoding:'utf8',timeout:180000,windowsHide:true,maxBuffer:20e6});
   let row;try{row=JSON.parse(p.stdout);}catch{row={...req,error:p.error?.message||`exit ${p.status}: ${p.stderr?.slice(0,500)}`};}
   fs.writeSync(fd,JSON.stringify(row)+'\n');
   if(row.error||row.checks?.length||row.connections&&!row.connections.ok||row.sections?.some(s=>!s.ok)||row.mode!=='athletic'&&row.missed?.length||row.flowMissing?.length||row.flow&&!row.flow.ok) {bad++;console.log(JSON.stringify({i:i+1,id:req.id,seed:req.seed,error:row.error,checks:row.checks,missed:row.missed,connections:row.connections,sections:row.sections?.filter(s=>!s.ok)}));}
   else if((i+1)%10===0)console.log(`${label}: ${i+1}/${jobs.length}; failed ${bad}`);
 }
 fs.closeSync(fd);console.log(`${label}: finished ${jobs.length}; failed ${bad}`);process.exitCode=bad?1:0;
}
