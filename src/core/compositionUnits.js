import {getModelDefault,usesNativeSizing} from './modelCatalog.js';
import {isNativeModelSupport,getModelInfo} from './modelLibrary.js';
import {getNativeModelOrientation} from './nativeModelFacing.js';
import {requestedPathRootMask} from './generatedStageInspection.js';
import {GENERATED_SURFACES,GENERATED_SURFACE_COLORS} from './generatedSurface.js';
import {surfaceTop,isWalkable,isUpright,worldXZ} from './spatialGeometry.js';
import {inspectNativeModelPlacement,fitNativeModelSupport} from './nativeModelPlacement.js';
import {fitAssemblyClearance,CLEARANCE_MAX_SHIFT,CLEARANCE_MARGIN,builtReach} from './assemblyClearance.js';

export const COMPOSITION_UNIT_ROLES=['prop','plant','tree','rock','vehicle'];
export function isCompositionUnitNative(o){
  return !!o&&COMPOSITION_UNIT_ROLES.includes(o.role)&&!o.customModelUrl&&!o.surface&&!o.profile&&
    o.spatialAppearance?.moduleId!=='direct_generation'&&usesNativeSizing(o.role,o.variant)&&!!getModelDefault(o.role,o.variant);
}
const vector=(v,n=3)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const safeId=id=>typeof id==='string'&&/^[a-zA-Z0-9_]{1,64}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
const text=s=>typeof s==='string'&&!!s.trim();
const fail=message=>{throw Error(message);};
const requireValid=(condition,message)=>{if(!condition)fail(message);};
function memberFacingYaw(m,members){
  const target=members.get(m.facing_member),orientation=target&&getNativeModelOrientation(m.role,m.variant);
  return target?Math.atan2(target.position[0]-m.position[0],target.position[2]-m.position[2])-(orientation?.frontYaw||0):m.yaw;
}

// A bounded generation-time fit, analogous to fitting a keyboard on its declared
// tabletop. Move the WHOLE local assembly; never resize, add, delete or rearrange
// its members. Saved scenes and strict coordinate requests never run this fit.
function fitFurniturePose(pose,members,retained){
  if([...members.values()].some(m=>m.role!=='prop'||m.coverage.mode!=='single'))return pose;
  const furniture=[...members.values()].filter(m=>!m.support_member&&['seat','table','storage'].includes(getModelInfo(m.role,m.variant)?.category));
  if(!furniture.length)return pose;
  const fits=at=>{
    const c=Math.cos(at.yaw),s=Math.sin(at.yaw);
    const objects=furniture.map(m=>({id:`__fit_${m.id}`,role:m.role,variant:m.variant,type:'box',pos:[at.position[0]+c*m.position[0]+s*m.position[2],at.position[1]+m.position[1]+m.model.size[1]/2,at.position[2]-s*m.position[0]+c*m.position[2]],size:m.model.size,rot:[0,at.yaw+memberFacingYaw(m,members),0]}));
    const supported=objects.every(o=>retained.some(f=>{
      if(!isWalkable(f)||!isUpright(f))return false;
      const y=surfaceTop(f,o.pos[0],o.pos[2]);return Number.isFinite(y)&&Math.abs(o.pos[1]-o.size[1]/2-y)<=.12;
    }));
    return supported&&!inspectNativeModelPlacement([...retained,...objects]).length;
  };
  if(fits(pose))return pose;
  for(let distance=.02;distance<=.301;distance+=.02)for(let i=0;i<16;i++){
    const angle=pose.yaw+i*Math.PI/8,at={position:[pose.position[0]+Math.cos(angle)*distance,pose.position[1],pose.position[2]+Math.sin(angle)*distance],yaw:pose.yaw};
    if(fits(at))return at;
  }
  return pose;
}

