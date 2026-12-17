// Chapter 84: offline, exclusive-create evidence. No AI, browser or network.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { inventory82, TEXTS82 } from './indoor_eval82.mjs';
import { CASES83 } from './outdoor_eval83.mjs';
export const RECORD84 = 'output/variety1000-3-final-2026-12-16';
export const CASES84 = {
 free:['森の動く足場を渡って散歩する','回る床のある庭園を歩く','ベルトコンベアのある工場を見て回る','トランポリンのある公園を歩く','振り子の通路を抜けて探索する','落ちる床を渡って遺跡を探索','ロープの橋を渡って村を歩く','はしごのある塔を探索する','つり橋のある渓谷を歩く','すべり台で下りる公園を歩く','水流の通路を進んで散策','圧力板で扉を開けて屋敷を探索する','順番に押すスイッチで扉を開ける屋敷','時間で開く扉を抜けて屋敷を歩く'],
 fps:['スイッチで扉が開く工場でチーム戦','レバーで橋を動かす基地で撃ち合う','鍵と宝箱のある倉庫で対戦','リフトのある基地でチーム戦','回転する障害物をよける工場で対戦','迷路の倉庫で撃ち合う','順番に押すスイッチで扉を開ける学校で対戦','時間で開く扉のある学校で撃ち合う'],
 athletic:['動く足場を渡るアスレチック','回る床を渡るアスレチック','ベルトコンベアのアスレチック','トランポリンで登るアスレチック','振り子をよけるアスレチック','落ちる床を渡るアスレチック','ロープの橋を渡るアスレチック','はしごを登るアスレチック','つり橋を渡るアスレチック','すべり台で下りるアスレチック','水流に逆らうアスレチック','強風を抜けるアスレチック','圧力板で扉を開けるアスレチック','順番に押すスイッチのアスレチック','時間で開く扉のアスレチック','ジップラインで渡るアスレチック','回転する障害物のアスレチック','迷路を抜けるアスレチック'],
};
export const load84 = (root,p) => import(pathToFileURL(path.resolve(root,p)).href);
export function compact84(r) {
 return {title:r.report.title,mode:r.report.mode,theme:r.report.themeId,layout:r.report.layout,shape:r.report.assembly?.shape||r.report.course?.shape,
 modules:r.report.course?.modules||r.report.assembly?.sections,flow:r.report.flow,fidelity:r.report.fidelity,contents:r.report.contents,
 checks:r.report.checks.filter(c=>!c.ok),timings:r.report.timings,places:r.plan.districts?.map(d=>({name:d.name,p:d.p}))};
}
export const allTexts84=()=>[...TEXTS82,...Object.values(CASES83).flat(),...Object.values(CASES84).flat()];
export const bad84 = r => !!(r.error||r.checks?.length||r.sections?.some(s=>!s.ok)||r.connections&&!r.connections.ok||r.flow&&!r.flow.ok||r.flowMissing?.length||r.mode!=='athletic'&&r.missed?.length||r.expectedModule&&!r.course?.modules?.includes(r.expectedModule)||r.expectedLayout&&r.layout!==r.expectedLayout);
if(process.argv[1]?.endsWith('final_eval84.mjs')) {
 const [kind,label,root='.']=process.argv.slice(2);
 fs.mkdirSync(`${RECORD84}/logs`,{recursive:true});
 const save=(name,v)=>fs.writeFileSync(`${RECORD84}/logs/${label}-${name}.json`,JSON.stringify(v,null,2),{flag:'wx'});
 if(kind==='measure') {
  const [{generateDiorama},{stageFingerprint,stageSimilarity},{blueprintPrompt,BLUEPRINT_SCHEMA}]=await Promise.all(['src/diorama/generate.js','src/diorama/novelty.js','src/diorama/ai.js'].map(p=>load84(root,p)));
  save('inventory',await inventory82(root));save('prompt-size',{chars:blueprintPrompt('森を歩く').length,schemaChars:JSON.stringify(BLUEPRINT_SCHEMA).length});
  const fd=fs.openSync(`${RECORD84}/logs/${label}-readings.jsonl`,'wx');
  for(const [mode,texts] of Object.entries(CASES84))for(const text of texts){const t=performance.now(),r=generateDiorama({text,mode,seed:1});fs.writeSync(fd,JSON.stringify({text,seed:1,ms:performance.now()-t,...compact84(r)})+'\n');}
  fs.closeSync(fd);
  const fd2=fs.openSync(`${RECORD84}/logs/${label}-repeats.jsonl`,'wx');
  for(const [mode,texts] of Object.entries(CASES83))for(const text of [texts[0],texts[18]]){
   const prints=[],times=[];let similar=0,sum=0,pairs=0;
   for(let seed=1;seed<=10;seed++){const t=performance.now(),r=generateDiorama({text,mode,seed});times.push(performance.now()-t);const fp=stageFingerprint(r);for(const p of prints){const s=stageSimilarity(p,fp);sum+=s;pairs++;if(s>=.7)similar++;}prints.push(fp);}
   fs.writeSync(fd2,JSON.stringify({text,mode,times,meanSimilarity:sum/pairs,similar,pairs,prints})+'\n');console.log(label,mode,text,similar,pairs);
  }fs.closeSync(fd2);
 }else if(kind==='walk'){
  const jobs=JSON.parse(fs.readFileSync(process.argv[5],'utf8')),fd=fs.openSync(`${RECORD84}/logs/${label}.jsonl`,'wx');let bad=0;
  for(const [i,req] of jobs.entries()){
   const p=spawnSync(process.execPath,[path.resolve(root,'tools/variety_walk73.mjs'),'worker',JSON.stringify(req)],{encoding:'utf8',windowsHide:true,timeout:240000,maxBuffer:20e6});
   let row;try{row=JSON.parse(p.stdout);}catch{row={...req,error:p.error?.message||`exit ${p.status}: ${p.stderr?.slice(0,600)}`};}
   fs.writeSync(fd,JSON.stringify(row)+'\n');if(bad84(row)){bad++;console.log(JSON.stringify({i:i+1,text:req.text,seed:req.seed,checks:row.checks,missed:row.missed,sections:row.sections?.filter(s=>!s.ok),connections:row.connections,flow:row.flow,error:row.error}));}
   else if((i+1)%10===0)console.log(`${label}: ${i+1}/${jobs.length}, failures ${bad}`);
  }fs.closeSync(fd);console.log(`${label}: finished ${jobs.length}, failures ${bad}`);process.exitCode=bad?1:0;
 }else throw Error('measure or walk');
}
