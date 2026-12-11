# Adds the 2026-11-14 skeletons to the goal-comparison page (deliverables/2026-11-13-goal-compare/index.html):
# two catalog maps per type, cropped from the editor screenshots (tools/diorama_capture.mjs), with the density
# numbers (tools/diorama_density.mjs) and the type's own check. Run again to rebuild the section.
#   python tools/add_newtypes_gallery.py [shots-dir] [density.json]
import json, os, sys, html, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'output', 'newtypes-2026-11-14', 'shots')
DENS = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, 'output', 'newtypes-2026-11-14', 'density-new.json')
# later shots and numbers for maps re-done after the first round (27章): they replace the first ones by id
FIXED_SHOTS = os.path.join(ROOT, 'output', 'visual-fix-2026-11-14', 'after')
FIXED_DENS = os.path.join(ROOT, 'output', 'visual-fix-2026-11-14', 'density.json')
PAGE = os.path.join(ROOT, 'deliverables', '2026-11-13-goal-compare', 'index.html')
IMG = os.path.join(ROOT, 'deliverables', '2026-11-13-goal-compare', 'img', 'new-types-2')
os.makedirs(IMG, exist_ok=True)

TYPES = [
    ('fps', 'river', 'FPS｜川を挟んだ撃ち合い（橋と浅瀬）', '川で東西に分かれ、渡れるのは北の橋・南の橋・真ん中の浅瀬の3か所だけ。浅瀬は近いが身を隠す物がない。岸の家の屋上と見張り台から川越しに撃ち合う。', '3か所を全部閉じると向こう岸へ行けない（川はほかの所では渡れない）'),
    ('fps', 'sniper', 'FPS｜狙撃の谷（長い見通し）', '長さ52mの開けた谷と、両側の岩棚・尾根。尾根の狙撃台から谷底を端まで見通せる。片側の岩棚には屋根がかかり、狙撃を避けて回り込める。', '狙撃台から谷底を40m以上見通せる（6か所中4か所以上）'),
    ('fps', 'crossing', 'FPS｜十字路の市街戦', '東西と南北の大通りが町の真ん中で交わり、十字路の広場を取り合う。街区の路地で十字路を通らずに回り込め、角の家の屋上から広場を見下ろせる。', '十字路へ4方向の通りのどれからでも入れる'),
    ('free', 'islands', '自由｜島めぐり（小島を橋と舟橋でつなぐ）', '海に浮かぶ6〜7つの小島を、橋・段のある木橋・舟を並べた舟橋でつなぐ。島ごとに役割（森・市場・花畑・見晴らし・家並み）があり、真ん中の島の丘に主役。', '島どうしは水で隔てられ、橋と舟橋でしか渡れない'),
    ('free', 'forest', '自由｜森の中の遺跡（曲がりくねる小道）', '森の床は高さ2mの土手で、木々の間を掘り下げた小道が曲がりくねる。石の輪・泉・崩れた門・見張り塔・森の中心の大木・基壇の上の主役を巡る。', '入口から遺跡まで、道のりが直線の1.3倍以上（回り込んで進む）'),
    ('free', 'stacked', '自由｜上下に重なる市場の路地', '店の並ぶ建物の平らな屋根が「上の通り」。下の路地には屋台が並び、上の通りは路地の上を橋で渡る。屋根の上の主役と見晴らし台。', '上の通りが下の路地の真上を3か所以上で渡る'),
    ('athletic', 'race', 'アスレチック｜2本の道で競争するコース', 'スタートラインの先で、同じ仕掛けが同じ順に並ぶ2本の道に分かれ、合流点からゴールへ。友だちと1本ずつ走って競争できる。', '2本の道は同じ仕掛けが同じ順に並び、長さの差は1割以内'),
    ('athletic', 'sky', 'アスレチック｜空に浮かぶ小島を跳んでいく', '通路がなく、空に浮かぶ小さな島を1つずつ跳び移って進む。大きな島に仕掛け、休憩の島にチェックポイント、横へ続く島の先に隠しスター。', '島から島へ跳び移って進む（ジャンプ15回以上）'),
    ('athletic', 'tiers', 'アスレチック｜落ちると下の段からやり直す多段コース', '高さ0m・5.4m・10.8mの3段の甲板が重なり、各段の3m上に仕掛けの区間。落ちても穴ではなくその段の甲板に着き、上り口から挑戦し直せる。', 'どこで落ちても下の段に着き、そこから登り直してゴールへ行ける'),
]

