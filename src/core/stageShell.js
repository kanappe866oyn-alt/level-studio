import { requestFixesPositions } from './assemblyClearance.js';
import { localRepairDisabled } from './localRepairSwitch.js';
import { FLOOR_FINISH_MODULE, GENERATED_SURFACES, GENERATED_SURFACE_COLORS } from './generatedSurface.js';
import { boxesOverlap, getBounds, isUpright, worldXZ } from './spatialGeometry.js';
import { PLACE_DESIGN_PRINCIPLES } from './placeDesignPrinciples.js';

// 空間の骨格: 床・境界・入口・入口から主役までの動線。
// 検査を通った最終の配置に対して、依頼に合う境界（室内なら壁と開口、屋外なら塀・柵・生垣）と、入口から見せ場へ歩く帯を
// AIに1回だけ提案させ、実寸の検査を通ったものだけを足す。既存の物の座標・寸法・向きは変えない。
// 場面の種類（室内/屋外/その他）は固定せず、提案が自分で決める。提案が使えなければ検査済みの元の配置を返す。
const KINDS = { wall: { surface: 'stucco', height: [1.8, 4.5], thickness: [.12, .6] }, fence: { surface: 'wood', height: [.7, 1.6], thickness: [.08, .3] },
  hedge: { surface: 'grass', height: [.8, 2.2], thickness: [.35, 1.2] } };
const OPENING = { entrance: { width: [1.4, 4.5] }, window: { width: [.6, 3.5] } };
const MAX_SEGMENTS = 8, MAX_ROUTE_POINTS = 5;
const num = { type: 'number' }, str = { type: 'string' };

// Kept shallow on purpose: the provider rejects a schema that nests arrays of objects inside arrays of objects next to each other.
export const STAGE_SHELL_SCHEMA = {
  type: 'object', properties: {
    setting: str, focus: str, purpose: str, groundSurface: str,
    boundary: { type: 'array', maxItems: MAX_SEGMENTS, items: { type: 'object', properties: {
      name: str, kind: str, x1: num, z1: num, x2: num, z2: num, height: num, thickness: num, surface: str,
    }, required: ['name', 'kind', 'x1', 'z1', 'x2', 'z2', 'height', 'thickness', 'surface'] } },
    openings: { type: 'array', maxItems: 16, items: { type: 'object', properties: { boundaryIndex: num, kind: str, at: num, width: num, sill: num, top: num },
      required: ['boundaryIndex', 'kind', 'at', 'width', 'sill', 'top'] } },
    route: { type: 'array', maxItems: 3, items: { type: 'object', properties: { name: str, surface: str, width: num, xs: { type: 'array', items: num }, zs: { type: 'array', items: num } },
      required: ['name', 'surface', 'width', 'xs', 'zs'] } },
    floorZones: { type: 'array', maxItems: 3, items: { type: 'object', properties: {
      name: str, anchorId: str, surface: str, x: num, z: num, width: num, depth: num,
    }, required: ['name', 'anchorId', 'surface', 'x', 'z', 'width', 'depth'] } },
  }, required: ['setting', 'focus', 'purpose', 'groundSurface', 'boundary', 'openings', 'route'],
};

const clamp = (value, [low, high]) => Math.min(high, Math.max(low, value));
const finite = (...values) => values.every(Number.isFinite);
const FLOOR_ROLES = new Set(['ground']);
const NO_BOUNDARY = /(?:壁|塀|柵|囲い|囲み|フェンス|生垣)(?:は|を|も)?(?:なし|不要|置かない|作らない|いらない|つけない|付けない)|(?:囲(?:わ|み)?ない|開け(?:た|っ放し|放し)|吹き抜け)/;

// The floor the stage stands on: the largest upright, unrotated ground box. Terrain, images and fixed coordinates are left alone.
export function shellFloor(objects) {
  if (objects.some(o => o.role === 'landform' || o.id === '__generated_terrain')) return null;
  const floors = objects.filter(o => FLOOR_ROLES.has(o.role) && o.type === 'box' && isUpright(o) && !o.customModelUrl && Math.abs(o.rot?.[1] || 0) < .001 &&
    o.size.every(Number.isFinite)).sort((a, b) => b.size[0] * b.size[2] - a.size[0] * a.size[2]);
  const floor = floors[0];
  return floor && Math.min(floor.size[0], floor.size[2]) >= 4 && Math.max(floor.size[0], floor.size[2]) <= 120 ? floor : null;
}

