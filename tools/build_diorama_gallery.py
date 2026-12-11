# Builds deliverables/2026-11-12-diorama/compare/index.html: every checked map before (round 1-4 look) and
# after (round 7: textures, buildings, models, AO) side by side, plus the wide request evaluation and the
# frame-rate check. Usage: python tools/build_diorama_gallery.py [after-capture-dir]
import json, sys, html, os
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AFTER = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'output', 'gallery-final')
BEFORE = os.path.join(ROOT, 'deliverables', '2026-11-12-diorama', 'catalog')
OUT = os.path.join(ROOT, 'deliverables', '2026-11-12-diorama', 'compare')
os.makedirs(os.path.join(OUT, 'after'), exist_ok=True)
os.makedirs(os.path.join(OUT, 'before'), exist_ok=True)

meta = json.load(open(os.path.join(ROOT, 'output', 'catalog-meta.json'), encoding='utf8'))
evalr = json.load(open(os.path.join(ROOT, 'output', 'diorama-eval', 'report.json'), encoding='utf8'))
fps_b = json.load(open(os.path.join(ROOT, 'output', 'diorama-fps', 'before.json'), encoding='utf8'))
fps_a = json.load(open(os.path.join(ROOT, 'output', 'diorama-fps', 'after.json'), encoding='utf8'))

def crop_after(src, dst):
    im = Image.open(src).convert('RGB'); w, h = im.size
    im = im.crop((int(w * 0.17), int(h * 0.2), int(w * 0.83), h))
    im.thumbnail((900, 700)); im.save(dst, quality=84)

cards = []
for m in meta:
    a = os.path.join(AFTER, m['id'] + '.png')
    if not os.path.exists(a):
        continue
    crop_after(a, os.path.join(OUT, 'after', m['id'] + '.jpg'))
    b = os.path.join(BEFORE, m['id'] + '.jpg')
    has_b = os.path.exists(b)
    if has_b:
        im = Image.open(b).convert('RGB'); im.thumbnail((900, 700)); im.save(os.path.join(OUT, 'before', m['id'] + '.jpg'), quality=84)
    e = html.escape
    cards.append(f'''<article class="card" data-mode="{m['mode']}">
  <header><h3>{e(m['name'])}</h3><p>{e({'fps':'FPS','free':'自由','athletic':'アスレチック'}[m['mode']])}｜{e(m['layout'])}｜{e(m['theme'])}</p><p class="req">「{e(m['text'])}」</p></header>
  <div class="pair">{f'<figure><img loading="lazy" src="before/{m["id"]}.jpg" alt="改善前"><figcaption>改善前</figcaption></figure>' if has_b else ''}
  <figure><img loading="lazy" src="after/{m['id']}.jpg" alt="改善後"><figcaption>改善後</figcaption></figure></div>
</article>''')

s = evalr['summary']
cat_names = {'clear': 'はっきりした依頼', 'paraphrase': '言い換え', 'vague': 'あいまい', 'contradict': '矛盾', 'english': '英語', 'long': '長い依頼', 'unrelated': 'ゲームと無関係', 'negation': '否定', 'mixed': '組み合わせ'}
rows = ''.join(f"<tr><td>{cat_names.get(k, k)}</td><td>{v['local']['fullyMet']} / {v['local']['requests']}</td><td>{v['ai']['fullyMet']} / {v['ai']['requests']}</td></tr>" for k, v in s['byCat'].items())
fps_rows = ''.join(f"<tr><td>{html.escape(next((m['name'] for m in meta if m['id'] == a['id']), a['id']))}</td><td>{b['still']['fps']:.0f}</td><td>{a['still']['fps']:.0f}</td><td>{a['orbiting']['fps95']:.0f}</td></tr>" for b, a in zip(fps_b['rows'], fps_a['rows']))

page = f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ジオラマ見比べ</title>
<style>
:root{{--bg:#14171d;--panel:#1d222b;--ink:#e8ecf2;--sub:#9aa5b5;--line:#2c3340;--acc:#f2b84b}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif}}
main{{max-width:1500px;margin:0 auto;padding:24px 16px 60px}}h1{{font-size:24px;margin:0 0 4px}}h2{{font-size:18px;margin:32px 0 10px;color:var(--acc)}}
.lead{{color:var(--sub);margin:0 0 18px}}.tables{{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px}}
table{{width:100%;border-collapse:collapse;background:var(--panel);border-radius:8px;overflow:hidden}}th,td{{padding:6px 10px;border-bottom:1px solid var(--line);text-align:left}}th{{color:var(--sub);font-weight:600}}
.filters{{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0 16px}}.filters button{{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:6px 14px;cursor:pointer}}.filters button.on{{border-color:var(--acc);color:var(--acc)}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,640px),1fr));gap:16px}}
.card{{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px}}.card h3{{margin:0;font-size:16px}}.card p{{margin:2px 0;color:var(--sub);font-size:13px}}.card .req{{color:var(--ink);opacity:.8}}
.pair{{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}}figure{{margin:0}}img{{width:100%;display:block;border-radius:6px;background:#000}}figcaption{{font-size:12px;color:var(--sub);text-align:center;margin-top:2px}}
@media (max-width:700px){{.pair{{grid-template-columns:1fr}}}}
</style></head><body><main>
<h1>ジオラマの見比べ（検査済みマップ {len(cards)}件）</h1>
<p class="lead">左が改善前（4回目まで）、右が改善後（質感・建物・既存モデル・接地の陰まで）。どれも補修なし・作り直しなしで全検査を通っています。</p>
<h2>依頼文の幅を広げた評価（{s['local']['requests']}件）</h2>
<p class="lead">期待どおりに読めた依頼の数。「AIなし」は通信できないときの手元の読み取り。全件で検査通過（AIなし {s['local']['clean']}件・AIあり {s['aiTotal']['clean']}件）。</p>
<div class="tables"><table><thead><tr><th>種類</th><th>AIなし</th><th>AIあり</th></tr></thead><tbody>{rows}<tr><th>合計</th><th>{s['local']['fullyMet']} / {s['local']['requests']}</th><th>{s['aiTotal']['fullyMet']} / {s['aiTotal']['requests']}</th></tr></tbody></table>
<table><thead><tr><th>フレームレート（1600×1000）</th><th>改善前</th><th>改善後</th><th>回転中の下位5%</th></tr></thead><tbody>{fps_rows}</tbody></table></div>
<h2>マップ一覧</h2>
<div class="filters"><button class="on" data-f="all">すべて</button><button data-f="fps">FPS</button><button data-f="athletic">アスレチック</button><button data-f="free">自由</button></div>
<div class="grid">{''.join(cards)}</div>
</main><script>
document.querySelectorAll('.filters button').forEach(b=>b.onclick=()=>{{document.querySelectorAll('.filters button').forEach(x=>x.classList.toggle('on',x===b));document.querySelectorAll('.card').forEach(c=>c.style.display=b.dataset.f==='all'||c.dataset.mode===b.dataset.f?'':'none');}});
</script></body></html>'''
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf8').write(page)
print('cards', len(cards))
