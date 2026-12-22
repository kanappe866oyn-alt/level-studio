// (2026-12-01, docs chapter 60, stage 1) The inside of a building from a graph of rooms (floorGraph.js): the house /
// school / hospital / castle walk of the free mode (mansion type) and the FPS indoor type. Each build draws the graph
// (the order's rooms and links, or the building's own set), rewrites it a little and lays it out on 4 m cells, so the
// same request gives other floor plans and outlines. Left and right are mirror images only when the request asks
// (a castle, 左右対称, an FPS match: 対戦 / チーム戦 / 5対5 / 公平). Walls, doors, floors, lights and furniture are drawn
// the same way as the type before (plans/fpsMore.js planIndoorClassic, which the catalog's two indoor maps keep).
import { tree, planter, crate, shade, bench, lamp, banner } from '../kit.js';
import { stoneLantern, statueFountain, parkedCar } from '../kitParts.js';
import { TileMap } from '../terrain.js';
import { createRng, hashString } from '../rng.js';
import { roomGraph, rewriteGraph, layoutGraph, wantsSymmetry, buildingOf, BUILDINGS, GRID_COLS, GRID_ROWS, FAIR } from '../floorGraph.js';
import { ROOM_KINDS, HALL_KINDS, ROOM_FLOORS, INTERIORS } from '../contents.js';
import { terrainPiece, spawnPiece, objective, lowWall, wallLine, furnish } from './fpsMore.js';
import { furnishRoom, furnishItem } from '../furnishRooms.js';
import { spineKind, BUILDING_RULES, BUILDING_LOOKS } from '../buildingRules.js';
import { FLOOR_H, SLAB, floorsOf, floorName, askedFloors } from '../floors.js';
import { layoutSpine, addUpperFloors } from '../spineLayout.js';
import { readVerticalWords, basementOf } from '../vertical.js';
import { drawIndoorFinish, drawBuildingProfile } from '../indoorArchitecture.js';
import { INDOOR_ROOMS } from '../indoorCatalog.js';
import { stageToObjects } from '../stage.js';
import { buildNavigation } from '../validate.js';

const IG = 4;
const WH = 3.2, WT = 0.4, DOOR = 1.8;
const TEAMS = ['西チーム', '東チーム'];
// main buildings (contents.js CENTERPIECES) one can be inside of
const INSIDE_CENTRES = new Set(['school', 'manor', 'keep', 'temple', 'church', 'station', 'bathhouse', 'skyscraper', 'candy_house', 'shrine', 'liner', 'pirate_ship', 'pagoda', 'pyramid', 'dome', 'clocktower', 'lighthouse']);
const key = (c, r) => `${c},${r}`;

