import ASSETS from '../assets.json' with { type: 'json' };
import { localRepairDisabled } from './localRepairSwitch.js';
import { isWalkable, isUpright, surfaceTop, localXZ, worldXZ, boxesOverlap, getBounds, footprintContains } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';
import { assembleAttachments } from './generatedAttachment.js';
import { isNativeModelSupport, getModelInfo } from './modelLibrary.js';
import { fitNativeModelSupport, fitNativeModelSupportTurned, requiresNativeTabletop, describeNativeSupportTop } from './nativeModelPlacement.js';
import { faceNativeModels } from './nativeModelFacing.js';
import { fitObjectClearance, requestFixesPositions } from './assemblyClearance.js';
import { faceApproachModels } from './approachFacing.js';
import { facePairedModels } from './pairFacing.js';
import { trimWayEnds } from './wayEnds.js';
import { seatBuildingsOnGround } from './buildingGroundFit.js';

// A flat water sheet counts as seen when its top is at least 2 cm above the ground slab; a hidden one is raised to 3 cm above it.
const WATER_VISIBLE_ABOVE = 0.02, WATER_SHEET_ABOVE = 0.03;
import { splinePathRadius, SPLINE_PATH_FLATNESS } from './splinePathGeometry.js';

// Compile optional relational coordinates only during NEW AI generation. Saved
// projects and manual edits are never reassembled. IDs, counts and colours stay.
export function assembleGeneration(raw, normalized, brief, { allowFloating = false, request = '', terrainPaths = [], coveredStairs = new Set() } = {}) {
  const objects = structuredClone(normalized), changes = [], issues = [];
  const source = new Map(raw.map(o => [o.id, o]));
  const byId = new Map(objects.map(o => [o.id, o]));
  const set = (o, pos, size = o.size, rot = o.rot, reason) => {
    if (JSON.stringify([o.pos, o.size, o.rot]) !== JSON.stringify([pos, size, rot])) changes.push({ id: o.id, reason, before: { pos: o.pos, size: o.size, rot: o.rot }, after: { pos, size, rot } });
    Object.assign(o, { pos, size, rot });
  };
  // A tower or landmark is a fixed-size model (a tower is 7 to 20 m tall): drawn as a 1.5 m pillar it comes out
  // many times larger than asked, standing in the way. That is a wrong choice of model, not a size to be corrected quietly.
  for (const o of objects.filter(p => ['tower', 'landmark'].includes(p.role))) {
    const asked = source.get(o.id)?.size;
    if (!Array.isArray(asked) || !asked.every(Number.isFinite)) continue;
    if (Math.max(...o.size.map((v, i) => v / Math.max(asked[i], 0.1))) > 2.5) issues.push(`${o.id}: ${o.role}は実寸固定のモデルで、指定の大きさ${asked.join('×')}mが${o.size.map(v => v.toFixed(1)).join('×')}mになります。小さな柱・門柱はrole=cover(variant=2、約1.2×2.5m)かpropを使ってください。`);
  }
  for (const o of objects) {
    const s = source.get(o.id);
    if (s?.surfaceY !== undefined && o.role !== 'climb' && !['spawn', 'goal', 'checkpoint', 'exit'].includes(o.role)) {
      if(o.role==='path'&&o.type==='spline'&&Array.isArray(o.points)&&o.points.every(p=>p.length===3&&p.every(Number.isFinite))&&Math.max(...o.points.map(p=>p[1]))-Math.min(...o.points.map(p=>p[1]))<1e-6&&Number.isFinite(s.surfaceY)&&Math.abs(s.surfaceY)<=40){
        const y=s.surfaceY-splinePathRadius(o.size[0])*SPLINE_PATH_FLATNESS,before=o.points;
        o.points=o.points.map(p=>[p[0],y,p[2]]);
        if(JSON.stringify(before)!==JSON.stringify(o.points))changes.push({id:o.id,reason:'水平な道の描画上面から中心線の標高を計算',before:{points:before},after:{points:o.points}});
        set(o,[o.pos[0],y,o.pos[2]],o.size,o.rot,'水平な道の中心線の標高を保持');
        continue;
      }
      // A catalogue model rests where its own position and support put it; surfaceY sets the top of a floor or solid slab.
      // A reader that gives it to a chair or a mug on a desk has not asked for anything this can mean, so it is ignored
      // (position and support are still checked afterwards) instead of failing the whole generation.
      if (ASSETS.SEMANTIC_PREFABS[o.role]?.hasModel && !isGeneratedPrimitive(o) && !isWalkable(o)) { changes.push({ id: o.id, reason: '収録モデルへのsurfaceYは接地に使わず、位置と支持で検査する', before: { surfaceY: s.surfaceY }, after: {} }); continue; }
      const solidTop = isUpright(o) && (isGeneratedPrimitive(o) || o.role === 'wall' && o.type === 'box' && !o.customModelUrl && o.spatialAppearance?.moduleId === 'direct_generation');
      // An object that is neither a floor nor a solid slab cannot be set by a top height at all; the value is dropped (its position and support are still checked) rather than sending the whole stage back for it.
      if (!(isWalkable(o) || solidTop) && !isGeneratedPrimitive(o) && o.role !== 'path' && Number.isFinite(s.surfaceY) && !localRepairDisabled()) { changes.push({ id: o.id, kind: 'surfaceYIgnored', reason: `${o.role}（${o.name || o.id}）は床でも直立した固い板でもなく、上面標高(surfaceY)を持てないため値を使わず、位置と支持で検査する`, before: { surfaceY: s.surfaceY }, after: {} }); continue; }
      if (!(isWalkable(o) || solidTop) || !Number.isFinite(s.surfaceY) || Math.abs(s.surfaceY) > 40) issues.push(`${o.id}: surfaceYは水平な歩行床、または材質を指定した直立した箱部材の上面標高を指定してください。`);
      else set(o, [o.pos[0], s.surfaceY - o.size[1] / 2, o.pos[2]], o.size, o.rot, '上面の標高から中心座標を計算');
    }
  }
  // Correct the common centre/top confusion only within the slab thickness.
  // Large disagreements still fail the independent requirement checker.
  for (const r of brief.requirements.filter(r => r.kind === 'elevation' && r.comparison === 'exact')) {
    for (const o of objects.filter(o => o.role === r.role && isWalkable(o) && o.role !== 'climb')) {
      if (Math.abs(o.pos[1] + o.size[1] / 2 - r.value) <= Math.min(0.6, o.size[1]) + 1e-6) set(o, [o.pos[0], r.value - o.size[1] / 2, o.pos[2]], o.size, o.rot, '明示された床上面標高に合わせる');
    }
  }
  // A platform that rests on a support is seated before any stair is fitted to it, so the stair meets the
  // top the platform will really have rather than the height the model guessed.
  if (!allowFloating) for (const o of objects.filter(p => p.role === 'platform' && isUpright(p) && !p.customModelUrl)) {
    const s = source.get(o.id), support = s?.supportId ? byId.get(s.supportId) : null;
    if (!support || support === o || s.surfaceY !== undefined || !isWalkable(support) || support.role === 'climb') continue;
    const height = surfaceTop(support, o.pos[0], o.pos[2]);
    if (Number.isFinite(height)) set(o, [o.pos[0], height + o.size[1] / 2, o.pos[2]], o.size, o.rot, `${support.id}の上面に足場を接地（階段を取り付ける前に確定）`);
  }
  // A stair whose floors the model named wrongly (or not at all) cannot be built from what it wrote. It is taken out rather than sent back:
  // the walking check that follows builds a stair where a floor really cannot be reached.
  const unusableStairs = new Set();
  const dropStair = (o, why) => { unusableStairs.add(o.id); changes.push({ id: o.id, kind: 'unusableStairDropped', reason: `${o.id}は${why}ため階段を組み立てられず、この階段を取り除いた。届かない床が残る場合は、歩ける所から高い床の縁まで階段を自動で補う`, before: { stairFrom: source.get(o.id)?.stairFrom, stairTo: source.get(o.id)?.stairTo, pos: o.pos, size: o.size } }); };
  // A stair that `connections` also joins is computed afterwards: where it cannot be placed here it is dropped, not sent back as an issue.
  const stairIssue = (o, message) => { if (coveredStairs.has(o.id)) dropStair(o, 'その接続はconnectionsの計算で置かれる'); else issues.push(message); };
  for (const o of objects) {
    let s = source.get(o.id);
    if (o.role !== 'climb' || o.variant === 2) continue;
    if (!s?.stairTo) {
      const expectedTop=o.pos[1]+o.size[1]/2,expectedLow=o.pos[1]-o.size[1]/2;
      const candidates=objects.filter(p=>p!==o&&isWalkable(p)&&p.role!=='climb'&&!p.terrainProfile).map(p=>{
        const [x,z]=localXZ(p,o.pos[0],o.pos[2]);
        return {p,distance:Math.hypot(Math.max(0,Math.abs(x)-p.size[0]/2),Math.max(0,Math.abs(z)-p.size[2]/2)),top:p.pos[1]+p.size[1]/2};
      }).filter(p=>Math.abs(p.top-expectedTop)<=.6&&p.top>expectedLow+.6&&p.distance<=Math.max(3,o.size[2])).sort((a,b)=>a.distance-b.distance);
      const lower=objects.filter(p=>p!==o&&isWalkable(p)&&p.role!=='climb'&&Number.isFinite(surfaceTop(p,o.pos[0],o.pos[2]))&&Math.abs(surfaceTop(p,o.pos[0],o.pos[2])-expectedLow)<=.12);
      // Infer only an unambiguous nearby landing at the authored stair height.
      // Multi-storey/ambiguous layouts still require explicit IDs from the AI.
      if(candidates.length && (candidates.length===1||candidates[1].distance-candidates[0].distance>1) && lower.length){
        s={...s,stairTo:candidates[0].p.id,stairFrom:lower.sort((a,b)=>a.size[0]*a.size[2]-b.size[0]*b.size[2])[0].id};
        source.set(o.id,s);changes.push({id:o.id,reason:'標高と距離が一意な上下床から欠落した接続IDを補完',stairFrom:s.stairFrom,stairTo:s.stairTo});
      }
    }
    if (!s?.stairTo && !localRepairDisabled()) { dropStair(o, 'stairFrom/stairToが欠落しており、床から推定もできない'); continue; }
    if (!s?.stairTo) {
      stairIssue(o, `${o.id}: stairFrom（下の床ID）とstairTo（上の床ID）が欠落しています。例 stairFrom="${objects.find(p => p.role === 'ground')?.id}", stairTo="${objects.find(p => p.role === 'platform')?.id || '接続先の床ID'}"。向きだけを変える修正ではなく両IDを出力してください。`);
      continue;
    }
    const to = byId.get(s.stairTo), from = byId.get(s.stairFrom);
    if (o.role !== 'climb' || o.variant === 2 || !to || !from || to === o || from === o || !isWalkable(to) || !isWalkable(from) || !isUpright(to) || to.terrainProfile) { if (!localRepairDisabled()) { dropStair(o, 'stairFrom/stairToが実在する水平な床を指していない'); continue; } stairIssue(o, `${o.id}: 階段のstairFrom/stairToには実在する水平床IDが必要です。`); continue; }
    // The authored X/Z picks the side of the upper landing. Compute an exact
    // perpendicular joint, respecting its yaw; no guessed rotation arithmetic.
    const [x, z] = localXZ(to, o.pos[0], o.pos[2]);
    const wx = to.size[0] / 2, wz = to.size[2] / 2;
    const sideX = Math.abs(x) / wx >= Math.abs(z) / wz;
    const sign = Math.sign(sideX ? x : z) || 1;
    const edgeHalf = sideX ? wz : wx;
    if (o.size[0] > edgeHalf * 2 - 0.2) { stairIssue(o, `${o.id}: 接続先の辺より階段が広すぎます。`); continue; }
    const along = Math.max(-edgeHalf + o.size[0] / 2 + 0.1, Math.min(edgeHalf - o.size[0] / 2 - 0.1, sideX ? z : x));
    const edge = worldXZ(to, sideX ? sign * wx : along, sideX ? along : sign * wz);
    const yaw = (to.rot?.[1] || 0) + (sideX ? -sign * Math.PI / 2 : sign > 0 ? Math.PI : 0);
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const top = surfaceTop(to, ...edge);
    const initialLow = surfaceTop(from, edge[0] - dx * o.size[2], edge[1] - dz * o.size[2]);
    if (!Number.isFinite(initialLow) || top <= initialLow) { stairIssue(o, `${o.id}: 階段の下端がstairFromの床上にありません。`); continue; }
    const rise = top - initialLow, length = Math.max(o.size[2], Math.round(rise / 0.4) * 0.5);
    const low = surfaceTop(from, edge[0] - dx * (length + 0.4), edge[1] - dz * (length + 0.4));
    if (!Number.isFinite(low) || Math.abs(low - initialLow) > 0.05) { stairIssue(o, `${o.id}: 下端の踊り場を確保できません。`); continue; }
    set(o, [edge[0] - dx * length / 2, low + rise / 2, edge[1] - dz * length / 2], [o.size[0], rise, length], [0, yaw, 0], `${from.id}→${to.id}の床端に階段を接続`);
  }
  // A tree, rock or plant placed on top of a start/goal marker leaves the player
  // standing inside it. Slide the decoration aside by the smallest step; its
  // count and kind are unchanged and the support step below reseats it.
  const markers = objects.filter(o => ['spawn', 'goal', 'checkpoint', 'exit'].includes(o.role));
  const terrainSurface = byId.get('__generated_terrain');
  if (!allowFloating && markers.length && terrainSurface) for (const o of objects) {
    if (!['tree', 'rock', 'plant'].includes(o.role) || source.get(o.id)?.supportId !== '__generated_terrain') continue;
    const covers = (x, z) => markers.some(m => { const b = getBounds({ ...o, pos: [x, o.pos[1], z] }); return m.pos[0] > b.minX - 1 && m.pos[0] < b.maxX + 1 && m.pos[2] > b.minZ - 1 && m.pos[2] < b.maxZ + 1; });
    if (!covers(o.pos[0], o.pos[2])) continue;
    search: for (let step = 1; step <= 10; step++) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]]) {
      const x = o.pos[0] + dx * step, z = o.pos[2] + dz * step;
      if (!Number.isFinite(surfaceTop(terrainSurface, x, z)) || covers(x, z) || objects.some(p => p !== o && ['tree', 'rock', 'building'].includes(p.role) && boxesOverlap({ ...o, pos: [x, p.pos[1], z], size: o.size }, p))) continue;
      set(o, [x, o.pos[1], z], o.size, o.rot, '開始・目標の地点と重なるため、同じ種類のまま最小限だけ横へ移動');
      break search;
    }
  }
  // A bridge crosses a river; one drawn lying along the river, inside the water, joins nothing. Its long
  // side is turned across the river (its length and width are swapped; position, height and colour stay),
  // when the bridge sits within the water and both are aligned the same way.
  if (!allowFloating) for (const bridge of objects.filter(o => o.role === 'bridge' && o.type === 'box' && isUpright(o) && !o.customModelUrl)) {
    for (const w of objects.filter(o => o.role === 'water' && o.type === 'box' && isUpright(o) && !o.customModelUrl && Math.abs((o.rot?.[1] || 0) - (bridge.rot?.[1] || 0)) < 0.01)) {
      const riverAlongZ = w.size[2] >= w.size[0], bridgeAlongZ = bridge.size[2] >= bridge.size[0];
      if (riverAlongZ !== bridgeAlongZ || Math.max(...bridge.size.filter((_, i) => i !== 1)) <= Math.min(w.size[0], w.size[2]) + 0.5) continue;
      const [lx, lz] = localXZ(w, bridge.pos[0], bridge.pos[2]);
      if (Math.abs(lx) > w.size[0] / 2 || Math.abs(lz) > w.size[2] / 2) continue;
      set(bridge, bridge.pos, [bridge.size[2], bridge.size[1], bridge.size[0]], bridge.rot, `橋が川に沿って水の上に置かれていたため、長い辺を川を渡る向きへ入れ替えた（位置・高さ・個数は変更なし）`);
      break;
    }
  }
  // A river is as deep as its bed. The model draws a thin sheet at the surface; where the terrain was cut
  // below it, the sheet is deepened to the bed so that nobody can stand in the channel under the water.
  if (!allowFloating && terrainSurface) for (const w of objects.filter(o => o.role === 'water' && o.type === 'box' && isUpright(o) && !o.customModelUrl)) {
    const top = w.pos[1] + w.size[1] / 2, reach = Math.hypot(w.size[0], w.size[2]) / 2;
    let bed = Infinity;
    for (let dx = -reach; dx <= reach; dx += 1) for (let dz = -reach; dz <= reach; dz += 1) {
      const [x, z] = [w.pos[0] + dx, w.pos[2] + dz];
      if (!footprintContains(w, x, z)) continue;
      const y = surfaceTop(terrainSurface, x, z);
      if (Number.isFinite(y)) bed = Math.min(bed, y);
    }
    const bottom = w.pos[1] - w.size[1] / 2;
    if (!Number.isFinite(bed) || bed >= bottom - 0.1 || bed < top - 8) continue;
    set(w, [w.pos[0], (top + bed - 0.1) / 2, w.pos[2]], [w.size[0], top - bed + 0.1, w.size[2]], w.rot, `川の水面から川底(${bed.toFixed(1)}m)までを水の深さとして延長（水面の高さ・位置・幅は変更なし）`);
  }
  // On a flat ground slab, a thin water sheet lying under the slab, or level with its top, is never seen (a harbour with no water on
  // screen) yet is still a hazard underfoot. The sheet is raised to just above the ground; its place, width, depth and thickness stay.
  if (!allowFloating && !terrainSurface) for (const w of objects.filter(o => o.role === 'water' && o.type === 'box' && isUpright(o) && !o.customModelUrl && !o.riverProfile)) {
    const grounds = objects.filter(g => g.role === 'ground' && g.type === 'box' && isUpright(g) && !g.customModelUrl && footprintContains(g, w.pos[0], w.pos[2]));
    if (!grounds.length) continue;
    const base = Math.max(...grounds.map(g => g.pos[1] + g.size[1] / 2)), top = w.pos[1] + w.size[1] / 2;
    if (top >= base + WATER_VISIBLE_ABOVE - 1e-6) continue;
    set(w, [w.pos[0], +(base + WATER_SHEET_ABOVE - w.size[1] / 2).toFixed(4), w.pos[2]], w.size, w.rot, `水面（上面${top.toFixed(2)}m）が地面の上面${base.toFixed(2)}mより下か同じ高さで画面に見えないため、地面の${(WATER_SHEET_ABOVE * 100).toFixed(0)}cm上へ上げた（位置・幅・奥行・厚さは変更なし）`);
  }
  // A building whose edge or corner only just runs over a thin paved slab (a plaza it is meant to
  // surround) is slid straight away from the slab until the two no longer overlap. Only a small
  // overlap of a building standing outside the slab, only inside the ground, never into another solid.
  // A building standing on a slab (its centre inside it) is left where the model put it.
  if (!allowFloating) {
    const ground = objects.find(o => o.role === 'ground');
    const slabs = objects.filter(o => o.role === 'platform' && o.size[1] <= 0.3 && isUpright(o) && !o.customModelUrl);
    for (const o of objects.filter(p => p.role === 'building' && isUpright(p) && !p.customModelUrl)) {
      for (const slab of slabs) {
        if (!boxesOverlap(o, slab)) continue;
        const [lx, lz] = localXZ(slab, o.pos[0], o.pos[2]);
        if (Math.abs(lx) <= slab.size[0] / 2 && Math.abs(lz) <= slab.size[2] / 2) continue;
        const away = Math.abs(lx) / (slab.size[0] / 2) >= Math.abs(lz) / (slab.size[2] / 2) ? [Math.sign(lx) || 1, 0] : [0, Math.sign(lz) || 1];
        const [wx, wz] = [away[0] * Math.cos(slab.rot?.[1] || 0) + away[1] * Math.sin(slab.rot?.[1] || 0), -away[0] * Math.sin(slab.rot?.[1] || 0) + away[1] * Math.cos(slab.rot?.[1] || 0)];
        for (let step = 0.1; step <= 3; step += 0.1) {
          const at = { ...o, pos: [o.pos[0] + wx * step, o.pos[1], o.pos[2] + wz * step] };
          if (boxesOverlap(at, slab)) continue;
          const b = getBounds(at);
          if (ground && (b.minX < ground.pos[0] - ground.size[0] / 2 || b.maxX > ground.pos[0] + ground.size[0] / 2 || b.minZ < ground.pos[2] - ground.size[2] / 2 || b.maxZ > ground.pos[2] + ground.size[2] / 2)) break;
          if (objects.some(p => p !== o && !ASSETS.SEMANTIC_PREFABS[p.role]?.floorLike && p.role !== 'platform' && boxesOverlap(at, p))) break;
          set(o, at.pos, o.size, o.rot, `${slab.id}の端に建物が重なっていたため、${step.toFixed(1)}mだけ外へ移動（大きさ・向き・個数は変更なし）`);
          break;
        }
      }
    }
  }
  // A tree, rock or plant standing on a stair blocks it (the walk check uses its real model). The stair is assembled by now, so the
  // decoration is slid aside by the smallest step that clears every stair (and the solid things around); its kind and count do not change.
  if (!allowFloating && terrainSurface) {
    const stairs = objects.filter(p => p.role === 'climb' && p.variant !== 2);
    const solids = objects.filter(p => ['tree', 'rock', 'building', 'tower', 'wall', 'cliff'].includes(p.role));
    for (const o of objects.filter(p => ['tree', 'rock', 'plant'].includes(p.role) && source.get(p.id)?.supportId === '__generated_terrain')) {
      const clashes = pos => { const at = { ...o, pos }; return stairs.some(st => boxesOverlap({ ...at, size: [o.size[0] + 0.6, o.size[1], o.size[2] + 0.6] }, st)); };
      if (!clashes(o.pos)) continue;
      search: for (let step = 1; step <= 12; step++) for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8, x = +(o.pos[0] + Math.cos(a) * step).toFixed(2), z = +(o.pos[2] + Math.sin(a) * step).toFixed(2), y = surfaceTop(terrainSurface, x, z);
        if (!Number.isFinite(y) || clashes([x, o.pos[1], z]) || solids.some(p => p !== o && boxesOverlap({ ...o, pos: [x, p.pos[1], z] }, p))) continue;
        set(o, [x, o.pos[1], z], o.size, o.rot, `階段の上にあったため、同じ種類のまま${step}m横へ移動`);
        break search;
      }
    }
  }
  for (const o of [...objects].sort((a,b)=>Number(isNativeModelSupport(b))-Number(isNativeModelSupport(a)))) {
    let s = source.get(o.id);
    if(!allowFloating&&requiresNativeTabletop(o,request)&&!s?.attachment&&(!s?.supportId||isWalkable(byId.get(s.supportId)||{}))){
      const candidates=objects.filter(p=>p!==o&&isNativeModelSupport(p)&&isUpright(p)&&[[0,0],...[-.5,.5].flatMap(u=>[-.5,.5].map(v=>[o.size[0]*u,o.size[2]*v]))].every(([u,v])=>Number.isFinite(surfaceTop(p,...worldXZ(o,u,v)))));
      if(candidates.length===1){
        changes.push({id:o.id,reason:'ユーザーの机上指定と一意の実在天板から支持先を照合',before:{supportId:s?.supportId||null},after:{supportId:candidates[0].id}});
        s={...s,supportId:candidates[0].id,surfaceY:undefined};
      }
    }
    // Authored furniture parts retain their assembly heights. Snapping each
    // seat and leg independently to the ground collapses the whole assembly.
    if (isGeneratedPrimitive(o) && !s?.supportId) continue;
    if (!allowFloating && !s?.supportId && ASSETS.SEMANTIC_PREFABS[o.role]?.groundSnap) {
      const bottom=o.pos[1]-o.size[1]/2;
      const supports=objects.filter(p=>p!==o&&isWalkable(p)&&p.role!=='climb').map(p=>({p,y:surfaceTop(p,o.pos[0],o.pos[2])})).filter(p=>Number.isFinite(p.y)&&Math.abs(p.y-bottom)<=1.2).sort((a,b)=>Math.abs(a.y-bottom)-Math.abs(b.y-bottom));
      if(supports.length&&(supports.length===1||Math.abs(supports[1].y-bottom)-Math.abs(supports[0].y-bottom)>.15))s={...s,supportId:supports[0].p.id};
    }
    // Trees, rocks and plants stand on the ground. A model's height guess is often off by metres
    // over relief; with no floor in reach and generated terrain below, seat it on that terrain
    // instead of spending a repair request on a floating tree.
    // The same holds for any other model that stands on the ground (a tower, cover, a prop); buildings have their own plots,
    // and walls and doors belong to the structures they are part of.
    if (!allowFloating && !s?.supportId && (['tree', 'rock', 'plant'].includes(o.role) || (ASSETS.SEMANTIC_PREFABS[o.role]?.groundSnap && !['building', 'wall', 'door', 'spawn', 'goal', 'checkpoint', 'exit'].includes(o.role))) && byId.has('__generated_terrain') &&
        Number.isFinite(surfaceTop(byId.get('__generated_terrain'), o.pos[0], o.pos[2]))) s = { ...s, supportId: '__generated_terrain' };
    // A start/goal marker a little off the compiled terrain surface is the
    // commonest height slip; seat it on the surface instead of failing the run.
    // A bridge over water on the generated terrain crosses the river between its banks. The banks' height is
    // only known once the terrain is built, so a deck height the model guessed (no support named, or a surfaceY
    // the request never asked for) is replaced by the banks' height; left at the guess the deck is a step up from both banks.
    if (!allowFloating && (!s?.supportId || s.supportId === '__generated_terrain') && o.role === 'bridge' && o.type === 'box' && isUpright(o) && !o.customModelUrl && byId.has('__generated_terrain') &&
        (s?.surfaceY === undefined || !brief.requirements.some(r => r.role === 'bridge' && ['elevation', 'height', 'clearance'].includes(r.kind))) &&
        objects.some(w => w.role === 'water' && w.type === 'box' && footprintContains(w, o.pos[0], o.pos[2]))) s = { ...s, supportId: '__generated_terrain', surfaceY: undefined };
    if (!s?.supportId && ['spawn', 'goal', 'checkpoint', 'exit'].includes(o.role) && byId.has('__generated_terrain')) {
      const top = surfaceTop(byId.get('__generated_terrain'), o.pos[0], o.pos[2]);
      if (Number.isFinite(top) && Math.abs(o.pos[1] - o.size[1] / 2 - top) <= 1.5) s = { ...s, supportId: '__generated_terrain', markerSeat: true };
    }
    if (!s?.supportId) continue;
    const support = byId.get(s.supportId);
    if (support && o.role === 'prop' && !isGeneratedPrimitive(o) && !o.customModelUrl) {
      const fitted = fitNativeModelSupport(o, support);
      if (fitted) set(o, fitted, o.size, o.rot, `${support.id}の実際の天板内へ30cm以内で位置を調整`);
      else if (!s?.facingTargetId) {
        const turned = fitNativeModelSupportTurned(o, support);
        if (turned) set(o, turned.pos, o.size, turned.rot, `${support.id}の天板からはみ出す角度だったため、天板の軸に合う最小の回転へ直して収めた`);
      }
    }
    const height = support && support !== o && (isWalkable(support) || isNativeModelSupport(support)) && support.role !== 'climb' ? surfaceTop(support, o.pos[0], o.pos[2]) : null;
    // A bridge crosses a gap: its deck is level with the banks it joins, not seated on the bed under its middle.
    let deck = height, size = o.size;
    if (o.role === 'bridge' && support?.role === 'landform' && support.terrainProfile && isUpright(o) && !o.customModelUrl && Number.isFinite(height) && s.surfaceY === undefined) {
      const along = o.size[0] >= o.size[2] ? [1, 0] : [0, 1], half = Math.max(o.size[0], o.size[2]) / 2 - 0.3;
      const ends = [-1, 1].map(sign => { const [x, z] = worldXZ(o, along[0] * sign * half, along[1] * sign * half); return surfaceTop(support, x, z); });
      if (ends.every(Number.isFinite) && Math.min(...ends) - height >= 0.4 && Math.abs(ends[0] - ends[1]) <= 0.6) deck = Math.max(...ends);
      // The deck clears the water under it: a floor level with the surface counts as standing in the water.
      const over = objects.filter(w => w.role === 'water' && w.type === 'box' && footprintContains(w, o.pos[0], o.pos[2]));
      if (over.length) deck = Math.max(deck, Math.max(...over.map(w => w.pos[1] + w.size[1] / 2)) + 0.25);
      // Raised above a bank by less than a step, a thin deck leaves a gap under its end that is walked into as a
      // ledge, not stepped onto: the deck is made deep enough to rest on that bank (its top and span unchanged).
      const lift = ends.every(Number.isFinite) && deck !== height ? deck - Math.min(...ends) : 0;
      if (lift > o.size[1] + 0.05 && lift <= 0.6) size = [o.size[0], +lift.toFixed(3), o.size[2]];
    }
    if (!Number.isFinite(height)) issues.push(support && support !== o && support.role === 'prop' && !support.customModelUrl && !support.surface && !isNativeModelSupport(support) && getModelInfo(support.role, support.variant)
      ? `${o.id}: supportId=${s.supportId}の${getModelInfo(support.role, support.variant).label}は、物を載せられる天板が登録されていないモデルです（位置の問題ではありません）。supportIdをやめて床や地面に置くか、候補でhasSupportSurface=trueのモデルを支持にしてください。`
      : `${o.id}: supportId=${s.supportId}の支持床が配置位置にありません。${support && support !== o && isNativeModelSupport(support) ? describeNativeSupportTop(support) || '' : ''}`);
    else if (isGeneratedPrimitive(o) && Math.abs(o.pos[1] - o.size[1] / 2 - height) > .12 + 1e-6) issues.push(`${o.id}: supportId=${s.supportId}の床上面${height.toFixed(2)}mと部材の下面${(o.pos[1] - o.size[1] / 2).toFixed(2)}mが矛盾しています。高い位置の本体・天板・蓋・曲面はsupportIdを外してattachmentで下の部材へ接続してください。根元だけを床へ接地し、全てを地面へ落とさないでください。`);
    else if (ASSETS.SEMANTIC_PREFABS[o.role]?.groundSnap || s.markerSeat || isWalkable(o) && s.surfaceY === undefined && !s.stairTo) set(o, [o.pos[0], deck !== height ? deck - size[1] / 2 : height + o.size[1] / 2, o.pos[2]], size, o.rot, deck !== height ? `${support.id}の両岸の高さに橋の床面を合わせた（中央の川底には置かない${size !== o.size ? '。岸との間に隙間が残らないよう橋床を岸まで厚くした' : ''}）` : `${support.id}の上面に実寸モデルを接地`);
    if (Number.isFinite(height) && isNativeModelSupport(support) && o.role === 'prop' && !isGeneratedPrimitive(o) && !o.customModelUrl) o.modelGrounding = { surfaceId: support.id, inset: 0 };
  }
  // Open only the narrow strip a declared stair crosses. Never cut a counted
  // wall, an uploaded model, a rotated/non-box wall or most of a wall's length.
  const wallCount = brief.requirements.some(r => r.role === 'wall' && r.kind === 'count');
  if (!wallCount) for (const stair of objects.filter(o => o.role === 'climb' && source.get(o.id)?.stairTo)) {
    const clearance = { ...stair, size: [stair.size[0] + 0.8, stair.size[1] + 3.6, stair.size[2] + 1], pos: [stair.pos[0], stair.pos[1] + 1.8, stair.pos[2]] };
    for (const wall of [...objects].filter(o => o.role === 'wall' && o.type === 'box' && !o.customModelUrl && isUpright(o) && !o.spatialAppearance)) {
      if (!boxesOverlap(wall, clearance)) continue;
      const axis = wall.size[0] > wall.size[2] ? 0 : 2, half = wall.size[axis] / 2;
      const corners = [-1, 1].flatMap(x => [-1, 1].map(z => localXZ(wall, ...worldXZ(clearance, x * clearance.size[0] / 2, z * clearance.size[2] / 2))));
      const k = axis === 0 ? 0 : 1;
      const low = Math.max(-half, Math.min(...corners.map(p => p[k]))), high = Math.min(half, Math.max(...corners.map(p => p[k])));
      if (high <= low || high - low > wall.size[axis] * 0.65) continue;
      const segments = [[-half, low], [high, half]].filter(([a,b]) => b - a > 0.2);
      if (!segments.length) continue;
      const replacement = segments.map(([a,b], i) => {
        const centre = (a+b)/2, [x,z] = worldXZ(wall, axis === 0 ? centre : 0, axis === 2 ? centre : 0);
        const size = [...wall.size]; size[axis] = b-a;
        let id = i ? `${wall.id}_opening_${stair.id}` : wall.id;
        while (i && objects.some(o => o.id === id)) id += '_';
        return {...wall,id,pos:[x,wall.pos[1],z],size};
      });
      objects.splice(objects.indexOf(wall),1,...replacement);
      changes.push({id:wall.id,reason:`${stair.id}の通行幅に合わせて壁の開口部を組み立て`,before:wall,after:replacement});
    }
  }
  // A thin floating roof is not a supported structure. Add corner supports only
  // where an actual lower surface exists and no authored solid is displaced.
  if (!allowFloating && !wallCount) for (const floor of [...objects].filter(o => ['platform','bridge'].includes(o.role) && isUpright(o) && !o.customModelUrl)) {
    const bottom = floor.pos[1] - floor.size[1]/2;
    for (const [i,[u,v]] of [[-1,-1],[-1,1],[1,-1],[1,1]].entries()) {
      const [x,z] = worldXZ(floor,u*Math.max(0,floor.size[0]/2-.45),v*Math.max(0,floor.size[2]/2-.45));
      const lower = objects.filter(o=>o!==floor && isWalkable(o) && o.role!=='climb').map(o=>surfaceTop(o,x,z)).filter(y=>Number.isFinite(y)&&y<bottom-.1);
      if (!lower.length) continue;
      const y=Math.max(...lower),height=bottom-y;
      if(height<.8)continue;
      const post={id:`${floor.id}_support_${i}`,name:'床を支える柱',type:'box',role:'wall',variant:1,material:1,pos:[x,y+height/2,z],size:[.5,height,.5],rot:[0,floor.rot?.[1]||0,0],color:floor.color||'#d2c8b5'};
      if(objects.some(o=>o.id===post.id || o!==floor && o.role!=='ground' && boxesOverlap(o,post)))continue;
      objects.push(post);changes.push({id:post.id,reason:`${floor.id}の下部を実在する床まで支持`,after:post});
    }
  }
  const attached = assembleAttachments(raw, objects);
  changes.push(...attached.changes); issues.push(...attached.issues);
  const facing = faceNativeModels(raw, objects);
  changes.push(...facing.changes); issues.push(...facing.issues);
  let movedFacingModel = false;
  for (const change of facing.changes) {
    const o = byId.get(change.id), support = byId.get(o.modelGrounding?.surfaceId);
    if (!support) continue;
    const pos = fitNativeModelSupport(o, support);
    if (pos) { set(o, pos, o.size, o.rot, 'モデルの正面を回した後も実際の天板内へ収める'); movedFacingModel = true; }
  }
  // If fitting moved a model (or another model's target), aim at the final
  // centres once more. Placement inspection then rejects any remaining overhang.
  if (movedFacingModel) {
    const finalFacing = faceNativeModels(raw, objects);
    changes.push(...finalFacing.changes); issues.push(...finalFacing.issues);
  }
  // A hall or counter the AI left at the default turn, front away from the way that reaches it, is turned to that way.
  // Positions are never changed here; a request that pins coordinates keeps every turn as written.
  if (!requestFixesPositions(request)) {
    // A fixed-size building a few tens of centimetres past the edge of its floor is slid back on (it would otherwise fail the stage).
    if (!allowFloating) for (const move of seatBuildingsOnGround(objects).moves) {
      const o = byId.get(move.id);
      set(o, move.after, o.size, o.rot, `建物の底面が床の外へはみ出して支持できなかったため、床の内側へ${(move.distance * 100).toFixed(0)}cm動かした（大きさ・向き・高さは変更なし）`);
    }
    const approach = faceApproachModels(raw, objects, { paths: terrainPaths });
    changes.push(...approach.changes);
    changes.push(...facePairedModels(raw, objects, { paths: terrainPaths }).changes);
    // A way that runs on under the hall or building it leads to stops where that structure begins (its stairs, for a hall facing the way).
    for (const trim of trimWayEnds(objects, brief).trims) {
      const way = byId.get(trim.id);
      set(way, trim.pos, trim.size, way.rot, `道の端が${trim.structures.join('・')}の真下まで入り込んでいたため、建物の手前で止めた（${trim.metres.toFixed(1)}m短縮。始点・幅・厚さ・向きは変更なし）`);
    }
  }
  // Last, on the finished positions: two shipped furniture models whose real
  // surfaces intersect are slid apart by the smaller free one (at most 50 cm,
  // still on its desk or floor). Fixed-coordinate requests are never moved; what
  // cannot be separated stays visible in the overlap review.
  if (!allowFloating) {
    const clearance = fitObjectClearance(objects, { request });
    for (const move of clearance.moves) {
      const o = byId.get(move.id);
      const lifted = move.liftedOnto ? ` ${move.liftedOnto}の天板の上へ載せ直した（高さ${((move.after[1] - move.before[1]) * 100).toFixed(0)}cm）` : '';
      set(o, move.after, o.size, o.rot, move.liftedOnto && move.distance < 1e-9 ? `実モデルの表面が${move.against.join('・')}と交差し、その天板の位置にあったため、${lifted.trim()}（大きさ・向き・個数・水平位置は変更なし）` : `実モデルの表面が${move.against.join('・')}と交差していたため、${(move.distance * 100).toFixed(0)}cmだけ移動${lifted}（大きさ・向き・個数は変更なし）`);
      if (move.liftedOnto) o.modelGrounding = { surfaceId: move.liftedOnto, inset: 0 };
    }
    if (clearance.moves.length) {
      const refacing = faceNativeModels(raw, objects);
      changes.push(...refacing.changes);
    }
  }
  return { objects: unusableStairs.size ? objects.filter(o => !unusableStairs.has(o.id)) : objects, changes, issues };
}

