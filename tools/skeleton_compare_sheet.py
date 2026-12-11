# Stage 3 of the originality work (docs chapter 44): side-by-side sheets to judge by eye. For each request, the 3D view
# of <id>-asm.png (as built now) and <id>-type.png (the type it had before), cropped from the editor shots of
# tools/diorama_skeleton_capture.mjs, with the id and the card's first line.
#   python tools/skeleton_compare_sheet.py <shots dir> <out prefix>      -> <out prefix>-free.png / -fps.png / -athletic.png
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

shots, out = sys.argv[1], sys.argv[2]
rows = json.load(open(os.path.join(shots, 'report.json'), encoding='utf8'))['rows']
try:
    font = ImageFont.truetype('C:/Windows/Fonts/meiryo.ttc', 14)
except Exception:
    font = ImageFont.load_default()

def view(path):
    im = Image.open(path).convert('RGB')
    w, h = im.size
    # the 3D view between the side panels, below the toolbar and above the bottom bar
    return im.crop((int(w * 0.215), int(h * 0.12), int(w * 0.785), int(h * 0.86))).resize((420, 300))

for mode, prefix in [('free', 'sf'), ('fps', 'sp'), ('athletic', 'sa')]:
    rs = [r for r in rows if r['id'].startswith(prefix)]
    if not rs:
        continue
    W, H = 2 * 420 + 30, 340
    sheet = Image.new('RGB', (W * 2, H * ((len(rs) + 1) // 2) + 10), 'white')
    d = ImageDraw.Draw(sheet)
    for k, r in enumerate(rs):
        x0, y0 = (k % 2) * W, (k // 2) * H
        for j, kind in enumerate(['asm', 'type']):
            p = os.path.join(shots, f"{r['id']}-{kind}.png")
            if os.path.exists(p):
                sheet.paste(view(p), (x0 + 10 + j * 425, y0 + 30))
        d.text((x0 + 10, y0 + 6), f"{r['id']}  {r['text'][:24]}", fill='black', font=font)
        d.text((x0 + 10, y0 + 330 - 2), ('今: ' + r.get('asm', {}).get('card', ''))[:34], fill='#225', font=font)
        d.text((x0 + 435, y0 + 330 - 2), ('前: ' + (r.get('type') or {}).get('card', ''))[:34], fill='#522', font=font)
    sheet.save(f'{out}-{mode}.png')
    print(mode, len(rs))