// `inside` (2026-12-04, docs chapter 61 stage 3): the inside of a building that stands in its grounds (plans/freeBuilding.js):
// { fp: its plan laid out on its own 4 m cells (spineLayout.js layoutSpineIn / floorGraph.js with a given outline),
// origin: [x, z] of cell 0,0, start: where one walks in from (the gate) }. Only the building is drawn (no ground, no
// things round it); the roof is the grounds' own, so every floor's walls go up to the slab above and every light hangs.
export function planIndoorGraph(stage, { rng: layoutRng, contents = null, free = false, vary = 0, play = [], text = '', first = null, inside = null, vertical = null } = {}) {
  if(!free&&!inside&&(askedFloors(text)>1||readVerticalWords(text).some(k=>['basement','basement2','roof'].includes(k))))return planFpsFloors(stage,{rng:layoutRng,contents,vary,play,text,first,vertical});
  const { rng } = stage;
  const OX = inside ? inside.origin[0] : -GRID_COLS * IG / 2, OZ = inside ? inside.origin[1] : -GRID_ROWS * IG / 2;
  const icx = c => OX + c * IG, icz = r => OZ + r * IG;
  const pal = contents?.interior && INTERIORS[contents.interior];
  let theme = pal ? { ...stage.theme, wall: [pal.wall, ...stage.theme.wall.slice(1)], wood: pal.wood, metal: pal.metal, trim: pal.trim, accent: pal.accent } : stage.theme;
  const lr = layoutRng || rng;
  // the graph and its plan come from their own random stream (the seed and the press), so the rest of the stage draws
  // the same numbers whatever the plan
  const gr = createRng(hashString(`indoor-graph|${lr.int(0, 1e9)}|${vary}`));
  const fps = !free;
  // (2026-12-07, docs chapter 62) a town's building says its own kind
  const building = inside?.building || buildingOf(text, contents, free);
  // (2026-12-09, docs chapter 69) floors under the ground (地下室・地下2階) and a roof one walks out on (屋上, a tower's
  // top), for a building walked through on its own (free mode): the words or the AI's `vertical` names, never a place
  const vk = free && !inside ? (vertical || readVerticalWords(text)) : [];
  const basementN = basementOf(vk), roofDeck = vk.includes('roof') || vk.includes('tower');
  // (a castle is mirrored by its kind; one with a basement or a roof asked for is not, so its stairs can go down or up)
  const askedSym = (contents?.floorplan?.symmetric === true && !(free && (basementN || roofDeck) && !/左右対称|シンメトリ/.test(text))) || (wantsSymmetry(text, building, fps) && !((basementN || roofDeck) && !/左右対称|シンメトリ/.test(text)));
  const needStairs = n => n > 1 || basementN > 0 || roofDeck;
  // (2026-12-08, docs chapter 65) a building on its own floor plate looks its kind (buildingRules.js BUILDING_LOOKS): its
  // walls, trim and grounds; an interior the order form chose (contents.interior) keeps its own walls and trim
  const look = !inside ? BUILDING_LOOKS[building] : null;
  // (the kitchen's and a shop's counters keep the world's plaster colour: a counter in a brick-red wall's colour was a chest)
  if (look) theme = { ...theme, ...(pal ? {} : { wall: [look.wall, ...theme.wall.slice(1)], trim: look.trim, counter: shade(theme.wall[0], 0.9) }), ...Object.fromEntries(['ground', 'path', 'plaza', 'grass'].filter(k => look[k]).map(k => [k, look[k]])) };
  // (2026-12-10, docs chapter 71) a building on its own floor plate whose world the sentence did not name (病院の中・
  // お屋敷の中・塔の中) may stand on plain cut stone with ordinary trees round it: it always stood on the jungle world's
  // mossy stones among palms. A world named in the sentence (密林の中の病院) keeps its own.
  const worldSaid = (stage.theme.keywords || []).some(w => w.length >= 2 && text.includes(w));
  // The user kept both looks (for width): plain stone or the world's own, half and half by the seed (its own stream)
  const plainGrounds = !inside && !worldSaid && (!!look || building === 'tower' || building === 'lighthouse') && !['toy', 'tech'].includes(stage.theme.base) && stage.streamFor('建物の台').chance(0.5);
  const PLAIN = { base: 'floating', rock: ['#8f8a84', '#a19b93', '#7c7771', '#b3ada4'], rockTop: '#6f9a4c', wallDark: '#76716a' };
  if (plainGrounds && !['round', 'pine', 'sakura', 'maple'].includes(theme.tree)) theme = { ...theme, tree: 'round' };
  const makePlan = sym => {
    const g = rewriteGraph(roomGraph({ contents, text, free, rng: gr, half: sym, stairs: !sym && needStairs(floorsWanted), slim: towerSlim && !sym }), gr);
    // (2026-12-04, docs chapter 61) a press takes the outline after the first build's (as the building + grounds
    // compositions of chapter 60 stage 3), so five builds of one sentence go round the outlines
    const list = sym ? ['rect', 'U', 'T', 'court'] : ['rect', 'L', 'U', 'T', 'court'];
    const prefer = vary && first?.shape && list.includes(first.shape) ? list[(list.indexOf(first.shape) + vary) % list.length] : null;
    const laid = layoutGraph(g, gr, { symmetric: sym, fps, prefer });
    // (stage 2/3) a house with floors above: its hall's cells the landing upstairs, its rooms' cells the rooms there
    return laid && !sym && needStairs(floorsWanted) ? addUpperFloors(laid, building, floorsWanted, gr, basementN, roofDeck) : laid;
  };
  // (2026-12-04, docs chapter 61 stage 1) a school, hospital, inn or office walked through (free mode) is a corridor
  // with its rooms along it (spineLayout.js, the kind's rules in buildingRules.js)
  const fr = createRng(hashString(`floors|${text}|${lr.int(0, 1e9)}|${vary}`));
  let floorsWanted = free && BUILDING_RULES[building]?.floors && !(building === 'house' && wantsSymmetry(text, building, false)) ? floorsOf({ building, text, rng: fr }) : 1;
  // (2026-12-10, docs chapter 71) a tower walked up inside on its own: slim (12-16 m a side, four or five floors) or wide
  // (the old outline, three or four floors), half and half by the seed — the user kept both shapes for width
  let towerSlim = free && !inside && building === 'tower' && fr.chance(0.5);
  if (towerSlim && !askedFloors(text)) floorsWanted += 1;
  let fp = free && spineKind(building) && !askedSym ? layoutSpine({ building, contents, rng: gr, vary, first, floors: floorsWanted, basement: basementN, roof: roofDeck }) : null;
  if (inside) fp = inside.fp;
  if (!fp) fp = makePlan(askedSym);
  // (chapter 71) a slim tower whose stairs found no two cells is laid again (a few tries), then wide
  if (towerSlim && !askedSym && needStairs(floorsWanted)) {
    for (let k = 0; k < 6 && (fp.floors || 1) < 2; k++) fp = makePlan(false);
    if ((fp.floors || 1) < 2) { towerSlim = false; floorsWanted = Math.max(1, floorsWanted - 1); fp = makePlan(false); }
  }
  if (free && !inside && !askedSym && (basementN || roofDeck)) {
    const missing = () => !fp.stairs?.length || (fp.lower?.length || 0) < basementN;
    for (let k = 0; k < 12 && missing(); k++) fp = makePlan(false);
  }
  // an FPS plan that is not fair (one team much nearer the hall) is made again mirrored: fair by its shape
  let fairnessMirror = false;
  if (fps && !askedSym && (!fp || fp.balance < FAIR)) { fp = makePlan(true); fairnessMirror = true; }
  const rooms = fp.rooms;
  const at = fp.at;
  // (2026-12-09, docs chapter 69) lowN floors under the ground (fp.lower: -1, -2), the roof deck one level over the top
  const floorsN = fp.floors || 1, lowN = fp.lower?.length || 0, deck = roofDeck && !!fp.stairs?.length;
  // (stage 3) the front door of a building in its grounds: an opening in its outer wall
  const doorSet = new Set([...fp.doors, ...(fp.outDoor ? [fp.outDoor] : [])].map(d => key(d.c, d.r) + ',' + d.dir));
  const isDoor = (c, r, dir) => doorSet.has(`${c},${r},${dir}`);
  const ownerAt = (c, r) => (at.has(key(c, r)) ? at.get(key(c, r)) : -1);
  const solidRoom = i => i >= 0 && rooms[i].role !== 'garden';
  // the main room (the goal, the FPS objective): the hall, or in a plan with corridors only, its biggest room
  let hallIdx = rooms.findIndex(m => m.role === 'hall');
  if (hallIdx < 0) { hallIdx = rooms.reduce((bi, m, i) => (m.role === 'room' && (bi < 0 || m.cells.length > rooms[bi].cells.length) ? i : bi), -1); if (hallIdx >= 0) rooms[hallIdx].role = 'hall'; }
  // (2026-12-07, docs chapter 62) a small building with no room of role 'room' (a shop of a counter, an entrance and its
  // floor): its biggest room that is not the stairs (before, the plan had no hall and failed)
  if (hallIdx < 0) { hallIdx = rooms.reduce((bi, m, i) => (m.role !== 'stairs' && m.role !== 'garden' && (bi < 0 || m.cells.length > rooms[bi].cells.length) ? i : bi), -1); if (hallIdx >= 0) rooms[hallIdx].role = 'hall'; }
  const hallName = contents?.hall && HALL_KINDS[contents.hall] ? HALL_KINDS[contents.hall] : hallIdx >= 0 ? rooms[hallIdx].name : '大広間';
  rooms.forEach((m, i) => { m.index = i; m.roomKind = m.role === 'garden' ? null : m.kind === 'corridor' ? 'corridor' : ROOM_KINDS[m.kind] ? m.kind : null; });
  // room names unique (a mirrored room carries 西の / 東の already)
  const seenNames = new Map();
  for (const m of rooms) { const n = seenNames.get(m.name) || 0; seenNames.set(m.name, n + 1); if (n) m.name = `${m.name}${n + 1}`; }

  // tile map: the floor plate under the building's cells; spawn rooms in team colours, the hall paved, the garden grass
  // the floor plate fits the building (5 m of ground round it): a small house is not a dot on the 72 x 52 m plate of the
  // fixed plan before
  const ob = fp.outline;
  const o = fp.outline;
  const notch = [];
  let map = null, halfOut = [36, 26];
  if (!inside) {
  // (ch.65: a kind with grounds of its own, a car park or a school yard, has more of them, in front)
  const mg = look?.margin || 5, extra = mg - 5;
  let halfW = Math.max(Math.abs(icx(ob.c0)), Math.abs(icx(ob.c0 + ob.cols))) + 5, halfD = Math.max(Math.abs(icz(ob.r0)), Math.abs(icz(ob.r0 + ob.rows))) + mg;
  // (2026-12-09, docs chapter 69) a basement: the floor plate's 2 m cells on the building's 4 m cells (an even half
  // width), so the pit dug under the building is exactly its outline
  if (lowN) { halfW = 2 * Math.ceil(halfW / 2); halfD = 2 * Math.ceil(halfD / 2); }
  map = new TileMap(Math.min(72, 2 * halfW), Math.min(52 + 2 * extra, 2 * halfD));
  halfOut = [Math.min(36, halfW), Math.min(26 + extra, halfD)];
  for (let j = 0; j < map.D; j++) for (let i = 0; i < map.W; i++) if (Math.abs(map.cx(i) / halfW) ** 8 + Math.abs(map.cz(j) / halfD) ** 8 < 0.96) map.set(i, j, { h: 0, s: look?.yard || 'ground' });
  const floorS = ['scifi_station', 'canyon_dam', 'toy_factory'].includes(theme.id) ? 'metal' : 'plaza';
  for (const m of rooms) for (const [c, r] of m.cells) map.rect(icx(c), icz(r), icx(c + 1), icz(r + 1), { h: 0, s: m.role === 'garden' ? 'grass' : m.role === 'spawn' && fps ? (m.name.startsWith('西') ? 'team_a' : 'team_b') : m.role === 'hall' || m.role === 'entrance' || m.role === 'corridor' ? 'path' : floorS }, x => !!x);
  // the outline's notches inside its box (an L's corner, a U's yard): grass yards, open to the sky
  for (let c = o.c0; c < o.c0 + o.cols; c++) for (let r = o.r0; r < o.r0 + o.rows; r++) if (!at.has(key(c, r))) { notch.push([c, r]); map.rect(icx(c), icz(r), icx(c + 1), icz(r + 1), { h: 0, s: 'grass' }, x => !!x); }
  // (2026-12-09, docs chapter 69) the pit under the building, down to the lowest floor under the ground: its floor is that
  // floor's, its sides behind the cellar's outer walls (a low coping, no rail, on the ground floor's edge)
  if (lowN) for (const m of fp.lower[0].rooms) for (const [c, r] of m.cells) map.rect(icx(c), icz(r), icx(c + 1), icz(r + 1), { h: -lowN * FLOOR_H, s: m.role === 'corridor' ? 'path' : floorS, noRail: true }, x => !!x);
  // (ch.65) the floor plate in the building's own colours (the world's ground and paving otherwise)
  const worldTheme = stage.theme;
  if (look) stage.theme = { ...stage.theme, ...Object.fromEntries(['ground', 'path', 'plaza', 'grass'].filter(k => look[k]).map(k => [k, look[k]])) };
  if (plainGrounds) stage.theme = { ...stage.theme, ...PLAIN };
  try { terrainPiece(stage, map, '床と外構', lowN ? { baseY: -lowN * FLOOR_H - 1.5 } : undefined); } finally { stage.theme = worldTheme; }
  }

  // walls: every unit edge between two rooms, or a room and the outside / a yard, that is not a door. An edge belongs
  // to the room on its inside (between two rooms: the one with the lower index); runs along one line are one wall
  const runsOf = (own, solid, door) => {
    const runs = new Map(); // `${room}|${axis}|${line}` -> [{ t, door, outer }]
    const addEdge = (room, axis, line, t, d, outer) => { const k = `${room}|${axis}|${line}`; if (!runs.has(k)) runs.set(k, []); runs.get(k).push({ t, door: d, outer }); };
    for (let r = 0; r < GRID_ROWS; r++) for (let c = -1; c < GRID_COLS; c++) {
      const a = own(c, r), b = own(c + 1, r);
      if (a === b || (!solid(a) && !solid(b))) continue;
      const room = solid(a) && solid(b) ? Math.min(a, b) : solid(a) ? a : b;
      addEdge(room, 'z', c + 1, r, door(c, r, 'e'), !(solid(a) && solid(b)));
    }
    for (let c = 0; c < GRID_COLS; c++) for (let r = -1; r < GRID_ROWS; r++) {
      const a = own(c, r), b = own(c, r + 1);
      if (a === b || (!solid(a) && !solid(b))) continue;
      const room = solid(a) && solid(b) ? Math.min(a, b) : solid(a) ? a : b;
      addEdge(room, 'x', r + 1, c, door(c, r, 's'), !(solid(a) && solid(b)));
    }
    return runs;
  };
  const runs = runsOf(ownerAt, solidRoom, isDoor);
  // door middles per room (both sides), for the furniture to keep clear
  const doorCentres = rooms.map(() => []);
  // (stage 3: the front door too, so nothing stands in front of it)
  for (const d of [...fp.doors, ...(fp.outDoor ? [fp.outDoor] : [])]) {
    const p = d.dir === 'e' ? [icx(d.c + 1), icz(d.r) + IG / 2] : [icx(d.c) + IG / 2, icz(d.r + 1)];
    const a = ownerAt(d.c, d.r), b = d.dir === 'e' ? ownerAt(d.c + 1, d.r) : ownerAt(d.c, d.r + 1);
    if (a >= 0) doorCentres[a].push(p);
    if (b >= 0) doorCentres[b].push(p);
  }
  // (2026-12-10, docs chapter 72) a tower walked up on its own (not a room of something else, not FPS) is built as a tower:
  // walls of grey cut stone, half the windows and those narrow, a band under the roof and crenels on the roof's parapet.
  // Looks only: the walls, the parapet and their colliders are where they were (recheck 11: it read as an office block)
  const towerLook = building === 'tower' && free && !fps && !inside;
  const wallCol = towerLook ? '#a39d93' : theme.wall[0];
  const wallO = towerLook ? { tx: 'wall' } : undefined;
  const glass = theme.mood === 'night' ? theme.glow : '#5d7f96', glassM = theme.mood === 'night' ? { m: 'glow' } : undefined;
  // (2026-12-04, docs chapter 61 stage 2) storeys: a floor above makes the walls below go up to its slab, and the
  // lights below hang from it (render/ceiling.js hangs the top floor's lights in test play, as before)
  const multi = floorsN > 1 || !!inside || lowN > 0 || deck;
  // (the ground floor is the top one, its walls 3.2 m and its lights flat, unless a floor or the roof deck is over it)
  const under0 = floorsN > 1 || !!inside || deck;
  // (the ground floor's pieces of a building with floors above, or in its grounds, say so too: diorama.floor = 0)
  const storey0 = multi ? { floor: 0 } : {};
  const wallH0 = under0 ? FLOOR_H - SLAB : WH;
  const light = (k, x, y, z, w, under) => {
    if (!under) { k.box([x, y + WH - 0.2, z], [w, 0.08, w], theme.glow, { m: 'glow' }); return; }
    // a rose, two short rods and a lit panel whose underside is 3.28 m up (a jump's head reaches 3.18 m)
    const H = y + FLOOR_H - SLAB, metal = '#3a332c';
    k.box([x, H - 0.02, z], [0.22, 0.04, 0.22], metal);
    for (const sx of [-1, 1]) k.box([x + sx * w * 0.35, H - 0.07, z], [0.03, 0.1, 0.03], metal);
    k.box([x, H - 0.135, z], [w, 0.05, 0.28], metal);
    k.box([x, H - 0.16, z], [w - 0.06, 0.02, 0.22], theme.glow, { m: 'glow' });
  };
  const centreOf = m => { const cs = m.cells; return [cs.reduce((s, x) => s + icx(x[0]) + IG / 2, 0) / cs.length, 0, cs.reduce((s, x) => s + icz(x[1]) + IG / 2, 0) / cs.length]; };
  // the cell of a room nearest its middle (an L-shaped room's middle may be outside it)
  const middleCell = m => { const [x, , z] = centreOf(m); return [...m.cells].sort((p, q) => Math.hypot(icx(p[0]) + 2 - x, icz(p[1]) + 2 - z) - Math.hypot(icx(q[0]) + 2 - x, icz(q[1]) + 2 - z))[0]; };
  const cellMid = ([c, r]) => [icx(c) + IG / 2, 0, icz(r) + IG / 2];
  const rect = m => { const cs = m.cells; const c0 = Math.min(...cs.map(x => x[0])), c1 = Math.max(...cs.map(x => x[0])), r0 = Math.min(...cs.map(x => x[1])), r1 = Math.max(...cs.map(x => x[1])); return { c0, c1, r0, r1, full: (c1 - c0 + 1) * (r1 - r0 + 1) === cs.length }; };

  // (2026-12-04, docs chapter 61 stage 2) the walls and windows of one room on one floor (`y` its floor, `H` its wall
  // height: under a floor above, the walls go up to that floor's slab)
  // (2026-12-22, docs chapter 94) the edges that get a window (shell below): an outer edge that is not a doorway
  const windowEdge = (own, solid, doorAt, noWin) => (c, r, dc, dr) => !noWin && !solid(own(c + dc, r + dr)) && !(dc ? doorAt(dc > 0 ? c : c - 1, r, 'e') : doorAt(c, dr > 0 ? r : r - 1, 's'));
  const shell = (k, m, runs, own, solid, y, H, noWin = false, doorAt = null) => {
      for (const [rk, list] of runs) {
        const [room, axis, line] = rk.split('|');
        if (Number(room) !== m.index) continue;
        list.sort((p, q) => p.t - q.t);
        // contiguous stretches along the line
        let start = 0;
        for (let i = 1; i <= list.length; i++) {
          if (i < list.length && list[i].t === list[i - 1].t + 1) continue;
          const part = list.slice(start, i);
          const at0 = axis === 'z' ? icx(Number(line)) : icz(Number(line));
          const from = axis === 'z' ? icz(part[0].t) : icx(part[0].t), to = axis === 'z' ? icz(part[part.length - 1].t + 1) : icx(part[part.length - 1].t + 1);
          const doors = part.filter(e => e.door).map(e => (axis === 'z' ? icz(e.t) : icx(e.t)) + IG / 2);
          // (ch.94) an outer wall's ends reach half a wall further, closing the notch at the building's outer corners;
          // a wall between rooms keeps its length (lengthened, it stood into the next room where its line stops)
          const e0 = part[0].outer ? WT / 2 : 0, e1 = part[part.length - 1].outer ? WT / 2 : 0;
          wallLine(k, { axis, at: at0, from: from - e0, to: to + e1, h: H, t: WT, doors, door: DOOR, color: wallCol, y, o: wallO });
          if(pal?.motif) drawIndoorFinish(k,contents.interior,axis,at0,from,to,y);
          for (const d of doors) k.box(axis === 'z' ? [at0, y + WH - 0.35, d] : [d, y + WH - 0.35, at0], axis === 'z' ? [WT + 0.1, 0.5, DOOR + 0.3] : [DOOR + 0.3, 0.5, WT + 0.1], shade(wallCol, 0.8));
          // (under a floor above: the wall over the door, up to the slab)
          if (H > WH) for (const d of doors) k.box(axis === 'z' ? [at0, y + (WH - 0.1 + H) / 2, d] : [d, y + (WH - 0.1 + H) / 2, at0], axis === 'z' ? [WT, H - WH + 0.1, DOOR + 0.02] : [DOOR + 0.02, H - WH + 0.1, WT], wallCol);
          // a coloured strip along the top of the walls reads the plan from above
          k.box(axis === 'z' ? [at0, y + H + 0.04, (from + to) / 2] : [(from + to) / 2, y + H + 0.04, at0], axis === 'z' ? [WT + 0.04, 0.08, to - from] : [to - from, 0.08, WT + 0.04], theme.trim);
          start = i;
        }
      }
      // (2026-12-04, docs chapter 61 stage 1) windows on every outer wall (a 4 m stretch of wall that meets the outside, a
      // yard or the court): a pane on both faces with a sill, looks only (the wall's collider is whole). Not in the
      // classic plan, not on a spawn room of the FPS (its team colour reads from above)
      // (2026-12-09, docs chapter 69: no windows under the ground)
      if (!(fps && m.role === 'spawn') && !noWin) for (const [c, r] of m.cells) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (solid(own(c + dc, r + dr))) continue;
        // (2026-12-22, docs chapter 94) no window in a doorway (the front door, a bridge's door): it read as a wall
        if (doorAt && (dc ? doorAt(dc > 0 ? c : c - 1, r, 'e') : doorAt(c, dr > 0 ? r : r - 1, 's'))) continue;
        const mx = icx(c) + IG / 2 + dc * IG / 2, mz = icz(r) + IG / 2 + dr * IG / 2;
        if(look?.profile) drawBuildingProfile(k,look.profile,mx,mz,dc,dr,y,H,roofDeck);
        const along = dc ? 'z' : 'x';
        // (chapter 72) a tower: every other stretch has a narrow window (0.7 x 1.5 m, deep set), the rest is plain stone
        if (towerLook) {
          if ((c * 3 + r * 5 + Math.round(y / FLOOR_H) + (dc ? 1 : 0)) % 2) continue;
          for (const side of [1, -1]) {
            const off = side * (WT / 2 + 0.03), px = mx + dc * off, pz = mz + dr * off;
            k.box([px, y + 1.85, pz], along === 'x' ? [0.7, 1.5, 0.05] : [0.05, 1.5, 0.7], glass, glassM);
            k.box([px + dc * 0.05 * side, y + 1.06, pz + dr * 0.05 * side], along === 'x' ? [1.0, 0.12, 0.18] : [0.18, 0.12, 1.0], shade(wallCol, 0.8), { tx: 'trim' });
            k.box([px + dc * 0.05 * side, y + 2.68, pz + dr * 0.05 * side], along === 'x' ? [1.0, 0.18, 0.16] : [0.16, 0.18, 1.0], shade(wallCol, 0.8), { tx: 'trim' });
          }
          continue;
        }
        // (stage 3) a building in its grounds: the outside face in the building's own colour, a skin 2 cm thick just
        // outside the wall round its window (a band under it, one over it, strips 0.4 m wide either side), looks only
        if (inside?.outerWall) {
          const sx = mx + dc * (WT / 2 + 0.012), sz = mz + dr * (WT / 2 + 0.012);
          const band = (u, yc, w, h) => k.box(dc ? [sx, y + yc, sz + u] : [sx + u, y + yc, sz], dc ? [0.02, h, w] : [w, h, 0.02], inside.outerWall);
          band(0, 0.52, IG + 0.02, 1.04);
          band(0, (2.45 + H) / 2, IG + 0.02, H - 2.45);
          for (const u of [-1.8, -1.4, 1.4, 1.8]) band(u, 1.745, 0.41, 1.41);
        }
        for (const side of [1, -1]) {
          const off = side * (WT / 2 + 0.03);
          const px = mx + dc * off, pz = mz + dr * off;
          k.box([px, y + 1.75, pz], along === 'x' ? [2.4, 1.4, 0.05] : [0.05, 1.4, 2.4], glass, glassM);
          k.box([px + dc * 0.04 * side, y + 1.02, pz + dr * 0.04 * side], along === 'x' ? [2.6, 0.08, 0.14] : [0.14, 0.08, 2.6], theme.trim);
          k.box([px, y + 1.75, pz], along === 'x' ? [0.08, 1.4, 0.07] : [0.07, 1.4, 0.08], theme.trim);
        }
      }
  };
  rooms.forEach(m => {
    if (m.role === 'garden') {
      stage.piece(m.name, 'dressing', k => {
        // grass cells (one flat part per cell: the ceiling leaves exactly these open)
        for (const [c, r] of m.cells) k.box([icx(c) + 2, 0.015, icz(r) + 2], [IG - 0.1, 0.02, IG - 0.1], theme.grass || '#6a9a4a').ceil = 'hole';
        const mc = cellMid(middleCell(m));
        k.at(mc[0], 0, mc[2], 0, kk => tree(kk, theme, rng, theme.tree, 0.7));
        k.tags?.add('garden');
      }, { label: m.name, ...storey0 });
      return;
    }
    // (stage 3: inside a building in its grounds every room is part of the landmark, the building seen from afar)
    stage.piece(m.name, m.role === 'hall' || inside ? 'landmark' : 'building', k => {
      shell(k, m, runs, ownerAt, solidRoom, 0, wallH0, false, isDoor);
      if (m.roomKind && m.roomKind !== 'room' && m.roomKind !== 'corridor') k.tags?.add(m.roomKind);
      if (m.role === 'corridor') k.tags?.add('corridor');
      // the building one walks inside is the request's main building (「学校の中」: the school): the hall carries its
      // mark, so a separate school is not stood inside (contents.js placeContents)
      if (m.role === 'hall' && INSIDE_CENTRES.has(contents?.centerpiece)) k.tags?.add(contents.centerpiece);
    }, { label: m.name, ...storey0 });
  });
  // the yards of the outline (notches): grass cells, open to the sky, a planter
  if (notch.length) stage.piece('建物の中庭', 'dressing', k => {
    for (const [c, r] of notch) k.box([icx(c) + 2, 0.015, icz(r) + 2], [IG - 0.1, 0.02, IG - 0.1], theme.grass || '#6a9a4a').ceil = 'hole';
    const [c, r] = notch[Math.floor(notch.length / 2)];
    k.at(icx(c) + 2, 0, icz(r) + 2, 0, kk => planter(kk, theme, rng, 1.6, 1.0));
    k.tags?.add('garden');
  }, { label: '建物の中庭' });

  // floors: each room kind its own colour (looks only), as the type before
  if (pal || contents?.rooms?.length || contents?.hall || free) rooms.forEach(m => {
    if (m.role === 'garden' || (m.role === 'spawn' && fps) || (m.role === 'hall' && contents?.hall === 'gym')) return;
    const c = m.roomKind && ROOM_FLOORS[m.roomKind] ? ROOM_FLOORS[m.roomKind] : pal ? pal.floor : inside ? (m.role === 'corridor' || m.role === 'entrance' || m.role === 'stairs' ? '#b4ab9c' : '#a89a86') : null;
    if (!c) return;
    stage.piece(`${m.name}の床`, 'dressing', k => {
      const mine = new Set(m.cells.map(([x, z]) => key(x, z)));
      for (const [cx, cz] of m.cells) {
        // inset only where the cell meets another room (no seams inside an L-shaped room)
        const w = mine.has(key(cx - 1, cz)) ? 0 : 0.25, e = mine.has(key(cx + 1, cz)) ? 0 : 0.25, n = mine.has(key(cx, cz - 1)) ? 0 : 0.25, s = mine.has(key(cx, cz + 1)) ? 0 : 0.25;
        const x0 = icx(cx) + w, x1 = icx(cx + 1) - e, z0 = icz(cz) + n, z1 = icz(cz + 1) - s;
        k.box([(x0 + x1) / 2, 0.012, (z0 + z1) / 2], [x1 - x0, 0.02, z1 - z0], c).pat = 0;
      }
    }, { label: `${m.name}の床`, ...storey0 });
  });

  const entrance = free ? rooms.find(m => m.role === 'entrance') || rooms[0] : rooms.find(m => m.role === 'spawn') || rooms[0];
  const eCell = middleCell(entrance);
  const ec = cellMid(eCell);
  // (free walk) the start stands inside the entrance, in line with one of its doors, facing through it: the door whose
  // room beyond runs deepest straight on (then the one standing farthest back), so the first steps go through the door
  // and on, not into a wall just past it
  let startAt = ec, startDoor = null;
  if (free) {
    const run = (c, r, dc, dr, room) => { let n = 0; while (ownerAt(c + dc * n, r + dr * n) === room) n++; return n; };
    let best = -Infinity;
    for (const d of fp.doors) {
      const a = ownerAt(d.c, d.r), b = d.dir === 'e' ? ownerAt(d.c + 1, d.r) : ownerAt(d.c, d.r + 1);
      if (a !== entrance.index && b !== entrance.index) continue;
      const out = a === entrance.index ? 1 : -1;
      const [dc, dr] = d.dir === 'e' ? [out, 0] : [0, out];
      const inC = a === entrance.index ? [d.c, d.r] : d.dir === 'e' ? [d.c + 1, d.r] : [d.c, d.r + 1];
      const beyondC = [inC[0] + dc, inC[1] + dr];
      // (ahead: straight on through the room beyond, and on through a door in line with this one)
      const through = (c, r) => { let n = 0; for (;;) { if (ownerAt(c, r) < 0 || n > 16) return n; n++; const nc = c + dc, nr = r + dr; const sameRoom = ownerAt(nc, nr) === ownerAt(c, r); const door = dc ? isDoor(Math.min(c, nc), r, 'e') : isDoor(c, Math.min(r, nr), 's'); if (!sameRoom && !door) return n; c = nc; r = nr; } };
      const back = run(inC[0], inC[1], -dc, -dr, entrance.index) * IG, ahead = through(beyondC[0], beyondC[1]) * IG;
      const stand = Math.max(1, Math.min(3.5, back - 1.6));
      const score = ahead + stand;
      if (score > best + 0.01) {
        best = score;
        const p = d.dir === 'e' ? [icx(d.c + 1), icz(d.r) + IG / 2] : [icx(d.c) + IG / 2, icz(d.r + 1)];
        startDoor = p;
        startAt = [p[0] - dc * stand, 0, p[1] - dr * stand];
      }
    }
  }
  // the hiding nooks: per rectangular room 2 cells wide (or a long one), the corner farthest from its doors
  function hideNooksOf() {
    const out = [];
    for (const m of rooms) {
      if (m.role === 'hall' || m.role === 'garden' || m.role === 'corridor' || (m.role === 'spawn' && fps)) continue;
      const b = rect(m);
      if (!b.full) continue;
      const x0 = icx(b.c0), x1 = icx(b.c1 + 1), z0 = icz(b.r0), z1 = icz(b.r1 + 1);
      const wide = Math.min(x1 - x0, z1 - z0) >= 7.9;
      if (!wide && Math.max(x1 - x0, z1 - z0) < 7.9) continue;
      const ds = doorCentres[m.index];
      const corners = [[x0, z0, 1, 1], [x1, z0, -1, 1], [x0, z1, 1, -1], [x1, z1, -1, -1]];
      const far = corners.map(c => ({ c, d: Math.min(...ds.map(([dx, dz]) => Math.hypot(dx - c[0], dz - c[1])), 99) })).sort((a, b2) => b2.d - a.d)[0];
      if (far.d < (wide ? 3.4 : 5)) continue;
      const [cx0, cz0, sx, sz] = far.c;
      out.push({ room: m.index, cx0, cz0, sx, sz, x: cx0 + sx * 1.3, z: cz0 + sz * 1.0 });
    }
    return out;
  }
  // furniture (2026-12-01, docs chapter 60, stage 2): every room and the entrance by what it is for (furnishRooms.js:
  // a centre group, a group against a wall, pieces on the walls; door fronts and the start kept clear, the doors of the
  // room still joined on foot); corridors a bench now and then, the FPS spawn rooms crates along the walls as before.
  // A light in every room (one per 3 cells).
  const full = new Set(rooms.filter(m => m.asked || free).map(m => m.index));
  const cellBox = (c, r) => [icx(c), icz(r), icx(c + 1), icz(r + 1)];
  const furnishing = [];
  // (2026-12-04) the entrance keeps a clear way from the start to each of its doors (1 m either side), so with one door
  // of the hall closed the start still walks round to the other
  const pathKeep = (from, ds) => { const out = []; for (const [dx, dz] of ds) { const L = Math.hypot(dx - from[0], dz - from[2]); for (let t = 0; t <= L; t += 0.8) out.push([from[0] + (dx - from[0]) * t / (L || 1), from[2] + (dz - from[2]) * t / (L || 1), 1.0]); } return out; };
  // (asked for hiding: the nook of each room is planned first, so no furniture stands in it)
  const nooks = play.includes('hide') ? hideNooksOf() : [];
  rooms.forEach(m => {
    if (m.role === 'hall' || m.role === 'garden' || m.role === 'stairs') return;
    stage.piece(`${m.name}の家具`, free ? 'dressing' : 'cover', k => {
      const ds = doorCentres[m.index];
      const solve = m.role === 'room' || m.role === 'entrance';
      if (solve) {
        const fr = createRng(hashString(`furnish|${gr.int(0, 1e9)}|${m.name}`));
        // (2026-12-22, docs chapter 94) a school's entrance (昇降口) is lined with shoe lockers (下駄箱)
        const kind = m.role === 'entrance' ? (building === 'school' ? 'shoe_entrance' : 'entrance') : m.roomKind && m.roomKind !== 'room' ? m.roomKind : m.kind === 'gym' ? 'gym' : 'room';
        const res = furnishRoom({ room: m, doors: ds, cellBox, rng: fr, kind, full: full.has(m.index), start: free && m === entrance ? startAt : null, keepOut: [...nooks.filter(nk => nk.room === m.index).map(nk => [nk.x, nk.z, 1.6]), ...(free && m === entrance ? pathKeep(startAt, ds) : [])], mark: kind === 'shoe_entrance' ? 'getabako' : ROOM_KINDS[m.roomKind]?.mark || null, outside: windowEdge(ownerAt, solidRoom, isDoor, fps && m.role === 'spawn') });
        if (kind === 'shoe_entrance' && res.items.some(o => o.k === 'getabako')) k.tags?.add('getabako');
        for (const o of res.items) k.at(o.x, 0, o.z, o.ry, kk => furnishItem(kk, o, theme, rng));
        furnishing.push({ room: m.name, kind, groups: res.groups, items: res.items.length });
      } else {
        const clear = (x, z) => ds.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > 2.4);
        const mine = new Set(m.cells.map(([x, z]) => key(x, z)));
        const depth = 0.6;
        for (const [c, r] of m.cells) for (const [ok, x, z, ry] of [[!mine.has(key(c, r - 1)), icx(c) + 2, icz(r) + 0.2 + depth / 2 + 0.05, 0], [!mine.has(key(c, r + 1)), icx(c) + 2, icz(r + 1) - 0.2 - depth / 2 - 0.05, Math.PI], [!mine.has(key(c - 1, r)), icx(c) + 0.2 + depth / 2 + 0.05, icz(r) + 2, Math.PI / 2], [!mine.has(key(c + 1, r)), icx(c + 1) - 0.2 - depth / 2 - 0.05, icz(r) + 2, -Math.PI / 2]]) {
          if (!ok || !clear(x, z) || !rng.chance(m.role === 'corridor' ? 0.12 : 0.35)) continue;
          const kind2 = m.role === 'corridor' ? 'bench' : rng.pick(['crate', 'shelf', 'locker']);
          k.at(x, 0, z, ry, kk => furnish(kk, kind2, theme, rng, depth));
        }
      }
      const cells = [...m.cells].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const n = Math.max(1, Math.round(cells.length / 3));
      for (let i = 0; i < n; i++) { const [c, r] = n === 1 ? middleCell(m) : cells[Math.floor((i + 0.5) * cells.length / n)]; light(k, icx(c) + 2, 0, icz(r) + 2, 0.9, under0); }
    }, { label: `${m.name}の家具`, ...storey0 });
  });

  // the hall: free walk = a rug, a long table and plants; FPS = the objective and cover round it
  const hall = rooms[hallIdx];
  // the largest rectangle of hall cells round its middle (an L-shaped hall uses its main block)
  const hc = middleCell(hall);
  const hallSet = new Set(hall.cells.map(([c, r]) => key(c, r)));
  let box = { c0: hc[0], c1: hc[0], r0: hc[1], r1: hc[1] };
  for (let grew = true; grew;) {
    grew = false;
    for (const s of ['e', 'w', 's', 'n']) {
      const nb = s === 'e' ? { ...box, c1: box.c1 + 1 } : s === 'w' ? { ...box, c0: box.c0 - 1 } : s === 's' ? { ...box, r1: box.r1 + 1 } : { ...box, r0: box.r0 - 1 };
      let ok = true;
      for (let c = nb.c0; c <= nb.c1 && ok; c++) for (let r = nb.r0; r <= nb.r1 && ok; r++) if (!hallSet.has(key(c, r))) ok = false;
      if (ok) { box = nb; grew = true; }
    }
  }
  const hx0 = icx(box.c0), hx1 = icx(box.c1 + 1), hz0 = icz(box.r0), hz1 = icz(box.r1 + 1);
  // the hall's point (the goal; the FPS objective): the walk house uses its main block's middle, the FPS the middle of
  // the hall's cell nearest its centre, the point the plan's fairness was measured to (floorGraph.js doorWalk)
  // (a mirrored plan: on the middle line, at the row of the hall's middle cell, the same walk from both spawns)
  const axisX = icx(o.c0 + o.cols / 2);
  const axisRow = fp.symmetric ? [...hall.cells].filter(([c]) => c === o.c0 + o.cols / 2 - 1).sort((p, q) => Math.abs(p[1] - hc[1]) - Math.abs(q[1] - hc[1]))[0] : null;
  // (2026-12-04, docs chapter 61) an FPS plan that is not mirrored: the objective in the hall cell the two spawn rooms
  // reach most evenly on foot (4 m cells, through the doors), not simply its middle cell (indoor/neo_city seed 85 put it
  // 20 m from one team and 25 m from the other)
  const fairCell = () => {
    const sp = rooms.filter(m => m.role === 'spawn');
    if (sp.length !== 2) return hc;
    const steps = from => {
      const dist = new Map([[key(...from), 0]]), q = [from];
      for (let h = 0; h < q.length; h++) {
        const [c, r] = q[h], a = ownerAt(c, r);
        for (const [dc, dr, dk] of [[1, 0, [c, r, 'e']], [-1, 0, [c - 1, r, 'e']], [0, 1, [c, r, 's']], [0, -1, [c, r - 1, 's']]]) {
          const nc = c + dc, nr = r + dr, b = ownerAt(nc, nr);
          if (b < 0 || dist.has(key(nc, nr)) || (a !== b && !isDoor(...dk))) continue;
          dist.set(key(nc, nr), dist.get(key(c, r)) + 1); q.push([nc, nr]);
        }
      }
      return dist;
    };
    const [dW, dE] = sp.map(m => steps(middleCell(m)));
    let best = hc, bs = Infinity;
    for (const cell of hall.cells) { const a = dW.get(key(...cell)), b = dE.get(key(...cell)); if (a === undefined || b === undefined) continue; const sc = Math.abs(a - b) * 10 + Math.hypot(cell[0] - hc[0], cell[1] - hc[1]); if (sc < bs) { bs = sc; best = cell; } }
    return best;
  };
  const [hxc, , hzc] = free ? [(hx0 + hx1) / 2, 0, (hz0 + hz1) / 2] : axisRow ? [axisX, 0, cellMid(axisRow)[2]] : cellMid(fairCell());
  const hallDoors = doorCentres[hall.index];
  // the way into the hall from a door of it: the unit step whose cell (1 m on) is the hall's
  const hallSide = (x, z) => { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = Math.floor((x + dx + GRID_COLS * IG / 2) / IG), r = Math.floor((z + dz + GRID_ROWS * IG / 2) / IG); if (ownerAt(c, r) === hall.index) return [dx, dz]; } return [0, 0]; };
  const okHall = (x, z, d = 2.6) => hallDoors.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > d) && x > hx0 + 0.6 && x < hx1 - 0.6 && z > hz0 + 0.6 && z < hz1 - 0.6;
  if (contents?.hall === 'gym') stage.piece(`${hallName}の床`, 'dressing', k => {
    const line = '#f4f0e6', w = hx1 - hx0 - 3, d = hz1 - hz0 - 3;
    k.box([hxc, 0.03, hzc], [w, 0.02, d], shade(theme.wood, 1.1));
    for (const s of [-1, 1]) { k.box([hxc, 0.045, hzc + s * d / 2], [w, 0.012, 0.12], line); k.box([hxc + s * w / 2, 0.045, hzc], [0.12, 0.012, d], line); }
    k.part('torus', [hxc, 0.05, hzc], [3.2, 3.2, 0.12], line, { rx: Math.PI / 2, seg: 32 });
    k.tags?.add('gym');
  }, { label: `${hallName}の床`, ...storey0 });
  // (2026-12-04, docs chapter 61 stage 4) the hall's furniture by what it is and by the building: a room the plan uses as
  // the hall (図書室, 食堂, 待合室 …) as that room; a great hall in one of its building's styles (a banquet, a salon of
  // sofas, an empty ballroom floor with a medallion, a gallery of paintings, a castle's court with a carpet and
  // pillars, a lobby), drawn from the seed, each press taking the next. Its point (the goal, the checks) is a clear spot
  // in it nearest its middle.
  const HALL_STYLES = { house: ['banquet', 'salon', 'ballroom', 'gallery'], castle: ['court', 'banquet', 'ballroom'], default: ['lobby', 'salon', 'gallery', 'ballroom'] };
  const ownKind = hall && ROOM_KINDS[hall.kind] && hall.kind !== 'room' ? hall.kind : null;
  const styles = HALL_STYLES[building] || HALL_STYLES.default;
  const hallStyle = contents?.hall === 'gym' ? 'gym' : contents?.hall === 'waiting_room' ? 'waiting' : ownKind ? `own:${ownKind}` : vary && first?.hallStyle && styles.includes(first.hallStyle) ? styles[(styles.indexOf(first.hallStyle) + vary) % styles.length] : styles[gr.int(0, styles.length - 1)];
  let hallItems = [];
  if (free) {
    stage.piece(`${hallName}の家具`, 'dressing', k => {
      const fr = createRng(hashString(`hall|${gr.int(0, 1e9)}|${hallStyle}`));
      const viaKind = { banquet: 'dining', salon: 'lounge', gallery: 'gallery', lobby: 'locker_room' }[hallStyle] || (ownKind || null);
      if (hallStyle === 'waiting') { for (const z of [hzc - 2, hzc + 2]) if (okHall(hxc, z)) { hallItems.push([hxc, z, 2.6]); k.at(hxc, 0, z, 0, kk => { kk.solid([0, 0.25, 0], [Math.min(5, hx1 - hx0 - 3), 0.5, 0.6], theme.accent[1] || theme.accent[0]); kk.box([0, 0.7, -0.28], [Math.min(5, hx1 - hx0 - 3), 0.5, 0.1], shade(theme.accent[1] || theme.accent[0], 0.85)); }); } }
      else if (viaKind) {
        const res = furnishRoom({ room: hall, doors: hallDoors, cellBox, rng: fr, kind: viaKind, full: true, start: null, keepOut: [], mark: ROOM_KINDS[viaKind]?.mark || null });
        for (const o of res.items) { k.at(o.x, 0, o.z, o.ry, kk => furnishItem(kk, o, theme, rng)); hallItems.push([o.x, o.z, 1.3]); }
      } else if (hallStyle === 'ballroom') {
        // an empty floor: a medallion of rings and an inlaid border, plants in the corners
        const c = fr.pick([theme.accent[0], theme.accent[1] || theme.accent[0], shade(theme.wood, 1.15), theme.trim]);
        for (const [r0, w] of [[1.2, 0.14], [2.2, 0.1], [3.0, 0.16]]) if (Math.min(hx1 - hx0, hz1 - hz0) / 2 > r0 + 1) k.part('torus', [hxc, 0.04, hzc], [r0 * 2, r0 * 2, w], c, { rx: Math.PI / 2, seg: 32 });
        const bw = hx1 - hx0 - 2.4, bd = hz1 - hz0 - 2.4;
        for (const sgn of [-1, 1]) { k.box([hxc, 0.03, hzc + sgn * bd / 2], [bw, 0.02, 0.16], c).pat = 0; k.box([hxc + sgn * bw / 2, 0.03, hzc], [0.16, 0.02, bd], c).pat = 0; }
        for (const [x, z] of [[hx0 + 1.4, hz0 + 1.4], [hx1 - 1.4, hz0 + 1.4], [hx0 + 1.4, hz1 - 1.4], [hx1 - 1.4, hz1 - 1.4]]) if (hallDoors.every(([dx, dz]) => Math.hypot(dx - x, dz - z) > 2.6)) { k.at(x, 0, z, 0, kk => planter(kk, theme, rng, 1.0, 1.0)); hallItems.push([x, z, 1.2]); }
      } else if (hallStyle === 'court') {
        // a castle's court: a carpet down the long way, pillars both sides of it
        const along = hx1 - hx0 >= hz1 - hz0, L = along ? hx1 - hx0 - 1.6 : hz1 - hz0 - 1.6;
        const rug = k.box([hxc, 0.03, hzc], along ? [L, 0.02, 2.2] : [2.2, 0.02, L], fr.pick(['#8a2a2a', '#2e3e6a', theme.accent[0]])); rug.pat = 0;
        for (let t = -L / 2 + 2; t <= L / 2 - 2 + 0.01; t += 4) for (const sgn of [-1, 1]) { const [x, z] = along ? [hxc + t, hzc + sgn * 2.6] : [hxc + sgn * 2.6, hzc + t]; if (okHall(x, z, 2.2)) { k.solid([x, WH / 2, z], [0.7, WH, 0.7], shade(wallCol, 0.95)); hallItems.push([x, z, 1.0]); } }
      }
      const n = Math.max(1, Math.round(hall.cells.length / 4));
      const cells = [...hall.cells].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      for (let i = 0; i < n; i++) { const [c, r] = n === 1 ? hc : cells[Math.floor((i + 0.5) * cells.length / n)]; light(k, icx(c) + 2, 0, icz(r) + 2, 1.4, under0); }
    }, { label: `${hallName}の家具`, ...storey0 });
  } else stage.piece(`${hallName}の遮蔽物`, 'cover', k => {
    objective(k, theme, hxc, 0, hzc, theme.glow, Math.min(2.2, (Math.min(hx1 - hx0, hz1 - hz0) - 2) / 2));
    const w = hx1 - hx0, d = hz1 - hz0;
    if (w >= 12 && d >= 12) for (const [x, z] of [[hxc - 4.5, hz0 + 3.5], [hxc + 4.5, hz0 + 3.5], [hxc - 4.5, hz1 - 3.5], [hxc + 4.5, hz1 - 3.5]]) if (okHall(x, z)) k.solid([x, WH / 2, z], [1.0, WH, 1.0], shade(wallCol, 0.9));
    for (const [x, z, ry] of [[hxc - 3, hzc, Math.PI / 2], [hxc + 3, hzc, Math.PI / 2], [hxc, hz0 + 2.4, 0], [hxc, hz1 - 2.4, 0]]) if (okHall(x, z)) k.at(x, 0, z, ry, kk => lowWall(kk, theme, 2.4));
    for (const [x, z] of [[hxc - 6, hzc - 4], [hxc + 6, hzc + 4]]) if (okHall(x, z)) k.at(x, 0, z, 0, kk => crate(kk, theme, rng, 1.1));
    if(INDOOR_ROOMS[ownKind]) {
      // Keep the fight's centre, cover and all doorway approaches clear. The
      // hall still has its own equipment (screen, stage, radar, bowling pins…).
      const keepOut=[[hxc,hzc,3],...[[hxc-3,hzc],[hxc+3,hzc],[hxc,hz0+2.4],[hxc,hz1-2.4],[hxc-6,hzc-4],[hxc+6,hzc+4]].map(([x,z])=>[x,z,2.3])];
      if(w>=12&&d>=12) for(const [x,z] of [[hxc-4.5,hz0+3.5],[hxc+4.5,hz0+3.5],[hxc-4.5,hz1-3.5],[hxc+4.5,hz1-3.5]])keepOut.push([x,z,1.6]);
      const fr=createRng(hashString(`fps-hall|${gr.int(0,1e9)}|${ownKind}`));
      const res=furnishRoom({room:hall,doors:hallDoors,cellBox,rng:fr,kind:ownKind,full:false,keepOut,mark:ROOM_KINDS[ownKind].mark});
      for(const o of res.items)k.at(o.x,0,o.z,o.ry,kk=>furnishItem(kk,o,theme,rng));
    }
    const n = Math.max(1, Math.round(hall.cells.length / 4));
    const cells = [...hall.cells].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    for (let i = 0; i < n; i++) { const [c, r] = n === 1 ? hc : cells[Math.floor((i + 0.5) * cells.length / n)]; light(k, icx(c) + 2, 0, icz(r) + 2, 1.4, under0); }
    k.marker('goal', [hxc, 0, hzc], hallName);
  }, { label: `${hallName}の遮蔽物` });

  // (2026-12-04, docs chapter 61 stage 2) the upper floors: a slab over the floor below, walls and windows, room floors,
  // furniture by what each room is for, lights (pendants under a floor above; the top floor's as the ground floor's
  // single storey). Their pieces carry diorama.floor = f (the editor's 「1階だけ」 hides them).
  const upperRooms = [];
  const slabC = shade(theme.wall[1] || wallCol, 0.92);
  // (2026-12-09, docs chapter 69) and the floors under the ground (fp.lower, -1 and -2) the same way: no windows; the
  // lowest one stands on the floor of the pit dug under the building (the floor plate below), the others on a slab
  for (const fl of [...(fp.lower || []), ...(fp.upper || [])]) {
    const f = fl.floor, y = f * FLOOR_H, top = f === floorsN - 1 && !inside && !deck, H = top ? WH : FLOOR_H - SLAB;
    const own = (c, r) => (fl.at.has(key(c, r)) ? fl.at.get(key(c, r)) : -1);
    const solid = i => i >= 0;
    const dset = new Set(fl.doors.map(d => `${d.c},${d.r},${d.dir}`));
    const runsF = runsOf(own, solid, (c, r, dir) => dset.has(`${c},${r},${dir}`));
    const dc = fl.rooms.map(() => []);
    for (const d of fl.doors) {
      const p = d.dir === 'e' ? [icx(d.c + 1), icz(d.r) + IG / 2] : [icx(d.c) + IG / 2, icz(d.r + 1)];
      const a = own(d.c, d.r), b = d.dir === 'e' ? own(d.c + 1, d.r) : own(d.c, d.r + 1);
      if (a >= 0) dc[a].push(p);
      if (b >= 0) dc[b].push(p);
    }
    const label = floorName(f);
    if (f > -lowN) stage.piece(`${label}の床板`, inside ? 'landmark' : 'building', k => {
      for (const m of fl.rooms) if (m.role !== 'stairs') for (const [c, r] of m.cells) k.floor([icx(c) + IG / 2, y - SLAB / 2, icz(r) + IG / 2], [IG, SLAB, IG], slabC);
    }, { label: `${label}の床板`, floor: f });
    fl.rooms.forEach((m, i) => {
      m.index = i;
      m.roomKind = m.kind === 'corridor' ? 'corridor' : ROOM_KINDS[m.kind] ? m.kind : null;
      const name = `${label}の${m.name}`;
      upperRooms.push({ m, f, y, name, doors: dc[i] });
      stage.piece(name, inside ? 'landmark' : 'building', k => {
        shell(k, m, runsF, own, solid, y, H, f < 0, (c, r, dir) => dset.has(`${c},${r},${dir}`));
        if (m.roomKind && m.roomKind !== 'room' && m.roomKind !== 'corridor') k.tags?.add(m.roomKind);
        if (m.role === 'corridor') k.tags?.add('corridor');
        if (f < 0) k.tags?.add('basement');
      }, { label: name, floor: f });
      if (m.role === 'stairs') return;
      // the room's floor colour, its own piece as on the ground floor (inset only where it meets another room)
      const col = m.roomKind && ROOM_FLOORS[m.roomKind] ? ROOM_FLOORS[m.roomKind] : pal ? pal.floor : inside ? (m.role === 'corridor' ? '#b4ab9c' : '#a89a86') : null;
      if (col) stage.piece(`${name}の床`, 'dressing', k => {
        const mine = new Set(m.cells.map(([x, z]) => key(x, z)));
        for (const [cx, cz] of m.cells) {
          const w = mine.has(key(cx - 1, cz)) ? 0 : 0.25, e = mine.has(key(cx + 1, cz)) ? 0 : 0.25, n = mine.has(key(cx, cz - 1)) ? 0 : 0.25, so = mine.has(key(cx, cz + 1)) ? 0 : 0.25;
          const x0 = icx(cx) + w, x1 = icx(cx + 1) - e, z0 = icz(cz) + n, z1 = icz(cz + 1) - so;
          k.box([(x0 + x1) / 2, y + 0.012, (z0 + z1) / 2], [x1 - x0, 0.02, z1 - z0], col).pat = 0;
        }
      }, { label: `${name}の床`, floor: f });
      stage.piece(`${name}の家具`, 'dressing', k => {
        if (m.role === 'room') {
          const fr = createRng(hashString(`furnish|${gr.int(0, 1e9)}|${name}`));
          const kind = m.roomKind && m.roomKind !== 'room' ? m.roomKind : 'room';
          const res = furnishRoom({ room: m, doors: dc[i], cellBox, rng: fr, kind, full: true, start: null, keepOut: [], mark: ROOM_KINDS[m.roomKind]?.mark || null, outside: windowEdge(own, solid, (c, r, dir) => dset.has(`${c},${r},${dir}`), f < 0) });
          for (const o of res.items) k.at(o.x, y, o.z, o.ry, kk => furnishItem(kk, o, theme, rng));
        }
        const cells = [...m.cells].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
        const n = Math.max(1, Math.round(cells.length / 3));
        for (let j = 0; j < n; j++) { const [c, r] = n === 1 ? middleCell(m) : cells[Math.floor((j + 0.5) * cells.length / n)]; light(k, icx(c) + 2, y, icz(r) + 2, 0.9, !top); }
      }, { label: `${name}の家具`, floor: f });
    });
  }
  // (2026-12-09, docs chapter 69) over a basement the ground floor stands on a slab too (the pit is under it)
  // (only over the cellar's cells: the rest of the ground floor stands on the floor plate)
  if (lowN) stage.piece('1階の床板', 'building', k => {
    // The basement may cover only part of a room. Its excavation touches the
    // neighbouring terrain cells too: cover the complete ground floor, keeping
    // only the actual stairwell open, rather than copying the basement outline.
    for (const m of rooms) if (m.role !== 'stairs' && m.role !== 'garden') for (const [c, r] of m.cells) k.floor([icx(c) + IG / 2, -SLAB / 2, icz(r) + IG / 2], [IG, SLAB, IG], slabC);
  }, { label: '1階の床板', floor: 0 });
  // (2026-12-09, docs chapter 69) the roof deck (屋上): a slab over every cell of the top floor but the stairs' well, a
  // parapet 1.1 m high round its outer edge, a few benches and planters (a tower: a telescope at the lookout's edge).
  // Its pieces carry floor = floorsN and deck (the editor's 「見る階」 names it 屋上)
  const deckY = floorsN * FLOOR_H;
  let deckSpot = null;
  if (deck) {
    const stairCells = new Set((fp.stairs || []).flatMap(st => [st.near, st.far].map(([c, r]) => key(c, r))));
    const roofCells = rooms.filter(m => m.role !== 'garden').flatMap(m => m.cells).filter(([c, r]) => !stairCells.has(key(c, r)));
    const roofSet = new Set(roofCells.map(([c, r]) => key(c, r)));
    // the deck's point: the roof cell farthest from the stairs (the walk's goal of a tower)
    const st0 = fp.stairs[0].near;
    const far = [...roofCells].sort((p, q) => Math.hypot(q[0] - st0[0], q[1] - st0[1]) - Math.hypot(p[0] - st0[0], p[1] - st0[1]))[0];
    deckSpot = [icx(far[0]) + IG / 2, deckY, icz(far[1]) + IG / 2];
    stage.piece('屋上', inside ? 'landmark' : 'building', k => {
      for (const [c, r] of roofCells) k.floor([icx(c) + IG / 2, deckY - SLAB / 2, icz(r) + IG / 2], [IG, SLAB, IG], slabC);
      for (const [c, r] of roofCells) for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = key(c + dc, r + dr);
        if (roofSet.has(nk) || stairCells.has(nk)) continue;
        const x = icx(c) + IG / 2 + dc * (IG / 2 - 0.15), z = icz(r) + IG / 2 + dr * (IG / 2 - 0.15);
        k.solid([x, deckY + 0.55, z], dc ? [0.3, 1.1, IG + 0.02] : [IG + 0.02, 1.1, 0.3], shade(wallCol, 0.9), wallO);
        if (towerLook) {
          // (chapter 72) crenels on the parapet (merlons 0.6 m high, looks only) and a band of stone under the roof's edge
          for (const u of [-1.4, 0, 1.4]) k.box([x + (dc ? 0 : u), deckY + 1.4, z + (dc ? u : 0)], dc ? [0.36, 0.6, 0.8] : [0.8, 0.6, 0.36], shade(wallCol, 0.9), wallO);
          const ox = x + dc * 0.3, oz = z + dr * 0.3;
          k.box([ox, deckY - 0.35, oz], dc ? [0.3, 0.5, IG + 0.6] : [IG + 0.6, 0.5, 0.3], shade(wallCol, 0.82), { tx: 'trim' });
        } else k.box([x, deckY + 1.14, z], dc ? [0.42, 0.08, IG + 0.06] : [IG + 0.06, 0.08, 0.42], theme.trim);
      }
      k.tags?.add('roof_deck');
      if (towerLook) k.tags?.add('tower');
    }, { label: '屋上', floor: floorsN, deck: true });
    stage.piece('屋上の物', 'dressing', k => {
      const drng = createRng(hashString(`deck|${gr.int(0, 1e9)}|${vary}`));
      const spots = drng.shuffle(roofCells.filter(([c, r]) => key(c, r) !== key(...far))).slice(0, Math.min(3, Math.floor(roofCells.length / 3)));
      spots.forEach(([c, r], i) => k.at(icx(c) + IG / 2, deckY, icz(r) + IG / 2, drng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]), kk => (i % 2 ? planter(kk, theme, rng, 1.4, 0.9) : bench(kk, theme))));
      if (building === 'tower' || building === 'lighthouse') k.at(deckSpot[0], deckY, deckSpot[2], 0, kk => {
        kk.cyl([0, 0.55, 0], [0.08, 1.1, 0.08], '#3a3a3a');
        kk.cyl([0, 1.2, 0.15], [0.16, 0.7, 0.16], '#2c3e50', { rx: Math.PI / 2.6 });
      });
    }, { label: '屋上の物', floor: floorsN, deck: true });
  }
  // the stairs (a switchback in a room one cell wide and two deep): from the corridor's side of the room (u = 0, the
  // inside of its wall) a landing 1.4 m deep, a flight up the right side to a half landing at the far end, a flight back
  // up the left side to the next floor's landing; a wall between the two flights. The ground floor's flights are
  // solid down to the ground (nothing to walk under); higher flights are 0.3 m thick steps. On the top floor a rail
  // round the open well.
  const RISE = FLOOR_H / 2, STEPS = 7, U0 = 1.4, U1 = 6.0, RUN = (U1 - U0) / STEPS;
  // (2026-12-09, docs chapter 69) from the lowest floor under the ground (its flights solid down to the pit's floor) up
  // to the roof deck (its rails round the well, as the top floor's before)
  const topLevel = deck ? floorsN : floorsN - 1;
  for (const [si, st] of (multi ? fp.stairs || [] : []).entries()) {
    // (only the first stairs go down to the cellar)
    const bottom = si === 0 ? -lowN : 0;
    const [nc, nr] = st.near, d = st.dir, pv = [-d[1], d[0]];
    const ox = icx(nc) + IG / 2 - d[0] * (IG / 2 - WT / 2), oz = icz(nr) + IG / 2 - d[1] * (IG / 2 - WT / 2);
    const W = (u, v) => [ox + d[0] * u + pv[0] * v, oz + d[1] * u + pv[1] * v];
    const box = (k, u, v, yc, lu, lv, h, c, fn = 'floor') => { const [x, z] = W(u, v); k[fn]([x, yc, z], d[0] ? [lu, h, lv] : [lv, h, lu], c); };
    const stepC = shade(theme.wood, 1.05), wallS = shade(wallCol, 0.92);
    for (let f = bottom; f <= topLevel; f++) {
      const y = f * FLOOR_H, top = f === topLevel, low = f === bottom;
      stage.piece(`${floorName(f)}の${st.name}の段`, inside ? 'landmark' : 'building', k => {
        if (!low) box(k, (U0 - 0.2) / 2, 0, y - SLAB / 2, U0 + 0.2, IG, SLAB, slabC);
        if (!top) {
          for (let i = 0; i < STEPS; i++) {
            const t = y + RISE * (i + 1) / STEPS, h = low ? t - y : 0.3;
            box(k, U0 + RUN * (i + 0.5), 1.0, t - h / 2, RUN + 0.02, 1.6, h, i % 2 ? stepC : shade(stepC, 0.94));
            const t2 = y + RISE + RISE * (i + 1) / STEPS, h2 = low ? t2 - y : 0.3;
            box(k, U1 - RUN * (i + 0.5), -1.0, t2 - h2 / 2, RUN + 0.02, 1.6, h2, i % 2 ? stepC : shade(stepC, 0.94));
          }
          const hl = low ? RISE : 0.3;
          box(k, (U1 + IG * 2 - WT) / 2, 0, y + RISE - hl / 2, IG * 2 - WT - U1 + 0.02, IG - WT, hl, stepC);
          // the wall between the flights, one storey high
          box(k, (U0 + U1) / 2, 0, y + FLOOR_H / 2, U1 - U0, 0.3, FLOOR_H, wallS, 'solid');
        } else {
          // the top floor: rails round the well (across the up side's mouth and along the wall between the flights)
          box(k, U0, 1.0, y + 0.5, 0.12, 1.6, 1.0, theme.trim, 'solid');
          box(k, (U0 + U1) / 2, 0, y + 0.5, U1 - U0, 0.12, 1.0, theme.trim, 'solid');
          // (the roof deck: the stairs room has no walls up here, so rails along its two long sides past the landing and
          // across its far end)
          if (deck && f === floorsN) {
            for (const v of [IG / 2 - WT / 2, -(IG / 2 - WT / 2)]) box(k, (U0 + IG * 2 - WT) / 2, v, y + 0.55, IG * 2 - WT - U0, 0.12, 1.1, theme.trim, 'solid');
            box(k, IG * 2 - WT, 0, y + 0.55, 0.12, IG - WT, 1.1, theme.trim, 'solid');
          }
        }
        k.tags?.add('stairs');
      }, { label: `${floorName(f)}の${st.name}`, floor: f });
    }
  }
  // hiding asked for: a tall screen in each nook planned above (hideNooksOf)
  let hideNooks = 0;
  const hidePoints = [];
  if (play.includes('hide')) {
    const hrng = createRng(hashString(`indoor|hide|${vary}|${rooms.length}`));
    stage.piece('隠れ場所（ついたてと物陰）', free ? 'dressing' : 'cover', k => {
      for (const nk of nooks) {
        const { cx0, cz0, sx, sz } = nk;
        const len = 1.9, zS = cz0 + sz * 1.45, xS = cx0 + sx * (0.25 + len / 2);
        k.solid([xS, 1.15, zS], [len, 2.3, 0.16], hrng.pick([shade(theme.wood, 0.75), theme.accent[0], shade(wallCol, 0.7)]));
        k.box([xS, 2.32, zS], [len + 0.1, 0.06, 0.22], theme.trim);
        k.box([cx0 + sx * 1.0, 0.025, cz0 + sz * 0.72], [1.8, 0.03, 1.2], theme.accent[1] || theme.accent[0]);
        k.box([xS, 2.4, zS], [len + 0.2, 0.1, 0.5], theme.accent[0]);
        hidePoints.push([cx0 + sx * 1.0, 0, cz0 + sz * 0.75]);
        hideNooks++;
      }
      k.tags?.add('hiding_spot');
    }, { label: '隠れ場所（ついたてと物陰）' });
  }
  // outside the building (not reachable: no outer doors). (2026-12-04, docs chapter 61 stage 4) by the building and the
  // seed: two or three kinds of things the building has outside (a school's flower beds, cherry trees, benches, a flag,
  // a bicycle rack; a hospital's benches, lamps, a car; a house's hedges, lamps, a fountain …) along its front, its
  // back, its sides, at its corners or all round, every 3.5 to 6 m
  const bx0 = icx(o.c0), bx1 = icx(o.c0 + o.cols), bz0 = icz(o.r0), bz1 = icz(o.r0 + o.rows);
  if (!inside) {
    const OUTSIDE = { school: ['planter', 'sakura', 'bench', 'flag', 'bikes'], hospital: ['bench', 'planter', 'lamp', 'car', 'tree'], house: ['hedge', 'lamp', 'fountain', 'tree', 'planter'], castle: ['banner', 'brazier', 'statue', 'tree'], inn: ['lantern', 'maple', 'bench', 'planter'], office: ['bench', 'lamp', 'car', 'planter', 'tree'] };
    const orng = createRng(hashString(`outside|${gr.int(0, 1e9)}|${vary}`));
    const kinds = orng.shuffle(OUTSIDE[building] || ['planter', 'tree', 'bench', 'lamp']).slice(0, orng.int(2, 3));
    const where = orng.pick(['front', 'back', 'sides', 'corners', 'ring']);
    const step = orng.range(3.5, 6), m = 2.6;
    const spots = [];
    const run = (x0, z0, x1, z1, ry) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.floor(L / step)); for (let i = 0; i <= n; i++) spots.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, ry]); };
    if (where === 'front' || where === 'ring') run(bx0 + 1, bz1 + m, bx1 - 1, bz1 + m, 0);
    if (where === 'back') run(bx0 + 1, bz0 - m, bx1 - 1, bz0 - m, Math.PI);
    if (where === 'sides' || where === 'ring') { run(bx0 - m, bz0 + 1, bx0 - m, bz1 - 1, Math.PI / 2); run(bx1 + m, bz0 + 1, bx1 + m, bz1 - 1, -Math.PI / 2); }
    if (where === 'corners') for (const [x, z] of [[bx0 - m, bz0 - m], [bx1 + m, bz0 - m], [bx0 - m, bz1 + m], [bx1 + m, bz1 + m]]) spots.push([x, z, 0]);
    const leaf = shade(theme.foliage?.[0] || '#4f7a3a', 0.85);
    const draw = (kk, kind) => {
      if (kind === 'planter') planter(kk, theme, rng, 2.0, 1.0);
      else if (kind === 'tree' || kind === 'sakura' || kind === 'maple') tree(kk, theme, rng, kind === 'tree' ? theme.tree : kind, 0.8);
      else if (kind === 'bench') bench(kk, theme);
      else if (kind === 'lamp') lamp(kk, theme);
      else if (kind === 'brazier') lamp(kk, theme, 'brazier');
      else if (kind === 'lantern') stoneLantern(kk, theme);
      else if (kind === 'hedge') kk.solid([0, 0.6, 0], [3.0, 1.2, 0.8], leaf, { m: 'leaf' });
      else if (kind === 'fountain') statueFountain(kk, theme);
      else if (kind === 'car') parkedCar(kk, theme, rng);
      else if (kind === 'banner') banner(kk, theme.accent[0], 2.6);
      else if (kind === 'flag') { kk.cyl([0, 2.6, 0], [0.1, 5.2, 0.1], '#d8d8d8'); kk.box([0.6, 4.7, 0], [1.1, 0.7, 0.04], theme.accent[0]); }
      else if (kind === 'statue') { kk.solid([0, 0.5, 0], [1.0, 1.0, 1.0], shade(wallCol, 0.9)); kk.cyl([0, 1.6, 0], [0.5, 1.2, 0.5], '#b8b0a2', { seg: 8 }); kk.part('sphere', [0, 2.4, 0], [0.45, 0.45, 0.45], '#b8b0a2'); }
      else if (kind === 'bikes') { for (let i = -1; i <= 1; i++) { kk.part('torus', [i * 0.7, 0.35, -0.5], [0.7, 0.7, 0.05], '#2a2a2a', { ry: Math.PI / 2, seg: 12 }); kk.part('torus', [i * 0.7, 0.35, 0.5], [0.7, 0.7, 0.05], '#2a2a2a', { ry: Math.PI / 2, seg: 12 }); kk.box([i * 0.7, 0.6, 0], [0.05, 0.05, 1.0], theme.accent[0]); } kk.collider([0, 0.5, 0], [2.4, 1.0, 1.4], false); }
    };
    // (the big ones, a fountain and a car, only every other spot; nothing off the floor plate)
    stage.piece('建物のまわり', 'dressing', k => {
      spots.forEach(([x, z, ry], i) => {
        if (Math.abs(x) > halfOut[0] - 1.5 || Math.abs(z) > halfOut[1] - 1.5) return;
        let kind = kinds[i % kinds.length];
        if ((kind === 'fountain' || kind === 'car') && i % 2) kind = kinds.find(q => q !== 'fountain' && q !== 'car') || 'planter';
        k.at(x, 0, z, ry, kk => draw(kk, kind));
      });
      for (const kd of kinds) k.tags?.add(kd === 'sakura' || kd === 'maple' ? kd : kd === 'planter' ? 'flowerbed' : kd);
    }, { label: '建物のまわり' });
    // (2026-12-08, docs chapter 65) the grounds of the kind: a car park or a school yard in front of the building
    const front0 = bz1 + 1.2, front1 = Math.min(halfOut[1] - 1.2, bz1 + (look?.margin || 5) - 0.5);
    if (look?.grounds === 'parking' && front1 - front0 >= 5) stage.piece('駐車場', 'dressing', k => {
      const prng = createRng(hashString(`parking|${gr.int(0, 1e9)}|${vary}`));
      const x0 = Math.max(bx0, -halfOut[0] + 3), x1 = Math.min(bx1, halfOut[0] - 3), len = Math.min(5, front1 - front0 - 0.4);
      for (let x = x0; x <= x1 + 0.01; x += 2.8) k.box([x, 0.012, front0 + len / 2], [0.12, 0.02, len], '#f2f2ee', { shadow: false });
      k.box([(x0 + x1) / 2, 0.012, front0 + len + 0.06], [x1 - x0, 0.02, 0.12], '#f2f2ee', { shadow: false });
      for (let x = x0 + 1.4, i = 0; x < x1; x += 2.8, i++) if (prng.chance(0.45)) k.at(x, 0, front0 + len / 2, prng.chance(0.5) ? 0 : Math.PI, kk => parkedCar(kk, theme, prng));
      k.tags?.add('car');
    }, { label: '駐車場' });
    if (look?.grounds === 'schoolyard' && front1 - front0 >= 5) stage.piece('校庭', 'dressing', k => {
      const zc = (front0 + front1) / 2, gx = Math.min(halfOut[0] - 3, Math.max(bx1 - bx0, 16) / 2);
      for (const s of [-1, 1]) {
        // a goal at each end of the yard, facing the middle
        k.at(s * gx, 0, zc, s > 0 ? -Math.PI / 2 : Math.PI / 2, kk => {
          for (const sx of [-1, 1]) kk.solid([sx * 1.5, 0.9, 0], [0.1, 1.8, 0.1], '#f4f4f4');
          kk.box([0, 1.8, 0], [3.1, 0.1, 0.1], '#f4f4f4');
        });
      }
      k.box([0, 0.012, zc], [0.12, 0.02, front1 - front0 - 1], '#f4f1e6', { shadow: false });
      k.tags?.add('schoolyard');
    }, { label: '校庭' });
  }

  // the start: the free walk in the entrance, facing its door into the house; the FPS at the spawns
  const spawnW = rooms.find(m => m.role === 'spawn' && (m.name.startsWith('西') || !rooms.some(q => q.role === 'spawn' && q !== m && centreOf(q)[0] < centreOf(m)[0])));
  const spawnE = rooms.find(m => m.role === 'spawn' && m !== spawnW);
  const startLook = startDoor ? [startDoor[0] + (startDoor[0] - startAt[0]) * 2, 0, startDoor[1] + (startDoor[1] - startAt[2]) * 2] : null;
  const sW = spawnW ? cellMid(middleCell(spawnW)) : ec;
  // (a mirrored plan: the east spawn is the west one's mirror image, so both walks are the same)
  const sE = spawnE ? (fp.symmetric ? [2 * icx(o.c0 + o.cols / 2) - sW[0], 0, sW[2]] : cellMid(middleCell(spawnE))) : ec;
  if (fps) {
    spawnPiece(stage, '西チームの出撃地点', [sW[0] + (sW[0] < 0 ? 1 : -1), 0, sW[2]], theme.teamA, true);
    spawnPiece(stage, '東チームの出撃地点', [sE[0] + (sE[0] < 0 ? 1 : -1), 0, sE[2]], theme.teamB, false);
  }
  // the plan as text: one character per 4 m cell (rooms by letter, the hall H, spawns a / d, gardens G, yards g)
  const grid = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    let row = '';
    for (let c = 0; c < GRID_COLS; c++) { const i = ownerAt(c, r); const m = rooms[i]; row += !m ? (notch.some(([x, z]) => x === c && z === r) ? 'g' : '.') : m.role === 'hall' ? 'H' : m.role === 'garden' ? 'G' : m.role === 'spawn' ? (m === spawnW ? 'a' : 'd') : m.role === 'corridor' ? '=' : String.fromCharCode(97 + 3 + (i % 22)); }
    grid.push(row);
  }
  const roomKinds = [...new Set(rooms.filter(m => m.role === 'room').map(m => m.name.replace(/^(西|東)の/, '').replace(/[0-9]+$/, '')))];
  const shapeName = { rect: '四角', L: 'L字', U: 'コの字', T: 'T字', court: '中庭を囲む', line1: '片側に部屋が並ぶ廊下', line2: '両側に部屋が並ぶ廊下' }[fp.shape] || fp.shape;
  const variant = { graph: fp.from, building, hallStyle: free ? hallStyle : null, shape: fp.shape, symmetric: fp.symmetric, fairnessMirror, rooms: rooms.length, doors: fp.doors.length, loops: fp.loops, rules: fp.rules.join(','), missing: fp.missing.length, try: fp.attempt };
  // (2026-12-04, docs chapter 61 stage 0) also each room's 4 m cells in metres and the two rooms of each door: data for
  // the likeness yardstick (src/diorama/buildingMeasure.js), nothing on the stage changes
  const graphOut = { building, floors: floorsN, rooms: rooms.map(m => ({ name: m.name, kind: m.kind, role: m.role, cells: m.cells.length, floor: 0, rects: m.cells.map(([c, r]) => [icx(c), icz(r), icx(c + 1), icz(r + 1)]) })), links: fp.doors.length,
    doorPairs: fp.doors.map(d => [ownerAt(d.c, d.r), d.dir === 'e' ? ownerAt(d.c + 1, d.r) : ownerAt(d.c, d.r + 1)]),
    floorHeight: FLOOR_H, doors: fp.doors.map(d => [icx(d.dir === 'e' ? d.c + 1 : d.c) + (d.dir === 'e' ? 0 : IG / 2), icz(d.dir === 's' ? d.r + 1 : d.r) + (d.dir === 's' ? 0 : IG / 2)]) };
  // (stage 2) the upper floors in the same data: their rooms after the ground floor's, their doors, and a link from each
  // stairs room to the one above
  for (const fl of [...(fp.lower || []), ...(fp.upper || [])]) {
    const base = graphOut.rooms.length;
    fl.rooms.forEach(m => graphOut.rooms.push({ name: `${floorName(fl.floor)}の${m.name}`, kind: m.kind, role: m.role, cells: m.cells.length, floor: fl.floor, rects: m.cells.map(([c, r]) => [icx(c), icz(r), icx(c + 1), icz(r + 1)]) }));
    const own = (c, r) => (fl.at.has(key(c, r)) ? fl.at.get(key(c, r)) : -1);
    for (const d of fl.doors) { const a = own(d.c, d.r), b = d.dir === 'e' ? own(d.c + 1, d.r) : own(d.c, d.r + 1); if (a >= 0 && b >= 0) graphOut.doorPairs.push([base + a, base + b]); }
  }
  {
    const stairsAt = graphOut.rooms.map((m, i) => [m, i]).filter(([m]) => m.role === 'stairs');
    for (const [m, i] of stairsAt) { const up = stairsAt.find(([o]) => o.floor === (m.floor || 0) + 1 && o.rects[0].join() === m.rects[0].join()); if (up) graphOut.doorPairs.push([i, up[1]]); }
  }
  // rooms not reached from the start (the walk's own search; a room's middle cell)
  const reachAll = (search, atNode, from) => {
    const s = search(atNode(from));
    return rooms.filter(m => m.role !== 'garden' && !s.reached(atNode(roomSpot(m))));
  };
  const story = `${BUILDINGS[building]?.name || '建物'}の中：${rooms.filter(m => m.role !== 'garden').length}の部屋（${roomKinds.slice(0, 5).join('・')}${roomKinds.length > 5 ? 'など' : ''}）が扉でつながる${shapeName}の建物（天井を外した見取り図）。` +
    (floorsN > 1 || inside ? `${floorsN}階建てで、階段（${(fp.stairs || []).length}か所）で上の階へ上がれます。` : '') +
    (lowN ? `地下${lowN === 2 ? '2階まで' : '1階'}があり、同じ階段で降りられます（${(fp.lower || []).flatMap(fl => fl.rooms.filter(m => m.role === 'room').map(m => m.name.replace(/[0-9]+$/, ''))).filter((x, i, a) => a.indexOf(x) === i).slice(0, 4).join('・')}）。` : '') +
    (deck ? `いちばん上の階段から屋上へ出られます。` : '') + (fp.symmetric ? '左右は鏡写しです。' : '') + (fp.loops ? `部屋をぐるりと回れる近道が${fp.loops}か所あります。` : '');
  // a room's point (its name on the overview, the checks' target): 1.1 m inside its first door, a spot the furniture
  // always keeps clear (furnishRooms.js keeps the doors' fronts), not its middle, where a table may stand
  function roomSpot(m) {
    const d = doorCentres[m.index][0];
    if (!d) return cellMid(middleCell(m));
    const own = m.cells.find(([c, r]) => d[0] >= icx(c) - 0.01 && d[0] <= icx(c + 1) + 0.01 && d[1] >= icz(r) - 0.01 && d[1] <= icz(r + 1) + 0.01);
    if (!own) return cellMid(middleCell(m));
    const [cx, , cz] = cellMid(own), dx = cx - d[0], dz = cz - d[1], n = Math.hypot(dx, dz) || 1;
    return [d[0] + dx / n * 1.1, 0, d[1] + dz / n * 1.1];
  }
  // (the stairs are not a room to visit: the floors above are, up them)
  // the hall's point: the free walk a clear spot nearest its middle (2 m from its doors, clear of its furniture), the FPS
  // its middle (the objective)
  const hallPoint = (() => {
    if (!free) return [hxc, 0, hzc];
    let best = null;
    for (const [c, r] of hall.cells) for (const [fx, fz] of [[0.5, 0.5], [0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const x = icx(c) + fx * IG, z = icz(r) + fz * IG;
      if (hallItems.some(([ix, iz, rr]) => Math.hypot(ix - x, iz - z) < rr) || hallDoors.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < 2.4)) continue;
      const d = Math.hypot(x - hxc, z - hzc);
      if (!best || d < best[3]) best = [x, 0, z, d];
    }
    return best ? best.slice(0, 3) : [hxc, 0, hzc];
  })();
  const districts = rooms.filter(m => m.role !== 'garden' && m.role !== 'stairs').map(m => ({ id: `room${m.index}`, name: m.name, p: m === hall ? hallPoint : m.role === 'spawn' ? cellMid(middleCell(m)) : roomSpot(m) }));
  // (stage 2) the upper floors' rooms: 1.1 m inside their first door, on their floor
  const upperSpot = u => { const d = u.doors[0]; const own = u.m.cells.find(([c, r]) => d && d[0] >= icx(c) - 0.01 && d[0] <= icx(c + 1) + 0.01 && d[1] >= icz(r) - 0.01 && d[1] <= icz(r + 1) + 0.01); if (!d || !own) { const q = cellMid(middleCell(u.m)); return [q[0], u.y, q[2]]; } const [cx, , cz] = cellMid(own), dx = cx - d[0], dz = cz - d[1], n = Math.hypot(dx, dz) || 1; return [d[0] + dx / n * 1.1, u.y, d[1] + dz / n * 1.1]; };
  for (const u of upperRooms) if (u.m.role !== 'stairs') districts.push({ id: `f${u.f}room${u.m.index}`, name: u.name, p: upperSpot(u) });
  // (2026-12-09, docs chapter 69) the roof deck is a place to walk to (a tower's goal)
  if (deckSpot) districts.push({ id: 'roofdeck', name: '屋上', p: deckSpot });
  // (stage 3) a building in its grounds: its rooms (the names on the overview, the checks), every room of every floor
  // walked to from where one comes in (the gate), and its data; the grounds add the rest
  if (inside) return {
    districts, floorGraph: graphOut, variant, story, floors: floorsN,
    // (the goal: 1.1 m inside the hall's first door, always clear: its middle may hold the long table)
    hall: hallIdx >= 0 ? roomSpot(rooms[hallIdx]) : null,
    checkRooms: ({ at: atNode, search }) => {
      const s0 = search(atNode(inside.start));
      const miss = rooms.filter(m => m.role !== 'garden' && !s0.reached(atNode(roomSpot(m)))).map(m => m.name);
      for (const u of upperRooms) if (!s0.reached(atNode(upperSpot(u)))) miss.push(u.name);
      const total = rooms.filter(m => m.role !== 'garden').length + upperRooms.length;
      return { id: 'allRooms', ok: !miss.length, label: '門から入って、全部の階の全部の部屋に歩いて行ける', detail: miss.length ? `行けない部屋：${miss.join('・')}` : `${floorsN}階・${total}部屋` };
    },
  };
  if (free) return {
    map,
    grid: grid.join('\n'),
    anchors: { spawn: startAt, goal: deckSpot && (building === 'tower' || building === 'lighthouse') ? deckSpot : hallPoint, ...(startLook ? { startLook } : {}) },
    minLevels: 1,
    districts,
    // (always listed, so every build has the same checks and a plan whose hall has one way in is built again)
    // (2026-12-04) the closed doorway is boxed on the hall's side of the door (from 0.6 m outside it), so a 4 m corridor
    // past the door stays open: closing the hall's door, not the corridor
    alternatives: hallDoors.map(([x, z], i) => { const [dx, dz] = hallSide(x, z); const cx = x + dx * .4, cz = z + dz * .4; const hx = dx ? .4 : 1.3, hz = dz ? .4 : 1.3; return { name: `${hallName}の入口${i + 1}`, box: [cx - hx, cz - hz, cx + hx, cz + hz], y0: -.1, y1: 1.5 }; }),
    altTargets: [{ id: 'hall', name: hallName, p: hallPoint }],
    altLabel: `${hallName}の入口を1つ閉じても、別の入口から入れる`,
    variant, floorGraph: graphOut,
    ...(hideNooks ? { hideSpots: hideNooks, hidePoints } : {}),
    story,
    customChecks: ({ at: atNode, search }) => {
      const miss = reachAll(search, atNode, startAt);
      // (stage 2) and every room of every upper floor, up the stairs
      const s0 = search(atNode(startAt));
      for (const u of upperRooms) if (!s0.reached(atNode(upperSpot(u)))) miss.push({ name: u.name });
      if (deckSpot && !s0.reached(atNode(deckSpot))) miss.push({ name: '屋上' });
      const total = rooms.filter(m => m.role !== 'garden').length + upperRooms.length + (deckSpot ? 1 : 0);
      return { checks: [{ id: 'allRooms', ok: !miss.length, label: multi ? `入口から全部の階${lowN ? '（地下も）' : ''}の全部の部屋${deckSpot ? 'と屋上' : ''}に歩いて行ける` : '入口から全部の部屋に歩いて行ける', detail: miss.length ? `行けない部屋：${miss.map(m => m.name).join('・')}` : `${multi ? (lowN ? `地下${lowN}階〜` : '') + floorsN + '階・' : ''}${total}部屋` }], metrics: { rooms: rooms.length + upperRooms.length, loops: fp.loops, floors: floorsN, ...(lowN ? { basement: lowN } : {}), ...(deckSpot ? { roofDeck: true } : {}) } };
    },
  };
  return {
    map,
    grid: grid.join('\n'),
    anchors: { spawn: [sW[0], 0, sW[2]], goal: [hxc, 0, hzc], defender: [sE[0], 0, sE[2]] },
    minLevels: 1,
    districts,
    alternatives: hallDoors.map(([x, z], i) => ({ name: `ホールの入口${i + 1}`, box: [x - 1.6, z - 1.6, x + 1.6, z + 1.6] })),
    altTargets: [{ id: 'hall', name: hallName, p: [hxc, 0, hzc] }],
    altLabel: 'ホールの入口を1つ閉じても、別の入口から入れる',
    tactical: { type: 'indoor', typeName: '屋内中心（部屋と廊下）', teams: TEAMS, rooms: rooms.length, hallDoors: hallDoors.length },
    ...(hideNooks ? { hideSpots: hideNooks, hidePoints } : {}),
    variant, floorGraph: graphOut,
    story: `屋内中心：${story} 西と東の出撃室から、${hallName}を取り合います。入口は${hallDoors.length}か所。` + (fp.symmetric ? '' : '左右は同じ形ではありませんが、両チームからの距離はそろえてあります。'),
    customChecks: ({ path, at: atNode, search }) => {
      const a = path(atNode(sW), atNode([hxc, 0, hzc])), b = path(atNode(sE), atNode([hxc, 0, hzc]));
      const balance = a && b ? +(Math.min(a, b) / Math.max(a, b)).toFixed(2) : 0;
      const miss = reachAll(search, atNode, sW);
      return {
        checks: [
          { id: 'balance', ok: balance >= 0.85, label: '両チームからホールまでの距離がつり合う', detail: `西${Math.round(a)}m・東${Math.round(b)}m` },
          { id: 'hallDoors', ok: hallDoors.length >= 2, label: `${hallName}に入口が2か所以上ある`, detail: `入口${hallDoors.length}か所` },
          { id: 'allRooms', ok: !miss.length, label: '出撃室から全部の部屋に歩いて行ける', detail: miss.length ? `行けない部屋：${miss.map(m => m.name).join('・')}` : `${rooms.filter(m => m.role !== 'garden').length}部屋` },
        ],
        metrics: { balance, hallDoors: hallDoors.length, rooms: rooms.length, loops: fp.loops },
      };
    },
  };
}