const spanOf = floor => ({ minX: floor.pos[0] - floor.size[0] / 2, maxX: floor.pos[0] + floor.size[0] / 2,
  minZ: floor.pos[2] - floor.size[2] / 2, maxZ: floor.pos[2] + floor.size[2] / 2, top: floor.pos[1] + floor.size[1] / 2 });

function piece({ id, name, role, surface, from, length, offset, height, thickness, base, yaw, direction }) {
  const centre = offset + length / 2;
  return { id, name, role, variant: 1, type: 'box', material: 1, color: GENERATED_SURFACE_COLORS[surface],
    pos: [from[0] + direction[0] * centre, base + height / 2, from[1] + direction[1] * centre], size: [length, height, thickness], rot: [0, yaw, 0],
    spatialAppearance: { version: 1, style: 'harbor', surface, district: 'neutral', category: 'structure', moduleId: 'direct_generation',
      ...(role === 'wall' && height > 1 && length > 2 ? { edgeTrim: true } : {}) } };
}

// One boundary line becomes full-height pieces between the openings, plus the sill and the lintel over a window and a lintel over a doorway.
export function boundaryPieces(segment, span, index) {
  const spec = KINDS[segment?.kind];
  if (!spec || !finite(segment.x1, segment.z1, segment.x2, segment.z2)) return null;
  const surface = GENERATED_SURFACES.includes(segment.surface) ? segment.surface : spec.surface;
  const height = clamp(Number.isFinite(segment.height) ? segment.height : spec.height[1], spec.height);
  const thickness = clamp(Number.isFinite(segment.thickness) ? segment.thickness : spec.thickness[0], spec.thickness);
  const [x1, z1, x2, z2] = [segment.x1, segment.z1, segment.x2, segment.z2].map((v, i) => i % 2 === 0
    ? clamp(v, [span.minX + thickness / 2, span.maxX - thickness / 2]) : clamp(v, [span.minZ + thickness / 2, span.maxZ - thickness / 2]));
  const length = Math.hypot(x2 - x1, z2 - z1);
  if (length < 1) return null;
  const direction = [(x2 - x1) / length, (z2 - z1) / length], yaw = Math.atan2(-direction[1], direction[0]);
  // A boundary line is straight and axis-aligned or at most a plain diagonal; the footprint must stay on the floor.
  const common = { role: 'wall', surface, from: [x1, z1], length, thickness, base: span.top, yaw, direction };
  const label = String(segment.name || '境界').slice(0, 24);
  const openings = (Array.isArray(segment.openings) ? segment.openings : []).map(o => {
    const rule = OPENING[o?.kind];
    if (!rule || !finite(o.at, o.width)) return null;
    const width = clamp(o.width, rule.width), centre = clamp(o.at, [0, 1]) * length;
    const start = Math.max(0, centre - width / 2), end = Math.min(length, centre + width / 2);
    if (end - start < Math.min(width, .6)) return null;
    const sill = o.kind === 'window' ? clamp(Number.isFinite(o.sill) ? o.sill : .9, [.3, Math.max(.3, height - .6)]) : 0;
    const top = clamp(Number.isFinite(o.top) ? o.top : (o.kind === 'window' ? 2.1 : 2.2), [sill + .5, height]);
    return { kind: o.kind, start, end, sill, top };
  }).filter(Boolean).sort((a, b) => a.start - b.start).filter((o, i, all) => i === 0 || o.start >= all[i - 1].end - .001);
  const pieces = [];
  let id = 0, cursor = 0;
  const push = (name, offset, len, bottom, high, depth = thickness) => {
    if (len < .15 || high < .1) return;
    const p = piece({ ...common, id: `shell_${index}_${id++}`, name: `${label}${name}`, offset, length: len, height: high, thickness: depth, base: span.top + bottom });
    pieces.push(p);
  };
  // A gap in a fence or a hedge is marked by a post on each side, taller than the line, so the way in reads from a distance.
  const postHeight = Math.min(2.6, Math.max(1.8, height + .6)), postWidth = .4;
  for (const o of openings) {
    if (o.kind === 'entrance' && segment.kind !== 'wall' && o.start - cursor > postWidth + .15 && length - o.end > postWidth + .15) {
      push('', cursor, o.start - postWidth - cursor, 0, height);
      push('の門柱', o.start - postWidth, postWidth, 0, postHeight, thickness + .2);
      push('の門柱', o.end, postWidth, 0, postHeight, thickness + .2);
      cursor = o.end + postWidth;
      continue;
    }
    push('', cursor, o.start - cursor, 0, height);
    if (o.top < height - .1 && (o.kind === 'window' || height >= 2.6)) push(o.kind === 'window' ? '（窓の上）' : '（入口の上）', o.start, o.end - o.start, o.top, height - o.top);
    if (o.sill > .1) push('（窓の下）', o.start, o.end - o.start, 0, o.sill);
    cursor = o.end;
  }
  push('', cursor, length - cursor, 0, height);
  return { pieces, openings, kind: segment.kind };
}

