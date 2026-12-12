import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {stageSimilarity,stageCell} from '../src/diorama/novelty.js';
import {interpretRequest as interpretBefore} from '../output/variety-2026-12-12/baseline/src/diorama/interpret.js';
import {interpretRequest} from '../src/diorama/interpret.js';
const dir='output/variety-2026-12-12';
const rows=name=>{const p=path.join(dir,'logs',`${name}.jsonl`);return fs.existsSync(p)?fs.readFileSync(p,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse):[];};
const key=r=>`${r.mode}|${r.text}|${r.seed}`;
const merge=(base,...overlays)=>{const m=new Map(base.map(r=>[key(r),r]));for(const rs of overlays)for(const r of rs)m.set(key(r),r);return [...m.values()];};
const save=(name,data)=>fs.writeFileSync(path.join(dir,'logs',name),JSON.stringify(data,null,2),{flag:'wx'});
const mean=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length);
const time=a=>{const s=[...a].sort((a,b)=>a-b),n=s.length;return {n,mean:mean(s),median:n?(s[Math.floor((n-1)/2)]+s[Math.floor(n/2)])/2:null,p90:s[Math.ceil(n*.9)-1]??null,slow10Mean:mean(s.slice(Math.floor(n*.9)))};};
const spread=a=>{let sum=0,n=0;for(let i=0;i<a.length;i++)for(let j=0;j<i;j++){sum+=1-stageSimilarity(a[i].fp,a[j].fp);n++;}return {n:a.length,pairs:n,difference:n?sum/n:0,cells:new Set(a.map(r=>stageCell(r.fp))).size,layouts:new Set(a.map(r=>r.layout||r.fp.layout)).size};};
const badWalk=r=>r.error||r.checks?.length||r.connections&&!r.connections.ok||r.sections?.some(s=>!s.ok)||r.mode!=='athletic'&&r.missed?.length||r.flowMissing?.length||r.flow&&!r.flow.ok;
const before=rows('before');
const after=merge(rows('final-measure-free3'),rows('final-measure-fps6'),rows('final-measure-athletic3'));
const walk=merge(rows('final-walk-free1'),rows('final-walk-free-delta2'),rows('final-walk-free-quiet3'),rows('final-walk-fps4'),rows('final-walk-athletic4'));
const timing=rows('timing-final9');
const readingsBefore=rows('before-reading2'),readingsAfter=merge(rows('final-reading2'),rows('final-reading-fps4'),rows('final-reading-athletic4'));
const histories={pre73:rows('pre73-history1'),before:rows('before-history1'),after:rows('after-history3')};
const pre73Targets=rows('pre73-targets1');
const inventoryBefore=JSON.parse(fs.readFileSync(`${dir}/logs/before-inventory.json`,'utf8'));
const inventoryAfter=JSON.parse(fs.readFileSync(`${dir}/logs/final-measure-fps6-inventory.json`,'utf8'));
const novelty=[...new Set(before.filter(r=>r.sample==='repeat').map(r=>r.text))].map(text=>({text,mode:before.find(r=>r.text===text).mode,before:spread(before.filter(r=>r.text===text)),after:spread(after.filter(r=>r.text===text))}));
const cross=Object.keys(inventoryBefore.modes).map(mode=>({mode,before:spread(before.filter(r=>r.mode===mode&&r.sample==='cross')),after:spread(after.filter(r=>r.mode===mode&&r.sample==='cross'))}));
const history=[...new Set(histories.before.map(r=>r.text))].map(text=>({text,pre73:spread(histories.pre73.filter(r=>r.text===text)),before:spread(histories.before.filter(r=>r.text===text)),after:spread(histories.after.filter(r=>r.text===text))}));
const targetBaseline=history.map(({text})=>({text,pre73:spread(pre73Targets.filter(r=>r.text===text)),before:spread(before.filter(r=>r.text===text)),after:spread(after.filter(r=>r.text===text))}));
const walkStats=Object.keys(inventoryBefore.modes).map(mode=>{const a=walk.filter(r=>r.mode===mode);return {mode,n:a.length,passed:a.filter(r=>!badWalk(r)).length,places:a.reduce((s,r)=>s+(r.connections?.places??r.rooms??0),0),reached:a.reduce((s,r)=>s+(r.connections?.reached??r.reached??0),0),sections:a.reduce((s,r)=>s+(r.sections?.length||0),0)};});
const timingStats=Object.fromEntries(['pre73','before','after'].map(side=>[side,time(timing.map(r=>r[side].ms))]));
const timingByText=[...new Set(timing.map(r=>r.text))].map(text=>({text,...Object.fromEntries(['pre73','before','after'].map(side=>[side,time(timing.filter(r=>r.text===text).map(r=>r[side].ms))]))}));
const saved=rows('saved-final4'),savedWalk=rows('saved-walk-final3');
const savedBefore=rows('saved-before-focus1');
const requirementKey=i=>`${i.kind}|${i.value}|${i.quote}`;
const statusCounts=items=>Object.fromEntries(['met','partial','missed','unknown'].map(s=>[s,items.filter(i=>i.status===s).length]));
const savedChanges=[];
for(const id of ['P02','P03','A01','A03']){
 const a=savedBefore.filter(r=>r.id===id),b=saved.filter(r=>r.id===id);
 const all=a.flatMap(r=>r.fidelity?.items||[]),keys=[...new Set(all.map(requirementKey))];
 for(const key of keys){
  const items=all.filter(i=>requirementKey(i)===key),next=b.flatMap(r=>r.fidelity?.items||[]).filter(i=>requirementKey(i)===key);
  const oldCounts=statusCounts(items),newCounts=statusCounts(next);
  if(JSON.stringify(oldCounts)!==JSON.stringify(newCounts))savedChanges.push({id,quote:items[0].quote,before:oldCounts,after:newCounts,removed:next.length===0});
 }
}
const quality=rows('fps-quality5');
const fullPath=`${dir}/logs/full-suite6.log`,full=fs.existsSync(fullPath)?fs.readFileSync(fullPath,'utf8'):'';
const count=k=>Number(full.match(new RegExp(`ℹ ${k} (\\d+)`))?.[1]||0);
const summary={inventoryBefore,inventoryAfter,novelty,cross,history,targetBaseline,walkStats,timingStats,timingByText,savedChanges,
 counts:{before:before.length,after:after.length,walk:walk.length,timing:timing.length,readingsBefore:readingsBefore.length,readingsAfter:readingsAfter.length,saved:saved.length,savedWalk:savedWalk.length,quality:quality.length},
 errors:{before:before.filter(r=>r.error||r.checks?.length).length,after:after.filter(r=>r.error||r.checks?.length).length,walk:walk.filter(badWalk).length,timingAfter:timing.filter(r=>r.after.checks.length).length,saved:saved.filter(r=>r.error||r.checks?.length).length,savedWalk:savedWalk.filter(badWalk).length},
 tests:{total:count('tests'),passed:count('pass'),failed:count('fail'),skipped:count('skipped'),cancelled:count('cancelled'),completed:full.includes('# exit 0,')},
 unresolvedSaved:saved.flatMap(r=>(r.fidelity?.items||[]).filter(i=>i.status!=='met').map(i=>({id:r.id,seed:r.seed,...i}))),
 quality:quality.map(r=>({layout:r.layout,seed:r.seed,unseenShare:r.sight.spots?r.unseen/r.sight.spots:0,exposed:r.sight.exposedShare,routes:r.routes,balance:r.balance,longest:r.sight.longest}))};