export const GENERATION_ASSEMBLY_PROMPT = `
【配置の組み立て】
広さの明示がなければ、用途、実モデルの幅・奥行、人が使う余白から必要な床と壁の範囲を設計する。一律の広さを出発点にしない。主役の床、必要な構造、入口や境界、用途に合うまとまりを構成する。小さな植栽帯の内部では株幅に合わせた複数列や千鳥の配置を使える。帯や設備群の位置・大きさ・向きと、歩く抜けを組み合わせ、空間全体を一律の並びで埋めない。明示の寸法・少数・余白・禁止を優先する。
posは中心座標。水平床ground/platform/bridge/corridorにはsurfaceY（床上面の標高m）を記入する。屋上3mならsurfaceY=3。薄い空中の板を屋上と呼ばず、下部の壁や支持構造も配置する。
接地する木・岩・建物・壁にはsupportId（足元のgroundや床のID）を記入。配置位置がその床の外なら接地できない。素材は実寸固定なので、木や建物の周囲に実寸の余白を取る。
生成propの部材同士はattachment={targetId,anchor:[x,y,z],targetAnchor:[x,y,z]}で接合できる。各点はそれぞれの部材のローカル座標をsizeで割った値（各軸-0.5〜0.5、中心0、上端Y=0.5、下端Y=-0.5）。対象側の点へ自分側の点を回転も考慮して一致させる。上に載せるならanchor=[0,-0.5,0]とtargetAnchor=[0,0.5,0]。側面の管や梁も回転に合わせて端点を選ぶ。attachmentを使う部材はsupportId/surfaceYを併用しない。根元だけを床へ接地し、他の部材は根元から一方向へつなぐ（循環禁止）。脚で本体を持ち上げるなら、接地した脚の上端に本体の下面をつなぎ、他の脚は本体下面へ上端をつなぐ。全てを地面へ直接置いて重ねない。
円柱の端点は回転後もローカルanchor=[0,±0.5,0]。横向きの管でもanchor=[±0.5,0,0]は端ではなく側面中央になる。床に接地する根元はsupportIdだけを指定しsurfaceYを併用しない。
階段climbをobjectsへ直接書く場合は、variant=1、stairFrom=下の床ID、stairTo=上の床IDを必ず記入（床どうしのつなぎはconnectionsで指定するのが基本）。posのX/Zで接続する上階の辺を選び、階段用の空間と上下の開口部を先に確保。上階の端から外へsize[2]だけ張り出す階段が組み立てられる。向き・高さ・中心Yは床端から計算される。階段が通る場所に壁・木・建物を置かない。
道pathは太い表示線で歩行床ではない。terrainDesign.enabled=trueの地表の通り・坂道は必ずterrainDesign.pathsで設計する。role=pathやcorridorの箱で代用せず、幅と始点・終点の標高をpathsへ出す。地形を使わない平面の景観だけ、薄いcorridor床を連続させ、地面から0.04〜0.1mだけ上に舗装する。中庭入口・階段・主要地点へ道を実際につなぐ。
店・工房・展示室などで入口から中の家具や設備へ行く指示では、歩く床を既存の建物外観モデルで覆わない。床と壁を組み、壁の間に入口の開口を設け、家具を内部に置く。外観モデルを置く場合は内部を歩く領域と分ける。
配色対応の旧建物variant1〜6はcolor=壁、color2=屋根、color3=細部。白壁と青緑屋根なら別々に指定。入口方向を登録した旧建物1〜6の正面はローカル+Z。通りや広場へ正面を向ける指示なら、対象位置と建物中心の差dx,dzからrot[1]=atan2(dx,dz)を計算する（西側から東の通りへ向くなら+1.5708、東側から西へは-1.5708）。追加の外観建物は元の材質を使い、入口方向未確認や内部通行不可の注記を守る。未確認の方向を保証したと説明しない。指示に応じて向きを決め、全棟を無条件にrot=0にしない。モデルのmaterial=0は元の材質を保持する。全てに同じ画像テクスチャを貼らない。説明は簡潔な日本語、spatial_planは400文字以内、key_decisionsは最大6件。長文や反復を避け、トークンを形状の配置に使う。`;

