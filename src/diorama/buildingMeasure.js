// (2026-12-04, docs chapter 61 stage 0) The likeness yardstick: how much a built stage reads as the kind of building
// it was asked for (a school has a corridor with classrooms along it, windows on the classrooms' outside walls, an
// entrance hall for shoes, stairs and a staff room ...). Fixed before any code of the chapter changed; the chapter is
// measured on it as it is. Read from the built stage only:
//   rooms, doors   plan.floorGraph (each room's name / kind / role / floor and its rectangles in metres, the two rooms of
//                  each door): the plan's own data, the same rooms the walls were drawn from
//   windows        the stage's parts: a thin upright pane (0.15 m or thinner, 0.6 m or more wide and tall, its middle
//                  0.6 to 2.8 m above its floor) standing on the outside of a room's outer wall (0 to 0.5 m out from the
//                  wall line, within the wall's length). A picture or a blackboard on the inside does not count.
// Each building kind has its "must have" items (RULES). A stage's likeness = the share of its kind's items it meets.
// A stage that is not a building at all (asked 「〜の中」 and got an outdoor type) scores 0 on every item.
// Nothing here changes a stage. Used by tools/building_likeness_eval.mjs and the tests.
const SHARE = 0.8; // "most": 8 rooms in 10

const isCorridor = m => m.role === 'corridor' || m.kind === 'corridor' || /廊下|回廊|順路/.test(m.name);
const named = re => m => re.test(m.name.replace(/^(西|東)の/, ''));
const isClass = m => (m.kind === 'classroom' || /教室/.test(m.name)) && !/準備室/.test(m.name);