// A walking band: each leg is a thin paved box lying on the floor; interior joints overlap by half the width so a bend has no gap.
export function routePieces(route, span, index) {
  const listed = Array.isArray(route?.points) ? route.points : (Array.isArray(route?.xs) ? route.xs.map((x, i) => ({ x, z: route.zs?.[i] })) : []);
  const points = listed.slice(0, MAX_ROUTE_POINTS).filter(p => finite(p?.x, p?.z))
    .map(p => [clamp(p.x, [span.minX + .3, span.maxX - .3]), clamp(p.z, [span.minZ + .3, span.maxZ - .3])]);
  if (points.length < 2 || !finite(route.width)) return null;
  // Legs run along the floor's axes: a diagonal leg becomes two with an elbow, so every bend is a right angle and the legs never overlap.
  for (let i = points.length - 2; i >= 0; i--) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    if (Math.abs(bx - ax) > .3 && Math.abs(bz - az) > .3) points.splice(i + 1, 0, [bx, az]);
    else if (Math.abs(bx - ax) <= .3) points[i + 1] = [ax, bz];
    else points[i + 1] = [bx, az];
  }
  const width = clamp(route.width, [1.2, 4]), surface = GENERATED_SURFACES.includes(route.surface) ? route.surface : 'paving';
  const pieces = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1], length = Math.hypot(bx - ax, bz - az);
    if (length < .8) continue;
    const direction = [(bx - ax) / length, (bz - az) / length], yaw = Math.atan2(-direction[1], direction[0]);
    // At a bend the leg before covers the corner square and the leg after starts where it ends, so the two touch without overlapping.
    const lead = i > 0 ? width / 2 : 0, tail = i < points.length - 2 ? width / 2 : 0;
    if (length - lead < .3) continue;
    const p = piece({ id: `shell_route_${index}_${i}`, name: String(route.name || '歩く通路').slice(0, 24), role: 'corridor', surface,
      from: [ax, az], length: length - lead + tail, offset: lead, height: .1, thickness: width, base: span.top - .05, yaw, direction });
    pieces.push({ ...p, spatialAppearance: { ...p.spatialAppearance, edgeTrim: undefined } });
  }
  return pieces.length ? pieces : null;
}

// A thin floor finish follows the existing level. The anchor makes it a place
// where something happens, rather than a rectangle dropped in unused space.
export function floorZonePieces(proposal, floor, span, objects, routes, walls, baseSurface) {
  const zones = [];
  const anchors = new Map(objects.filter(o => ['prop', 'building', 'landmark', 'platform', 'vehicle'].includes(o.role)).map(o => [o.id, o]));
  const maxArea = (span.maxX - span.minX) * (span.maxZ - span.minZ) * .35;
  let area = 0;
  for (const [index, zone] of (Array.isArray(proposal) ? proposal.slice(0, 3) : []).entries()) {
    if (!zone || !finite(zone.x, zone.z, zone.width, zone.depth) || zone.width < 1.2 || zone.depth < 1.2 ||
        area + zone.width * zone.depth > maxArea || !GENERATED_SURFACES.includes(zone.surface) || zone.surface === baseSurface) continue;
    const anchor = anchors.get(zone.anchorId);
    if (!anchor || Math.abs(anchor.pos[1] - anchor.size[1] / 2 - span.top) > .18) continue;
    const patch = piece({ id: `shell_zone_${index}`, name: String(zone.name || '用途の床').slice(0, 28), role: 'platform', surface: zone.surface,
      from: [zone.x - zone.width / 2, zone.z], offset: 0, length: zone.width, height: .1, thickness: zone.depth,
      base: span.top - .089, yaw: 0, direction: [1, 0] });
    const { minX, maxX, minZ, maxZ } = getBounds(patch);
    if (minX < span.minX + .1 || maxX > span.maxX - .1 || minZ < span.minZ + .1 || maxZ > span.maxZ - .1) continue;
    const b = getBounds(anchor);
    if (b.maxX < minX || b.minX > maxX || b.maxZ < minZ || b.minZ > maxZ) continue;
    // Keep paths, other floors, hazards and walls legible at their own level.
    const protectedObjects = objects.filter(o => o !== floor && ['path', 'corridor', 'platform', 'bridge', 'climb', 'wall', 'door', 'water', 'pit', 'hazard', 'lava'].includes(o.role));
    if ([...protectedObjects, ...routes, ...walls, ...zones].some(o => boxesOverlap(patch, o))) continue;
    zones.push({ ...patch, spatialAppearance: { ...patch.spatialAppearance, moduleId: FLOOR_FINISH_MODULE } });
    area += zone.width * zone.depth;
  }
  return zones;
}

