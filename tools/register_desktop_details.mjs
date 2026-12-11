// Append reviewed, locally authored desktop props; keep existing variant IDs.
import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {loadGLBGeometry} from './load_glb_geometry.mjs';
import {measureVisibleModel} from '../src/core/modelSizing.js';
const root='output/desktop-details',read=async p=>JSON.parse(await readFile(p,'utf8')),save=(p,v)=>writeFile(p,JSON.stringify(v,null,2)+'\n');
const manifest=await read(`${root}/manifest.json`),library=await read('src/data/model_library.json'),dimensions=await read('src/data/model_dimensions.json'),calibration=await read('src/data/model_calibration.json'),assets=await read('src/assets.json'),registry=await read('src/data/model_author_registry.json');
assert.deepEqual(manifest.models.map(m=>m.id),['book_notebook_stack','ceramic_mug_stationery','craft_tool_tray']);
const staged=[];
for(const m of manifest.models){
 const bytes=await readFile(`${root}/${m.id}.glb`);assert.equal(createHash('sha256').update(bytes).digest('hex'),m.sha256);
 const scene=await loadGLBGeometry(bytes),measured=measureVisibleModel(scene);assert.ok(measured);
 assert.deepEqual(measured.size,m.size);scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();[].concat(o.material).forEach(v=>v.dispose());}});
 if(registry[m.id]&&!process.argv.includes('--revise'))assert.equal(registry[m.id].sha256,m.sha256,'Existing registered bytes differ; review the revision explicitly');
 staged.push({m,bytes,measured});
}
await mkdir('public/licenses/desktop-details',{recursive:true});
const registered=[];
for(const {m,bytes,measured}of staged){
 const variant=registry[m.id]?.variant??assets.SEMANTIC_PREFABS.prop.variants+1,key=`prop/${variant}`,path=`/${key}.glb`;
 if(!registry[m.id])assert.ok(!library[key]&&!dimensions[path]);
 await writeFile(`public${path}`,bytes);dimensions[path]=measured;
 calibration[key]={factor:1/(assets.SEMANTIC_PREFABS.prop.modelScale??1),note:`${m.label}。${m.description}。実寸の卓上小物。机上で使う場合は支持面を指定し、元の複数材質をmaterial=0、surfaceなしで保持する。`};
 library[key]={label:m.label,description:m.description,aliases:m.aliases,family:m.id==='book_notebook_stack'?'book':m.family,category:'desktop',tags:['室内','作業','机上',...(m.id==='book_notebook_stack'?['資料','読書']:m.id==='craft_tool_tray'?['制作','工房']:['文具','休憩'])],pack:'desktop-details',file:m.id,source:m.source||manifest.source,license:'project-original',licenseFile:'licenses/desktop-details/provenance.json',externalAssets:false,sha256:m.sha256,bytes:bytes.length,nativeMaterials:true,imagesEmbedded:0,authoredKey:m.id,front:'unverified',triangles:m.triangles};
 assets.SEMANTIC_PREFABS.prop.variants=Math.max(assets.SEMANTIC_PREFABS.prop.variants,variant);const previous=registry[m.id];registry[m.id]={role:'prop',variant,sha256:m.sha256,...(previous?.sha256&&previous.sha256!==m.sha256?{previousHashes:[...(previous.previousHashes||[]),previous.sha256]}:previous?.previousHashes?{previousHashes:previous.previousHashes}:{})};registered.push({...m,key});
}
await save('public/licenses/desktop-details/provenance.json',{source:manifest.source,externalAssets:false,license:'project-original',note:'本プロジェクト向けの独自制作という出自区分。外部素材なし。CC0等の配布ライセンスを自動付与しない。',models:registered});
await save('src/data/model_library.json',library);await save('src/data/model_dimensions.json',dimensions);await save('src/data/model_calibration.json',calibration);await save('src/assets.json',assets);await save('src/data/model_author_registry.json',registry);
await copyFile(`${root}/manifest.json`,'assets/desktop-details/manifest.json');await save(`${root}/registered.json`,{models:registered});console.log(JSON.stringify({registered:registered.map(({key,label,size})=>({key,label,size}))}));