function unitPlacements(unit,members){
  const region=unit.placement_region;
  if(!region)return {poses:unit.placements,layout:null};
  if(region.mode==='manual'){
    requireValid(['width','depth','gap_width','gap_depth'].every(k=>region[k]===0)&&region.stagger===false,`${unit.id}: manualのplacement_regionは寸法・隙間0、stagger=falseにしてください。`);
    return {poses:unit.placements,layout:null};
  }
  requireValid(['fit_units','area'].includes(region.mode)&&['width','depth','gap_width','gap_depth'].every(k=>Number.isFinite(region[k])&&region[k]>=0&&region[k]<=200)&&region.width>0&&region.depth>0&&typeof region.stagger==='boolean',`${unit.id}: placement_regionは正の範囲と0以上の実物間隔が必要です。`);
  // One local assembly measured in the region: its footprint, and how many fit across and along it.
  const pack=(reg=region)=>{
    let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
    for(const m of members.values()){
      const yaw=memberFacingYaw(m,members);
      const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw));
      const halfWidth=(m.model.size[0]*c+m.model.size[2]*s)/2,halfDepth=(m.model.size[0]*s+m.model.size[2]*c)/2;
      const shift=m.coverage.stagger&&m.rows>1?m.stepX/2:0;
      const xRadius=(m.columns-1)*m.stepX/2+shift/2,zRadius=(m.rows-1)*m.stepZ/2;
      left=Math.min(left,m.position[0]-xRadius-halfWidth);right=Math.max(right,m.position[0]+xRadius+halfWidth);
      back=Math.min(back,m.position[2]-zRadius-halfDepth);front=Math.max(front,m.position[2]+zRadius+halfDepth);
    }
    const width=right-left,depth=front-back,stepX=width+reg.gap_width,stepZ=depth+reg.gap_depth;
    let columns=Math.floor((reg.width-width+1e-8)/stepX)+1;
    let rows=Math.floor((reg.depth-depth+1e-8)/stepZ)+1,shift=reg.stagger&&rows>1?stepX/2:0;
    if(width+(columns-1)*stepX+shift>reg.width+1e-8)columns--;
    return {left,right,back,front,width,depth,stepX,stepZ,columns,rows,shift};
  };
  let packed=pack();
  // A strip narrower than the assembly is no reason to fail: the same assembly turned a quarter turn may fit (a 5 m wide stall
  // group in a 3 m wide lane). Rotating the members as one rigid group keeps every relation between them.
  if((packed.columns<=0||packed.rows<=0)&&[...members.values()].every(m=>m.rows*m.columns===1)){
    const quarter=turn=>{for(const m of members.values()){const [x,y,z]=m.position;m.position=[Math.sin(turn)*z+Math.cos(turn)*x,y,Math.cos(turn)*z-Math.sin(turn)*x];m.yaw+=turn;}};
    quarter(Math.PI/2);const turned=pack();
    if(turned.columns>0&&turned.rows>0)packed=turned;else quarter(-Math.PI/2);
  }
  // Still short by a hair (a canopy 28 cm wider than the lane): the region is the AI's rough intent, so up to half a metre or 10%
  // more is accepted rather than failing the whole generation; the assembly then sits centred and overhangs the line by that much.
  if(packed.columns<=0||packed.rows<=0){
    const lenient={...region,width:region.width+Math.max(.5,.1*region.width),depth:region.depth+Math.max(.5,.1*region.depth)};
    const loose=pack(lenient);
    if(loose.columns>0&&loose.rows>0)packed=loose;
  }
  let {left,right,back,front,width,depth,stepX,stepZ,columns,rows,shift}=packed;
  if(!(columns>0&&rows>0)){
    // The same capacity record as a missing minimum count: the space program grows this region to the assembly's real footprint.
    const error=Error(`${unit.id}: 実物一組の幅${width.toFixed(2)}m・奥行${depth.toFixed(2)}m（部材の広がりを含む）がplacement_region（幅${region.width}m・奥行${region.depth}m）に収まりません。使う範囲を幅${Math.ceil(width*10)/10}m×奥行${Math.ceil(depth*10)/10}m以上に広げるか、部材の位置とareaの幅・奥行を縮めて、一組が範囲の内側に収まるようにしてください（モデルは縮めない）。`);
    const layout={unitId:unit.id,columns:0,rows:0,count:0,footprint:[width,depth],region:structuredClone(region)};
    error.capacityIssue={unitId:unit.id,minimum:Math.max(1,unit.min_assemblies??1),footprint:layout.footprint,alternatives:minimumPackingOptions(unit,layout)};
    throw error;
  }
  requireValid(region.max_count===undefined||region.max_count===1,`${unit.id}: max_countは1だけ指定できます。`);
  if(region.max_count===1){columns=1;rows=1;shift=0;}
  requireValid(rows*columns*unit.placements.length<=32,`${unit.id}: 組全体の配置は32箇所以内にしてください。`);
  const poses=[];
  for(const pose of unit.placements){
    requireValid(vector(pose?.position)&&Number.isFinite(pose.yaw),`${unit.id}: 範囲の世界座標と回転は有限数で指定してください。`);
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw);
    for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
      const x=(column-(columns-1)/2)*stepX+(row%2?shift:0)-shift/2-(left+right)/2;
      const z=(row-(rows-1)/2)*stepZ-(back+front)/2;
      poses.push({position:[pose.position[0]+c*x+s*z,pose.position[1],pose.position[2]-s*x+c*z],yaw:pose.yaw});
    }
  }
  return {poses,layout:{unitId:unit.id,columns,rows,count:poses.length,footprint:[width,depth],region:structuredClone(region)}};
}