// Reuse existing metre-scaled materials without adding solids or changing colours.
// A bridge the model laid over a river is a plain box: it gets a wooden deck and a wooden railing along both long sides,
// the same parts the nature stages build (a deck narrower than 2.4 m keeps no railing, so the way across stays wide enough).
// Rails already there, a custom model or a height the request set for the bridge are left as they are.
// Railings are fences (role barrier); a mode that does not use barriers gets the wooden deck alone.
export function finishRiverBridges(objects, { allowedRoles } = {}) {
  const waters = objects.filter(o => o.role === 'water' && o.type === 'box');
  const added = [], changes = [];
  const next = objects.map(o => {
    if (o.role !== 'bridge' || o.type !== 'box' || o.customModelUrl || o.spatialAppearance || !isUpright(o) || !waters.some(w => footprintContains(w, o.pos[0], o.pos[2]))) return o;
    const along = o.size[0] >= o.size[2] ? 0 : 2, across = along === 0 ? 2 : 0, length = o.size[along], width = o.size[across], top = o.pos[1] + o.size[1] / 2;
    const deck = { ...o, bridgeStyle: 'wood', color: !o.color || o.color.toLowerCase() === ASSETS.SEMANTIC_PREFABS.bridge.color ? '#8a6a47' : o.color };
    const railed = objects.some(r => r.role === 'barrier' && boxesOverlap(r, { ...o, size: [o.size[0], o.size[1] + 2, o.size[2]] }));
    const fenced = width >= 2.4 && !railed && (!allowedRoles || allowedRoles.includes('barrier'));
    if (fenced) for (const side of [-1, 1]) {
      const local = [0, 0]; local[across === 0 ? 0 : 1] = side * (width / 2 - 0.11);
      // The fence model repeats along its own x axis, so the rail is laid along x and turned to follow the deck.
      const [x, z] = worldXZ(o, local[0], local[1]), yaw = (o.rot?.[1] || 0) + (along === 2 ? Math.PI / 2 : 0);
      added.push({ id: `${o.id}_rail_${side < 0 ? 'l' : 'r'}`, name: '橋の木製欄干', role: 'barrier', type: 'box', variant: 2, material: 0, color: deck.color, pos: [+x.toFixed(3), +(top + 0.55).toFixed(3), +z.toFixed(3)], size: [+Math.max(0.5, length - 0.2).toFixed(3), 1.1, 0.22], rot: [0, +yaw.toFixed(4), 0] });
    }
    changes.push({ id: o.id, reason: `川に架かる${o.id}を木の床にし${fenced ? '、両側に木の欄干を付けた' : ''}（位置・大きさは変更なし）` });
    return deck;
  });
  return { objects: [...next, ...added], changes };
}

