// Rewrites docs/model-inventory.md (the "what already exists" table used to avoid duplicate models)
// from the shipped catalogue. Run: node tools/build_model_inventory.mjs
import { readFile, writeFile, access } from 'node:fs/promises';
import { getModelDefault } from '../src/core/modelCatalog.js';
import { getModelInfo } from '../src/core/modelLibrary.js';

const read = async p => JSON.parse(await readFile(p, 'utf8'));
const DIMENSIONS = await read('src/data/model_dimensions.json'), ASSETS = await read('src/assets.json'), CATALOG = await read('src/data/asset_catalog.json');
const ROLES = ['terrain', 'platform', 'slope', 'cliff', 'cover', 'tower', 'climb', 'barrier', 'tree', 'rock', 'plant', 'vehicle', 'ball', 'paper', 'landmark', 'bounce', 'building', 'prop'];
// Looks of old models that carry no catalogue entry, noted by eye from viewer renders (2026-11-03).
const LEGACY_NOTES = {
  'cover/7': '輸送コンテナ（長い方）', 'cover/8': '輸送コンテナ（短い方）', 'cover/9': '土のうを積んだ低い壁',
  'landmark/1': '葉の茂る一本の巨木', 'landmark/2': '胸壁のある細い石の見張り塔',
  'vehicle/1': '白いハッチバックの乗用車', 'vehicle/2': '水色のセダンの乗用車',
  'tree/1': '針葉樹（もみ）', 'tree/4': '小さな針葉樹', 'tree/6': '赤い葉の広葉樹', 'tree/8': '赤い葉の広葉樹', 'tree/9': '葉のない枯れ木', 'tree/10': '葉のない枯れ木', 'tree/11': '大きなキノコ（赤紫）', 'tree/12': '大きなキノコ（緑）',
  'building/1': '灰青色の三階建てビル', 'building/2': '赤い屋根の小さな平屋', 'building/3': '青緑の金属壁の倉庫', 'building/4': '縞の日よけがある二階建ての店舗', 'building/5': '灰色の瓦屋根の二階建て住宅', 'building/6': 'ポーチのある木造の住宅',
};
const fmt = v => +v.toFixed(2);
const exists = async p => access(p).then(() => true, () => false);
const rows = new Map(ROLES.map(role => [role, []]));
for (const role of ROLES) {
  for (let n = 1; n <= ASSETS.SEMANTIC_PREFABS[role].variants; n++) {
    const key = `${role}/${n}`, dims = getModelDefault(role, n)?.size;
    if (!DIMENSIONS[`/${key}.glb`] || !dims || !await exists(`public/${key}.glb`)) continue;
    const info = getModelInfo(role, n);
    rows.get(role).push({ key, name: info?.label ?? (LEGACY_NOTES[key] ? `${LEGACY_NOTES[key]} ※旧収録の目視メモ` : '(旧収録・名称と外観の記録なし)'), size: dims.map(fmt).join('×'), family: info?.family ?? '', pack: info?.pack ?? '旧収録' });
  }
}
const total = [...rows.values()].reduce((sum, list) => sum + list.length, 0), jp = role => CATALOG[role]?.display_name_ja ?? role;
const out = [`# 現在の3Dモデル一覧（重複を避けるための在庫表）`, '', `作成: ${new Date().toISOString().slice(0, 10)}（\`node tools/build_model_inventory.mjs\` で再生成）。実GLBは ${total} 点。寸法は 幅×高さ×奥行 (m)。`, '', '## 役(role)ごとの点数', '', '| role | 日本語名 | 点数 |', '|---|---|---|'];
for (const role of ROLES) out.push(`| ${role} | ${jp(role)} | ${rows.get(role).length} |`);
out.push('', '## モデル別', '');
for (const role of ROLES) {
  out.push(`### ${role}（${jp(role)}） ${rows.get(role).length}点`, '', '| 番号 | 名称 | 寸法(m) | ファミリー | パック |', '|---|---|---|---|---|');
  for (const r of rows.get(role)) out.push(`| ${r.key} | ${r.name} | ${r.size} | ${r.family} | ${r.pack} |`);
  out.push('');
}
const modelless = Object.entries(ASSETS.SEMANTIC_PREFABS).filter(([role, prefab]) => !prefab.hasModel).map(([role]) => `${role}（${jp(role)}）`);
out.push('## 3Dモデルを持たない役（現在は箱などの図形で表示）', '', modelless.join('、'), '');
await writeFile('docs/model-inventory.md', out.join('\n'));
console.log(`inventory: ${total} GLBs`, Object.fromEntries(ROLES.map(role => [role, rows.get(role).length])));
