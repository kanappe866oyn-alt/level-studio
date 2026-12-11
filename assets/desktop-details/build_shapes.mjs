// Original fallback asset data authored in this workspace. No external assets.
import {writeFile} from 'node:fs/promises';
const mat=(name,color,roughness=.8,metalness=0)=>({name,color,roughness,metalness});
const box=(name,material,size,position,rotation=[0,0,0])=>({name,shape:'box',material,size,position,rotation});
const cyl=(name,material,r,h,position,rotation=[0,0,0])=>({name,shape:'cylinder',material,size:[r,r,h,16],position,rotation});
const tube=(name,material,r,inner,h,position)=>({name,shape:'tube',material,size:[r,inner,h,20],position,rotation:[0,0,0]});
const torus=(name,material,r,t,position,rotation=[0,0,0],arc=Math.PI*2)=>({name,shape:'torus',material,size:[r,t,6,24,arc],position,rotation});
const books={id:'book_notebook_stack',label:'本とノートの束',description:'濃紺と赤茶の布張りの本、薄いノートを少しずらして重ねた束。紙の層、背表紙の帯、しおりが見える。',aliases:['本','書籍','ノート','資料','積んだ本'],family:'book',materials:[mat('navy_cloth','#304c60'),mat('wine_cloth','#805445'),mat('notebook_cover','#748477'),mat('paper','#e8dfc5'),mat('page_lines','#c9bfa4'),mat('bookmark','#bb8d37')],parts:[]};
for(const [i,w,d,h,x,z,color]of [[0,.27,.215,.035,0,0,'navy_cloth'],[1,.235,.19,.03,.018,-.006,'wine_cloth'],[2,.205,.165,.014,-.012,.008,'notebook_cover']]){
 const y=i===0?0:i===1?.035:.065;
 books.parts.push(box(`book_${i}_pages`,'paper',[w-.012,h-.006,d-.008],[x,y+h/2,z]),box(`book_${i}_bottom`,color,[w,.003,d],[x,y+.0015,z]),box(`book_${i}_cover`,color,[w,.003,d],[x,y+h-.0015,z]),box(`book_${i}_spine`,color,[.005,h,d],[x-w/2+.0025,y+h/2,z]));
 for(let k=1;k<=3;k++)books.parts.push(box(`book_${i}_page_line_${k}`,'page_lines',[w-.015,.0007,.0006],[x,y+.004+k*(h-.008)/4,z+d/2-.0037]));
 if(i<2)for(const zz of [-d*.31,d*.31])books.parts.push(box(`book_${i}_spine_band_${zz}`,'bookmark',[.0008,h*.7,.007],[x-w/2-.0001,y+h/2,z+zz]));
}
books.parts.push(box('bookmark_ribbon','bookmark',[.014,.0008,.045],[.06,.0355,.112]));
const mug={id:'ceramic_mug_stationery',label:'マグカップとペン立て',description:'内側の空いた青緑のマグカップと暗い飲み物、コルクのコースター、3本の筆記具が入った小さなペン立て。取っ手は曲線。',aliases:['マグカップ','ペン立て','文具','筆記具'],family:'writingSupplies',materials:[mat('ceramic_teal','#416e73',.3),mat('drink','#382920',.25),mat('cork','#a38253'),mat('cup_cream','#d9c7a3',.5),mat('pencil_wood','#b48348'),mat('pen_charcoal','#29313a'),mat('brass_tip','#b39a60',.4,.55)],parts:[]};
mug.parts.push(cyl('coaster','cork',.064,.006,[-.067,.003,0]),tube('mug_hollow_wall','ceramic_teal',.045,.038,.087,[-.067,.0525,0]),cyl('mug_bottom','ceramic_teal',.04,.004,[-.067,.008,0]),cyl('recessed_drink','drink',.037,.001,[-.067,.079,0]),torus('curved_handle','ceramic_teal',.025,.005,[-.118,.055,0],[0,0,Math.PI*.2],Math.PI*1.6),cyl('holder_bottom','cup_cream',.03,.004,[.072,.002,0]),tube('holder_open_wall','cup_cream',.031,.027,.065,[.072,.0365,0]));
for(const [i,x,z,h]of [[0,.061,-.008,.13],[1,.085,-.004,.145],[2,.071,.012,.12]])mug.parts.push(cyl(`pen_${i}` ,i===1?'pen_charcoal':'pencil_wood',.003,h,[x,.004+h/2,z]),cyl(`pen_${i}_tip`,'brass_tip',.0018,.008,[x,.008+h,z]));
const tools={id:'craft_tool_tray',label:'制作道具のトレー',description:'浅い木製トレーに木柄のドライバー、2本の握りと金属の顎を持つペンチ、目盛り付き定規と小さな留め具をまとめた制作道具。',aliases:['工具','制作道具','道具','工具トレー'],family:'handTools',materials:[mat('tray_wood','#a77b4d'),mat('tray_edge','#775636'),mat('steel','#8b9499',.38,.7),mat('handle_red','#805044'),mat('ruler_marks','#303538'),mat('wood_handle','#bd945e')],parts:[]};
tools.parts.push(box('tray_bottom','tray_wood',[.34,.006,.22],[0,.003,0]));
for(const x of [-.166,.166])tools.parts.push(box('tray_side','tray_edge',[.008,.025,.22],[x,.0185,0]));
for(const z of [-.106,.106])tools.parts.push(box('tray_end','tray_edge',[.324,.025,.008],[0,.0185,z]));
tools.parts.push(cyl('screwdriver_handle','wood_handle',.012,.06,[-.093,.018,-.045],[Math.PI/2,0,0]),cyl('screwdriver_shaft','steel',.003,.08,[-.093,.018,.025],[Math.PI/2,0,0]),box('screwdriver_flat_tip','steel',[.008,.003,.015],[-.093,.018,.0725]));
for(const [x,angle]of [[.018,-.14],[.052,.14]])tools.parts.push(cyl('plier_grip','handle_red',.008,.072,[x,.014,-.035],[Math.PI/2,0,angle]),box('plier_jaw','steel',[.012,.012,.038],[x,.012,.025],[0,x<.03?.14:-.14,0]));
tools.parts.push(cyl('plier_pivot','steel',.014,.009,[.035,.013,.003]),box('metal_ruler','steel',[.14,.003,.018],[.045,.0075,.078]));
for(let i=0;i<10;i++)tools.parts.push(box(`ruler_tick_${i}`,'ruler_marks',[.001,.0005,i%5===0?.012:.007],[-.012+i*.012,.00925,.078]));
for(const x of [-.052,-.032])tools.parts.push(torus('loose_washer','steel',.005,.0015,[x,.0075,.078],[Math.PI/2,0,0]));
await writeFile(new URL('codex-shapes.json',import.meta.url),JSON.stringify({models:[books,mug,tools]},null,2));