const final=process.argv[2]==='final';
if(final){
 if(histories.pre73.length!==40||pre73Targets.length!==40)throw new Error('Incomplete older target baselines');
 if(before.length!==330||after.length!==330||['final-measure-free3','final-measure-fps6','final-measure-athletic3'].some(n=>rows(n).length!==110)||rows('final-walk-fps4').length!==300||rows('final-walk-athletic4').length!==300||walk.length!==900||timing.length!==60||readingsBefore.length!==30||readingsAfter.length!==30||histories.before.length!==40||histories.after.length!==40||savedBefore.length!==32||saved.length!==192||savedWalk.length!==32||quality.length!==24)throw new Error('Incomplete measurements');
 if(summary.errors.after||summary.errors.walk||summary.errors.timingAfter||summary.errors.saved||summary.errors.savedWalk||!summary.tests.completed||summary.tests.failed)throw new Error('Final checks not complete or failed');
 if(summary.tests.total<2149||summary.tests.cancelled||summary.tests.passed+summary.tests.skipped!==summary.tests.total)throw new Error('Incomplete test summary');
 const same=JSON.parse(fs.readFileSync(`${dir}/logs/same-shape-compare-final.json`,'utf8'));
 if(same.same!==29||same.all!==29||same.diff.length)throw new Error('Same-shape comparison failed');
 const lint=JSON.parse(fs.readFileSync(`${dir}/logs/lint-final6-status.json`,'utf8'));
 if(lint.exit!==0)throw new Error('Lint failed');
 const hashes=JSON.parse(fs.readFileSync(`${dir}/logs/frozen-source5.json`,'utf8'));
 const changed=Object.entries(hashes).filter(([p,h])=>createHash('sha256').update(fs.readFileSync(p)).digest('hex')!==h);
 if(changed.length)throw new Error('Frozen source changed: '+changed.map(([p])=>p).join(', '));
 save('frozen-source5-verified.json',{files:Object.keys(hashes).length,changed:[],verified:new Date().toISOString()});
 for(const [name,data] of Object.entries({'final-measures.jsonl':after,'final-walks.jsonl':walk,'final-timings.jsonl':timing,'final-readings.jsonl':readingsAfter}))fs.writeFileSync(path.join(dir,'logs',name),data.map(r=>JSON.stringify(r)).join('\n')+'\n',{flag:'wx'});
}
save(final?'final-summary.json':`progress-summary-${Date.now()}.json`,summary);
const pct=x=>(x*100).toFixed(2)+'%',sec=x=>x==null?'未完了':(x/1000).toFixed(3),cell=s=>String(s??'').replaceAll('|','｜').replaceAll('\n',' ');
const table=(heads,body)=>['| '+heads.join(' | ')+' |','| '+heads.map(()=>'---').join(' | ')+' |',...body.map(r=>'| '+r.map(cell).join(' | ')+' |')].join('\n');
const names={free:'自由',fps:'FPS',athletic:'アスレチック'};
const inventoryRows=[['世界観（各モード）',inventoryBefore.themes.length,inventoryAfter.themes.length],...Object.keys(names).map(mode=>[`${names[mode]}の型`,inventoryBefore.modes[mode].layouts.length,inventoryAfter.modes[mode].layouts.length]),['骨格（各モード、自動を除く）',inventoryBefore.modes.free.skeletons.length,inventoryAfter.modes.free.skeletons.length],['コース要素',inventoryBefore.modules.length,inventoryAfter.modules.length],['コースの形',inventoryBefore.courseShapes.length,inventoryAfter.courseShapes.length]];
const notes={
 'free-1':['竹林は飾りとして配置。専用の街区なし','竹型の植生・和風建築・曲がる集落'],
 'free-2':['専用の花畑の世界観なし','紫の花・細い常緑樹・畑の段丘'],
 'free-3':['通常の森で代用','傘を持つキノコの形・森の曲がり道'],
 'free-4':['運河・湖の世界で代用','白い建物・塩湖の色・交易所の分岐路'],
 'free-5':['通常の回廊を組み立て','石造りの建物と連なる中庭'],
 'free-6':['普通の庭・家で代用','ガラスの枠組みの建物・内庭巡り'],
 'free-7':['専用の時代の建築・型なし','木造の宿場と中庭'],
 'free-8':['既存の街で代用','岩の段丘と高い目印を持つ集落'],
 'free-9':['駅・商店街・公園の町を作れる','既存の町生成を保持。長い文でも検査・歩き'],
 'free-10':['モード名のない曖昧な文','自動読取りでも自由。区域数と並びが変わる'],
 'fps-1':['既存の港の倉庫街','造船所の色・岸壁・橋と高低差のある通り'],
 'fps-2':['通常の基地で代用','赤い岩の台地と谷の前線'],
 'fps-3':['通常の雪の世界で代用','雪祭りの木造市場と横道'],
 'fps-4':['普通の基地＋竹の飾り','竹型の植生と十字の前線。竹の個数不足は残る'],
 'fps-5':['既存の市街地で代用','西部の木造建築と中庭の攻防'],
 'fps-6':['通常の世界の陣取り','白い交易所の世界観で陣取りを保持'],
 'fps-7':['通常の中庭で代用','修道院の石造りの回廊。中央の行き先を修正'],
 'fps-8':['通常の基地で代用','鉱山の倉庫・岩の段丘と高低差'],
 'fps-9':['駅と通りを組み立てられる','既存の駅・商店街の反映を保持'],
 'fps-10':['短い対戦の指定','拠点・通りの数・高低差・仕上げが変わる'],
 'athletic-1':['家の部品は配置可能。専用の巡回形なし','家を主役に、大小の庭を巡る形'],
 'athletic-2':['普通の周回で代用','岩色の上りの段丘コース。独立した岩山本体は未追加'],
 'athletic-3':['通常の庭を組み立て','温室の建築・花と内巻きのコース'],
 'athletic-4':['普通の森で代用','キノコの形と風車状のコース'],
 'athletic-5':['通常の折り返し','紫の花の世界で段丘を折り返す'],
 'athletic-6':['竹の飾り＋通常のコース','竹型の植生と曲がるコース'],
 'athletic-7':['普通の足場の組み立て','造船所の建築・荷物と長短の折り返し'],
 'athletic-8':['通常の台地で代用','赤い岩の世界で段丘を進む'],
 'athletic-9':['普通の周回で代用','雪祭りの世界で二手に分かれ合流'],
 'athletic-10':['自動の読取りに「跳ぶ」がない','1語でも自動でアスレチックと読む'],
};
const fidelity=r=>r?.fidelity?`反映${r.fidelity.met}・一部${r.fidelity.partial}・未${r.fidelity.missed}・不明${r.fidelity.unknown}`:'未完了';
const report=[];
report.push('# LEVEL STUDIO：生成の幅をさらに広げた記録（75）',`\n${final?'検証完了。':'**検証中の記録。全テスト・集計はまだ確定していない。**'} master上で作業した。新しい素材・パッケージの取得、実AI呼出し、exe作成、push・公開・リモート追加は0。既存の出力・利用者の変更は残した。`);
report.push('\n## 増やした数\n',table(['対象','前','後','倍率'],inventoryRows.map(([label,a,b])=>[label,a,b,(b/a).toFixed(2)])),
 '\n世界観は共通の登録一覧。通常の自動選択は28→40、依頼時だけ使う既存8種は保持した。新しいコース要素は増やさず、既存31要素の順番・数・難しさの流れと休憩を保ち、並べる道の形を増やした。全IDは `logs/before-inventory.json` と `logs/final-measure-fps6-inventory.json`。');
