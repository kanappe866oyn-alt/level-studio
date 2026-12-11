import {Box3,Vector3} from 'three';

// Weld coincident positions only for connectivity. Rendered GLBs stay untouched.
export function connectedGeometryBounds(scene,{precision=1e-6}={}){
 scene.updateMatrixWorld(true);const parts=[];
 scene.traverse(o=>{
  if(!o.isMesh||o.name.includes('Collider_Stairs'))return;
  const g=o.geometry,position=g.attributes.position,count=g.index?.count??position.count;
  const points=[],nodes=new Map(),parent=[],triangles=[];
  const root=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;};
  const vertex=index=>{
   const p=new Vector3().fromBufferAttribute(position,index).applyMatrix4(o.matrixWorld),key=p.toArray().map(v=>Math.round(v/precision)).join(',');
   if(!nodes.has(key)){const i=points.length;nodes.set(key,i);points.push(p);parent.push(i);}return nodes.get(key);
  };
  for(let i=0;i<count;i+=3){const ids=[0,1,2].map(k=>vertex(g.index?g.index.getX(i+k):i+k));triangles.push(ids);for(const id of ids.slice(1))parent[root(id)]=root(ids[0]);}
  const groups=new Map();for(const ids of triangles){const key=root(ids[0]);if(!groups.has(key))groups.set(key,new Box3());for(const id of ids)groups.get(key).expandByPoint(points[id]);}
  for(const bounds of groups.values())parts.push({name:o.name,bounds});
 });
 return parts;
}