// A door or window the stage already holds on a boundary line is the opening there: the wall leaves a gap exactly as wide as it, and its own height.
export function existingOpenings(segment, span, doors) {
  if (!finite(segment?.x1, segment?.z1, segment?.x2, segment?.z2)) return [];
  const length = Math.hypot(segment.x2 - segment.x1, segment.z2 - segment.z1);
  if (length < 1) return [];
  const direction = [(segment.x2 - segment.x1) / length, (segment.z2 - segment.z1) / length];
  const reach = clamp(Number.isFinite(segment.thickness) ? segment.thickness : .2, [.12, 1.2]) / 2 + .3;
  const found = [];
  for (const door of doors) {
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => worldXZ(door, u * door.size[0] / 2, v * door.size[2] / 2));
    const along = corners.map(([x, z]) => (x - segment.x1) * direction[0] + (z - segment.z1) * direction[1]);
    const across = corners.map(([x, z]) => Math.abs((x - segment.x1) * -direction[1] + (z - segment.z1) * direction[0]));
    if (Math.min(...across) > reach || Math.max(...along) < 0 || Math.min(...along) > length) continue;
    const start = Math.max(0, Math.min(...along) - .05), end = Math.min(length, Math.max(...along) + .05);
    const bottom = door.pos[1] - door.size[1] / 2 - span.top;
    found.push({ kind: door.role === 'door' ? 'entrance' : 'window', at: (start + end) / 2 / length, width: end - start, sill: door.role === 'door' ? 0 : Math.max(0, bottom), top: bottom + door.size[1] });
  }
  return found;
}

// How many of the floor's four edges are walled along at least 70% of their length (anything near the edge counts, a doorway gap does not).
export function closedSides(pieces, span) {
  const near = 2, width = span.maxX - span.minX, depth = span.maxZ - span.minZ;
  // Extents in the world: a piece turned a quarter turn runs along Z although its own long side is X.
  const extent = p => { const c = Math.abs(Math.cos(p.rot?.[1] || 0)), n = Math.abs(Math.sin(p.rot?.[1] || 0)); return [c * p.size[0] + n * p.size[2], n * p.size[0] + c * p.size[2]]; };
  const along = (p, axis) => extent(p)[axis], longAxis = p => extent(p)[0] >= extent(p)[1] ? 0 : 1;
  const sides = [
    { length: width, covers: p => Math.abs(p.pos[2] - span.minZ) < near && longAxis(p) === 0, axis: 0 },
    { length: width, covers: p => Math.abs(p.pos[2] - span.maxZ) < near && longAxis(p) === 0, axis: 0 },
    { length: depth, covers: p => Math.abs(p.pos[0] - span.minX) < near && longAxis(p) === 1, axis: 1 },
    { length: depth, covers: p => Math.abs(p.pos[0] - span.maxX) < near && longAxis(p) === 1, axis: 1 }];
  const full = pieces.filter(p => p.size[1] >= .7 && !/の上|の下/.test(p.name));
  return sides.filter(side => full.filter(side.covers).reduce((sum, p) => sum + along(p, side.axis), 0) >= side.length * .7).length;
}

function shiftedSegment(segment, span, delta) {
  const vertical = Math.abs(segment.x1 - segment.x2) < .05, horizontal = Math.abs(segment.z1 - segment.z2) < .05;
  if (!vertical && !horizontal) return segment;
  const centre = vertical ? (span.minX + span.maxX) / 2 : (span.minZ + span.maxZ) / 2, at = vertical ? segment.x1 : segment.z1;
  const sign = at >= centre ? 1 : -1;
  return vertical ? { ...segment, x1: segment.x1 + sign * delta, x2: segment.x2 + sign * delta } : { ...segment, z1: segment.z1 + sign * delta, z2: segment.z2 + sign * delta };
}

const describeLayout = objects => objects.map(o => ({ id: o.id, name: o.name, role: o.role, pos: o.pos.map(v => +v.toFixed(2)), size: o.size.map(v => +v.toFixed(2)), yaw: +(o.rot?.[1] || 0).toFixed(2) }));

