import { requestFixesPositions } from './assemblyClearance.js';
import { describeStageDensity } from './compositionDevelopment.js';
import { localRepairDisabled } from './localRepairSwitch.js';
import { getModelDefault } from './modelCatalog.js';
import { getModelInfo, isNativeModelSupport } from './modelLibrary.js';
import { selectModelContext } from './modelSelectionContext.js';
import { boxesOverlap, getBounds, isUpright, surfaceTop, worldXZ } from './spatialGeometry.js';
import { BUILDING_VARIANTS, scaledBuildingEntry } from './buildingKit.js';
import { PLACE_DESIGN_PRINCIPLES } from './placeDesignPrinciples.js';

const ROLES = ['prop', 'plant', 'tree', 'rock', 'paper'];
const FLOOR_ROLES = ['ground', 'platform', 'room'];
const PROTECTED_ROLES = ['path', 'corridor', 'bridge', 'climb', 'slope', 'door', 'spawn', 'goal', 'checkpoint', 'exit', 'objective', 'water', 'lava', 'pit', 'hazard'];
const LIMIT = 10;
const ROUNDS = 2;
const footprint = object => [0, -.5, .5].flatMap(u => [0, -.5, .5].map(v => worldXZ(object, u * object.size[0], v * object.size[2])));

export const COMPOSITION_FINISH_SCHEMA = {
  type: 'object', properties: { additions: { type: 'array', maxItems: LIMIT, items: {
    type: 'object', properties: {
      modelKey: { type: 'string' }, anchorId: { type: 'string' }, supportId: { type: 'string' },
      x: { type: 'number' }, z: { type: 'number' }, yaw: { type: 'number' }, purpose: { type: 'string' },
    }, required: ['modelKey', 'anchorId', 'supportId', 'x', 'z', 'yaw', 'purpose'],
  } } }, required: ['additions'],
};

function gaps(a, b) {
  const A = getBounds(a), B = getBounds(b);
  return Math.hypot(Math.max(0, A.minX - B.maxX, B.minX - A.maxX), Math.max(0, A.minZ - B.maxZ, B.minZ - A.maxZ));
}

// A curved road is protected leg by leg: each stretch between two control points is a box as wide as the road, plus room to pass.
function routeBoxes(route) {
  if (route.type !== 'spline' || !Array.isArray(route.points)) return [route];
  const width = Math.max(1, route.size?.[0] ?? 2);
  return route.points.slice(1).map((p, i) => {
    const a = route.points[i], length = Math.hypot(p[0] - a[0], p[2] - a[2]);
    return { pos: [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2, (a[2] + p[2]) / 2], size: [length, .1, width], rot: [0, Math.atan2(-(p[2] - a[2]), p[0] - a[0]), 0] };
  });
}

function protectsPassage(object, route) {
  return routeBoxes(route).some(leg => protectsLeg(object, leg));
}

function protectsLeg(object, route) {
  const base = route.pos[1] - route.size[1] / 2;
  const top = route.pos[1] + route.size[1] / 2 + 1.8;
  return boxesOverlap(object, { ...route, pos: [route.pos[0], (base + top) / 2, route.pos[2]],
    size: [route.size[0] + .8, top - base, route.size[2] + .8] });
}

function entranceClearance(building) {
  const entry = BUILDING_VARIANTS.includes(building.variant) ? scaledBuildingEntry(building) : null;
  const z = entry?.approachZ ?? building.size[2] / 2;
  const [x, forward] = worldXZ(building, entry?.doorX ?? 0, z + .8);
  return { pos: [x, building.pos[1] - building.size[1] / 2 + .9, forward], size: [1.8, 1.8, 1.6], rot: building.rot };
}

// Optional additions use the already checked layout, fixed-size catalogue models, and measured support.
// No existing object is reconstructed or moved by this pass.
export async function finishSparseComposition(args) {
  // A second round only when the first one added things and the use is still short of what it needs.
  let current = args.objects, additions = [], last = null, rounds = 0;
  for (let round = 0; round < ROUNDS; round++) {
    last = await finishRound({ ...args, objects: current, round });
    if (last.status !== 'applied') break;
    rounds++;
    current = last.objects; additions = [...additions, ...last.additions];
    if (describeStageDensity(current, args.request).verdict !== 'thin') break;
  }
  return additions.length ? { objects: current, additions, status: 'applied', rounds } : { ...(last || {}), objects: args.objects, additions: [] };
}

