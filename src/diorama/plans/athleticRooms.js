// Stage 4 (2026-11-16): an athletic course made of rooms — 「お屋敷の部屋を順番に抜けていく。家具を足場にして進む」.
// Nine rooms (3 x 3, walked as a snake) of one house; the floor of every room is out of bounds (床に降りずに: a hazard,
// a fall goes back to the room's checkpoint), and the way on is furniture: beds, tables, desks, shelves, sofas, chests,
// one after another, jumped between (gaps of 1.1-1.6 m, at most 0.7 m up), through a doorway in each wall to the next
// room. The first piece in each room is a large one with the room's checkpoint. Room kinds come from the request
// (contents.rooms, 「子ども部屋」「台所」「教室」) and choose the furniture; the rest are the house's own rooms.
import { star, coin, lamp, shade, mix } from '../kit.js';
import { envOf } from './fps.js';
import { ROOM_KINDS, ROOM_FLOORS, INTERIORS } from '../contents.js';
import { INDOOR_ROOMS, INDOOR_BUILDINGS, indoorBuildingWord } from '../indoorCatalog.js';
import { drawFixture, fixtureFoot } from '../indoorFixtures.js';
import { drawIndoorFinish } from '../indoorArchitecture.js';

// walls 3.5 m: above the highest foothold (2.0) plus a jump (1.25), low enough that the goal's beacon shows over them
const RW = 16, RD = 14, COLS = 3, ROWS = 3, WALL_H = 3.5, DOOR = 2.8, T = 0.4;
// what each room kind stands on (foothold kinds of `footholdShape`)
const FURNITURE = {
  ...Object.fromEntries(Object.keys(INDOOR_ROOMS).map(id=>[id,[`indoor:${id}`,'table','stool',`indoor:${id}`]])),
  bedroom: ['bed', 'chest', 'wardrobe', 'stool', 'dresser'],
  kitchen: ['table', 'counter', 'stool', 'fridge', 'chair'],
  study: ['desk', 'bookshelf', 'armchair', 'stool', 'globe_box'],
  library: ['bookshelf', 'desk', 'stool', 'bookshelf', 'chest'],
  classroom: ['desk', 'desk', 'chair', 'teacher_desk', 'locker'],
  lounge: ['sofa', 'table', 'armchair', 'stool', 'piano'],
  room: ['chest', 'table', 'stool', 'sofa', 'bookshelf'],
  kids: ['toybox', 'bed', 'blocks', 'stool', 'chest'],
  storeroom: ['crate', 'crate', 'chest', 'stool', 'barrelstack'],
  cell: ['crate', 'barrelstack', 'chest', 'stool', 'crate'],
};
const HOUSE = [['玄関ホール', 'room'], ['居間', 'lounge'], ['子ども部屋', 'kids'], ['台所', 'kitchen'], ['書斎', 'study'], ['寝室', 'bedroom'], ['図書室', 'library'], ['納戸', 'storeroom'], ['客間', 'bedroom']];
// (round 1 of widening, 2026-11-17) the school world's rooms: classrooms with desks and a blackboard, and the school's
// other rooms (the music room's piano, the library's shelves, the staff room's desks)
// (round 4) a castle's rooms, the throne room last (the goal is in it)
const CASTLE = [['城門の間', 'room'], ['武具庫', 'storeroom'], ['大広間', 'lounge'], ['厨房', 'kitchen'], ['書庫', 'library'], ['客間', 'bedroom'], ['礼拝堂', 'room'], ['王の寝室', 'bedroom'], ['玉座の間', 'lounge']];
const SCHOOL = [['昇降口', 'room'], ['1年1組の教室', 'classroom'], ['音楽室', 'lounge'], ['2年1組の教室', 'classroom'], ['図書室', 'library'], ['3年1組の教室', 'classroom'], ['職員室', 'study'], ['理科室', 'classroom'], ['4年1組の教室', 'classroom']];

