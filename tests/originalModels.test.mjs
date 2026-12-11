import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import MANIFEST from '../assets/original-models/manifest.json' with {type:'json'};
import LIBRARY from '../src/data/model_library.json' with {type:'json'};
import DIMENSIONS from '../src/data/model_dimensions.json' with {type:'json'};
import REGISTRY from '../src/data/model_author_registry.json' with {type:'json'};
import ORIENTATION from '../src/data/model_orientation.json' with {type:'json'};
import ASSETS from '../src/assets.json' with {type:'json'};
import {loadGLBGeometry} from '../tools/load_glb_geometry.mjs';
import {measureVisibleModel} from '../src/core/modelSizing.js';
import {selectModelContext} from '../src/core/modelSelectionContext.js';
import {getModelDefault} from '../src/core/modelCatalog.js';
import {inspectNativeModelSelection} from '../src/core/modelLibrary.js';

const keyOf=id=>`${REGISTRY[id].role}/${REGISTRY[id].variant}`;

test('every authored model is registered at a fixed prop number with the bytes that ship',async()=>{
 assert.ok(MANIFEST.models.length>=33);assert.equal(MANIFEST.externalAssets,false);
 const keys=MANIFEST.models.map(m=>keyOf(m.id));
 assert.equal(new Set(keys).size,keys.length);for(const m of MANIFEST.models)assert.ok(REGISTRY[m.id].variant<=ASSETS.SEMANTIC_PREFABS[REGISTRY[m.id].role].variants);
 for(const m of MANIFEST.models){
  const key=keyOf(m.id),bytes=await readFile(`public/${key}.glb`);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),m.sha256,m.id);assert.equal(LIBRARY[key].sha256,m.sha256);assert.equal(REGISTRY[m.id].sha256,m.sha256);
  assert.equal(LIBRARY[key].license,'project-original');assert.equal(LIBRARY[key].externalAssets,false);assert.equal(LIBRARY[key].pack,m.pack);
  assert.deepEqual(getModelDefault(REGISTRY[m.id].role,REGISTRY[m.id].variant).size,m.size,`${key} default size is the measured size`);
  assert.deepEqual(DIMENSIONS[`/${key}.glb`].size,m.size);
 }
});

test('each GLB is self-contained, finite, stands on y=0 with its XZ centre at the origin, and is the size it says',async()=>{
 for(const m of MANIFEST.models){
  const bytes=await readFile(`public/${keyOf(m.id)}.glb`),json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
  assert.ok(!json.images?.length&&!json.buffers.some(b=>b.uri),`${m.id} has external data`);
  const scene=await loadGLBGeometry(bytes),measured=measureVisibleModel(scene);
  assert.ok(Math.abs(measured.minY)<1e-5&&Math.abs(measured.center[0])<1e-5&&Math.abs(measured.center[2])<1e-5,`${m.id} origin`);
  const cap=['building','landmark','tower'].includes(REGISTRY[m.id].role)?45:REGISTRY[m.id].role==='vehicle'?25:14;// tall or long things get a higher ceiling; everything else stays under 14 m
  assert.ok(measured.size.every(v=>v>.05&&v<cap),`${m.id} size ${measured.size}`);
  let triangles=0;scene.traverse(o=>{if(o.isMesh){assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));triangles+=o.geometry.attributes.position.count/3;}});
  assert.ok(triangles>=200&&triangles<30000,`${m.id} ${triangles} triangles`);
 }
});

test('models that say which side is the front are registered facing +Z, so a facing target can aim them',()=>{
 for(const m of MANIFEST.models){
  const stated=/(正面|客側|前方|座る向き|鍵盤側|長さ方向)は\+Z/.test(m.description);
  assert.equal(!!ORIENTATION[keyOf(m.id)],stated,m.id);
  if(stated)assert.equal(ORIENTATION[keyOf(m.id)].frontYaw,0);
 }
});