// the rooms, their door neighbours and their outer walls (edges of their rectangles no other room on the floor shares)
export function buildingFacts(result) {
  const fg = result?.plan?.floorGraph;
  if (!fg || !fg.rooms?.length || !fg.rooms[0].rects) return null;
  // (a mirrored stage, report.mirrored: the plan's rooms were laid out before the mirror, x -> -x)
  const flip = !!result.report?.mirrored&&!fg.worldSpace;
  const rooms = fg.rooms.map((m, i) => ({ ...m, i, floor: m.floor || 0, rects: flip ? m.rects.map(([x0, z0, x1, z1]) => [-x1, z0, -x0, z1]) : m.rects }));
  const nb = rooms.map(() => new Set());
  for (const [a, b] of fg.doorPairs || []) if (a >= 0 && b >= 0 && a !== b && rooms[a] && rooms[b]) { nb[a].add(b); nb[b].add(a); }
  // door steps from the entrance (or the first spawn)
  const start = Math.max(0, rooms.findIndex(m => m.role === 'entrance' || m.role === 'spawn'));
  const steps = rooms.map(() => Infinity); steps[start] = 0;
  const q = [start];
  for (let h = 0; h < q.length; h++) for (const j of nb[q[h]]) if (steps[j] === Infinity) { steps[j] = steps[q[h]] + 1; q.push(j); }
  // outer edges: each rectangle side, minus the stretches another room's rectangle (same floor) lies against, or a
  // garden / yard of the plan (role garden counts as outside: a window on a court is a window)
  const solid = rooms.filter(m => m.role !== 'garden');
  const covered = (m, side, at, from, to) => {
    const parts = [];
    for (const o of solid) if (o !== m && o.floor === m.floor) for (const [x0, z0, x1, z1] of o.rects) {
      if (side === 'n' && Math.abs(z1 - at) < 0.05) parts.push([Math.max(from, x0), Math.min(to, x1)]);
      if (side === 's' && Math.abs(z0 - at) < 0.05) parts.push([Math.max(from, x0), Math.min(to, x1)]);
      if (side === 'w' && Math.abs(x1 - at) < 0.05) parts.push([Math.max(from, z0), Math.min(to, z1)]);
      if (side === 'e' && Math.abs(x0 - at) < 0.05) parts.push([Math.max(from, z0), Math.min(to, z1)]);
    }
    // own rectangles touching (an L-shaped room's inner seams)
    for (const [x0, z0, x1, z1] of m.rects) {
      if (side === 'n' && Math.abs(z1 - at) < 0.05) parts.push([Math.max(from, x0), Math.min(to, x1)]);
      if (side === 's' && Math.abs(z0 - at) < 0.05) parts.push([Math.max(from, x0), Math.min(to, x1)]);
      if (side === 'w' && Math.abs(x1 - at) < 0.05) parts.push([Math.max(from, z0), Math.min(to, z1)]);
      if (side === 'e' && Math.abs(x0 - at) < 0.05) parts.push([Math.max(from, z0), Math.min(to, z1)]);
    }
    return parts.filter(([a, b]) => b - a > 0.05);
  };
  for (const m of rooms) {
    m.outer = [];
    if (m.role === 'garden') continue;
    for (const [x0, z0, x1, z1] of m.rects) {
      for (const [side, at, from, to, nx, nz] of [['n', z0, x0, x1, 0, -1], ['s', z1, x0, x1, 0, 1], ['w', x0, z0, z1, -1, 0], ['e', x1, z0, z1, 1, 0]]) {
        // what is left of [from, to] after the covered stretches
        let free = [[from, to]];
        for (const [a, b] of covered(m, side, at, from, to)) free = free.flatMap(([p, r]) => (b <= p || a >= r ? [[p, r]] : [[p, a], [b, r]]).filter(([u, v]) => v - u > 0.3));
        for (const [p, r] of free) m.outer.push({ side, at, from: p, to: r, nx, nz });
      }
    }
  }
  // the panes (world positions of thin upright boxes)
  const panes = [];
  for (const o of result.objects || []) {
    if (o.role !== 'diorama' || !o.diorama || o.diorama.kind === 'terrain') continue;
    const ry = o.rot?.[1] || 0, cs = Math.cos(ry), sn = Math.sin(ry);
    for (const p of o.diorama.parts || []) {
      if (p.g !== 'box') continue;
      const turn = Math.abs(Math.sin(p.r?.[1] || 0)) > 0.7 !== Math.abs(sn) > 0.7;
      const sx = turn ? p.s[2] : p.s[0], sz = turn ? p.s[0] : p.s[2], sy = p.s[1];
      if (sy < 0.6 || Math.min(sx, sz) > 0.15 || Math.max(sx, sz) < 0.6) continue;
      const x = o.pos[0] + p.p[0] * cs + p.p[2] * sn, z = o.pos[2] - p.p[0] * sn + p.p[2] * cs, y = o.pos[1] + p.p[1];
      panes.push({ x, y, z, alongX: sx > sz });
    }
  }
  const FLOOR_H = fg.floorHeight || 3.6;
  for (const m of rooms) {
    // (2026-12-07, docs chapter 62) a building of a town stands on its area's ground (baseY)
    const y0 = (m.y ?? m.floor * FLOOR_H) + (fg.baseY || 0);
    m.windows = 0;
    for (const e of m.outer) for (const w of panes) {
      if (w.y < y0 + 0.6 || w.y > y0 + 2.8) continue;
      const out = e.nx ? (w.x - e.at) * e.nx : (w.z - e.at) * e.nz;
      const along = e.nx ? w.z : w.x;
      if (out >= -0.05 && out <= 0.5 && along >= e.from && along <= e.to && (e.nx ? !w.alongX : w.alongX)) m.windows++;
    }
  }
  return { fg, rooms, nb, steps, building: fg.building, floors: fg.floors || 1 };
}

const on = (F, m, pred) => [...F.nb[m.i]].some(j => pred(F.rooms[j]));
const share = (list, pred) => (list.length ? list.filter(pred).length / list.length : 0);
const has = (F, pred) => F.rooms.some(pred);
const outerRooms = F => F.rooms.filter(m => m.role !== 'garden' && m.outer.length && !isCorridor(m));

