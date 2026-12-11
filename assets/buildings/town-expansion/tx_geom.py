"""Geometry kit + GLB writer for the town-expansion buildings.

Pure Python + numpy. Units are metres. glTF convention: Y up, front = +Z.
Every solid is convex (boxes, extruded convex polygons), so outward normals are
found with a centroid test and faces are flat shaded.
"""
import json
import struct

import numpy as np

ASSET_GENERATOR = 'town-expansion build_town_expansion.py (numpy, no Blender)'


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


class Model:
    def __init__(self, name, materials):
        self.name = name
        self.materials = materials          # name -> dict(color='#rrggbb', rough=float, role=str)
        self.parts = {}                     # part -> mat -> dict(pos, nor, idx)
        self.solids = []                    # (part, mat, aabb_min, aabb_max)

    # -- primitives -------------------------------------------------------
    def solid(self, part, mat, verts, faces):
        assert mat in self.materials, mat
        v = np.asarray(verts, dtype=np.float64)
        cen = v.mean(axis=0)
        prim = self.parts.setdefault(part, {}).setdefault(mat, {'pos': [], 'nor': [], 'idx': []})
        for f in faces:
            pts = v[list(f)]
            n = np.zeros(3)
            for i in range(len(pts)):                      # Newell normal
                a, b = pts[i], pts[(i + 1) % len(pts)]
                n += (a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])
            ln = np.linalg.norm(n)
            if ln < 1e-12:
                continue
            n /= ln
            order = list(f)
            if np.dot(n, pts.mean(axis=0) - cen) < 0:
                n = -n
                order = order[::-1]
            base = sum(len(p) for p in prim['pos'])
            prim['pos'].append(v[order])
            prim['nor'].append(np.tile(n, (len(order), 1)))
            for k in range(1, len(order) - 1):
                prim['idx'].append((base, base + k, base + k + 1))
        self.solids.append((part, mat, v.min(axis=0), v.max(axis=0)))

    def extrude(self, part, mat, poly, w0, w1, axes='z'):
        """Extrude a convex 2D polygon between w0 and w1.
        axes='z': poly=(x,y), w=z. 'x': poly=(z,y), w=x. 'y': poly=(x,z), w=y."""
        def mp(a, b, w):
            return {'z': (a, b, w), 'x': (w, b, a), 'y': (a, w, b)}[axes]
        n = len(poly)
        verts = [mp(a, b, w0) for a, b in poly] + [mp(a, b, w1) for a, b in poly]
        faces = [list(range(n)), list(range(n, 2 * n))]
        faces += [[i, (i + 1) % n, n + (i + 1) % n, n + i] for i in range(n)]
        self.solid(part, mat, verts, faces)

    def box(self, part, mat, x0, x1, y0, y1, z0, z1):
        x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
        self.extrude(part, mat, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], z0, z1, 'z')

    def cyl(self, part, mat, cx, cz, y0, y1, r, seg=12):
        poly = [(cx + r * np.cos(2 * np.pi * i / seg), cz + r * np.sin(2 * np.pi * i / seg)) for i in range(seg)]
        self.extrude(part, mat, poly, y0, y1, 'y')

    def cyl_x(self, part, mat, cy, cz, x0, x1, r, seg=10):
        poly = [(cz + r * np.cos(2 * np.pi * i / seg), cy + r * np.sin(2 * np.pi * i / seg)) for i in range(seg)]
        self.extrude(part, mat, poly, x0, x1, 'x')

    # -- finishing --------------------------------------------------------
    def bounds(self):
        mins = np.min([s[2] for s in self.solids], axis=0)
        maxs = np.max([s[3] for s in self.solids], axis=0)
        return mins, maxs

    def recenter(self):
        """Move origin to the XZ centre of the overall bounds, Y=0 on the lowest point."""
        mins, maxs = self.bounds()
        shift = np.array([-(mins[0] + maxs[0]) / 2, -mins[1], -(mins[2] + maxs[2]) / 2])
        for mats in self.parts.values():
            for prim in mats.values():
                prim['pos'] = [p + shift for p in prim['pos']]
        self.solids = [(p, m, a + shift, b + shift) for p, m, a, b in self.solids]
        return shift

    def arrays(self):
        out = {}
        for part, mats in self.parts.items():
            for mat, prim in mats.items():
                pos = np.concatenate(prim['pos']).astype(np.float32)
                nor = np.concatenate(prim['nor']).astype(np.float32)
                idx = np.array(prim['idx'], dtype=np.uint32).reshape(-1)
                out[(part, mat)] = (pos, nor, idx)
        return out


# -- face-local placement ----------------------------------------------------
FACES = {'front': ((0, 0, 1), (1, 0, 0)), 'back': ((0, 0, -1), (-1, 0, 0)),
         'right': ((1, 0, 0), (0, 0, -1)), 'left': ((-1, 0, 0), (0, 0, 1))}