// Checks each proposed addition against the finished layout (real catalogue size, measured support, passages, entrances, overlaps,
// normalisation) and keeps only the safe ones. Shared by the composition finish and the look-based self review: nothing existing moves.
export function placeFinishAdditions({ objects, proposal, candidates, supportIds, anchorIds, normalize, validate, idPrefix = 'finish', kind = 'compositionFinish', limit = LIMIT }) {
  const unchanged = { objects, additions: [] };
  const byId = new Map(objects.map(o => [o.id, o]));
  const placed = [...objects], additions = [], repeated = new Map();
  const routes = objects.filter(o => PROTECTED_ROLES.includes(o.role));
  const entrances = objects.filter(o => o.role === 'building' && !o.customModelUrl && isUpright(o)).map(entranceClearance);
  for (const item of proposal.additions.slice(0, limit)) {
    const model = candidates.get(item?.modelKey);
    if (!model || !anchorIds.has(item.anchorId) || !supportIds.has(item.supportId) ||
        ![item.x, item.z, item.yaw].every(Number.isFinite) || Math.max(Math.abs(item.x), Math.abs(item.z)) > 100 ||
        typeof item.purpose !== 'string' || !item.purpose.trim() || (repeated.get(model.key) || 0) >= 2) continue;
    const support = byId.get(item.supportId), anchor = byId.get(item.anchorId);
    const tabletop = isNativeModelSupport(support);
    if (tabletop ? model.role !== 'prop' || anchor !== support : getModelInfo(model.role, model.variant)?.category === 'desktop') continue;
    const measured = getModelDefault(model.role, model.variant);
    const top = surfaceTop(support, item.x, item.z);
    if (!measured || !Number.isFinite(top)) continue;
    let index = placed.length;
    while (placed.some(o => o.id === `${idPrefix}_${index}`)) index++;
    const candidate = {
      id: `${idPrefix}_${index}`, name: model.label, role: model.role, variant: model.variant, type: 'box', material: 0, color: null,
      pos: [item.x, top + measured.size[1] / 2, item.z], size: measured.size, rot: [0, item.yaw, 0],
      ...(tabletop ? { modelGrounding: { surfaceId: support.id, inset: 0 } } : {}),
    };
    if (gaps(candidate, anchor) > 2.5 || !footprint(candidate).every(([x,z]) => {
      const y = surfaceTop(support, x, z);
      return Number.isFinite(y) && Math.abs(y - top) <= .02;
    })) continue;
    const padded = { ...candidate, size: [candidate.size[0] + .12, candidate.size[1], candidate.size[2] + .12] };
    if (routes.some(route => protectsPassage(padded, route)) || entrances.some(entry => boxesOverlap(padded, entry)) ||
        placed.some(other => other !== support && boxesOverlap(padded, other))) continue;
    const normalized = normalize([...placed, candidate]).find(o => o.id === candidate.id);
    if (!normalized || normalized.role !== candidate.role || normalized.variant !== candidate.variant ||
        normalized.pos.some((value, axis) => Math.abs(value - candidate.pos[axis]) > .001)) continue;
    placed.push(normalized);
    repeated.set(model.key, (repeated.get(model.key) || 0) + 1);
    additions.push({ id: candidate.id, kind, model: model.key, anchorId: anchor.id, reason: item.purpose.trim().slice(0, 120) });
  }
  if (!additions.length) return { ...unchanged, status: 'no-safe-additions' };
  const afterNormalization = new Map(normalize(placed).map(o => [o.id, o]));
  if (placed.some(o => {
    const restored = afterNormalization.get(o.id);
    return !restored || ['pos', 'size', 'rot'].some(key => restored[key].some((value, i) => Math.abs(value - o[key][i]) > .001));
  }) || !validate(placed)) return { ...unchanged, status: 'no-safe-additions' };
  return { objects: placed, additions, status: 'applied' };
}