// a foothold: a piece of furniture whose top (w x d at height h) is walkable; the body under it blocks
function footholdShape(k, theme, rng, kind, w, d, h) {
  if(kind.startsWith('indoor:')) {
    const [fw,fd]=fixtureFoot(kind);
    drawFixture(k,kind,theme,{scale:[w/fw,h/3,d/fd],collider:false});
    k.collider([0,h/2,0],[w,h,d],true);
    k.box([0,h-.03,0],[w,.06,d],theme.metal);
    return;
  }
  const wood = theme.wood, acc = rng.pick(theme.accent);
  const body = (c, top = c) => { k.collider([0, h / 2, 0], [w, h, d], true); k.box([0, h / 2, 0], [w, h, d], c); if (top !== c) k.box([0, h - 0.04, 0], [w + 0.04, 0.1, d + 0.04], top); };
  const legsTop = (top, legC) => { k.collider([0, h / 2, 0], [w, h, d], true); k.box([0, h - 0.06, 0], [w, 0.12, d], top); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box([sx * (w / 2 - 0.12), (h - 0.12) / 2, sz * (d / 2 - 0.12)], [0.12, h - 0.12, 0.12], legC); };
  switch (kind) {
    case 'bed': body(shade(wood, 0.85), '#f2ede4'); k.box([-w / 2 + 0.3, h + 0.08, 0], [0.45, 0.16, d * 0.7], '#ffffff'); k.box([-w / 2 - 0.05, h + 0.4, 0], [0.12, 0.8, d], shade(wood, 0.7)); k.box([w * 0.15, h + 0.01, 0], [w * 0.6, 0.04, d + 0.02], acc); break;
    case 'table': case 'teacher_desk': legsTop(shade(wood, 1.05), shade(wood, 0.8)); if (kind === 'teacher_desk') k.tags?.add('desk'); break;
    case 'desk': legsTop(wood, shade(wood, 0.75)); k.box([w * 0.25, (h - 0.12) / 2, 0], [w * 0.4, h - 0.12, d * 0.9], shade(wood, 0.9)); k.tags?.add('desk'); break;
    case 'chair': case 'stool': legsTop(kind === 'chair' ? wood : acc, shade(wood, 0.7)); if (kind === 'chair') k.box([0, h + 0.4, -d / 2 + 0.06], [w, 0.8, 0.08], wood); break;
    case 'bookshelf': body(shade(wood, 0.7)); for (let i = 0; i < Math.floor(h / 0.45); i++) for (let j = 0; j < Math.floor(w / 0.3); j++) k.box([-w / 2 + 0.2 + j * 0.3, 0.3 + i * 0.45, d / 2 + 0.01], [0.24, 0.34, 0.06], ['#a8443a', '#3a6a8a', '#d8b04a', '#4a7a4a', '#7a4a7a'][(i + j) % 5]); break;
    case 'wardrobe': case 'fridge': case 'locker': body(kind === 'fridge' ? '#e8ecee' : kind === 'locker' ? theme.metal : shade(wood, 0.8)); k.box([0, h / 2, d / 2 + 0.01], [0.04, h * 0.9, 0.04], shade(kind === 'fridge' ? '#e8ecee' : wood, 0.6)); break;
    case 'dresser': case 'chest': case 'counter': body(kind === 'counter' ? shade(theme.wall[0], 0.9) : shade(wood, 0.9), kind === 'counter' ? theme.trim : shade(wood, 1.1)); for (let i = 0; i < 2; i++) k.box([0, h * (0.3 + i * 0.4), d / 2 + 0.01], [w * 0.8, 0.06, 0.03], '#c9b27a'); break;
    case 'sofa': case 'armchair': body(acc, shade(acc, 1.1)); k.box([0, h + 0.35, -d / 2 + 0.15], [w, 0.7, 0.3], shade(acc, 0.85)); break;
    case 'piano': body('#2a2a2e', '#2a2a2e'); k.box([0, h * 0.75, d / 2 + 0.01], [w * 0.9, 0.1, 0.04], '#f4f4f0'); break;
    case 'toybox': case 'blocks': body(acc, rng.pick(theme.accent)); if (kind === 'blocks') for (let i = 0; i < 3; i++) k.box([(i - 1) * 0.35, h + 0.15, 0], [0.3, 0.3, 0.3], rng.pick(theme.accent)); break;
    case 'crate': case 'barrelstack': case 'globe_box': default: body(shade(wood, 1.0), shade(wood, 1.15)); k.box([0, h / 2, d / 2 + 0.01], [w * 0.9, 0.08, 0.03], shade(wood, 0.7)); break;
  }
  k.tags?.add('furniture');
}

