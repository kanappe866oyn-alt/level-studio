import { UNDERWATER_WORLDS, UNDERWATER_SHAPES, underwaterWorld, underwaterShape } from '../underwaterCatalog.js';
import { createRng, hashString } from '../rng.js';
import { underwaterStory } from '../underwaterCatalog.js';
import { createStage, stageToObjects } from '../stage.js';
import { resolveTheme } from '../themes.js';
import { envOf } from './fps.js';
import { inspectUnderwaterStage } from '../../core/underwaterNavigation.js';
import { addUnderwaterBanks, underwaterScenerySite, swimDirection } from './underwaterBanks.js';

// All courses have a connected water volume and an open ascent to a real dock.
// The seabed follows the graph, rather than putting every course in one tank.
export function generateUnderwater(request, reading) {
 const started=Date.now(),seed=Number.isFinite(request.seed)?request.seed:reading.seed;
 const rng=createRng((seed^hashString(request.text||'')^Math.imul(request.vary||0,7919))>>>0);
 const hint=request.blueprint?.underwater||{};
 const forcedWorld=String(request.themeId||'').replace(/^underwater_/,''),forcedShape=String(request.layout||'').replace(/^underwater_/, '');
 const worldId=(UNDERWATER_WORLDS[forcedWorld]&&forcedWorld)||underwaterWorld(request.text)||hint.world||rng.pick(Object.keys(UNDERWATER_WORLDS));
 const shapeId=(UNDERWATER_SHAPES[forcedShape]&&forcedShape)||underwaterShape(request.text)||hint.shape||rng.pick(Object.keys(UNDERWATER_SHAPES));
 const world=UNDERWATER_WORLDS[worldId]||UNDERWATER_WORLDS.coral, shape=UNDERWATER_SHAPES[shapeId]||UNDERWATER_SHAPES.voyage;
 const theme=resolveTheme(`underwater_${worldId}`,reading.mood),stage=createStage(theme,rng,{seed,mode:'athletic'});
 const axis=()=>{const a=[0];for(let i=1;i<7;i++)a.push(a.at(-1)+rng.range(9,21));return i=>i<0?-a[-i]:a[i];};
 const sx=axis(),sz=axis(),mirror=rng.chance(.5)?-1:1,turn=rng.int(0,3)*Math.PI/2;
 const transform=([x,y,z])=>[+(mirror*x*Math.cos(turn)-z*Math.sin(turn)).toFixed(3),+y.toFixed(3),+(mirror*x*Math.sin(turn)+z*Math.cos(turn)).toFixed(3)];
 const heights=shape.heights||shape.points.map((_,i)=>i%3===1?rng.range(5,10):rng.range(2,4));
 const route=shape.points.map(([x,z],i)=>transform([sx(x),heights[i],sz(z)]));
 const branch=shape.branch?.map(([x,z],i)=>transform([sx(x),i===0?heights[1]:i===3?heights[4]:5,sz(z)]));
 const paths=[route,...(branch?[branch]:[])],width=7,surface=18;
 const segments=paths.flatMap(path=>path.slice(1).map((b,i)=>({a:path[i],b})));
 const boxes=segments.map(({a,b})=>({p:[(a[0]+b[0])/2,9,(a[2]+b[2])/2],s:[Math.abs(b[0]-a[0])+width,18,Math.abs(b[2]-a[2])+width]}));
 stage.piece('澄んだ潜る水と海底','terrain',k=>{
  k.tags.add('dive');
  for(const {p,s}of boxes){
   k.floor([p[0],-.3,p[2]],[s[0],.6,s[2]],world.bed);
   k.box([p[0],surface,p[2]],[s[0],.04,s[2]],'#399ed4',{m:'water',waterKind:'dive'}).liquidType='water';
   k.hazard(p,s,{waterKind:'dive',liquidType:'water',surfaceOffset:9,bottomY:0});
  }
 },{env:{...envOf(theme,'athletic'),underwater:true}});
 // A supported dock at the start is always available; it is outside the course.
 const start=route[0],dock=[start[0]-5.8,18.2,start[2]];
 stage.piece('水面へ戻れる桟橋','terrain',k=>{
  k.floor([dock[0],17.8,dock[2]],[5,.8,5],world.bed);
  k.box([dock[0],18.25,dock[2]],[1.5,.06,1.5],'#ffd782',{m:'glow'});
  // Only the east edge faces water guaranteed by the start basin. Other
  // edges must not let a swimmer leave the dock into the empty map.
  k.solid([dock[0]-2.5,19.4,dock[2]],[.2,2.4,5.2],world.bed);
  for(const z of [-2.5,2.5])k.solid([dock[0],19.4,dock[2]+z],[5.2,2.4,.2],world.bed);
 });
 const rings=[];
 for(const [i,{a,b}]of segments.entries()){
  const p=a.map((v,j)=>(v+b[j])/2),angle=-Math.atan2(b[2]-a[2],b[0]-a[0]);rings.push(p);
  stage.piece(`泳ぐ輪と道しるべ${i+1}`,'detail',k=>{
   k.at(...p,angle,kk=>{
    kk.part('torus',[0,1,0],[2.5,2.5,.12],world.accent,{ry:Math.PI/2,m:'glow',seg:16});
    kk.collider([0,0,0],[1.3,2,2.5],false,{swimRing:true});
    // The current opposes progress, and the bubble column is a real updraft.
    if(i%3===1)kk.collider([0,1,0],[3,3,3],false,{swimPush:[-.22,0,0],tag:'water_current'});
    if(i%4===2)kk.collider([0,1,0],[2,4,2],false,{swimPush:[0,.45,0],tag:'water_bubbles'});
    // Short ceilings fit the local height, leaving ample room on both sides.
    if(['ship','cave','roots','ice'].includes(world.style)&&i%2===0)kk.floor([0,16-p[1],0],[3,.5,5.8],world.bed);
    if(world.style==='ship'){
     // A real hull around the swim lane, with open junctions between cabins.
     // Keep both side passages and every turn wide enough for the same body.
     const length=Math.max(2,Math.hypot(b[0]-a[0],b[2]-a[2])-7);
     for(const z of [-3.8,3.8]){
      const count=Math.ceil(length/2),unit=length/count;
      for(let j=0;j<count;j++){
       const x=-length/2+unit*(j+.5),at=kk.world([x,8-p[1],z]);
       // Crossing legs get real doorways in the hull, rather than a wall
       // through another route. Apply this to all seeds and all templates.
       if(segments.some(({a,b})=>distanceToSegment(at,a,b)<unit/2+1.5))continue;
       kk.solid([x,8-p[1],z],[unit+.01,16,.4],world.bed);
      }
      kk.box([0,12-p[1],z],[length,.18,.6],world.accent);
      kk.part('torus',[0,7-p[1],z],[1.1,1.1,.13],world.accent,{m:'glow'});
     }
     kk.floor([0,16-p[1],0],[length,.5,7],world.bed);
    }
    kk.box([0,-p[1]+.04,0],[2,.05,.22],world.accent,{m:'glow'});
   });
  });
 }
 for(const [i,p]of route.entries()){
  const a=route[Math.max(0,i-1)],b=route[Math.min(route.length-1,i+1)],site=underwaterScenerySite(p,a,b,segments,route);
  const [ux,uz]=swimDirection(a,b);
  stage.piece(`${world.name}の景物${i+1}`,'landmark',k=>{
   k.tags.add(`underwater:${worldId}`);
   // Keep scenery alongside the swim line. All families use different shapes,
   // silhouettes and amounts, not only different colours.
   if(site)k.at(...site.p,site.angle,kk=>motif(kk,world,i,rng));
   for(const part of k.parts)part.underwaterWorld=worldId;
   // These ornaments are outside the water. They must not become a false
   // bank that lets a swimmer walk off the map.
   k.colliders=[];
   if(i%2===0){
    if(site)kkLight(k,[site.p[0],9,site.p[2]],world.accent);
    const fish=[p[0]-uz*2.2,p[1]+2.5,p[2]+ux*2.2];
    const a=k.anim({type:'slide',dir:[ux,0,uz],amp:1.7,period:5+i,phase:i/9,center:fish});
    k.part(world.style==='jelly'?'dome':'sphere',fish,world.style==='jelly'?[.8,.5,.8]:[.8,.25,.3],world.accent,{a,ry:-Math.atan2(uz,ux),shadow:false,m:'glow'});
    if(world.style!=='jelly')k.part('cone',[fish[0]-.5*ux,fish[1],fish[2]-.5*uz],[.35,.4,.12],world.accent,{a,ry:-Math.atan2(uz,ux),rz:Math.PI/2,shadow:false});
   }
  });
 }
 stage.piece('上へ流れる泡','detail',k=>{
  for(let i=0;i<9;i++){
   const p=route[i%route.length],base=[p[0]+1.5,.4,p[2]+1.5];
   const a=k.anim({type:'slide',dir:[0,1,0],amp:14,period:7,phase:i/9,loop:true,center:base});
   k.part('sphere',base,[.12,.12,.12],'#caf1ff',{a,m:'glow',shadow:false});
  }
 });
 stage.piece('水中のスタートとゴール','detail',k=>{
  k.marker('spawn',start,'水中のスタート');
  route.slice(1,-1).forEach((p,i)=>k.marker('checkpoint',p,`水中の道しるべ${i+1}`));
  const goal=route.at(-1);k.marker('goal',goal,'水中のゴール');
  for(const off of [-1.5,1.5])k.cyl([goal[0]+off,goal[1]+2,goal[2]],[.18,4,.18],'#ffe9a3',{m:'glow'});
  k.box([goal[0],goal[1]+4,goal[2]],[3.2,.2,.2],'#ffe9a3',{m:'glow'});
 });
 addUnderwaterBanks(stage,{world,worldId,segments,boxes,route});
 const title=`${world.name}・${shape.name}`,stageId=`uw${hashString(`${seed}|${request.text}|${request.vary||0}`).toString(36)}`;
 const objects=stageToObjects(stage,{stageId,title});
 for(const o of objects)if(['spawn','checkpoint','goal'].includes(o.role)){
  o.pos[1]-=.1;o.diorama.swimTarget=true;
 }
 const underwater={world:worldId,shape:shapeId,paths,boxes,route,rings,surface,dock,escape:[[start[0],17.05,start[2]],[dock[0],18.2,dock[2]]]};
 // Saved pieces retain the route too, for Node tools and imported projects.
 objects.find(o=>o.diorama?.hazards?.length).diorama.underwater=underwater;
 const plan={mode:'athletic',underwater,anchors:{spawn:start,goal:route.at(-1)},districts:route.map((p,i)=>({id:`swim${i}`,name:`水中${i+1}`,p})),course:{shape:`underwater_${shapeId}`,modules:['dive'],world:worldId},grid:''};
 const checked=inspectUnderwaterStage(objects,plan,{audit:false});
 const checks=[{id:'dive',ok:checked.ok,label:'水中を泳いで全区間とゴールへ進める',detail:`${checked.routes.filter(r=>r.ok).length}/${checked.routes.length}経路、桟橋への脱出${checked.exit.ok?'成功':'失敗'}`}];
 const xs=route.map(p=>p[0]),zs=route.map(p=>p[2]),cx=(Math.min(...xs)+Math.max(...xs))/2,cz=(Math.min(...zs)+Math.max(...zs))/2;
 const report={title,mode:'athletic',modeLabel:'アスレチック',layout:`underwater_${shapeId}`,layoutName:shape.name,themeId:`underwater_${worldId}`,themeName:world.name,mood:reading.mood,seed,underwater:{world:worldId,shape:shapeId},course:plan.course,
  checks,metrics:{pathLength:Math.round(segments.reduce((n,{a,b})=>n+Math.hypot(...a.map((v,j)=>v-b[j])),0))},story:underwaterStory(worldId,shapeId),
  reading:reading.reading,aiReading:request.blueprint?{concept:request.blueprint.concept||'',title:request.blueprint.title||'',layout:shape.name,modules:['dive']}:null,
  build:{kind:'type',why:request.blueprint?'ai':'words'},districts:plan.districts.map(d=>d.name),repairs:[],redesigns:0,map:'',mirrored:mirror<0,pieceCount:stage.pieces.length,partCount:objects.reduce((n,o)=>n+(o.diorama?.parts?.length||0),0),ms:Date.now()-started,
  camera:{position:[cx-45,52,cz+55],target:[cx,5,cz]},playStart:start,playLookAt:[route[1][0],route[1][1]+1.65,route[1][2]],timings:{build:Date.now()-started},tuning:{asked:{},applied:{},limits:[]}};
 return {objects,plan,report};
}

