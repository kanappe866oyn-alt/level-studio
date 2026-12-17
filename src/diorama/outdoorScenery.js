// Landscape silhouettes stand beyond the playable rim, like the existing
// mountain/sky backdrops. They have no floors, destinations or invisible walls.
// All playable places still belong to the checked map and its districts.
export function outdoorMotif(k,id,t){
 const rock=t.rock[0],leaf=t.foliage[0],wood=t.wood,metal=t.metal;
 const box=(p,s,c=rock,o)=>k.box(p,s,c,o),part=(g,p,s,c=rock,o)=>k.part(g,p,s,c,o);
 const repeat=(n,fn)=>{for(let i=0;i<n;i++)fn(i);};
 const trunk=(x,z,h=6,w=.5)=>{part('cyl',[x,h/2,z],[w,h,w],wood);};
 const arch=(x,z,h=5,w=5,c=rock)=>{box([x-w/2,h/2,z],[.7,h,.9],c);box([x+w/2,h/2,z],[.7,h,.9],c);part('arch',[x,h-.2,z],[w+1,2,1],c);};
 if(id==='reeds')repeat(13,i=>{const x=(i%5-2)*.9,z=Math.floor(i/5)*.9;box([x,1.2,z],[.09,2.4,.09],leaf,{rz:(i%3-1)*.15});part('cyl',[x,2.2,z],[.22,.7,.22],wood);});
 else if(id==='stumps')repeat(4,i=>{part('cyl',[(i%2-1)*3,1,Math.floor(i/2)*3],[1.6,2,1.6],wood);repeat(4,j=>box([(i%2-1)*3+Math.cos(j*1.57),.4,Math.floor(i/2)*3+Math.sin(j*1.57)],[.6,.6,2],wood,{ry:j*1.57}));});
 else if(id==='boardwalk')repeat(9,i=>{box([0,.4,i*.65-2.5],[5,.18,.5],wood);for(const x of [-2,2])box([x,-.4,i*.65-2.5],[.25,1.6,.25],wood);});
 else if(id==='roots'||id==='invertedroots'){const inv=id==='invertedroots';part('cyl',[0,inv?7:4,0],[2.3,8,2.3],wood);repeat(6,i=>{const a=i*Math.PI/3;box([Math.sin(a)*1.5,inv?10:1.3,Math.cos(a)*1.5],[.7,4,.7],wood,{rz:Math.cos(a)*.7,rx:Math.sin(a)*.7});});}
 else if(['palms','cypresses','pines','birches','blossoms','bareorchard','redwoods','acacias','baobabs'].includes(id))repeat(id==='redwoods'?2:4,i=>{
  const x=(i%2-.5)*3,z=Math.floor(i/2)*3,h=id==='redwoods'?10:id==='baobabs'?6:5;
  trunk(x,z,h,id==='baobabs'?2:id==='redwoods'?1.5:id==='birches'?.35:.5);
  if(id==='bareorchard'||id==='birches')repeat(4,j=>box([x+(j%2?1:-1)*.7,h-1+j*.2,z],[.18,2,.18],id==='birches'?'#e4e4d7':wood,{rz:j%2?.7:-.7}));
  if(id==='birches')repeat(5,j=>box([x+.18,1+j*.65,z],[.08,.15,.32],'#4c5355'));
  if(id==='pines'||id==='cypresses')repeat(3,j=>part('cone',[x,h-2+j,z],[id==='pines'?3.5-j*.7:1.4,3,id==='pines'?3.5-j*.7:1.4],leaf));
  else if(id==='palms')repeat(6,j=>box([x+Math.sin(j)*1.3,h,z+Math.cos(j)*1.3],[.7,.16,3.2],leaf,{ry:j}));
  else if(id!=='bareorchard')part('sphere',[x,h,z],[id==='acacias'?5:3,id==='acacias'?1:2.7,3],id==='blossoms'?t.flowers[0]:leaf);
 });
 else if(id==='canopy'){repeat(3,i=>{trunk((i-1)*3,0,7,1);part('sphere',[(i-1)*3,7.5,0],[6,3,6],leaf);});}
 else if(id==='deadtrees')repeat(4,i=>{const x=(i-1.5)*2;trunk(x,i%2,4,.4);box([x+.6,3,i%2],[.18,2.3,.18],wood,{rz:.7});box([x-.5,2.5,i%2],[.18,1.8,.18],wood,{rz:-.8});});
 else if(id==='flowers'||id==='sunflowers')repeat(id==='sunflowers'?12:18,i=>{const x=(i%6-2.5)*.7,z=Math.floor(i/6)*.9,h=id==='sunflowers'?2:.6;box([x,h/2,z],[.07,h,.07],leaf);part('sphere',[x,h,z],[id==='sunflowers'?.65:.5,.25,.5],t.flowers[i%t.flowers.length]);if(id==='sunflowers')part('cyl',[x,h+.03,z],[.22,.25,.22],wood);});
 else if(id==='hedgerows')repeat(4,i=>box([0,.65,(i-1.5)*1.5],[7,1.3,.8],leaf));
 else if(id==='mossmounds')repeat(7,i=>part('sphere',[(i%3-1)*2.2,.3,Math.floor(i/3)*2],[3,1.3,2.5],leaf));
 else if(id==='bamboos')repeat(7,i=>{box([(i%3-1)*1.2,3,Math.floor(i/3)],[.25,6,.25],leaf);repeat(5,j=>box([(i%3-1)*1.2,1+j,Math.floor(i/3)],[.4,.1,.4],wood));});
 else if(id==='boulders'||id==='mesas'||id==='peaks')repeat(4,i=>part(id==='boulders'?'rock':id==='peaks'?'cone':'hex',[(i%2-.5)*4,id==='boulders'?1:3,Math.floor(i/2)*3],[3,id==='boulders'?2:6,3],t.rock[i%t.rock.length]));
 else if(id==='basalt')repeat(9,i=>part('hex',[(i%3-1)*1.4,1.5+(i%4)*.6,Math.floor(i/3)*1.4],[1.4,3+(i%4)*1.2,1.4],t.rock[i%t.rock.length]));
 else if(id==='glaciers')repeat(5,i=>part('wedge',[(i-2)*1.8,2.5+(i%2),0],[2.3,5+(i%2)*2,5],'#b4dce2',{ry:Math.PI}));
 else if(id==='icebergs')repeat(4,i=>part('rock',[(i%2-.5)*3,1.2,Math.floor(i/2)*3],[3,3+i,3],'#c2e4ef'));
 else if(id==='icicles')repeat(8,i=>part('cone',[(i%4-1.5)*1.4,2.5,Math.floor(i/4)*2],[.8,5+(i%3),.8],'#b2e6ef',{rz:Math.PI}));
 else if(id==='ashcones'||id==='dunes')repeat(4,i=>part(id==='dunes'?'sphere':'cone',[(i%2-.5)*4,id==='dunes'?0:2,Math.floor(i/2)*3],[6,id==='dunes'?2:4,4],t.ground));
 else if(id==='mudbanks')repeat(3,i=>box([i*1.3, .25+i*.4,0],[6-i, .5,5-i],t.ground));
 else if(id==='terraces'||id==='quarries')repeat(4,i=>box([i*.7,i*.6,0],[7-i*1.2,.7,6-i],id==='terraces'?(i%2?leaf:rock):rock));
 else if(id==='craters'){part('torus',[0,0,0],[7,1.8,7],rock,{rx:Math.PI/2});part('sphere',[0,-.7,0],[5,.7,5],t.ground);}
 else if(id==='tidepools'||id==='lotuses'||id==='giantlotuses'){repeat(id==='giantlotuses'?3:6,i=>{const x=(i%3-1)*2.5,z=Math.floor(i/3)*2.5;part('cyl',[x,-.2,z],[2.8,.2,2.8],t.water);if(id!=='tidepools'){part('cyl',[x,.05,z],[id==='giantlotuses'?3.5:1.4,.12,id==='giantlotuses'?3.5:1.4],leaf);part('sphere',[x+.3,.25,z],[.6,.4,.6],t.flowers[0]);}});}
 else if(id==='geysers'){repeat(3,i=>{part('torus',[(i-1)*3,0,0],[2,.5,2],rock,{rx:Math.PI/2});repeat(4,j=>part('sphere',[(i-1)*3,j*1.4,0],[.7+j*.35,1.5,.7+j*.35],t.foam,{m:'glass'}));});}
 else if(id==='corals')repeat(7,i=>{const x=(i%4-1.5)*1.3,z=Math.floor(i/4)*2;part('cyl',[x,1,z],[.3,2,.3],t.accent[i%t.accent.length]);for(const side of [-1,1])part('cyl',[x+side*.4,1.5,z],[.25,1.5,.25],t.accent[i%t.accent.length],{rz:side*.6});});
 else if(id==='crystals'||id==='glassshards')repeat(6,i=>part(id==='crystals'?'hex':'wedge',[(i%3-1)*1.7,2+i%2,Math.floor(i/3)*2],[1,4+i%2,1.3],t.glow,{rz:(i%3-1)*.22,m:id==='glassshards'?'glass':undefined}));
 else if(id==='mushrooms')repeat(5,i=>{part('cyl',[(i%3-1)*2,1,Math.floor(i/3)*2],[.5,2,.5],wood);part('dome',[(i%3-1)*2,2,Math.floor(i/3)*2],[2.5,1.3,2.5],t.accent[i%t.accent.length]);});
 else if(id==='ribs')repeat(5,i=>{const z=(i-2)*1.6;for(const side of [-1,1])box([side*1.5,2,z],[.45,4,.45],t.foam,{rz:side*.35});part('arch',[0,3.5,z],[3.6,2,.5],t.foam);});
 else if(id==='honeycombs')repeat(7,i=>{const a=i*Math.PI/3;part('hex',[Math.sin(a)*2,3+Math.cos(a)*2,0],[2.2,2.2,.8],t.wood,{rx:Math.PI/2});part('hex',[Math.sin(a)*2,3+Math.cos(a)*2,-.5],[1.5,1.5,.3],t.ground,{rx:Math.PI/2});});
 else if(id==='rockarches'||id==='brokenarches'||id==='arcades'||id==='aqueducts'||id==='viaducts'){repeat(id==='rockarches'?2:3,i=>{arch((i-1)*4,0,id==='aqueducts'?6:4,3,id==='rockarches'?rock:t.wall[0]);if(id==='aqueducts'||id==='viaducts')box([(i-1)*4,7,0],[4.2,.6,2],rock);if(id==='brokenarches'&&i===1)part('rock',[(i-1)*4,.6,1],[2,1.2,2],rock);});}
 else if(id==='stelae'||id==='obelisks')repeat(4,i=>{box([(i-1.5)*2,2.5,0],[.8,5,.8],rock);if(id==='obelisks')part('pyr',[(i-1.5)*2,5.5,0],[.8,1,.8],rock);else box([(i-1.5)*2,3.5,-.42],[.5,.6,.08],t.accent[0]);});
 else if(id==='theatres'){repeat(5,i=>{const a=(i-2)*.45;repeat(3,j=>box([Math.sin(a)*(3+j),j*.6,Math.cos(a)*(3+j)],[2,.6,1],rock,{ry:a}));});}
 else if(id==='tents'||id==='thatch'||id==='rainroofs'){repeat(3,i=>{const x=(i-1)*3.5;for(const s of [-1,1])box([x+s*1.3,1.5,0],[.15,3,.15],wood);part(id==='tents'?'pyr':'gable',[x,2.8,0],[3.3,id==='rainroofs'?.9:2,3],id==='thatch'?wood:t.roof[0]);});}
 else if(id==='yurts'){repeat(3,i=>{part('cyl',[(i-1)*4,1,0],[3,2,3],t.wall[0]);part('cone',[(i-1)*4,2.5,0],[3.5,1.2,3.5],t.roof[0]);box([(i-1)*4,1,1.5],[.8,1.8,.1],wood);});}
 else if(id==='timberframes'||id==='fishracks'){repeat(3,i=>{const x=(i-1)*3;for(const s of [-1,1])box([x+s,2,0],[.2,4,.2],wood);box([x,4,0],[2.3,.2,.2],wood);if(id==='fishracks')repeat(5,j=>part('sphere',[x+(j-2)*.35,2.6,0],[.15,1.3,.2],metal));else for(const s of [-1,1])box([x,2,0],[.16,4.5,.16],wood,{rz:s*.45});});}
 else if(id==='domes'){repeat(3,i=>{box([(i-1)*3.5,1.5,0],[3,3,3],t.wall[0]);part('dome',[(i-1)*3.5,3,0],[3.5,2,3.5],t.roof[0]);});}
 else if(id==='battlements'){box([0,2,0],[8,4,1],rock);repeat(5,i=>box([(i-2)*1.8,4.5,0],[.9,1,1.2],rock));}
 else if(id==='breakwaters')repeat(6,i=>part('hex',[(i-2.5)*1.4,0,0],[2,2.5,2],rock,{rz:(i%2?1:-1)*.5}));
 else if(id==='waterwheels'||id==='windmills'||id==='turbines'){repeat(id==='waterwheels'?2:3,i=>{const x=(i-1)*4,h=id==='turbines'?8:4;box([x,h/2,0],[id==='turbines'?.35:1,h,.6],wood);if(id==='waterwheels')part('torus',[x,h/2,.5],[4,4,.5],wood);repeat(id==='turbines'?3:4,j=>{const a=j*Math.PI*2/(id==='turbines'?3:4);box([x+Math.sin(a)*1.3,h+Math.cos(a)*1.3,.5],[.35,3,.18],id==='turbines'?t.foam:wood,{rz:-a});});});}
 else if(id==='masts'||id==='antennas'||id==='lightningrods'){repeat(3,i=>{const x=(i-1)*3;box([x,3,0],[.2,6+i,.2],metal);if(id==='antennas'){part('dome',[x,6,0],[2,1,2],metal,{rz:1});box([x,5,0],[2,.12,.12],metal);}else if(id==='masts')box([x,4,0],[2.5,.1,.1],wood);else repeat(3,j=>part('torus',[x,4+j*.5,0],[.8,.8,.12],t.glow,{rx:Math.PI/2}));});}
 else if(id==='solar'||id==='reflectors')repeat(6,i=>{const x=(i%3-1)*2.2,z=Math.floor(i/3)*2.5;box([x,1,z],[.2,2,.2],metal);box([x,2,z],[2,.12,2],id==='solar'?'#3e668a':t.foam,{rx:id==='solar'?.4:.9,m:id==='reflectors'?'glass':undefined});if(id==='solar')repeat(3,j=>box([x+(j-1)*.55,2.1,z],[.03,.05,1.9],t.foam,{rx:.4}));});
 else if(id==='gantries'||id==='derricks'){repeat(2,i=>{const x=(i-.5)*5;for(const s of [-1,1])box([x+s*1.8,3,0],[.3,6,.3],metal);repeat(4,j=>box([x,1+j*1.5,0],[4,.2,.2],metal));if(id==='derricks')for(const s of [-1,1])box([x,3,0],[.18,7,.18],metal,{rz:s*.55});else box([x+1,6.5,0],[5,.3,.4],metal);});}
 else if(id==='tanks'||id==='chimneys'){repeat(3,i=>{part('cyl',[(i-1)*3,2.5,0],[id==='tanks'?2.5:1,5,id==='tanks'?2.5:1],metal);if(id==='chimneys')part('torus',[(i-1)*3,5,0],[1.3,.4,1.3],rock,{rx:Math.PI/2});});}
 else if(id==='pipes')repeat(4,i=>{part('cyl',[(i-1.5)*1.5,1,0],[.5,7,.5],metal,{rx:Math.PI/2});part('torus',[(i-1.5)*1.5,1,3],[.8,.8,.2],metal);});
 else if(id==='rockets'){repeat(2,i=>{const x=(i-.5)*4;part('cyl',[x,3,0],[1,6,1],t.foam);part('cone',[x,6.6,0],[1,1.4,1],t.accent[0]);for(const s of [-1,1])part('wedge',[x+s*.7,.7,0],[.8,2,.3],t.accent[0]);});}
 else if(id==='airships'){part('sphere',[0,7,0],[9,3,3],t.wall[0]);box([0,4.8,0],[3,1.5,1.3],wood);for(const s of [-1,1])box([s*1.2,5.9,0],[.12,2,.12],metal);part('wedge',[-4,7,0],[2,2,.3],t.accent[0]);}
 else if(id==='neons'){repeat(4,i=>{box([(i-1.5)*2,2.5,0],[.2,5,.2],metal);box([(i-1.5)*2,4.5,0],[1.3,2,.15],t.accent[i%t.accent.length],{m:'glow'});repeat(i+1,j=>box([(i-1.5)*2,4+j*.3,-.1],[.9,.08,.1],t.glow,{m:'glow'}));});}
 else if(id==='clouds')repeat(4,i=>part('sphere',[(i-1.5)*2,4+(i%2),0],[4,2,3],t.foam,{m:'glass'}));
 else if(id==='auroras')repeat(7,i=>box([(i-3)*1.3,7+Math.sin(i)*1.2,0],[1.4,5,.12],i%2?t.glow:t.water,{m:'glass',rz:.12}));
 else if(id==='wrecks'){part('wedge',[0,.5,0],[7,2,3],wood,{rz:.18});repeat(5,i=>box([(i-2)*1.3,1,0],[.15,2,3],wood,{rz:.2}));box([0,3,0],[.2,6,.2],wood,{rz:.3});}
 else throw new Error(`Unknown outdoor motif: ${id}`);
}

