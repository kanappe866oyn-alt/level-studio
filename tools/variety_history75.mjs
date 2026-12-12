import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const [label,root='.']=process.argv.slice(2);
const load=p=>import(pathToFileURL(path.resolve(root,p)).href);
const {generateNovel}=await load('src/diorama/novelBuild.js');
const {addPrint}=await load('src/core/stageMemory.js');
const {measuringSeed}=await load('src/diorama/seeds.js');
const fd=fs.openSync(`output/variety-2026-12-12/logs/${label}.jsonl`,'wx');
for(const [text,mode] of [['湖のほとりの小さな村を散歩する','free'],['いろんな仕掛けを進むアスレチック','athletic']]){
 let archive=[];
 for(let i=1;i<=20;i++){
  const seed=measuringSeed(i),t=performance.now(),r=generateNovel({text,mode,seed},archive),ms=performance.now()-t;
  fs.writeSync(fd,JSON.stringify({text,mode,seed,ms,fp:r.fp,checks:r.result.report.checks.filter(c=>!c.ok)})+'\n');
  archive=addPrint(archive,{fp:r.fp,cell:r.cell});
  console.log(`${label}: ${mode} ${i}/20`);
 }
}
fs.closeSync(fd);