report.push('\n追加した12世界は、竹林、ラベンダー畑、キノコの森、塩湖、修道院、温室、西部開拓、鉱山集落、造船所、赤い台地、雪祭り、干潟。既存の建物・模様・小物を組み合わせ、竹・キノコ・温室の建物は基本図形でも形を作った。AIの選択肢と手元の読取りの両方に接続し、AIが返すのは種類の言葉だけ。座標はコードが決める。');
report.push('\n## 30文の前と後\n','各文を同じモード・seed 1で生成した。空欄を成功とは扱わない。反映欄は既存仕様上、手元の読取りでは数・大きさ・流れなどが主で、場所・植生の細部が欄に出ない文もある。そこで実物・型・世界観の所見も併記した。全結果は `logs/before-reading2.jsonl`、`logs/final-readings.jsonl`（最終集計時に作成）。');
for(const mode of Object.keys(names)){
 report.push(`\n### ${names[mode]}\n`,table(['文','前の見出し・型と所見','後の見出し・型と所見','反映欄：前→後'],readingsBefore.filter(r=>r.mode===mode).map(a=>{const b=readingsAfter.find(r=>r.id===a.id),note=notes[a.id]||['',''];return [a.text,`「${a.title}」 / ${a.layout}。${note[0]}`,`「${b?.title||'未完了'}」 / ${b?.layout||''}。${note[1]}`,`${fidelity(a)} → ${fidelity(b)}`];})));
}
report.push('\n自動モードの短い文も追加確認した：'+['静かなところ','跳ぶ'].map(text=>`「${text}」は${names[interpretBefore(text).mode]}→${names[interpretRequest(text).mode]}`).join('、')+'。');
report.push('\n## 同じ文20回の違い\n','15文（各モード5文）×20 seed。1文190対の平均 `1 − novelty.jsの類似度` で、大きいほど形や見た目が異なる。式・重み・「同じ」の基準0.7は変更していない。回転・鏡写しは同じ骨格として比べる。seedは前後ともmeasuringSeed(1〜20)。失敗した変更前の2配置も除外していない。',table(['モード・文','前の違い','後の違い','後の型数／形の分類数'],novelty.map(r=>[`${names[r.mode]}：${r.text}`,pct(r.before.difference),pct(r.after.difference),`${r.after.layouts}／${r.after.cells}`])),
 '\n集計元は `logs/before.jsonl` と、変更後の `logs/final-measure-free3.jsonl`・`logs/final-measure-fps6.jsonl`・`logs/final-measure-athletic3.jsonl` の330配置。後の検査失敗は'+summary.errors.after+'。');
