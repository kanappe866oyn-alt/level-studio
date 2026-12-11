import {nativeModelsIntersect} from './nativeModelOverlap.js';
import {surfaceTop,worldXZ,isUpright,isWalkable,boxesOverlap,footprintContains} from './spatialGeometry.js';
import {inspectNativeModelPlacement} from './nativeModelPlacement.js';
import {isNativeModelSupport,getModelInfo,modelSupportFraction} from './modelLibrary.js';
import {isSoftVegetation,vegetationCoreFactor} from './vegetationOverlap.js';

// Generation-time clearance for shipped furniture models. The AI authors where
// things go; when the real mesh surfaces of two models intersect (a monitor's
// stand and a book, a corner desk and its chair), move only the smaller free
// one, within maxShift of where the AI put it, keeping it on its declared
// support and a few centimetres clear. Never resize, add, delete or rotate by
// hand: a facing model re-aims through its own rule. Shapes that are not
// verified (nativeModelsIntersect === null) are left exactly as they are.
// On the ordinary path a shipped plant or tree whose solid core cuts a verified model is the one that moves, whatever the sizes.
//
// Items are plain records: {id,role,variant,size:[w,h,d],center:[x,y,z],support:id|'',carries?}
// where center is the box centre. `yawOf(item)` gives the current yaw, `accept(item)`
// lets a caller add its own placement rule for a candidate centre, and `sync(item)`
// is told whenever an item's centre changes (candidates included) so facing can follow.
export const CLEARANCE_MAX_SHIFT=.5,CLEARANCE_MARGIN=.03;
const STEP=.02,DIRECTIONS=16;

// fallbackShift: a larger reach (a number, or (mover,other)=>number) tried only when the usual one cannot separate a pair.
// lift(item,other): an alternative for an item standing inside what should carry it (a keyboard sunk into its desk);
// it may change the item's centre and support, and is kept only if the result is clear and acceptable.
export function fitClearance(items,{yawOf,accept=()=>true,sync=()=>{},maxShift=CLEARANCE_MAX_SHIFT,fallbackShift=0,lift=null,margin=CLEARANCE_MARGIN}){
  const byId=new Map(items.map(m=>[m.id,m]));
  const origin=new Map(items.map(m=>[m.id,[...m.center]])),originSupport=new Map(items.map(m=>[m.id,m.support]));
  const related=(a,b)=>a.support===b.id||b.support===a.id;
  // A plant or tree is judged by its solid core, so the clear margin is measured on the core: grow the box by margin/factor.
  const boxOf=(m,pad=0)=>({id:m.id,role:m.role,variant:m.variant,type:'box',pos:m.center,size:[m.size[0]+pad/(m.coreFactor||1),m.size[1],m.size[2]+pad/(m.coreFactor||1)],rot:[0,yawOf(m),0]});
  // A model lies inside its own box, so boxes that do not overlap cannot intersect;
  // only box-overlapping pairs reach the triangle test.
  const touches=(m,k,pad)=>!related(m,k)&&k!==m&&boxesOverlap(boxOf(m,pad),boxOf(k))&&nativeModelsIntersect(boxOf(m,pad),boxOf(k))===true;
  const hits=(m,pad=0)=>items.filter(k=>touches(m,k,pad));
  const collides=(m,pad=0)=>items.some(k=>touches(m,k,pad));
  const corners=o=>[[0,0],...[-.5,.5].flatMap(u=>[-.5,.5].map(v=>[o.size[0]*u,o.size[2]*v]))];
  const onSupport=m=>{
    const support=m.support&&byId.get(m.support);if(!support)return true;
    const parent=boxOf(support),child=boxOf(m);
    return corners(child).every(([u,v])=>Number.isFinite(surfaceTop(parent,...worldXZ(child,u,v))));
  };
  // A desk that carries other models cannot slide out from under them.
  const carries=m=>!!m.carries||items.some(k=>k.support===m.id);
  const area=m=>m.size[0]*m.size[2];
  const pickMover=(a,b)=>{
    const movable=[a,b].filter(m=>!carries(m)&&m.movable!==false);
    if(movable.length<2)return movable[0]||null;
    // Foliage gives way to a built model whatever their sizes: the plant is the soft one.
    const soft=movable.filter(m=>m.yields);
    if(soft.length===1)return soft[0];
    return area(a)===area(b)?b:area(a)<area(b)?a:b;
  };
  const search=(m,other,from,to)=>{
    const start=origin.get(m.id),current=m.center;
    const away=Math.atan2(current[2]-other.center[2],current[0]-other.center[0]);
    const turns=Array.from({length:DIRECTIONS},(_,i)=>(i%2?-1:1)*Math.ceil(i/2)).sort((p,q)=>Math.abs(p)-Math.abs(q)||q-p);
    for(let d=from;d<=to+1e-9;d+=STEP)for(const turn of turns){
      const angle=away+turn*2*Math.PI/DIRECTIONS;
      m.center=[start[0]+Math.cos(angle)*d,current[1],start[2]+Math.sin(angle)*d];sync(m);
      if(onSupport(m)&&!collides(m,margin)&&accept(m))return true;
    }
    m.center=current;sync(m);return false;
  };
  const tryLift=(m,other)=>{
    if(!lift)return false;
    const saved=[m.center,m.support];
    if(lift(m,other)&&!collides(m,margin)&&onSupport(m)&&accept(m)){sync(m);return true;}
    [m.center,m.support]=saved;sync(m);return false;
  };

  const reachOf=typeof fallbackShift==='function'?fallbackShift:()=>fallbackShift;
  const unresolved=[],reasons=new Map();
  for(let pass=0;pass<items.length+2;pass++){
    let progressed=false;
    for(const a of items)for(const b of hits(a)){
      if(!hits(a).includes(b))continue;
      const mover=pickMover(a,b);if(!mover)continue;
      const other=mover===a?b:a;
      if(tryLift(mover,other)||search(mover,other,STEP,maxShift)||reachOf(mover,other)>maxShift&&search(mover,other,maxShift+STEP,reachOf(mover,other))){progressed=true;(reasons.get(mover.id)||reasons.set(mover.id,new Set()).get(mover.id)).add(other.id);}
    }
    if(!progressed)break;
  }
  const remaining=new Set();
  for(const a of items)for(const b of hits(a)){const key=[a.id,b.id].sort().join('|');if(!remaining.has(key)){remaining.add(key);unresolved.push([a,b]);}}
  const moves=items.filter(m=>m.center.some((n,i)=>n!==origin.get(m.id)[i])||m.support!==originSupport.get(m.id)).map(m=>{
    const before=origin.get(m.id),after=[...m.center];
    return {id:m.id,before,after,distance:Math.hypot(after[0]-before[0],after[2]-before[2]),against:[...(reasons.get(m.id)||[])],...(m.support!==originSupport.get(m.id)?{liftedOnto:m.support}:{})};
  });
  return {moves,unresolved};
}

