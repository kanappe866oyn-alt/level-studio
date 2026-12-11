// Treat Claude's reply as data: no generated JavaScript is evaluated.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as THREE from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {measureVisibleModel} from '../src/core/modelSizing.js';
import {parseClaudeAssetData} from './claude_asset_data.mjs';

const root='output/desktop-details',ids=['book_notebook_stack','ceramic_mug_stationery','craft_tool_tray'];
const ownSource=process.argv.includes('--workspace-source');
const acceptedSource=process.argv.includes('--accepted-source');
const response=acceptedSource?{is_error:false,result:await readFile('assets/desktop-details/accepted-shapes.json','utf8')}:ownSource?{is_error:false,result:await readFile('assets/desktop-details/codex-shapes.json','utf8')}:JSON.parse(await readFile(`${root}/claude-response.json`,'utf8'));
assert.ok(!response.is_error&&typeof response.result==='string','Claude did not return asset data');
const spec=parseClaudeAssetData(response);assert.deepEqual(spec.models.map(m=>m.id),ids);
await mkdir('assets/desktop-details',{recursive:true});if(!acceptedSource)await writeFile(`assets/desktop-details/${ownSource?'accepted-workspace':'claude'}-shapes.json`,JSON.stringify(spec,null,2));
if(!globalThis.FileReader)globalThis.FileReader=class{
 readAsArrayBuffer(blob){blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});}
};
const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite);
const manifest={source:acceptedSource?'Claude CodeとCodexによる独自形状制作':ownSource?'Codexによる独自形状制作':'Claude Code shape data, Codex validated compiler',externalAssets:false,license:'project-original',models:[]};
for(const model of spec.models){
 assert.ok(typeof model.label==='string'&&typeof model.description==='string'&&/^[a-zA-Z]+$/.test(model.family));
 assert.ok(Array.isArray(model.aliases)&&model.aliases.every(a=>typeof a==='string'&&a.length<=60));
 assert.ok(model.materials.length>=2&&model.materials.length<=8&&model.parts.length>=12&&model.parts.length<=65);
 const materials=new Map(),buckets=new Map();
 for(const m of model.materials){
  assert.ok(typeof m.name==='string'&&!materials.has(m.name)&&/^#[0-9a-f]{6}$/i.test(m.color));
  assert.ok([m.roughness,m.metalness].every(v=>Number.isFinite(v)&&v>=0&&v<=1));
  materials.set(m.name,new THREE.MeshStandardMaterial({name:m.name,color:m.color,roughness:m.roughness,metalness:m.metalness}));
 }
 for(const part of model.parts){
  assert.ok(materials.has(part.material)&&vector(part.position,3)&&vector(part.rotation,3));
  assert.ok(part.position.every(v=>Math.abs(v)<1)&&part.rotation.every(v=>Math.abs(v)<=Math.PI*4));
  assert.ok(Array.isArray(part.size)&&part.size.every(v=>Number.isFinite(v)&&v>0));
  let geometry;
  if(part.shape==='box'){assert.equal(part.size.length,3);assert.ok(part.size.every(v=>v<1));geometry=new THREE.BoxGeometry(...part.size);}
  else if(part.shape==='cylinder'){assert.equal(part.size.length,4);assert.ok(part.size.slice(0,3).every(v=>v<1));assert.ok(Number.isInteger(part.size[3])&&part.size[3]>=6&&part.size[3]<=24);geometry=new THREE.CylinderGeometry(...part.size);}
  else if(part.shape==='tube'){
   assert.equal(part.size.length,4);const [outer,inner,height,segments]=part.size;assert.ok(outer<.3&&inner<outer&&height<.3&&Number.isInteger(segments)&&segments>=8&&segments<=24);
   const shape=new THREE.Shape();shape.absarc(0,0,outer,0,Math.PI*2,false);const hole=new THREE.Path();hole.absarc(0,0,inner,0,Math.PI*2,true);shape.holes.push(hole);
   geometry=new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1,curveSegments:segments});geometry.rotateX(-Math.PI/2);geometry.translate(0,-height/2,0);
  }
  else if(part.shape==='torus'){assert.equal(part.size.length,5);assert.ok(part.size[0]<.5&&part.size[1]<.1&&part.size[1]<part.size[0]&&part.size[4]<=Math.PI*2+.000001);assert.ok(part.size.slice(2,4).every(n=>Number.isInteger(n)&&n>=4&&n<=32));geometry=new THREE.TorusGeometry(...part.size);}
  else throw Error('Unrecognized geometry');
  const mesh=new THREE.Mesh(geometry);mesh.position.fromArray(part.position);mesh.rotation.fromArray(part.rotation);mesh.updateMatrix();geometry.applyMatrix4(mesh.matrix);
  if(geometry.index){const previous=geometry;geometry=geometry.toNonIndexed();previous.dispose();}
  if(!buckets.has(part.material))buckets.set(part.material,[]);buckets.get(part.material).push(geometry);
 }
 const group=new THREE.Group();group.name=model.id;
 for(const [name,geometries]of buckets){const geometry=mergeGeometries(geometries,false);assert.ok(geometry);const mesh=new THREE.Mesh(geometry,materials.get(name));mesh.name=name;group.add(mesh);geometries.forEach(g=>g.dispose());}
 const bounds=new THREE.Box3().setFromObject(group,true),center=bounds.getCenter(new THREE.Vector3());
 // Normalize origin only. No resizing or individual-part repositioning.
 for(const mesh of group.children)mesh.geometry.translate(-center.x,-bounds.min.y,-center.z);
 group.updateMatrixWorld(true);
 const glb=Buffer.from(await new GLTFExporter().parseAsync(group,{binary:true}));
 assert.ok(glb.length<600000);
 const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)));assert.ok(!json.images?.length&&!json.buffers.some(b=>b.uri));
 const loaded=(await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.length),'')).scene,measured=measureVisibleModel(loaded);
 assert.ok(measured&&measured.size[0]<=.42&&measured.size[2]<=.42&&measured.size[1]<=.26&&measured.size.every(v=>v>.01));
 let triangles=0,meshes=0;loaded.traverse(o=>{if(!o.isMesh)return;meshes++;const g=o.geometry;for(const a of Object.values(g.attributes))assert.ok([...a.array].every(Number.isFinite));triangles+=(g.index?.count||g.attributes.position.count)/3;});
 assert.ok(triangles<10000&&meshes<=8);assert.ok(Math.abs(measured.minY)<1e-6);
 const sha256=createHash('sha256').update(glb).digest('hex');await writeFile(`${root}/${model.id}.glb`,glb);
 manifest.models.push({id:model.id,label:model.label,description:model.description,aliases:model.aliases,family:model.family,category:'desktop',source:acceptedSource?spec.authorship[model.id]:manifest.source,size:measured.size,measured,triangles,meshes,materials:json.materials.length,bytes:glb.length,sha256,path:`${model.id}.glb`,originShift:[-center.x,-bounds.min.y,-center.z]});
 group.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});loaded.traverse(o=>{if(o.isMesh){o.geometry.dispose();[].concat(o.material).forEach(m=>m.dispose());}});
}
await writeFile(`${root}/manifest.json`,JSON.stringify(manifest,null,2));console.log(JSON.stringify({geometryChecksPassed:true,models:manifest.models.map(({id,size,triangles,meshes})=>({id,size,triangles,meshes}))}));
