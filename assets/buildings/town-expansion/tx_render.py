"""Tiny numpy z-buffer renderer for review images (flat shading, outline pass, soft ground shadow)."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont

from tx_geom import hex_rgb

KEY = np.array([-0.45, 0.78, 0.5]); KEY /= np.linalg.norm(KEY)
FILL = np.array([0.5, 0.45, -0.7]); FILL /= np.linalg.norm(FILL)


def model_tris(M, shift_applied=True):
    tris, nors, cols = [], [], []
    for (part, mat), (pos, nor, idx) in M.arrays().items():
        rgb = np.array(hex_rgb(M.materials[mat]['color']))
        t = idx.reshape(-1, 3)
        tris.append(pos[t]); nors.append(nor[t[:, 0]]); cols.append(np.tile(rgb, (len(t), 1)))
    return np.concatenate(tris), np.concatenate(nors), np.concatenate(cols)


def person_tris(x, z, facing=0.0, h=1.7):
    """Render-only 1.7 m figure made of boxes (scale reference, not part of any GLB)."""
    from tx_geom import Model
    m = Model('p', {'c': dict(color='#3d4a5c'), 's': dict(color='#c8a384')})
    m.box('p', 'c', x - .17, x - .03, 0, .8, z - .08, z + .08)
    m.box('p', 'c', x + .03, x + .17, 0, .8, z - .08, z + .08)
    m.box('p', 'c', x - .22, x + .22, .8, 1.4, z - .11, z + .11)
    m.box('p', 'c', x - .32, x - .22, .85, 1.35, z - .07, z + .07)
    m.box('p', 'c', x + .22, x + .32, .85, 1.35, z - .07, z + .07)
    m.box('p', 's', x - .1, x + .1, 1.45, 1.68, z - .1, z + .1)
    return model_tris(m)


def ground_quad(cx, cz, half, y=0.0):
    a, b = (cx - half, cz - half), (cx + half, cz + half)
    p = np.array([[a[0], y, a[1]], [b[0], y, a[1]], [b[0], y, b[1]], [a[0], y, b[1]]])
    return np.array([[p[0], p[2], p[1]], [p[0], p[3], p[2]]]), np.array([[0, 1, 0]] * 2, float)


def render(tris, nors, cols, eye, target, fov=26.0, size=(1600, 1000), ss=2, shadow_rect=None, ground_id_from=None):
    W, H = size[0] * ss, size[1] * ss
    eye, target = np.asarray(eye, float), np.asarray(target, float)
    fwd = target - eye; fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    f = 0.5 * H / np.tan(np.radians(fov) / 2)
    rel = tris - eye
    cx_, cy_, cz_ = rel @ right, rel @ up, rel @ fwd
    ok = (cz_ > 0.1).all(axis=1) & ((nors * (eye - tris[:, 0])).sum(axis=1) > 0)
    sx, sy = W / 2 + f * cx_ / cz_, H / 2 - f * cy_ / cz_
    invw = 1.0 / np.maximum(cz_, 1e-6)
    lit = 0.34 + 0.62 * np.clip(nors @ KEY, 0, None) + 0.30 * np.clip(nors @ FILL, 0, None) + 0.10 * np.clip(nors[:, 1], 0, None)
    zbuf = np.full((H, W), np.inf, np.float32)
    ids = np.full((H, W), -1, np.int32)
    for t in np.nonzero(ok)[0]:
        x, y = sx[t], sy[t]
        x0, x1 = max(int(np.floor(x.min())), 0), min(int(np.ceil(x.max())), W - 1)
        y0, y1 = max(int(np.floor(y.min())), 0), min(int(np.ceil(y.max())), H - 1)
        if x1 < x0 or y1 < y0:
            continue
        den = (y[1] - y[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (y[0] - y[2])
        if abs(den) < 1e-9:
            continue
        px, py = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        l0 = ((y[1] - y[2]) * (px - x[2]) + (x[2] - x[1]) * (py - y[2])) / den
        l1 = ((y[2] - y[0]) * (px - x[2]) + (x[0] - x[2]) * (py - y[2])) / den
        l2 = 1 - l0 - l1
        m = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
        if not m.any():
            continue
        z = 1.0 / (l0 * invw[t, 0] + l1 * invw[t, 1] + l2 * invw[t, 2])
        sub = zbuf[y0:y1 + 1, x0:x1 + 1]
        win = m & (z < sub)
        sub[win] = z[win]
        ids[y0:y1 + 1, x0:x1 + 1][win] = t
    hit = ids >= 0
    ii = np.where(hit, ids, 0)
    img = np.where(hit[..., None], cols[ii] * lit[ii][..., None], 0.0)
    # sky gradient
    ys = np.linspace(0, 1, H)[:, None, None]
    sky = (1 - ys) * np.array([0.78, 0.85, 0.92]) + ys * np.array([0.95, 0.93, 0.88])
    img = np.where(hit[..., None], img, sky)
    # ground: grid lines + soft shadow, reconstructed from depth
    if ground_id_from is not None:
        g = hit & (ids >= ground_id_from)
        py, px = np.nonzero(g)
        z = zbuf[py, px]
        d = (fwd[None] + right[None] * ((px + .5 - W / 2) / f)[:, None] + up[None] * (-(py + .5 - H / 2) / f)[:, None])
        wp = eye[None] + d * z[:, None]
        gx, gz = wp[:, 0], wp[:, 2]
        base = np.array([0.74, 0.70, 0.62])
        line = ((np.abs(gx - np.round(gx)) < 0.012 * z / 12) | (np.abs(gz - np.round(gz)) < 0.012 * z / 12)).astype(float) * 0.06
        shade = np.ones_like(gx)
        if shadow_rect:
            x0_, x1_, z0_, z1_ = shadow_rect
            dx = np.maximum(np.maximum(x0_ + 1.2 - gx, gx - (x1_ + 1.2)), 0)
            dz = np.maximum(np.maximum(z0_ - 0.8 - gz, gz - (z1_ - 0.8)), 0)
            dist = np.hypot(dx, dz)
            shade = 1 - 0.38 * np.clip(1 - dist / 2.2, 0, 1) ** 1.5
        img[py, px] = (base[None] - line[:, None]) * shade[:, None]
    # outline: depth jumps and crease edges
    zf = np.where(hit, zbuf, 1e3)
    nb = np.where(hit[..., None], nors[ii], 0)
    e = np.zeros((H, W), bool)
    for dy, dx in ((0, 1), (1, 0)):
        za, zb = zf[:H - dy, :W - dx], zf[dy:, dx:]
        de = np.abs(za - zb) > 0.012 * np.minimum(za, zb)
        cr = (nb[:H - dy, :W - dx] * nb[dy:, dx:]).sum(-1) < 0.5
        both = hit[:H - dy, :W - dx] & hit[dy:, dx:]
        edge = (de | (cr & both))
        e[:H - dy, :W - dx] |= edge
        e[dy:, dx:] |= edge
    img = np.where(e[..., None], img * 0.55, img)
    img = img.reshape(size[1], ss, size[0], ss, 3).mean(axis=(1, 3))
    img = np.clip(img, 0, 1) ** (1 / 1.12)
    return Image.fromarray((img * 255).astype(np.uint8))


def label(im, text):
    d = ImageDraw.Draw(im)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/meiryo.ttc', 30)
    except Exception:
        font = ImageFont.load_default()
    d.rectangle([0, 0, 18 + 17 * len(text), 54], fill=(30, 30, 34))
    d.text((12, 8), text, fill=(240, 240, 235), font=font)
    return im