class Face:
    """u runs to the viewer's right when looking at the face from outside, n is outward."""
    def __init__(self, name, d):
        self.name, self.d = name, d
        self.N, self.T = FACES[name]

    def pt(self, u, y, n):
        return (self.N[0] * (self.d + n) + self.T[0] * u, y, self.N[2] * (self.d + n) + self.T[2] * u)

    def box(self, M, part, mat, u0, u1, y0, y1, n0, n1):
        a, b = self.pt(u0, y0, n0), self.pt(u1, y1, n1)
        M.box(part, mat, a[0], b[0], a[1], b[1], a[2], b[2])


def window(M, F, u, yc, w, h, part='Windows', fr=0.08, pr=0.10, mull='cross', sill=True,
           shutter=None, glass='window_glass', fmat='frame_wood'):
    y0, y1, u0, u1 = yc - h / 2, yc + h / 2, u - w / 2, u + w / 2
    F.box(M, part, glass, u0, u1, y0, y1, 0, 0.025)
    F.box(M, part, fmat, u0 - fr, u0, y0 - fr, y1 + fr, 0, pr)
    F.box(M, part, fmat, u1, u1 + fr, y0 - fr, y1 + fr, 0, pr)
    F.box(M, part, fmat, u0, u1, y1, y1 + fr, 0, pr)
    F.box(M, part, fmat, u0, u1, y0 - fr, y0, 0, pr)
    if sill:
        F.box(M, part, fmat, u0 - fr - 0.06, u1 + fr + 0.06, y0 - fr - 0.05, y0 - fr, 0, pr + 0.08)
    if mull in ('cross', 'vert'):
        F.box(M, part, fmat, u - 0.02, u + 0.02, y0, y1, 0, pr * 0.7)
    if mull == 'cross':
        F.box(M, part, fmat, u0, u1, yc - 0.02, yc + 0.02, 0, pr * 0.7)
    if mull == 'louvre':
        k = 0
        while y0 + 0.07 + k * 0.14 < y1:
            yy = y0 + 0.07 + k * 0.14
            F.box(M, part, fmat, u0, u1, yy, yy + 0.05, 0, 0.07)
            k += 1
    if shutter:
        sw = w / 2
        F.box(M, part, shutter, u0 - fr - sw, u0 - fr, y0 - fr, y1 + fr, 0, 0.05)
        F.box(M, part, shutter, u1 + fr, u1 + fr + sw, y0 - fr, y1 + fr, 0, 0.05)


def door(M, F, u, y0, w, h, leaf='door_paint', part='Entrance', glass_panel=True, handle_side=1):
    fr, dp = 0.10, 0.14
    F.box(M, part, 'frame_wood', u - w / 2 - fr, u - w / 2, y0, y0 + h + fr, 0, dp)
    F.box(M, part, 'frame_wood', u + w / 2, u + w / 2 + fr, y0, y0 + h + fr, 0, dp)
    F.box(M, part, 'frame_wood', u - w / 2, u + w / 2, y0 + h, y0 + h + fr, 0, dp)
    F.box(M, part, leaf, u - w / 2, u + w / 2, y0, y0 + h, 0, 0.07)
    if glass_panel:
        F.box(M, part, 'window_glass', u - w / 2 + 0.15, u + w / 2 - 0.15, y0 + h * 0.5, y0 + h - 0.2, 0.07, 0.09)
        F.box(M, part, 'frame_wood', u - w / 2 + 0.15, u + w / 2 - 0.15, y0 + h * 0.5 - 0.05, y0 + h * 0.5, 0.07, 0.10)
    hx = u + handle_side * (w / 2 - 0.14)
    F.box(M, part, 'frame_wood', hx - 0.025, hx + 0.025, y0 + 0.95, y0 + 1.15, 0.07, 0.13)