report.push('\n### 同じ世界観・違う10文\n','運河の街の広場・市場・港・路地・中庭・公園・倉庫・橋・家並み・庭園を、同じ世界観で各モード10文にした。各文は測定用seed 1〜10、45対の平均。',table(['モード','前','後'],cross.map(r=>[names[r.mode],pct(r.before.difference),pct(r.after.difference)])));
const improved=novelty.filter(r=>r.after.difference-r.before.difference>1e-9).length;
const declined=novelty.filter(r=>r.before.difference-r.after.difference>1e-9).length;
report.push(`\n同じ文の15組では、違いが増えた物${improved}・減った物${declined}・変わらない物${15-improved-declined}。自由の二つの輪の庭園は24.39→23.77%、森のジャンプコースは50.36→50.27%で、改善できていない。港の自由散策と塔の指定も同値。特に塔の違いは0.75%のままで、同じ文の形の変化は今後も必要。`);
report.push('\n### 前回下がった2文を73より前とも比較\n','同じ測定用seed 1〜20で、73より前の保存ソースも追加測定した。まず履歴なし。',table(['文','73より前','作業開始時','変更後'],targetBaseline.map(r=>[r.text,pct(r.pre73.difference),pct(r.before.difference),pct(r.after.difference)])), '\n履歴ありは空の履歴から始め、実際の `generateNovel` と同じく履歴を加えた。',table(['文','73より前','作業開始時','変更後'],history.map(r=>[r.text,pct(r.pre73.difference),pct(r.before.difference),pct(r.after.difference)])), '\n湖は以前より違いが増えた。種類の多いコースは作業開始時より改善したが、73より前の水準には戻せていない。旧ソースのコース20配置には履歴なし・ありとも検査失敗3配置が含まれるが、除外していない。変更後は0。元データは `logs/pre73-targets1.jsonl`、`logs/pre73-history1.jsonl`、`logs/before-history1.jsonl`、`logs/after-history3.jsonl`。');
report.push('\n## 形と安全の直し\n',
 '- 自由：風車状、連なる中庭、外周から内庭へ、河口の分岐、段丘、並列の細道の6骨格。指定がない町は区域数も変える。湖は家の輪・岸の奥の家の数と高さの組合せを変える。\n- FPS：中央の池・中庭・水路・谷と尾根などの構造を保ち、手前の通りの数・奥行き・側道の高さをseedで変える。床・外周・飾りの選択が文だけで固定されていた箇所も修正。西東は鏡写しで、3ルートと中央への距離の検査を保つ。\n- アスレチック：内巻き、大小の中庭、風車状、段丘、長短の折り返し、河口での分岐合流、二つの庭の分岐合流、上下に重なる回廊の8形。ジャンプ要素自体の距離や大きさは伸ばさず、道と分岐の検査範囲を同じ縦横比で変える。塔は上下の重なりのため寸法を保つ。\n- 隣の台地が升目に丸まって重なる場合、階段の上端を低い台地の中心から探す。高い床の中で階段が始まる不具合を修正。\n- 低い目印の周りは家を低くし、大きな段丘の目印は実際の形を高くした。修道院FPSの中央の行き先は建物の内部から中庭へ移した。');
