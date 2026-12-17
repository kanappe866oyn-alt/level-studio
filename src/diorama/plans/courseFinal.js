// Chapter 84. Obstacles are authored in metres; no AI coordinates and no
// scaled jumps. Entry/exit landings stay 2.5 m long. Request-only additions
// preserve the existing random pool and its cost.
const slab=(k,t,x0,x1,h,w=3,z=0)=>k.floor([(x0+x1)/2,h-.2,z],[x1-x0,.4,w],t.path);
const ends=(k,t,len,h=0)=>{slab(k,t,0,2.5,0,4);slab(k,t,len-2.5,len,h,4);};
const rail=(k,t,x0,x1,z,h=0)=>k.solid([(x0+x1)/2,h+.4,z],[x1-x0,.8,.16],t.metal);
const route=(k,t,pts,w)=>{for(let i=1;i<pts.length;i++){const [x,z,h=0]=pts[i-1],[xx,zz,hh=h]=pts[i];const n=Math.max(1,Math.ceil(Math.abs(hh-h)/.2));for(let j=0;j<n;j++){const a=j/n,b=(j+1)/n;k.floor([(x+(xx-x)*(a+b)/2),(h+(hh-h)*b)-.2,z+(zz-z)*(a+b)/2],[Math.abs(xx-x)/n+w,.4,Math.abs(zz-z)/n+w],t.wood);}}};
const def=(name,words,len,rise,level,build)=>({name,words:[name,...words],len,rise,level,askOnly:true,final:true,build});
const paths=[
 ['rope_bridge','ロープの橋',['ロープ','縄の橋'],[[1.5,0],[3.5,0],[3.5,1.2],[10,1.2],[10,0],[12.5,0]],1.2],
 ['suspension','つり橋',['つり橋','吊り橋'],[[1.5,0],[4,0,.4],[7,0,.8],[10,0,.4],[12.5,0,0]],1.8],
 ['ladder','はしごの登り',['はしご','梯子'],[[1.5,0,0],[5,0,.6],[8,0,1.2],[12.5,0,1.8]],1.25],
 ['slide_chute','すべり台の谷',['すべり台','滑り台'],[[1.5,0],[4,0,1.2],[6,0,1.2],[9,0,.6],[12.5,0,0]],2.4],
 ['maze_fences','柵の迷路',['迷路を抜け','迷路の通路'],[[1.5,0],[3.5,0],[3.5,-2.2],[7,-2.2],[7,2.2],[10.5,2.2],[10.5,0],[12.5,0]],1.6],
 ['hairpin_beam','ヘアピンの平均台',['ヘアピンの足場'],[[1.5,0],[3,0],[3,-2.2],[10,-2.2],[10,1.4],[5,1.4],[5,3.2],[12,3.2],[12,0]],1.1],
 ['offset_gallery','ずれた回廊',['ずれた回廊'],[[1.5,0],[4,0],[4,1.6],[7,1.6],[7,-1.6],[10,-1.6],[10,0],[12.5,0]],1.8],
 ['roof_ridge','屋根の稜線',['屋根の稜線'],[[1.5,0],[4,0,.6],[7,0,1.2],[10,0,.6],[12.5,0,0]],.9],
 ['crossroads','十字の足場',['十字の足場'],[[1.5,0],[5,0],[5,-2.5],[8,-2.5],[8,2.5],[11,2.5],[11,0],[12.5,0]],1.8],
 ['channel_walk','水路脇の足場',['水路脇'],[[1.5,0],[3.5,0],[3.5,-2.8],[11,-2.8],[11,0],[12.5,0]],2],
 ['keyhole_walk','鍵穴の足場',['鍵穴の足場'],[[1.5,0],[4,0],[4,-2.2],[8,-2.2],[8,2.2],[4,2.2],[4,0],[12.5,0]],1.6],
 ['sawtooth_walk','のこぎりの足場',['のこぎりの足場'],[[1.5,0],[4,0],[4,1.5],[6,1.5],[6,-1.5],[8,-1.5],[8,1.5],[10,1.5],[10,0],[12.5,0]],1.2],
 ['bridge_stairs','橋脚の階段',['橋脚の階段'],[[1.5,0],[4,0,.4],[4,1.8,.8],[8,1.8,1.2],[8,0,1.6],[12.5,0,1.6]],1.8],
 ['three_shelves','三つの棚の道',['三つの棚'],[[1.5,0],[4,-1.2,.4],[7,1.2,.8],[10,-1.2,1.2],[12.5,0,1.2]],2.2],
 ['canyon_rim','谷を挟む二本の道',['谷を挟む足場'],[[1.5,0],[4,0],[4,-2],[10,-2],[10,0],[12.5,0]],1.4],
];
export const FINAL_MODULES=Object.fromEntries(paths.map(([id,name,words,pts,w])=>{
 const rise=pts.at(-1)[2]||0;
 return [id,def(name,words,14,rise,w<1.5?2:1,(k,{theme:t})=>{ends(k,t,14,rise);route(k,t,pts,w);if(id==='suspension'||id==='rope_bridge')for(const side of [-1,1]){const z=(id==='rope_bridge'?1.2:0)+side*(w/2+.2);rail(k,t,4,10,z,.8);for(const x of [3.5,10.5])k.box([x,1,z],[.15,2,.15],t.wood);}if(id==='maze_fences')for(const [x,z]of [[4.8,1],[9.2,-1]])k.solid([x,1.25,z],[.25,2.5,3.2],t.wall[0]);if(id==='canyon_rim')route(k,t,pts.map(p=>[p[0],-p[1],p[2]||0]),w);})];
}));
for(const [id]of paths)FINAL_MODULES[id].continuous=true;

