// (2026-12-01, docs chapter 59) The ceiling of an indoor stage (render/ceiling.js): drawn only while walking in test play
// (`show`), always present in the scene as one group named 天井. (2026-12-04, docs chapter 61 stage 6) while it shows it casts
// shadows: no strip of sunlight on the floor under it so a GLB copy carries it as one node (App.jsx makes it
// visible in the copy). No collider, not clickable, casts a shadow only while shown. Built 0.4 s after the
// stage is drawn (a GLB copy is written later than that).
import React, { useMemo, useEffect, useState } from 'react';
import { ceilingParts } from '../diorama/render/ceiling.js';
import { mergeParts, materialFor } from '../diorama/render/geometry.js';

const noRay = () => null;
export default function IndoorCeiling({ plan, show = false }) {
  // built after the stage's first frames are on screen (or at once when it is to be shown), not while the stage loads
  const [ready, setReady] = useState(null);
  useEffect(() => {
    if (!plan) return undefined;
    let a = 0;
    const t = setTimeout(() => { a = requestAnimationFrame(() => setReady(plan)); }, 400);
    return () => { clearTimeout(t); cancelAnimationFrame(a); };
  }, [plan]);
  const built = show ? plan : ready === plan ? plan : null;
  const meshes = useMemo(() => (built ? mergeParts(ceilingParts(built)) : []), [built]);
  useEffect(() => () => meshes.forEach(m => m.geometry.dispose()), [meshes]);
  if (!built) return null;
  return (
    <group name="天井" visible={show} userData={{ indoorCeiling: true }}>
      {meshes.map(m => <mesh key={m.key} geometry={m.geometry} material={materialFor(m.key, 1)} castShadow={show} receiveShadow raycast={noRay} />)}
    </group>
  );
}