report.push('\n### FPSの見え方\n',quality.length?`8文×3 seedの24配置。誰からも見えない立ち位置の割合は${pct(Math.min(...summary.quality.map(r=>r.unseenShare)))}〜${pct(Math.max(...summary.quality.map(r=>r.unseenShare)))}、露出度が高い立ち位置は${Math.min(...summary.quality.map(r=>r.exposed))}〜${Math.max(...summary.quality.map(r=>r.exposed))}%。射線と遮蔽物の記録は logs/fps-quality5.jsonl。`: '検証中。');
report.push('\nFPSの接続は、隣の区域が接して接続の長さが0になる時にも東西・南北の軸を保存する。階段の向きが消えて3ルートのうち1本が塞がる原因を修正した。コースでは、広い道の中央の飾りにゴールの光が隠れるため、島の広さに合わせて実際の光柱・球と検査の目印を同じ高さへ上げた。上下に重なる塔は校正済みの高さを保つ。');
report.push('\n全テストで分かったFPSの仕上げの重複も修正した。外周は別配置の回数で巡回し、床と高さの使い方は回ごとに重ならない候補からseedで選ぶ。港の水の外周を固定する場合も含め1200組で最初と4回の別配置に重複0。実際に5配置を生成する既存テストも合格した。火山のテストは旧配置の東向きという座標の条件を外し、3秒の実歩行で落ちない・5m以上進む・歩きと視界が5m開くことを確かめる条件に更新した。');
report.push('\n## ゲームと同じ歩き方で確認\n',table(['モード','文×seed','検査・到達の合格','到着地点','渡った区間'],walkStats.map(r=>[names[r.mode],'10文×1〜30',`${r.passed}/${r.n}`,`${r.reached}/${r.places}`,r.sections])),
 '\n自由は `final-walk-free1` の塩湖と曖昧文を `final-walk-free-delta2`・`final-walk-free-quiet3` に置換、FPSは `final-walk-fps4`、アスレチックは目印の最後の修正後に全300配置を歩き直した `final-walk-athletic4`。いずれも logs/ 内のJSONL。アスレチックは区間の単独合格だけで成功にせず、実際のジャンプ・待ち・動く物と、入口・出口間の歩きでスタートから全地点・ゴールへの接続を確かめた。');
