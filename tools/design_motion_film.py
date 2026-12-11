# (2026-12-08, docs chapter 64 round 2) The film frames of design_motion_frames.mjs -> one animated WebP per proposal,
# and a sheet with the same moments side by side (before, a, b, c).
#   python tools/design_motion_film.py FRAMES_DIR OUT_DIR
import sys, os, glob
from PIL import Image, ImageDraw, ImageFont
d, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
names = [n for n in ['before', 'a', 'b', 'c'] if os.path.isdir(os.path.join(d, n))]
for n in names:
    files = sorted(glob.glob(os.path.join(d, n, 'film', '*.jpg')))
    ims = [Image.open(f).convert('RGB') for f in files]
    if ims:
        ims[0].save(os.path.join(out, f'film-{n}.webp'), save_all=True, append_images=ims[1:], duration=66, loop=0, quality=70, method=4)
        print(n, len(ims))
def font(s):
    for f in ['C:/Windows/Fonts/YuGothB.ttc', 'C:/Windows/Fonts/meiryob.ttc']:
        if os.path.exists(f): return ImageFont.truetype(f, s)
    return ImageFont.load_default()
F, FS = font(24), font(16)
MOMENTS = [('3つの遊び方：画面に入って0.4秒', 'modes-1'), ('3つの遊び方：0.8秒', 'modes-2'),
           ('FPSにマウス（照準）', 'hover-fps-1'), ('自由にマウス（回る視点）', 'hover-free-1'), ('アスレチックにマウス（跳ねる球）', 'hover-jump-2'),
           ('町や島：スクロールの途中', 'island-2'), ('建物の中：スクロールの途中', 'inside-2'), ('できたあとも：画面に入って0.4秒', 'rows-1'), ('サンプル：画面に入って0.4秒', 'starters-1')]
TW, TH, G = 540, 338, 12
W = 30 + len(names) * (TW + G); H = 120 + len(MOMENTS) * (TH + 44)
sheet = Image.new('RGB', (W, H), (14, 14, 22)); dr = ImageDraw.Draw(sheet)
dr.text((30, 20), '同じスクロール位置・同じ時間での比べ（左から 前・a・b・c）', font=F, fill=(236, 235, 247))
LABEL = {'before': '前（今）', 'a': 'a 奥から立ち上がる', 'b': 'b 回る展示台', 'c': 'c 組み上がる'}
for i, n in enumerate(names): dr.text((30 + i * (TW + G), 66), LABEL[n], font=F, fill=(44, 230, 242))
y = 110
for label, f in MOMENTS:
    dr.text((30, y), label, font=FS, fill=(179, 177, 202))
    for i, n in enumerate(names):
        p = os.path.join(d, n, f + '.png')
        if os.path.exists(p): sheet.paste(Image.open(p).convert('RGB').resize((TW, TH), Image.LANCZOS), (30 + i * (TW + G), y + 26))
    y += TH + 44
sheet.save(os.path.join(out, 'motion-compare.png')); print(sheet.size)
