// Compile only a new AI design. A relief (terrainProfile) belongs to a landform and a channel (riverProfile) to water; the model
// sometimes writes a "slight relief" onto the plain ground box. The inspection then fails the stage ("地形設定はlandform専用です")
// and no repair can change an anchor, so the generation stops over a field that does nothing on that object. The field is dropped
// (the object stays exactly as drawn); a real relief or river is a landform or a water object, which are never touched.
const OWNER = {terrainProfile: 'landform', riverProfile: 'water'};

export function dropMisplacedProfiles(draft) {
  const unchanged = {draft, changes: []};
  if (!Array.isArray(draft?.objects)) return unchanged;
  const changes = [];
  const objects = draft.objects.map(o => {
    if (!o || typeof o !== 'object') return o;
    let next = null;
    for (const [field, role] of Object.entries(OWNER)) {
      if (o[field] === undefined || o.role === role) continue;
      next ||= {...o};
      delete next[field];
      changes.push({id: o.id, reason: `${field}は${role}役の物体にだけ意味があるため、${o.role}役の${o.id}から外した（形・位置・大きさは変更なし）`, before: {[field]: o[field]}, after: {}});
    }
    return next || o;
  });
  return changes.length ? {draft: {...draft, objects}, changes} : unchanged;
}
