# (2026-12-08, docs chapter 64) Icons from the user's logo (assets/brand/logo-source.webp).
# Round 2: the icons are the logo's shape only, on a transparent background (no black square). The shape is cut out of
# the source picture by colour: the logo's faces are grey/lilac (red and green both present, even on the dark faces),
# while the glow round it is blue/violet with almost no red or green, and the background is black. A thin dark rim is
# drawn round the shape so the light faces still read on a white tab; on a dark tab the rim disappears into the tab.
# 16 and 24 px use a slightly simplified flat drawing of the same parts (tools/brand_simple_logo.py).
# The maskable icon (Android cuts a circle) and the apple-touch icon (iOS fills transparency with black) keep a
# background: a deep indigo glow, so the mark is not a black square on a black home screen either.
#   python tools/make_brand_icons.py   -> assets/brand/icons/  (then copied to public/ by the same run)
import os, subprocess, sys, shutil
from PIL import Image, ImageFilter, ImageDraw
import numpy as np
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = Image.open(os.path.join(root, 'assets/brand/logo-source.webp')).convert('RGB')
out = os.path.join(root, 'assets/brand/icons'); os.makedirs(out, exist_ok=True)
simple_path = os.path.join(out, 'logo-simple-990.png')
subprocess.run([sys.executable, os.path.join(root, 'tools/brand_simple_logo.py'), simple_path], check=True)
simple = Image.open(simple_path).convert('RGB')
CX, CY = 625, 608
RIM = (12, 11, 22)  # the rim colour (near-black with the logo's violet in it)

# The frame's dark inside (its inner walls fade into the black floor, so colour alone gives a ragged edge) is kept as a
# solid dark recess: this outline runs along the frame's own edges and closes the top gap where the recess is seen.
RECESS = [(345, 545), (635, 395), (645, 460), (900, 575), (900, 800), (605, 960), (345, 810)]
def recess_mask(offset=(0, 0), size=1254):
    m = Image.new('L', (size * 4, size * 4), 0)
    ImageDraw.Draw(m).polygon([((x - offset[0]) * 4, (y - offset[1]) * 4) for x, y in RECESS], fill=255)
    return m.resize((size, size), Image.LANCZOS)

def shape_mask(rgb, simple_drawing=False):
    a = np.asarray(rgb).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    if simple_drawing: m = a.max(-1) > 24  # the flat drawing has no glow: anything not black is the shape
    else: m = ((r >= 10) & (g >= 8) & (a.max(-1) >= 14)) | (a.max(-1) >= 170)
    im = Image.fromarray((m * 255).astype(np.uint8), 'L').filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.8))
    rec = recess_mask((130, 113), 990) if simple_drawing else recess_mask()
    return Image.fromarray(np.maximum(np.asarray(im), np.asarray(rec)), 'L')

def cut(rgb, alpha, rim_src_px):
    """rgb + alpha -> RGBA with a dark rim of rim_src_px source pixels behind the shape."""
    w, h = rgb.size
    base = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    if rim_src_px > 0:
        k = int(rim_src_px) * 2 + 1
        rim = alpha.filter(ImageFilter.MaxFilter(min(k, 61) | 1)).filter(ImageFilter.GaussianBlur(rim_src_px * 0.25))
        base.paste(Image.new('RGBA', (w, h), RIM + (255,)), (0, 0), rim)
    shape = rgb.convert('RGBA'); shape.putalpha(alpha)
    return Image.alpha_composite(base, shape)

def crop(im, side): return im.crop((CX - side // 2, CY - side // 2, CX + side // 2, CY + side // 2))
full_alpha = shape_mask(src)
simple_alpha = shape_mask(simple, simple_drawing=True)

def mark(target, side, rim_px):
    """the source logo's shape, cut out, for a square of `target` px showing `side` source px."""
    return cut(crop(src, side), crop(full_alpha, side), rim_px * side / target).resize((target, target), Image.LANCZOS)
def small(target, rim_px=1):
    return cut(simple, simple_alpha, rim_px * 990 / target).resize((target, target), Image.LANCZOS)

def on_glow(target, side):
    """the logo on a deep indigo glow (for icons that need a background): faces opaque, the source glow added on top."""
    yy, xx = np.mgrid[0:1254, 0:1254].astype(float)
    d = np.sqrt((xx - CX) ** 2 + (yy - CY) ** 2) / 900
    t = np.clip(d, 0, 1)[..., None]
    bg = np.array([31, 26, 72]) * (1 - t) + np.array([6, 5, 14]) * t
    s = np.asarray(src).astype(float)
    screen = 255 - (255 - bg) * (255 - s) / 255  # the glow shows on the indigo as light
    m = np.asarray(full_alpha).astype(float)[..., None] / 255
    pic = Image.fromarray((s * m + screen * (1 - m)).clip(0, 255).astype(np.uint8), 'RGB')
    return crop(pic, side).resize((target, target), Image.LANCZOS)

files = {
    'favicon-16.png': small(16), 'favicon-24.png': small(24),
    'favicon-32.png': mark(32, 990, 1), 'favicon-48.png': mark(48, 990, 1.2),
    'icon-192.png': mark(192, 1120, 1.6), 'icon-512.png': mark(512, 1120, 2.6),
    'apple-touch-icon-180.png': on_glow(180, 1180),
    'icon-maskable-512.png': on_glow(512, 1300),  # mark inside the middle ~75 %: a circle crop keeps the flag
}
for n, im in files.items(): im.save(os.path.join(out, n))

def ico(name, sizes):
    def one(s):
        if s <= 24: return small(s)
        if s <= 48: return mark(s, 990, 1 if s <= 32 else 1.2)
        return mark(s, 1120, max(1, s / 128 * 1.0))
    ims = [one(s) for s in sizes]
    ims[-1].save(os.path.join(out, name), format='ICO', sizes=[(s, s) for s in sizes], append_images=ims[:-1])
ico('favicon.ico', [16, 24, 32, 48])
ico('app.ico', [16, 24, 32, 48, 64, 128, 256])

# transparent marks without the rim, for dark pages (kept from round 1: brightness as alpha keeps the soft glow)
a = np.asarray(crop(src, 990)).astype(float) / 255; al = a.max(-1)
col = np.where(al[..., None] > 1e-3, a / np.maximum(al[..., None], 1e-3), 0)
glow_mark = Image.fromarray(np.dstack([np.clip(col, 0, 1) * 255, al * 255]).astype(np.uint8), 'RGBA')
glow_mark.resize((512, 512), Image.LANCZOS).save(os.path.join(out, 'logo-mark-transparent-512.png'))
glow_mark.resize((128, 128), Image.LANCZOS).save(os.path.join(out, 'logo-mark-transparent-128.png'))

# the served copies
pub = os.path.join(root, 'public'); os.makedirs(os.path.join(pub, 'brand'), exist_ok=True)
shutil.copy(os.path.join(out, 'favicon.ico'), os.path.join(pub, 'favicon.ico'))
for n in ['favicon-16.png', 'favicon-32.png', 'favicon-48.png', 'apple-touch-icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']:
    shutil.copy(os.path.join(out, n), os.path.join(pub, 'brand', n))
print('\n'.join(sorted(os.listdir(out))))
