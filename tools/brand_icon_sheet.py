# (2026-12-08, docs chapter 64 round 2) Before/after sheet of the icons on light and dark backgrounds.
#   python tools/brand_icon_sheet.py BEFORE_DIR AFTER_DIR OUT.png
import sys, os
from PIL import Image, ImageDraw, ImageFont
before, after, out = sys.argv[1:4]
def font(s):
    for f in ['C:/Windows/Fonts/YuGothB.ttc', 'C:/Windows/Fonts/meiryob.ttc', 'C:/Windows/Fonts/msgothic.ttc']:
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default()
F, FS = font(22), font(15)
def ico_size(path, s):
    im = Image.open(path); im.size = (s, s); return im.convert('RGBA')
def get(d, s):
    p = os.path.join(d, f'favicon-{s}.png')
    if os.path.exists(p): return Image.open(p).convert('RGBA')
    return ico_size(os.path.join(d, 'app.ico'), s)
BGS = [('白いタブ', (255, 255, 255)), ('明るい灰', (240, 240, 244)), ('暗いタブ', (32, 33, 36)), ('黒', (0, 0, 0))]
W, ROWH = 2080, 250
sheet = Image.new('RGB', (W, 90 + ROWH * 4 + 40), (18, 18, 26)); d = ImageDraw.Draw(sheet)
d.text((30, 26), 'アイコンの前と後（左＝前、右＝後）　16・24・32・48 px は実物大と4倍、ほかは縮小', font=F, fill=(236, 235, 247))
for r, (name, bg) in enumerate(BGS):
    y0 = 90 + r * ROWH
    for half, src in enumerate([before, after]):
        x0 = 30 + half * 1020
        panel = Image.new('RGB', (1000, ROWH - 16), bg); pd = ImageDraw.Draw(panel)
        ink = (40, 40, 50) if sum(bg) > 380 else (220, 220, 232)
        pd.text((12, 8), f'{"前" if half == 0 else "後"}・{name}', font=FS, fill=ink)
        x = 14
        for s in [16, 24, 32, 48]:
            im = get(src, s)
            panel.paste(im, (x, 44), im)
            z = im.resize((s * 4, s * 4), Image.NEAREST) if s <= 24 else im.resize((s * 2, s * 2), Image.NEAREST)
            panel.paste(z, (x, 44 + s + 8), z)
            pd.text((x, 212), f'{s}', font=FS, fill=ink)
            x += max(s * 4, s * 2) + 18
        for n, show in [('apple-touch-icon-180.png', 120), ('icon-512.png', 150)]:
            im = Image.open(os.path.join(src, n)).convert('RGBA').resize((show, show), Image.LANCZOS)
            panel.paste(im, (x, 40), im); pd.text((x, 212), n.split('.')[0].replace('-icon', ''), font=FS, fill=ink); x += show + 16
        m = Image.open(os.path.join(src, 'icon-maskable-512.png')).convert('RGBA').resize((120, 120), Image.LANCZOS)
        circ = Image.new('L', (480, 480), 0); ImageDraw.Draw(circ).ellipse((0, 0, 479, 479), fill=255); circ = circ.resize((120, 120), Image.LANCZOS)
        m.putalpha(Image.fromarray(__import__('numpy').minimum(__import__('numpy').asarray(m.getchannel('A')), __import__('numpy').asarray(circ))))
        panel.paste(m, (x, 40), m); pd.text((x, 212), 'Android（丸）', font=FS, fill=ink)
        sheet.paste(panel, (x0, y0))
d.text((30, 90 + ROWH * 4 + 6), 'apple-touch と Android 用は、端末が背景を塗るので背景つき（黒ではなく、深い藍色の光）にしています。', font=FS, fill=(179, 177, 202))
sheet.save(out); print(out)
