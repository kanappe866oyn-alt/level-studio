# Builds deliverables/2026-11-14-breadth-audit/index.html from the breadth audit: the 40 requests
# (tools/diorama_breadth_prompts.mjs), what was built with the local and the AI reading and their pictures
# (output/breadth-2026-11-14/local|ai, tools/diorama_breadth_capture.mjs), and the judgments and candidates
# (tools/diorama_breadth_judgments.mjs). Also writes the tallies to output/breadth-2026-11-14/summary.json.
#   python tools/build_breadth_page.py
import json, os, subprocess, html
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUN = os.path.join(ROOT, 'output', 'breadth-2026-11-14')
OUT = os.path.join(ROOT, 'deliverables', '2026-11-14-breadth-audit')
os.makedirs(os.path.join(OUT, 'img'), exist_ok=True)
data = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', """
const p = await import('./tools/diorama_breadth_prompts.mjs');
const j = await import('./tools/diorama_breadth_judgments.mjs');
const { LAYOUTS } = await import('./src/diorama/layouts.js');
const { THEMES } = await import('./src/diorama/themes.js');
const names = Object.fromEntries(Object.entries(LAYOUTS).flatMap(([m, l]) => Object.entries(l).map(([id, d]) => [m + '/' + id, d.name])));
console.log(JSON.stringify({ prompts: p.BREADTH_PROMPTS, judgments: j.BREADTH_JUDGMENTS, candidates: j.BREADTH_CANDIDATES, names, themes: Object.fromEntries(Object.entries(THEMES).map(([id, t]) => [id, t.name])) }));
"""], cwd=ROOT, encoding='utf8'))
runs = {k: {r['id']: r for r in json.load(open(os.path.join(RUN, k, 'report.json'), encoding='utf8'))['rows']} for k in ['local', 'ai']}
MODE = {'fps': 'FPS', 'free': '自由', 'athletic': 'アスレチック'}
SYM = {'o': '○', 't': '△', 'x': '×'}
CAUSE = {'words': '言葉が拾えていない', 'noType': '合う型がない', 'noWorld': '合う世界観がない', 'scale': '大きさ・規模に応えられない', 'play': '遊び方に応えられない', 'other': 'その他'}
TAG = {'out': '世界観にない', 'scale': '大きさ', 'play': '遊び方', 'nomode': 'モードなし', 'short': '短い', 'long': '長い'}

def crop(src, dst):
    im = Image.open(src).convert('RGB'); w, h = im.size
    im = im.crop((int(w * 0.17), int(h * 0.08), int(w * 0.83), int(h * 0.86)))
    im.thumbnail((640, 500)); im.save(dst, quality=82)

def built(r):
    b = (r or {}).get('built') or {}
    q = b.get('request', {})
    bp = q.get('blueprint') or {}
    mood = {'sunset': '夕暮れ', 'night': '夜', 'morning': '朝'}.get(bp.get('mood') or q.get('mood') or '', '')
    return f"{MODE.get(b.get('mode'), '?')}｜{data['names'].get(str(b.get('mode')) + '/' + str(q.get('layout')), q.get('layout'))}｜{data['themes'].get(b.get('theme'), b.get('theme'))}{('｜' + mood) if mood else ''}"

# tallies
J = data['judgments']
count = {k: {'o': [0] * 4, 't': [0] * 4, 'x': [0] * 4} for k in ['local', 'ai']}
for jid, j in J.items():
    for k in ['local', 'ai']:
        for i, m in enumerate(j[k]['marks']): count[k][m][i] += 1
causes = {c: [i for i, j in J.items() if c in j['causes']] for c in CAUSE}
fail = [i for i, j in J.items() if j['causes']]
allok = [i for i, j in J.items() if not j['causes']]
summary = {'count': count, 'causes': causes, 'failing': len(fail), 'allOk': allok, 'candidates': data['candidates']}
json.dump(summary, open(os.path.join(RUN, 'summary.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)

h = []
h.append('''<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>生成の幅の点検</title><style>
:root{--bg:#f5f4f0;--fg:#1d1d1f;--muted:#5d5d63;--line:#d9d6cf;--card:#fff;--ok:#1f7a4d;--mid:#a35400;--ng:#b3261e}
@media (prefers-color-scheme:dark){:root{--bg:#17181b;--fg:#ececee;--muted:#a2a2aa;--line:#34353a;--card:#202125;--ok:#5cc794;--mid:#f0a35a;--ng:#ff8a80}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.7 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif}
main{max-width:1240px;margin:0 auto;padding:28px 16px 64px}h1{font-size:24px;margin:0 0 6px}h2{font-size:19px;margin:36px 0 10px;padding-top:16px;border-top:1px solid var(--line)}
p.lead{color:var(--muted);margin:0 0 8px}table{width:100%;border-collapse:collapse;margin-top:10px;background:var(--card);border:1px solid var(--line)}
th,td{text-align:left;vertical-align:top;padding:7px 9px;border-bottom:1px solid var(--line);font-size:14px}th{background:color-mix(in srgb,var(--line) 35%,transparent)}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:8px}@media (max-width:760px){.row2{grid-template-columns:1fr}}
figure{margin:0;background:var(--card);border:1px solid var(--line);border-radius:8px;overflow:hidden}figure img{display:block;width:100%;height:auto}
figcaption{padding:6px 10px;font-size:13px;color:var(--muted)}.m{font-weight:700}.o{color:var(--ok)}.t{color:var(--mid)}.x{color:var(--ng)}
.req{margin:26px 0 6px;font-size:16px}.tag{display:inline-block;font-size:11px;border:1px solid var(--line);border-radius:10px;padding:0 7px;margin-left:4px;color:var(--muted)}
code{font-size:13px}</style></head><body><main>''')
h.append('<h1>生成の幅の点検（2026-11-14）</h1>')
h.append('<p class="lead">初めて触る人が書きそうな依頼文40件（FPS 12・自由 14・アスレチック 14）を、型や世界観の言葉を見ずに先に書いて保存し（<code>tools/diorama_breadth_prompts.mjs</code>）、手元の読み取りとAIの読み取りの両方で実際に生成して撮影しました（5174番の開発サーバー、1600×1000の窓、モードのボタンは押さない）。判定は画像を見て1件ずつ行いました。今回は調べて分けるところまでで、生成の中身は変えていません。</p>')
h.append('<p class="lead">判定の4項目：①モード ②型（遊び方や形） ③世界観と見た目 ④無視された部分（○＝ほぼ無視なし、△＝一部、×＝主な部分を無視）。</p>')
h.append('<h2>まとめ</h2><table><tr><th></th><th>①モード ○/△/×</th><th>②型</th><th>③世界観</th><th>④無視なし</th></tr>')
for k, label in [('local', '手元の読み取り'), ('ai', 'AIの読み取り')]:
    c = count[k]
    h.append(f'<tr><td>{label}</td>' + ''.join(f'<td>{c["o"][i]} / {c["t"][i]} / {c["x"][i]}</td>' for i in range(4)) + '</tr>')
h.append('</table>')
h.append(f'<p class="lead">4項目すべて○だったのは {len(allok)}件（{"・".join(allok)}）。残り{len(fail)}件に何らかの外れがあります。</p>')
h.append('<h2>外れた原因（1件に複数あり）</h2><table><tr><th>原因</th><th>件数</th><th>依頼</th></tr>')
for c, label in CAUSE.items():
    h.append(f'<tr><td>{label}</td><td>{len(causes[c])}</td><td>{"・".join(causes[c])}</td></tr>')
h.append('</table>')
h.append('<h2>次に足すとよいもの（救える依頼の件数の多い順）</h2><table><tr><th>候補</th><th>救える件数</th><th>依頼</th></tr>')
for cand in sorted(data['candidates'], key=lambda c: -len(c['ids'])):
    h.append(f'<tr><td>{html.escape(cand["name"])}</td><td>{len(cand["ids"])}</td><td>{"・".join(cand["ids"])}</td></tr>')
h.append('</table>')
h.append('<h2>1件ごと</h2>')
for p in data['prompts']:
    i = p['id']; j = J[i]
    tags = ''.join(f'<span class="tag">{TAG[t]}</span>' for t in p['tags'])
    h.append(f'<p class="req"><b>{i}</b>（意図：{MODE[p["intent"]]}）{tags}<br>「{html.escape(p["text"])}」</p>')
    figs = []
    for k, label in [('local', '手元'), ('ai', 'AI')]:
        src = os.path.join(RUN, k, i + '.png')
        if os.path.exists(src): crop(src, os.path.join(OUT, 'img', f'{i}-{k}.jpg'))
        r = j[k]
        marks = ''.join(f'<span class="m {m}">{n}{SYM[m]}</span> ' for n, m in zip('①②③④', r['marks']))
        ign = f'<br>無視：{html.escape(r["ignored"])}' if r.get('ignored') else ''
        figs.append(f'<figure><img src="img/{i}-{k}.jpg" alt="{i} {label}" loading="lazy"><figcaption><b>{label}</b>：{html.escape(built(runs[k].get(i)))}<br>{marks}<br>{html.escape(r["why"])}{ign}</figcaption></figure>')
    h.append('<div class="row2">' + ''.join(figs) + '</div>')
    if j['causes']: h.append(f'<p class="lead">原因：{"・".join(CAUSE[c] for c in j["causes"])}</p>')
h.append('</main></body></html>')
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf8').write('\n'.join(h))
print(json.dumps({'local': count['local'], 'ai': count['ai'], 'causes': {c: len(v) for c, v in causes.items()}, 'failing': len(fail)}, ensure_ascii=False))