function minimumPackingOptions(unit,layout){
 if(!layout||layout.region.max_count===1)return [];
 const [w,d]=layout.footprint,r=layout.region,count=Math.ceil((unit.min_assemblies??1)/unit.placements.length);
 return Array.from({length:count},(_,i)=>{
  const columns=i+1,rows=Math.ceil(count/columns),width=columns*w+(columns-1)*r.gap_width+(r.stagger&&rows>1?(w+r.gap_width)/2:0),depth=rows*d+(rows-1)*r.gap_depth;
  return {columns,rows,width:Math.ceil((width-1e-9)*10)/10,depth:Math.ceil((depth-1e-9)*10)/10,cost:Math.abs(Math.log(width/r.width))+Math.abs(Math.log(depth/r.depth))};
 }).sort((a,b)=>a.cost-b.cost).slice(0,3);
}
function minimumPackingHint(unit,layout){
 const options=minimumPackingOptions(unit,layout);if(!options.length)return '';
 const [w,d]=layout.footprint,r=layout.region,ceil=v=>Math.ceil((v-1e-9)*1000)/1000;
 return `実物一組は幅${ceil(w)}m×奥行${ceil(d)}m、組間の余白はX=${r.gap_width}m/Z=${r.gap_depth}m、現在の使用領域は${r.width}m×${r.depth}mです。同じ一組と余白で最低数を入れる領域の候補（0.1m単位に切り上げ）: ${options.map(o=>`${o.columns}列×${o.rows}行に幅${o.width}m×奥行${o.depth}m以上`).join('、')}。必要な幅・奥行を下へ丸めないでください。`;
}