report.push('\n保存AI24文×8 seedは'+saved.length+'/192配置を再生。検査失敗'+summary.errors.saved+'。改善対象P02・P03・A01・A03は4文×8 seedの'+savedWalk.length+'/32配置を最終ソースで実際に歩き、失敗'+summary.errors.savedWalk+'。`logs/saved-final4.jsonl`、`logs/saved-walk-final3.jsonl`。AIへ送信して新しい回答を得た計測ではない。');
report.push('\n## 生成時間\n','前回の報告は通常生成6文の平均が3.39→4.07秒（+20.3%）だった。今回はその6文×10 seedを、73より前の保存ソース・開始時のソース・今回のソースで同じプロセス内に読み込み、前→後／後→前を交互に計測した。表の秒数はAI通信を含まない。中央値、遅い1割の境目p90、遅い1割の平均も残す。',table(['版','件数','平均秒','中央値秒','p90秒','遅い1割の平均秒'],Object.entries(timingStats).map(([side,t])=>[{pre73:'73より前',before:'作業開始時',after:'変更後'}[side],t.n,sec(t.mean),sec(t.median),sec(t.p90),sec(t.slow10Mean)])),
 table(['文','73より前：平均秒','作業開始時：平均秒','変更後：平均秒'],timingByText.map(r=>[r.text,sec(r.pre73.mean),sec(r.before.mean),sec(r.after.mean)])),
 '\n集計元は、最終ソースを固定した後、全60組をまとめて測り直した `logs/timing-final9.jsonl`。途中の版やモード別の計測は合格数・最終の速度に混ぜない。個々の文の増減も表に残し、全ての文で速くなったとはしない。');
