# (2026-11-30, docs chapter 57) Light copies of textured GLB models: every embedded picture is shrunk to at most MAX
# pixels (bark, normal maps and other opaque pictures as JPEG, pictures that use transparency as PNG), the meshes and
# materials are kept byte for byte. Used for the Quaternius Stylized Nature MegaKit trees and plants (CC0), whose 2048 px
# bark pictures made each tree 8.6-11 MB.
#   python tools/slim_glb.py IN.glb OUT.glb [MAX=512] [OPAQUE_MAX=256]
import io, json, struct, sys
from PIL import Image

def read_glb(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF'
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    off = 20 + jl
    bl = struct.unpack('<I', b[off:off + 4])[0]
    return j, bytearray(b[off + 8:off + 8 + bl])

def uses_alpha(img):
    if img.mode != 'RGBA': return False
    a = img.getchannel('A')
    lo, hi = a.getextrema()
    return lo < 250

def slim(src, dst, max_px=512, opaque_px=256):
    j, binary = read_glb(src)
    views = j['bufferViews']
    replace = {}
    alpha_imgs = set()
    # pictures used as normal maps stay opaque (their alpha is unused)
    normal_tex = {m.get('normalTexture', {}).get('index') for m in j.get('materials', [])} - {None}
    normal_imgs = {j['textures'][t]['source'] for t in normal_tex}
    for i, im in enumerate(j.get('images', [])):
        bv = views[im['bufferView']]
        data = bytes(binary[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
        img = Image.open(io.BytesIO(data))
        img.load()
        alpha = i not in normal_imgs and uses_alpha(img.convert('RGBA'))
        limit = max_px if alpha else opaque_px
        w, h = img.size
        k = min(1.0, limit / max(w, h))
        if k < 1: img = img.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
        out = io.BytesIO()
        if alpha:
            img.convert('RGBA').save(out, 'PNG', optimize=True); im['mimeType'] = 'image/png'
        else:
            img.convert('RGB').save(out, 'JPEG', quality=86); im['mimeType'] = 'image/jpeg'
        replace[im['bufferView']] = out.getvalue()
    # rebuild the binary chunk: every view in order, 4-byte aligned
    nb = bytearray()
    for vi, bv in enumerate(views):
        data = replace.get(vi)
        if data is None: data = bytes(binary[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])
        while len(nb) % 4: nb.append(0)
        bv['byteOffset'] = len(nb); bv['byteLength'] = len(data)
        nb.extend(data)
    while len(nb) % 4: nb.append(0)
    j['buffers'][0]['byteLength'] = len(nb)
    j.setdefault('asset', {})['extras'] = {'slimmed': f'pictures <= {max_px} px (opaque <= {opaque_px} px), docs chapter 57'}
    js = json.dumps(j, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    total = 12 + 8 + len(js) + 8 + len(nb)
    with open(dst, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js)
        f.write(struct.pack('<I', len(nb)) + b'BIN\x00' + nb)
    return total

if __name__ == '__main__':
    a = sys.argv
    n = slim(a[1], a[2], int(a[3]) if len(a) > 3 else 512, int(a[4]) if len(a) > 4 else 256)
    print(a[2], round(n / 1e6, 3), 'MB')
