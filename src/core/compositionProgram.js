import {worldXZ,footprintContains,surfaceTop,boxesOverlap,isUpright,getCollisionParts} from './spatialGeometry.js';
import {isExclusionNote} from './generationExclusions.js';

const number={type:'number'},string={type:'string'},vector={type:'array',items:number};
export const COMPOSITION_PROGRAM_SCHEMA={type:'object',properties:{intent:string,allocation_reason:string,regions:{type:'array',items:{type:'object',properties:{
 id:string,label:string,purpose:string,evidence:string,usage:{type:'string',enum:['populate','one_place','open']},position:vector,yaw:{type:'number',description:'家具の一組の向きラジアン。使用領域自体は回転しない'},width:{type:'number',description:'世界X方向へ割り当てる使用範囲m。yawで回転させない'},depth:{type:'number',description:'世界Z方向へ割り当てる使用範囲m。yawで回転させない'},gap_width:number,gap_depth:number,min_assemblies:{type:'integer'},
},required:['id','label','purpose','evidence','usage','position','yaw','width','depth','gap_width','gap_depth','min_assemblies']}}},required:['intent','allocation_reason','regions']};

export function compositionProgramSchema(request,brief={}){
 const schema=structuredClone(COMPOSITION_PROGRAM_SCHEMA);
 const quotes=[...new Set([...(brief.designGoals||[]).filter(g=>g.source==='request').map(g=>g.evidence),...String(request).split(/(?<=[。！？\n])/).map(s=>s.trim())].filter(s=>typeof s==='string'&&s.length&&s.length<=300&&request.includes(s)))];
 if(quotes.length)schema.properties.regions.items.properties.evidence={type:'string',enum:quotes};
 return schema;
}