export function stageShellPrompt({ objects, floor, request, theme, brief, noBoundary }) {
  const span = spanOf(floor);
  return `3Dステージの空間の骨格を決める。依頼と最終の配置を読み、人の目線で「何の場所か」「どこから入りどこへ進むか」「何が見せ場か」が伝わる境界と動線を提案する。\n` +
    `元の依頼: ${JSON.stringify(request)}\nテーマ: ${JSON.stringify(theme)}\n守る条件: ${JSON.stringify(brief?.requirements || [])}\n` +
    `床（これが場面の地面。座標はワールドm）: x ${span.minX.toFixed(2)}〜${span.maxX.toFixed(2)}、z ${span.minZ.toFixed(2)}〜${span.maxZ.toFixed(2)}、上面の高さ${span.top.toFixed(2)}、材質surface=${JSON.stringify(floor.spatialAppearance?.surface || null)}\n` +
    `確定した配置（中心座標・実寸m・Y回転ラジアン。これらは動かせない）: ${JSON.stringify(describeLayout(objects.filter(o => o !== floor)))}\n` +
    `${PLACE_DESIGN_PRINCIPLES}
` +
    `出力:\n` +
    `- setting: この場所を1文で（屋内か屋外か、何で囲まれ何へ開いているか）。focus: 見せ場にする既存の物のid。purpose: 提案の狙い。\n` +
    `- boundary: ${noBoundary ? '依頼が囲いを求めていないので空配列。' : '床の内側に収まる直線の境界を最大8本。x1,z1→x2,z2は壁・柵の中心線、heightとthicknessはm。kindはwall（室内の壁・建物の外壁、高さ2.4〜3.5）/fence（柵・低い塀、0.9〜1.4）/hedge（生垣、1.0〜1.8）。surfaceは' + GENERATED_SURFACES.join('/') + 'から用途に合う材質。' +
      '室内や中庭は外周を壁で囲み、屋外は見せ場の方向と視線の抜けを残して必要な辺だけ囲う（全周を閉じない）。床の外周（端から内側へ0.3〜2m）に引き、既存の物・建物の外形と重ねない。'}\n` +
    `- openings（boundaryIndexは上のboundaryの0始まりの番号、atはその線分の始点0〜終点1の位置）: kind=entrance（人が入る開口。幅1.4m以上、必ず全体で1か所以上、主役へ向かう側）、kind=window（窓。sill=窓台の高さ0.8〜1.1、top=窓の上端2.0〜2.4。席・見せ場・通りの側）。entranceのsill=0。窓も入口も無いなら空配列。\n` +
    `- route: 入口の開口の少し外側から主役の手前までを結ぶ歩く帯（点は2〜5個、xsとzsに同じ順で座標、widthは1.2〜3m、surfaceは材質）。既存の通路・道が入口と主役をすでに結んでいるなら空配列。物を横切らない。\n` +
    `- groundSurface: 現在の床の材質がnullで用途に合わないときだけ用途に合う材質名。それ以外は空文字。\n` +
    `- floorZones（任意）: 客席と作業場、鑑賞場所と歩く場所など用途の違いが足元でも分かるとき、既存の物anchorIdの周りだけに違う床材を提案。x,zは中心、width,depthは実寸m。床の内側で、通路・壁・他の床と交差しない。床材や余白の指定があれば従う。必要なければ空配列。\n` +
    `依頼の個数・禁止・余白の指定は守る（指定外の壁や柵を置かない）。室内を草地のままにしたり、屋外を壁で囲んだりせず、この依頼の場所に合わせる。何も足す必要がなければboundary=[]、route=[]。`;
}