test('names and aliases of the new models never equal a name used by a different family',()=>{
 const names=new Map();
 for(const [key,info] of Object.entries(LIBRARY))for(const raw of [info.label,...(info.aliases||[])]){
  const name=raw.normalize('NFKC').toLowerCase();if(!names.has(name))names.set(name,new Set());names.get(name).add(`${info.family}`);
 }
 for(const m of MANIFEST.models)for(const raw of [m.label,...m.aliases]){
  const families=names.get(raw.normalize('NFKC').toLowerCase());assert.deepEqual([...families],[m.family],`${raw} is shared with ${[...families]}`);
 }
 // Generic words in other object names (ブラック, 受付カウンター) must not turn into these models.
 for(const name of ['ブラックボード','受付カウンター','壁の絵画','黒い像','雲の絵'])
  assert.deepEqual(inspectNativeModelSelection([{id:'x',role:'prop',variant:11,name}]).issues,[],name);
});

test('requests for a shrine, a laboratory, a cafe or a market offer the matching authored models, without shrine pieces leaking into a laboratory',()=>{
 const keys=(request)=>selectModelContext(request,{roles:['prop']}).models.map(m=>m.key);
 const shrine=keys('朝の神社。入口に鳥居を立て、参道の左右に石灯籠と狛犬を配置し、手水舎と拝殿、本殿を奥に建てる。');
 for(const id of ['torii_gate','stone_lantern','komainu_guardian','temizuya_pavilion','shrine_haiden','shrine_honden'])assert.ok(shrine.includes(keyOf(id)),id);
 const lab=keys('夜の研究所。実験台と培養カプセル、サーバーラックを置く。');
 for(const id of ['lab_bench','specimen_capsule','server_rack'])assert.ok(lab.includes(keyOf(id)),id);
 for(const id of ['komainu_guardian','offering_box','shrine_haiden'])assert.ok(!lab.includes(keyOf(id)),`${id} should not be offered for a laboratory`);
 assert.ok(keys('港町の市場に荷馬車を置く').includes(keyOf('wooden_cart')));
 assert.ok(keys('小さなカフェ。カフェカウンターと展示ケースがある。').includes(keyOf('cafe_counter')));
});

test('requests across towns, nature, vehicles, barriers and landmarks offer the matching world-pack models for each role',()=>{
 const offered=(request,role)=>selectModelContext(request,{roles:[role]}).models.map(m=>m.key);
 const cases=[
  ['農村の白壁の土蔵と茅葺きの民家が並ぶ里山','building',['kura_storehouse','thatched_farmhouse']],
  ['港町の煉瓦造りの店舗と教会がある広場','building',['brick_shopfront','stone_church']],
  ['田舎の木造校舎と診療所のある町','building',['wooden_schoolhouse','small_clinic']],
  ['山のログハウスと三階建ての宿','building',['log_cabin','three_story_inn']],
  ['川辺に柳と白樺を植える','tree',['weeping_willow','white_birch']],
  ['竹林と庭木の松がある庭園','tree',['bamboo_clump','garden_pine_niwaki']],
  ['南国の海辺に小型のヤシ','tree',['small_palm']],
  ['秋のイチョウ並木と果樹園','tree',['ginkgo_golden','low_fruit_tree']],
  ['氷の洞窟に氷塊、火山に溶岩の岩','rock',['ice_block','lava_rock']],
  ['鉱山の入口に鉱石の露頭と砂岩の岩場','rock',['ore_outcrop','sandstone_mass']],
  ['街道にトラックとパトカーと救急車が止まる','vehicle',['box_truck','patrol_car','ambulance_van']],
  ['駅に通勤電車が停まり、バイクが並ぶ','vehicle',['commuter_train_car','street_motorcycle']],
  ['港に帆船と小型飛行機と戦車','vehicle',['sailing_ship','light_aircraft','battle_tank']],
  ['畑の低い石垣','cover',['low_stone_wall']],
  ['工事現場の工事用柵と検問ゲート','barrier',['construction_barricade','checkpoint_gate']],
  ['戦場にタイヤの壁と折れた壁の瓦礫','cover',['tire_wall','broken_brick_wall']],
  ['広場に時計塔と記念碑、噴水つきの像','landmark',['clock_tower','memorial_obelisk','plaza_fountain_statue']],
  ['古い京都に五重塔、街外れに給水塔','landmark',['five_story_pagoda','riveted_water_tower']],
  ['国境の見張り台','tower',['wooden_watchtower']],
 ];
 for(const [request,role,ids] of cases){const keys=offered(request,role);for(const id of ids)assert.ok(keys.includes(keyOf(id)),`${request}: ${id} should be offered for ${role}`);}
});