// Each stepping pattern differs in its footprint, heights or route. The
// widest unsupported gap is 1.3 m, the largest rise .65 m.
const stones=[
 ['checker_steps','市松の飛び石',[[4,-.7,.3,2,2],[6.7,.7,.6,2,2],[9.4,-.7,.9,2,2]]],
 ['islet_steps','小島の列',[[4,0,.3,2.6,3.6],[7.4,0,.6,2.6,3.6],[10.5,0,.9,2,3]]],
 ['corner_steps','角を回る踏み石',[[3.5,-.8,.2,2,4.2],[5.8,-1.5,.4,2,4.2],[8.1,-.8,.6,2,4.2],[10.4,0,.8,2,4.2]]],
 ['paired_steps','二列の踏み石',[[4,0,.2,2,4.8],[6.8,0,.4,2,4.8],[9.6,0,.6,2,4.8]]],
 ['long_short_steps','長短の飛び石',[[4,0,.3,2,3],[7,0,.6,3,2],[10.2,0,.9,1.8,3]]],
 ['high_low_steps','高低交互の足場',[[4,0,.65,2.4,3],[7,0,0,2.4,3],[10,0,.65,2.4,3]]],
 ['fan_steps','広がる扇の足場',[[4,0,.2,2,1.5],[6.8,0,.4,2.4,2.5],[9.8,0,.6,2.8,4.2]]],
 ['pinch_steps','すぼまる足場',[[4,0,.3,2.4,4.4],[7,0,.6,2.4,3],[10,0,.9,2.4,1.4]]],
 ['stagger_wall','城壁の歯の足場',[[3.6,0,.3,1.6,3],[6,0,.6,1.6,3],[8.4,0,.9,1.6,3],[10.8,0,1.2,1.6,3]]],
 ['crescent_steps','三日月の踏み石',[[3.8,.7,.2,2.1,3.4],[6.5,1.5,.4,2.1,3.4],[9.3,.7,.6,2.1,3.4]]],
 ['diamond_steps','ひし形の足場',[[4,0,.2,2.5,2.5],[7,0,.4,3,4.6],[10,0,.6,2.5,2.5]]],
 ['stair_landing','踊り場付きの飛び石',[[3.5,0,.4,1.8,2.8],[5.8,0,.8,1.8,2.8],[8.3,0,.8,2.4,5],[10.8,0,1.2,1.8,2.8]]],
];
for(const [id,name,steps]of stones){const rise=steps.at(-1)[2];FINAL_MODULES[id]=def(name,[],14,rise,2,(k,{theme:t})=>{ends(k,t,14,rise);for(const [x,z,h,w,d]of steps)slab(k,t,x-w/2,x+w/2,h,d,z);});}

const powers=[
 ['water_current','水流の通路',['水流','流れる水'],[1.5,0],3.8],
 ['upstream','逆流する水路',['水流に逆ら','逆流'],[-1.5,0],3.8],
 ['crosswind','交互の横風',['交互の横風'],[0,1.2],4.8],
 ['tailwind','追い風の道',['追い風'],[1.8,0],3.4],
 ['headwind','向かい風の道',['向かい風'],[-1.8,0],3.4],
 ['crossbelt','横向きコンベア',['横向きコンベア'],[0,-1.2],4.8],
 ['splitbelt','左右に流れるベルト',['左右に流れるベルト'],[0,1.5],5.8],
 ['returnbelt','折り返すベルト',['折り返すベルト'],[-1.1,0],4.4],
];
for(const [id,name,words,push,width]of powers)FINAL_MODULES[id]=def(name,words,14,0,2,(k,{theme:t})=>{ends(k,t,14);for(let i=0;i<3;i++){const x=4+i*3.2,a=i%2&&['crosswind','splitbelt','returnbelt'].includes(id)?push.map(v=>-v):push;k.box([x,-.2,0],[3.3,.4,width],t.water||t.path);k.collider([x,-.2,0],[3.3,.4,width],true,{push:a,tag:id});for(const z of [-width/2-.1,width/2+.1])rail(k,t,x-1.65,x+1.65,z);for(let j=0;j<3;j++)k.box([x-1+j,.03,0],[.1,.05,width-.4],t.trim);} });