// A doorway for a closed boundary: on the line farthest from the focus, at the foot of the focus, shifted along the line until the way through is clear of objects.
export function entranceFor(walls, span, others, focus) {
  const centre = focus ? [focus.pos[0], focus.pos[2]] : [(span.minX + span.maxX) / 2, (span.minZ + span.maxZ) / 2];
  const ranked = walls.filter(w => w.built.pieces.length && Math.hypot(w.segment.x2 - w.segment.x1, w.segment.z2 - w.segment.z1) >= 3.2)
    .map(w => ({ w, d: Math.hypot((w.segment.x1 + w.segment.x2) / 2 - centre[0], (w.segment.z1 + w.segment.z2) / 2 - centre[1]) })).sort((a, b) => b.d - a.d);
  for (const { w } of ranked) {
    const s = w.segment, length = Math.hypot(s.x2 - s.x1, s.z2 - s.z1), dir = [(s.x2 - s.x1) / length, (s.z2 - s.z1) / length], yaw = Math.atan2(-dir[1], dir[0]);
    const width = s.kind === 'wall' ? 2 : 2.4, foot = Math.min(1, Math.max(0, ((centre[0] - s.x1) * dir[0] + (centre[1] - s.z1) * dir[1]) / length));
    const offsets = [0, .06, -.06, .12, -.12, .18, -.18, .24, -.24, .3, -.3];
    for (const shift of offsets) {
      const at = foot + shift, half = (width / 2 + .3) / length;
      if (at - half < 0 || at + half > 1) continue;
      const hx = s.x1 + dir[0] * at * length, hz = s.z1 + dir[1] * at * length;
      const doorway = { pos: [hx, span.top + 1.1, hz], size: [width, 2.2, 3], rot: [0, yaw, 0] };
      if (others.some(o => boxesOverlap(doorway, o))) continue;
      const segment = { ...s, openings: [...(s.openings || []), { kind: 'entrance', at, width, sill: 0, top: 2.2 }] };
      const built = boundaryPieces(segment, span, w.index);
      if (built && built.pieces.length && built.openings.some(o => o.kind === 'entrance')) return { wall: w, next: { segment, built, index: w.index }, at };
    }
  }
  return null;
}

