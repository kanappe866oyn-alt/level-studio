import { Euler, Quaternion, Vector3 } from 'three';
import { isGeneratedPrimitive } from './generatedSurface.js';

// New-generation coordinates only. Resolve the whole dependency graph before
// applying it: array order must not change a multicomponent object's assembly.
export function assembleAttachments(raw, objects) {
  const byId = new Map(objects.map(o => [o.id, o])), relations = new Map(), issues = [], changes = [];
  const anchor = value => Array.isArray(value) && value.length === 3 && value.every(v => Number.isFinite(v) && Math.abs(v) <= .5);
  for (const source of raw) {
    if (source.attachment === undefined) continue;
    const a = source.attachment, o = byId.get(source.id), target = byId.get(a?.targetId);
    const targetAllowed = target && !target.customModelUrl && (isGeneratedPrimitive(target) || target.type === 'box' && ['ground', 'platform', 'wall', 'corridor', 'bridge'].includes(target.role));
    if (!o || !isGeneratedPrimitive(o) || !a || !targetAllowed || target === o || !anchor(a.anchor) || !anchor(a.targetAnchor) || source.supportId || source.surfaceY !== undefined) {
      issues.push(`${source.id}: attachmentには生成propと実在する部材・箱床のtargetId、各3軸-0.5〜0.5のanchor/targetAnchorが必要です。supportId・surfaceYとは併用せず、同じ物を参照しないでください。`);
    } else relations.set(o.id, a);
  }
  if (issues.length) return { changes, issues };
  const resolved = new Map(), visiting = new Set();
  const offset = (o, point) => new Vector3(...point.map((v, i) => v * o.size[i])).applyQuaternion(new Quaternion().setFromEuler(new Euler(...o.rot, 'XYZ')));
  function resolve(id) {
    if (resolved.has(id)) return resolved.get(id);
    if (visiting.has(id)) throw new Error(`${id}: attachmentが循環しています。接地した根元から一方向につないでください。`);
    const o = byId.get(id), a = relations.get(id);
    if (!a) return new Vector3(...o.pos);
    visiting.add(id);
    const target = byId.get(a.targetId);
    const pos = resolve(target.id).clone().add(offset(target, a.targetAnchor)).sub(offset(o, a.anchor));
    if (Math.abs(pos.x) > 100 || pos.y < -10 || pos.y > 50 || Math.abs(pos.z) > 100) throw new Error(`${id}: attachmentで対応範囲外へ移動します。寸法・接続点を見直してください。`);
    visiting.delete(id); resolved.set(id, pos); return pos;
  }
  try { for (const id of relations.keys()) resolve(id); }
  catch (error) { return { changes, issues: [error.message] }; }
  for (const [id, a] of relations) {
    const o = byId.get(id), pos = resolved.get(id).toArray();
    if (o.pos.some((v, i) => Math.abs(v - pos[i]) > 1e-8)) changes.push({ id, reason: `${a.targetId}の接続点へ部材を接合`, before: { pos: o.pos }, after: { pos } });
    o.pos = pos;
  }
  return { changes, issues };
}
