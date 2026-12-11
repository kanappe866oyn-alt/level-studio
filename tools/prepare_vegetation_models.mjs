// Pack the author's glTF geometry and PNGs into standalone GLBs without re-exporting meshes.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import assert from 'node:assert/strict';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { loadGLBGeometry } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const work = 'output/vegetation-intake', hash = bytes => createHash('sha256').update(bytes).digest('hex');
const archive = await readFile(`${work}/standard.zip`);
const files = unzipSync(archive, {filter: e => /^glTF\/|^License_Standard\.txt$/.test(e.name)});
const source = {page:'https://quaternius.com/packs/stylizednaturemegakit.html', downloadPage:'https://quaternius.itch.io/stylized-nature-megakit', edition:'Standard (68 models, free edition)', author:'Quaternius', license:'CC0-1.0', archiveSha256:hash(archive), archiveBytes:archive.length};
const licenseBytes = Buffer.from(files['License_Standard.txt']);
assert.match(licenseBytes.toString(), /CC0 1.0 Universal/);
await mkdir(`${work}/models`, {recursive:true});
await writeFile(`${work}/LICENSE.txt`, licenseBytes);
const rows = [
  ['Flower_3_Single','plant','テクスチャ付き花株A（単株）','flower',.65,'single','茎・葉・花弁を持つ単株。正確な株数の指定はこちらを使う。'],
  ['Flower_3_Group','plant','テクスチャ付き花の群生A','flower',.7,'cluster','複数の茎と花をまとめた群生。花壇や植え込み向け。1個のGLBは1株を意味しない。'],
  ['Flower_4_Single','plant','テクスチャ付き花株B（単株）','flower',.75,'single','異なる花弁と葉の単株。正確な株数の指定はこちらを使う。'],
  ['Flower_4_Group','plant','テクスチャ付き花の群生B','flower',.8,'cluster','葉と花が重なる群生。花壇の縁や植栽帯向け。1個のGLBは1株を意味しない。'],
  ['Bush_Common','plant','葉が重なる庭の低木','bush',1.05,'bush','輪郭に隙間のある葉が重なった低木。植え込みや木立の下層向け。'],
  ['Bush_Common_Flowers','plant','花付きの庭の低木','bush',1.1,'bush','葉と花を備えた低木。花の単株ではなく1本の低木。'],
  ['Clover_1','plant','クローバーの葉の群生A','groundcover',.16,'cluster','小さい葉が重なる地被植物。地面の縁を柔らかく覆う。'],
  ['Clover_2','plant','クローバーの葉の群生B','groundcover',.2,'cluster','別の輪郭を持つクローバーの群生。植栽帯の前景向け。'],
  ['Fern_1','plant','細い羽状葉のシダ','fern',.7,'single','広がる羽状の葉を備えたシダ。木陰や林床の植栽向け。'],
  ['Grass_Common_Short','plant','短い葉の草むら','grass',.25,'cluster','透過テクスチャで細い葉を表す背の低い草むら。'],
  ['Grass_Common_Tall','plant','長い葉の草むら','grass',.6,'cluster','葉が立ち上がる草むら。植栽帯の中景や木の根元向け。'],
  ['Grass_Wispy_Short','plant','細く柔らかい草むら','grass',.3,'cluster','細い葉が外側へ広がる低い草むら。'],
  ['Grass_Wispy_Tall','plant','穂先が広がる草むら','grass',.75,'cluster','細い葉が広がる背の高い草むら。'],
  ['Plant_1','plant','幅広い葉の植栽A','foliage',.6,'single','複数の幅広い葉を備えた植栽。庭や植え込みのアクセント向け。'],
  ['Plant_1_Big','plant','大きな幅広葉の植栽A','foliage',1.1,'single','幅広い葉を大きく広げる植栽。小型植栽の後ろへ置く用途。'],
  ['Plant_7','plant','細葉が広がる植栽B','foliage',.55,'single','異なる葉の輪郭を備える低い植栽。'],
  ['Plant_7_Big','plant','大きな細葉の植栽B','foliage',1.05,'single','葉の輪郭がはっきりした大きな植栽。'],
  ['Mushroom_Common','plant','丸い傘のキノコ','mushroom',.22,'single','傘と柄を持つ小さなキノコ。森や木陰の足元向け。'],
  ['Mushroom_Laetiporus','plant','段になったキノコ','mushroom',.3,'cluster','段を重ねたキノコ。木の根元などの細部向け。'],
  ['CommonTree_1','tree','葉と枝が見える広葉樹A','broadleaf-tree',6.5,'tree','幹の樹皮と、隙間を残す葉の樹冠を持つ広葉樹。'],
  ['CommonTree_3','tree','葉と枝が見える広葉樹B','broadleaf-tree',5.5,'tree','樹形が異なる広葉樹。樹皮と葉のテクスチャを持つ。'],
  ['Pine_1','tree','針葉と樹皮のある松A','conifer-tree',7,'tree','幹と枝、透過した針葉を備える針葉樹。'],
  ['Pine_3','tree','針葉と樹皮のある松B','conifer-tree',8,'tree','別の樹形を持つ針葉樹。木立や森林の中景向け。'],
  ['TwistedTree_1','tree','曲がった幹と葉の広葉樹','broadleaf-tree',5.5,'tree','曲がった幹と分かれた樹冠を持つ広葉樹。'],
];
const models=[];
for(const [name,role,label,family,targetHeight,placementForm,detail] of rows) {
  const sourceFile=`glTF/${name}.gltf`, original=Buffer.from(files[sourceFile]);
  const gltf=JSON.parse(original);
  assert.equal(gltf.buffers.length,1,'This intake only accepts single-buffer authored glTF');
  const resource = uri => {
    assert.ok(typeof uri==='string' && !/^(?:[a-z]+:|\/)/i.test(uri));
    const p=path.posix.normalize(path.posix.join('glTF',decodeURIComponent(uri)));
    assert.ok(p.startsWith('glTF/') && files[p],`Missing or unsafe resource: ${uri}`);
    return {path:p,bytes:Buffer.from(files[p])};
  };
  const binary=resource(gltf.buffers[0].uri);
  assert.equal(binary.bytes.length,gltf.buffers[0].byteLength);
  const dependencies=[{path:binary.path,sha256:hash(binary.bytes)}];
  delete gltf.buffers[0].uri;
  const chunks=[binary.bytes], bufferLength=binary.bytes.length;
  let byteLength=bufferLength;
  for(const image of gltf.images||[]) {
    const imageFile=resource(image.uri);
    assert.equal(image.mimeType,'image/png');
    const padding=(4-byteLength%4)%4;
    if(padding) {chunks.push(Buffer.alloc(padding));byteLength+=padding;}
    gltf.bufferViews ??=[];
    image.bufferView=gltf.bufferViews.length;
    gltf.bufferViews.push({buffer:0,byteOffset:byteLength,byteLength:imageFile.bytes.length});
    chunks.push(imageFile.bytes);byteLength+=imageFile.bytes.length;
    delete image.uri;
    dependencies.push({path:imageFile.path,sha256:hash(imageFile.bytes)});
  }
  const combined=Buffer.concat(chunks);
  gltf.buffers[0].byteLength=combined.length;
  // Encode after the embedded image views and total buffer length have been added.
  const finalJSON=Buffer.from(JSON.stringify(gltf)),finalJSONPad=Buffer.alloc(Math.ceil(finalJSON.length/4)*4,32);finalJSON.copy(finalJSONPad);
  const binPad=Buffer.alloc(Math.ceil(combined.length/4)*4); combined.copy(binPad);
  const header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
  header.writeUInt32LE(0x46546c67,0);header.writeUInt32LE(2,4);header.writeUInt32LE(28+finalJSONPad.length+binPad.length,8);header.writeUInt32LE(finalJSONPad.length,12);header.writeUInt32LE(0x4e4f534a,16);
  binHeader.writeUInt32LE(binPad.length,0);binHeader.writeUInt32LE(0x004e4942,4);
  const bytes=Buffer.concat([header,finalJSONPad,binHeader,binPad]),modelPath=`${work}/models/${name}.glb`;
  const scene=await loadGLBGeometry(bytes),bounds=measureVisibleModel(scene);assert.ok(bounds);
  let triangles=0;
  scene.traverse(o=>{if(o.isMesh){triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;for(const v of o.geometry.attributes.position.array)assert.ok(Number.isFinite(v));o.geometry.dispose();o.material?.dispose();}});
  const spreadCap=family==='fern'?1.4:family==='foliage'?(name.endsWith('_Big')?1.8:1.1):Infinity;
  const factor=Math.min(targetHeight/bounds.size[1],spreadCap/Math.max(bounds.size[0],bounds.size[2]));
  const names = role==='tree'?['木','庭木','樹木',family==='conifer-tree'?'針葉樹':'広葉樹']:({flower:['花','花壇','花株'],bush:['低木','植え込み'],grass:['草','草むら'],groundcover:['クローバー','地被植物'],fern:['シダ'],mushroom:['キノコ'],foliage:['葉の植物','植栽']}[family]);
  const tags=['テクスチャ','細部','自然',...(family==='mushroom'?['森林','木陰']:['庭','庭園','公園','植栽']),...(role==='tree'||['fern','grass','bush','groundcover'].includes(family)?['森','木立']:[]),...names];
  await writeFile(modelPath,bytes);
  models.push({key:`quaternius-stylized-nature/${name}`,role,label,description:`${detail} 葉や花の抜き部分は元の透過テクスチャを保持。`,aliases:[name,label,...names],category:role==='tree'?'tree':'vegetation',family,tags,path:modelPath,sha256:hash(bytes),sourceFile,sourceSha256:hash(original),sourceDependencies:dependencies,factor,targetHeight,calibrationReason:'全軸を同じ倍率で目安の高さ(m)へ校正し、シダと葉の植栽は広がりにも上限を設けた。原本の形状比率は保持。',imagesEmbedded:(gltf.images||[]).length,sourceBounds:bounds,triangles,placementForm,materials:gltf.materials.length,textureBytes:dependencies.slice(1).reduce((s,d)=>s+files[d.path].length,0),bytes:bytes.length});
}
await writeFile(`${work}/manifest.json`,JSON.stringify({source,license:{path:`${work}/LICENSE.txt`,sha256:hash(licenseBytes)},models},null,2)+'\n');
console.log(JSON.stringify({models:models.length,bytes:models.reduce((s,m)=>s+m.bytes,0),modelsSummary:models.map(m=>({name:m.key.split('/')[1],triangles:m.triangles,size:m.sourceBounds.size.map(v=>+(v*m.factor).toFixed(2))}))}));