// Returns the stage with the shell added, or the stage unchanged with a reason. Existing objects are never moved.
async function shapeOnce({ objects, request, theme, mode, hasImage, brief, signal, requestShell, normalize, validate, onStatus, hint = '' }) {
  const unchanged = { objects, additions: [] };
  if (!requestShell || mode !== 'free' || hasImage || localRepairDisabled() || requestFixesPositions(request)) return unchanged;
  const floor = shellFloor(objects);
  if (!floor) return unchanged;
  const span = spanOf(floor), noBoundary = NO_BOUNDARY.test(String(request || '').normalize('NFKC'));
  let proposal;
  try {
    signal.throwIfAborted();
    onStatus?.('床・境界・入口から見せ場までの動線を確認しています。');
    proposal = await requestShell(stageShellPrompt({ objects, floor, request, theme, brief, noBoundary }) + hint);
    signal.throwIfAborted();
  } catch (error) {
    signal.throwIfAborted();
    return { ...unchanged, status: 'unavailable', error: Number(error?.status) || error?.code || error?.cause?.code || error?.name || 'unavailable' };
  }
  if (!proposal || typeof proposal !== 'object') return { ...unchanged, status: 'invalid' };

  const others = objects.filter(o => !FLOOR_ROLES.has(o.role));
  const doors = objects.filter(o => (o.role === 'door' || o.role === 'window') && isUpright(o) && o.size.every(Number.isFinite));
  const dropped = [];
  const walls = [];
  let entrances = 0;
  const openingsOf = index => (Array.isArray(proposal.openings) ? proposal.openings.filter(o => Number(o?.boundaryIndex) === index) : []);
  if (!noBoundary) (Array.isArray(proposal.boundary) ? proposal.boundary : []).slice(0, MAX_SEGMENTS).forEach((given, index) => {
    const base = Array.isArray(given?.openings) ? given : { ...given, openings: openingsOf(index) };
    // A straight line that runs through an existing object is pushed outward, away from the floor's centre, until it clears it or reaches the floor edge.
    const attempt = delta => {
      const moved = delta ? shiftedSegment(base, span, delta) : base;
      const segment = { ...moved, openings: [...base.openings, ...existingOpenings(moved, span, doors)] };
      const built = boundaryPieces(segment, span, index);
      if (!built || !built.pieces.length) return { failure: '線分・種類が使えない' };
      // Where a new line meets a wall the stage already has, the two join at a corner; only a line running through the wall counts as overlapping it.
      const hit = built.pieces.find(p => others.some(o => boxesOverlap(o.role === 'wall' ? { ...p, size: [Math.max(.05, p.size[0] - .8), p.size[1], p.size[2]] } : { ...p, size: [p.size[0] + .04, p.size[1], p.size[2] + .04] }, o)));
      return hit ? { failure: '既存の物と重なる' } : { segment, built, moved: delta };
    };
    let result = attempt(0);
    for (let step = 1; result.failure === '既存の物と重なる' && step <= 60; step++) {
      const next = attempt(step * .5);
      if (!next.failure) result = next;
      else if (next.failure !== '既存の物と重なる') break;
    }
    if (result.failure) { dropped.push({ part: given?.name || `境界${index}`, why: result.failure }); return; }
    const { segment, built } = result;
    entrances += built.openings.filter(o => o.kind === 'entrance').length;
    walls.push({ segment, built, index });
  });
  const wallPieces = walls.flatMap(w => w.built.pieces);
  const routes = [];
  // A band that runs through a doorway cannot be wider than the doorway.
  const doorway = Math.min(Infinity, ...walls.flatMap(w => w.built.openings.filter(o => o.kind === 'entrance').map(o => o.end - o.start)));
  (Array.isArray(proposal.route) ? proposal.route : []).slice(0, 3).forEach((given, index) => {
    const route = Number.isFinite(doorway) && Number.isFinite(given?.width) ? { ...given, width: Math.min(given.width, Math.max(1.2, doorway - .1)) } : given;
    const pieces = routePieces(route, span, index);
    if (!pieces) { dropped.push({ part: route?.name || `通路${index}`, why: '点・幅が使えない' }); return; }
    if (pieces.some(p => wallPieces.some(w => boxesOverlap({ ...p, size: [p.size[0], 1.8, p.size[2]], pos: [p.pos[0], span.top + .9, p.pos[2]] }, w)))) { dropped.push({ part: route.name, why: '壁と交わる' }); return; }
    routes.push({ route, pieces });
  });
  // Walls that close the stage without a doorway would shut the person out: they are kept only with an entrance.
  // Lines that leave a side of the floor open do not shut anyone in; three or more closed sides need a doorway.
  // A boundary that closes three sides or more and forgot the doorway gets one where a person coming in faces the focus; kept only if the way stays clear.
  let missingEntrance = null;
  if (!entrances && walls.length && closedSides(wallPieces, span) >= 3) {
    missingEntrance = entranceFor(walls, span, others, objects.find(o => o.id === proposal.focus));
    if (missingEntrance) { walls[walls.indexOf(missingEntrance.wall)] = missingEntrance.next; entrances++; wallPieces.splice(0, wallPieces.length, ...walls.flatMap(w => w.built.pieces)); }
  }
  const keepWalls = entrances > 0 || closedSides(wallPieces, span) < 3 ? walls : [];
  if (!keepWalls.length && walls.length) dropped.push({ part: '境界', why: '入口の開口が無いため採用しない' });
  const surface = GENERATED_SURFACES.includes(proposal.groundSurface) && !floor.spatialAppearance && !floor.surface ? proposal.groundSurface : null;

  const preservesFloor = /余白|床材|床(?:の色|は|を)|地面(?:の色|は|を)|座標|何も置かない|装飾(?:は|を)?(?:なし|不要)/.test(request);
  const zones = preservesFloor ? [] : floorZonePieces(proposal.floorZones, floor, span, objects, routes.flatMap(r => r.pieces), keepWalls.flatMap(w => w.built.pieces), surface || floor.spatialAppearance?.surface || floor.surface);
  const attempts = [{ walls: keepWalls, routes, surface, zones }, { walls: keepWalls, routes, surface, zones: [] },
    { walls: keepWalls, routes: [], surface, zones: [] }, { walls: [], routes, surface, zones: [] }, { walls: [], routes: [], surface, zones: [] }]
    .filter((a, i, all) => (a.walls.length || a.routes.length || a.surface || a.zones.length) && all.findIndex(b => b.walls.length === a.walls.length && b.routes.length === a.routes.length && b.surface === a.surface && b.zones.length === a.zones.length) === i);
  const baseKeys = new Map(objects.map(o => [o.id, o]));
  for (const attempt of attempts) {
    const added = [...attempt.walls.flatMap(w => w.built.pieces), ...attempt.routes.flatMap(r => r.pieces), ...attempt.zones];
    const restyled = attempt.surface ? objects.map(o => o !== floor ? o : { ...o, color: GENERATED_SURFACE_COLORS[attempt.surface],
      spatialAppearance: { version: 1, style: 'harbor', surface: attempt.surface, district: 'neutral', category: 'structure', moduleId: 'direct_generation' } }) : objects;
    const candidate = normalize([...restyled, ...added]);
    const unmoved = [...baseKeys.values()].every(o => {
      const after = candidate.find(c => c.id === o.id);
      return after && ['pos', 'size', 'rot'].every(key => (after[key] || []).every((value, i) => Math.abs(value - o[key][i]) <= .001));
    });
    if (!unmoved || !added.every(a => candidate.some(c => c.id === a.id)) || !validate(candidate)) continue;
    const partOf = a => a.role === 'platform' ? 'floorZone' : a.role === 'corridor' ? 'route' : 'boundary';
    const reasonOf = a => a.role === 'platform' ? '用途のまとまりを示す床材' : a.role === 'corridor' ? '入口から見せ場へ歩く帯' : '空間の境界（開口を含む）';
    return { objects: candidate, status: 'applied', setting: String(proposal.setting || '').slice(0, 160), focus: String(proposal.focus || '').slice(0, 60), dropped, ...(missingEntrance ? { addedEntrance: true } : {}),
      additions: [...added.map(a => ({ id: a.id, kind: 'stageShell', part: partOf(a), reason: reasonOf(a) })),
        ...(attempt.surface ? [{ id: floor.id, kind: 'stageShell', part: 'groundSurface', reason: `床の材質を${attempt.surface}にした（用途に合う材質、元は既定の色）` }] : [])] };
  }
  return { ...unchanged, status: attempts.length ? 'no-safe-shell' : 'nothing-proposed', dropped };
}

