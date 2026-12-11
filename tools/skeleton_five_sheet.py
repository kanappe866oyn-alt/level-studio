# Choice B of the originality work (docs chapter 44): one row per request, the first build and four presses of
# 「別の配置で作る」 (<id>-s0..s4.png from tools/diorama_skeleton_capture.mjs FIVE=1), to judge by eye whether the five
# can be told apart.   python tools/skeleton_five_sheet.py <shots dir> <out.png>   [IDS=sp13,sp19]
# (2026-11-22, docs chapter 46) each caption is shortened (the mode and 「組み立てた骨格」 left out) and wrapped to its
# picture's width, so the five captions of a row no longer run into each other
import json, os, sys, re
from PIL import Image, ImageDraw, ImageFont

shots, out = sys.argv[1], sys.argv[2]
rows = json.load(open(os.path.join(shots, 'report.json'), encoding='utf8'))['rows']
ids = os.environ.get('IDS')
if ids:
    keep = ids.split(',')
    rows = sorted([r for r in rows if r['id'] in keep], key=lambda r: keep.index(r['id']))
try:
    font = ImageFont.truetype('C:/Windows/Fonts/meiryo.ttc', 13)
except Exception:
    font = ImageFont.load_default()
TW, TH, CAP = 300, 215, 3 * 17


def short(card):
    c = card.split('seed')[0]
    c = re.sub(r'^(自由|FPS|アスレチック)モード・', '', c)
    c = c.replace('組み立てた骨格', '組立').replace('\n', ' ').strip()
    return c


def wrap(text, width):
    lines, cur = [], ''
    for ch in text:
        if d.textlength(cur + ch, font=font) > width:
            lines.append(cur)
            cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines


RH = TH + 22 + CAP
sheet = Image.new('RGB', (5 * (TW + 6) + 10, len(rows) * RH + 10), 'white')
d = ImageDraw.Draw(sheet)
for k, r in enumerate(rows):
    y0 = 6 + k * RH
    d.text((8, y0), f"{r['id']}  {r['text'][:40]}", fill='black', font=font)
    for i in range(5):
        p = os.path.join(shots, f"{r['id']}-s{i}.png")
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGB')
        w, h = im.size
        im = im.crop((int(w * 0.215), int(h * 0.12), int(w * 0.785), int(h * 0.86))).resize((TW, TH))
        x = 8 + i * (TW + 6)
        sheet.paste(im, (x, y0 + 18))
        card = (r.get(f's{i}') or {}).get('card', '')
        lines = wrap(['最初', '押す1', '押す2', '押す3', '押す4'][i] + ' ' + short(card), TW - 4)[:3]
        for li, line in enumerate(lines):
            d.text((x, y0 + 18 + TH + 2 + li * 17), line, fill='#225', font=font)
sheet.save(out)
print(len(rows))