// One local assembly of a composition unit (the AI's members, local frame, bottom
// positions). Every placement is a rigid copy, so one fit holds for all of them.
export function fitAssemblyClearance(members,yawOf,options={}){
  const items=[...members.values()].filter(m=>m.role==='prop'&&m.rows*m.columns===1).map(m=>({id:m.id,role:m.role,variant:m.variant,size:m.model.size,center:[m.position[0],m.position[1]+m.model.size[1]/2,m.position[2]],support:m.support_member,member:m}));
  const bottom=item=>[item.center[0],item.center[1]-item.size[1]/2,item.center[2]];
  const sync=item=>{item.member.position=bottom(item);};
  // Facing members re-aim from the other member's current position.
  const result=fitClearance(items,{yawOf:item=>yawOf(item.member),sync,...options});
  const model=id=>members.get(id);
  return {
    moves:result.moves.map(({id,before,after,...rest})=>({memberId:id,modelKey:model(id).model_key,before:[before[0],before[1]-model(id).model.size[1]/2,before[2]],after:[after[0],after[1]-model(id).model.size[1]/2,after[2]],...rest})),
    unresolved:result.unresolved.map(pair=>pair.map(item=>item.member)),
  };
}

// The request pins coordinates (X=…, [1,0,2], "位置を固定"): nothing may be slid.
export const requestFixesPositions=request=>/(?:座標|位置を固定|配置を固定|動かさない|移動しない|指定位置)|[XYZＸＹＺ]\s*[:=＝]|\[\s*-?\d/i.test(String(request||''));

// The ordinary placement path: the AI's final objects, world coordinates. Returns
// the moves to apply; the caller records and applies them (and re-aims facing).
const footprintPoints=size=>[[0,0],...[-.5,.5].flatMap(u=>[-.5,.5].map(v=>[size[0]*u,size[2]*v]))];
// The reach used when the usual 50 cm cannot separate an object pair on the ordinary path.
export const CLEARANCE_FALLBACK_SHIFT=1;
// A gate set a metre inside a hall needs more than a metre: the reach grows with the size of what it must clear, to 2.5 m.
export const builtReach=(mover,other)=>Math.min(2.5,Math.max(CLEARANCE_FALLBACK_SHIFT,.25*Math.max(other.size[0],other.size[2])));
// A planting belt run across a hall leaves foliage standing inside it: to get out it must clear half the hall's span plus its own half-span (to 4 m).
const foliageReach=(mover,other)=>Math.min(4,Math.max(builtReach(mover,other),.5*Math.max(other.size[0],other.size[2])+.5*Math.max(mover.size[0],mover.size[2])+.1));
const fallbackReach=(mover,other)=>mover.yields?foliageReach(mover,other):builtReach(mover,other);
export function fitObjectClearance(objects,{request='',...options}={}){
  if(requestFixesPositions(request))return {moves:[],unresolved:[]};
  const eligible=o=>['prop','vehicle'].includes(o.role)&&o.type==='box'&&!o.customModelUrl&&!o.surface&&!o.profile&&!o.attachment&&o.spatialAppearance?.moduleId!=='direct_generation'&&isUpright(o);
  const waters=objects.filter(o=>o.role==='water'&&isUpright(o));
  const floors=objects.filter(o=>isWalkable(o)&&isUpright(o)),solids=objects.filter(o=>['wall','building','tree','rock','cliff','tower'].includes(o.role));
  const restsOnFloor=o=>{
    const bottom=o.pos[1]-o.size[1]/2;
    return floors.some(f=>footprintPoints(o.size).every(([u,v])=>{const y=surfaceTop(f,...worldXZ(o,u,v));return Number.isFinite(y)&&Math.abs(y-bottom)<=.12;}));
  };
  const props=objects.filter(eligible).map(o=>({id:o.id,role:o.role,variant:o.variant,size:o.size,center:[...o.pos],support:o.modelGrounding?.surfaceId||'',object:o}));
  // Plants and trees join only where they reach a prop's box and stand on a floor: they step aside (their core, see vegetationOverlap.js).
  const foliage=objects.filter(o=>isSoftVegetation(o)&&!o.attachment&&isUpright(o)&&props.some(p=>boxesOverlap(o,p.object))&&restsOnFloor(o))
    .map(o=>({id:o.id,role:o.role,variant:o.variant,size:o.size,center:[...o.pos],support:'',object:o,yields:true,coreFactor:vegetationCoreFactor(o)}));
  const items=[...props,...foliage];
  if(items.length<2)return {moves:[],unresolved:[]};
  const at=(item,pos)=>({...item.object,pos,...(item.support&&item.support!==item.object.modelGrounding?.surfaceId?{modelGrounding:{surfaceId:item.support,inset:0}}:{})});
  const issuesOf=(id,list)=>inspectNativeModelPlacement(list).filter(s=>s.startsWith(`${id}:`)).length;
  const baseline=new Map();
  const accept=item=>{
    const candidate=at(item,item.center),original=item.object;
    if(!item.support&&restsOnFloor(original)&&!restsOnFloor(candidate))return false;
    // A boat stays on the water and a lamp on the quay: the slide never changes whether the centre is over water.
    if(waters.some(w=>footprintContains(w,original.pos[0],original.pos[2]))!==waters.some(w=>footprintContains(w,candidate.pos[0],candidate.pos[2])))return false;
    // Foliage may stand under another tree's crown; it may not be moved into a wall, building, rock, cliff or tower.
    if(solids.some(w=>!(item.yields&&w.role==='tree')&&boxesOverlap(candidate,w)&&!boxesOverlap(original,w)))return false;
    if(!baseline.has(item.id))baseline.set(item.id,issuesOf(original.id,objects));
    return issuesOf(original.id,objects.map(o=>o===original?candidate:o))<=baseline.get(item.id);
  };
  // A tabletop model (keyboard, monitor, books) standing at a table's base height inside the table's footprint is sunk into it
  // and belongs on top; floor furniture such as a bin under a desk is a different thing and is never lifted.
  const lift=(item,other)=>{
    const support=other.object;
    if(item.support||getModelInfo(item.role,item.variant)?.category!=='desktop'||!isNativeModelSupport(support)||!isUpright(support))return false;
    const spot={...item.object,pos:item.center},base=support.pos[1]-support.size[1]/2,top=base+support.size[1]*modelSupportFraction(support),bottom=item.center[1]-item.size[1]/2;
    if(!footprintPoints(item.size).every(([u,v])=>Number.isFinite(surfaceTop(support,...worldXZ(spot,u,v))))||bottom>=top-.005||bottom<base-.12||item.size[1]>=top-base)return false;
    // Two tables under the same spot make the choice ambiguous: that stays a visible candidate, never a guess.
    const under=objects.filter(p=>p!==item.object&&isNativeModelSupport(p)&&isUpright(p)&&footprintPoints(item.size).every(([u,v])=>Number.isFinite(surfaceTop(p,...worldXZ(spot,u,v)))));
    if(under.length!==1)return false;
    item.center=[item.center[0],top+item.size[1]/2,item.center[2]];item.support=support.id;return true;
  };
  const result=fitClearance(items,{yawOf:item=>item.object.rot?.[1]||0,accept,lift,fallbackShift:fallbackReach,...options});
  return {moves:result.moves.map(m=>({...m,object:items.find(i=>i.id===m.id).object})),unresolved:result.unresolved.map(pair=>pair.map(i=>i.object))};
}