// The AI owns the place, local arrangement, footprint to cover and gaps. This
// compiler performs only dimension arithmetic and rigid transforms, never a
// themed layout, random distribution or a global minimum-density rule.
export function compileCompositionUnits(stage,plan,{request='',fitFurniture=false}={}){
  try{
    requireValid(Array.isArray(stage?.objects),'保持する初期案のobjectsが必要です。');
    const ground=stage.objects.find(o=>o.role==='ground');
    requireValid(ground&&stage.objects.filter(o=>o.role==='ground').length===1,'支持する地面が1つ必要です。');
    requireValid(text(plan?.overall_intent)&&text(plan.spatial_plan)&&Array.isArray(plan.tradeoffs)&&plan.tradeoffs.every(s=>typeof s==='string'),'構成の意図・空間計画・tradeoffsが必要です。');
    requireValid(Array.isArray(plan.units)&&plan.units.length>0&&plan.units.length<=32,'unitsは1〜32個の実際に使う場所を指定してください。');
    let retained=stage.objects.filter(o=>!isCompositionUnitNative(o));
    requireValid(plan.ground_surface===undefined||plan.ground_surface==='preserve'||GENERATED_SURFACES.includes(plan.ground_surface),'地面の仕上げが不正です。');
    requireValid(plan.ground_color===undefined||['preserve','natural'].includes(plan.ground_color)||/^#[0-9a-f]{6}$/i.test(plan.ground_color),'地面の色はnatural、preserveまたはHEXにしてください。');
    const changeGroundSurface=plan.ground_surface&&plan.ground_surface!=='preserve',changeGroundColor=plan.ground_color&&plan.ground_color!=='preserve';
    if(changeGroundSurface||changeGroundColor)retained=retained.map(o=>{
      if(o!==ground)return o;
      const surface=changeGroundSurface?plan.ground_surface:o.surface||o.spatialAppearance?.surface;
      const next={...o,...(changeGroundSurface?{surface:plan.ground_surface,material:0}:{}),color:changeGroundColor?(plan.ground_color==='natural'?GENERATED_SURFACE_COLORS[surface]||o.color:plan.ground_color):o.color||GENERATED_SURFACE_COLORS[surface]};if(changeGroundSurface)delete next.spatialAppearance;return next;
    });
    requireValid(plan.anchor_updates===undefined||Array.isArray(plan.anchor_updates),'anchor_updatesは配列にしてください。');
    const updatedIds=new Set();
    for(const update of plan.anchor_updates||[]){
      requireValid(safeId(update?.id)&&!updatedIds.has(update.id)&&['wall','path','corridor','platform','bridge'].includes(update.role), '道や壁の更新ID・roleが不正です。地面と建物は保持してください。');updatedIds.add(update.id);
      requireValid(text(update.name)&&['box','spline'].includes(update.type)&&vector(update.pos)&&vector(update.size)&&update.size[0]>0&&update.size.every(n=>update.type==='spline'?n>=0:n>0)&&vector(update.rot)&&Array.isArray(update.points),'道や壁の更新には名前・形・位置・実寸・回転・pointsが必要です。boxの全寸法とsplineの道幅は正、splineの補助寸法は0以上にしてください。');
      requireValid(update.type!=='spline'||update.role==='path'&&update.points.length>=3&&update.points.every(p=>vector(p)),'曲線の道には3点以上の実際のpointsが必要です。');
      requireValid(['','preserve',...GENERATED_SURFACES].includes(update.surface),'道や壁の材質が不正です。');
      const old=retained.find(o=>o.id===update.id);
      requireValid(!old||old.role===update.role&&!old.customModelUrl&&!old.profile,'保持する床・建物・カスタム形状を別の道や壁へ置換できません。');
      // Spline geometry is defined by world-space points and width. Its unused
      // nominal axes may be zero; record their actual extent instead of rejecting
      // an otherwise valid curve or changing any of its control points.
      const size=[...update.size];if(update.type==='spline')for(const axis of [1,2])if(size[axis]===0){const values=update.points.map(p=>p[axis]);size[axis]=Math.max(size[0]*(axis===1?.08:1),Math.max(...values)-Math.min(...values));}
      const next={...(old||{}),id:update.id,name:update.name,role:update.role,type:update.type,pos:[...update.pos],size,rot:[...update.rot],variant:old?.variant||1,material:old?.material||0,
        ...(update.type==='spline'?{points:structuredClone(update.points)}:{}),...(update.surface&&update.surface!=='preserve'?{surface:update.surface}:{})};
      delete next.placements;delete next.placement_grid;delete next.repeat_mode;
      if(update.type!=='spline')delete next.points;
      if(next.role!=='landform'&&next.terrainProfile&&!next.terrainProfile.relief&&!next.terrainProfile.edgeRoughness&&!next.terrainProfile.surfaceGrid)delete next.terrainProfile;
      retained=old?retained.map(o=>o.id===update.id?next:o):[...retained,next];
    }
    const ids=new Set(retained.map(o=>o.id));
    const onRequestedWalk=requestedPathRootMask(retained,request);
    requireValid(ids.size===retained.length,'保持する物体のIDが重複しています。');
    const objects=retained.map(o=>structuredClone(o)),groups=[],changes=[],expansion=[],layouts=[],capacity=[],fits=[],clearance=[],clearanceIssues=[],unitIds=new Set();
    for(const unit of plan.units){
      requireValid(safeId(unit?.id)&&!unitIds.has(unit.id),'units.idは重複しない安全な英数字/アンダースコアにしてください。');unitIds.add(unit.id);
      requireValid(text(unit.label)&&text(unit.purpose),'各場所にlabelとpurposeが必要です。');
      requireValid(unit.min_assemblies===undefined||Number.isInteger(unit.min_assemblies)&&unit.min_assemblies>=1&&unit.min_assemblies<=32,`${unit.id}: min_assembliesは今回の用途に割り当てた1〜32組の整数で指定してください。`);
      requireValid(['none','understory','furnishings'].includes(unit.spacing_layer)&&Number.isFinite(unit.max_gap)&&unit.max_gap>=0&&unit.max_gap<=200&&vector(unit.target_span,2)&&unit.target_span.every(n=>n>=0&&n<=200),`${unit.id}: 間隔の層・最大の切れ目・実物のtarget_spanが不正です。`);
      requireValid(Array.isArray(unit.placements)&&unit.placements.length>0&&unit.placements.length<=32&&Array.isArray(unit.members)&&unit.members.length>0&&unit.members.length<=32,`${unit.id}: placementsとmembersは各1〜32項目必要です。`);
      const members=new Map();
      for(const m of unit.members){
        requireValid(safeId(m?.id)&&!members.has(m.id)&&text(m.name),`${unit.id}: memberのIDが不正または重複しています。`);
        requireValid(vector(m.position)&&Number.isFinite(m.yaw),`${unit.id}/${m.id}: ローカル位置と回転は有限数で指定してください。`);
        const key=typeof m.model_key==='string'&&/^([a-z_]+)\/([1-9]\d*)$/.exec(m.model_key),role=key?.[1],variant=Number(key?.[2]),model=key&&getModelDefault(role,variant);
        requireValid(COMPOSITION_UNIT_ROLES.includes(role)&&model&&usesNativeSizing(role,variant),`${unit.id}/${m.id}: 収録された実寸固定のモデル番号を指定してください。`);
        const p=m.coverage;
        requireValid(p&&['single','area'].includes(p.mode)&&['width','depth','gap_width','gap_depth'].every(k=>Number.isFinite(p[k])&&p[k]>=0&&p[k]<=200)&&typeof p.stagger==='boolean',`${unit.id}/${m.id}: coverageの幅・奥行・縁間の隙間は0以上の有限数で指定してください。`);
        requireValid(p.mode!=='single'||[p.width,p.depth,p.gap_width,p.gap_depth].every(n=>n===0)&&!p.stagger,`${unit.id}/${m.id}: singleのcoverageは寸法と隙間0、stagger=falseにしてください。`);
        requireValid(p.mode!=='area'||p.width>0&&p.depth>0,`${unit.id}/${m.id}: areaは実物で覆う正の幅・奥行が必要です。`);
        const c=Math.abs(Math.cos(m.yaw)),s=Math.abs(Math.sin(m.yaw));
        const width=model.size[0]*c+model.size[2]*s,depth=model.size[0]*s+model.size[2]*c;
        const stepX=width+p.gap_width,stepZ=depth+p.gap_depth;
        const columns=p.mode==='area'?Math.max(1,Math.ceil((p.width-width)/stepX-1e-10)+1):1;
        const rows=p.mode==='area'?Math.max(1,Math.ceil((p.depth-depth)/stepZ-1e-10)+1):1;
        requireValid(rows*columns<=512,`${unit.id}/${m.id}: 実寸から必要な株数が${rows*columns}個でシーンの上限512を超えます。areaは長方形の内側を埋める範囲です。外周の帯の長さと帯自体の厚みを区別し、明示の範囲・個数を保って設計してください。`);
        requireValid(typeof m.support_member==='string'&&typeof m.facing_member==='string',`${unit.id}/${m.id}: 支持先と向ける先は同じ場所のmember.idか空文字にしてください。`);
        members.set(m.id,{...m,role,variant,model,columns,rows,stepX,stepZ});
      }
      for(const m of members.values()){
        for(const field of ['support_member','facing_member'])if(m[field]){
          const target=members.get(m[field]);
          requireValid(target&&target!==m&&target.rows*target.columns===1,`${unit.id}/${m.id}: ${field}=${m[field]}が同じunitに存在しない・自分自身・複数の実物を指しています。同じunitの単体member.id（${[...members.keys()].join(', ')}）を指定してください。机上物は対象の机と同じunitへまとめてください。`);
          if(field==='support_member'){
            const holders=[...members.values()].filter(member=>isNativeModelSupport(member)).map(member=>member.id);
            requireValid(isNativeModelSupport(target),`${unit.id}/${m.id}: support_member=${m[field]}（${getModelInfo(target.role,target.variant)?.label||target.model_key}）は物を載せられる天板が登録されていないモデルです。${holders.length?`同じunitで天板があるのは ${holders.join('、')} です。`:'このunitに天板のあるモデルはありません。'}support_memberを空にして床へ置くか、候補でhasSupportSurface=trueの机・台を同じunitに足して載せてください。`);
          }
          if(field==='facing_member')requireValid(getNativeModelOrientation(m.role,m.variant),`${unit.id}/${m.id}: このモデルはfacing_memberに対応しません。yawを指定してください。`);
        }
        const seen=new Set([m.id]);let parent=m.support_member;
        while(parent){requireValid(!seen.has(parent),`${unit.id}: 支持先が循環しています。`);seen.add(parent);parent=members.get(parent)?.support_member;}
        if(m.support_member&&m.coverage.mode==='single'){
          const support=members.get(m.support_member),box=member=>({id:member.id,role:member.role,variant:member.variant,type:'box',pos:[member.position[0],member.position[1]+member.model.size[1]/2,member.position[2]],size:member.model.size,rot:[0,memberFacingYaw(member,members),0]});
          const child=box(m),parentBox=box(support),onSurface=o=>[[0,0],...[-.5,.5].flatMap(x=>[-.5,.5].map(z=>[x*o.size[0],z*o.size[2]]))].every(([x,z])=>Number.isFinite(surfaceTop(parentBox,...worldXZ(o,x,z))));
          requireValid(onSurface(child)||!!fitNativeModelSupport(child,parentBox),`${unit.id}/${m.id}: ${m.model_key}の実寸の四隅がsupport_member=${m.support_member}（${support.model_key}）の実在する支持面へ収まりません。高さだけを変えても、棚の空洞や天板からのはみ出しは直りません。物を縮めず、収まる実在天板を持つ机・キャビネット等と同じ単位へまとめ、X/Zと支持先を設計し直してください。`);
        }
      }
      if(fitFurniture){
        // Measured on the shipped models' real surfaces, once per local assembly:
        // every placement is a rigid copy, so the fit holds for all of them.
        const fitted=fitAssemblyClearance(members,m=>memberFacingYaw(m,members));
        for(const move of fitted.moves){
          clearance.push({unitId:unit.id,...move});
          changes.push({id:`${unit.id}__${move.memberId}__clearance`,reason:`実モデルの表面が${move.against.join('・')}と交差していたため、${move.memberId}だけを${(move.distance*100).toFixed(0)}cm動かして離しました（寸法・数・向く先は保持）`,before:{position:move.before},after:{position:move.after}});
        }
        // The AI cannot see the models' surfaces, so it tends to hand the same positions back. Name a spot that is clear (not applied).
        let suggestion='';
        if(fitted.unresolved.length){
          const trial=new Map([...members].map(([id,m])=>[id,{...m,position:[...m.position]}])),reach=fitAssemblyClearance(trial,m=>memberFacingYaw(m,trial),{fallbackShift:builtReach});
          if(!reach.unresolved.length&&reach.moves.length)suggestion=`例えば${reach.moves.slice(0,4).map(move=>`${move.memberId}をローカル位置[${move.after.map(n=>n.toFixed(2))}]へ動かすと交差しません`).join('、')}。`;
        }
        if(fitted.unresolved.length)clearanceIssues.push(`${unit.id}: ${fitted.unresolved.slice(0,4).map(([a,b])=>`${a.id}(${a.model_key})と${b.id}(${b.model_key})`).join('、')}の実モデルの表面が交差し、${CLEARANCE_MAX_SHIFT}m以内の自動補正でも離せません。ローカル位置は${fitted.unresolved.slice(0,4).map(([a,b])=>`[${a.position.map(n=>n.toFixed(2))}]と[${b.position.map(n=>n.toFixed(2))}]`).join('、')}。モデルを縮めず、同じ天板の上なら物同士を離し、椅子なら机の奥行・脚・天板の外へ出して、実在する支持面の内側で配置し直してください。${suggestion}`);
      }
      const {poses,layout}=unitPlacements(unit,members);if(layout)layouts.push(layout);
      if(poses.length<(unit.min_assemblies??1)){
        const error=Error(`${unit.id}: AIが計画したmin_assemblies=${unit.min_assemblies}組に対し、実際の配置は${poses.length}組です。${minimumPackingHint(unit,layout)}計画の数を下げず、fit_unitsの使用範囲・組全体の実寸・作業間隔を合わせるか、計画数を満たすplacementsを指定してください。`);
        if(layout)error.capacityIssue={unitId:unit.id,minimum:unit.min_assemblies,footprint:layout.footprint,alternatives:minimumPackingOptions(unit,layout)};
        throw error;
      }
      capacity.push({unitId:unit.id,plannedMinimum:unit.min_assemblies??1,actual:poses.length});
      const seenPoses=new Set();
      for(const [index,originalPose]of poses.entries()){
        let pose=originalPose;
        if(fitFurniture&&(!unit.placement_region||unit.placement_region.mode==='manual')){
          pose=fitFurniturePose(originalPose,members,retained);
          if(pose!==originalPose){
            const fit={unitId:unit.id,placement:index,before:structuredClone(originalPose),after:structuredClone(pose),distance:Math.hypot(pose.position[0]-originalPose.position[0],pose.position[2]-originalPose.position[2])};fits.push(fit);
            changes.push({id:`${unit.id}__${index+1}__fit`,reason:'実寸の家具を支持床と壁の内側へ収めるため、部材関係を保って組全体を30cm以内で補正',before:fit.before,after:fit.after});
          }
        }
        requireValid(vector(pose?.position)&&Number.isFinite(pose.yaw),`${unit.id}: 場所の世界座標と回転は有限数で指定してください。`);
        const poseKey=JSON.stringify([pose.position,Math.atan2(Math.sin(pose.yaw),Math.cos(pose.yaw))]);
        requireValid(!seenPoses.has(poseKey),`${unit.id}: 同じ場所と向きの配置が重複しています。`);seenPoses.add(poseKey);
        const prefix=`${unit.id}__${index+1}__`,memberIds=[],cos=Math.cos(pose.yaw),sin=Math.sin(pose.yaw);
        for(const m of members.values()){
          let generatedCount=0,excludedOutsideGround=0,excludedOnRequestedWalk=0;
          const shift=m.coverage.stagger&&m.rows>1?m.stepX/2:0;
          for(let row=0;row<m.rows;row++)for(let column=0;column<m.columns;column++){
            const copy=row*m.columns+column,id=prefix+m.id+(copy?`__copy${copy}`:'');
            const x=m.position[0]+(column-(m.columns-1)/2)*m.stepX+(row%2?shift:0)-shift/2;
            const z=m.position[2]+(row-(m.rows-1)/2)*m.stepZ;
            const pos=[pose.position[0]+cos*x+sin*z,pose.position[1]+m.position[1]+m.model.size[1]/2,pose.position[2]-sin*x+cos*z];
            requireValid(pos.every(Number.isFinite)&&Math.abs(pos[0])<=100&&Math.abs(pos[2])<=100&&pos[1]>=-10&&pos[1]<=50,`${id}: 実寸で展開した位置がエディタの座標範囲を超えています。`);
            // A requested clear walk is subtracted from an AREA's plantable
            // surface. Explicit single instances are never silently removed.
            if(['plant','tree'].includes(m.role)&&m.coverage.mode==='area'){
              if(!Number.isFinite(surfaceTop(ground,pos[0],pos[2]))){excludedOutsideGround++;continue;}
              if(onRequestedWalk({pos,size:m.model.size}).length){excludedOnRequestedWalk++;continue;}
            }
            requireValid(!ids.has(id),`${id}: 展開後の物体IDが重複しています。`);ids.add(id);memberIds.push(id);generatedCount++;
            objects.push({id,name:m.name,type:'box',role:m.role,variant:m.variant,material:0,profile:null,customModelUrl:null,
              pos,size:[...m.model.size],rot:[0,pose.yaw+m.yaw,0],supportId:m.support_member?prefix+m.support_member:ground.id,
              ...(m.facing_member?{facingTargetId:prefix+m.facing_member}:{}),});
            requireValid(objects.length<=512,`${unit.id}/${m.id}: 実物の総数が512個を超えます。このmemberだけで1配置あたり${m.columns}列×${m.rows}行、unit全体の配置は${poses.length}箇所です。単位や帯の反復を掛け合わせた総数を計算し、明示の個数・用途・最初の広がりを保持して株間・種類・配置範囲を設計してください。`);
          }
          requireValid(generatedCount>0,`${unit.id}/${m.id}: 植栽可能なareaが道の上だけになっています。歩く帯の外へ場所や帯の範囲を設計し直してください。`);
          expansion.push({unitId:unit.id,placement:index,memberId:m.id,modelKey:m.model_key,rows:m.rows,columns:m.columns,count:generatedCount,excludedOnRequestedWalk,excludedOutsideGround});
        }
        groups.push({label:`${unit.label} ${index+1}`,purpose:unit.purpose,object_ids:memberIds,spacing_layer:unit.spacing_layer,max_gap:unit.max_gap,target_span:[...unit.target_span]});
        changes.push({id:`${unit.id}__${index+1}`,reason:'AIが設計した場所・ローカル配置・実物範囲を収録モデルの実寸で展開',before:{placement:structuredClone(pose)},after:{objectIds:[...memberIds],count:memberIds.length}});
      }
    }
    // Every unit's unresolved overlap is reported together: errors that surface one unit at a time cannot be fixed in the one retry.
    requireValid(!clearanceIssues.length,clearanceIssues.join('\n'));
    const keyDecisions=(stage.design_rationale?.key_decisions||[]).filter(d=>ids.has(d.object_id)&&retained.some(o=>o.id===d.object_id));
    for(const group of groups)keyDecisions.push({object_id:group.object_ids[0],reason:group.purpose});
    const draft={...stage,objects,design_rationale:{...(stage.design_rationale||{}),overall_intent:plan.overall_intent,spatial_plan:plan.spatial_plan,tradeoffs:[...plan.tradeoffs],key_decisions:keyDecisions,composition_groups:groups,
      generation_units:{version:fitFurniture?3:1,source:'AI-authored local units',plan:structuredClone(plan),expansion,layouts,capacity,...(fitFurniture?{geometryFit:{maxShift:.3,wholeAssembly:true,clearance:{maxShift:CLEARANCE_MAX_SHIFT,margin:CLEARANCE_MARGIN,measured:'shipped model surfaces'}},fits,clearance}:{})}}};
    return{draft,changes,issues:[]};
  }catch(error){return{draft:stage,changes:[],issues:[error.message],...(error.capacityIssue?{capacityIssue:error.capacityIssue}:{})};}
}
