import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { unzipSync } from 'three/addons/libs/fflate.module.js';
import { measureVisibleModel } from '../src/core/modelSizing.js';
import { loadGLBGeometry, rewriteGLBJSON } from './load_glb_geometry.mjs';
import nodePath from 'node:path';
import { Vector3 } from 'three';

// Stable IDs: append after the two original prop models. Source names remain
// traceable; no existing model, ID or saved scene is replaced.
const selections = [
  ['furniture', 'benchCushionLow', '背なしベンチ', 'クッションのある小型の長椅子', 'seat', .45],
  ['furniture', 'chair', '木製椅子', '背もたれと脚のある椅子', 'seat', .9],
  ['furniture', 'chairDesk', '事務椅子', 'デスクと組み合わせる椅子', 'seat', .95],
  ['furniture', 'loungeSofa', 'ソファ', '複数人用のクッション付きソファ', 'seat', .8],
  ['furniture', 'loungeChairRelax', 'ラウンジチェア', '休憩用の一人掛け椅子', 'seat', .9],
  ['furniture', 'table', 'テーブル', '天板と脚のある長方形テーブル', 'table', .75],
  ['furniture', 'tableRound', '丸テーブル', '円形の天板と支持部', 'table', .75],
  ['furniture', 'tableCoffee', 'ローテーブル', 'ソファの前に置く低いテーブル', 'table', .4],
  ['furniture', 'desk', 'デスク', '作業用の机。モニターやノートPCを天板に載せる', 'table', .75],
  ['furniture', 'deskCorner', 'コーナーデスク', '角に置くL字形の机', 'table', .75],
  ['furniture', 'stoolBar', 'バースツール', 'カウンター用の背の高い椅子', 'seat', .8],
  ['furniture', 'bookcaseOpen', 'オープン本棚', '棚板のある収納家具。普通の箱の代用にはしない', 'storage', 1.8],
  ['furniture', 'cabinetTelevisionDoors', '扉付きキャビネット', '低い収納家具。テレビ台にも使用', 'storage', .6],
  ['furniture', 'bedSingle', 'シングルベッド', '枕と寝具のある一人用ベッド', 'bed', .65],
  ['furniture', 'bedDouble', 'ダブルベッド', '枕と寝具のある二人用ベッド', 'bed', .65],
  ['furniture', 'lampRoundFloor', 'フロアランプ', '床に立てる照明器具。実際の発光は別設定', 'fixture', 1.5],
  ['furniture', 'lampRoundTable', '卓上ランプ', '机の上に置く照明器具。実際の発光は別設定', 'desktop', .45],
  ['furniture', 'plantSmall1', '小さな鉢植え', '卓上や棚に置く鉢付きの植物', 'desktop', .3],
  ['furniture', 'pottedPlant', '床置きの鉢植え', '室内の隅などへ置く鉢付きの植物', 'fixture', .9],
  ['furniture', 'trashcan', 'ごみ箱', '床に置く円筒形のごみ箱', 'fixture', .6],
  ['furniture', 'computerScreen', 'モニター', '台付きのコンピューター画面。机の上へ置く', 'desktop', .45],
  ['furniture', 'computerKeyboard', 'キーボード', '薄い入力機器。机の上へ置く', 'desktop', null],
  ['furniture', 'laptop', 'ノートPC', '開いたノートパソコン。机の上へ置く', 'desktop', .25],
  ['furniture', 'kitchenFridge', '冷蔵庫', '縦長の扉付き家電', 'appliance', 1.8],
  ['furniture', 'kitchenStove', 'コンロ付き調理台', '天板にコンロのあるキッチン設備', 'appliance', .9],
  ['furniture', 'kitchenSink', 'キッチン流し台', 'シンクと蛇口のあるキッチン設備', 'appliance', 1],
  ['furniture', 'kitchenCoffeeMachine', 'コーヒーマシン', '卓上のコーヒー機器', 'desktop', .4],
  ['furniture', 'cardboardBoxClosed', '段ボール箱', '閉じた梱包箱', 'storage', .5],
  ['furniture', 'coatRackStanding', 'コート掛け', '床に立てるハンガーラック', 'fixture', 1.7],
  ['furniture', 'bathroomSink', '洗面台', '洗面器と蛇口のある設備', 'appliance', .95],
  ['furniture', 'toilet', 'トイレ', '便座とタンクのある便器', 'appliance', .8],
  ['furniture', 'televisionModern', '薄型テレビ', '低い家具の上へ置く画面', 'desktop', .65],
  ['factory', 'machine', '産業機械', 'パネルと接続口のある機械設備', 'machine', null],
  ['factory', 'machine-window', '窓付き産業機械', '内部を見せる窓のある機械設備', 'machine', null],
  ['factory', 'machine-bed', '作業用機械台', '作業面のある機械設備', 'machine', null],
  ['factory', 'conveyor-long', '長いコンベヤー', '搬送用ベルト。歩行床ではなく装飾設備', 'machine', null],
  ['factory', 'conveyor-corner', '曲がるコンベヤー', '搬送用ベルトの曲がり部分。歩行床ではない', 'machine', null],
  ['factory', 'hopper-high-round', '丸型ホッパー', '脚と投入部のある高い設備', 'machine', null],
  ['factory', 'crane', '工場用クレーン', '大きな支持枠と吊り機構。通過用の門には使わない', 'machine', null],
  ['factory', 'robot-arm-a', 'ロボットアーム', '台座と関節のある作業機械。静止状態', 'machine', null],
  ['factory', 'screen-panel-wide', '操作パネル', '横長の画面と操作面のある設備', 'machine', null],
  ['factory', 'screen-small', '小型操作画面', '設備の操作用画面', 'machine', null],
  ['factory', 'pipe-large-long', '直線配管', '工場設備の太い直線パイプ', 'fitting', null],
  ['factory', 'pipe-large-bend', '曲がる配管', '工場設備の太い曲がりパイプ', 'fitting', null],
  ['factory', 'pipe-large-valve', 'バルブ付き配管', 'バルブと接続部のあるパイプ', 'fitting', null],
  ['factory', 'lever-single', '操作レバー', '台付きのレバー。ゲーム上のswitchではない', 'fitting', null],
  ['factory', 'warning-traffic', '工事用バリケード', '警告用の立て看板・障害物', 'fixture', null],
  ['factory', 'box-large', '工業用収納箱', '補強のある大きな梱包箱', 'storage', null],
];
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const save = (path, value) => writeFile(path, JSON.stringify(value, null, 2) + '\n');
const archives = {}, sources = {};
await mkdir('public/licenses/model-library', { recursive: true });
for (const pack of ['furniture', 'factory']) {
  archives[pack] = unzipSync(new Uint8Array(await readFile(`output/model-library-intake/${pack}.zip`)), { filter: file => /\.glb$|\.png$|License\.txt$/.test(file.name) });
  const license = Buffer.from(archives[pack]['License.txt']).toString('utf8');
  if (!/CC0|Creative Commons Zero/i.test(license) || !/Kenney/i.test(license)) throw new Error('Expected Kenney CC0 licence');
  await writeFile(`public/licenses/model-library/${pack}.txt`, license);
  sources[pack] = await json(`output/model-library-intake/${pack}.source.json`);
}
const dimensions = await json('src/data/model_dimensions.json'), calibration = await json('src/data/model_calibration.json'), assets = await json('src/assets.json');
const library = await json('src/data/model_library.json');
const families = [
  ['bench', ['benchCushionLow'], ['ベンチ', '長椅子']], ['chair', ['chair', 'chairDesk', 'loungeChairRelax'], ['椅子', 'チェア']],
  ['sofa', ['loungeSofa'], ['ソファ', 'ソファー']], ['table', ['table', 'tableRound', 'tableCoffee'], ['テーブル']],
  ['desk', ['desk', 'deskCorner'], ['デスク', '机']], ['stool', ['stoolBar'], ['スツール']],
  ['bookcase', ['bookcaseOpen'], ['本棚', '書棚']], ['bed', ['bedSingle', 'bedDouble'], ['ベッド']],
  ['conveyor', ['conveyor-long', 'conveyor-corner'], ['コンベヤー', 'コンベア']], ['pipe', ['pipe-large-long', 'pipe-large-bend', 'pipe-large-valve'], ['配管', 'パイプ']],
  ['machine', ['machine', 'machine-window', 'machine-bed'], ['産業機械']], ['monitor', ['computerScreen'], ['モニター', 'モニタ']],
];
for (const [index, [pack, file, label, description, category, targetHeight]] of selections.entries()) {
  const variant = index + 3, entry = Object.keys(archives[pack]).find(p => p.endsWith(`/${file}.glb`));
  if (!entry) throw new Error(`Missing ${pack}/${file}`);
  const original = Buffer.from(archives[pack][entry]), gltf = JSON.parse(original.subarray(20, 20 + original.readUInt32LE(12)));
  let imagesEmbedded = 0;
  for (const image of gltf.images || []) if (image.uri && !image.uri.startsWith('data:')) {
    const imagePath = nodePath.posix.normalize(nodePath.posix.join(nodePath.posix.dirname(entry), image.uri));
    const data = archives[pack][imagePath];
    if (!data || !/\.png$/i.test(imagePath) || data.length > 5_000_000) throw new Error(`Missing bounded PNG: ${imagePath}`);
    image.uri = `data:image/png;base64,${Buffer.from(data).toString('base64')}`; imagesEmbedded++;
  }
  if ((gltf.buffers || []).some(buffer => buffer.uri)) throw new Error(`External buffer: ${entry}`);
  const bytes = imagesEmbedded ? rewriteGLBJSON(original, gltf) : original;
  const scene = await loadGLBGeometry(bytes), measured = measureVisibleModel(scene);
  if (!measured) throw new Error(`Cannot measure ${entry}`);
  const factor = targetHeight ? targetHeight / measured.size[1] : pack === 'factory' ? 2 : 1;
  const supportTriangles = [];
  if (['table', 'storage'].includes(category)) scene.traverse(child => {
    if (!child.isMesh) return;
    const position = child.geometry.attributes.position, indices = child.geometry.index;
    for (let i = 0; i < (indices?.count || position.count); i += 3) {
      const points = [0, 1, 2].map(k => new Vector3().fromBufferAttribute(position, indices ? indices.getX(i + k) : i + k).applyMatrix4(child.matrixWorld));
      if (!points.every(p => Math.abs(p.y - (measured.minY + measured.size[1])) < measured.size[1] * .0001)) continue;
      const normal = points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0]));
      if (normal.y <= 1e-10) continue;
      supportTriangles.push(points.map(p => [(p.x - measured.center[0]) / measured.size[0], (p.z - measured.center[2]) / measured.size[2]]));
    }
  });
  const path = `/prop/${variant}.glb`, sha256 = createHash('sha256').update(bytes).digest('hex');
  await writeFile(`public${path}`, bytes); dimensions[path] = measured;
  calibration[`prop/${variant}`] = { factor, note: `${label}。${description}。元の複数材質を保持するためmaterial=0、colorは省略。` };
  const family = families.find(([, files]) => files.includes(file));
  library[`prop/${variant}`] = { label, description, category, family: family?.[0] || file, aliases: [...new Set([label, ...(family?.[2] || [])])], ...(supportTriangles.length ? { supportTriangles } : {}), pack, file, source: sources[pack].source, sha256, sourceSha256: createHash('sha256').update(original).digest('hex'), imagesEmbedded, bytes: bytes.length, nativeMaterials: true };
  scene.traverse(child => { if (child.isMesh) { child.geometry.dispose(); child.material?.dispose(); } });
  console.log(`${variant}: ${label} [${measured.size.map(v => +(v * factor).toFixed(2)).join(',')}]`);
}
assets.SEMANTIC_PREFABS.prop.variants = Math.max(assets.SEMANTIC_PREFABS.prop.variants, selections.length + 2);
await save('src/assets.json', assets); await save('src/data/model_dimensions.json', dimensions); await save('src/data/model_calibration.json', calibration); await save('src/data/model_library.json', library);
await save('public/licenses/model-library/sources.json', sources);
