# (2026-12-04, docs chapter 61 stage 7) the before / after page: the same sentence, seed and view of 0a05d0c and of
# chapter 61, a slider per view, and the presses of 「別の配置で作る」 side by side.
#   python tools/inside_compare_page.py <stage7 dir> <page dir>
import json, os, sys
from PIL import Image
src, out = sys.argv[1], sys.argv[2]
os.makedirs(f'{out}/img', exist_ok=True)
scenes = json.load(open('output/inside-outside-2026-12-04/scenes-stage7.json', encoding='utf8'))
NOTES = {
  'school-in': '廊下に教室が並ぶ形に。2〜3階建てで階段つき。教室の外の壁に窓。見出しは「学校の中」。',
  'house-in': '大広間の家具がお屋敷の作り（宴会・サロン・舞踏会・画廊）から選ばれ、建物のまわりもお屋敷の物に。',
  'hosp-in': '玄関の隣に受付と待合室、病室が廊下に面して並ぶ。見出しは「病院の中」（前は「密林の古代遺跡」）。',
  'castle-in': '城門の間→大広間→玉座の間の順に奥へ。大広間はじゅうたんと柱の謁見の間など。見出しは「お城の中」。',
  'school-yard': '外観の校舎の中に、廊下と教室・階段・上の階。門から全部の階の全部の部屋に歩いて行ける。',
  'manor': '外観の館の中に、玄関ホールから大広間と部屋、階段で2階へ。屋根は「見る階」で外せる。',
  'school-fps': '外の3本道だったのが、学校の屋内の撃ち合いに。両チームの道のりはつり合う。',
  'school-3f': '「3階建て」を読んで、中も3階まで。',
  'old-manor': 'お屋敷の外の壁の色（レンガ）は外の面にだけ。中は間取り。',
  'snow': '雪の木を、下まで葉のある雪のモミに（利用者が選んだ案）。',
  'desert': '砂に大きな砂丘の筋、茂みを明るく大きく（利用者が選んだ案）。',
}
VIEWS = [('overview', '全景'), ('near', '斜め上'), ('eye', '人の目線')]
def jpg(path, name):
    if not os.path.exists(path): return None
    im = Image.open(path).convert('RGB'); w, h = im.size
    im = im.crop((0, int(h * 0.04), w, h))  # the editor's top bar
    im.thumbnail((1280, 800)); im.save(f'{out}/img/{name}.jpg', quality=78)
    return f'img/{name}.jpg'
data = []
for sid, spec in scenes:
    row = {'id': sid, 'text': spec['text'], 'mode': {'free': '自由', 'fps': '撃ち合い', 'athletic': 'アスレチック'}[spec['mode']], 'seed': spec['seed'], 'note': NOTES.get(sid, ''), 'views': [], 'presses': None}
    for v, label in VIEWS:
        b = jpg(f'{src}/before/{sid}-{v}.png', f'{sid}-{v}-b'); a = jpg(f'{src}/after/{sid}-{v}.png', f'{sid}-{v}-a')
        if a and b: row['views'].append({'label': label, 'b': b, 'a': a})
    n = spec.get('presses', 0)
    if n:
        pb, pa = [], []
        for i in range(n + 1):
            nm = f'{sid}-overview' if i == 0 else f'{sid}-p{i}-overview'
            pb.append(jpg(f'{src}/before/{nm}.png', f'{nm}-pb')); pa.append(jpg(f'{src}/after/{nm}.png', f'{nm}-pa'))
        row['presses'] = {'b': pb, 'a': pa}
    data.append(row)
json.dump(data, open(f'{out}/data.json', 'w', encoding='utf8'), ensure_ascii=False)
print(len(data), 'scenes', len(os.listdir(f'{out}/img')), 'images')
