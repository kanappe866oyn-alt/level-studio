# Draw the skeleton sheet (tools/diorama_skeleton_eval.mjs <reading>.json) as one PNG to look at: every request's
# 12 x 12 skeleton, grouped by mode, labelled with its id and type. python tools/skeleton_sheet_png.py <json> <png>
import json, sys
from PIL import Image, ImageDraw
d = json.load(open(sys.argv[1], encoding='utf8'))
rows = [r for r in d['rows'] if not r.get('failed')]
HUES = {1: ['#a9bfd8', '#5b7fa6'], 2: ['#cfe3c3', '#86b872'], 3: ['#f0d6a4', '#d9a94e'], 4: ['#e8b0a8', '#c0584a']}
def col(c):
    if c == 0: return '#f4f1ea'
    if c == 5: return '#666666'
    return HUES[(c % 100) // 10][(c % 10) - 1]
S, PAD, COLS = 7, 10, 13
cw, ch = 12 * S + PAD, 12 * S + PAD + 26
modes = ['free', 'fps', 'athletic']
H = sum(((len([r for r in rows if r['mode'] == m]) + COLS - 1) // COLS) * ch + 20 for m in modes)
img = Image.new('RGB', (COLS * cw + PAD, H + PAD), 'white'); dr = ImageDraw.Draw(img)
y = 5
for m in modes:
    dr.text((5, y), m, fill='black'); y += 14
    rs = [r for r in rows if r['mode'] == m]
    for i, r in enumerate(rs):
        x0, y0 = PAD + (i % COLS) * cw, y + (i // COLS) * ch
        g = [int(v) for v in r['sig'].split(',')]
        for k, c in enumerate(g):
            px, pz = x0 + (k % 12) * S, y0 + (k // 12) * S
            dr.rectangle([px, pz, px + S - 1, pz + S - 1], fill=col(c), outline='#222' if c >= 100 else None)
        mark = '' if not r.get('layoutJudge') else (' o' if r['layoutJudge']['ok'] else ' x')
        dr.text((x0, y0 + 12 * S + 1), f"{r['id']}{mark}", fill='black')
        dr.text((x0, y0 + 12 * S + 12), str(r['layout'])[:13], fill='#444')
    y += ((len(rs) + COLS - 1) // COLS) * ch + 6
img.save(sys.argv[2])
