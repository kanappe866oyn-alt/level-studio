import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { loadGLBGeometry, rewriteGLBJSON } from './load_glb_geometry.mjs';
import { measureVisibleModel } from '../src/core/modelSizing.js';

const root = 'output/model-expansion-intake';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// The number is a target height in metres unless a scale factor is explicitly
// provided. Every transformation is a uniform scale, never a distorted mesh.
const baseSelections = [
  ['suburban', 'building-type-a', '切妻の平屋住宅', 'building', 'house', 5, ['平屋住宅', '一戸建て', '住宅'], '切妻屋根と玄関・窓のある低層住宅。外観専用で内部は通行不可。'],
  ['suburban', 'building-type-e', '切妻の二階建て住宅', 'building', 'house', 6.8, ['二階建て住宅', '2階建て住宅', '住宅'], '切妻屋根と二層の窓がある住宅。外観専用で内部は通行不可。'],
  ['suburban', 'building-type-k', '縦長の二階建て住宅', 'building', 'house', 6.8, ['二階建て住宅', '2階建て住宅', '住宅'], '間口と奥行きの輪郭が異なる二階建て住宅。外観専用で内部は通行不可。'],
  ['suburban', 'building-type-q', '張り出しのある低層住宅', 'building', 'house', 5.5, ['低層住宅', '住宅', '一戸建て'], '玄関側に張り出しのある低層住宅。外観専用で内部は通行不可。'],
  ['nature', 'tree_oak', '広がる樹冠の広葉樹', 'tree', 'broadleaf-tree', 5, ['広葉樹', 'オーク', '樹木'], '太い幹と横に広がる葉の塊を持つ広葉樹。'],
  ['nature', 'tree_pineTallA_detailed', '枝葉が段状の針葉樹', 'tree', 'conifer-tree', 6, ['針葉樹', '松', '樹木'], '枝葉の段差と先細りの輪郭を持つ背の高い針葉樹。'],
  ['nature', 'tree_palmDetailedTall', '葉が広がるヤシの木', 'tree', 'palm-tree', 6, ['ヤシ', '椰子', 'ヤシの木'], '幹の上部から大きな葉が放射状に広がるヤシ。'],
  ['nature', 'plant_bushDetailed', '葉の塊が分かれた低木', 'plant', 'bush', 1.2, ['低木', '茂み', '植え込み'], '複数の葉の塊で輪郭を作る低い植栽。'],
  ['nature', 'flower_redC', '赤い花の株', 'plant', 'flower', .65, ['赤い花', '花株', '草花'], '茎と赤い花が読める立体的な花株。'],
  ['nature', 'crops_wheatStageB', '実った麦の株', 'plant', 'crop', 1, ['麦', '小麦', '農作物'], '穂を持つ複数の麦の茎。畑や農村の作物向け。'],
  ['nature', 'grass_large', '立体的な草むら', 'plant', 'grass', .5, ['草むら', '草束', '草'], '複数の草の刃が立ち上がる草むら。'],
  ['nature', 'cactus_tall', '枝分かれしたサボテン', 'plant', 'cactus', 1.8, ['サボテン', '砂漠の植物'], '柱状の幹から腕状の枝が分かれる背の高いサボテン。'],
  ['nature', 'rock_tallA', '縦長の岩塊', 'rock', 'rock', 2, ['縦長の岩', '岩塊', '岩石'], '上へ伸びる不規則な輪郭の岩。'],
  ['nature', 'rock_largeD', '横に広がる岩塊', 'rock', 'rock', 1.2, ['平たい岩', '岩塊', '岩石'], '幅と奥行きが広く、高さが低い岩。'],
  ['nature', 'tent_detailedOpen', '入口の開いたテント', 'prop', 'tent', 2.2, ['テント', 'キャンプ用テント'], '張り綱や入口のあるテント外観。内部は衝突箱近似のため通行保証なし。'],
  ['nature', 'campfire_stones', '焚き火の石囲い', 'prop', 'campfire-ring', null, ['焚き火の石囲い', 'キャンプファイア'], '石を円く並べた焚き火用の囲い。炎・発光・熱源は含まない。', 2],
  ['nature', 'log_stack', '積まれた薪', 'prop', 'log-stack', .8, ['薪', '薪の山', '丸太の束'], '切り口の見える複数の丸太を積んだ薪置き。'],
  ['nature', 'sign', '木製の案内看板', 'prop', 'sign', 1.5, ['案内看板', '木の看板', '標識'], '支柱と横長の板がある看板。文字は含まない。'],
  ['nature', 'statue_columnDamaged', '欠けた石柱', 'prop', 'stone-column', 2.8, ['欠けた石柱', '石柱', '遺跡の柱'], '基部と柱頭、欠けた部分がある石の柱。遺跡や庭園の装飾向け。'],
  ['nature', 'statue_ring', '輪のある石の彫刻', 'prop', 'sculpture', 2.4, ['輪の彫刻', '石の彫刻', 'モニュメント'], '台座と上部の輪を持つ石造の装飾。輪の内部は衝突箱近似のため通行保証なし。'],
  ['nature', 'canoe', '木製カヌー', 'prop', 'canoe', .6, ['カヌー', '小舟', 'ボート'], '細長い船体と中のくぼみがあるカヌー。乗船・移動機能はない。'],
  ['suburban', 'fence', '木製の直線フェンス', 'prop', 'fence', 1.05, ['直線フェンス', '木製フェンス', '木柵'], '板と支柱のある短い直線の柵。必要なら複数を並べて境界にする。'],
  ['suburban', 'fence-low', '低い囲いフェンス', 'prop', 'fence', .65, ['低い囲いフェンス', '囲い柵', '木柵'], '短い直線柵ではなく、三方向を囲う低いフェンス。庭先の囲い向け。'],
  ['suburban', 'planter', '長方形のプランター', 'prop', 'planter', .55, ['プランター', '植木鉢', '花壇容器'], '長方形の容器と植栽を組み合わせた屋外用プランター。'],
];