function kkLight(k,p,color){ k.cyl(p,[.13,15,.13],color,{m:'glow',shadow:false}); }
function distanceToSegment(p,a,b){const dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[2]-a[2])*dz)/(dx*dx+dz*dz||1)));return Math.hypot(p[0]-a[0]-t*dx,p[2]-a[2]-t*dz);}
function motif(k,w,i,rng){
 const c=w.accent,b=w.bed,h=3+rng.range(0,3);
 switch(w.style){
 case 'coral': for(let j=0;j<5;j++){k.cyl([(j-2)*.25,1+j*.25,0],[.13,2+j*.4,.13],c,{rz:(j-2)*.3});k.part('sphere',[(j-2)*.4,2+j*.45,0],[.55,.5,.5],j%2?'#ecb77d':c);}break;
 case 'ship': k.floor([0,.3,0],[2,.6,4],b);for(const x of [-1,1])k.solid([x,2,0],[.2,4,4],b);k.box([0,4,0],[2,.2,4],c);k.cyl([0,6,0],[.14,4,.14],b);break;
 case 'cave': k.part('rock',[0,2,0],[3,4,3],b);k.part('cone',[.5,5,0],[1,4,1],c);break;
 case 'ruins': for(const x of [-1,1]){k.solid([x,2.5,0],[.65,5,.65],b);k.box([x,5.1,0],[1,.3,1],c);}k.box([0,5.4,0],[3,.4,1],b);break;
 case 'kelp': for(let j=0;j<4;j++){const a=k.anim({type:'slide',dir:[.2,0,0],amp:.4,period:5+j,phase:j/4,center:[j*.35,h/2,0]});k.box([j*.35,h/2,0],[.15,h,.5],j%2?'#3c8556':c,{a,rz:j*.06});}break;
 case 'jelly': for(let j=0;j<3;j++){k.part('dome',[j*.6,2+j,0],[.8,.5,.8],c,{m:'glow'});for(let z=0;z<3;z++)k.cyl([j*.6+(z-1)*.16,1+j,0],[.04,1.7,.04],c,{m:'glow'});}break;
 case 'ice': k.part('cone',[0,14,0],[2,6,2],c,{rz:Math.PI});k.part('rock',[0,1,0],[3,2,2],b);break;
 case 'aquarium': k.solid([0,3,1],[3,6,.35],'#789aa6');k.box([0,6,1],[3.2,.3,.6],c);for(let j=0;j<4;j++)k.part('sphere',[j*.5-1,1,0],[.4,.3,.5],c);break;
 case 'vents': for(let j=0;j<3;j++){k.cyl([j*.6,1+j*.4,0],[.55,2+j*.8,.55],b);k.cyl([j*.6,2.1+j*.8,0],[.35,.1,.35],c,{m:'glow'});}break;
 case 'forest': k.solid([0,3,0],[.7,6,.7],b);for(const side of [-1,1])k.box([side*.7,4+i%2,0],[2,.3,.4],c,{rz:side*.5});break;
 case 'roots': for(const side of [-1,1])k.part('torus',[side*.5,2,0],[2,4,.3],b);k.cyl([0,5,0],[.6,5,.6],c);break;
 case 'village': k.box([0,1,0],[2,2,2],b);k.part('gable',[0,2.5,0],[2.5,1,2.5],c);k.box([0,1.2,-1.02],[.5,.6,.05],'#96ceda');break;
 }
}

