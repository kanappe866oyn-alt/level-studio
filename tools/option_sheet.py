# (2026-12-04, docs chapter 61 stage 6) the option sheets of the look leftovers: python tools/option_sheet.py <options dir>
import sys
from PIL import Image, ImageDraw, ImageFont
font = ImageFont.truetype('C:/Windows/Fonts/meiryo.ttc', 22)
D = sys.argv[1]
def sheet(name, scene, opts, views, out, crop=None):
    tw, th = 760, 475
    im = Image.new('RGB', (len(opts) * tw, len(views) * (th + 36)), 'white'); d = ImageDraw.Draw(im)
    for i, (q, label) in enumerate(opts):
        for j, v in enumerate(views):
            try:
                p = Image.open(f'{D}/{q}/{scene}-{v}.png').convert('RGB')
                if crop and v == 'overview': w, h = p.size; p = p.crop((int(w*crop[0]), int(h*crop[1]), int(w*crop[2]), int(h*crop[3])))
                p.thumbnail((tw, th)); im.paste(p, (i * tw, j * (th + 36) + 36))
            except OSError: d.text((i * tw + 10, j * (th + 36) + 60), '（なし）', fill='#b03020', font=font)
            d.text((i * tw + 8, j * (th + 36) + 4), f'{label}（{v}）', fill='#222', font=font)
    im.save(f'{D}/{out}')
sheet('snow', 'snow', [('snowtree=c', 'A 今（下の枝を切った雪の松）'), ('snowtree=old', 'B 下まで葉のある雪のモミ')], ['near', 'eye'], 'opt-snowtree.png')
sheet('sand', 'desert', [('sand=c', 'A 今'), ('sand=d', 'B 大きな砂丘の筋（40m おき）'), ('sand=e', 'C Bに粗い砂と砂利の斑')], ['overview', 'near'], 'opt-sand.png', crop=(0.2, 0.15, 0.8, 0.85))
sheet('bush', 'desert', [('desertbush=a', 'A 今'), ('desertbush=b', 'B 日に焼けた明るい色（変化は小さい）'), ('desertbush=c', 'C Bを1.6倍の大きさに')], ['overview', 'near'], 'opt-desertbush.png', crop=(0.2, 0.15, 0.8, 0.85))
sheet('hedge', 'grass', [('hedge=box', 'A 今（箱）'), ('hedge=round', 'B 上を丸く'), ('hedge=clumps', 'C 葉の固まりの列')], ['near', 'eye'], 'opt-hedge.png')