report.push(`\n全60組の平均は作業開始時から${((1-timingStats.after.mean/timingStats.before.mean)*100).toFixed(1)}%短く、73より前に対して${((timingStats.after.mean/timingStats.pre73.mean-1)*100).toFixed(1)}%の差。${timingStats.after.median<=timingStats.pre73.median?'中央値も73より前より短い。':'中央値は73より前の水準には戻っていない。'} 測定は全テスト・歩行確認の終了後に行った。同じプロセス内で順を交互に変えた対応比較だが、秒数はPCの負荷によって変わる。`);
report.push('\n高速化では、同じ高さの射線の遮蔽を升目ごとに再利用し、座標の文字列作成・ジャンプ候補の再計算・回転なしの箱での三角関数や配列作成・同じ検査のやり直しを減らした。検査の基準や立ち位置を削ってはいない。`logs/graph-equivalence1.jsonl` は自由9087地点・66534接続、FPS13311地点・100656接続、コース10029地点・208588接続で、変更前と全地点・全接続の順番が一致。`logs/sight-equivalence2.jsonl` は射線・露出・遮蔽不足・到着時間が全て一致した。小さな固定地形の全結果を照合する回帰テストも追加した。');
report.push('\n増やした形を含む今回のソースから高速化3ファイルだけを元に戻した物とも、同じ形の比較道具で29文を照合した。全オブジェクトの名前・位置・大きさ・向き・色、見出し・型・検査を比べる。結果は `logs/same-shape-compare-final.json`。ここで確かめるのは高速化で形や合否が変わらないこと。今回の幅広げ自体で変えた形は、前後の画像と類似度で比べた。');
report.push('\n## 保存AIの反映欄\n','港の倉庫街は実際の岸壁・倉庫／コンテナを認め、市街戦の道には実在する通りの印を付けた。「お菓子の国」そのものを「お菓子の家の代用品」と誤読した項目は世界観の指定として扱う。実際に家を頼む文では家の配置を残す。火山の塔は岩の形で本体を作り、岩山の実物を持たない物に印だけ付けることはしない。残る部分反映・未反映・不明は `logs/final-summary.json` の unresolvedSaved。');
const statusText=c=>`反映${c.met}・一部${c.partial}・未${c.missed}・不明${c.unknown}`;
report.push('\n改善対象4文は、開始時のソースでも同じ保存AI・8 seedを再生した。欄が変わった項目を下に示す。各数は8配置中の件数。依頼が世界観やモードそのものだった項目を欄から外す処理と、実物を直した処理は分けて記した。元データは `logs/saved-before-focus1.jsonl` と `logs/saved-final4.jsonl`。',table(['保存ID・項目','前','後'],savedChanges.map(r=>[`${r.id}：${r.quote}`,statusText(r.before),r.removed?'世界観／モードの指定として扱い、欄の対象外':statusText(r.after)])));
const savedItemCounts=statusCounts(saved.flatMap(r=>r.fidelity?.items||[]));
report.push(`\n保存AI全体の反映欄：${statusText(savedItemCounts)}。未反映は8配置のrestart、部分反映や不明は代用品・個数・雰囲気などが残る。`);
report.push('\n## 全テスト・画像・保存\n',`- npm run test:nowrite（PowerShellのnpm.ps1制限のためnpm.cmd使用）：${summary.tests.completed?'完了':'実行中'}。総数${summary.tests.total}、成功${summary.tests.passed}、失敗${summary.tests.failed}、見送り${summary.tests.skipped}。最終ログは logs/full-suite6.log。途中の5試行（上限による中断を含む）は最終の合格数に含めない。\n- lint：logs/lint-final6.log。\n- 比較図は実際のthree.jsの部品形状をCPUで描画した。[湖](compare-final3-lake.png)、[FPS](compare-final4-shipyard.png)、[コース](compare-final3-snowfair.png)。同じ文・seed 1を並べた。模様・モデル差替え・影・雲・発光は省略し、製品画面の撮影とは分けた。\n- 生成・歩行・検査とテストの107ファイルのハッシュは logs/frozen-source5.json。最終の確認は logs/frozen-source5-verified.json。\n- 開発サーバーは起動していない。古いworktree、利用者の3つの除外ファイル、既存のoutputフォルダーに変更を加えていない。`);
report.push('\n## できなかったこと・残ること\n','全ての文・全ての整数seedを試した数学的な保証ではない。実AIの新しい回答・待ち時間、対人戦の面白さ、全配置のキー操作での完走、製品画面の撮影は未確認。ラベンダー固有の穂など、既存の部品で表現していない細部もある。短い「岩山を登る」は岩色の段丘として受け止め、独立した山の本体は追加していない。保存AIの似た部品での代用、restartや一部の雰囲気、少数の飾りの個数不足も、未確認・部分反映を反映済みに変えていない。15文の類似度・各文の速度には改善しない物もあるので、上の表を参照。',
 '\n種類の多いアスレチックの違いは改善したが、73より前の水準への回復は未達。生成時間も平均とp90は以前とほぼ同水準だが、中央値は73より前に戻っていない。',
 '\nローカルコミットの結果は完了時に追記する。.gitに書けない場合は commit-plan.md に対象一覧とコミット文を残す。');
fs.writeFileSync(path.join(dir,'report.md'),report.join('\n')+'\n');
console.log(JSON.stringify({counts:summary.counts,errors:summary.errors,walkStats,tests:summary.tests,timingStats}));