// What an addition may stand on, lean against and be chosen from: upright floors and measured table tops, existing things, and catalogue models of fixed small size.
export function finishContext(objects, request, theme, { maxModels = 44, tall = false } = {}) {
  const supports = objects.filter(o => o.type === 'box' && isUpright(o) && !o.customModelUrl &&
    (FLOOR_ROLES.includes(o.role) || isNativeModelSupport(o)));
  const supportIds = new Set(supports.map(o => o.id));
  const anchors = objects.filter(o => ['building', 'landmark', 'water', 'prop', 'tree', 'rock', 'plant', 'wall'].includes(o.role));
  const anchorIds = new Set(anchors.map(o => o.id));
  if (!supports.length || !anchors.length) return null;
  const selection = selectModelContext(request, { theme, roles: ROLES, maxModels });
  const models = selection.models.filter(m => m.size[0] <= 3 && m.size[2] <= 3 && m.size[1] <= (tall ? 5 : 4) && m.size[0] * m.size[2] <= 5);
  const candidates = new Map(models.map(m => [m.key, m]));
  return candidates.size ? { models, candidates, supportIds, anchorIds } : null;
}

async function finishRound({ objects, request, theme, mode, hasImage, brief, signal, requestFinish, normalize, validate, onStatus, round = 0 }) {
  const unchanged = { objects, additions: [] };
  if (!requestFinish || mode !== 'free' || hasImage || localRepairDisabled() || requestFixesPositions(request)) return unchanged;
  if (describeStageDensity(objects, request).verdict !== 'thin' || objects.some(o => o.role === 'landform') ||
      /何も置かない|物を置かない|(?:装飾|飾り|小物)(?:は|を|が)?(?:なし|不要|置かない|入れない|追加しない)/.test(request)) return unchanged;
  const context = finishContext(objects, request, theme);
  if (!context) return unchanged;
  const { models, candidates, supportIds, anchorIds } = context;
  const layout = objects.map(o => ({ id: o.id, name: o.name, role: o.role, pos: o.pos, size: o.size, yaw: o.rot?.[1] || 0, ...(o.type === 'spline' && Array.isArray(o.points) ? { centreline: o.points.map(p => [+p[0].toFixed(2), +p[2].toFixed(2)]) } : {}) }));
  const density = describeStageDensity(objects, request);
  const shortfall = density.expectedAtLeast ? `現在の物体は${density.objects}個で、この用途の場所には${density.expectedAtLeast}個以上が目安。足りない場所を、用途に必要な物で埋める（${round ? '前の追加の後もまだ少ない' : '今は少ない'}）。
` : '';
  const prompt = `3Dステージの仕上げ。依頼と空間の用途に必要な補助要素を、既存の物の近くの空いた場所へ足す提案を最大${LIMIT}個返す。
` + shortfall +
    `まず依頼が示す場所（入口側・主役・用途ごとの場所）を挙げ、それぞれの場所に足りない物（使う・置く・待つ・見せるための物）を割り当てる。主役の近く（2.5m以内）と、入口から主役へ続く歩く余白の脇を優先する。
` +
    `元の依頼: ${JSON.stringify(request)}\nテーマ: ${JSON.stringify(theme)}\n守る条件: ${JSON.stringify(brief.requirements)}\n` +
    `確定した配置（中心座標・実寸m・Y回転ラジアン）: ${JSON.stringify(layout)}\n` +
    `候補: ${JSON.stringify(models.map(({key,label,size,category}) => ({key,label,size,category})))}\n` +
    `anchorIdは補う既存の物のID: ${JSON.stringify([...anchorIds])}。supportIdは載せる床か天板のID: ${JSON.stringify([...supportIds])}。x,zは実モデルの中心が入る世界座標。\n` +
    `${PLACE_DESIGN_PRINCIPLES}
` +
    `主役を支える用途をpurposeに具体的に書く。同じ物を並べて数を稼がず、場面の雰囲気を守る。道、入口、階段、水面や余白は空ける。既存の物と実寸で重ならない位置を選ぶ。` +
    `床や道の変更、主役の追加、指定個数・禁止の変更は不可。空きがないか不要ならadditions=[]。`;

  let proposal;
  try {
    signal.throwIfAborted();
    onStatus('通行を保ちながら、用途に必要な小物や設備の仕上げを確認しています。');
    proposal = await requestFinish(prompt);
    signal.throwIfAborted();
  } catch (error) {
    signal.throwIfAborted();
    return { ...unchanged, status: 'unavailable', error: Number(error?.status) || error?.code || error?.cause?.code || error?.name || 'unavailable' };
  }
  if (!Array.isArray(proposal?.additions)) return { ...unchanged, status: 'invalid' };

  return placeFinishAdditions({ objects, proposal, candidates, supportIds, anchorIds, normalize, validate });
}

