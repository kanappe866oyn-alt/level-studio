"""Register Claude's three original town models; never modifies their source folder."""
import json
from pathlib import Path
import shutil
import sys

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assets/buildings/town-expansion'
sys.path.insert(0, str(SOURCE))
from tx_buildings import BUILDERS  # noqa: E402

def load(path):
    return json.loads(path.read_text(encoding='utf-8'))

def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

dimensions = load(ROOT / 'src/data/model_dimensions.json')
calibration = load(ROOT / 'src/data/model_calibration.json')
entries = load(ROOT / 'src/data/building_entries.json')
for variant, (name, builder) in enumerate(BUILDERS.items(), 4):
    metadata = load(SOURCE / 'data' / f'{name}.json')
    model, _ = builder()
    model.recenter()
    minimum, maximum = model.bounds()
    assert all(abs(float(maximum[i] - minimum[i]) - metadata['size'][i]) < 1e-5 for i in range(3))
    path = f'/building/{variant}.glb'
    parts = []
    for label, material, low, high in model.solids:
        # Low masonry surfaces and the dock/stairs use their actual flat tops.
        walking = label in ('Plinth', 'Entry steps', 'Dock', 'Dock stairs') or (
            material == 'base_stone' and label in ('Annex', 'Back door') and high[1] <= .35)
        parts.append(dict(name=label, role='platform' if walking else 'wall',
                          min=[round(float(v), 6) for v in low], max=[round(float(v), 6) for v in high]))
    # Removing contained boxes preserves the conservative collision union.
    # Keep the platform surfaces separately from the closed building envelope.
    parts = [p for i, p in enumerate(parts) if not any(
        q['role'] == p['role'] and all(q['min'][k] <= p['min'][k] and q['max'][k] >= p['max'][k] for k in range(3))
        and (q['min'] != p['min'] or q['max'] != p['max'] or j < i)
        for j, q in enumerate(parts) if i != j)]
    entry = metadata['building_entries_compatible']
    entry.update(path=path, parts=metadata['parts'], collisionParts=parts,
                 approachZ=max(entry['ramp']['near'] + .1, metadata['entrance_mesh_bounds_measured']['max'][2] + .5))
    entry['ramp'].pop('note', None)
    entries[str(variant)] = entry
    dimensions[path] = dict(size=metadata['size'], center=[0, metadata['size'][1] / 2, 0], minY=0)
    calibration[f'building/{variant}'] = dict(factor=.625, note=f"{metadata['label_ja']}。メートルで制作した実寸を等倍で使用。正面+Z。")
    shutil.copyfile(SOURCE / 'glb' / f'{name}.glb', ROOT / 'public' / 'building' / f'{variant}.glb')
    print(f'{variant}: {name}, {len(parts)} collision boxes')
save(ROOT / 'src/data/model_dimensions.json', dimensions)
save(ROOT / 'src/data/model_calibration.json', calibration)
save(ROOT / 'src/data/building_entries.json', entries)