const spaceSelections = [
  ['space', 'satelliteDish_detailed', 'SF観測用パラボラアンテナ', 'prop', 'satellite-dish', 2.5, ['パラボラアンテナ', '観測アンテナ', '衛星アンテナ'], '台座と皿状の反射面を持つ観測・通信用設備。自動追尾や通信機能はない。'],
  ['space', 'machine_generator', 'SF発電装置', 'prop', 'generator', 1.3, ['SF発電装置', '発電機', '発電装置'], '本体・支持部・上部の凹凸がある近未来の機械設備。実際の発電機能はない。'],
  ['space', 'machine_wireless', 'SF無線通信装置', 'prop', 'wireless-machine', 1.7, ['無線通信装置', '通信装置', '無線機'], '上部の通信部と箱形の本体を持つ近未来の通信設備。'],
  ['space', 'desk_computer', 'SFコンピューター操作卓', 'prop', 'computer-console', 1, ['コンピューター操作卓', '操作卓', 'コンソール'], '斜めの操作面と画面を持つ据え置き式の操作卓。画面の操作・発光は別設定。'],
  ['space', 'barrels_rail', '固定枠付きSFタンク群', 'prop', 'barrel-rack', 1, ['固定枠付きタンク', 'タンク群', 'ドラム缶ラック'], '複数の容器とそれらを固定する枠を組み合わせた設備小物。'],
  ['space', 'rover', '小型探査ローバー', 'vehicle', 'rover', 1, ['探査ローバー', 'ローバー', '探査車'], '車輪と観測部のある小型の探査車外観。運転・移動機能はない。'],
  ['space', 'rock_crystals', '結晶のある岩群', 'rock', 'crystal-rock', 1.2, ['結晶のある岩', '結晶岩', '鉱石'], '複数の岩と結晶がまとまった装飾。異星の地表・洞窟の鉱物向け。'],
  ['space', 'hangar_smallA', 'SF小型格納庫の外観', 'building', 'hangar', 5, ['小型格納庫', 'SF格納庫', '格納庫'], '機械的な輪郭と開口が見える格納庫の外観。外観専用で内部通行は保証しない。'],
];
const spaceOnly = process.argv.includes('--space-only');
const selections = spaceOnly ? spaceSelections : baseSelections;