catalog = {}
src = open(os.path.join(ROOT, 'src', 'diorama', 'catalog.js'), encoding='utf8').read()
for m in re.finditer(r"E\('(\w+)', '(\w+)', '(\w+)', (\d+), '([^']+)', '([^']+)'", src):
    mode, layout, theme, seed, name, text = m.groups()
    if 900 <= int(seed) < 1000:
        catalog.setdefault(layout, []).append({'id': f'{mode}-{layout}-{theme}-{seed}', 'name': name, 'text': text})

rows_d = {r['id']: r for r in json.load(open(DENS, encoding='utf8'))}
if os.path.exists(FIXED_DENS):
    for r in json.load(open(FIXED_DENS, encoding='utf8')): rows_d[r['id']] = r
dens = {}
for r in rows_d.values():
    dens.setdefault(r['layout'], []).append(r)
mean = lambda rows, k: sum(r[k] for r in rows) / len(rows)

def crop(src_png, dst):
    im = Image.open(src_png).convert('RGB'); w, h = im.size
    im = im.crop((int(w * 0.17), int(h * 0.08), int(w * 0.83), int(h * 0.86)))
    im.thumbnail((900, 700)); im.save(dst, quality=84)

parts = ['<h2 id="new-types-2">新しい型9種（2026-11-14）</h2>',
         '<p class="lead">各モードに3種ずつ骨格を足しました（型は24 → 33、一覧は96 → 114件）。型ごとに一覧の代表2件を、エディタの実画面（5174番の開発サーバー、1600×1000の窓、AIなし）で撮りました。数値は <code>tools/diorama_density.mjs</code> の2件の平均です（既存の型は0〜37%）。</p>',
         '<div class="row"><figure><img src="img/fps-canyon-goal.jpg" alt="完成イメージ FPS"><figcaption>完成イメージ（FPS）</figcaption></figure><figure><img src="img/free-canal-goal.jpg" alt="完成イメージ 自由"><figcaption>完成イメージ（自由）</figcaption></figure><figure><img src="img/athletic-toy-goal.jpg" alt="完成イメージ アスレチック"><figcaption>完成イメージ（アスレチック）</figcaption></figure></div>',
         '<table><tr><th>型</th><th>空いている床</th><th>最大の空き地㎡</th><th>建物の割合</th><th>小物／100㎡</th><th>その型だけの検査</th></tr>']
for mode, layout, title, desc, check in TYPES:
    rows = dens.get(layout, [])
    if rows:
        parts.append(f'<tr><td>{html.escape(title)}</td><td>{round(mean(rows, "open") * 100)}%</td><td>{round(mean(rows, "patch"))}</td><td>{round(mean(rows, "built") * 100)}%</td><td>{mean(rows, "props"):.1f}</td><td>{html.escape(check)}</td></tr>')
parts.append('</table>')
parts.append('<p class="lead">空に浮かぶ小島の「空いている床0%」は、歩ける所が浮き島そのもの（島の足場を「立っている物」と数える）ためで、下っていくコースと同じ理由です。</p>')
for mode, layout, title, desc, check in TYPES:
    parts.append(f'<h3>{html.escape(title)}</h3>')
    parts.append(f'<p class="nums">{html.escape(desc)}（その型だけの検査：{html.escape(check)}）</p>')
    figs = []
    for e in catalog.get(layout, []):
        png = os.path.join(FIXED_SHOTS, e['id'] + '.png')
        if not os.path.exists(png): png = os.path.join(SHOTS, e['id'] + '.png')
        if not os.path.exists(png):
            continue
        name = f"{layout}-{e['id'].split('-', 2)[2]}.jpg"
        crop(png, os.path.join(IMG, name))
        figs.append(f'<figure><img src="img/new-types-2/{name}" alt="{html.escape(title)} {html.escape(e["name"])}"><figcaption>{html.escape(e["name"])} <span class="id">{e["id"]}</span><br>「{html.escape(e["text"])}」</figcaption></figure>')
    parts.append('<div class="row2">' + ''.join(figs) + '</div>')
section = '\n'.join(parts) + '\n'

page = open(PAGE, encoding='utf8').read()
page = re.sub(r'<h2 id="new-types-2">.*?(?=<h2 id="types">)', '', page, flags=re.S)
page = page.replace('<h2 id="types">', section + '<h2 id="types">', 1)
if 'href="#new-types-2"' not in page:
    page = page.replace('<a href="#new-types">新しい型10種（8回目）</a>', '<a href="#new-types-2">新しい型9種（11-14）</a>・<a href="#new-types">新しい型10種（8回目）</a>', 1)
open(PAGE, 'w', encoding='utf8').write(page)
print('section with', sum(len(v) for v in catalog.values()), 'maps ->', PAGE)
