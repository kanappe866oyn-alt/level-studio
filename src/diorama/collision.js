// Diorama pieces carry their own colliders. These helpers turn them into the plain boxes the existing
// walker (createSpatialWorld) understands, and keep animated colliders apart for the dynamic world.
const rot = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

export const isDiorama = o => o?.role === 'diorama' && !!o.diorama?.parts;

function toWorld(obj, p) {
  const ry = obj.rot?.[1] || 0;
  const [x, z] = rot(p[0], p[2], ry);
  return [obj.pos[0] + x, obj.pos[1] + p[1], obj.pos[2] + z];
}

// Static colliders as editor-like boxes (role platform = can stand on; wall = blocks).
export function dioramaCollisionParts(obj) {
  if (!isDiorama(obj)) return [];
  const ry = obj.rot?.[1] || 0;
  const out = [];
  obj.diorama.colliders.forEach((c, i) => {
    if (c.a !== undefined) return;
    out.push({ id: `${obj.id}_c${i}`, type: 'box', role: c.walk ? 'platform' : 'wall', pos: toWorld(obj, c.p), size: c.s, rot: [0, ry + (c.ry || 0), 0], dioramaOwner: obj.id, ...(c.spring ? { spring: c.spring } : {}), ...(c.push ? { push: rotPush(c.push, ry) } : {}), ...(c.slip ? { slip: true } : {}) });
  });
  return out;
}

const rotPush = (p, ry) => { const [x, z] = rot(p[0], p[1], ry); return [x, z]; };

export function dioramaHazards(objects) {
  const out = [];
  for (const obj of objects) {
    if (!isDiorama(obj)) continue;
    const ry = obj.rot?.[1] || 0;
    (obj.diorama.hazards || []).forEach((h, i) => out.push({ id: `${obj.id}_h${i}`, type: 'box', role: 'hazard', pos: toWorld(obj, h.p), size: h.s, rot: [0, ry + (h.ry || 0), 0] }));
  }
  return out;
}

// Animated colliders and the animation they follow, in world space at rest (t = 0 offsets are applied by dynamics.js).
export function dioramaDynamicColliders(objects) {
  const out = [];
  for (const obj of objects) {
    if (!isDiorama(obj)) continue;
    const ry = obj.rot?.[1] || 0;
    obj.diorama.colliders.forEach((c, i) => {
      if (c.a === undefined) return;
      const anim = obj.diorama.anims[c.a];
      if (!anim) return;
      const center = anim.center ? toWorld(obj, anim.center) : null;
      const dir = anim.dir ? (() => { const [x, z] = rot(anim.dir[0], anim.dir[2], ry); return [x, anim.dir[1] || 0, z]; })() : null;
      out.push({ id: `${obj.id}_d${i}`, pos: toWorld(obj, c.p), size: c.s, ry: ry + (c.ry || 0), walk: c.walk, shape: c.shape, tag: c.tag, hazard: !!c.hazard, spring: c.spring, push: c.push ? rotPush(c.push, ry) : null, ...(c.under !== undefined ? { clearFrom: toWorld(obj, c.p)[1] + c.under } : {}), anim: { ...anim, ...(anim.type==='collapse'?{contactId:`${obj.id}|${anim.contactId}`} : {}), center, dir, ry: (anim.ry || 0) + ry } });
    });
  }
  return out;
}

// Static springs and conveyors (they do not move, but they act on the player).
export function dioramaActors(objects) {
  const out = [];
  for (const obj of objects) for (const part of dioramaCollisionParts(obj)) if (part.spring || part.push || part.slip) out.push(part);
  return out;
}