const moving=[
 ['zipline','ジップライン',['ジップライン'], 'ride',0],
 ['shuttle','空中シャトル',['空中シャトル'],'ride',.25],
 ['long_lift','貨物リフト',['貨物リフト'],'lift',3],
 ['stepped_lift','二段リフト',['二段リフト'],'lift',2],
 ['rotating_floor','回る床',['回る床','回転床'],'spin',0],
 ['turning_cross','回転十字床',['回転十字床'],'spin',1],
 ['falling_floor','落ちる床',['落ちる床','崩れる床'],'collapse',0],
 ['domino_floor','ドミノ床',['ドミノ床'],'collapse',1],
 ['timed_steps','順に現れる足場',['順に現れる足場'],'blink',0],
 ['alternating_deck','交互に消える床',['交互に消える床'],'blink',1],
 ['swing_gate','横振りの障害物',['横振り','回転する障害物'],'hazard',0],
 ['overhead_sweep','頭上の回転羽根',['頭上の回転羽根'],'hazard',1],
 ['spring_island','跳ねる島',['跳ねる島'],'spring',0],
 ['spring_stairs','バネの階段',['バネの階段'],'spring',1],
];
for(const [id,name,words,type,variant]of moving){const rise=type==='lift'?(id==='stepped_lift'?4.8:variant):type==='spring'?2:0;
 FINAL_MODULES[id]=def(name,words,14,rise,3,(k,{theme:t})=>{
  ends(k,t,14,rise);
  if(type==='ride'){
   const a=k.anim({type:'slide',dir:[1,0,0],amp:6.4,period:6,phase:variant,center:[4,0,0]});
   k.box([4,-.2,0],[3,.4,3],t.accent[0],{a});k.collider([4,-.2,0],[3,.4,3],true,{a,tag:id});
   for(const z of [-1,1])k.box([7.2,3,z],[9,.08,.08],t.metal);
   if(id==='zipline')k.box([4,1.5,0],[.12,3,.12],t.metal,{a});
  }else if(type==='lift'){
   if(id==='stepped_lift'){
    for(const [x,y,phase]of [[4,0,0],[9,2.4,.3]]){const a=k.anim({type:'lift',amp:2.4,period:7,phase,center:[x,y,0]});k.box([x,y-.2,0],[2.8,.4,3],t.accent[0],{a});k.collider([x,y-.2,0],[2.8,.4,3],true,{a,tag:id});}
    slab(k,t,5.4,8.2,2.4,3);slab(k,t,11.5,14,4.8,4);return;
   }
   slab(k,t,0,4,0,4);const a=k.anim({type:'lift',amp:rise,period:7,center:[6,0,0]});k.box([6,-.2,0],[4,.4,3],t.accent[0],{a});k.collider([6,-.2,0],[4,.4,3],true,{a,tag:id});slab(k,t,8,14,rise,4);
   for(const z of [-1.8,1.8])k.box([6,rise/2,z],[.2,rise+1,.2],t.metal);
  }else if(type==='spin'){
   slab(k,t,2.5,14,0,5.6);const a=k.anim({type:'spin',axis:'y',speed:.55,center:[7,0,0]});
   for(let j=0;j<(variant?2:1);j++){const ry=j*Math.PI/2;k.box([7,.1,0],[7,.2,variant?1.5:4],t.accent[0],{a,ry});k.collider([7,.1,0],[7,.2,variant?1.5:4],true,{a,ry,tag:id});}
  }else if(type==='collapse'||type==='blink'){
   for(let j=0;j<3;j++){const x=4+j*3.1,a=k.anim(type==='collapse'?{type:'collapse',contactId:k.world([x,0,0]).join(','),delay:variant?.9:1.25,recover:4,center:[x,0,0]}:{type:'blink',period:6,on:.78,phase:variant?j*.06:0,center:[x,0,0]});k.box([x,-.2,0],[2.5,.4,3],t.accent[j%t.accent.length],{a});k.collider([x,-.2,0],[2.5,.4,3],true,{a,tag:id});}
  }else if(type==='hazard'){
   slab(k,t,0,14,0,6);for(const x of [5,10]){const a=k.anim({type:'spin',axis:'y',speed:.8,center:[x,0,0]});k.box([x,variant?2.5:.45,0],[4,.35,.35],t.accent[0],{a});k.collider([x,variant?2.5:.45,0],[4,.35,.35],false,{a,hazard:true,tag:id});}
  }else if(type==='spring'){
   slab(k,t,0,6,0,4);k.box([4,.1,0],[2,.2,3],t.accent[0]);k.collider([4,.1,0],[2,.2,3],true,{spring:14,tag:id});slab(k,t,7,14,2,variant?3:5);
  }
 });
}
// AI may return a known ID or a plain, localized name. Ambiguous fragments
// never become arbitrary module IDs.
export function resolveCourseModule(value,modules){
 if(typeof value!=='string')return null;
 if(Object.hasOwn(modules,value))return value;
 const exact=Object.entries(modules).find(([,m])=>m.name===value||m.words.includes(value));
 return exact?.[0]||null;
}