test('requests for castles, towers, plants, cliffs, boats, trams and gates offer the matching world-set-4 models for each role',()=>{
 const offered=(request,role)=>selectModelContext(request,{roles:[role]}).models.map(m=>m.key);
 const cases=[
  ['石垣の上の日本の城と和風の商店長屋が並ぶ城下町','building',['castle_keep','nagaya_row']],
  ['都心の高層ビルと図書館、美術館のある文化地区','building',['glass_tower','library_building','art_museum']],
  ['古い駅舎と洋館、集合住宅のある港の町','building',['station_building','victorian_mansion','apartment_block']],
  ['赤煉瓦の倉庫と物流倉庫、総合病院、中世の酒場','building',['brick_warehouse','concrete_warehouse','hospital_building','timber_tavern']],
  ['桜の若木と紅葉したモミジのある公園','tree',['cherry_sapling','japanese_maple']],
  ['ポプラ並木と杉林、雪の積もったモミの山','tree',['lombardy_poplar','japanese_cedar','snowy_fir']],
  ['南国の海辺にココヤシと棕櫚','tree',['coconut_palm','windmill_palm']],
  ['荒野に立つ洞のある太い枯れ木','tree',['hollow_dead_oak']],
  ['田んぼの稲と刈り取った麦の束、ひまわり畑とコスモス','plant',['rice_plants','wheat_sheaf','sunflower_cluster','cosmos_patch']],
  ['寺の庭の藤棚と蓮池、水辺の葦、木性シダの茂る森','plant',['wisteria_pergola','lotus_patch','reed_clump','tree_fern']],
  ['峡谷の崖面と岩山、岩のアーチ','cliff',['cliff_face_panel','craggy_rock_mountain','natural_rock_arch']],
  ['荒野の巨石と張り出した岩棚、洞窟の石英の結晶群、墓石の列','rock',['megalith_boulder','rock_ledge','quartz_cluster','gravestone_row']],
  ['港に小舟と貨物船、救助ヘリコプター','vehicle',['rowboat','cargo_ship','rescue_helicopter']],
  ['街に路面電車と二階建てバス、畑にトラクター','vehicle',['tram','double_decker_bus','farm_tractor']],
  ['戦場の土のう陣地とコンテナの積み','cover',['sandbag_emplacement','stacked_containers']],
  ['牧場の柵の角と農場の門','barrier',['fence_corner','farm_gate']],
  ['工事現場の足場の櫓','tower',['scaffold_tower']],
  ['中世の城門と寺院の山門、岬の灯台、木造の風車','landmark',['castle_gate','temple_sanmon','striped_lighthouse','post_windmill']],
  ['遊園地の観覧車と街の電波塔','landmark',['ferris_wheel','radio_tower']],
 ];
 for(const [request,role,ids] of cases){const keys=offered(request,role);for(const id of ids)assert.ok(keys.includes(keyOf(id)),`${request}: ${id} should be offered for ${role}`);}
});