// A tree, bush or rock the model put in a river's course stands in the water. It is slid sideways to the nearest
// dry, free ground on the same terrain and seated on it (its kind, size and colour unchanged). An object the
// request places relative to another one (left of, right of, above) is left where it is.
export function moveNatureOutOfRivers(objects, brief = {}) {
  const waters = objects.filter(o => o.role === 'water' && o.type === 'box' && !o.customModelUrl);
  const terrain = objects.find(o => o.id === '__generated_terrain'), ground = objects.find(o => o.role === 'ground');
  const anchored = new Set((brief.requirements || []).filter(r => ['leftOf', 'rightOf', 'above'].includes(r.kind)).flatMap(r => [r.role, r.targetRole]));
  const solids = objects.filter(o => !['water', 'ground', 'landform', 'tree', 'plant', 'rock'].includes(o.role) && o.type === 'box' && Array.isArray(o.size));
  const changes = [];
  const wet = (o, x, z) => { const r = Math.min(o.size[0], o.size[2]) * 0.3 + 0.4;
    return waters.some(w => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([dx, dz]) => footprintContains(w, x + dx, z + dz))); };
  const next = objects.map(o => {
    if (!['tree', 'plant', 'rock'].includes(o.role) || o.customModelUrl || anchored.has(o.role) || !Array.isArray(o.pos) || !wet(o, o.pos[0], o.pos[2])) return o;
    for (let radius = 1; radius <= 16; radius += 1) {
      const spots = [];
      for (let k = 0; k < 16; k += 1) { const a = k / 16 * Math.PI * 2; spots.push([o.pos[0] + Math.cos(a) * radius, o.pos[2] + Math.sin(a) * radius]); }
      for (const [x, z] of spots) {
        if (wet(o, x, z)) continue;
        const top = terrain ? surfaceTop(terrain, x, z) : ground && footprintContains(ground, x, z) ? ground.pos[1] + ground.size[1] / 2 : null;
        if (!Number.isFinite(top)) continue;
        const moved = { ...o, pos: [+x.toFixed(3), +(o.pos[1] - (terrain ? surfaceTop(terrain, o.pos[0], o.pos[2]) ?? o.pos[1] - o.size[1] / 2 : top) + top).toFixed(3), +z.toFixed(3)] };
        if (solids.some(s => boxesOverlap(s, moved))) continue;
        changes.push({ id: o.id, reason: `${o.id}が川の流路の中に立っていたため、(${moved.pos[0].toFixed(1)}, ${moved.pos[2].toFixed(1)})の岸へ${radius}mずらして地面に置いた（種類・大きさ・色は変更なし）` });
        return moved;
      }
    }
    return o;
  });
  return { objects: next, changes };
}

