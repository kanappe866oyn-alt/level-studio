// (2026-12-09, docs chapter 69) One page that shows the before / after pictures of tools/vertical_capture.mjs side by
// side, with each case's sentence, title and 見る階 choice.   node tools/vertical_compare_page.mjs   (DIR)
import fs from 'node:fs';
import path from 'node:path';
import { VERTICAL_SHOW_CASES } from './vertical_cases.mjs';

const dir = path.resolve(process.env.DIR || 'output/vertical-2026-12-09');
const pic = path.join(dir, 'pictures');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const read = f => (fs.existsSync(path.join(pic, f)) ? JSON.parse(fs.readFileSync(path.join(pic, f), 'utf8')) : null);
const img = f => (fs.existsSync(path.join(pic, f)) ? `<img src="pictures/${f}" alt="${esc(f)}">` : '<div class="none">（なし）</div>');
const rows = VERTICAL_SHOW_CASES.map(([text, mode, seed, name]) => {
  const b = read(`${name}-before.json`), a = read(`${name}-after.json`);
  return `<section><h2>${esc(text)} <small>${esc(mode)} / seed ${seed}</small></h2>
  <div class="pair"><figure><figcaption>前：${esc(b?.title)}</figcaption>${img(`${name}-before.png`)}${fs.existsSync(path.join(pic, `${name}-before-view.png`)) ? img(`${name}-before-view.png`) : ''}</figure>
  <figure><figcaption>後：${esc(a?.title)}${a?.floorPicked ? `（見る階：${esc(a.floorPicked)}）` : a?.place ? `（${esc(a.place.name)}を近くから）` : ''}</figcaption>${img(`${name}-after.png`)}${img(`${name}-after-view.png`)}</figure></div></section>`;
}).join('\n');
fs.writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>高い所と地下（69章）前と後</title>
<style>body{font-family:system-ui,sans-serif;margin:24px;background:#f6f5f2;color:#222}h1{font-size:22px}h2{font-size:17px;margin:28px 0 8px}small{color:#777;font-weight:normal}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:16px}figure{margin:0}figcaption{font-size:14px;margin-bottom:6px}img{width:100%;display:block;margin-bottom:8px;border:1px solid #ccc}.none{color:#999;padding:20px}</style></head>
<body><h1>高い所と地下（docs 69章）：同じ文・同じ seed の前（f299cdd）と後</h1>
${rows}
</body></html>`);
console.log(path.join(dir, 'index.html'));
