"""Regenerate the town-expansion buildings: GLB, review images, and data JSON.

    python build_town_expansion.py            (from any directory)

Outputs (next to this script): glb/, previews/, data/. Existing files are overwritten
only inside those three folders; nothing outside this directory is touched.
Needs: Python 3.9+, numpy, Pillow. No Blender, no external assets.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from tx_geom import write_glb, read_glb, srgb_to_linear, hex_rgb          # noqa: E402
from tx_buildings import BUILDERS                                         # noqa: E402
import tx_render as R                                                     # noqa: E402

for d in ('glb', 'previews', 'data'):
    (HERE / d).mkdir(exist_ok=True)
SCALE_NOTE = 1.6      # existing app multiplies authored sizes by 1.6; ours are authored at 1.0 in metres


def r(x, n=3):
    return [round(float(v), n) for v in x] if hasattr(x, '__len__') else round(float(x), n)


def verify_and_measure(path):
    gltf, acc = read_glb(path)
    assert not gltf.get('images') and not gltf.get('textures'), 'external/embedded textures found'
    assert all('uri' not in b for b in gltf['buffers']), 'external buffer'
    tris = verts = 0
    mn = np.full(3, np.inf); mx = np.full(3, -np.inf)
    part_bounds, prim_count = {}, 0
    ok_winding = total = 0
    for mesh in gltf['meshes']:
        pmn = np.full(3, np.inf); pmx = np.full(3, -np.inf)
        for p in mesh['primitives']:
            prim_count += 1
            pos = acc[p['attributes']['POSITION']]; nor = acc[p['attributes']['NORMAL']]; idx = acc[p['indices']].reshape(-1, 3)
            assert idx.max() < len(pos)
            assert np.allclose(np.linalg.norm(nor, axis=1), 1, atol=1e-3)
            a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
            geo = np.cross(b - a, c - a)
            ok_winding += int((np.einsum('ij,ij->i', geo, nor[idx[:, 0]]) > 0).sum()); total += len(idx)
            tris += len(idx); verts += len(pos)
            pmn = np.minimum(pmn, pos.min(0)); pmx = np.maximum(pmx, pos.max(0))
        part_bounds[mesh['name']] = dict(min=r(pmn), max=r(pmx))
        mn = np.minimum(mn, pmn); mx = np.maximum(mx, pmx)
    assert ok_winding == total, 'winding disagrees with normals on %d triangles' % (total - ok_winding)
    return dict(gltf=gltf, tris=tris, verts=verts, mn=mn, mx=mx, parts=part_bounds, prims=prim_count)


def approach_clear(M, door_cx, door_w, plane_z, floor_y):
    """No solid may intrude into the walk-up volume in front of the door (steps are below floor level)."""
    x0, x1 = door_cx - door_w / 2 - 0.2, door_cx + door_w / 2 + 0.2
    z0, z1 = plane_z + 0.2, plane_z + 1.5
    y0, y1 = floor_y + 0.02, floor_y + 2.0
    hits = []
    for part, mat, a, b in M.solids:
        if a[0] < x1 and b[0] > x0 and a[2] < z1 and b[2] > z0 and a[1] < y1 and b[1] > y0:
            hits.append(part)
    return not hits, sorted(set(hits))


def views(size, door_cx, door_z, door_w):
    h = size[1]
    tgt = np.array([0, h * 0.45, 0])
    dist = 0.5 * np.linalg.norm(size) / np.sin(np.radians(26) / 2) * 0.86

    def eye(az, el):
        a, e = np.radians(az), np.radians(el)
        return tgt + dist * np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
    return {
        'front': ('front (+Z)', eye(0, 3)), 'back': ('back (-Z)', eye(180, 3)),
        'oblique': ('oblique front-right', eye(38, 17)), 'oblique_back': ('oblique back-left', eye(-142, 17)),
        'roof': ('roof / high angle', eye(25, 52)),
    }, tgt


def main():
    manifest = []
    for name, builder in BUILDERS.items():
        M, info = builder()
        shift = M.recenter()
        glb_path = HERE / 'glb' / (name + '.glb')
        mn, mx = M.bounds()
        size = mx - mn
        door_cx = info['door_u'] + shift[0]
        plane_z = info['front_wall_z'] + shift[2]
        clear, hits = approach_clear(M, door_cx, info['door_w'], plane_z, info['floor_y'])
        pl = info['plinth']
        footprint = [pl[0] + shift[0], pl[1] + shift[0], pl[2] + shift[2], pl[3] + shift[2]]
        entrance = dict(
            id='primary', door_center=r([door_cx, info['floor_y'] + info['door_h'] / 2, plane_z]),
            door_width=info['door_w'], door_height=info['door_h'], floor_y=info['floor_y'],
            door_plane_z=round(float(plane_z), 3), faces='+Z', approach_direction='+Z',
            steps=[dict(top_y=s['top'], x_range=r([s['x0'] + shift[0], s['x1'] + shift[0]]),
                        z_range=r([s['z0'] + shift[2], s['z1'] + shift[2]])) for s in info['steps']],
            overhang_bottom_y=info['overhang_bottom'], approach_volume_clear=clear, approach_intruding_parts=hits)
        extras = dict(units='meters', up='+Y', front='+Z', origin='XZ centre of overall bounds, Y=0 on ground',
                      size=r(size), asset_id=name)
        write_glb(M, glb_path, extras)
        meas = verify_and_measure(glb_path)
        # entrance mesh, measured back from the written file
        ent = meas['parts']['Entrance']
        sec = None
        if 'secondary' in info:
            s = info['secondary']
            sec = dict(id='loading_dock', door_center=r([s['u'] + shift[0], s['floor_y'] + s['h'] / 2, s['wall_z'] + shift[2]]),
                       door_width=s['w'], door_height=s['h'], floor_y=s['floor_y'], door_plane_z=round(float(s['wall_z'] + shift[2]), 3),
                       dock_platform=dict(x_range=r([s['dock']['x0'] + shift[0], s['dock']['x1'] + shift[0]]),
                                          z_range=r([s['dock']['z0'] + shift[2], s['dock']['z1'] + shift[2]]), top_y=s['dock']['top']),
                       stairs=dict(x_range=r([s['stairs']['x0'] + shift[0], s['stairs']['x1'] + shift[0]]),
                                   z_range=r([s['stairs']['z0'] + shift[2], s['stairs']['z1'] + shift[2]]),
                                   riser=s['stairs']['riser'], count=s['stairs']['count']))
        used = sorted({m for mats in M.parts.values() for m in mats})
        materials = [dict(name=m, role=M.materials[m]['role'], base_color_srgb=M.materials[m]['color'],
                          base_color_linear=r([srgb_to_linear(c) for c in hex_rgb(M.materials[m]['color'])], 4),
                          roughness=M.materials[m]['rough'], metallic=0.0) for m in used]
        file_bytes = glb_path.stat().st_size
        data = dict(
            id=name, label_ja=info['label_ja'], file='glb/%s.glb' % name, notes=info['notes'],
            coordinate_system=dict(handedness='right', up='+Y', front='+Z', units='meters',
                                   origin='XZ centre of the overall bounding box; Y=0 is the ground (lowest point)'),
            size=r(mx - mn), bounds=dict(min=r(mn), max=r(mx)),
            measured_from_glb=dict(size=r(meas['mx'] - meas['mn']), min=r(meas['mn']), max=r(meas['mx'])),
            size_if_app_applies_1_6x=r((mx - mn) * SCALE_NOTE),
            ground_footprint=dict(x=r(footprint[:2]), z=r(footprint[2:]), note='plinth/base slab, collision starting point'),
            entrance=entrance, secondary_entrance=sec,
            entrance_mesh_bounds_measured=ent,
            building_entries_compatible=dict(  # same keys as src/data/building_entries.json, unscaled metres
                path='/building/%s.glb' % name, size=r(mx - mn), doorX=round(float(door_cx), 3), doorZ=round(float(plane_z), 3),
                doorWidth=info['door_w'], collisionFront=round(float(plane_z + 0.1), 3), overhangBottom=info['overhang_bottom'],
                ramp=dict(x=round(float(door_cx), 3), width=round(info['door_w'] + 0.6, 3),
                          near=round(float(max(s['z1'] for s in info['steps']) + shift[2]), 3), far=round(float(plane_z), 3),
                          height=info['floor_y'], note='stepped, see entrance.steps; ramp is the equivalent envelope')),
            materials=materials,
            material_roles={m['role']: m['name'] for m in materials if m['role'] in ('wall', 'roof', 'base')},
            stats=dict(triangles=meas['tris'], vertices=meas['verts'], meshes=len(meas['gltf']['meshes']),
                       primitives=meas['prims'], materials=len(meas['gltf']['materials']), textures=0, file_bytes=file_bytes),
            parts=meas['parts'])
        (HERE / 'data' / (name + '.json')).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        manifest.append(data)

        # --- review images ------------------------------------------------
        tris, nor, col = R.model_tris(M)
        gt, gn = R.ground_quad(0, 0, 60)
        person = R.person_tris(door_cx + info['door_w'] / 2 + 1.0, plane_z + 1.3)
        T = np.concatenate([tris, person[0], gt]); N = np.concatenate([nor, person[1], gn])
        C = np.concatenate([col, person[2], np.tile([0.7, 0.68, 0.6], (2, 1))])
        gid = len(tris) + len(person[0])
        vs, tgt = views(mx - mn, door_cx, plane_z, info['door_w'])
        for key, (lab, eye) in vs.items():
            im = R.render(T, N, C, eye, tgt, shadow_rect=footprint, ground_id_from=gid)
            R.label(im, '%s  |  %s' % (name, lab)).save(HERE / 'previews' / ('%s_%s.png' % (name, key)))
        print('%-24s tris=%5d meshes=%d mats=%d %.0f KB size=%s' % (
            name, meas['tris'], len(meas['gltf']['meshes']), len(meas['gltf']['materials']), file_bytes / 1024, r(mx - mn, 2)))

    (HERE / 'data' / 'town_expansion_manifest.json').write_text(
        json.dumps(dict(generator='build_town_expansion.py', buildings=manifest), ensure_ascii=False, indent=2), encoding='utf-8')
    # overview sheet from the oblique shots
    ims = [Image.open(HERE / 'previews' / ('%s_oblique.png' % b['id'])) for b in manifest]
    w, h = ims[0].size
    sheet = Image.new('RGB', (w * 3 // 2, h // 2))
    for i, im in enumerate(ims):
        sheet.paste(im.resize((w // 2, h // 2), Image.LANCZOS), (i * w // 2, 0))
    sheet.save(HERE / 'previews' / 'overview_oblique.png')


if __name__ == '__main__':
    main()
