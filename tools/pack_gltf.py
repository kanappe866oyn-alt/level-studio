# (2026-12-01, docs chapter 58) Pack a .gltf with its .bin and picture files into one .glb (pictures embedded as they are).
# Used for the Quaternius Stylized Nature MegaKit models (CC0) that are only in the archive's glTF folder (DeadTree_N).
#   python tools/pack_gltf.py IN.gltf OUT.glb
import json, os, struct, sys, mimetypes
src, dst = sys.argv[1], sys.argv[2]
base = os.path.dirname(src)
j = json.load(open(src, encoding='utf8'))
assert len(j['buffers']) == 1, 'one buffer expected'
binary = bytearray(open(os.path.join(base, j['buffers'][0]['uri']), 'rb').read())
for im in j.get('images', []):
    if 'uri' not in im: continue
    data = open(os.path.join(base, im['uri']), 'rb').read()
    while len(binary) % 4: binary.append(0)
    j['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
    binary += data
    im['mimeType'] = mimetypes.guess_type(im['uri'])[0] or 'image/png'
    im['name'] = im.get('name') or os.path.splitext(os.path.basename(im['uri']))[0]
    del im['uri']
    im['bufferView'] = len(j['bufferViews']) - 1
while len(binary) % 4: binary.append(0)
j['buffers'] = [{'byteLength': len(binary)}]
js = json.dumps(j, separators=(',', ':')).encode('utf8')
js += b' ' * ((4 - len(js) % 4) % 4)
out = struct.pack('<III', 0x46546c67, 2, 12 + 8 + len(js) + 8 + len(binary)) + struct.pack('<II', len(js), 0x4e4f534a) + js + struct.pack('<II', len(binary), 0x004e4942) + bytes(binary)
open(dst, 'wb').write(out)
print(dst, len(out))
