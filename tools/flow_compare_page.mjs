// (2026-12-09, docs chapter 68) One page to look at the flow of play: for each representative sentence, the stage
// before (no flow step) and after, close views of each piece before / after, the card's line and the flow diagram.
// Reads output/play-flow-2026-12-09/{pictures,diagram,play} (tools/flow_capture.mjs, flow_diagram.mjs,
// flow_play_check.mjs) and writes output/play-flow-2026-12-09/index.html.
//   node tools/flow_compare_page.mjs
import fs from 'node:fs';
import path from 'node:path';
import { FLOW_SHOW_CASES } from './flow_diagram.mjs';

const dir = path.resolve(process.env.DIR || 'output/play-flow-2026-12-09');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const read = f => (fs.existsSync(path.join(dir, f)) ? JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) : null);
const ROLE = { key: '鍵', switch: 'スイッチ', door: '扉', bridge: '橋', chest: '宝箱' };
const MODE = { free: '自由', athletic: 'アスレチック', fps: 'FPS' };

const parts = [];
for (const [text, mode, seed, name] of FLOW_SHOW_CASES) {
  const after = read(`pictures/${name}-after.json`), play = read(`play/${name}/report.json`);
  const line = after?.flowLine?.replace(/^遊びの流れ/, '') || '';
  const close = (after?.close || []).map(c => `<figure class="pair"><figcaption>${esc(ROLE[c.role] || c.role)}（${esc(c.name)}）</figcaption>
    <div><img src="pictures/${esc(c.file.replace('-after-', '-before-'))}" alt="前"><span>前</span></div><div><img src="pictures/${esc(c.file)}" alt="後"><span>後</span></div></figure>`).join('');
  const rows = play ? `<ul class="play">${play.rows.map(r => `<li class="${r.ok ? 'ok' : 'ng'}">${r.ok ? '✓' : '×'} ${esc(r.what)}${r.said ? `　<q>${esc(r.said)}</q>` : ''}</li>`).join('')}</ul>` : '';
  parts.push(`<section><h2>${esc(MODE[mode])}・${esc(text)} <small>seed ${seed}</small></h2>
  <p class="line"><b>遊びの流れ</b> ${esc(line)}</p>
  <div class="wide"><div><img src="pictures/${name}-before.png" alt="前"><span>前（流れなし）</span></div><div><img src="pictures/${name}-after.png" alt="後"><span>後</span></div></div>
  <div class="diag"><img src="diagram/${name}.svg" alt="流れの図"><img class="card" src="pictures/${name}-card.png" alt="結果カード"></div>
  <div class="closes">${close}</div>
  ${play ? `<h3>テストプレイ（本物の入力で歩いた）</h3>${rows}` : ''}
</section>`);
}

fs.writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>遊びの流れ（第68章）前と後</title>
<style>
body{margin:0;background:#11141b;color:#e6e9ef;font-family:'Noto Sans JP','Yu Gothic',sans-serif;line-height:1.6}
main{max-width:1500px;margin:0 auto;padding:24px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:0 0 6px}h2 small{color:#8b95a7;font-weight:400}h3{font-size:14px;margin:14px 0 4px;color:#9fb0cc}
section{background:#181c25;border-radius:10px;padding:18px;margin:18px 0}
.line{margin:0 0 12px;color:#f3dfa6}.line b{background:rgba(242,193,78,.18);color:#f2c14e;padding:0 6px;border-radius:4px;font-size:12px;margin-right:6px}
img{max-width:100%;display:block;border-radius:6px}
.wide,.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}.wide span,.pair span{font-size:12px;color:#8b95a7}
.diag{display:flex;gap:12px;align-items:flex-start;margin:12px 0}.diag img{flex:1 1 auto;min-width:0;max-height:560px;object-fit:contain;object-position:left top}.diag img.card{flex:0 0 320px}
.closes{display:grid;grid-template-columns:repeat(auto-fit,minmax(560px,1fr));gap:14px}
figure{margin:0}figcaption{font-size:13px;color:#cfd6e2;margin-bottom:4px;grid-column:1/-1}
.play{list-style:none;padding:0;margin:0;font-size:13px}.play .ok{color:#7ee08d}.play .ng{color:#f3a45f}.play q{color:#cfd6e2}
p.note{color:#8b95a7;font-size:13px;margin:0}
</style></head><body><main>
<h1>遊びの流れ（第68章）：前と後</h1>
<p class="note">同じ文・同じ seed で、流れの段を外して作った物（前）と、流れを足した物（後）。どれも手元の読み取り（本当の AI は呼んでいない）。近い写真は前と後で同じ位置から撮った。流れの図は上から見た場所のつながり（太線＝スタートからの道、番号＝遊ぶ順）。</p>
${parts.join('\n')}
</main></body></html>`);
console.log(path.join(dir, 'index.html'));