test('every world-set-5 model is offered for each of its two sample requests, and follows the pack rules (building 25 m, cover/barrier parts 2-5 m, cliffs 6-15 x 4-12 m)',()=>{
 const pack=MANIFEST.models.filter(m=>m.pack==='world-set-5');assert.equal(pack.length,64);
 const misses=[],breaks=[];
 for(const m of pack){
  const role=REGISTRY[m.id].role,[w,h,d]=m.size,long=Math.max(w,d);
  assert.equal(m.sampleRequests?.length,2,m.id);
  for(const request of m.sampleRequests){const keys=selectModelContext(request,{roles:[role]}).models.map(x=>x.key);if(!keys.includes(keyOf(m.id)))misses.push(`${m.id}: ${request}`);}
  if(role==='building'&&long>25)breaks.push(`${m.id} ${long}`);
  if(['cover','barrier'].includes(role)&&(long<2||long>5))breaks.push(`${m.id} ${long}`);
  if(role==='cliff'&&(long<6||long>15||h<4||h>12))breaks.push(`${m.id} ${m.size}`);
 }
 assert.deepEqual(misses,[]);assert.deepEqual(breaks,[]);
});

test('every world-set-6 prop and paper model is offered for each of its two sample requests, stays under 14 m and keeps names distinct from the older props',()=>{
 const pack=MANIFEST.models.filter(m=>m.pack==='world-set-6');assert.equal(pack.length,62);
 assert.equal(pack.filter(m=>REGISTRY[m.id].role==='paper').length,7);assert.equal(pack.filter(m=>REGISTRY[m.id].role==='prop').length,55);
 const misses=[],breaks=[];
 for(const m of pack){
  const role=REGISTRY[m.id].role;assert.equal(m.sampleRequests?.length,2,m.id);
  for(const request of m.sampleRequests){const keys=selectModelContext(request,{roles:[role]}).models.map(x=>x.key);if(!keys.includes(keyOf(m.id)))misses.push(`${m.id}: ${request}`);}
  if(m.size.some(v=>v>=14))breaks.push(`${m.id} ${m.size}`);
 }
 assert.deepEqual(misses,[]);assert.deepEqual(breaks,[]);
});

test('every world-set-7 model is offered for each of its two sample requests and follows the pack rules (size caps, building 25 m, parts 2-5 m, cliffs 6-14 x 4-12 m, crowns at most 0.7 of the height, shop sets 5 m)',()=>{
 const pack=MANIFEST.models.filter(m=>m.pack==='world-set-7');assert.equal(pack.length,80);
 const counts={};for(const m of pack){const role=REGISTRY[m.id].role;counts[role]=(counts[role]||0)+1;}
 assert.deepEqual(counts,{tower:6,tree:4,plant:20,building:12,cover:5,barrier:5,cliff:4,rock:4,prop:20});
 const misses=[],breaks=[];
 for(const m of pack){
  const role=REGISTRY[m.id].role,[w,h,d]=m.size,long=Math.max(w,d),cap=['building','landmark','tower'].includes(role)?45:14;
  assert.equal(m.sampleRequests?.length,2,m.id);
  for(const request of m.sampleRequests){const keys=selectModelContext(request,{roles:[role]}).models.map(x=>x.key);if(!keys.includes(keyOf(m.id)))misses.push(`${m.id}: ${request}`);}
  if(m.size.some(v=>v>=cap))breaks.push(`${m.id} over ${cap} m: ${m.size}`);
  if(role==='building'&&long>25)breaks.push(`${m.id} footprint ${long}`);
  if(['cover','barrier'].includes(role)&&(long<2||long>5))breaks.push(`${m.id} part length ${long}`);
  if(role==='cliff'&&(long<6||long>14||h<4||h>12))breaks.push(`${m.id} cliff ${m.size}`);
  if((role==='tree'||m.shrub)&&long>h*.7+.02)breaks.push(`${m.id} crown ${long} over 0.7 x ${h}`);
  if(m.limitWidth5&&w>5)breaks.push(`${m.id} width ${w}`);
 }
 assert.deepEqual(misses,[]);assert.deepEqual(breaks,[]);
});

