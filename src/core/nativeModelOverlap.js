import {BoxGeometry,BufferGeometry,DoubleSide,Float32BufferAttribute,Matrix4,Quaternion,Euler,Ray,Vector3} from 'three';
import {MeshBVH} from 'three-mesh-bvh';
import DATA from '../data/native_overlap_geometry.json' with {type:'json'};
import {getModelInfo} from './modelLibrary.js';
import {isSoftVegetation,vegetationCoreSize} from './vegetationOverlap.js';

// Review-only narrow phase. Player collision keeps its existing approximation.
// Model hashes bind these triangles to the actual distributed geometry.
const cache=new Map();
function model(object){
 if(!['prop','vehicle'].includes(object.role)||object.type!=='box'||object.customModelUrl||object.surface||object.profile||object.spatialAppearance?.moduleId==='direct_generation'||Math.abs(object.rot?.[0]||0)>.001||Math.abs(object.rot?.[2]||0)>.001)return null;
 const key=`${object.role}/${object.variant||1}`,data=DATA[key];
 if(!data||data.sha256!==getModelInfo(object.role,object.variant)?.sha256)return null;
 if(!cache.has(key)){
  const geometry=new BufferGeometry();geometry.setAttribute('position',new Float32BufferAttribute(data.positions,3));geometry.setIndex(data.index);
  const bvh=new MeshBVH(geometry,{indirect:true});geometry.boundsTree=bvh;cache.set(key,{geometry,bvh,components:data.components});
 }
 return cache.get(key);
}
const transform=o=>new Matrix4().compose(new Vector3(...o.pos),new Quaternion().setFromEuler(new Euler(...(o.rot||[0,0,0]))),new Vector3(...o.size));

// Surface tests alone miss an entire disconnected part embedded inside another
// object. Conservatively retain any component enclosed by the other's full box,
// including open/nonmanifold models. This can retain candidates in hollow spaces.
function enclosedComponent(source,toOther){
 const p=source.geometry.attributes.position,index=source.geometry.index,v=new Vector3(),epsilon=1e-5;
 return source.components.some(c=>{
  for(let i=c.offset;i<c.offset+c.count;i++){
   v.fromBufferAttribute(p,index.getX(i)).applyMatrix4(toOther);
   if(Math.abs(v.x)>.5+epsilon||Math.abs(v.y)>.5+epsilon||Math.abs(v.z)>.5+epsilon)return false;
  }
  return true;
 });
}

// An ordinary shipped plant or tree is drawn inside a box that is mostly leaves; the review counts only its solid core
// (vegetationOverlap.js), which is a closed box we can test against a verified model's real surfaces.
let coreBox;
function vegetationCore(object){
 if(!isSoftVegetation(object)||Math.abs(object.rot?.[0]||0)>.001||Math.abs(object.rot?.[2]||0)>.001)return null;
 if(!coreBox){const geometry=new BoxGeometry(1,1,1);geometry.boundsTree=new MeshBVH(geometry);coreBox=geometry;}
 return {geometry:coreBox,object:{...object,size:vegetationCoreSize(object)}};
}
const through=new Vector3(.3713,.8123,.4491).normalize();
// Is a point (in the model's unit frame) inside one of its closed solids? Open parts say nothing, so they never count.
function insideSolid(source,point){
 if(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>.5)return false;
 const hits=source.bvh.raycast(new Ray(point,through),DoubleSide);
 return source.components.some(c=>c.closed&&hits.filter(h=>h.faceIndex*3>=c.offset&&h.faceIndex*3<c.offset+c.count).length%2===1);
}
// The plant's core against a verified model: the core's walls cross the model, a part of the model sits inside the core,
// or the core is buried in a closed solid. A shrub under an eave or beside a veranda is none of these.
function coreIntersectsModel(plant,thing,M){
 const core=vegetationCore(plant);if(!core)return null;
 const boxToModel=transform(thing).invert().multiply(transform(core.object));
 return M.bvh.intersectsGeometry(core.geometry,boxToModel)||enclosedComponent(M,boxToModel.clone().invert())||insideSolid(M,new Vector3().setFromMatrixPosition(boxToModel));
}

// null means the shape is not verified: callers retain their old box check.
export function nativeModelsIntersect(a,b){
 const A=model(a),B=model(b);
 if(A&&!B)return coreIntersectsModel(b,a,A);
 if(B&&!A)return coreIntersectsModel(a,b,B);
 if(!A||!B)return null;
 const bToA=transform(a).invert().multiply(transform(b));
 return A.bvh.intersectsGeometry(B.geometry,bToA)||enclosedComponent(B,bToA)||enclosedComponent(A,bToA.clone().invert());
}