await mkdir(`${root}/models`, { recursive: true });
await mkdir(`${root}/licenses`, { recursive: true });
const archives = {}, sources = {}, licenses = {};
for (const pack of [...new Set(selections.map(row => row[0]))]) {
  archives[pack] = unzipSync(new Uint8Array(await readFile(`${root}/${pack}.zip`)), { filter: file => /\.glb$|\.png$|License\.txt$/.test(file.name) });
  const license = archives[pack]['License.txt'];
  if (!license || !/CC0/i.test(Buffer.from(license).toString('utf8')) || !/Kenney/i.test(Buffer.from(license).toString('utf8'))) throw new Error(`Unverified licence: ${pack}`);
  await writeFile(`${root}/licenses/${pack}.txt`, license);
  sources[pack] = JSON.parse(await readFile(`${root}/${pack}.source.json`, 'utf8'));
  licenses[pack] = { path: `${root}/licenses/${pack}.txt`, sha256: hash(license), spdx: 'CC0-1.0' };
}
const models = [];
for (const [pack, file, label, recommendedRole, family, targetHeight, aliases, description, fixedFactor] of selections) {
  const archive = archives[pack], entry = Object.keys(archive).find(p => p.endsWith(`/${file}.glb`));
  if (!entry) throw new Error(`Missing GLB: ${pack}/${file}`);
  const original = Buffer.from(archive[entry]);
  const gltf = JSON.parse(original.subarray(20, 20 + original.readUInt32LE(12)));
  if ((gltf.buffers || []).some(buffer => buffer.uri)) throw new Error(`External geometry buffer: ${entry}`);
  let imagesEmbedded = 0;
  for (const image of gltf.images || []) if (image.uri && !image.uri.startsWith('data:')) {
    const imagePath = path.posix.normalize(path.posix.join(path.posix.dirname(entry), image.uri)), data = archive[imagePath];
    if (!data || !/\.png$/i.test(imagePath) || data.length > 5_000_000) throw new Error(`Unresolved PNG: ${imagePath}`);
    image.uri = `data:image/png;base64,${Buffer.from(data).toString('base64')}`; imagesEmbedded++;
  }
  const bytes = imagesEmbedded ? rewriteGLBJSON(original, gltf) : original;
  const scene = await loadGLBGeometry(bytes), bounds = measureVisibleModel(scene);
  if (!bounds || bounds.size.some(v => !Number.isFinite(v) || v <= 0)) throw new Error(`Invalid measured dimensions: ${entry}`);
  const factor = fixedFactor || targetHeight / bounds.size[1];
  let meshes = 0, triangles = 0, vertices = 0;
  scene.traverse(child => { if (child.isMesh) { meshes++; vertices += child.geometry.attributes.position.count; triangles += (child.geometry.index?.count || child.geometry.attributes.position.count) / 3; } });
  const outputPath = `${root}/models/${pack}--${file}.glb`;
  await writeFile(outputPath, bytes);
  const reread = await loadGLBGeometry(await readFile(outputPath));
  const remeasured = measureVisibleModel(reread);
  if (remeasured.size.some((v, axis) => Math.abs(v - bounds.size[axis]) > 1e-6)) throw new Error(`GLTFLoader reread changed bounds: ${outputPath}`);
  models.push({ key: `${pack}/${file}`, path: outputPath, recommendedRole, label, description, category: recommendedRole === 'prop' ? 'outdoor' : recommendedRole, family, aliases, pack, file, source: sources[pack].source, license: 'CC0-1.0', licenseFile: licenses[pack].path, sha256: hash(bytes), sourceSha256: hash(original), bytes: bytes.length, imagesEmbedded, externalImageReferences: false, nativeMaterials: true, materialCount: gltf.materials?.length || 0, textureCount: gltf.textures?.length || 0, sourceBounds: bounds, factor, size: bounds.size.map(v => v * factor), scaleBasis: fixedFactor ? `元モデルを全軸${factor}倍に一様拡大。厳密な製品寸法ではない。` : `人の身長約1.8mと用途を目安に高さ${targetHeight}mへ一様拡大。厳密な製品寸法ではない。`, front: 'unverified', ...(recommendedRole === 'building' ? { interiorWalkable: false, note: '外観専用。元の材質を保持し、旧建物の壁・屋根スロットを無条件に適用しない。内部を要求された場合は別途床・壁・開口を生成する。' } : {}), verification: { loader: 'three.js GLTFLoader through loadGLBGeometry', geometryOnlyInspectionCopy: true, measuredTwice: true, meshes, triangles, vertices, materialsPreservedInFile: true, imagePixelsRendered: false } });
  for (const candidate of [scene, reread]) candidate.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material?.dispose(); } });
  console.log(`${recommendedRole}: ${label} [${bounds.size.map(v => +(v * factor).toFixed(3)).join(', ')}]m`);
}
const manifest = { version: 1, created: new Date().toISOString(), sourceType: 'downloaded CC0 models, not AI-authored geometry', sources, licenses, models, totalModels: models.length, registration: 'not registered; parent must append stable IDs and integrate generation', scope: 'Original GLB geometry and materials preserved. External PNG dependencies embedded into GLB JSON data URIs. GLTFLoader geometry inspection and reread completed; image pixel rendering is not claimed. Directions are intentionally unverified.' };
await writeFile(`${root}/${spaceOnly ? 'manifest-space' : 'manifest'}.json`, JSON.stringify(manifest, null, 2));
console.log(`Manifest: ${models.length} validated models`);