test('every world-set-8 model is offered for each of its two sample requests and follows the pack rules (size caps, building 25 m, parts 2-5 m, crowns, shop sets 5 m, lamps are props)',()=>{
 const pack=MANIFEST.models.filter(m=>m.pack==='world-set-8');assert.equal(pack.length,52);
 const counts={};for(const m of pack){const role=REGISTRY[m.id].role;counts[role]=(counts[role]||0)+1;}
 assert.deepEqual(counts,{prop:41,building:3,plant:3,rock:3,cover:2});
 const misses=[],breaks=[];
 for(const m of pack){
  const role=REGISTRY[m.id].role,[w,h,d]=m.size,long=Math.max(w,d),cap=['building','landmark','tower'].includes(role)?45:14;
  assert.equal(m.sampleRequests?.length,2,m.id);
  for(const request of m.sampleRequests){const keys=selectModelContext(request,{roles:[role]}).models.map(x=>x.key);if(!keys.includes(keyOf(m.id)))misses.push(`${m.id}: ${request}`);}
  if(m.size.some(v=>v>=cap))breaks.push(`${m.id} over ${cap} m: ${m.size}`);
  if(role==='building'&&long>25)breaks.push(`${m.id} footprint ${long}`);
  if(['cover','barrier'].includes(role)&&(long<2||long>5))breaks.push(`${m.id} part length ${long}`);
  if((role==='tree'||m.shrub)&&long>h*.7+.02)breaks.push(`${m.id} crown ${long} over 0.7 x ${h}`);
  if(m.limitWidth5&&w>5)breaks.push(`${m.id} width ${w}`);
  if(['light','wall','door','window','bridge','slope','platform','climb'].includes(role))breaks.push(`${m.id} role ${role}`);
 }
 assert.equal(pack.filter(m=>m.limitWidth5).length,3);
 assert.deepEqual(misses,[]);assert.deepEqual(breaks,[]);
});

test('the world packs cover roles other than prop, so the catalogue no longer grows through props alone',()=>{
 const roles=new Set(MANIFEST.models.map(m=>REGISTRY[m.id].role));
 for(const role of ['building','tree','rock','vehicle','cover','barrier','landmark','tower','plant','cliff'])assert.ok(roles.has(role),role);
});

test('every world-set-9 model (bike shop and fish market gaps) is offered for each of its two sample requests, and the real shop requests offer them',()=>{
 const pack=MANIFEST.models.filter(m=>m.pack==='world-set-9');assert.equal(pack.length,19);
 const misses=[];
 for(const m of pack){
  assert.equal(m.sampleRequests?.length,2,m.id);assert.ok(Math.max(...m.size)<14&&m.size[0]<=5,m.id);
  for(const request of m.sampleRequests){const keys=selectModelContext(request,{roles:['prop']}).models.map(x=>x.key);if(!keys.includes(keyOf(m.id)))misses.push(`${m.id}: ${request}`);}
 }
 assert.deepEqual(misses,[]);
 const offered=(request,n=44)=>selectModelContext(request,{roles:['prop','vehicle'],maxModels:n}).models.map(x=>x.label);
 const bike=offered('夕方に開いている小さな自転車修理店。入口の近くで自転車を受け取り、奥の作業台で修理する。工具と部品の置き場が作業台の横にあり、入口から奥まで歩ける。');
 for(const label of ['自転車を載せた修理スタンド','工具を掛けたペグボード','部品ビンの棚'])assert.ok(bike.includes(label),`bike shop request offers ${label}`);
 const market=offered('朝の小さな魚市場。入口の通りから入って、奥の競り場まで歩いていける。氷と魚箱を扱う作業場所が横にある。');
 for(const label of ['氷を敷いた魚の陳列台','積み重ねた発泡の氷箱','段のある競り台'])assert.ok(market.includes(label),`fish market request offers ${label}`);
});