export function dressOutdoor(stage,plan){
 const {theme}=stage;if(!theme.outdoor||!theme.motifs?.length||!plan.map)return;
 const m=plan.map,halfW=m.W,halfD=m.D;
 stage.piece(`${theme.name}の背景の地面`,'backdrop',k=>{
  // Support the scenery visually at the same zero level as its roots and
  // buildings. This strip is beyond the playable rim, like other backdrops.
  k.box([0,-1.2,-halfD-5],[Math.min(halfW*2,72),2.4,10],theme.ground);
  k.box([0,-2.5,-halfD-5],[Math.min(halfW*2,72),.3,10],theme.rock[0]);
 },{label:`${theme.name}の背景の地面`});
 // Map cells are 2m. Keep the silhouettes entirely outside the standing map;
 // no collisionless scenic tree can hide an actual playable destination.
 theme.motifs.forEach((motif,i)=>{
  const x=(i-1)*Math.min(halfW*.48,24),z=-halfD-6;
  stage.piece(`${theme.name}・${motif}`,'backdrop',k=>{
   k.tags.add(`outdoor:${theme.id}`);k.tags.add(`landscape:${motif}`);
   k.at(x,0,z,0,kk=>outdoorMotif(kk,motif,theme));
  },{label:`${theme.name}の景観`});
 });
}