// the plan
export function planRooms(stage, { rng: layoutRng, contents = null, course = {}, text = '' } = {}) {
  const { theme: base, rng } = stage;
  const lr = layoutRng || rng;
  // the inside's colours: the request's (contents.interior), else a house's (a school world keeps a school's)
  const pal = INTERIORS[contents?.interior] || INTERIORS[base.id === 'school' ? 'school' : 'mansion'];
  const theme = pal ? { ...base, wall: [pal.wall, ...base.wall.slice(1)], wood: pal.wood, metal: pal.metal, trim: pal.trim, accent: pal.accent } : base;
  const W = COLS * RW, D = ROWS * RD;
  // rooms in walking order (a snake: left to right, then back)
  const order = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) order.push({ r, c: r % 2 ? COLS - 1 - c : c });
  const cx = c => -W / 2 + RW / 2 + c * RW, cz = r => D / 2 - RD / 2 - r * RD; // row 0 at the front (+z, the camera side)
  // names and kinds: the asked rooms first, then the house's own
  // one kind asked inside a school, a hospital or an office (「教室を次々に」): every room is of that kind
  const fill = (contents?.rooms || []).length === 1 && ['school', 'hospital', 'office', 'dungeon'].includes(contents?.interior);
  const asked = (contents?.rooms || []).flatMap(rm => Array.from({ length: fill ? COLS * ROWS : Math.max(1, Math.min(rm.count || 1, 4)) }, () => ({ kind: ROOM_KINDS[rm.kind] ? rm.kind : 'room', name: rm.name || ROOM_KINDS[rm.kind]?.name || '部屋' })));
  const indoorBuilding=indoorBuildingWord(text)|| (INDOOR_BUILDINGS[contents?.building]?contents.building:null);
  if(indoorBuilding) {
    const b=INDOOR_BUILDINGS[indoorBuilding];
    for(const id of [b.hall,...b.rooms]) if(!asked.some(a=>a.kind===id)) asked.push({kind:id,name:ROOM_KINDS[id].name});
  }
  const rooms = order.map((o, i) => {
    const a = asked[i];
    const own = base.id === 'school' || contents?.interior === 'school' ? SCHOOL : base.id === 'medieval_castle' ? CASTLE : HOUSE;
    const [name, kind] = a ? [a.name, a.kind] : own[i % own.length];
    return { ...o, i, x: cx(o.c), z: cz(o.r), name: a ? `${name}${asked.slice(0, i).filter(b => b.name === name).length ? asked.slice(0, i).filter(b => b.name === name).length + 1 : ''}` : name, kind };
  });
  // doors on the shared walls (along the wall, away from the corners)
  const doors = [];
  for (let i = 0; i < rooms.length - 1; i++) {
    const a = rooms[i], b = rooms[i + 1];
    if (a.r === b.r) { const x = (a.x + b.x) / 2, z = a.z + lr.range(-RD / 2 + 3.2, RD / 2 - 3.2); doors.push({ x, z, axis: 'z' }); }
    else { const z = (a.z + b.z) / 2, x = a.x + lr.range(-RW / 2 + 3.2, RW / 2 - 3.2); doors.push({ x, z, axis: 'x' }); }
  }
  // the line of footholds: start dais in room 0, then in each room from its entry to its exit by way of a point inside
  const holds = [];
  const start = { x: rooms[0].x - RW / 2 + 3.2, z: rooms[0].z, h: 0.6, w: 3.6, d: 3.6, kind: 'dais' };
  let cur = { x: start.x, z: start.z, h: start.h, half: 1.8 };
  const pickSize = () => lr.pick([[1.6, 1.4], [1.8, 1.2], [2.0, 1.4], [1.4, 1.4], [2.2, 1.2]]);
  const inRoom = (rm, x, z, m) => Math.abs(x - rm.x) <= RW / 2 - m && Math.abs(z - rm.z) <= RD / 2 - m;
  const walk = (rm, tx, tz, opts = {}) => {
    for (let guard = 0; guard < 30; guard++) {
      const dx = tx - cur.x, dz = tz - cur.z, dist = Math.hypot(dx, dz);
      const [w, d] = opts.first && guard === 0 ? [2.6, 2.4] : pickSize();
      const half = Math.max(w, d) / 2 * 0.75;
      const gap = lr.range(1.1, 1.6);
      if (dist < cur.half + gap + half + 0.2 && !opts.first) return;
      const step = Math.min(dist, cur.half + gap + half);
      const ux = dx / (dist || 1), uz = dz / (dist || 1);
      const x = cur.x + ux * step, z = cur.z + uz * step;
      if (!inRoom(rm, x, z, Math.max(w, d) / 2 + 0.6) && !opts.door) return;
      const rise = lr.pick([0.3, 0.5, 0.7, 0.4, -0.4, 0.2, -0.6, 0.6]);
      const h = Math.max(0.6, Math.min(2.0, Math.round((cur.h + rise) * 10) / 10));
      const kinds = FURNITURE[rm.kind] || FURNITURE.room;
      const kind = opts.first && guard === 0 ? (INDOOR_ROOMS[rm.kind]?`indoor:${rm.kind}`:rm.kind === 'kitchen' ? 'table' : rm.kind === 'classroom' ? 'teacher_desk' : rm.kind === 'study' || rm.kind === 'library' ? 'desk' : 'bed') : kinds[holds.length % kinds.length];
      const ry = Math.atan2(-uz, ux);
      holds.push({ x, z, h, w, d, ry, kind, room: rm.i, rest: !!(opts.first && guard === 0) });
      cur = { x, z, h, half: Math.min(w, d) / 2 };
      opts.first = false;
    }
  };
  rooms.forEach((rm, i) => {
    // through the room by way of a point off the straight line (the rooms are not all crossed the same way)
    const via = { x: rm.x + lr.range(-RW / 2 + 4, RW / 2 - 4), z: rm.z + lr.range(-RD / 2 + 3.5, RD / 2 - 3.5) };
    if (i > 0) {
      // in from the doorway first, straight away from its wall (a first step along the wall would land against it)
      const inn = doors[i - 1];
      const [ex, ez] = inn.axis === 'z' ? [inn.x + Math.sign(rm.x - inn.x) * 4.2, inn.z] : [inn.x, inn.z + Math.sign(rm.z - inn.z) * 4.2];
      walk(rm, ex, ez, { first: true });
    }
    walk(rm, via.x, via.z);
    const out = doors[i];
    if (out) {
      // stop short of the door, then one foothold standing in the doorway (half in each room)
      const [ox, oz] = out.axis === 'z' ? [out.x - Math.sign(out.x - rm.x) * 2.6, out.z] : [out.x, out.z - Math.sign(out.z - rm.z) * 2.6];
      walk(rm, ox, oz);
      const dx = out.x - cur.x, dz = out.z - cur.z, dist = Math.hypot(dx, dz);
      const h = Math.max(0.6, Math.min(1.6, cur.h + lr.pick([0.2, 0.4, -0.3])));
      if (dist > cur.half + 1.6 + 0.8) {
        // a stool half-way so the doorway is one jump from it
        const ux = dx / dist, uz = dz / dist, x = cur.x + ux * (cur.half + 1.2 + 0.6), z = cur.z + uz * (cur.half + 1.2 + 0.6);
        holds.push({ x, z, h: Math.max(0.6, Math.min(2.0, cur.h + 0.2)), w: 1.2, d: 1.2, ry: 0, kind: 'stool', room: rm.i });
        cur = { x, z, h: Math.max(0.6, Math.min(2.0, cur.h + 0.2)), half: 0.6 };
      }
      holds.push({ x: out.x, z: out.z, h, w: out.axis === 'z' ? 1.6 : 2.0, d: out.axis === 'z' ? 2.0 : 1.6, ry: 0, kind: 'chest', room: rm.i, door: true });
      cur = { x: out.x, z: out.z, h, half: 0.8 };
    }
  });
  // the goal: a podium in the far corner of the last room, one jump on
  const last = rooms[rooms.length - 1];
  const gx = last.x + (last.c === COLS - 1 ? RW / 2 - 3.4 : -RW / 2 + 3.4), gz = last.z;
  walk(last, gx, gz);
  const goalH = Math.max(0.8, Math.min(2.0, cur.h + 0.3));
  const goal = { x: gx, z: gz, h: goalH };

  // ---- build ----
  const floorC = pal ? pal.floor : mix(theme.plaza, '#8a6a4a', 0.35);
  stage.piece('部屋の床', 'terrain', k => {
    k.floor([0, -0.3, 0], [W + 4, 0.6, D + 4], shade(theme.wall[0], 0.8));
    // the floor of the rooms is out of bounds: a fall sends the player back to the room's checkpoint
    k.hazard([0, 0.15, 0], [W, 0.3, D]);
    for (const rm of rooms) { const f = k.box([rm.x, 0.01, rm.z], [RW - T, 0.02, RD - T], ROOM_FLOORS[rm.kind] || floorC); f.pat = 0; }
  }, { label: '部屋の床（降りるとやり直し）', env: envOf(base, 'athletic') });
  // walls: the outside and the shared walls, with the doors cut in
  const wallC = theme.wall[0];
  const wall = (k, axis, at, from, to, gaps) => {
    if(pal?.motif) drawIndoorFinish(k,contents.interior,axis,at,from,to,0);
    let a = from;
    const cuts = gaps.filter(g => g >= from && g <= to).sort((p, q) => p - q);
    for (const g of [...cuts, null]) {
      const b = g === null ? to : g - DOOR / 2;
      if (b - a > 0.05) { const mid = (a + b) / 2, len = b - a; if (axis === 'x') k.solid([mid, WALL_H / 2, at], [len, WALL_H, T], wallC); else k.solid([at, WALL_H / 2, mid], [T, WALL_H, len], wallC); }
      if (g !== null) a = g + DOOR / 2;
    }
  };
  rooms.forEach(rm => {
    stage.piece(rm.name, 'building', k => {
      const x0 = rm.x - RW / 2, x1 = rm.x + RW / 2, z0 = rm.z - RD / 2, z1 = rm.z + RD / 2;
      // each room owns its north and east walls, and the outer ones on its south / west
      const gapsOn = (axis, at) => doors.filter(dr => dr.axis === axis && Math.abs((axis === 'x' ? dr.z : dr.x) - at) < 0.01).map(dr => (axis === 'x' ? dr.x : dr.z));
      wall(k, 'x', z0, x0, x1, gapsOn('x', z0));
      wall(k, 'z', x1, z0, z1, gapsOn('z', x1));
      if (rm.r === 0) wall(k, 'x', z1, x0, x1, []);
      if (rm.c === 0) wall(k, 'z', x0, z0, z1, gapsOn('z', x0));
      k.box([(x0 + x1) / 2, WALL_H + 0.05, z0], [RW + T, 0.1, T + 0.06], theme.trim);
      k.box([x1, WALL_H + 0.05, (z0 + z1) / 2], [T + 0.06, 0.1, RD + T], theme.trim);
      k.tags?.add('room'); k.tags?.add('indoor');
      if (ROOM_KINDS[rm.kind]) k.tags?.add(rm.kind);
      // (2026-11-17) a classroom's blackboard on its back wall (a door in that wall leaves the board beside it)
      if (rm.kind === 'classroom') {
        const gaps = gapsOn('x', z0);
        const bx = [rm.x, rm.x - 4.5, rm.x + 4.5].find(x => gaps.every(g => Math.abs(g - x) > DOOR / 2 + 2.4)) ?? null;
        if (bx !== null) {
          k.box([bx, 1.9, z0 + T / 2 + 0.05], [4.4, 1.5, 0.08], '#2f5a3e');
          k.box([bx, 1.9, z0 + T / 2 + 0.03], [4.7, 1.75, 0.06], shade(theme.wood, 0.8));
          k.box([bx, 1.08, z0 + T / 2 + 0.14], [4.4, 0.08, 0.2], shade(theme.wood, 0.9));
          for (let j = 0; j < 3; j++) k.box([bx - 1.4 + j * 1.1, 2.1 - j * 0.25, z0 + T / 2 + 0.1], [0.7 + j * 0.2, 0.05, 0.02], '#f4f4ee');
          k.tags?.add('blackboard');
        }
      }
    }, { label: rm.name });
  });
  // the footholds, one piece per room (the room's furniture)
  const cps = [];
  // (round 1 of widening, 2026-11-17) 「動く家具」: in every room after the first, one piece of furniture in the middle
  // of the room's line slides to and fro across it (it is ridden; the walk check stands on it anywhere along its track)
  const moving = (course.modules || []).includes('mover');
  if (moving) rooms.forEach(rm => {
    if (rm.i === 0) return;
    const mine = holds.filter(hd => hd.room === rm.i && !hd.rest && !hd.door);
    const hd = mine[Math.floor(mine.length / 2)];
    if (!hd) return;
    // across the way it was reached from (perpendicular to the previous foothold), kept inside the room
    const prev = holds[holds.indexOf(hd) - 1] || hd;
    const ax = hd.z - prev.z, az = -(hd.x - prev.x), al = Math.hypot(ax, az) || 1;
    const amp = 2.2, ux = ax / al, uz = az / al;
    const room = rooms[hd.room];
    const fits = s2 => Math.abs(hd.x + s2 * ux * amp - room.x) <= RW / 2 - 1.5 && Math.abs(hd.z + s2 * uz * amp - room.z) <= RD / 2 - 1.5;
    const sgn = fits(1) ? 1 : fits(-1) ? -1 : 0;
    if (sgn) hd.move = { dir: [ux * sgn, 0, uz * sgn], amp, period: 4.4 + (rm.i % 3) * 0.6, phase: (rm.i * 0.29) % 1 };
  });
  rooms.forEach(rm => {
    const mine = holds.filter(hd => hd.room === rm.i && !hd.move);
    const movers = holds.filter(hd => hd.room === rm.i && hd.move);
    if (movers.length) stage.piece(`${rm.name}の動く家具`, 'section', k => {
      for (const hd of movers) {
        const a = k.anim({ type: 'slide', dir: hd.move.dir, amp: hd.move.amp, period: hd.move.period, phase: hd.move.phase, center: [hd.x, hd.h / 2, hd.z] });
        const c = shade(theme.wood, 0.85);
        k.box([hd.x, hd.h / 2, hd.z], [hd.w, hd.h, hd.d], c, { a });
        k.box([hd.x, hd.h - 0.04, hd.z], [hd.w + 0.04, 0.1, hd.d + 0.04], theme.accent[0], { a });
        for (let i = 0; i < 2; i++) k.box([hd.x, hd.h * (0.3 + i * 0.4), hd.z + hd.d / 2 + 0.01], [hd.w * 0.8, 0.06, 0.03], '#c9b27a', { a });
        k.collider([hd.x, hd.h / 2, hd.z], [hd.w, hd.h, hd.d], true, { a, tag: 'mover' });
        // the track on the floor, so the overview shows where it goes
        k.box([hd.x + hd.move.dir[0] * hd.move.amp / 2, 0.03, hd.z + hd.move.dir[2] * hd.move.amp / 2], [Math.abs(hd.move.dir[0]) * hd.move.amp + hd.w * Math.abs(hd.move.dir[2]) * 0.3 + 0.2, 0.03, Math.abs(hd.move.dir[2]) * hd.move.amp + hd.d * Math.abs(hd.move.dir[0]) * 0.3 + 0.2], '#3a2a20');
      }
      k.tags?.add('moving_furniture'); k.tags?.add('moving_platform'); k.tags?.add('furniture');
    }, { label: `${rm.name}の動く家具（往復する）` });
    if (!mine.length) return;
    stage.piece(`${rm.name}の家具`, 'route', k => {
      for (const hd of mine) k.at(hd.x, 0, hd.z, hd.ry, kk => footholdShape(kk, theme, rng, hd.kind, hd.w, hd.d, hd.h));
      for (const [j, hd] of mine.entries()) if (j % 3 === 2) k.at(hd.x, hd.h + 1.1, hd.z, 0, kk => coin(kk));
      const rest = mine.find(hd => hd.rest);
      if (rest) { const n = cps.length + 1; k.marker('checkpoint', [rest.x, rest.h, rest.z], `チェックポイント${n}（${rm.name}）`); cps.push({ id: `cp${n}`, name: `チェックポイント${n}`, p: [rest.x, rest.h, rest.z] }); }
      k.box([rm.x, WALL_H - 0.3, rm.z], [1.0, 0.08, 1.0], theme.glow, { m: 'glow' });
    }, { label: `${rm.name}の家具（足場）` });
  });
  // (2026-11-16, docs chapter 41) 「落ちてくるシャンデリア」: in every room after the first, a chandelier over the widest gap
  // between two footholds drops to the floor, rests and is pulled up again (pass while it hangs: mechanics.js dodge)
  const chandeliers = [];
  if ((course.modules || []).includes('chandelier')) {
    rooms.forEach(rm => {
      if (rm.i === 0) return;
      let best = null;
      for (let j = 0; j + 1 < holds.length; j++) {
        const a = holds[j], b = holds[j + 1];
        if (a.room !== rm.i || b.room !== rm.i || a.door || b.door) continue;
        const d = Math.hypot(a.x - b.x, a.z - b.z) - (Math.min(a.w, a.d) + Math.min(b.w, b.d)) / 2;
        if (!best || d > best.d) best = { d, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, under: Math.max(a.h, b.h), ry: Math.atan2(-(b.z - a.z), b.x - a.x) };
      }
      if (best) chandeliers.push({ ...best, room: rm });
    });
    chandeliers.forEach((c, i) => stage.piece(`${c.room.name}のシャンデリア`, 'section', k => {
      const top = WALL_H + 3.4, hang = WALL_H + 2.9, gold = '#d8b04a';
      // the rafter it hangs from: a beam across the room on two posts standing on the walls
      const along = Math.abs(Math.cos(c.ry)) > 0.7 ? 'z' : 'x';
      const span = along === 'z' ? RD : RW;
      const [px, pz] = along === 'z' ? [c.x, c.room.z] : [c.room.x, c.z];
      k.box([px, top, pz], along === 'z' ? [0.35, 0.35, span] : [span, 0.35, 0.35], shade(theme.wood, 0.6));
      for (const s2 of [-1, 1]) k.box(along === 'z' ? [px, (WALL_H + top) / 2, pz + s2 * span / 2] : [px + s2 * span / 2, (WALL_H + top) / 2, pz], [0.3, top - WALL_H, 0.3], shade(theme.wood, 0.6));
      k.cyl([c.x, 0.03, c.z], [1.6, 0.03, 1.6], '#2a1a1a', { seg: 18 });
      const a = k.anim({ type: 'slide', ease: 'drop', dir: [0, -1, 0], amp: hang - 0.55, period: 4.2, phase: (i * 0.37) % 1, center: [c.x, hang, c.z] });
      k.box([c.x, (hang + top) / 2 + 0.2, c.z], [0.07, top - hang, 0.07], '#5a5a5a', { a });
      k.part('torus', [c.x, hang, c.z], [1.3, 0.12, 1.3], gold, { a, rx: Math.PI / 2, seg: 20 });
      k.part('sphere', [c.x, hang - 0.05, c.z], [0.5, 0.5, 0.5], gold, { a });
      for (let j = 0; j < 5; j++) {
        const t = j / 5 * Math.PI * 2, x = c.x + Math.cos(t) * 0.6, z = c.z + Math.sin(t) * 0.6;
        k.cyl([x, hang + 0.2, z], [0.1, 0.3, 0.1], '#f4efe0', { a, seg: 6 });
        k.part('sphere', [x, hang + 0.42, z], [0.14, 0.2, 0.14], theme.glow, { a, m: 'glow' });
      }
      k.collider([c.x, hang, c.z], [0.8, 0.8, 0.8], false, { a, hazard: true, tag: 'falling', under: c.under });
      k.tags?.add('chandelier');
    }, { label: `${c.room.name}のシャンデリア（落ちてくる）` }));
  }
  stage.piece('スタートの台', 'start', k => {
    k.floor([start.x, start.h / 2, start.z], [start.w, start.h, start.d], shade(theme.plaza, 0.95));
    k.box([start.x, start.h + 0.02, start.z], [start.w - 0.6, 0.04, start.d - 0.6], theme.accent[0]);
    k.marker('spawn', [start.x, start.h, start.z], 'スタートの台');
    k.at(start.x - 1.4, start.h, start.z - 1.4, 0, kk => lamp(kk, theme));
  }, { label: 'スタートの台' });
  stage.piece('ゴールの台', 'landmark', k => {
    k.floor([goal.x, goal.h / 2, goal.z], [3.4, goal.h, 3.4], theme.plaza);
    k.cyl([goal.x, goal.h + 0.03, goal.z], [3, 0.05, 3], theme.glow, { m: 'glow' });
    k.at(goal.x, goal.h + 2.0, goal.z, 0, kk => star(kk, theme.glow, 1.8));
    // a beacon of light over the walls (seen from every room, as on the other courses)
    k.cyl([goal.x, goal.h + 10, goal.z], [0.5, 14, 0.5], theme.glow, { m: 'glow', shadow: false });
    k.part('sphere', [goal.x, goal.h + 17.5, goal.z], [2.2, 2.2, 2.2], theme.glow, { m: 'glow' });
    k.marker('goal', [goal.x, goal.h, goal.z], 'ゴール（スター）');
  }, { label: 'ゴールの台' });
  const spawn = [start.x, start.h, start.z];
  const goalP = [goal.x, goal.h, goal.z];
  const furnitureCount = holds.length;
  // the plan on the 2 m grid for the report: walls '|', footholds '#', doorway footholds 'D', start '@', goal '*'
  const rows = [];
  for (let z = D / 2 - 1; z > -D / 2; z -= 2) {
    let row = '';
    for (let x = -W / 2 + 1; x < W / 2; x += 2) {
      const hold = holds.find(hd => Math.abs(x - hd.x) <= hd.w / 2 + 0.3 && Math.abs(z - hd.z) <= hd.d / 2 + 0.3);
      const onWall = rooms.some(rm => Math.abs(Math.abs(x - rm.x) - RW / 2) < 1 || Math.abs(Math.abs(z - rm.z) - RD / 2) < 1);
      row += Math.hypot(x - start.x, z - start.z) < 2 ? '@' : Math.hypot(x - goal.x, z - goal.z) < 1.8 ? '*' : hold ? (hold.door ? 'D' : '#') : onWall ? '|' : '.';
    }
    rows.push(row);
  }
  return {
    ...(indoorBuilding?{indoorBuilding}:{}),
    grid: rows.join(String.fromCharCode(10)),
    anchors: { spawn, goal: goalP, landmarkTop: [goal.x, goal.h + 17.5, goal.z] },
    districts: [{ id: 'start', name: 'スタートの台', p: spawn }, ...cps, { id: 'goal', name: 'ゴールの台', p: goalP }],
    course: { shape: 'rooms', shapeName: '部屋を家具で渡っていく', modules: [...(chandeliers.length ? ['chandelier'] : []), ...(holds.some(hd => hd.move) ? ['mover'] : [])], escape: null, ...(chandeliers.length ? { chandeliers: chandeliers.length } : {}), footholds: furnitureCount, rooms: rooms.length },
    variant: { doors: doors.map(dr => `${dr.axis}${Math.round(dr.x)},${Math.round(dr.z)}`).join(' '), footholds: furnitureCount },
    story: `屋敷の${rooms.length}つの部屋を順番に抜けていくコース。床に降りるとその部屋のチェックポイントからやり直しです。${rooms.map(rm => rm.name).join('・')}を、ベッド・机・棚・ソファなどの家具${furnitureCount}個を跳び移って進み、壁の戸口を家具の上から抜けて次の部屋へ。最後の部屋の台のスターがゴールです。${chandeliers.length ? `${chandeliers.length}つの部屋では、梁から吊ったシャンデリアが家具の間に落ちてきます。上がっている間に跳び越えます。` : ''}`,
    customChecks: ({ at: atNode, nav, search }) => {
      const s0 = search(atNode(spawn)), g = atNode(goalP);
      let jumps = 0;
      const roomsCrossed = new Set();
      if (s0.reached(g)) {
        const path = nav.pathTo(s0.prev, g);
        for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i]; if (Math.hypot(a.x - b.x, a.z - b.z) > 0.75 || b.h - a.h > 0.65) jumps++; }
        for (const p of path) { const rm = rooms.find(r => Math.abs(p.x - r.x) <= RW / 2 && Math.abs(p.z - r.z) <= RD / 2); if (rm) roomsCrossed.add(rm.i); }
      }
      return {
        checks: [{ id: 'furniture_way', ok: roomsCrossed.size === rooms.length && jumps >= 15, label: '家具を足場に、すべての部屋を順に抜けてゴールへ（床に降りずに）', detail: `部屋${roomsCrossed.size}/${rooms.length}・家具${furnitureCount}個・ジャンプ${jumps}回` }],
        metrics: { footholds: furnitureCount, jumps, rooms: rooms.length },
      };
    },
  };
}