def gable_roof(M, axis, c, half, eave_y, slope, w0, w1, ov_s, ov_r, roof_mat='roof_tile',
               wall_mat='wall_plaster', thick=0.16, gap=0.04, ribs=0.6, gable_wall=True,
               part_roof='Roof', part_gable='Gable walls'):
    """Ridge runs along `axis` ('x' or 'z') through span-coordinate c.
    half: half span, w0..w1: wall extent along the ridge, ov_*: overhangs."""
    ax = 'z' if axis == 'z' else 'x'

    def yg(p):
        return eave_y + slope * (half - abs(p))

    pe = half + ov_s
    ytop0 = yg(0) + gap + thick
    for s in (-1, 1):
        poly = [(c + s * pe, yg(pe) + gap), (c, yg(0) + gap), (c, ytop0), (c + s * pe, yg(pe) + gap + thick)]
        M.extrude(part_roof, roof_mat, poly, w0 - ov_r, w1 + ov_r, ax)
        if ribs:
            n = int((w1 - w0 + 2 * ov_r) / ribs)
            for k in range(n + 1):
                wk = w0 - ov_r + 0.05 + k * ((w1 - w0 + 2 * ov_r - 0.16) / max(n, 1))
                rp = [(c + s * pe, yg(pe) + gap + thick), (c, ytop0), (c, ytop0 + 0.045), (c + s * pe, yg(pe) + gap + thick + 0.045)]
                M.extrude(part_roof, roof_mat, rp, wk, wk + 0.07, ax)
    cap = [(c - 0.32, ytop0 - 0.32 * slope - 0.04), (c + 0.32, ytop0 - 0.32 * slope - 0.04), (c, ytop0 + 0.11)]
    M.extrude(part_roof, roof_mat, cap, w0 - ov_r, w1 + ov_r, ax)
    if gable_wall:
        M.extrude(part_gable, wall_mat, [(c - half, eave_y), (c + half, eave_y), (c, eave_y + slope * half)], w0, w1, ax)
    return ytop0 + 0.11


# -- GLB ---------------------------------------------------------------------
def write_glb(M, path, extras):
    arrays = M.arrays()
    mat_names = list(M.materials)
    gltf = {'asset': {'version': '2.0', 'generator': ASSET_GENERATOR},
            'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [], 'meshes': [], 'materials': [],
            'accessors': [], 'bufferViews': [], 'buffers': []}
    for name in mat_names:
        spec = M.materials[name]
        lin = [srgb_to_linear(c) for c in hex_rgb(spec['color'])] + [1.0]
        gltf['materials'].append({'name': name, 'pbrMetallicRoughness': {
            'baseColorFactor': lin, 'metallicFactor': 0.0, 'roughnessFactor': spec.get('rough', 0.9)}})
    blob = bytearray()

    def add_view(data, target):
        while len(blob) % 4:
            blob.append(0)
        gltf['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target})
        blob.extend(data)
        return len(gltf['bufferViews']) - 1

    children = []
    for part in M.parts:
        prims = []
        for mat in M.parts[part]:
            pos, nor, idx = arrays[(part, mat)]
            ia = len(gltf['accessors'])
            ctype, dt = (5123, np.uint16) if len(pos) < 65535 else (5125, np.uint32)
            gltf['accessors'] += [
                {'bufferView': add_view(pos.tobytes(), 34962), 'componentType': 5126, 'count': len(pos), 'type': 'VEC3',
                 'min': [float(x) for x in pos.min(axis=0)], 'max': [float(x) for x in pos.max(axis=0)]},
                {'bufferView': add_view(nor.tobytes(), 34962), 'componentType': 5126, 'count': len(nor), 'type': 'VEC3'},
                {'bufferView': add_view(idx.astype(dt).tobytes(), 34963), 'componentType': ctype, 'count': len(idx), 'type': 'SCALAR'}]
            prims.append({'attributes': {'POSITION': ia, 'NORMAL': ia + 1}, 'indices': ia + 2, 'material': mat_names.index(mat), 'mode': 4})
        gltf['meshes'].append({'name': part, 'primitives': prims})
        gltf['nodes'].append({'name': part, 'mesh': len(gltf['meshes']) - 1})
        children.append(len(gltf['nodes']))          # index after the root (inserted at 0)
    gltf['nodes'] = [{'name': M.name, 'children': children, 'extras': extras}] + gltf['nodes']
    while len(blob) % 4:
        blob.append(0)
    gltf['buffers'] = [{'byteLength': len(blob)}]
    js = json.dumps(gltf, separators=(',', ':'), ensure_ascii=True).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<I4s', len(js), b'JSON') + js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
    return total


def read_glb(path):
    """Independent re-parse used for verification: returns (gltf json, {accessor: ndarray})."""
    raw = open(path, 'rb').read()
    magic, ver, length = struct.unpack_from('<4sII', raw, 0)
    assert magic == b'glTF' and ver == 2 and length == len(raw), 'bad GLB header'
    jl, jt = struct.unpack_from('<I4s', raw, 12)
    gltf = json.loads(raw[20:20 + jl])
    bo = 20 + jl
    bl, bt = struct.unpack_from('<I4s', raw, bo)
    blob = raw[bo + 8:bo + 8 + bl]
    acc = {}
    for i, a in enumerate(gltf['accessors']):
        bv = gltf['bufferViews'][a['bufferView']]
        dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}[a['componentType']]
        nc = {'VEC3': 3, 'SCALAR': 1}[a['type']]
        acc[i] = np.frombuffer(blob, dtype=dt, count=a['count'] * nc, offset=bv['byteOffset']).reshape(-1, nc)
    return gltf, acc