// The shell is asked for once more when the first answer could not be used (the provider was busy, or every part was refused by the checks):
// a stage that was asked to be a room and comes back with no walls or doorway is the most visible miss. The second ask says why the first was refused.
export async function shapeStageSpace(args) {
  const first = await shapeOnce(args);
  if (!(['unavailable', 'no-safe-shell', 'invalid'].includes(first.status) || (first.status === 'nothing-proposed' && first.dropped?.length)) || args.signal?.aborted) return first;
  const why = (first.dropped || []).map(d => `${d.part}: ${d.why}`).slice(0, 6).join('、');
  const hint = first.status === 'unavailable' ? '' : `
【前回の提案は採用されませんでした】${why ? `採用されなかった部分: ${why}。` : ''}既存の物と重ならない直線で、入口の開口（幅1.4m以上）を含めて出し直す。`;
  const second = await shapeOnce({ ...args, hint });
  return second.status === 'applied' ? second : first;
}

// 売り台・陳列台・屋台・カウンターの客側（正面）の足元に、床と違う材質の浅い帯を敷き、「ここで立ち止まる」場所を示す。
// 正面は回転が直角のモデルだけ読む。帯は台の幅×奥行1.3m、通路・壁・他の床・危険な物と交わる所は敷かない（floorZonePiecesの検査）。
const DISPLAY_FRONT = /売り台|陳列台|屋台|売り場|ショーケース|陳列棚|カウンター|レジ台/;
export function viewingStripProposals(objects, floor, getFront) {
  const base = floor.spatialAppearance?.surface || floor.surface || 'paving', surface = base === 'brick' ? 'paving' : 'brick';
  return objects.filter(o => o.role === 'prop' && o.type === 'box' && isUpright(o) && !o.attachment && !o.modelGrounding && getFront(o))
    .map(o => ({ o, front: getFront(o) })).filter(({ o }) => DISPLAY_FRONT.test(String(o.name || '')) && Math.max(o.size[0], o.size[2]) >= 1.2)
    .slice(0, 3).map(({ o, front }) => {
      const along = Math.abs(front[0]) > .5 ? o.size[2] : o.size[0], reach = (Math.abs(front[0]) > .5 ? o.size[0] : o.size[2]) / 2, depth = 1.3;
      const cx = o.pos[0] + front[0] * (reach - .1 + depth / 2), cz = o.pos[2] + front[1] * (reach - .1 + depth / 2);
      return { name: `${String(o.name).slice(0, 12)}の前の閲覧帯`, anchorId: o.id, surface, x: cx, z: cz, width: Math.abs(front[0]) > .5 ? depth : along, depth: Math.abs(front[0]) > .5 ? along : depth };
    });
}

export function addViewingStrips(objects, { getFront, normalize, validate }) {
  if (localRepairDisabled()) return { objects, additions: [] };
  const floor = shellFloor(objects);
  if (!floor) return { objects, additions: [] };
  const span = spanOf(floor);
  const proposals = viewingStripProposals(objects, floor, getFront);
  if (!proposals.length) return { objects, additions: [] };
  const routes = objects.filter(o => o.role === 'corridor' && o.id.startsWith('shell_route'));
  const walls = objects.filter(o => o.role === 'wall');
  const zones = floorZonePieces(proposals, floor, span, objects, routes, walls, floor.spatialAppearance?.surface || floor.surface)
    .map((z, i) => ({ ...z, id: `shell_strip_${i}` }));
  if (!zones.length) return { objects, additions: [] };
  const candidate = normalize([...objects, ...zones]);
  if (!zones.every(z => candidate.some(c => c.id === z.id)) || !validate(candidate)) return { objects, additions: [] };
  return { objects: candidate, additions: zones.map(z => ({ id: z.id, kind: 'viewingStrip', reason: '売り台・陳列台の客側に、立ち止まる閲覧帯を床材の差で示した' })) };
}