// Reuse the proven multi-storey room/stair builder, then choose two clear
// indoor spawn points by their actual walking distance to the central room.
// This avoids mirrored stair rooms growing an extra cell and losing floors.
function planFpsFloors(stage,options){
 const p=planIndoorGraph(stage,{...options,free:true}),centre=p.anchors.goal;
 const nav=buildNavigation(stageToObjects(stage,{stageId:'fps-floor-selection'})),at=q=>nav.nearest(q[0],q[2],q[1]),from=at(centre),search=nav.search(from);
 const inside=n=>p.floorGraph.rooms.some(r=>(r.floor||0)===0&&r.rects.some(([x0,z0,x1,z1])=>n.x>x0+.5&&n.x<x1-.5&&n.z>z0+.5&&n.z<z1-.5));
 const candidates=nav.nodes.flatMap((n,i)=>{
  if(Math.abs(n.h)>.05||n.ix%4||n.iz%4||!search.reached(i)||!inside(n))return [];
  const path=nav.pathTo(search.prev,i);let d=0;for(let k=1;k<path.length;k++)d+=Math.hypot(path[k].x-path[k-1].x,path[k].z-path[k-1].z);
  return d>=6?[{p:[n.x,n.h,n.z],d}]:[];
 });
 let best=null;
 for(let i=0;i<candidates.length;i++)for(let j=0;j<i;j++){
  const a=candidates[i],b=candidates[j],separation=Math.hypot(a.p[0]-b.p[0],a.p[2]-b.p[2]);if(separation<10)continue;
  const ratio=Math.min(a.d,b.d)/Math.max(a.d,b.d),score=ratio*100+Math.min(separation,30)/30;
  if(!best||score>best.score)best={a,b,score};
 }
 const pair=best?[best.a.p,best.b.p]:[p.anchors.spawn,p.districts.find(d=>Math.hypot(d.p[0]-p.anchors.spawn[0],d.p[2]-p.anchors.spawn[2])>10)?.p||centre];
 const [a,b]=pair.sort((a,b)=>a[0]-b[0]);
 for(const piece of stage.pieces)for(const m of piece.markers)if(m.role==='spawn')m.role='checkpoint';
 spawnPiece(stage,'西チームの出撃地点',a,stage.theme.teamA,true);spawnPiece(stage,'東チームの出撃地点',b,stage.theme.teamB,false);
 const original=p.customChecks;
 return {...p,anchors:{...p.anchors,spawn:a,defender:b},districts:[...p.districts,{id:'spawn_a',name:'西の出撃地点',p:a},{id:'spawn_b',name:'東の出撃地点',p:b}],tactical:{type:'indoor',typeName:'各階を巡る屋内戦',teams:TEAMS,floors:p.floors},story:`各階を巡る屋内戦。${p.story} 二つの出撃地点から中央の部屋を取り合います。`,customChecks:ctx=>{
  const extra=original(ctx),da=ctx.path(ctx.at(a),ctx.at(centre)),db=ctx.path(ctx.at(b),ctx.at(centre)),balance=da&&db?Math.min(da,db)/Math.max(da,db):0;
  return {checks:[...extra.checks,{id:'balance',ok:balance>=.85,label:'両チームから中央の部屋までの距離がつり合う',detail:`西${Math.round(da)}m・東${Math.round(db)}m`}],metrics:{...extra.metrics,balance}};
 }};
}
