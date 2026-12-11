// Compile only a new AI design. The AI sometimes writes the floor of an indoor scene as role "room" (a game marker for the
// extent of a room, not something to stand on) and then stands furniture on it by supportId; the repair message then tells
// it to make the slab a prop, which cannot carry anything either, and the stage never validates. A flat, floor-sized box
// that other objects stand on, or that is named as a floor, is the floor: it becomes the ground when the design has none and
// a platform otherwise. Size, position, surface and surfaceY are kept; thin markers and tall room volumes are left alone.
const MAX_THICKNESS = 0.6, MIN_SPAN = 2;
const vector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);

export function recoverRoomSlabFloor(draft) {
  const unchanged = { draft, changes: [] };
  if (!Array.isArray(draft?.objects)) return unchanged;
  const standOn = new Set(draft.objects.map(o => o?.supportId).filter(Boolean));
  const hasGround = draft.objects.some(o => o?.role === 'ground');
  let groundTaken = hasGround;
  const changes = [];
  const objects = draft.objects.map(o => {
    if (o?.role !== 'room' || o.type !== 'box' || !vector(o.size) || !vector(o.pos) || o.customModelUrl) return o;
    if (o.size[1] > MAX_THICKNESS || o.size[0] < MIN_SPAN || o.size[2] < MIN_SPAN) return o;
    if (!standOn.has(o.id) && !/床|フロア|floor/i.test(`${o.name || ''} ${o.id}`)) return o;
    const role = groundTaken ? 'platform' : 'ground';
    groundTaken = true;
    changes.push({ id: o.id, reason: `部屋の印(room)の役では上に物を立てられない平らな床のため、${role === 'ground' ? '地面' : '床の足場'}(${role})へ直した（大きさ・位置・表面は変更なし）`, before: { role: o.role }, after: { role } });
    return { ...o, role, variant: o.variant >= 1 ? o.variant : 1 };
  });
  return changes.length ? { draft: { ...draft, objects }, changes } : unchanged;
}
