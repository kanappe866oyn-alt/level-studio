import ORIENTATION from '../data/model_orientation.json' with { type: 'json' };
import { isUpright } from './spatialGeometry.js';
import { isGeneratedPrimitive } from './generatedSurface.js';

export const getNativeModelOrientation = (role, variant) => ORIENTATION[`${role}/${variant}`] || null;

// Compile only a new AI design. Save its rotation normally; reopening or
// manually rotating a model never aims it again.
export function faceNativeModels(raw, objects) {
  const byId = new Map(objects.map(o => [o.id, o])), changes = [], issues = [];
  for (const source of raw) {
    if (source.facingTargetId === undefined) continue;
    const o = byId.get(source.id), target = byId.get(source.facingTargetId), orientation = o && getNativeModelOrientation(o.role, o.variant);
    if (!o || !target || target === o || typeof source.facingTargetId !== 'string' || o.customModelUrl || isGeneratedPrimitive(o) || !orientation || !isUpright(o)) {
      issues.push(`${source.id}: facingTargetIdは正面方向が登録された実モデルと、実在する別の対象IDへ指定してください。未登録・自作形状・傾いたモデルはrotで向きを指定してください。`);
      continue;
    }
    const dx = target.pos[0] - o.pos[0], dz = target.pos[2] - o.pos[2];
    if (Math.hypot(dx, dz) < .05) { issues.push(`${source.id}: 向ける対象と同じXZ位置なので正面を決められません。`); continue; }
    const yaw = Math.atan2(dx, dz) - orientation.frontYaw, rot = [0, Math.atan2(Math.sin(yaw), Math.cos(yaw)), 0];
    if (Math.abs(Math.atan2(Math.sin(rot[1] - o.rot[1]), Math.cos(rot[1] - o.rot[1]))) > 1e-7) changes.push({ id: o.id, reason: `${target.id}へ実モデルの正面を向ける`, before: { rot: o.rot }, after: { rot } });
    o.rot = rot;
  }
  return { changes, issues };
}