// The must-have items of each building kind (fixed 2026-12-04). Each: [id, label, test(F) -> { ok, value? }]
const item = (id, label, f) => ({ id, label, f });
const ratio = (v, need = SHARE) => ({ ok: v >= need, value: +v.toFixed(2) });
export const RULES = {
  school: [
    item('corridor', '廊下がある', F => ({ ok: has(F, isCorridor) })),
    item('classes', '教室が3つ以上', F => ({ ok: F.rooms.filter(isClass).length >= 3, value: F.rooms.filter(isClass).length })),
    item('classOnCorridor', '教室の8割以上が廊下に面する（扉で廊下とつながる）', F => ratio(share(F.rooms.filter(isClass), m => on(F, m, isCorridor)))),
    item('classWindows', '教室の8割以上で、外の壁に窓がある', F => ratio(share(F.rooms.filter(isClass), m => m.windows > 0))),
    item('genkan', '昇降口がある', F => ({ ok: has(F, named(/昇降口/)) })),
    item('stairs', '階段がある', F => ({ ok: has(F, m => m.role === 'stairs' || /階段/.test(m.name)) })),
    item('staff', '職員室がある', F => ({ ok: has(F, named(/職員室/)) })),
  ],
  hospital: [
    item('reception', '受付か玄関がある', F => ({ ok: has(F, named(/受付|玄関/)) })),
    item('waiting', '待合室が入口から扉1つで行ける', F => ({ ok: F.rooms.some(m => /待合/.test(m.name) && F.steps[m.i] <= 1) })),
    item('wards', '病室が3つ以上', F => ({ ok: F.rooms.filter(named(/病室/)).length >= 3, value: F.rooms.filter(named(/病室/)).length })),
    item('wardOnCorridor', '病室の8割以上が廊下に面する', F => ratio(share(F.rooms.filter(named(/病室/)), m => on(F, m, isCorridor)))),
    item('wardWindows', '病室の8割以上で、外の壁に窓がある', F => ratio(share(F.rooms.filter(named(/病室/)), m => m.windows > 0))),
    item('exam', '診察室がある', F => ({ ok: has(F, named(/診察室/)) })),
    item('nurse', 'ナースステーションがある', F => ({ ok: has(F, named(/ナース/)) })),
  ],
  castle: [
    item('gate', '城門（入口）がある', F => ({ ok: has(F, m => (m.role === 'entrance' || m.role === 'spawn') && /門/.test(m.name)) })),
    item('greatHall', '大広間がある', F => ({ ok: has(F, named(/大広間/)) })),
    item('throne', '玉座の間がある', F => ({ ok: has(F, named(/玉座/)) })),
    item('throneDeep', '玉座の間は大広間から扉1つ、入口から扉2つ以上奥', F => ({ ok: F.rooms.some(m => /玉座/.test(m.name) && on(F, m, named(/大広間/)) && F.steps[m.i] >= 2) })),
    item('windows', '外に面した部屋の半分以上に窓', F => ratio(share(outerRooms(F), m => m.windows > 0), 0.5)),
  ],
  house: [
    item('entrance', '玄関（玄関ホール）がある', F => ({ ok: has(F, m => m.role === 'entrance' && /玄関/.test(m.name)) })),
    item('living', '居間か食堂がある', F => ({ ok: has(F, named(/居間|食堂|リビング/)) })),
    item('kitchenDining', '台所が食堂の隣（扉でつながる）', F => ({ ok: F.rooms.some(m => /台所/.test(m.name) && on(F, m, named(/食堂/))) })),
    item('bedroom', '寝室がある', F => ({ ok: has(F, named(/寝室/)) })),
    item('windows', '外に面した部屋の8割以上に窓', F => ratio(share(outerRooms(F), m => m.windows > 0))),
  ],
  inn: [
    item('entrance', '玄関がある', F => ({ ok: has(F, m => m.role === 'entrance' && /玄関/.test(m.name)) })),
    item('desk', '帳場（受付）が玄関の隣', F => ({ ok: F.rooms.some(m => /帳場|受付|フロント/.test(m.name) && F.steps[m.i] <= 1) })),
    item('guestRooms', '客室が3つ以上', F => ({ ok: F.rooms.filter(named(/客室/)).length >= 3, value: F.rooms.filter(named(/客室/)).length })),
    item('guestOnCorridor', '客室の8割以上が廊下に面する', F => ratio(share(F.rooms.filter(named(/客室/)), m => on(F, m, isCorridor)))),
    item('guestWindows', '客室の8割以上で、外の壁に窓がある', F => ratio(share(F.rooms.filter(named(/客室/)), m => m.windows > 0))),
    item('bath', '大浴場がある', F => ({ ok: has(F, named(/浴場|風呂/)) })),
  ],
  office: [
    item('reception', '受付がある', F => ({ ok: has(F, named(/受付|ロビー/)) })),
    item('desks', '事務室の8割以上が廊下かロビーに面する', F => ratio(share(F.rooms.filter(named(/事務室/)), m => on(F, m, n => isCorridor(n) || n.role === 'hall')))),
    item('meeting', '会議室がある', F => ({ ok: has(F, named(/会議室/)) })),
    item('deskWindows', '事務室の8割以上で、外の壁に窓がある', F => ratio(share(F.rooms.filter(named(/事務室/)), m => m.windows > 0))),
    item('stairs', '階段かエレベーターがある', F => ({ ok: has(F, m => m.role === 'stairs' || /階段|エレベーター/.test(m.name)) })),
  ],
  // (2026-12-07, docs chapter 62, B) the other main buildings, written from what each kind is (not from the code's room
  // lists): the room a visitor comes for near the door, the back rooms behind it, the floors a tall one has
  station: [
    item('gate', '改札がある', F => ({ ok: has(F, named(/改札/)) })),
    item('ticket', '切符売り場がある', F => ({ ok: has(F, named(/切符|券売/)) })),
    item('waiting', '待合室がある', F => ({ ok: has(F, named(/待合/)) })),
    item('gateNear', '改札は入口から扉2つ以内', F => ({ ok: F.rooms.some(m => /改札/.test(m.name) && F.steps[m.i] <= 2) })),
    item('hall', 'コンコースか広い通路がある', F => ({ ok: has(F, m => /コンコース|ホール|通路/.test(m.name) || isCorridor(m)) })),
  ],
  shop: [
    item('floor', '売り場がある', F => ({ ok: has(F, named(/売り場|店内/)) })),
    item('floorNear', '売り場は入口から扉1つ以内', F => ({ ok: F.rooms.some(m => /売り場|店内/.test(m.name) && F.steps[m.i] <= 1) })),
    item('back', '倉庫かバックヤードがある', F => ({ ok: has(F, named(/倉庫|バックヤード|物置/)) })),
    item('window', '売り場の外の壁に窓', F => ({ ok: F.rooms.some(m => /売り場|店内/.test(m.name) && m.windows > 0) })),
  ],
  bakery: [
    item('floor', '売り場がある', F => ({ ok: has(F, named(/売り場|店内/)) })),
    item('ovens', 'パンを焼く工房（厨房）がある', F => ({ ok: has(F, named(/工房|厨房|焼き場/)) })),
    item('ovensNext', '工房が売り場の隣（扉でつながる）', F => ({ ok: F.rooms.some(m => /工房|厨房|焼き場/.test(m.name) && on(F, m, named(/売り場|店内/))) })),
    item('floorNear', '売り場は入口から扉1つ以内', F => ({ ok: F.rooms.some(m => /売り場|店内/.test(m.name) && F.steps[m.i] <= 1) })),
  ],
  cafe: [
    item('seats', '客席がある', F => ({ ok: has(F, named(/客席|ホール|店内/)) })),
    item('kitchen', '厨房がある', F => ({ ok: has(F, named(/厨房|キッチン/)) })),
    item('kitchenNext', '厨房が客席の隣', F => ({ ok: F.rooms.some(m => /厨房|キッチン/.test(m.name) && on(F, m, named(/客席|ホール|店内/))) })),
    item('seatsNear', '客席は入口から扉1つ以内', F => ({ ok: F.rooms.some(m => /客席|ホール|店内/.test(m.name) && F.steps[m.i] <= 1) })),
    item('window', '客席の外の壁に窓', F => ({ ok: F.rooms.some(m => /客席|ホール|店内/.test(m.name) && m.windows > 0) })),
  ],
  church: [
    item('nave', '礼拝堂がある', F => ({ ok: has(F, named(/礼拝堂|聖堂/)) })),
    item('naveNear', '礼拝堂は入口から扉1つ以内', F => ({ ok: F.rooms.some(m => /礼拝堂|聖堂/.test(m.name) && F.steps[m.i] <= 1) })),
    item('vestry', '聖具室（司祭の部屋）が礼拝堂の隣', F => ({ ok: F.rooms.some(m => /聖具|司祭|牧師/.test(m.name) && on(F, m, named(/礼拝堂|聖堂/))) })),
    item('windows', '礼拝堂の外の壁に窓', F => ({ ok: F.rooms.some(m => /礼拝堂|聖堂/.test(m.name) && m.windows > 0) })),
  ],
  shrine: [
    item('haiden', '拝殿がある', F => ({ ok: has(F, named(/拝殿/)) })),
    item('honden', '本殿が拝殿の奥（隣で、入口からより遠い）', F => ({ ok: F.rooms.some(m => /本殿/.test(m.name) && F.rooms.some(n => /拝殿/.test(n.name) && on(F, m, k => k === n) && F.steps[m.i] > F.steps[n.i])) })),
    item('office', '社務所がある', F => ({ ok: has(F, named(/社務所/)) })),
  ],
  temple: [
    item('hall', '本堂がある', F => ({ ok: has(F, named(/本堂/)) })),
    item('hallNear', '本堂は入口から扉1つ以内', F => ({ ok: F.rooms.some(m => /本堂/.test(m.name) && F.steps[m.i] <= 1) })),
    item('kuri', '庫裏（住まい）がある', F => ({ ok: has(F, named(/庫裏|住職/)) })),
  ],
  factory: [
    item('floor', '作業場がある', F => ({ ok: has(F, named(/作業場|工場|ライン/)) })),
    item('office', '事務所がある', F => ({ ok: has(F, named(/事務所|事務室/)) })),
    item('store', '倉庫がある', F => ({ ok: has(F, named(/倉庫|資材/)) })),
    item('windows', '作業場の外の壁に窓', F => ({ ok: F.rooms.some(m => /作業場|工場|ライン/.test(m.name) && m.windows > 0) })),
  ],
  warehouse: [
    item('dock', '荷さばき場（搬入口）が入口から扉1つ以内', F => ({ ok: F.rooms.some(m => /荷さばき|搬入/.test(m.name) && F.steps[m.i] <= 1) })),
    item('store', '倉庫が2つ以上', F => ({ ok: F.rooms.filter(named(/倉庫/)).length >= 2, value: F.rooms.filter(named(/倉庫/)).length })),
    item('office', '事務所がある', F => ({ ok: has(F, named(/事務所|事務室/)) })),
  ],
  lighthouse: [
    item('tall', '3階以上', F => ({ ok: F.floors >= 3, value: F.floors })),
    item('stairs', '階段がある', F => ({ ok: has(F, m => m.role === 'stairs' || /階段/.test(m.name)) })),
    item('top', '一番上の階に見張り部屋（灯室）', F => ({ ok: F.rooms.some(m => /見張り|灯室/.test(m.name) && m.floor === F.floors - 1) })),
    item('keeper', '灯台守の部屋がある', F => ({ ok: has(F, named(/灯台守/)) })),
  ],
  tower: [
    item('tall', '3階以上', F => ({ ok: F.floors >= 3, value: F.floors })),
    item('stairs', '階段がある', F => ({ ok: has(F, m => m.role === 'stairs' || /階段/.test(m.name)) })),
    item('top', '一番上の階に見張り部屋', F => ({ ok: F.rooms.some(m => /見張り|展望/.test(m.name) && m.floor === F.floors - 1) })),
  ],
  spacebase: [
    item('command', '司令室（管制室）がある', F => ({ ok: has(F, named(/司令|管制|指令/)) })),
    item('living', '居住区がある', F => ({ ok: has(F, named(/居住|寝室|個室/)) })),
    item('engine', '機械室がある', F => ({ ok: has(F, named(/機械|動力|エンジン/)) })),
    item('corridor', '通路（廊下）がある', F => ({ ok: has(F, isCorridor) || has(F, named(/通路/)) })),
  ],
  library: [
    item('reading', '閲覧室がある', F => ({ ok: has(F, named(/閲覧|読書/)) })),
    item('stacks', '書庫がある', F => ({ ok: has(F, named(/書庫|書架/)) })),
    item('desk', '受付（カウンター）か入口ホールがある', F => ({ ok: has(F, m => /受付|カウンター/.test(m.name) || m.role === 'entrance') })),
    item('windows', '閲覧室の外の壁に窓', F => ({ ok: F.rooms.some(m => /閲覧|読書/.test(m.name) && m.windows > 0) })),
  ],
  museum: [
    item('galleries', '展示室が2つ以上', F => ({ ok: F.rooms.filter(named(/展示/)).length >= 2, value: F.rooms.filter(named(/展示/)).length })),
    item('lobby', '受付かロビーがある', F => ({ ok: has(F, m => /受付|ロビー|エントランス/.test(m.name) || m.role === 'entrance') })),
    item('route', '展示室が扉で順につながる', F => ({ ok: F.rooms.some(m => /展示/.test(m.name) && on(F, m, named(/展示/))) })),
  ],
};
// (2026-12-07, docs chapter 62) the kinds of B first (their words are narrower), then the kinds of chapter 61 as before
// the building kind a request asks for (the same words floorGraph.js reads), for stages that came out as no building
const KIND_WORDS = [['other', /水族館/], ['spacebase', /宇宙ステーション|宇宙基地|宇宙船の中/], ['station', /駅/], ['church', /教会|聖堂|礼拝堂/], ['shrine', /神社/], ['temple', /お寺|寺の|本堂|寺院/], ['lighthouse', /灯台/], ['factory', /工場/], ['warehouse', /倉庫/], ['bakery', /パン屋/], ['cafe', /カフェ|喫茶/], ['diner', /レストラン|定食屋|大衆食堂|食堂の中/], ['shop', /お店|商店|雑貨屋|本屋|店の中/], ['library', /図書館/], ['museum', /美術館|博物館/], ['castle', /城|宮殿|王様|王宮/], ['tower', /塔|タワー/], ['hospital', /病院|診療所|医院/], ['school', /学校|校舎|教室|小学校|廃校/], ['inn', /旅館|宿屋|ホテル/], ['office', /オフィス|会社|社長室|会議室/], ['house', /屋敷|洋館|館|家|邸宅/]];
export const askedKind = text => { const k = (KIND_WORDS.find(([, re]) => re.test(String(text || ''))) || [null])[0]; return k === 'other' ? null : k; };

// one stage: { kind, measured: bool, items: [{ id, label, ok, value }], score: 0..1, floors, rooms, windows }
export function buildingLikeness(result, text = '') {
  const kind = askedKind(text);
  const F = buildingFacts(result);
  const rules = RULES[kind] || (kind === 'diner' ? RULES.cafe : null);
  if (!rules) return { kind: kind || F?.building || null, measured: false, items: [], score: null, floors: F?.floors ?? 0, rooms: F?.rooms.length ?? 0 };
  if (!F) return { kind, measured: true, building: false, items: rules.map(r => ({ id: r.id, label: r.label, ok: false })), score: 0, floors: 0, rooms: 0, windows: 0 };
  const items = rules.map(r => { const v = r.f(F); return { id: r.id, label: r.label, ok: !!v.ok, ...(v.value !== undefined ? { value: v.value } : {}) }; });
  return { kind, measured: true, building: true, items, score: +(items.filter(x => x.ok).length / items.length).toFixed(2), floors: F.floors, rooms: F.rooms.filter(m => m.role !== 'garden').length, windows: F.rooms.reduce((s, m) => s + m.windows, 0) };
}