export function canPlanCompositionProgram(stage,request){
 if(/[0-9０-９一二三四五六七八九十]+\s*(?:個|棟|台|脚|席|本|株|組|人|つ)/.test(request))return false;
 if(stage.objects.some(o=>['plant','tree'].includes(o.role)))return false;
 if(String(request).split(/[。！？\n]/).some(c=>/花|低木|下草|植栽|森林|樹木|草むら/.test(c)&&!isExclusionNote(c)))return false;
 if(/(?:座標|位置を固定|配置を固定|動かさない|移動しない|指定位置)|[XYZＸＹＺ]\s*[:=＝]|\[\s*-?\d/i.test(request))return false;
 const ground=stage.objects.find(o=>o.role==='ground'),top=ground&&ground.pos[1]+ground.size[1]/2;
 return !!ground&&!stage.objects.some(o=>o!==ground&&['platform','bridge','corridor'].includes(o.role)&&Math.abs(o.pos[1]+o.size[1]/2-top)>.3);
}

export function compositionProgramPrompt(input){
 return `先に用途別の使用領域を設計する。家具や機器の個別座標・membersはまだ書かない。次の段階で実寸の一組を作り、populate領域に入るだけ繰り返す。JSONのみ。\n${input.prompt.split('【場所を先に設計する】')[0]}
regionsは世界X/Z軸に平行な矩形。position=[世界X,床高,世界Z]、width=世界X幅、depth=世界Z奥行。yawは中に置く一組の向きであり、領域を回転させない。
主用途へ床の範囲を割り当て、複数の作業席や設備の帯などはusage=populateとする。一組の机の寸法ではなく、その機能全体に使う範囲を決める。実寸の一組（机・椅子・機器等）が、gap_width/depthの縁間の作業余白を残して範囲内へ反復される。min_assembliesはこの用途へ割り当てる組の最低数で、人数の推定とは分ける。数や領域はAIの設計仮定であり、ユーザー指定の個数・寸法・余白が最優先。
唯一の設備や一つの休憩場所はusage=one_place、min_assemblies=1、gap=0。明示の余白や歩く帯はusage=open、min_assemblies=0、gap=0で実物を置かない。入口から各使用領域の境界へつなぎ、家具領域や壁を貫通させて通路を伸ばさない。壁際の一列だけにしない指定なら、主用途の領域を中央にも割り当てる。
全ての領域を実際の床の内側へ収め、壁の厚みを空け、互いに重ねない。領域の面積から配分を説明する。evidenceは選択肢にある元の指示をそのまま使う。特定の部屋テンプレート・固定の席数・決まった3エリアにしない。`;
}

export function compositionProgramDetailPrompt(program){
 return `\n【検査済みの用途別使用領域】${JSON.stringify(program)}
support_triangles_local_xz_mは支持モデルの実際に載る面だけであり、棚の中心が穴なら上に載らない。モデルの外接箱の上面全体を天板と仮定しない。天板の高さはsupport_height_m（モデルの底から）で、外接箱の上端とは限らない。小物の四隅までその実在面へ収める。床置き鉢植えは床へ置き、棚の上へ移さない。
units.idはopen以外のregion.idと一対一で同じにする。各領域に置く実物の一組だけをmembersに設計する。populateの複数組をmembersへ二重に列挙しない。単位のローカル原点とY底面高を使い、向きはまだregion.yawを掛ける前の一組を作る。向き・世界位置・反復範囲・最低組数は領域計画からアプリが合成するため、placements/placement_region/min_assembliesは出力しない。coverageはsingleで寸法とgap=0。机と椅子・机上機器、収納と必要な小物など同じ用途の部材を一組にする。収録モデルの実寸で、領域へ必要な組数が収まる大きさと作業余白を考える。one_placeも一組全体が領域内に収まる必要がある。target_spanは向きを掛ける前の一組の実物範囲だけ。床や領域全体の広さ・引き代を一組の実物寸法として書かない。`;
}

// A repair edits units that are already bound to their regions. When the region has to change (the repaired assembly is bigger, so the planned
// number no longer fits), the regions' new geometry is written onto those units without binding them again, which would turn their members twice.
export function rebindProgramGeometry(plan,program){
 return {...plan,space_program:structuredClone(program),units:plan.units.map(u=>{
  const r=program.regions.find(region=>region.id===u.id);
  if(!r||r.usage==='open')return u;
  return {...u,placements:[{position:[...r.position],yaw:0}],placement_region:{...u.placement_region,width:r.width,depth:r.depth,gap_width:r.gap_width,gap_depth:r.gap_depth}};
 })};
}

export function bindCompositionProgram(program,details){
 // A unit given for a region the program called open is the model contradicting itself (an open region holds nothing): the region
 // that now has a unit of its own is a place for one assembly, with the same box. The other regions are untouched.
 if(Array.isArray(details?.units)){
  const open=new Map(program.regions.filter(r=>r.usage==='open').map(r=>[r.id,r])),named=details.units.filter(u=>open.has(u?.id));
  const rest=program.regions.filter(r=>r.usage!=='open'),coversRest=rest.every(r=>details.units.some(u=>u?.id===r.id)),onlyKnown=details.units.every(u=>program.regions.some(r=>r.id===u?.id));
  if(named.length&&coversRest&&onlyKnown)program={...program,regions:program.regions.map(r=>named.some(u=>u.id===r.id)?{...r,usage:'one_place',min_assemblies:1,gap_width:0,gap_depth:0}:r)};
 }
 const zones=program.regions.filter(r=>r.usage!=='open'),units=details?.units;
 if(!Array.isArray(units)||units.length!==zones.length||new Set(units.map(u=>u.id)).size!==units.length||units.some(u=>!zones.some(r=>r.id===u.id)))throw Error('units.idはopen以外の使用領域と一対一で一致させてください。');
 return {...details,space_program:structuredClone(program),units:zones.map(r=>{
  const unit=units.find(u=>u.id===r.id),c=Math.cos(r.yaw),s=Math.sin(r.yaw);
  return {...unit,label:r.label,purpose:r.purpose,min_assemblies:r.min_assemblies,placements:[{position:[...r.position],yaw:0}],
   placement_region:{mode:'fit_units',width:r.width,depth:r.depth,gap_width:r.gap_width,gap_depth:r.gap_depth,stagger:false,...(r.usage==='one_place'?{max_count:1}:{})},
   target_span:Array.isArray(unit.target_span)?[Math.abs(c)*unit.target_span[0]+Math.abs(s)*unit.target_span[1],Math.abs(s)*unit.target_span[0]+Math.abs(c)*unit.target_span[1]]:unit.target_span,
   members:unit.members.map(m=>({...m,position:[c*m.position[0]+s*m.position[2],m.position[1],-s*m.position[0]+c*m.position[2]],yaw:m.yaw+r.yaw})),
  };
 })};
}

// AI coordinates are proposals. Resolve small rectangle conflicts without
// changing the requested floor, the allocated dimensions or planned quantities.
export function fitCompositionProgram(program,stage,request,{maxShift=2,fixedIds=[]}={}){
 if(!program?.regions?.length||program.regions.length>16)return program;
 const original=structuredClone(program),placed=[],options=[],fits=[];
 for(const r of original.regions){
  const candidates=[{x:0,z:0,d:0}];
  if(!fixedIds.includes(r.id))for(let d=.1;d<=maxShift+1e-8;d+=.1)for(let i=0;i<24;i++)candidates.push({x:Math.cos(i*Math.PI/12)*d,z:Math.sin(i*Math.PI/12)*d,d});
  const valid=candidates.map(({x,z})=>({...r,position:[r.position[0]+x,r.position[1],r.position[2]+z]})).filter(n=>!inspectCompositionProgram({regions:[n]},stage,request).length);
  if(!valid.length)return program;options.push(valid);placed.push(valid[0]);
 }
 const overlap=(a,b)=>Math.max(0,(a.width+b.width)/2-Math.abs(a.position[0]-b.position[0]))*Math.max(0,(a.depth+b.depth)/2-Math.abs(a.position[2]-b.position[2]));
 const total=rs=>rs.reduce((n,a,i)=>n+rs.slice(i+1).reduce((s,b)=>s+overlap(a,b),0),0);
 for(let step=0;step<40&&total(placed)>1e-8;step++){
  let best=total(placed),move;
  for(let i=0;i<placed.length;i++)for(const candidate of options[i]){
   const score=total(placed.map((r,j)=>i===j?candidate:r));
   if(score<best-1e-8){best=score;move={i,candidate};}
  }
  if(!move)return program;placed[move.i]=move.candidate;
 }
 if(inspectCompositionProgram({regions:placed},stage,request).length)return program;
 for(const r of placed){const before=original.regions.find(n=>n.id===r.id).position,distance=Math.hypot(r.position[0]-before[0],r.position[2]-before[2]);if(distance>1e-8)fits.push({regionId:r.id,before,after:r.position,distance});}
 return {...original,regions:original.regions.map(r=>placed.find(n=>n.id===r.id)),...(fits.length?{geometry_fits:{maxShift,translations:fits}}:{})};
}

// Fit measured assemblies, not guessed furniture dimensions. The AI's minimum
// and allocated area minimum remain intact; only the rectangle's aspect and position
// may change. The floor, open regions, native models and gaps stay unchanged.
export function fitCompositionProgramCapacity(program,capacity,stage,request){
 const region=program?.regions?.find(r=>r.id===capacity?.unitId);
 if(!region||region.usage!=='populate'||!Array.isArray(capacity.alternatives))return null;
 const area=region.width*region.depth;
 for(const option of capacity.alternatives){
  if(!Number.isFinite(option.width)||!Number.isFinite(option.depth)||option.width<=0||option.depth<=0)continue;
  const width=option.width,depth=Math.max(option.depth,area/width);
  const candidate={...structuredClone(program),regions:program.regions.map(r=>r===region?{...r,width,depth}:structuredClone(r))};
  const fitted=fitCompositionProgram(candidate,stage,request,{fixedIds:program.regions.filter(r=>r.usage==='open').map(r=>r.id)});
  if(inspectCompositionProgram(fitted,stage,request).length)continue;
  const after=fitted.regions.find(r=>r.id===region.id);
  fitted.geometry_fits={...fitted.geometry_fits,capacityAdjustments:[...(program.geometry_fits?.capacityAdjustments||[]),{regionId:region.id,source:'native_model_bounds',minimum:capacity.minimum,footprint:[...capacity.footprint],before:{position:[...region.position],width:region.width,depth:region.depth},after:{position:[...after.position],width:after.width,depth:after.depth},preservedArea:area}]};
  return fitted;
 }
 return null;
}

export function inspectCompositionProgram(program,stage,request){
 const issues=[],ground=stage?.objects?.find(o=>o.role==='ground');
 if(!ground||!Array.isArray(program?.regions)||!program.regions.length||program.regions.length>16)return ['床と1〜16個の用途領域が必要です。'];
 const regions=[],ids=new Set(),walls=stage.objects.filter(o=>o.role==='wall'&&!o.customModelUrl&&isUpright(o)).flatMap(getCollisionParts);
 for(const r of program.regions){
  if(!r||typeof r.id!=='string'||!/^[a-zA-Z0-9_]{1,64}$/.test(r.id)||['__proto__','constructor','prototype'].includes(r.id)||ids.has(r.id)){issues.push('領域idは重複しない英数字/アンダースコアにしてください。');continue;}ids.add(r.id);
  if(!['label','purpose','evidence'].every(k=>typeof r[k]==='string'&&r[k].trim())||!request.includes(r.evidence))issues.push(`${r.id}: 用途と元の指示からの正確なevidenceが必要です。`);
  if(!['populate','one_place','open'].includes(r.usage)||!Array.isArray(r.position)||r.position.length!==3||!r.position.every(Number.isFinite)||!Number.isFinite(r.yaw)||!['width','depth'].every(k=>Number.isFinite(r[k])&&r[k]>0&&r[k]<=200)||!['gap_width','gap_depth'].every(k=>Number.isFinite(r[k])&&r[k]>=0&&r[k]<=200)||!Number.isInteger(r.min_assemblies)||r.min_assemblies<0||r.min_assemblies>32){issues.push(`${r.id}: 使用領域の実寸・座標・組数が不正です。`);continue;}
  if(r.usage==='open'&&(r.min_assemblies!==0||r.gap_width!==0||r.gap_depth!==0)||r.usage==='one_place'&&(r.min_assemblies!==1||r.gap_width!==0||r.gap_depth!==0)||r.usage==='populate'&&r.min_assemblies<1){issues.push(`${r.id}: openは組数0、one_placeは1、両者のgapは0。populateは1組以上にしてください。`);continue;}
  const region={id:r.id,role:'prop',type:'box',pos:[r.position[0],r.position[1]+.05,r.position[2]],size:[r.width,.1,r.depth],rot:[0,0,0]};
  const points=[[-.5,-.5],[-.5,.5],[.5,-.5],[.5,.5]].map(([x,z])=>worldXZ(region,x*r.width,z*r.depth));
  if(points.some(([x,z])=>!footprintContains(ground,x,z)||!Number.isFinite(surfaceTop(ground,x,z))||Math.abs(surfaceTop(ground,x,z)-r.position[1])>.12))issues.push(`${r.id}: 使用領域の四隅が実際の床の外です。床の位置・寸法は変えず、領域の中心と幅・奥行を収めてください。`);
  const blocked=walls.filter(w=>boxesOverlap(region,w));if(blocked.length)issues.push(`${r.id}: 使用領域が壁 ${blocked.map(w=>w.id).join(', ')} と交差しています。壁の厚みを空けてください。`);
  regions.push(region);
 }
 const bounds=r=>`X=[${r.pos[0]-r.size[0]/2},${r.pos[0]+r.size[0]/2}],Z=[${r.pos[2]-r.size[2]/2},${r.pos[2]+r.size[2]/2}]`;
 for(let i=0;i<regions.length;i++)for(let j=i+1;j<regions.length;j++)if(boxesOverlap(regions[i],regions[j]))issues.push(`${regions[i].id}（${bounds(regions[i])}）と ${regions[j].id}（${bounds(regions[j])}）の使用領域が重なっています。歩く帯を家具で埋めたり同じ床面を二重に割り当てず、中心・幅・奥行を設計し直してください。`);
 return issues;
}
