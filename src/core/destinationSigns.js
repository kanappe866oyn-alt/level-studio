import REGISTERED_LIBRARY from '../data/model_library.json' with { type: 'json' };
import { getModelDefault } from './modelCatalog.js';
import { entranceSpots } from './stagePresentation.js';
import { boxesOverlap, isUpright } from './spatialGeometry.js';
import { localRepairDisabled } from './localRepairSwitch.js';

// 行き先の標識: 依頼に「バス停」「改札・出口」があり、その設備があるのに標識が無いとき、標識のモデルを足す。
//   バス停の標識: 待合所・バス停の脇の、入口（開始点）に近い側。行き先案内標識: 改札の脇、無ければ入口の内側の壁際。
// 置く場所は、床の上で既存の物と重ならない空き（見る向き=入口側）。検査（歩行・重なり）に通るときだけ足す。
const LABELS = { bus: '赤い丸のバス停の標識', direction: '色板を並べた行き先案内標識' };
const find = label => { const e = Object.entries(REGISTERED_LIBRARY).find(([key, info]) => key.startsWith('prop/') && info.label === label); return e ? Number(e[0].split('/')[1]) : null; };
const has = (objects, variant) => variant !== null && objects.some(o => o.role === 'prop' && o.variant === variant);

export function addDestinationSigns(objects, { request = '', normalize = x => x, validate = () => true } = {}) {
  if (localRepairDisabled() || !Array.isArray(objects)) return { objects, additions: [] };
  const text = String(request).normalize('NFKC');
  const ground = objects.find(o => o.role === 'ground' && o.type === 'box' && isUpright(o));
  if (!ground) return { objects, additions: [] };
  const top = ground.pos[1] + ground.size[1] / 2, span = { minX: ground.pos[0] - ground.size[0] / 2 + .6, maxX: ground.pos[0] + ground.size[0] / 2 - .6, minZ: ground.pos[2] - ground.size[2] / 2 + .6, maxZ: ground.pos[2] + ground.size[2] / 2 - .6 };
  const spots = entranceSpots(objects), start = spots[0] ? [spots[0][0], spots[0][2]] : [ground.pos[0], ground.pos[2] + ground.size[2] / 2];
  const wants = [];
  const named = re => objects.find(o => ['prop', 'paper', 'building', 'landmark', 'vehicle'].includes(o.role) && re.test(String(o.name || '')) && !/標識|サイン|案内板/.test(String(o.name || '')) && Array.isArray(o.pos));
  if (/バス停|乗り場|バス乗/.test(text) && !has(objects, find(LABELS.bus))) { const t = named(/待合|バス停|バス乗り|乗り場/); if (t) wants.push({ label: LABELS.bus, near: t }); }
  if (/改札|出口/.test(text) && !has(objects, find(LABELS.direction))) { const t = named(/改札/); wants.push({ label: LABELS.direction, near: t || { pos: [start[0], 0, start[1]], size: [1, 1, 1], entrance: true } }); }
  let current = objects;
  const additions = [];
  for (const [index, want] of wants.entries()) {
    const variant = find(want.label), size = variant !== null ? getModelDefault('prop', variant)?.size : null;
    if (!size) continue;
    const around = Math.max(want.near.size[0], want.near.size[2]) / 2 + Math.max(size[0], size[2]) / 2 + .9;
    const ring = Array.from({ length: 16 }, (_, k) => { const a = k * Math.PI / 8; return [want.near.pos[0] + Math.sin(a) * around, want.near.pos[2] + Math.cos(a) * around]; });
    // Beside an entrance the sign stands off to the side, out of the line people walk in by.
    const side = [[-2.8, 1.6], [2.8, 1.6], [-2.8, -1.6], [2.8, -1.6]].map(([dx, dz]) => [start[0] + dx, start[1] + dz]);
    const candidates = (want.near.entrance ? side : ring)
      .filter(([x, z]) => x >= span.minX && x <= span.maxX && z >= span.minZ && z <= span.maxZ)
      .sort((a, b) => Math.hypot(a[0] - start[0], a[1] - start[1]) - Math.hypot(b[0] - start[0], b[1] - start[1]));
    for (const [x, z] of candidates) {
      const sign = { id: `dest_sign_${index}`, name: want.label, role: 'prop', variant, type: 'box', material: 0, color: null, pos: [x, top + size[1] / 2, z], size: [...size], rot: [0, Math.atan2(start[0] - x, start[1] - z), 0] };
      if (current.some(o => o.role !== 'ground' && o.type === 'box' && Array.isArray(o.pos) && o.size[1] > .3 && boxesOverlap({ ...sign, size: [size[0] + .6, size[1], size[2] + .6] }, o))) continue;
      const candidate = normalize([...current, sign]);
      if (!candidate.some(o => o.id === sign.id) || !validate(candidate)) continue;
      current = candidate;
      additions.push({ id: sign.id, kind: 'destinationSign', reason: `依頼の${want.label === LABELS.bus ? 'バス停' : '改札・出口'}に対し、行き先が分かる標識（${want.label}）を足した` });
      break;
    }
  }
  return additions.length ? { objects: current, additions } : { objects, additions: [] };
}
