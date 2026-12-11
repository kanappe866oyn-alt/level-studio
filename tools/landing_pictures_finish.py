# (2026-12-08, docs chapter 64) Turns the editor pictures of tools/landing_pictures.mjs into the top page's WebP files:
# stage pictures are cut out of their flat background (the largest piece only, so clouds and specks drop out),
# the school picture is kept as a view. Also a line drawing of the canal stage for the "1文 -> stage" scene.
#   python tools/landing_pictures_finish.py [raw dir]  -> public/images/landing/
import os, sys
from collections import deque
from PIL import Image, ImageFilter
import numpy as np

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
raw = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, 'output/design-2026-12-08/landing-raw')
out = os.path.join(root, 'public/images/landing'); os.makedirs(out, exist_ok=True)
CUT = ['canal', 'dam', 'toy', 'temple', 'bazaar', 'volcano', 'island']
MAXW = 1400

def view_part(im):
    a = np.asarray(im.convert('RGB')).astype(int)
    band = a[0, 0]
    top = 0
    while top < a.shape[0] and np.abs(a[top, a.shape[1] // 2] - band).sum() < 6: top += 1
    return im.crop((0, top, im.width, im.height))

def largest(mask):
    # keep the largest connected piece (4-neighbour), worked on a quarter-size grid, then grown back
    small = Image.fromarray((mask * 255).astype(np.uint8)).resize((mask.shape[1] // 4, mask.shape[0] // 4), Image.BOX)
    m = np.asarray(small) > 40
    lab = np.zeros(m.shape, int); best, best_n, cur = 0, 0, 0
    for y in range(m.shape[0]):
        for x in range(m.shape[1]):
            if m[y, x] and not lab[y, x]:
                cur += 1; n = 0; q = deque([(y, x)]); lab[y, x] = cur
                while q:
                    cy, cx = q.popleft(); n += 1
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < m.shape[0] and 0 <= nx < m.shape[1] and m[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = cur; q.append((ny, nx))
                if n > best_n: best, best_n = cur, n
    keep = Image.fromarray(((lab == best) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5)).resize((mask.shape[1], mask.shape[0]), Image.NEAREST)
    return np.asarray(keep) > 0

def cutout(name):
    im = view_part(Image.open(os.path.join(raw, f'{name}.png')))
    a = np.asarray(im.convert('RGB')).astype(float)
    bg = a[-4, 4]
    d = np.sqrt(((a - bg) ** 2).sum(-1))
    alpha = np.clip((d - 6) / 22, 0, 1)
    alpha = alpha * largest(alpha > 0.3)
    rgba = Image.fromarray(np.dstack([a, alpha * 255]).astype(np.uint8), 'RGBA')
    rgba = rgba.crop(rgba.getbbox())
    if rgba.width > MAXW: rgba = rgba.resize((MAXW, round(rgba.height * MAXW / rgba.width)), Image.LANCZOS)
    return rgba

sizes = {}
for name in CUT:
    img = cutout(name)
    path = os.path.join(out, f'stage-{name}.webp'); img.save(path, 'WEBP', quality=82, method=6)
    sizes[name] = (img.size, os.path.getsize(path))
    if name == 'canal':
        # line drawing: edges of the picture and of its outline, as light lines on transparent
        a = np.asarray(img).astype(float); al = a[..., 3] / 255
        g = Image.fromarray((np.dot(a[..., :3], [.299, .587, .114]) * al).astype(np.uint8))
        e = np.asarray(g.filter(ImageFilter.FIND_EDGES)).astype(float) * 1.6 + np.asarray(Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES)).astype(float) * 2
        e = np.where(e > 38, np.clip(e * 1.2, 0, 255), 0)
        lines = np.zeros(a.shape, np.uint8); lines[..., 0], lines[..., 1], lines[..., 2] = 170, 230, 255; lines[..., 3] = e.astype(np.uint8)
        lp = os.path.join(out, 'stage-canal-lines.webp'); Image.fromarray(lines, 'RGBA').save(lp, 'WEBP', quality=80, method=6)
        sizes['canal-lines'] = (img.size, os.path.getsize(lp))
school = view_part(Image.open(os.path.join(raw, 'school.png'))).convert('RGB')
school = school.resize((MAXW, round(school.height * MAXW / school.width)), Image.LANCZOS)
sp = os.path.join(out, 'inside-school.webp'); school.save(sp, 'WEBP', quality=80, method=6); sizes['school'] = (school.size, os.path.getsize(sp))
for k, (s, b) in sizes.items(): print(k, s, f'{b / 1024:.0f} KB')
