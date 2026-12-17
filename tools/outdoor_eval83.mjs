// Offline chapter 83 audit. Existing output is never replaced.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { inventory82 } from './indoor_eval82.mjs';
export const RECORD83='output/variety1000-2-outdoor-2026-12-16';
export const CASES83={
 free:['湿地の木道を散歩する','マングローブの入り江を歩く','白樺の高原を散策','巨木の根元の集落を歩く','氷河の入り江を歩く','火山灰の荒野を歩く','地中海の段丘を散歩','北欧の漁港を散策','アラビアの隊商宿を歩く','アンデスの石段の村を歩く','梅雨の紫陽花の小道を歩く','砂嵐の遺跡を探索','水車村の川沿いを歩く','風力発電の丘を見て回る','飛行船の発着場を歩く','隕石のクレーターを探索','湿地の木道から市場を通り、灯台の港までゆっくり歩きたい','段々の岬と浜と漁村を順に見て回る','何か遠くまで見渡せる静かな場所','休日に歩きたくなるところ'],
 fps:['玄武岩の砦でチーム戦','砂丘の補給基地で撃ち合う','氷山の港で対戦','高架下の物流基地で撃ち合う','ローマの水道橋でチーム戦','エジプトの採石場で撃ち合う','モンゴルの野営地で対戦','雨のネオン横丁でチーム戦','霧の針葉樹林で撃ち合う','宇宙港の発着場で対戦','潮だまりの防波堤で撃ち合う','太陽光発電所で対戦','枯れ川の前哨基地で撃ち合う','段状の円形劇場で陣取り','三日月の湾の基地で対戦','二つの中庭と倉庫を横道で結ぶ基地でチーム戦','砂丘の基地から水場と廃墟へ、遮蔽物と高い道を使って回り込む対戦','近い道と遠い道がある小さな戦場','見通せるけれど横にも逃げられるところで対戦','対戦できる場所'],
 athletic:['間欠泉の台地を進むアスレチック','蓮池の飛び石を渡るコース','氷柱の谷を渡るコース','空の珊瑚の島を跳ぶアスレチック','砂漠の骨の谷を進むコース','段丘の茶畑を巡るアスレチック','風車の堤防を進むアスレチック','海上油田の足場を渡るコース','雲の工場を進むアスレチック','星屑の採掘場を渡るアスレチック','石のアーチ群を巡るアスレチック','蜂の巣の谷を進むコース','稲妻の高原を進むアスレチック','鏡の湖を囲むアスレチック','竜の背骨の尾根を渡るコース','風車の堤防から畑を通り、灯台へ向かうジャンプコース','氷柱の谷を抜け、岩場を登り、広場で休みながらゴールへ進むアスレチック','少しずつ景色が変わっていく長めのコース','大きく回って戻ってくるアスレチック','跳んで遊びたい'],
};
const load=(root,p)=>import(pathToFileURL(path.resolve(root,p)).href);
export function compact(r){return {title:r.report.title,theme:r.report.themeId,themeName:r.report.themeName,layout:r.report.layout,layoutName:r.report.layoutName,shape:r.report.assembly?.shape||r.plan.variant?.shape||r.report.skeleton?.shape,places:r.report.assembly?.areas||r.plan.districts,contents:r.report.contents,fidelity:r.report.fidelity,checks:r.report.checks.filter(c=>!c.ok)};}
if(process.argv[1]?.endsWith('outdoor_eval83.mjs')){
 const [phase,root='.']=process.argv.slice(2);
 if(!/^(before|after)[a-z0-9-]*$/.test(phase))throw Error('new label required');
 fs.mkdirSync(`${RECORD83}/logs`,{recursive:true});
 const save=(name,v)=>fs.writeFileSync(`${RECORD83}/logs/${phase}-${name}.json`,JSON.stringify(v,null,2),{flag:'wx'});
 const [{generateDiorama},{interpretRequest},{stageFingerprint,stageSimilarity},{blueprintPrompt,BLUEPRINT_SCHEMA}]=await Promise.all(['src/diorama/generate.js','src/diorama/interpret.js','src/diorama/novelty.js','src/diorama/ai.js'].map(p=>load(root,p)));
 save('inventory',await inventory82(root));save('prompt-size',{chars:blueprintPrompt('森を歩く').length,schemaChars:JSON.stringify(BLUEPRINT_SCHEMA).length});
 const fd=fs.openSync(`${RECORD83}/logs/${phase}-readings.jsonl`,'wx');
 for(const [mode,texts]of Object.entries(CASES83))for(const [i,text]of texts.entries()){
  const t=performance.now(),r=generateDiorama({text,mode,seed:1});
  fs.writeSync(fd,JSON.stringify({id:`${mode}-${i+1}`,text,mode,seed:1,ms:performance.now()-t,reading:interpretRequest(text,{mode}),...compact(r)})+'\n');
  if([0,5,13].includes(i)&&mode==='free'||mode==='fps'&&i===3||mode==='athletic'&&i===6)save(`stage-${mode}-${i+1}`,r);
  console.log(`${phase}: ${mode} ${i+1}/20 ${r.report.layout}`);
 }
 fs.closeSync(fd);
 const fd2=fs.openSync(`${RECORD83}/logs/${phase}-repeats.jsonl`,'wx');
 for(const [mode,texts]of Object.entries(CASES83))for(const text of [texts[0],texts[18]]){
  const prints=[],times=[];let similar=0,sum=0,pairs=0;
  for(let seed=1;seed<=10;seed++){
   const t=performance.now(),r=generateDiorama({text,mode,seed});times.push(performance.now()-t);const fp=stageFingerprint(r);
   for(const p of prints){const s=stageSimilarity(p,fp);sum+=s;pairs++;if(s>=.7)similar++;}prints.push(fp);
  }
  fs.writeSync(fd2,JSON.stringify({text,mode,times,meanMs:times.reduce((a,b)=>a+b,0)/times.length,meanSimilarity:sum/pairs,similar,pairs})+'\n');
 }
 fs.closeSync(fd2);
}