export function finishGenerationSurfaces(objects, brief = {}) {
  const designText = (brief.designGoals || []).map(g => g.evidence || g.description).join('。');
  // A model named 石造り中庭噴水 or a paved footpath does not ask for the
  // entire garden ground to become paving. Finish only an actual ground claim.
  const pavedGround = designText.split(/[。！？\n]/).some(clause =>
    /(?:地面|床|広場|中庭|敷地)(?:全体|全面)?(?:の表面)?(?:は|を|に|が)?(?:石畳|石舗装|石の舗装|舗装)|(?:石畳|石舗装|石の舗装)(?:で覆った|にした|の|からなる)?(?:地面|床|広場|中庭|敷地)/.test(clause) && !/不要|なし|舗装しない/.test(clause));
  // A rock left at the catalogue's near-black default reads as a hole in the grass; it gets natural stone grey
  // unless the request gives rocks a colour.
  const rockColour = (brief.requirements || []).some(r => r.role === 'rock' && r.kind === 'color');
  return objects.map(o => {
    if (o.role === 'rock' && !o.customModelUrl && !rockColour && String(o.color).toLowerCase() === ASSETS.SEMANTIC_PREFABS.rock.color) return { ...o, color: '#8e8a80' };
    if (o.spatialAppearance || o.customModelUrl || o.type !== 'box' || o.bridgeStyle) return o;
    const surface = { ground: pavedGround ? 'paving' : null, wall: 'stucco', platform: 'paving', corridor: 'paving', bridge: 'paving', climb: 'concrete' }[o.role];
    if (!surface) return o;
    return { ...o, spatialAppearance: { version: 1, style: 'harbor', surface, district: 'neutral', category: 'structure', moduleId: 'direct_generation', ...(o.role === 'wall' && o.size[1]>1 && Math.max(o.size[0],o.size[2])>2 ? {edgeTrim:true} : {}) } };
  });
}
