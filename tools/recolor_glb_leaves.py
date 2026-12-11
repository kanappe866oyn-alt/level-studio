# (2026-12-01, docs chapter 59) A copy of a GLB whose (one) leaf picture is recoloured: hue turned to green, brightness kept,
# transparency kept; meshes and materials byte for byte. Used for MegaKit Bush_Common (CC0, public/plant/16), whose leaves
# are the red twisted-tree leaves, and TwistedTree_1 (the giant tree). Then shrink pictures with tools/slim_glb.py.
#   python tools/recolor_glb_leaves.py IN.glb OUT.glb [HUE_DEG=100] [SAT=0.75] [VAL=0.85]
import io, json, struct, sys, colorsys
from PIL import Image
import numpy as np
src, dst = sys.argv[1], sys.argv[2]
hue = float(sys.argv[3]) if len(sys.argv) > 3 else 100.0
satk = float(sys.argv[4]) if len(sys.argv) > 4 else 0.75
valk = float(sys.argv[5]) if len(sys.argv) > 5 else 0.85
b = open(src, 'rb').read(); jl = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + jl]); off = 20 + jl
bl = struct.unpack('<I', b[off:off + 4])[0]; binary = bytearray(b[off + 8:off + 8 + bl])
# the leaf picture: the only picture, or the one whose name says leaves (a tree has bark pictures too)
leafs = [i for i in j['images'] if 'lea' in (i.get('name') or '').lower()] if len(j['images']) > 1 else j['images']
assert len(leafs) == 1, [i.get('name') for i in j['images']]
im = leafs[0]; bv = j['bufferViews'][im['bufferView']]
I = Image.open(io.BytesIO(bytes(binary[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]))).convert('RGBA')
a = np.asarray(I).astype(np.float32) / 255
rgb = a[..., :3]; mx = rgb.max(-1); mn = rgb.min(-1)
s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
h = np.full(mx.shape, hue / 360.0)
v = mx * valk; s = np.clip(s * satk, 0, 1)
# HSV -> RGB (vectorised)
i = np.floor(h * 6).astype(int) % 6; f = h * 6 - np.floor(h * 6)
p = v * (1 - s); q = v * (1 - f * s); t = v * (1 - (1 - f) * s)
out = np.zeros_like(rgb)
for k, (r, g, bb) in enumerate([(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]):
    m = i == k; out[..., 0][m] = r[m]; out[..., 1][m] = g[m]; out[..., 2][m] = bb[m]
res = np.concatenate([out, a[..., 3:]], -1)
buf = io.BytesIO(); Image.fromarray((res * 255).round().astype(np.uint8), 'RGBA').save(buf, 'PNG', optimize=True)
data = buf.getvalue()
# put the new picture at the end of the binary chunk (the old one stays unused; slim_glb.py rewrites and drops it)
while len(binary) % 4: binary.append(0)
j['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
binary += data
while len(binary) % 4: binary.append(0)
im['bufferView'] = len(j['bufferViews']) - 1
j['buffers'][0]['byteLength'] = len(binary)
js = json.dumps(j, separators=(',', ':')).encode('utf8'); js += b' ' * ((4 - len(js) % 4) % 4)
open(dst, 'wb').write(struct.pack('<III', 0x46546c67, 2, 12 + 8 + len(js) + 8 + len(binary)) + struct.pack('<II', len(js), 0x4e4f534a) + js + struct.pack('<II', len(binary), 0x004e4942) + bytes(binary))
print(dst, 'mean leaf rgb', [round(float(out[..., k][a[..., 3] > 0.5].mean() * 255)) for k in range(3)])
