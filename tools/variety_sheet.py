# docs chapter 60: picture sheets of the variety work (indoor and building + grounds stages).
#   shots  tiles of editor pictures:  python tools/variety_sheet.py shots <shots dir> <view> <ids,comma> <out.png> [cols]
#   pairs  before | after per request: python tools/variety_sheet.py pairs <before dir> <after dir> <view> <ids> <out.png>
#   plans  the five builds of each request as top views (from tools/diorama_interior_eval.mjs <reading>.json):
#          python tools/variety_sheet.py plans <reading.json> <ids,comma> <out.png>
import json
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = 'C:/Windows/Fonts/meiryo.ttc'
font = ImageFont.truetype(FONT, 20)
small = ImageFont.truetype(FONT, 15)


def shots(folder, view, ids, out, cols=4):
    tw, th = 640, 400
    rows = (len(ids) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * tw, rows * (th + 34)), 'white')
    d = ImageDraw.Draw(sheet)
    for i, sid in enumerate(ids):
        x, y = (i % cols) * tw, (i // cols) * (th + 34)
        try:
            im = Image.open(f'{folder}/{sid}-{view}.png').convert('RGB')
            im.thumbnail((tw, th))
            sheet.paste(im, (x, y + 34))
        except OSError:
            d.text((x + 10, y + 60), '（画像なし）', fill='#b03020', font=font)
        d.text((x + 8, y + 4), sid, fill='#222', font=font)
    sheet.save(out)


def plans(path, ids, out):
    data = json.load(open(path, encoding='utf8'))
    rows = [r for r in data['rows'] if r['id'] in ids]
    cw, ch = 200, 150
    sheet = Image.new('RGB', (5 * cw + 20, len(rows) * (ch + 56) + 10), 'white')
    d = ImageDraw.Draw(sheet)
    for ri, r in enumerate(rows):
        y = ri * (ch + 56) + 6
        d.text((10, y), f"{r['id']} {r['text']}  （5回のうち同じ間取り {r['alike']}/10、大まかな配置が同じ {r.get('alikeL', '-')}/10）", fill='#222', font=small)
        for i, b in enumerate(r['five']):
            cells = [(tuple(map(int, k.split(','))), 0) for k in b['wall'].split()] + [(tuple(map(int, k.split(','))), 1) for k in b['big'].split()]
            if not cells:
                continue
            xs = [c[0][0] for c in cells]
            zs = [c[0][1] for c in cells]
            x0, z0, w, dd = min(xs) - 1, min(zs) - 1, max(xs) - min(xs) + 3, max(zs) - min(zs) + 3
            s = min((cw - 14) / w, (ch - 6) / dd)
            ox, oy = 10 + i * cw, y + 26
            d.rectangle([ox, oy, ox + w * s, oy + dd * s], fill='#f6f3ec')
            for (cx, cz), cls in sorted(cells, key=lambda c: -c[1]):
                px, py = ox + (cx - x0) * s, oy + (cz - z0) * s
                d.rectangle([px, py, px + s, py + s], fill='#2b2b2b' if cls == 0 else '#b9b2a4')
            d.text((ox, oy + ch - 2), ('最初' if i == 0 else f'別の配置{i}') + f"  {b['layout']}", fill='#555', font=small)
    sheet.save(out)


def pairs(before, after, view, ids, out, labels=('前', '後')):
    # each request in a row: the picture before and after, side by side (same sentence, seed and view)
    tw, th = 760, 470
    sheet = Image.new('RGB', (2 * tw + 10, len(ids) * (th + 34)), 'white')
    d = ImageDraw.Draw(sheet)
    for i, sid in enumerate(ids):
        y = i * (th + 34)
        for k, folder in enumerate((before, after)):
            x = k * (tw + 10)
            try:
                im = Image.open(f'{folder}/{sid}-{view}.png').convert('RGB')
                w, h = im.size
                im = im.crop((0, int(h * 0.06), w, int(h * 0.94)))
                im.thumbnail((tw, th))
                sheet.paste(im, (x, y + 34))
            except OSError:
                d.text((x + 10, y + 60), '（画像なし）', fill='#b03020', font=font)
            d.text((x + 8, y + 4), f'{sid} {labels[k]}', fill='#222', font=font)
    sheet.save(out)


if __name__ == '__main__':
    kind = sys.argv[1]
    if kind == 'pairs':
        pairs(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5].split(','), sys.argv[6])
    elif kind == 'shots':
        shots(sys.argv[2], sys.argv[3], sys.argv[4].split(','), sys.argv[5], int(sys.argv[6]) if len(sys.argv) > 6 else 4)
    else:
        plans(sys.argv[2], sys.argv[3].split(','), sys.argv[4])
